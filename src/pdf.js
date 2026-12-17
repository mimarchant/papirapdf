import mu from "mupdf";

export function source(bytes) {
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

const fonts = new Map();
function font(name) {
  if (!fonts.has(name)) fonts.set(name, new mu.Font(name));
  return fonts.get(name);
}
function family(f) {
  const name = f.isMono() ? "Courier" : f.isSerif() ? "Times" : "Helvetica";
  const style =
    (f.isBold() ? "Bold" : "") +
    (f.isItalic() ? (name === "Times" ? "Italic" : "Oblique") : "");
  return style ? name + "-" + style : name === "Times" ? "Times-Roman" : name;
}

const cp1252 = Array.from(
  new TextDecoder("windows-1252").decode(
    Uint8Array.from({ length: 256 }, (_, i) => i),
  ),
);
function encode(text) {
  return Array.from(text, (ch) => {
    const code = cp1252.indexOf(ch);
    if (code < 32)
      throw Error("Carácter no compatible con la fuente latina: " + ch);
    return code.toString(16).padStart(2, "0");
  }).join("");
}
export function measure(text, face, size) {
  encode(text);
  const f = font(face);
  return Array.from(text).reduce(
    (w, c) => w + f.advanceGlyph(f.encodeCharacter(c)) * size,
    0,
  );
}
const hex = (rgb) =>
  "#" +
  rgb
    .slice(0, 3)
    .map((n) =>
      Math.round(n * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
const color = (hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16) / 255)
    .join(" ");
function readLines(page) {
  const s = page.toStructuredText("preserve-whitespace");
  const lines = [];
  let line;
  try {
    s.walk({
      beginLine(box, mode, dir) {
        line =
          mode === 0 && dir[0] > 0.999
            ? { box, text: "", id: lines.length }
            : null;
      },
      onChar(c, [x, y], f, size, q, rgb) {
        if (!line) return;
        if (!line.face && c.trim())
          Object.assign(line, { x, y, face: family(f), size, color: hex(rgb) });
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
  return lines;
}

function copyDict(doc, old) {
  const obj = doc.newDictionary();
  if (old.isDictionary()) old.forEach((val, key) => obj.put(key, val));
  return obj;
}
function addLayer(doc, page, marks) {
  if (!marks.length) return;
  const obj = page.getObject();
  const resources = copyDict(doc, obj.getInheritable("Resources"));
  obj.put("Resources", resources);
  for (const type of ["Font", "XObject", "ExtGState"])
    resources.put(type, copyDict(doc, resources.get(type)));
  const put = (type, value) => {
    const dict = resources.get(type);
    let i = 0;
    while (!dict.get("Papira" + i).isNull()) i++;
    dict.put("Papira" + i, value);
    return "/Papira" + i;
  };
  const faces = new Map();
  const cmds = ["q", mu.Matrix.invert(page.getTransform()).join(" ") + " cm"];
  for (const m of marks) {
    const { x, y, w, h } = m;
    cmds.push("q");
    if (m.type === "text") {
      if (!faces.has(m.face))
        faces.set(
          m.face,
          put("Font", doc.addSimpleFont(font(m.face), "Latin")),
        );
      cmds.push(
        color(m.color) + " rg",
        "BT",
        faces.get(m.face) + " " + m.size + " Tf",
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
function apply(doc, page, item) {
  const edits = item.marks.filter((m) => m.original);
  if (edits.length) {
    if (page.getAnnotations().some((a) => a.getType() === "Redact"))
      throw Error("La página ya contiene marcas de censura pendientes.");
    for (const m of edits) {
      const [x, y, right, bottom] = m.original.box;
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
  );
}

export function preview(src, item, limit = 1750, detect = true) {
  const doc = new mu.PDFDocument(src.bytes);
  let p, pix;
  try {
    p = doc.loadPage(item.index);
    const [x, y, r, b] = p.getBounds(),
      width = r - x,
      height = b - y;
    if (!width || !height) throw Error("Dimensiones inválidas.");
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
    return { width, height, lines, png: pix.asPNG().slice() };
  } finally {
    pix?.destroy();
    p?.destroy();
    doc.destroy();
  }
}

export function exportPdf(sources, items, optimize) {
  const doc = new mu.PDFDocument(sources[0].bytes);
  const extra = new Map(),
    order = [];
  try {
    for (const item of items) {
      let index = item.index;
      if (item.source !== 0) {
        if (!extra.has(item.source))
          extra.set(
            item.source,
            new mu.PDFDocument(sources[item.source].bytes),
          );
        index = doc.countPages();
        doc.graftPage(-1, extra.get(item.source), item.index);
      }
      order.push(index);
      const p = doc.loadPage(index);
      try {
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
    const buf = doc.saveToBuffer(
      optimize
        ? "garbage=4,compress,compress-images,compress-fonts"
        : "garbage=2,compress",
    );
    try {
      return buf.asUint8Array().slice();
    } finally {
      buf.destroy();
    }
  } finally {
    doc.destroy();
    for (const d of extra.values()) d.destroy();
  }
}

export function demo(landscape) {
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
      text,
      y,
      size,
      face = "Helvetica",
      color = "#173730",
      x = 44,
    ) => ({ type: "text", x, y, text, size, face, color });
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
        ? [{ type: "image", x: 44, y: 157, w: 507, h: 222, bytes: landscape }]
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

export function replaceText(sources, items, query, value) {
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
        .filter((l) => !marks.some((m) => m.original?.id === l.id))
        .map((l) => ({ ...l, type: "text", original: l }));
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
