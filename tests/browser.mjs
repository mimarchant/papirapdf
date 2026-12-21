import mu from "mupdf";
import archive from "zlibjs/bin/unzip.min.js";
import { supportLinks } from "../src/support.ts";
import { formFixture } from "./form-fixture.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { demo, source, preview, exportPdf } from "../src/pdf.ts";

const offline = process.argv.includes("--offline");
let url = new URL("../dist-offline/index.html", import.meta.url).href;
if (!offline) {
  const { preview: serve } = await import("vite");
  const server = await serve({
    preview: { host: "127.0.0.1", port: 0, open: false },
  });
  url = server.resolvedUrls.local[0];
  test.after(() => server.close());
}
const isOCR = (path) => /tesseract|traineddata|worker\.min/.test(path);
const isPDF = (path) => /mupdf|papira-engine/.test(path);

async function openApp(t) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1400, height: 930 },
    offline,
  });
  page.setDefaultTimeout(15000);
  const requests = [];
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (!/^https?:/.test(req.url())) return;
    if (
      offline ||
      new URL(req.url()).origin !== new URL(url).origin ||
      req.method() !== "GET"
    )
      errors.push(req.url());
    requests.push(new URL(req.url()).pathname);
  });
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(url);
  await page.locator(".hero").waitFor();
  assert.equal(requests.some(isPDF), false);
  assert.equal(requests.some(isOCR), false);
  return { page, requests };
}

test("editor adds, undoes, restores and exports selectable Spanish text", async (t) => {
  const { page, requests } = await openApp(t);
  const click = (text) => page.getByText(text, { exact: true }).first().click();
  const enter = async (text) => {
    await page.locator(".surface textarea").fill(text);
    await page.keyboard.press("Enter");
    await page.getByTitle(text, { exact: true }).waitFor();
  };
  await click("Ver ejemplo");
  await page.getByTitle("Patagonia", { exact: true }).click();
  if (!offline) assert.ok(requests.some(isPDF));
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
  requests.length = 0;
  await page.reload();
  await page
    .getByText("Continuar con Patagonia.pdf", { exact: true })
    .waitFor();
  assert.equal(requests.some(isPDF), false);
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
  assert.equal(requests.some(isOCR), false);
});
test("Spanish OCR reads a local image", async (t) => {
  const { page, requests } = await openApp(t);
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
  await page.getByLabel("Texto reconocido").fill("Revisión de Ñuble");
  const word = await downloaded(page, "Guardar Word");
  assert.match(
    new TextDecoder().decode(
      new archive.Zlib.Unzip(word.bytes).decompress("word/document.xml"),
    ),
    /Revisión de Ñuble/,
  );
  if (!offline) assert.ok(requests.some(isOCR));
});

if (!offline) {
  test("an older draft remains accessible without fetching MuPDF on the home page", async (t) => {
    const { page, requests } = await openApp(t);
    await page.getByText("Ver ejemplo", { exact: true }).click();
    await page.getByTitle("Patagonia", { exact: true }).waitFor();
    await page.getByRole("switch").click();
    // Sprint 2 stored just the active session, without a title key.
    await page.waitForFunction(async () => {
      const db = await new Promise((resolve) => {
        const open = indexedDB.open("papira");
        open.onsuccess = () => resolve(open.result);
      });
      return new Promise((resolve) => {
        const tx = db.transaction("sessions", "readwrite");
        const store = tx.objectStore("sessions");
        const count = store.count("active");
        store.delete("title");
        tx.oncomplete = () => {
          db.close();
          resolve(count.result === 1);
        };
      });
    });
    requests.length = 0;
    await page.reload();
    const button = page.getByText("Continuar con el borrador local", {
      exact: true,
    });
    await button.waitFor();
    assert.equal(requests.some(isPDF), false);
    await button.click();
    await page.getByTitle("Patagonia", { exact: true }).waitFor();
  });
  test("cold landing page stays below 500 kB without engine assets", async (t) => {
    const { page, requests } = await openApp(t);
    const sizes = await page.evaluate(async () => {
      await document.fonts.ready;
      return [
        ...performance.getEntriesByType("navigation"),
        ...performance.getEntriesByType("resource"),
      ]
        .map(({ name, encodedBodySize, decodedBodySize }) => ({
          name,
          encodedBodySize,
          decodedBodySize,
        }))
        .filter((r) => r.name.startsWith(location.origin));
    });
    const bytes = sizes.reduce((sum, r) => sum + r.decodedBodySize, 0);
    const transferred = sizes.reduce((sum, r) => sum + r.encodedBodySize, 0);
    t.diagnostic(
      "Initial load: " +
        bytes +
        " bytes decoded, " +
        transferred +
        " bytes encoded",
    );
    assert.ok(bytes > 0 && bytes < 500000);
    assert.ok(requests.some((path) => path.endsWith(".js")));
    assert.equal(
      requests.some((path) => isPDF(path) || isOCR(path)),
      false,
    );
  });
  test("PDF download failure leaves the home page usable and allows retry", async (t) => {
    const { page, requests } = await openApp(t);
    await page.route("**/*.wasm", (route) => route.abort(), { times: 1 });
    const demo = page.getByText("Ver ejemplo", { exact: true });
    await demo.click();
    await page.getByRole("alert").getByRole("button").click();
    await demo.click();
    await page.getByTitle("Patagonia", { exact: true }).waitFor();
    assert.equal(requests.filter((url) => url.endsWith(".wasm")).length, 2);
    assert.equal(requests.some(isOCR), false);
  });
}

test("mobile toolbar fits narrow screens and exposes secondary actions", async (t) => {
  const { page } = await openApp(t);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByText("Probar con un ejemplo", { exact: true }).click();
  await page.getByTitle("Patagonia", { exact: true }).waitFor();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    assert.ok(
      await page
        .locator(".tools")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    const more = page.getByRole("button", { name: "Más herramientas" });
    await more.click();
    const menu = page.getByRole("dialog", { name: "Más herramientas" });
    await menu.getByRole("button", { name: "OCR" }).waitFor();
    const sign = menu.getByRole("button", { name: "Firmar", exact: true });
    await sign.click();
    await menu.waitFor({ state: "hidden" });
    await more.click();
    assert.equal(await sign.getAttribute("aria-pressed"), "true");
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
  }
});

if (!offline) {
  test("sitemap exposes pre-rendered pages with unique metadata and working editor shortcuts", async (t) => {
    const { page, requests } = await openApp(t);
    const get = async (path) => {
      const response = await page.request.get(new URL(path, url).href);
      assert.equal(response.status(), 200, path);
      return response.text();
    };
    const sitemap = await get("/sitemap.xml");
    const links = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (m) => new URL(m[1]),
    );
    assert.equal(links.length, 14);
    assert.ok(
      (await get("/robots.txt")).includes(links[0].origin + "/sitemap.xml"),
    );
    const titles = new Set(),
      descriptions = new Set();
    const home = await get("/");
    for (const link of links) {
      const html = await get(link.pathname);
      assert.match(html, /<h1[^>]*>[^<]+/);
      if (link.pathname !== "/")
        assert.ok(home.includes('href="' + link.pathname + '"'), link.pathname);
      assert.ok(html.includes('rel="canonical" href="' + link.href + '"'));
      const data = JSON.parse(
        html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1],
      );
      assert.ok(
        data["@graph"].some((item) => item["@type"] === "WebApplication"),
      );
      assert.ok(
        html.includes(
          'property="og:image" content="' + link.origin + '/papira.jpg"',
        ),
      );
      titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
      descriptions.add(html.match(/name="description" content="([^"]+)"/)[1]);
    }
    assert.equal(titles.size, links.length);
    assert.equal(descriptions.size, links.length);
    await page.goto(new URL("/numerar-pdf/", url).href);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Abrir PDF", exact: true }).click();
    await (
      await chooser
    ).setFiles({
      name: "ejemplo.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(demo()),
    });
    const checkbox = page.getByRole("checkbox", { name: /Numerar páginas/ });
    await checkbox.waitFor();
    assert.ok(await checkbox.isChecked());
    assert.equal(requests.some(isOCR), false);
  });
}

test("AcroForm fields allow editing, undo and export", async (t) => {
  const { page } = await openApp(t);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Abrir PDF", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "formulario.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(formFixture()),
  });
  await page.getByTitle("Rellenar Nombre").click();
  const form = page.getByRole("dialog", { name: "Rellenar formulario" });
  await form.getByLabel("Nombre").fill("Peña");
  await form.getByLabel("Acepto").check();
  await form.getByRole("combobox").selectOption("Perú");
  await form.getByRole("radio", { name: /PM/ }).check();
  await form.getByText("Aplicar cambios").click();
  await form.waitFor({ state: "hidden" });
  await page.keyboard.press("Control+z");
  await page.getByTitle("Rellenar Nombre").click();
  assert.equal(await form.getByLabel("Nombre").inputValue(), "");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+Shift+z");
  await page.getByTitle("Página siguiente").click();
  await page.getByTitle("Rellenar Notas").click();
  await form.getByLabel("Notas").fill("Segunda página");
  await form.getByText("Aplicar cambios").click();
  await form.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Descargar", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Guardar copia", { exact: true }).click();
  const pdf = source(await readFile(await (await download).path()));
  const values = (index) =>
    Object.fromEntries(
      preview(pdf, { index, marks: [] }, 280).fields.map((f) => [
        f.name,
        f.value,
      ]),
    );
  assert.deepEqual(values(0), {
    Nombre: "Peña",
    Acepto: "Yes",
    País: "Perú",
    Turno: "PM",
  });
  assert.equal(values(1).Notas, "Segunda página");
});

test("saved signatures are opt-in, reusable and removable separately from the PDF", async (t) => {
  const { page } = await openApp(t);
  async function showPad() {
    await page.getByText("Ver ejemplo", { exact: true }).click();
    await page.getByRole("button", { name: "Firmar", exact: true }).click();
    await page
      .getByRole("button", { name: "Crear o usar firma guardada" })
      .click();
  }
  await showPad();
  const dialog = page.getByRole("dialog", { name: "Mis firmas" });
  const save = dialog.getByRole("checkbox");
  assert.equal(await save.isChecked(), false);
  const pad = await dialog.locator("canvas").boundingBox();
  await page.mouse.move(pad.x + 50, pad.y + 54);
  await page.mouse.down();
  await page.mouse.move(pad.x + 90, pad.y + 26, { steps: 10 });
  await page.mouse.move(pad.x + 100, pad.y + 86, { steps: 12 });
  await page.mouse.move(pad.x + 280, pad.y + 50, { steps: 16 });
  await page.mouse.up();
  await save.check();
  await dialog.getByLabel("Nombre de la firma").fill("Prueba");
  await dialog.getByText("Guardar e insertar").click();
  await page.getByTitle("Firma", { exact: true }).waitFor();
  await page.reload();
  await showPad();
  await dialog.getByRole("button", { name: "Insertar Prueba" }).click();
  await page.getByTitle("Firma", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Firmar", exact: true }).click();
  await page
    .getByRole("button", { name: "Crear o usar firma guardada" })
    .click();
  await dialog.getByRole("button", { name: "Eliminar Prueba" }).click();
  await dialog
    .getByRole("button", { name: "Confirmar eliminación de Prueba" })
    .click();
  await dialog
    .getByRole("button", { name: "Insertar Prueba" })
    .waitFor({ state: "hidden" });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page.getByTitle("Firma", { exact: true }).waitFor();
});

if (!offline)
  test("PWA loads the editor and OCR with the network disabled and only caches app files", async (t) => {
    const { page } = await openApp(t);
    const manifest = await (
      await page.request.get(new URL("/manifest.webmanifest", url).href)
    ).json();
    assert.equal(manifest.display, "standalone");
    for (const icon of manifest.icons)
      assert.ok((await page.request.get(new URL(icon.src, url).href)).ok());
    await page
      .getByRole("button", { name: "Instalar Papira", exact: true })
      .first()
      .click();
    await page
      .getByText("Preparar para usar sin conexión", { exact: true })
      .click();
    await page.getByText("Listo para usar sin conexión").waitFor();
    await page.context().setOffline(true);
    await page.reload();
    await page.getByText("Ver ejemplo", { exact: true }).click();
    await page.getByTitle("Patagonia", { exact: true }).waitFor();
    await page.getByRole("button", { name: "OCR", exact: true }).click();
    await page.getByLabel("Texto reconocido").waitFor({ timeout: 30000 });
    assert.match(
      await page.getByLabel("Texto reconocido").inputValue(),
      /Puerto Natales/i,
    );
    await page.goto(new URL("/firmar-pdf/", url).href);
    await page.getByRole("heading", { name: "Firmar un PDF a mano" }).waitFor();
    const paths = await page.evaluate(async () => {
      const key = (await caches.keys()).find((key) =>
        key.startsWith("papira-offline-"),
      );
      return (await (await caches.open(key)).keys()).map(
        (r) => new URL(r.url).pathname,
      );
    });
    assert.ok(
      paths.every(
        (p) =>
          p.startsWith("/assets/") ||
          p.endsWith("/") ||
          /^\/(icon-\d+.png|manifest.webmanifest|favicon.svg)$/.test(p),
      ),
    );
    await page.context().setOffline(false);
    await page
      .getByRole("button", { name: "Instalar Papira", exact: true })
      .first()
      .click();
    await page.getByText("Quitar descarga sin conexión").click();
    await page.getByText("Preparar para usar sin conexión").waitFor();
  });

test("comparison marks visual changes and missing pages, without replacing the editor session", async (t) => {
  const { page, requests } = await openApp(t);
  const original = demo();
  const pages = [0, 1].map((index) => ({
    source: 0,
    index,
    marks: [],
    rotation: 0,
  }));
  pages[1].marks.push({ type: "cover", x: 40, y: 75, w: 210, h: 80 });
  const changed = exportPdf([source(original)], pages, true);
  const file = (data, name) => ({
    name,
    mimeType: "application/pdf",
    buffer: Buffer.from(data),
  });
  await page.getByRole("button", { name: "Comparar PDF", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Comparar PDF" });
  await dialog
    .getByLabel("Original", { exact: true })
    .setInputFiles(file(original, "A.pdf"));
  await dialog
    .getByLabel("Nueva versión", { exact: true })
    .setInputFiles(file(changed, "B.pdf"));
  const start = () =>
    dialog.getByRole("button", { name: "Comparar", exact: true }).click();
  await start();
  await dialog.getByText("Páginas con cambios · 2 / 3").waitFor();
  assert.equal(
    await dialog.locator("option:checked").innerText(),
    "1 · Sin cambios visibles",
  );
  await dialog.getByText("Siguiente cambio").click();
  await dialog.locator(".diff-page svg path").first().waitFor();
  assert.equal(
    await dialog.locator("option:checked").innerText(),
    "2 · Con cambios",
  );
  await dialog.getByText("Resaltar").click();
  assert.equal(await dialog.locator(".diff-page svg").count(), 0);
  await dialog.getByText("Siguiente cambio").click();
  await dialog.locator(".diff-empty").waitFor();
  assert.equal(
    await dialog.locator(".diff-empty").innerText(),
    "Página eliminada",
  );
  await page.keyboard.press("Escape");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles(file(original, "A.pdf"));
  await page.getByTitle("Patagonia", { exact: true }).click();
  await page.locator(".surface textarea").fill("Chiloé");
  await page.keyboard.press("Enter");
  await page.getByTitle("Chiloé", { exact: true }).waitFor();
  await page.locator(".compare-editor").click();
  await dialog
    .getByLabel("Nueva versión", { exact: true })
    .setInputFiles(file(original, "A.pdf"));
  await start();
  await dialog.getByText("Páginas con cambios · 1 / 3").waitFor();
  await dialog.locator(".diff-page svg path").first().waitFor();
  await page.keyboard.press("Escape");
  await page.getByTitle("Chiloé", { exact: true }).waitFor();
  assert.equal(requests.some(isOCR), false);
});

test("drag and keyboard reorder share history and export order", async (t) => {
  const { page } = await openApp(t);
  await page.getByText("Ver ejemplo", { exact: true }).click();
  await page.getByTitle("Patagonia", { exact: true }).waitFor();
  const rows = page.locator(".pages .row");
  const first = await rows.first().boundingBox(),
    last = await rows.last().boundingBox();
  await page.mouse.move(first.x + 42, first.y + 45);
  await page.mouse.down();
  await page.mouse.move(last.x + 42, last.y + 55, { steps: 9 });
  await page.mouse.up();
  const active = () =>
    page.locator(".row[aria-pressed=true]").getAttribute("aria-label");
  assert.equal(await active(), "Página 3");
  await page.keyboard.press("Control+z");
  assert.equal(await active(), "Página 1");
  await page.keyboard.press("Control+Shift+z");
  assert.equal(await active(), "Página 3");
  await rows.last().press("Alt+ArrowUp");
  assert.equal(await active(), "Página 2");
  await page.keyboard.press("Control+s");
  const download = page.waitForEvent("download");
  await page.getByText("Guardar copia", { exact: true }).click();
  const pdf = source(await readFile(await (await download).path()));
  const headings = [0, 1, 2].map((index) =>
    preview(pdf, { index, marks: [] }, 100).lines.map((l) => l.text),
  );
  for (const [i, name] of ["La ruta", "Patagonia", "Bitácora"].entries())
    assert.ok(headings[i].includes(name));
});

test("English persists across reloads and language changes keep edits", async (t) => {
  const { page } = await openApp(t);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await btn("Switch to English").click();
  await btn("Open PDF").waitFor();
  await page.reload();
  await btn("Try an example").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  if (!offline) {
    await page.getByRole("link", { name: "View guide for Merge PDFs" }).click();
    await page
      .getByRole("heading", { name: "Merge PDFs", exact: true })
      .waitFor();
    await btn("Choose files").waitFor();
    await page.getByRole("link", { name: "All tools" }).click();
  }
  await btn("Try an example").click();
  await page.getByTitle("Patagonia", { exact: true }).click();
  await page.locator(".surface textarea").fill("Bío Bío");
  await page.keyboard.press("Enter");
  await page.getByTitle("Bío Bío", { exact: true }).waitFor();
  await page.setViewportSize({ width: 360, height: 760 });
  await btn("More tools").click();
  await btn("Cambiar a español").click();
  await btn("Comparar PDF").waitFor();
  await page.keyboard.press("Escape");
  await btn("Descargar").waitFor();
  await page.getByTitle("Bío Bío", { exact: true }).waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "es");
});

test("mobile drag handle moves pages without triggering a tap", async (t) => {
  const { page } = await openApp(t);
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Probar con un ejemplo", { exact: true }).click();
  await page.getByTitle("Patagonia", { exact: true }).waitFor();
  await page.getByTitle("Páginas", { exact: true }).click();
  const first = await page.locator(".grip").first().boundingBox();
  const x = first.x + first.width / 2,
    y = first.y + first.height / 2;
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (let dy = 10; dy <= 125; dy += 10)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y + dy }],
    });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page
    .locator('.row[aria-pressed=true][aria-label="Página 2"]')
    .waitFor();
  await page.getByTitle("Deshacer", { exact: true }).click();
  await page
    .locator('.row[aria-pressed=true][aria-label="Página 1"]')
    .waitFor();
});

test("support is opt-in, bilingual and never required to download", async (t) => {
  const { page } = await openApp(t);
  const { loadEnv } = await import("vite");
  const env = loadEnv("production", process.cwd());
  const links = offline
    ? []
    : supportLinks({
        paypal: env.VITE_PAYPAL_ME_URL,
        mercadoPago: env.VITE_MERCADO_PAGO_URL,
        sponsors: env.VITE_GITHUB_SPONSORS_URL,
      });
  const trigger = page.locator("header .support-trigger");
  const invite = page.locator(".support-invite");
  const btn = (name) => page.getByRole("button", { name, exact: true });
  assert.equal(await trigger.count(), links.length ? 1 : 0);
  if (links.length) {
    for (const width of [320, 390, 540, 851, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      assert.ok(
        await page
          .locator("header")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
    }
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Invítame un café" });
    await dialog.waitFor();
    const destinations = await dialog
      .locator("a")
      .evaluateAll((anchors) => anchors.map((a) => [a.href, a.target, a.rel]));
    assert.deepEqual(
      destinations,
      links.map((p) => [p.href, "_blank", "noopener noreferrer"]),
    );
    await page.keyboard.press("Escape");
    await btn("Switch to English").click();
    await trigger.click();
    await page.getByRole("dialog", { name: "Buy me a coffee" }).waitFor();
    await btn("Close").click();
    await btn("Cambiar a español").click();
    await page.reload();
  }
  await btn("Ver ejemplo").click();
  await page.getByTitle("Patagonia", { exact: true }).waitFor();
  await page.setViewportSize({ width: 360, height: 740 });
  await btn("Descargar").click();
  const exporting = page.locator("dialog[open]");
  await exporting.locator("select").first().selectOption("range");
  await exporting.getByPlaceholder("1, 3-5").fill("0");
  await btn("Guardar copia").click();
  await exporting.locator(".error").waitFor();
  assert.equal(await invite.count(), 0);
  await exporting.locator("select").first().selectOption("all");
  const save = async () => {
    const download = page.waitForEvent("download");
    await btn("Guardar copia").click();
    assert.match((await download).suggestedFilename(), /\.pdf$/);
    await exporting.waitFor({ state: "hidden" });
  };
  await save();
  if (links.length) {
    await invite.getByRole("button", { name: "Cerrar aviso" }).click();
    await btn("Más herramientas").click();
    await btn("Invítame un café").click();
    await page.getByRole("dialog", { name: "Invítame un café" }).waitFor();
    await page.keyboard.press("Escape");
    await btn("Descargar").click();
    await save();
  }
  assert.equal(await invite.count(), 0);
});

async function downloaded(page, name) {
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  const file = await event;
  return {
    name: file.suggestedFilename(),
    bytes: new Uint8Array(await readFile(await file.path())),
  };
}
test("protected PDF export checks confirmation and clears both secrets between downloads", async (t) => {
  const { page } = await openApp(t);
  const choose = page.waitForEvent("filechooser");
  await page.getByText("Proteger PDF", { exact: true }).click();
  await (
    await choose
  ).setFiles({
    name: "viaje.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(demo()),
  });
  const password = "Otoño con lluvia, 2026!";
  await page.getByLabel("Contraseña de apertura").fill(password);
  await page.getByLabel("Repetir contraseña").fill("otra");
  await page.getByRole("button", { name: "Guardar copia" }).click();
  await page.getByText("Las contraseñas no coinciden.").waitFor();
  await page.getByLabel("Repetir contraseña").fill(password);
  const out = await downloaded(page, "Guardar copia");
  assert.equal(out.name, "viaje-protegido.pdf");
  const pdf = new mu.PDFDocument(out.bytes);
  assert.ok(pdf.needsPassword());
  assert.ok(pdf.authenticatePassword(password));
  assert.equal(pdf.countPages(), 3);
  pdf.destroy();
  await page.getByRole("button", { name: "Descargar", exact: true }).click();
  const check = page.getByRole("checkbox", { name: "Proteger con contraseña" });
  assert.equal(await check.isChecked(), false);
  await check.check();
  for (const label of ["Contraseña de apertura", "Repetir contraseña"])
    assert.equal(await page.getByLabel(label).inputValue(), "");
});

test("Word export contains text edited in the browser and the original photo", async (t) => {
  const { page } = await openApp(t);
  await page.getByText("Ver ejemplo", { exact: true }).click();
  await page.getByTitle("Patagonia", { exact: true }).click();
  await page.locator(".surface textarea").fill("Ñuble & Sur");
  await page.keyboard.press("Enter");
  await page.getByTitle("Ñuble & Sur", { exact: true }).waitFor();
  await page.keyboard.press("Control+s");
  await page.locator("dialog[open] select").first().selectOption("word");
  const file = await downloaded(page, "Guardar Word");
  assert.equal(file.name, "Patagonia.docx");
  const body = new TextDecoder().decode(
    new archive.Zlib.Unzip(file.bytes).decompress("word/document.xml"),
  );
  assert.match(body, /Ñuble &amp; Sur/);
  assert.match(body, /<w:drawing>/);
});

test("scanner captures two pages, crops, rotates and releases camera tracks", async (t) => {
  const { page } = await openApp(t);
  await page.setViewportSize({ width: 360, height: 750 });
  await page.evaluate(() => {
    window.testTracks = [];
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        async getUserMedia({ audio }) {
          if (audio) throw new Error("Unexpected microphone request");
          const canvas = document.createElement("canvas");
          canvas.width = 420;
          canvas.height = 280;
          const stream = canvas.captureStream(12);
          const track = stream.getVideoTracks()[0];
          window.testTracks.push(track);
          const ctx = canvas.getContext("2d");
          const timer = setInterval(() => {
            if (track.readyState === "ended") return clearInterval(timer);
            ctx.fillStyle = "orange";
            ctx.fillRect(0, 0, 420, 280);
            ctx.fillStyle = "black";
            ctx.fillText("Papira", 150, 100);
          }, 60);
          return stream;
        },
      },
    });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByText("Escanear con cámara", { exact: true }).first().click();
  await button("Capturar").click();
  await button("Grises").click();
  await button("Esquina superior izquierda").press("ArrowRight");
  await button("Girar").click();
  assert.deepEqual(
    await page.evaluate(() => window.testTracks.map((t) => t.readyState)),
    ["ended"],
  );
  await button("Otra página").click();
  await button("Capturar").click();
  await button("Usar páginas (2)").click();
  await button("Descargar").click();
  const { bytes } = await downloaded(page, "Guardar copia");
  const src = source(bytes);
  assert.equal(src.count, 2);
  const first = preview(src, { index: 0, marks: [] }, 160, false);
  assert.ok(first.width < first.height && first.height < 420);
  assert.deepEqual(
    await page.evaluate(() => window.testTracks.map((t) => t.readyState)),
    ["ended", "ended"],
  );
});
test("scanner works with a local photo when camera permission is denied", async (t) => {
  const { page } = await openApp(t);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        },
      },
    }),
  );
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.getByText("Scan with camera", { exact: true }).first().click();
  await page.getByText(/Camera unavailable/).waitFor();
  await page.locator("dialog[open] input[type=file]").setInputFiles({
    name: "test.jpg",
    mimeType: "image/jpeg",
    buffer: await readFile(new URL("../public/papira.jpg", import.meta.url)),
  });
  await page.getByRole("button", { name: "Use pages (1)" }).click();
  await page.getByRole("button", { name: "Download", exact: true }).waitFor();
});

test("camera permission resolving after dismissal releases the stream without opening a file", async (t) => {
  const { page, requests } = await openApp(t);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: () =>
          new Promise((resolve) => {
            window.grantCamera = () => {
              const stream = document.createElement("canvas").captureStream();
              window.lateTrack = stream.getVideoTracks()[0];
              resolve(stream);
            };
          }),
      },
    });
  });
  await page.getByText("Escanear con cámara", { exact: true }).first().click();
  await page
    .getByRole("dialog", { name: "Escanear con cámara" })
    .getByRole("button", { name: "Cerrar" })
    .click();
  await page.evaluate(() => window.grantCamera());
  await page.waitForFunction(() => window.lateTrack.readyState === "ended");
  assert.equal(requests.some(isPDF), false);
  assert.equal(await page.locator("dialog[open]").count(), 0);
});

test("searchable OCR downloads a mixed document with readable scans, blank pages and digital text", async (t) => {
  const { page } = await openApp(t);
  const images = await page.evaluate(() =>
    ["Valdivia 123", "Puerto Montt 456", ""].map((text) => {
      const c = document.createElement("canvas");
      c.width = 1200;
      c.height = 500;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "black";
      ctx.font = "bold 64px sans-serif";
      if (text) {
        ctx.fillText("Ciudades de Chile", 70, 130);
        ctx.fillText(text, 70, 275);
      }
      return c.toDataURL().split(",")[1];
    }),
  );
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Reconocer texto", { exact: true }).click();
  await (
    await chooser
  ).setFiles([
    ...images.map((data, i) => ({
      name: "foto" + i + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(data, "base64"),
    })),
    {
      name: "ejemplo.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(demo()),
    },
  ]);
  await btn("PDF completo").click();
  await btn("Crear PDF con texto (6)").click();
  await btn("Cancelar").click();
  await btn("Crear PDF con texto (6)").click();
  await btn("Descargar PDF").waitFor({ timeout: 35000 });
  const counts = await page.locator("dialog[open] dd").allTextContents();
  assert.deepEqual(counts, ["2", "3", "1"]);
  const file = await downloaded(page, "Descargar PDF");
  assert.equal(file.name, "foto0-OCR.pdf");
  const pdf = new mu.PDFDocument(file.bytes);
  try {
    assert.equal(pdf.countPages(), 6);
    for (const [index, query] of [
      [0, "Valdivia 123"],
      [1, "Puerto Montt 456"],
      [3, "Patagonia"],
    ]) {
      const p = pdf.loadPage(index);
      const text = p.toStructuredText();
      try {
        assert.equal(text.search(query).length, 1, text.asText());
      } finally {
        text.destroy();
        p.destroy();
      }
    }
  } finally {
    pdf.destroy();
  }
  await page.keyboard.press("Escape");
  await btn("Descargar").waitFor();
});

test("scanner detects a trapezoid, previews perspective and preserves manual control", async (t) => {
  const { page } = await openApp(t);
  await page.setViewportSize({ width: 360, height: 780 });
  const image = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 700;
    c.height = 900;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#352a1c";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#fafafa";
    ctx.beginPath();
    ctx.moveTo(112, 80);
    ctx.lineTo(580, 135);
    ctx.lineTo(645, 833);
    ctx.lineTo(61, 799);
    ctx.fill();
    ctx.fillStyle = "black";
    ctx.font = "bold 40px sans-serif";
    ctx.fillText("Papira", 200, 250);
    return c.toDataURL().split(",")[1];
  });
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await page.getByText("Escanear con cámara", { exact: true }).first().click();
  await page.locator("dialog[open] input[type=file]").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: Buffer.from(image, "base64"),
  });
  await btn("Auto").waitFor();
  const point = btn("Esquina superior izquierda");
  const pos = () => point.evaluate((el) => parseFloat(el.style.left));
  assert.ok(Math.abs((await pos()) - 16) < 1);
  await btn("Foto completa").click();
  assert.equal(await pos(), 0);
  await btn("Auto").click();
  await point.press("ArrowRight");
  assert.ok(Math.abs((await pos()) - 17) < 1);
  await btn("Vista previa").click();
  await btn("Ajustar bordes").waitFor();
  assert.equal(await point.isVisible(), false);
  await btn("Usar páginas (1)").click();
  await btn("Descargar").click();
  const { bytes } = await downloaded(page, "Guardar copia");
  const view = preview(source(bytes), { index: 0, marks: [] }, 200, false);
  assert.ok(
    view.width > 510 &&
      view.width < 550 &&
      view.height > 690 &&
      view.height < 740,
  );
});

test("English export opens full-document OCR directly", async (t) => {
  const { page } = await openApp(t);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await btn("Switch to English").click();
  await btn("Try an example").click();
  await page.getByTitle("Patagonia", { exact: true }).waitFor();
  await btn("Download").click();
  await page.locator("dialog[open] select").first().selectOption("ocr");
  await btn("Continue with OCR").click();
  await btn("Create searchable PDF (3)").waitFor();
  await page.keyboard.press("Escape");
  await btn("Download").waitFor();
});
