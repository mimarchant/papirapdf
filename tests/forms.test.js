import test from "node:test";
import assert from "node:assert/strict";
import { formFixture } from "./form-fixture.js";
import { demo, source, preview, exportPdf } from "../src/pdf.ts";
const form = source(formFixture());
const blank = { source: 0, rotation: 0, marks: [], index: 0 };
const filled = {
  ...blank,
  answers: [
    ["Nombre", "María Ñuñoa"],
    ["Acepto", "Yes"],
    ["País", "Perú"],
    ["Turno", "PM"],
    ["Notas", "Segunda página"],
  ],
};
function values(src, index = 0) {
  return Object.fromEntries(
    preview(src, { ...blank, index }, 240).fields.map((f) => [f.name, f.value]),
  );
}
test("AcroForm values survive reordering and export, without modifying the source", () => {
  const original = values(form);
  assert.equal(original.Acepto, "Off");
  assert.equal(original["Solo lectura"], undefined);
  const copy = source(
    exportPdf([form], [{ ...filled, index: 1 }, filled], true),
  );
  assert.deepEqual(values(copy, 1), {
    Nombre: "María Ñuñoa",
    Acepto: "Yes",
    País: "Perú",
    Turno: "PM",
  });
  assert.equal(values(copy, 0).Notas, "Segunda página");
  assert.deepEqual(values(form), original);
  const cleared = source(
    exportPdf(
      [copy],
      [
        {
          ...blank,
          index: 1,
          answers: [
            ["Acepto", "Off"],
            ["Nombre", ""],
          ],
        },
      ],
      true,
    ),
  );
  assert.equal(values(cleared).Nombre, "");
  assert.equal(values(cleared).Acepto, "Off");
});
test("appended forms keep visible answers after grafting", () => {
  const copy = source(
    exportPdf([source(demo()), form], [blank, { ...filled, source: 1 }], true),
  );
  const view = preview(copy, { ...blank, index: 1 }, 300);
  assert.ok(view.lines.some((line) => line.text === "María Ñuñoa"));
  assert.equal(view.fields.length, 0);
});
