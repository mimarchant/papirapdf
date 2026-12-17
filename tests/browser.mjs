import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { source, preview } from "../src/pdf.ts";

const url = new URL("../dist/index.html", import.meta.url).href;
async function offlinePage(t) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1400, height: 930 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(url);
  return page;
}

test("standalone editor adds, undoes, restores and exports selectable Spanish text", async (t) => {
  const page = await offlinePage(t);
  const click = (text) => page.getByText(text, { exact: true }).first().click();
  const enter = async (text) => {
    await page.locator(".surface textarea").fill(text);
    await page.keyboard.press("Enter");
    await page.getByTitle(text, { exact: true }).waitFor();
  };
  await click("Ver ejemplo");
  await page.getByTitle("Patagonia", { exact: true }).click();
  await enter("Pucón");
  await click("Texto");
  const line = "Añadido en Ñuñoa";
  await enter(line);
  await page.keyboard.press("Control+z");
  await page.getByTitle(line).waitFor({ state: "hidden" });
  await page.keyboard.press("Control+Shift+z");
  await page.getByTitle(line).waitFor();
  await click("Autoguardado");
  await page.waitForFunction(async () => {
    const req = indexedDB.open("papira");
    return new Promise((resolve) => {
      req.onsuccess = () => {
        const db = req.result;
        const read = db
          .transaction("sessions")
          .objectStore("sessions")
          .get("active");
        read.onsuccess = () => {
          resolve(!!read.result);
          db.close();
        };
      };
    });
  });
  await page.reload();
  await click("Continuar con Patagonia.pdf");
  await page.getByTitle(line).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Texto");
  await enter("Edición móvil");
  await page.keyboard.press("Control+s");
  const download = page.waitForEvent("download");
  await click("Guardar copia");
  const pdf = source(await readFile(await (await download).path()));
  const lines = preview(pdf, { index: 0, marks: [] }, 200).lines.map(
    (l) => l.text,
  );
  for (const text of ["Pucón", line, "Edición móvil"])
    assert.ok(lines.includes(text));
  assert.ok(!lines.includes("Patagonia"));
});
test("offline Spanish OCR reads a local image", async (t) => {
  const page = await offlinePage(t);
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 420;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1200, 420);
    ctx.fillStyle = "black";
    ctx.font = "60px sans-serif";
    ctx.fillText("Papira reconoce texto", 60, 120);
    ctx.fillText("Prueba de lectura 123", 60, 220);
    return canvas.toDataURL().split(",")[1];
  });
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Reconocer texto", { exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "scan.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await page.getByLabel("Texto reconocido").waitFor({ state: "visible" });
  const text = await page.getByLabel("Texto reconocido").inputValue();
  assert.match(text, /123/);
});
