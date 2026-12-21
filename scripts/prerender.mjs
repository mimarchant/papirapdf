import { createServer } from "vite";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { createPinia } from "pinia";
import { createHash } from "node:crypto";
import { readdir, mkdir, readFile, writeFile } from "node:fs/promises";

const origin = "https://papirapdf.mimarchtt.workers.dev";
const template = await readFile("dist/index.html", "utf8");
const escape = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
function metadata(page, url) {
  const title = page
    ? page.title + " gratis | Papira"
    : "Papira | Editor de PDF gratis y privado en español";
  const description =
    page?.description ??
    "Edita texto, une documentos, firma y convierte imágenes a PDF gratis. Usa OCR en español sin registrarte ni subir tus archivos a la nube.";
  const image = origin + "/papira.jpg";
  const graph = [
    {
      "@type": "WebSite",
      "@id": origin + "/#website",
      url: origin + "/",
      name: "Papira",
      inLanguage: "es",
    },
    {
      "@type": "WebApplication",
      "@id": origin + "/#editor",
      name: "Papira",
      url: origin + "/",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      inLanguage: "es",
      offers: { "@type": "Offer", price: 0, priceCurrency: "CLP" },
    },
    {
      "@type": "WebPage",
      name: title,
      description,
      url,
      inLanguage: "es",
      isPartOf: { "@id": origin + "/#website" },
      mainEntity: { "@id": origin + "/#editor" },
    },
  ];
  const tags = {
    "og:type": "website",
    "og:site_name": "Papira",
    "og:title": title,
    "og:description": description,
    "og:url": url,
    "og:image": image,
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:image:alt":
      "Papira, editor de PDF con la guía de ejemplo de la Patagonia",
    "twitter:card": "summary_large_image",
    "twitter:title": title,
    "twitter:description": description,
    "twitter:image": image,
    description,
  };
  return [
    "<title>" + escape(title) + "</title>",
    '<link rel="canonical" href="' + url + '">',
    ...Object.entries(tags).map(
      ([key, val]) =>
        `<meta ${key.startsWith("og:") ? "property" : "name"}="${key}" content="${escape(val)}">`,
    ),
    '<script type="application/ld+json">' +
      JSON.stringify({
        "@context": "https://schema.org",
        "@graph": graph,
      }).replaceAll("<", "\\u003c") +
      "</script>",
  ].join("\n    ");
}

// Render the same Vue tree used by the client. Production only serves files.
const vite = await createServer({
  mode: "production",
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { default: App } = await vite.ssrLoadModule("/src/App.vue");
  const { tools, toolPath } = await vite.ssrLoadModule("/src/tools.ts");
  const urls = [];
  for (const landing of [undefined, ...tools]) {
    const path = landing ? toolPath(landing) : "/";
    const url = origin + path;
    const html = await renderToString(
      createSSRApp(App, { landing }).use(createPinia()),
    );
    const out = template
      .replace(
        "</head>",
        '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png"><meta name="theme-color" content="#faf9f4"></head>',
      )
      .replace(/<title>.*?<\/title>/, () => metadata(landing, url))
      .replace(
        '<div id="app"></div>',
        () => '<div id="app">' + html + "</div>",
      );
    if (!out.includes("<h1") || !out.includes('rel="canonical"'))
      throw Error("Página incompleta " + url);
    await mkdir("dist" + path, { recursive: true });
    await writeFile("dist" + path + "index.html", out);
    urls.push(url);
  }
  await writeFile(
    "dist/sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => "  <url><loc>" + url + "</loc></url>").join("\n")}
</urlset>\n`,
  );
  await writeFile(
    "dist/robots.txt",
    `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`,
  );
  const files = [
    ...urls.map((url) => new URL(url).pathname),
    "/manifest.webmanifest",
    "/icon-192.png",
    "/icon-512.png",
    "/favicon.svg",
    ...(await readdir("dist/assets")).sort().map((file) => "/assets/" + file),
  ];
  const worker = await readFile("scripts/sw.js", "utf8");
  const hash = createHash("sha256").update(worker);
  for (const path of files)
    hash
      .update(path)
      .update(
        await readFile(
          "dist" + path + (path.endsWith("/") ? "index.html" : ""),
        ),
      );
  const version = hash.digest("hex").slice(0, 16);
  await writeFile(
    "dist/sw.js",
    "const version=" +
      JSON.stringify(version) +
      ",files=" +
      JSON.stringify(files) +
      ";\n" +
      worker,
  );
  console.log("Papira · " + urls.length + " páginas estáticas");
} finally {
  await vite.close();
}
