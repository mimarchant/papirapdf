<script setup lang="ts">
import { t } from "./i18n";
import {
  Camera,
  FileText,
  ArrowRight,
  Columns2,
  ArrowUpRight,
  ArrowLeft,
  LockKeyhole,
  Upload,
  Layers,
  PenTool,
  FileOutput,
  Replace,
  ShieldCheck,
  MousePointer2,
  Bold,
  Italic,
  Underline,
  ChevronDown,
  Images,
  ScanText,
  FolderOpen,
  Trash2,
  Play,
} from "@lucide/vue";
import { landscape } from "./art";
import { ref } from "vue";
import { tools, toolPath, type ToolPage } from "./tools";
defineProps<{ draft?: string; landing?: ToolPage }>();
const online = import.meta.env.MODE !== "offline";
const guides = Object.fromEntries(tools.map((t) => [t.id, toolPath(t)]));
const emit = defineEmits([
  "open",
  "demo",
  "drop",
  "resume",
  "discard",
  "compare",
]);
const over = ref(false);
const features = [
  ["merge", Layers, "Unir PDF", "Combina varios archivos."],
  ["split", FileOutput, "Extraer páginas", "Crea un PDF con tu selección."],
  ["sign", PenTool, "Firmar PDF", "Dibuja tu firma a mano."],
  ["replace", Replace, "Reemplazar texto", "Cambia palabras en todo el PDF."],
  ["photos", Images, "Imágenes a PDF", "Una página por foto."],
  ["ocr", ScanText, "Reconocer texto", "Busca y copia texto en todo el PDF."],
  ["protect", LockKeyhole, "Proteger PDF", "Añade una contraseña de apertura."],
  ["word", FileText, "PDF a Word", "Descarga un DOCX editable."],
  [
    "scan",
    Camera,
    "Escanear con cámara",
    "Detecta bordes y corrige la perspectiva.",
  ],
] as const;
</script>
<template>
  <main
    @dragover.prevent="over = true"
    @dragleave.self="over = false"
    @drop.prevent="
      over = false;
      emit('drop', [...$event.dataTransfer!.files], landing?.id ?? 'edit');
    "
  >
    <div class="dropoverlay" v-if="over" @dragleave="over = false">
      {{ t("Suelta tus PDF o imágenes aquí") }}
    </div>
    <section class="hero" :class="{ 'tool-hero': landing }">
      <div class="intro">
        <template v-if="landing">
          <a class="home-link" href="/"
            ><ArrowLeft />{{ t("Todas las herramientas") }}</a
          >
          <h1>{{ t(landing.title) }}</h1>
          <p>{{ t(landing.description) }}</p>
        </template>
        <template v-else>
          <div class="kicker"><span /> {{ t("Editor de PDF gratuito") }}</div>
          <h1>
            {{ t("Tus PDF, bajo") }}<br /><em>{{ t("tu control.") }}</em>
          </h1>
          <p>
            {{
              t(
                "Edita texto, firma y organiza tus documentos desde el navegador. Sin registro y sin subir archivos a la nube.",
              )
            }}
          </p>
        </template>
        <div class="start">
          <button class="primary" @click="emit('open', landing?.id ?? 'edit')">
            <Camera v-if="landing?.id === 'scan'" /><Upload v-else />{{
              landing && "cta" in landing ? t(landing.cta) : t("Abrir PDF")
            }}</button
          ><span v-if="landing?.id !== 'scan'">{{
            t("o arrastra tus archivos aquí")
          }}</span>
        </div>
        <div v-if="landing" class="privacy">
          <LockKeyhole />{{ t("Tus archivos se quedan en este dispositivo.") }}
        </div>
        <button v-else class="example" @click="emit('demo')">
          <Play />{{ t("Probar con un ejemplo") }}<ArrowRight />
        </button>
        <div class="resume" v-if="draft">
          <button @click="emit('resume')">
            <FolderOpen />{{ t("Continuar con") }}
            {{ draft === "el borrador local" ? t(draft) : draft }}</button
          ><button :title="t('Borrar borrador local')" @click="emit('discard')">
            <Trash2 />
          </button>
        </div>
      </div>
      <section v-if="landing" class="steps">
        <h2>{{ t("Cómo funciona") }}</h2>
        <ol>
          <li v-for="step in landing.steps" :key="step">{{ t(step) }}</li>
        </ol>
        <p>{{ t(landing.note) }}</p>
      </section>
      <div v-else class="artwork" @click="emit('demo')" aria-hidden="true">
        <div class="dots"></div>
        <div class="back"></div>
        <div class="cover">
          <div class="meta">
            {{ t("R U T A S / C H I L E") }}
            <span>{{ t("GUÍA DE VIAJE 01") }}</span>
          </div>
          <div class="title">Patagonia<i /><i /><i /><i /></div>
          <img :src="landscape" alt="" />
          <b>{{ t("Entre montañas y glaciares") }}</b>
          <div class="bodyline" />
          <div class="bodyline last" />
          <div class="floating">
            <span>Times</span><ChevronDown /><span class="divider"></span
            ><Bold /><Italic /><Underline /><span class="divider"></span
            ><span class="swatch" />
          </div>
          <div class="pointer">
            <MousePointer2 /><span>{{ t("Tú") }}</span>
          </div>
        </div>
        <div class="secure">
          <i><ShieldCheck /></i>{{ t("Archivos privados") }}
        </div>
      </div>
    </section>
    <section class="shortcuts" id="tools">
      <div class="quick-heading">
        <h2>{{ t("Herramientas rápidas") }}</h2>
        <button class="compare-link" @click="emit('compare')">
          <Columns2 />{{ t("Comparar PDF") }}
        </button>
      </div>
      <div class="cards">
        <div
          class="tool-card"
          v-for="[id, Icon, label, subtitle] in features"
          :key="id"
        >
          <button @click="emit('open', id)">
            <i><component :is="Icon" /></i><ArrowUpRight v-if="!online" /><b>{{
              t(label)
            }}</b
            ><span>{{ t(subtitle) }}</span>
          </button>
          <a
            v-if="online"
            :href="guides[id]"
            :aria-label="t('Ver guía de') + ' ' + t(label)"
            >{{ t("Ver guía") }}<ArrowUpRight
          /></a>
        </div>
      </div>
    </section>
    <div class="more-links" v-if="online">
      <a
        v-for="item in tools.slice(features.length)"
        :key="item.id"
        :href="toolPath(item)"
        >{{ t(item.title) }}<ArrowRight
      /></a>
    </div>
    <footer>
      Papira
      <span>{{ t("Los documentos se procesan en este dispositivo.") }}</span>
    </footer>
  </main>
</template>
