<script setup lang="ts">
import { t } from "./i18n";
import { onMounted, onUnmounted, ref, shallowRef } from "vue";
import { MonitorDown, Check, CloudDownload, X } from "@lucide/vue";
defineProps<{ hidden: boolean }>();
type InstallEvent = Event & {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
};
const prompt = shallowRef<InstallEvent>(),
  dialog = ref<HTMLDialogElement>();
const standalone = ref(false),
  ready = ref(false),
  working = ref(false),
  error = ref(""),
  supported = ref(true);
const ios = ref(false);
function offer(e: Event) {
  e.preventDefault();
  prompt.value = e as InstallEvent;
}
function installed() {
  standalone.value = true;
  prompt.value = undefined;
}
async function install() {
  const offer = prompt.value;
  if (!offer) return;
  prompt.value = undefined;
  try {
    await offer.prompt();
  } catch {
    error.value = "Usa el menú del navegador para instalar Papira.";
  }
}
let worker: Promise<ServiceWorkerRegistration> | undefined;
onMounted(() => {
  ios.value =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  standalone.value =
    matchMedia("(display-mode: standalone)").matches ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone;
  window.addEventListener("beforeinstallprompt", offer);
  window.addEventListener("appinstalled", installed);
  supported.value =
    "serviceWorker" in navigator &&
    window.isSecureContext &&
    import.meta.env.PROD;
  if (supported.value) {
    worker = navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready);
    worker.catch(() => (supported.value = false));
  }
});
onUnmounted(() => {
  window.removeEventListener("beforeinstallprompt", offer);
  window.removeEventListener("appinstalled", installed);
});
async function offline(action: "status" | "prepare" | "remove") {
  if (!worker || working.value) return;
  error.value = "";
  working.value = true;
  const channel = new MessageChannel();
  let timeout: number | undefined;
  try {
    ready.value = await new Promise<boolean>((resolve, reject) => {
      timeout = window.setTimeout(
        reject,
        action === "prepare" ? 120000 : 12000,
      );
      channel.port1.onmessage = ({ data }) =>
        data.error ? reject() : resolve(data.prepared);
      worker!
        .then((reg) => {
          if (!reg.active) return reject();
          reg.active.postMessage(action, [channel.port2]);
        })
        .catch(reject);
    });
  } catch {
    error.value =
      "No se pudo comprobar o guardar la aplicación. Revisa la conexión y el espacio disponible.";
  } finally {
    clearTimeout(timeout);
    channel.port1.close();
    working.value = false;
  }
}
</script>
<template>
  <button
    v-show="!hidden"
    class="install-app"
    aria-haspopup="dialog"
    :title="standalone ? t('Modo sin conexión') : t('Instalar Papira')"
    :aria-label="standalone ? t('Modo sin conexión') : t('Instalar Papira')"
    @click="
      dialog?.showModal();
      offline('status');
    "
  >
    <MonitorDown /><span>{{
      standalone ? t("Sin conexión") : t("Instalar")
    }}</span>
  </button>
  <dialog class="install-dialog" ref="dialog" aria-labelledby="install-title">
    <div class="heading">
      <h2 id="install-title">
        {{ standalone ? t("Papira en tu equipo") : t("Instalar Papira") }}
      </h2>
      <button :aria-label="t('Cerrar')" @click="dialog?.close()"><X /></button>
    </div>
    <template v-if="!standalone">
      <p v-if="prompt">
        {{ t("Abre el editor desde tu escritorio o pantalla de inicio.") }}
      </p>
      <button v-if="prompt" class="primary" @click="install">
        <MonitorDown />{{ t("Instalar Papira") }}
      </button>
      <p v-else-if="ios">
        {{
          t(
            "Abre Papira en Safari, pulsa Compartir y elige «Añadir a pantalla de inicio».",
          )
        }}
      </p>
      <p v-else>
        {{
          t(
            "Busca «Instalar Papira» o «Añadir a pantalla de inicio» en el menú del navegador. Si no aparece, puedes usar la web y preparar el modo sin conexión.",
          )
        }}
      </p>
    </template>
    <h3>{{ t("Modo sin conexión") }}</h3>
    <p v-if="!supported">
      {{
        t(
          "Esta función requiere un navegador compatible y una conexión segura.",
        )
      }}
    </p>
    <template v-else>
      <p>
        {{
          t(
            "Guarda el editor y el OCR en español en este dispositivo (unos 17 MB). La descarga solo incluye la aplicación.",
          )
        }}
      </p>
      <p v-if="ready" class="offline-ready">
        <Check />{{ t("Listo para usar sin conexión") }}
      </p>
      <button
        class="border"
        :disabled="working"
        @click="offline(ready ? 'remove' : 'prepare')"
      >
        <CloudDownload v-if="!ready" />{{
          working
            ? t("Preparando…")
            : ready
              ? t("Quitar descarga sin conexión")
              : t("Preparar para usar sin conexión")
        }}
      </button>
      <p v-if="error" aria-live="polite" class="error">{{ t(error) }}</p>
    </template>
  </dialog>
</template>
<style>
.install-app {
  color: var(--accent);
}
.install-dialog h3 {
  margin-top: 24px;
}
.install-dialog .border {
  width: 100%;
  min-height: 44px;
}
.install-dialog .offline-ready {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--txt);
  font-weight: 700;
}
@media (max-width: 850px) {
  .install-app span {
    display: none;
  }
}
@media (max-width: 365px) {
  header:not(.editor) .install-app {
    padding-inline: 5px;
  }
}
</style>
