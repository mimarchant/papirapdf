<script setup lang="ts">
import { onUnmounted, ref, watch } from "vue";
import { Coffee, ExternalLink, X } from "@lucide/vue";
import { t } from "./i18n";
import type { supportLinks } from "./support";

const props = defineProps<{
  providers: ReturnType<typeof supportLinks>;
  editing: boolean;
}>();
const dialog = ref<HTMLDialogElement>();
const invited = ref(false);
let offered = false;
let timeout: ReturnType<typeof setTimeout>;
function dismiss() {
  clearTimeout(timeout);
  invited.value = false;
}
function open() {
  offered = true;
  dismiss();
  dialog.value?.showModal();
}
function invite() {
  if (offered || !navigator.onLine) return;
  offered = true;
  invited.value = true;
  timeout = setTimeout(dismiss, 12000);
}
watch(() => props.editing, dismiss);
onUnmounted(dismiss);
defineExpose({ open, invite });
</script>

<template>
  <button
    class="support-trigger"
    aria-haspopup="dialog"
    :title="t('Invítame un café')"
    :aria-label="t('Invítame un café')"
    @click="open"
  >
    <Coffee aria-hidden="true" /><span>{{ t("Invítame un café") }}</span>
  </button>
  <div v-if="invited" class="support-invite">
    <span role="status">{{ t("¿Te sirvió Papira?") }}</span>
    <button aria-haspopup="dialog" @click="open">
      <Coffee aria-hidden="true" />{{ t("Invítame un café") }}
    </button>
    <button :aria-label="t('Cerrar aviso')" @click="dismiss"><X /></button>
  </div>
  <dialog
    ref="dialog"
    class="support-dialog"
    aria-labelledby="support-title"
    aria-describedby="support-description"
  >
    <div class="heading">
      <div class="cup"><Coffee aria-hidden="true" /></div>
      <button :aria-label="t('Cerrar')" @click="dialog?.close()"><X /></button>
    </div>
    <h2 id="support-title">{{ t("Invítame un café") }}</h2>
    <p id="support-description">
      {{
        t(
          "Papira es gratis. Si te ahorró tiempo, puedes ayudarme a seguir mejorándola.",
        )
      }}
    </p>
    <a
      v-for="provider in providers"
      :key="provider.name"
      class="border"
      :href="provider.href"
      target="_blank"
      rel="noopener noreferrer"
    >
      {{ provider.name }}
      <span>{{ t(provider.detail) }}</span>
      <ExternalLink aria-hidden="true" />
    </a>
    <p class="privacy">
      {{
        t(
          "El enlace se abre en otra pestaña. Tu PDF se queda en tu dispositivo.",
        )
      }}
    </p>
  </dialog>
</template>

<style>
.support-dialog .cup,
.support-trigger {
  color: var(--accent);
  background: var(--soft);
  border-radius: 99px;
}
.support-trigger {
  min-height: 40px;
  padding-inline: 14px;
  white-space: nowrap;
}
.support-trigger:hover,
.support-dialog a:hover {
  box-shadow: inset 0 0 0 1px var(--accent);
}
.support-dialog .cup {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
}
.support-dialog .cup svg {
  width: 24px;
  height: 24px;
}
.support-dialog .heading {
  margin-bottom: 15px;
  align-items: flex-start;
}
.support-dialog .heading button {
  padding: 10px;
}
.support-dialog a {
  width: 100%;
  flex-wrap: wrap;
  padding: 14px;
  margin-top: 8px;
}
.support-dialog a span {
  margin-left: auto;
  font-size: 12px;
  color: var(--muted);
}
.support-dialog a svg {
  color: var(--accent);
  width: 16px;
}
.support-dialog .privacy {
  font-size: 12px;
  margin: 18px 0 0;
}
.support-invite {
  position: fixed;
  z-index: 9;
  left: 50%;
  transform: translateX(-50%);
  bottom: 78px;
  white-space: nowrap;
  display: flex;
  align-items: center;
  padding: 4px 6px 4px 16px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 4px 18px #0002;
  font-size: 13px;
}
.support-invite button:first-of-type {
  color: var(--accent);
}
.editor .support-trigger {
  padding-inline: 10px;
}
.editor .support-trigger span {
  display: none;
}
@media (max-width: 1100px) {
  .support-trigger {
    padding-inline: 10px;
  }
  .support-trigger span {
    display: none;
  }
}
@media (max-width: 850px) {
  .editor .support-trigger {
    display: none;
  }
}
@media (min-width: 851px) and (max-width: 970px) {
  header:not(.editor):has(.support-trigger) {
    gap: 6px;
    padding-inline: 2%;
  }
}
@media (max-width: 555px) {
  header:not(.editor):has(.support-trigger) {
    gap: 0;
    padding-inline: 8px;
  }
}
@media (max-width: 360px) {
  header:not(.editor):has(.support-trigger) > button {
    padding-inline: 6px;
  }
  .support-dialog a {
    padding-inline: 10px;
  }
  .support-dialog a span {
    display: none;
  }
}
@media (max-width: 400px) {
  .support-invite span {
    display: none;
  }
}
</style>
