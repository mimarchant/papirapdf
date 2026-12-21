import { formFields } from "./forms.ts";
import mu, {
  type PDFPage,
  type PDFObject,
  type PDFDocument,
  type Font,
} from "mupdf";
import {
  type Source,
  type Mark,
  type Line,
  type Page,
  type Settings,
  type TextMark,
  type Preview,
  encode,
  latin,
  defaults,
  families,
} from "./model.ts";

export function source(bytes: Uint8Array<ArrayBuffer>): Source {
  const doc = new mu.PDFDocument(bytes);
  try {
    if (doc.needsPassword()) throw Error("Elige un PDF sin contraseña.");
    const count = doc.countPages();
    if (!count) throw Error("El documento no tiene páginas.");
    return { bytes, count };
  } finally {
    doc.destroy();
  }
}

const fonts = new Map<string, Font>();
function font(name: string): Font {
  if (!fonts.has(name)) fonts.set(name, new mu.Font(name));
  return fonts.get(name)!;
}
function family(f: Font) {
  const name = f.isMono() ? "Courier" : f.isSerif() ? "Times" : "Helvetica";
  const style =
    (f.isBold() ? "Bold" : "") +
    (f.isItalic() ? (name === "Times" ? "Italic" : "Oblique") : "");
  return style ? name + "-" + style : name === "Times" ? "Times-Roman" : name;
}

export function measure(text: string, face: string, size: number) {
  encode(text);
  const f = font(face);
  return Array.from(text).reduce(
    (w, c) => w + f.advanceGlyph(f.encodeCharacter(c)) * size,
    0,
  );
}
const hex = (rgb: number[]) =>
  "#" +
  rgb
    .slice(0, 3)
    .map((n) =>
      Math.round(n * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
const color = (hex: string) =>
  hex
    .slice(1)
    .match(/../g)!
    .map((s) => parseInt(s, 16) / 255)
    .join(" ");
function readLines(page: PDFPage) {
  const s = page.toStructuredText("preserve-whitespace");
  const lines: Line[] = [];
  let line: Line | null;
  try {
    s.walk({
      beginLine(box, mode, dir) {
        line =
          mode === 0 && dir[0] > 0.999
            ? {
                box,
                text: "",
                id: lines.length,
                x: 0,
                y: 0,
                size: 0,
                face: "",
                color: "#000000",
              }
            : null;
      },
      onChar(c, [x, y], f, size, q, rgb) {
        if (!line) return;
        if (!line.face && c.trim())
          Object.assign(line, {
            x,
            y,
            face: family(f),
            fontName: f.getName(),
            size,
            color: hex(rgb),
          });
        if (c.trim() && line.fontName !== f.getName())
          line.fontName = undefined;
        line.text += c;
      },
      endLine() {
        if (line?.face && line.size > 0) {
          line.text = line.text.trim();
          lines.push(line);
        }
      },
    });
  } finally {
    s.destroy();
  }
  // Only reuse a simple, unambiguous WinAnsi font. Subsets are limited
  // to characters already seen with that face, never guessed glyph IDs.
  const resources = page.getObject().getInheritable("Resources").get("Font");
  if (resources.isDictionary())
    resources.forEach((obj, key) => {
      const name = obj.get("BaseFont").asName();
      if (
        !name ||
        obj.get("Encoding").asName() !== "WinAnsiEncoding" ||
        !["Type1", "TrueType"].includes(obj.get("Subtype").asName())
      )
        return;
      const matches = lines.filter((l) => l.fontName === name);
      const codes = [...new Set(matches.map((l) => l.text).join(""))].join("");
      for (const line of matches) {
        line.resource = String(key);
        line.codes = codes;
      }
    });
  return lines;
}

function copyDict(doc: PDFDocument, old: PDFObject) {
  const obj = doc.newDictionary();
  if (old.isDictionary()) old.forEach((val, key) => obj.put(key, val));
  return obj;
}
export function addOcrLayer(
  doc: PDFDocument,
  page: PDFPage,
  marks: TextMark[],
) {
  addLayer(doc, page, marks, new Map(), true);
}
function addLayer(
  doc: PDFDocument,
  page: PDFPage,
  marks: Mark[],
  originalFonts = new Map<string, PDFObject>(),
  invisible = false,
) {
  if (!marks.length) return;
  const obj = page.getObject();
  const resources = copyDict(doc, obj.getInheritable("Resources"));
  obj.put("Resources", resources);
  for (const type of ["Font", "XObject", "ExtGState"])
    resources.put(type, copyDict(doc, resources.get(type)));
  const put = (type: string, value: unknown) => {
    const dict = resources.get(type);
    let i = 0;
    while (!dict.get("Papira" + i).isNull()) i++;
    dict.put("Papira" + i, value);
    return "/Papira" + i;
  };
  const faces = new Map<string, string>();
  const cmds = ["q", mu.Matrix.invert(page.getTransform()).join(" ") + " cm"];
  for (const m of marks) {
    const { x, y, w, h } = m.type === "ink" ? { x: 0, y: 0, w: 0, h: 0 } : m;
    cmds.push("q");
    if (m.type === "text") {
      if (m.opacity) cmds.push(put("ExtGState", { ca: m.opacity }) + " gs");
      const old = m.original;
      const original =
        old?.resource &&
        old.face === m.face &&
        [...m.text].every((c) => old.codes?.includes(c))
          ? originalFonts.get(old.resource)
          : undefined;
      const id = original ? "original-" + old?.resource : m.face;
      if (!faces.has(id))
        faces.set(
          id,
          put("Font", original || doc.addSimpleFont(font(m.face), "Latin")),
        );
      // Preserve the source's horizontal proportions for substitute fonts.
      let scale = 1;
      if (!original && old?.face === m.face) {
        try {
          const base = measure(old.text, m.face, old.size);
          if (base > 0)
            scale = Math.min(
              1.15,
              Math.max(0.85, (old.box[2] - old.box[0]) / base),
            );
        } catch {
          /* non-Latin original */
        }
      }
      if (invisible) scale = w / measure(m.text, m.face, m.size);
      cmds.push(
        color(m.color) + " rg",
        invisible ? "BT 3 Tr" : "BT",
        faces.get(id) + " " + m.size + " Tf",
        scale * 100 + " Tz",
      );
      m.text
        .split("\n")
        .forEach((t, i) =>
          cmds.push(
            "1 0 0 -1 " +
              x +
              " " +
              (y + i * m.size * 1.2) +
              " Tm <" +
              encode(t) +
              "> Tj",
          ),
        );
      cmds.push("ET");
    } else if (m.type === "image") {
      const img = new mu.Image(m.bytes);
      const key = put("XObject", doc.addImage(img));
      img.destroy();
      cmds.push([w, 0, 0, -h, x, y + h].join(" ") + " cm", key + " Do");
    } else if (m.type === "cover") {
      cmds.push("1 g", [x, y, w, h].join(" ") + " re f");
    } else if (m.type === "highlight") {
      const state = put("ExtGState", { ca: 0.42, BM: "Multiply" });
      cmds.push(
        state + " gs",
        "1 .81 .08 rg",
        [x, y, w, h].join(" ") + " re f",
      );
    } else if (m.type === "ink") {
      cmds.push(
        color(m.color) + " RG",
        "1 J 1 j " + m.width + " w",
        m.points.map(([a, b], i) => a + " " + b + (i ? " l" : " m")).join(" ") +
          " S",
      );
    }
    cmds.push("Q");
  }
  cmds.push("Q");
  const old = obj.get("Contents"),
    out = doc.newArray();
  out.push(doc.addStream("q\n", {}));
  if (old.isArray()) old.forEach((v) => out.push(v));
  else if (!old.isNull()) out.push(old);
  out.push(doc.addStream("\nQ\n" + cmds.join("\n") + "\n", {}));
  obj.put("Contents", out);
}

// Erase the glyphs first, then write the replacements as selectable PDF text.
// Keep graphics and images underneath the line intact.
function apply(doc: PDFDocument, page: PDFPage, item: Pick<Page, "marks">) {
  const edits = item.marks.filter(
    (m): m is TextMark => m.type === "text" && !!m.original,
  );
  const saved = new Map<string, PDFObject>();
  if (edits.length) {
    const fonts = page.getObject().getInheritable("Resources").get("Font");
    for (const edit of edits) {
      const key = edit.original?.resource;
      if (key && !fonts.get(key).isNull()) saved.set(key, fonts.get(key));
    }
    if (page.getAnnotations().some((a) => a.getType() === "Redact"))
      throw Error("La página ya contiene marcas de censura pendientes.");
    for (const m of edits) {
      const [x, y, right, bottom] = m.original!.box;
      const mid = (y + bottom) / 2;
      const band = Math.min(1, (bottom - y) * 0.15);
      page
        .createAnnotation("Redact")
        .setRect([x + 0.05, mid - band, right - 0.05, mid + band]);
    }
    page.applyRedactions(false, 0, 0, 0);
  }
  addLayer(
    doc,
    page,
    item.marks.filter((m) => m.type !== "text" || m.text),
    saved,
  );
}

export function preview(
  src: Source,
  item: Pick<Page, "index" | "marks" | "answers">,
  limit = 1750,
  detect = true,
): Preview {
  const doc = new mu.PDFDocument(src.bytes);
  let p, pix;
  try {
    p = doc.loadPage(item.index);
    const [x, y, r, b] = p.getBounds(),
      width = r - x,
      height = b - y;
    if (!width || !height) throw Error("Dimensiones inválidas.");
    const fields = formFields(p, item.answers, detect);
    const lines = detect ? readLines(p) : [];
    apply(doc, p, item);
    p.destroy();
    p = doc.loadPage(item.index);
    const scale = Math.min(limit / Math.max(width, height), 3);
    pix = p.toPixmap(
      mu.Matrix.scale(scale, scale),
      mu.ColorSpace.DeviceRGB,
      false,
      true,
    );
    return { width, height, lines, fields, png: pix.asPNG().slice() };
  } finally {
    pix?.destroy();
    p?.destroy();
    doc.destroy();
  }
}

export function exportPdf(
  sources: Source[],
  items: Page[],
  optimize: boolean | Settings,
  password?: string,
) {
  if (!items.length) throw Error("Selecciona al menos una página.");
  const opts: Settings =
    typeof optimize === "boolean"
      ? { ...defaults, compression: optimize ? "optimized" : "normal" }
      : optimize;
  if (
    password !== undefined &&
    (!password.trim() ||
      /[\u0000-\u001f]/.test(password) ||
      new TextEncoder().encode(password).length > 127)
  )
    throw Error(
      "Usa una contraseña de hasta 127 bytes, sin caracteres de control ni solo espacios.",
    );
  const doc = new mu.PDFDocument(sources[0].bytes);
  const extra = new Map<number, PDFDocument>(),
    order = [];
  try {
    for (const item of items) {
      let index = item.index;
      if (item.source !== 0) {
        if (!extra.has(item.source)) {
          const other = new mu.PDFDocument(sources[item.source].bytes);
          extra.set(item.source, other);
          // graftPage copies contents but drops widgets. Bake only the appended
          // document so that its values survive without colliding with the main form.
          if (!other.getTrailer().get("Root", "AcroForm").isNull()) {
            for (const entry of items) {
              if (entry.source !== item.source || !entry.answers?.length)
                continue;
              const original = other.loadPage(entry.index);
              try {
                formFields(original, entry.answers, false);
              } finally {
                original.destroy();
              }
            }
            other.bake(false, true);
          }
        }
        index = doc.countPages();
        doc.graftPage(-1, extra.get(item.source)!, item.index);
      }
      order.push(index);
      const p = doc.loadPage(index);
      try {
        if (item.source === 0) formFields(p, item.answers, false);
        apply(doc, p, item);
        if (item.rotation) {
          const obj = p.getObject();
          obj.put(
            "Rotate",
            (obj.getInheritable("Rotate").asNumber() + item.rotation + 360) %
              360,
          );
        }
      } finally {
        p.destroy();
      }
    }
    if (order.length !== doc.countPages() || order.some((n, i) => n !== i))
      doc.rearrangePages(order);
    const images = new Map<number, PDFObject>();
    for (let i = 0; i < order.length; i++) {
      const page = doc.loadPage(i);
      try {
        if (opts.compression === "small") compressImages(doc, page, images);
        if (opts.watermark || opts.numbering)
          stamp(doc, page, opts, i + 1, order.length);
      } finally {
        page.destroy();
      }
    }
    const options =
      opts.compression !== "normal"
        ? {
            garbage: 4,
            compress: true,
            "compress-images": true,
            "compress-fonts": true,
          }
        : { garbage: 2, compress: true };
    // Structured options keep punctuation in the password out of the option syntax.
    let buf;
    try {
      buf = doc.saveToBuffer(
        password === undefined
          ? options
          : {
              ...options,
              encrypt: "aes-256",
              "user-password": password,
              "owner-password": password,
            },
      );
    } catch (e) {
      if (password !== undefined)
        throw Error("No se pudo proteger el PDF. Prueba con otra contraseña.");
      throw e;
    }
    try {
      const bytes = buf.asUint8Array().slice();
      if (password !== undefined) {
        const check = new mu.PDFDocument(bytes);
        try {
          if (!check.needsPassword() || !check.authenticatePassword(password))
            throw Error(
              "No se pudo proteger el PDF. Prueba con otra contraseña.",
            );
        } finally {
          check.destroy();
        }
      }
      return bytes;
    } finally {
      buf.destroy();
    }
  } finally {
    doc.destroy();
    for (const d of extra.values()) d.destroy();
  }
}

export function demo(landscape?: Uint8Array<ArrayBuffer>) {
  const doc = new mu.PDFDocument();
  const chapters = [
    [
      "Patagonia",
      "Entre montañas y glaciares",
      "El sur de Chile se abre en un paisaje de lagos, bosques y granito.",
      "Esta guía propone una pausa para recorrerlo sin prisa.",
      "01    El camino hacia el sur",
      "Puerto Natales es el punto de partida para este viaje.",
    ],
    [
      "La ruta",
      "Tres jornadas al aire libre",
      "Día 1     Puerto Natales y el paseo junto al fiordo.",
      "Día 2     Torres del Paine y el mirador del lago Pehoé.",
      "Día 3     El regreso",
      "Anota aquí los lugares que te gustaría volver a visitar.",
    ],
    [
      "Bitácora",
      "Notas del viaje",
      "Lugar: Patagonia chilena",
      "Fecha de salida: 12 de marzo",
      "Recuerdos del camino",
      "Guarda una fotografía o escribe una nota sobre tu experiencia.",
    ],
  ];
  chapters.forEach(([title, heading, a, b, sub, c], n) => {
    doc.insertPage(
      -1,
      doc.addPage(
        [0, 0, 595, 780],
        0,
        {},
        "0.7 0.75 0.73 RG 0.6 w 44 721 m 551 721 l S 44 68 m 551 68 l S",
      ),
    );
    const p = doc.loadPage(n);
    const t = (
      text: string,
      y: number,
      size: number,
      face = "Helvetica",
      color = "#173730",
      x = 44,
    ): TextMark => ({
      type: "text",
      x,
      y,
      text,
      size,
      face,
      color,
      w: 0,
      h: 0,
    });
    addLayer(doc, p, [
      t("R U T A S    /    C H I L E", 44, 10, "Helvetica-Bold"),
      t(
        "GUÍA DE VIAJE     0" + (n + 1),
        44,
        10,
        "Helvetica-Bold",
        "#b14529",
        447,
      ),
      t(title, 130, 60, "Times-Bold"),
      ...(landscape
        ? [
            {
              type: "image" as const,
              x: 44,
              y: 157,
              w: 507,
              h: 222,
              bytes: landscape,
            },
          ]
        : []),
      t(heading, 429, 26, "Times-Bold"),
      t(a, 466, 14),
      t(b, 489, 14),
      t(sub, 555, 20, "Times-Bold"),
      t(c, 587, 14),
      t("PAPIRA      /      CUADERNOS DE VIAJE", 738, 9, "Helvetica-Bold"),
      t("0" + (n + 1), 738, 11, "Helvetica-Bold", "#173730", 536),
    ]);
    p.destroy();
  });
  const buf = doc.saveToBuffer("compress");
  const bytes = buf.asUint8Array().slice();
  buf.destroy();
  doc.destroy();
  return bytes;
}

export function replaceText(
  sources: Source[],
  items: Page[],
  query: string,
  value: string,
) {
  if (!query.trim()) throw Error("Escribe el texto que quieres encontrar.");
  let count = 0;
  const list = items.map((item, i) => {
    const doc = new mu.PDFDocument(sources[item.source].bytes);
    let pg;
    try {
      pg = doc.loadPage(item.index);
      const width = pg.getBounds()[2];
      const marks = item.marks.slice();
      const editable = readLines(pg)
        .filter(
          (l) =>
            !marks.some((m) => m.type === "text" && m.original?.id === l.id),
        )
        .map((l) => ({ ...l, type: "text" as const, original: l, w: 0, h: 0 }));
      for (const m of [...marks, ...editable]) {
        if (m.type !== "text" || !m.text.includes(query)) continue;
        const parts = m.text.split(query);
        const text = parts.join(value);
        const w = Math.max(
          1,
          ...text.split("\n").map((t) => measure(t, m.face, m.size)),
        );
        if (m.x + w > width + 0.1)
          throw Error(
            "El reemplazo sobrepasa el margen de la página " +
              (i + 1) +
              ". Prueba con un texto más corto.",
          );
        const ix = marks.indexOf(m);
        marks[ix < 0 ? marks.length : ix] = {
          ...m,
          text,
          w,
          h: m.size * 1.2 * text.split("\n").length,
        };
        count += parts.length - 1;
      }
      const updated = {
        ...item,
        marks: marks.filter((m) => m.type !== "text" || m.text || m.original),
      };
      if (
        updated.marks.some((m, j) => item.marks[j] !== m) ||
        marks.length !== item.marks.length
      )
        preview(sources[item.source], updated, 40, false);
      return updated;
    } finally {
      pg?.destroy();
      doc.destroy();
    }
  });
  return { list, count };
}

function compressImages(
  doc: PDFDocument,
  page: PDFPage,
  cache: Map<number, PDFObject>,
) {
  const root = page.getObject();
  const resources = copyDict(doc, root.getInheritable("Resources"));
  const xObjects = copyDict(doc, resources.get("XObject"));
  resources.put("XObject", xObjects);
  root.put("Resources", resources);
  const changes = new Map<string, PDFObject>();
  xObjects.forEach((ref, key) => {
    const space = ref.get("ColorSpace");
    const rgb =
      space.asName() === "DeviceRGB" ||
      (space.isArray() &&
        space.get(0).asName() === "ICCBased" &&
        space.get(1, "N").asNumber() === 3);
    if (
      ref.get("Subtype").asName() !== "Image" ||
      !rgb ||
      !ref.get("SMask").isNull() ||
      !ref.get("Mask").isNull() ||
      !ref.get("Decode").isNull() ||
      !ref.isIndirect()
    )
      return;
    const id = ref.asIndirect();
    if (cache.has(id)) {
      changes.set(String(key), cache.get(id)!);
      return;
    }
    const pixels = ref.get("Width").asNumber() * ref.get("Height").asNumber();
    if (pixels < 100000 || pixels > 24000000) return;
    const img = doc.loadImage(ref);
    try {
      const pix = img.toPixmap();
      try {
        const jpeg = pix.asJPEG(62).slice();
        if (jpeg.length >= ref.get("Length").asNumber()) return;
        const compressed = new mu.Image(jpeg);
        try {
          const replacement = doc.addImage(compressed);
          changes.set(String(key), replacement);
          cache.set(id, replacement);
        } finally {
          compressed.destroy();
        }
      } finally {
        pix.destroy();
      }
    } finally {
      img.destroy();
    }
  });
  changes.forEach((ref, key) => xObjects.put(key, ref));
}

function stamp(
  doc: PDFDocument,
  page: PDFPage,
  opts: Settings,
  n: number,
  total: number,
) {
  const [, , w, h] = page.getBounds();
  const entries: TextMark[] = [];
  if (opts.watermark) {
    const text = opts.watermark;
    const size = Math.min(
      64,
      (w * 0.78) / measure(text, "Helvetica-Bold", 1),
      h * 0.24,
    );
    entries.push({
      type: "text",
      text,
      face: "Helvetica-Bold",
      size,
      x: (w - measure(text, "Helvetica-Bold", size)) / 2,
      y: h / 2 + size * 0.32,
      w,
      h,
      color: "#444444",
      opacity: 0.22,
    });
  }
  if (opts.numbering) {
    const text = n + " / " + total;
    const size = Math.min(11, h * 0.05, w * 0.05);
    entries.push({
      type: "text",
      text,
      face: "Helvetica",
      size,
      x: (w - measure(text, "Helvetica", size)) / 2,
      y: h - size,
      w,
      h,
      color: "#29322f",
    });
  }
  addLayer(doc, page, entries);
}
export function imagePdf(bytes: Uint8Array<ArrayBuffer>) {
  const doc = new mu.PDFDocument(),
    image = new mu.Image(bytes);
  try {
    const w = image.getWidth(),
      h = image.getHeight(),
      s = Math.min(1, 842 / Math.max(w, h));
    doc.insertPage(
      -1,
      doc.addPage(
        [0, 0, w * s, h * s],
        0,
        { XObject: { Photo: doc.addImage(image) } },
        "q " + w * s + " 0 0 " + h * s + " 0 0 cm /Photo Do Q",
      ),
    );
    const data = doc.saveToBuffer("compress");
    try {
      return data.asUint8Array().slice();
    } finally {
      data.destroy();
    }
  } finally {
    doc.destroy();
    image.destroy();
  }
}
export function metrics() {
  return Object.fromEntries(
    families.map((name) => [
      name,
      latin.map((c, i) => (i < 32 ? 0 : measure(c, name, 1))),
    ]),
  );
}
