import { ID } from "./domain.mjs";
import { EstablishmentApp, t } from "./app.mjs";
import { LANGUAGES } from "./i18n.mjs";
import { stateOf } from "./persistence.mjs";

const HUB = "arkhron-hub";
const TOOL = `${HUB}-establishments`;
let dashboard;

function openEstablishments() {
  dashboard ??= new EstablishmentApp();
  return dashboard.render({ force: true });
}

function attachToHub(controls) {
  if (!game.modules.get(HUB)?.active) return;
  const orders = Object.values(controls).map(control => Number(control.order)).filter(Number.isFinite);
  const group = controls[HUB] ??= {
    name: HUB, title: "Arkhron — Hub", icon: "fa-solid fa-dragon",
    order: Math.max(-1, ...orders) + 1, visible: true, tools: {}
  };
  const toolOrders = Object.values(group.tools).map(tool => Number(tool.order)).filter(Number.isFinite);
  group.tools[TOOL] = {
    name: TOOL, title: t("title"), icon: "fa-solid fa-house-flag", order: Math.max(-1, ...toolOrders) + 1,
    button: true, visible: true, onChange: openEstablishments
  };
}

Hooks.once("init", () => {
  game.settings.register(ID, "constructionBook", { scope: "world", config: false, type: Array, default: [] });
  game.settings.register(ID, "language", {
    name: "Establishment Manager — Language", hint: Object.values(LANGUAGES).join(" · "),
    scope: "client", config: true, type: String, choices: LANGUAGES, default: "en", requiresReload: true
  });
  Handlebars.registerHelper("aemT", t);
});

Hooks.once("ready", () => {
  game.modules.get(ID).api = { openEstablishments };
  // Hub's own hook is registered when its ES module loads. Extend that group after registration.
  Hooks.on("getSceneControlButtons", attachToHub);
  ui.controls?.render({ reset: true });
  for (const hook of ["createJournalEntry", "updateJournalEntry", "deleteJournalEntry"]) {
    Hooks.on(hook, doc => { if (stateOf(doc)) dashboard?.scheduleRefresh(); });
  }
  for (const hook of ["updateActor", "deleteActor", "updateScene", "deleteScene"]) {
    Hooks.on(hook, () => dashboard?.scheduleRefresh());
  }
});
