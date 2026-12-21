<script setup lang="ts">
import { Languages } from "@lucide/vue";
import { language, switchLanguage } from "./i18n";
</script>
<template>
  <button
    class="language"
    :title="language === 'es' ? 'Switch to English' : 'Cambiar a español'"
    :aria-label="language === 'es' ? 'Switch to English' : 'Cambiar a español'"
    @click="switchLanguage"
  >
    <Languages />{{ language === "es" ? "EN" : "ES" }}
  </button>
</template>
<style>
.language {
  gap: 5px;
  font-size: 13px;
  min-height: 42px;
}
header.editor .language {
  margin-left: 0;
}
@media (max-width: 850px) {
  header.editor .language {
    display: none;
  }
  header .language svg {
    display: none;
  }
  header .language {
    padding-inline: 6px;
    min-width: 35px;
  }
}
header .jump-tools svg {
  display: none;
}
@media (max-width: 480px) {
  header .navlink.jump-tools span {
    display: none;
  }
  header .jump-tools svg {
    display: block;
  }
  header .navlink.jump-tools {
    width: 35px;
    padding-inline: 6px;
  }
}
</style>
