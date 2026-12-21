<script setup lang="ts">
import { t } from "./i18n";
import { ref, nextTick } from "vue";
import { X, Check } from "@lucide/vue";
import { useDocument } from "./document";
import { engine } from "./engine";
import { message, type FormField, type Answers } from "./model";

const doc = useDocument();
const dialog = ref<HTMLDialogElement>();
const fields = ref<FormField[]>([]);
const values = ref(new Map<string, string>());
const error = ref(""),
  saving = ref(false);
async function open(items: FormField[], focus = 0) {
  fields.value = items;
  values.value = new Map([
    ...items.map((f) => [f.name, f.value] as [string, string]),
    ...(doc.page.answers ?? []),
  ]);
  error.value = "";
  await nextTick();
  dialog.value?.showModal();
  dialog.value?.querySelectorAll<HTMLElement>("[data-control]")[focus]?.focus();
}
defineExpose({ open });
function change(name: string, event: Event) {
  values.value.set(name, (event.target as HTMLInputElement).value);
}
async function save() {
  if (saving.value) return;
  const page = doc.page;
  const next = new Map(page.answers);
  let changed = false;
  for (const field of fields.value) {
    const value = values.value.get(field.name)!;
    if (value !== (next.get(field.name) ?? field.value)) {
      next.set(field.name, value);
      changed = true;
    }
  }
  if (!changed) {
    dialog.value?.close();
    return;
  }
  const answers: Answers = [...next];
  saving.value = true;
  try {
    // Reject malformed values before adding a snapshot to the editor history.
    await engine.render(
      doc.sources[page.source],
      { ...page, answers },
      100,
      false,
    );
    doc.commit(
      doc.pages.map((p) => (p.source === page.source ? { ...p, answers } : p)),
      doc.index,
      "Rellenar formulario",
    );
    dialog.value?.close();
  } catch (e) {
    error.value = message(e);
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <dialog
    ref="dialog"
    class="form-editor"
    aria-labelledby="form-title"
    @cancel="saving && $event.preventDefault()"
    @close="
      fields = [];
      values.clear();
    "
  >
    <div class="heading">
      <h2 id="form-title">{{ t("Rellenar formulario") }}</h2>
      <button
        :aria-label="t('Cerrar')"
        :disabled="saving"
        @click="dialog?.close()"
      >
        <X />
      </button>
    </div>
    <p>
      {{ t("Página") }} {{ doc.index + 1 }}
      {{
        t(
          "· Revisa los campos de esta página y aplica los cambios antes de descargar.",
        )
      }}
    </p>
    <form @submit.prevent="save" autocomplete="off">
      <fieldset :disabled="saving">
        <label
          v-for="(f, i) in fields"
          :key="i"
          :class="{ checkbox: f.option }"
        >
          <input
            data-control
            v-if="f.kind === 'checkbox'"
            type="checkbox"
            :checked="values.get(f.name) === f.option"
            @change="
              values.set(
                f.name,
                ($event.target as HTMLInputElement).checked ? f.option! : 'Off',
              )
            "
          />
          <input
            data-control
            v-if="f.kind === 'radio'"
            type="radio"
            :name="'choice-' + f.name"
            :value="f.option"
            :checked="values.get(f.name) === f.option"
            @change="change(f.name, $event)"
          />
          {{ f.label }}{{ f.kind === "radio" ? " · " + f.option : ""
          }}{{ f.required ? " " + t("(obligatorio)") : "" }}
          <select
            data-control
            v-if="f.kind === 'choice'"
            :value="values.get(f.name)"
            @change="change(f.name, $event)"
          >
            <option
              v-if="!f.choices?.some((c) => c.value === f.value)"
              :value="f.value"
            >
              {{ f.value || t("Selecciona una opción") }}
            </option>
            <option v-for="(c, j) in f.choices" :key="j" :value="c.value">
              {{ c.label }}
            </option>
          </select>
          <textarea
            data-control
            v-else-if="f.multiline"
            :maxlength="f.maxLength"
            rows="3"
            :value="values.get(f.name)"
            @input="change(f.name, $event)"
          />
          <input
            data-control
            v-else-if="f.kind === 'text'"
            type="text"
            :maxlength="f.maxLength"
            :value="values.get(f.name)"
            @input="change(f.name, $event)"
          />
        </label>
      </fieldset>
      <p v-if="error" class="error" aria-live="polite">{{ t(error) }}</p>
      <button class="primary" :disabled="saving">
        <Check />{{ t("Aplicar cambios") }}
      </button>
    </form>
  </dialog>
</template>
<style>
.form-editor fieldset {
  padding: 0;
  border: none;
  margin: 0;
  min-width: 0;
}
.form-editor label {
  overflow-wrap: anywhere;
}
.form-editor textarea {
  width: 100%;
  margin-top: 7px;
  display: block;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px;
  background: var(--base);
  resize: vertical;
}
.form-editor input[type="radio"],
.form-editor input[type="checkbox"] {
  width: 18px;
  height: 18px;
  padding: 0;
  margin: 0 6px 0 0;
  flex: none;
  accent-color: var(--accent);
}
.form-editor .primary {
  position: sticky;
  bottom: 0;
}
.form-strip {
  background: var(--soft);
  color: var(--accent);
  font-size: 13px;
  min-height: 44px;
  flex: none;
  border-radius: 0;
}
.surface .form-field {
  position: absolute;
  padding: 0;
  outline: 1.5px solid #137b69;
  background: #07988216;
  border-radius: 2px;
}
.surface .form-field:hover,
.surface .form-field:focus-visible {
  outline: 2px solid #135947;
  background: #07988235;
}
</style>
