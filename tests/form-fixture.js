import mu from "mupdf";

// A real AcroForm with text, checkbox, radio, combo and read-only widgets.
export function formFixture() {
  const pdf = new mu.PDFDocument();
  try {
    const fields = pdf.newArray();
    const font = pdf.addSimpleFont(new mu.Font("Helvetica"), "Latin");
    const appearance = pdf.newString("/Helv 12 Tf 0 g");
    pdf
      .getTrailer()
      .get("Root")
      .put("AcroForm", {
        Fields: fields,
        DA: appearance,
        DR: { Font: { Helv: font } },
      });
    for (let i = 0; i < 2; i++) {
      const page = pdf.addPage([0, 0, 400, 540], 0, {}, "");
      pdf.insertPage(-1, page);
      const annots = pdf.newArray();
      page.put("Annots", annots);
      function widget(type, name, x, y, props = {}, width = 210) {
        const ref = pdf.addObject({
          Type: "Annot",
          Subtype: "Widget",
          FT: type,
          F: 4,
          T: pdf.newString(name),
          Rect: [x, y, x + width, y + 24],
          P: page,
          DA: appearance,
          ...props,
        });
        annots.push(ref);
        if (!props.Parent) fields.push(ref);
        return ref;
      }
      if (i === 1) {
        widget("Tx", "Notas", 30, 415, { Ff: 4096 });
        continue;
      }
      widget("Tx", "Nombre", 30, 450, { MaxLen: 30 });
      widget("Tx", "Solo lectura", 30, 410, { Ff: 1 });
      const mark = pdf.addStream("0 0 24 24 re f", {
        Type: "XObject",
        Subtype: "Form",
        BBox: [0, 0, 24, 24],
      });
      const empty = pdf.addStream("0 0 24 24 re S", {
        Type: "XObject",
        Subtype: "Form",
        BBox: [0, 0, 24, 24],
      });
      widget(
        "Btn",
        "Acepto",
        30,
        350,
        { AP: { N: { Yes: mark, Off: empty } }, V: "Off", AS: "Off" },
        24,
      );
      widget("Ch", "País", 30, 295, {
        Ff: 131072,
        Opt: [pdf.newString("Chile"), pdf.newString("Perú")],
        V: pdf.newString("Chile"),
      });
      const group = pdf.addObject({
        FT: "Btn",
        T: pdf.newString("Turno"),
        Ff: 32768,
        V: "AM",
      });
      fields.push(group);
      const kids = ["AM", "PM"].map((name, n) =>
        widget(
          "Btn",
          "",
          30 + 100 * n,
          235,
          {
            Parent: group,
            Ff: 32768,
            AP: { N: { [name]: mark, Off: empty } },
            AS: n ? "Off" : "AM",
          },
          24,
        ),
      );
      for (const kid of kids) kid.delete("T");
      group.put("Kids", kids);
    }
    const b = pdf.saveToBuffer();
    try {
      return b.asUint8Array().slice();
    } finally {
      b.destroy();
    }
  } finally {
    pdf.destroy();
  }
}
