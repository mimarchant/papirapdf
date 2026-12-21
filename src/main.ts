import { initLanguage } from "./i18n";
import { createPinia } from "pinia";
import { createApp, createSSRApp } from "vue";
import App from "./App.vue";
import { toolAt } from "./tools";
import "./style.css";
const root = document.getElementById("app")!;
const mount = root.hasChildNodes() ? createSSRApp : createApp;
mount(App, {
  landing:
    import.meta.env.MODE === "offline" ? undefined : toolAt(location.pathname),
})
  .use(createPinia())
  .mount(root);
initLanguage(
  import.meta.env.MODE === "offline" ? undefined : toolAt(location.pathname),
);
