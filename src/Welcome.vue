<script setup lang="ts">
import {
  ArrowRight,
  ArrowUpRight,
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
defineProps<{ draft?: string }>();
const emit = defineEmits(["open", "demo", "drop", "resume", "discard"]);
const over = ref(false);
const features = [
  ["merge", Layers, "Unir PDF", "Combina varios archivos."],
  ["split", FileOutput, "Extraer páginas", "Crea un PDF con tu selección."],
  ["sign", PenTool, "Firmar PDF", "Dibuja tu firma a mano."],
  ["replace", Replace, "Reemplazar texto", "Cambia palabras en todo el PDF."],
  ["photos", Images, "Imágenes a PDF", "Una página por foto."],
  ["ocr", ScanText, "Reconocer texto", "Extrae texto de un escaneo."],
] as const;
</script>
<template>
  <main
    @dragover.prevent="over = true"
    @dragleave.self="over = false"
    @drop.prevent="
      over = false;
      emit('drop', [...$event.dataTransfer!.files]);
    "
  >
    <div class="dropoverlay" v-if="over" @dragleave="over = false">
      Suelta tus PDF o imágenes aquí
    </div>
    <section class="hero">
      <div class="intro">
        <div class="kicker"><span /> Editor de PDF gratuito</div>
        <h1>Tus PDF, bajo<br /><em>tu control.</em></h1>
        <p>
          Edita texto, firma y organiza tus documentos desde el navegador. Sin
          registro y sin subir archivos a la nube.
        </p>
        <div class="start">
          <button class="primary" @click="emit('open', 'edit')">
            <Upload />Abrir PDF</button
          ><span>o arrastra tus archivos aquí</span>
        </div>
        <button class="example" @click="emit('demo')">
          <Play />Probar con un ejemplo<ArrowRight />
        </button>
        <div class="resume" v-if="draft">
          <button @click="emit('resume')">
            <FolderOpen />Continuar con {{ draft }}</button
          ><button title="Borrar borrador local" @click="emit('discard')">
            <Trash2 />
          </button>
        </div>
      </div>
      <div class="artwork" @click="emit('demo')" aria-hidden="true">
        <div class="dots"></div>
        <div class="back"></div>
        <div class="cover">
          <div class="meta">
            R U T A S　/　C H I L E <span>GUÍA DE VIAJE　01</span>
          </div>
          <div class="title">Patagonia<i /><i /><i /><i /></div>
          <img :src="landscape" alt="" />
          <b>Entre montañas y glaciares</b>
          <div class="bodyline" />
          <div class="bodyline last" />
          <div class="floating">
            <span>Times</span><ChevronDown /><span class="divider"></span
            ><Bold /><Italic /><Underline /><span class="divider"></span
            ><span class="swatch" />
          </div>
          <div class="pointer"><MousePointer2 /><span>Tú</span></div>
        </div>
        <div class="secure">
          <i><ShieldCheck /></i>Archivos privados
        </div>
      </div>
    </section>
    <section class="shortcuts" id="tools">
      <h2>Herramientas rápidas</h2>
      <div class="cards">
        <button
          v-for="[id, Icon, label, subtitle] in features"
          :key="id"
          @click="emit('open', id)"
        >
          <i><component :is="Icon" /></i><ArrowUpRight /><b>{{ label }}</b
          ><span>{{ subtitle }}</span>
        </button>
      </div>
    </section>
    <footer>
      Papira <span>Los documentos se procesan en este dispositivo.</span>
    </footer>
  </main>
</template>
