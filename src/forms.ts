import { PDFWidget, type PDFPage } from "mupdf";
import type { Answers, FormField } from "./model.ts";

function describe(widget: PDFWidget): FormField | undefined {
  // Invisible, hidden and no-view annotations should not become visible inputs.
  if (widget.isReadOnly() || widget.getFlags() & (1 | 2 | 32)) return;
  const flags = widget.getFieldFlags();
  const name = widget.getName();
  if (!name) return;
  const box = widget.getBounds();
  if (!box.every(Number.isFinite) || box[2] <= box[0] || box[3] <= box[1])
    return;
  const base = {
    name,
    label: widget.getLabel() || name,
    box,
    required: Boolean(flags & PDFWidget.FIELD_IS_REQUIRED),
  };
  if (widget.isText()) {
    if (widget.isPassword() || flags & PDFWidget.TX_FIELD_IS_FILE_SELECT)
      return;
    return {
      ...base,
      kind: "text",
      value: widget.getValue() || "",
      maxLength: widget.getMaxLen() || undefined,
      multiline: widget.isMultiline(),
    };
  }
  if (widget.isChoice() && !(flags & PDFWidget.CH_FIELD_IS_MULTI_SELECT)) {
    const values = widget.getOptions(true);
    const choices = widget
      .getOptions()
      .map((label, i) => ({ label, value: values[i] ?? label }));
    if (choices.length)
      return {
        ...base,
        kind: "choice",
        value: widget.getValue() || "",
        choices,
      };
  }
  if (widget.isCheckbox() || widget.isRadioButton()) {
    let option = "";
    const states = widget.getObject().get("AP", "N");
    if (states.isDictionary())
      states.forEach((_, key) => {
        if (key !== "Off") option = String(key);
      });
    if (!option) return;
    return {
      ...base,
      kind: widget.isCheckbox() ? "checkbox" : "radio",
      value: widget.getValue() || "Off",
      option,
    };
  }
}

export function formFields(
  page: PDFPage,
  answers: Answers = [],
  detect = true,
) {
  if (!detect && !answers.length) return [];
  const changes = new Map(answers);
  const fields: FormField[] = [];
  let changed = false;
  for (const widget of page.getWidgets()) {
    let field;
    try {
      field = describe(widget);
    } catch {
      continue;
    }
    if (!field) continue;
    const value = changes.get(field.name);
    if (value !== undefined && value !== field.value) {
      let ok = true;
      if (field.kind === "text") ok = !!widget.setTextValue(value);
      else if (field.kind === "choice") ok = !!widget.setChoiceValue(value);
      else if (
        value === field.option ||
        (field.kind === "checkbox" &&
          value === "Off" &&
          field.value === field.option)
      ) {
        ok = !!widget.toggle();
      }
      if (!ok) throw Error("Revisa el valor de «" + field.label + "».");
      changed = true;
    }
    fields.push({ ...field, value: value ?? field.value });
  }
  if (changed) page.update();
  return fields;
}
