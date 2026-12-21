import { ref, watchEffect } from "vue";
import { english } from "./en";
import type { ToolPage } from "./tools";
export const language = ref<"es" | "en">("es");
const storageKey = "papira.language";
export function t(key = ""): string {
  if (language.value === "es") return key;
  if (Object.hasOwn(english, key)) return english[key];
  for (const [es, en] of prefixes) {
    if (key.startsWith(es)) return en + t(key.slice(es.length));
  }
  return key
    .replace(
      /^El reemplazo sobrepasa el margen de la página (\d+)\. Prueba con un texto más corto\.$/,
      "The replacement exceeds the margin on page $1. Try a shorter text.",
    )
    .replace(/^Revisa el valor de «(.*)»\.$/, "Check the value of “$1”.");
}
const prefixes = [
  ["No se pudo abrir el PDF. ", "Could not open the PDF. "],
  ["No se pudo insertar la imagen. ", "Could not insert the image. "],
  [
    "Carácter no compatible con la fuente latina: ",
    "Unsupported character in the Latin font: ",
  ],
  ["Reconociendo texto · ", "Recognizing text · "],
  ["Reemplazos realizados: ", "Replacements: "],
] as const;

export function switchLanguage() {
  language.value = language.value === "es" ? "en" : "es";
  try {
    localStorage.setItem(storageKey, language.value);
  } catch {
    /* storage is optional */
  }
}
// Start in the language of the prerendered page, then restore preferences after hydration.
export function initLanguage(landing?: ToolPage) {
  const title = document.title;
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="description"]',
  );
  const description = meta?.content ?? "";
  try {
    if (localStorage.getItem(storageKey) === "en") language.value = "en";
  } catch {
    /* private window */
  }
  watchEffect(() => {
    const en = language.value === "en";
    document.documentElement.lang = language.value;
    document.title = en
      ? landing
        ? t(landing.title) + " for free | Papira"
        : "Papira | Free private PDF editor"
      : title;
    if (meta)
      meta.content = en
        ? landing
          ? t(landing.description)
          : "Edit, compare, merge and sign PDFs in your browser. No sign-up or uploads."
        : description;
  });
}
