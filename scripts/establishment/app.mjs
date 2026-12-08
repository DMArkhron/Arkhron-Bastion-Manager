import { ID, RuleError, previewAdvance } from "./domain.mjs";
import { translate } from "./i18n.mjs";
import { HOTEL_ID, HotelConnection } from "./hotel.mjs";
import { forms, escape } from "./dialogs.mjs";
import { makeView } from "./view.mjs";
import { readConstructionBook } from "./construction.mjs";
import { stateOf, places, mayRead, mayManage, perform, createPlace, createHotelPlace, copyBastion, legacyPlaces, mayReadActor, readableScene } from "./persistence.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const Base = HandlebarsApplicationMixin(ApplicationV2);
export const t = key => translate(key, game.settings.get(ID, "language"));
const dialogs = forms(t, DialogV2);
const TABS = [
  ["plan", "fa-map-location-dot"], ["people", "fa-users"], ["stock", "fa-boxes-stacked"],
  ["ledger", "fa-coins"], ["events", "fa-scroll"], ["hotel", "fa-bell-concierge"]
];

const asset = path => path ? (/^https:\/\//i.test(path) || path.startsWith("/") ? path : foundry.utils.getRoute(path)) : "";
const byId = (list, id) => list.find(row => row.id === id);
const resolveHotelRoute = path => new URL(foundry.utils.getRoute(path), globalThis.location.origin).href;
const hotel = new HotelConnection({
  getModule: id => game.modules.get(id), resolveRoute: resolveHotelRoute, actorAllowed: mayReadActor,
  mayUseHotel: () => {
    if (game.user?.isGM) return true;
    try { return Boolean(game.settings.get(HOTEL_ID, "allowPlayers")); } catch { return false; }
  }
});

function readForm(result) {
  return result ? Object.fromEntries(result) : null;
}

export class EstablishmentApp extends Base {
  static DEFAULT_OPTIONS = {
    id: ID + "-dashboard", classes: ["aem-window"], window: { resizable: true, icon: "fa-solid fa-house-flag" },
    position: { width: 1130, height: 760 }
  };
  static PARTS = { main: { template: `modules/${ID}/templates/establishment.hbs` } };

  selected = "";
  roomId = "";
  tab = "plan";
  repositioning = false;
  busy = false;
  scrollTimer = null;
  hotelUnsubscribe = null;

  get title() { return t("title"); }

  async _prepareContext() {
    const docs = places();
    const doc = byId(docs, this.selected) ?? docs[0];
    this.selected = doc?.id ?? "";
    const state = stateOf(doc);
    const gm = mayManage();
    const legacy = gm && legacyPlaces().length > 0;
    const common = {
      files: docs.map(row => ({
        id: row.id, name: row.name, kind: t(stateOf(row).kind), active: row.id === doc?.id
      })),
      gm, legacy, state, selected: doc?.id, hotelActive: game.modules.get(HOTEL_ID)?.active
    };
    if (!doc) return common;
    const rooms = state.rooms.filter(room => !room.archived);
    this.roomId = byId(rooms, this.roomId)?.id ?? rooms[0]?.id ?? "";
    const hotelData = (state.hotel.building || this.tab === "hotel") ? await hotel.project({ includeEconomy: gm }) : null;
    const view = makeView(state, {
      t, asset, hotel: hotelData, roomId: this.roomId, scene: readableScene(state.sceneId), fixedTime: state.hotel.follow,
      getActor: id => mayReadActor(id) ? game.actors.get(id) : null
    });
    return {
      ...common, ...view, planTab: this.tab === "plan", peopleTab: this.tab === "people",
      stockTab: this.tab === "stock", ledgerTab: this.tab === "ledger", eventsTab: this.tab === "events",
      hotelTab: this.tab === "hotel", repositioning: this.repositioning,
      hasConstruction: gm && Array.isArray(game.settings.get(ID, "constructionBook")) && game.settings.get(ID, "constructionBook").length > 0,
      tabs: TABS.map(([id, icon]) => ({
        id, icon, label: id === "hotel" ? "Hotel Tales" : t(id), active: id === this.tab,
        count: id === "events" ? view.pendingEvents : 0
      }))
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element.querySelector(".aem-shell");
    if (!root) return;
    root.addEventListener("error", event => {
      if (event.target instanceof HTMLImageElement) event.target.hidden = true;
    }, { capture: true });
    for (const img of root.querySelectorAll("img")) {
      if (img.complete && !img.naturalWidth) img.hidden = true;
    }
    if (!this.hotelUnsubscribe) this.hotelUnsubscribe = hotel.subscribe(() => {
      if (this.tab === "hotel" || this.tab === "plan") this.scheduleRefresh();
    });
    root.addEventListener("click", event => {
      const button = event.target.closest("button[data-aem]");
      if (!button || !root.contains(button) || button.disabled) return;
      if (button.classList.contains("aem-marker") && this.repositioning) return;
      this.run(button.dataset, root.dataset.doc);
    });
    if (this.repositioning && mayManage()) {
      for (const button of root.querySelectorAll(".aem-marker")) {
        button.addEventListener("pointerdown", event => this.dragRoom(event, button, root.dataset.doc));
      }
    }
  }

  _onClose(options) {
    clearTimeout(this.scrollTimer);
    this.hotelUnsubscribe?.();
    this.hotelUnsubscribe = null;
    super._onClose(options);
  }

  scheduleRefresh() {
    if (!this.rendered || this.busy || this.repositioning) return;
    clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      if (this.rendered && !this.busy && !this.repositioning) this.render();
    }, 80);
  }

  dragRoom(event, marker, placeId) {
    if (event.button !== 0 || !mayManage()) return;
    const room = byId(stateOf(game.journal.get(placeId))?.rooms ?? [], marker.dataset.id);
    if (!room) return;
    const stage = marker.closest(".aem-stage");
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let x = room.layout.x;
    let y = room.layout.y;
    marker.setPointerCapture(event.pointerId);
    const move = pointer => {
      x = Math.round(Math.max(0, Math.min(100 - room.layout.w, room.layout.x + 100 * (pointer.clientX - startX) / rect.width)));
      y = Math.round(Math.max(0, Math.min(100 - room.layout.h, room.layout.y + 100 * (pointer.clientY - startY) / rect.height)));
      marker.style.setProperty("--aem-x", `${x}%`);
      marker.style.setProperty("--aem-y", `${y}%`);
    };
    const finish = pointer => {
      marker.removeEventListener("pointermove", move);
      marker.removeEventListener("pointerup", finish);
      marker.removeEventListener("pointercancel", finish);
      if (pointer.type === "pointercancel") {
        marker.style.setProperty("--aem-x", `${room.layout.x}%`);
        marker.style.setProperty("--aem-y", `${room.layout.y}%`);
        return;
      }
      if (x === room.layout.x && y === room.layout.y) return;
      this.roomId = room.id;
      this.run({ aem: "position", id: room.id, x, y }, placeId);
    };
    marker.addEventListener("pointermove", move);
    marker.addEventListener("pointerup", finish);
    marker.addEventListener("pointercancel", finish);
  }

  async run(data, placeId) {
    if (this.busy) return;
    const { aem: action, id } = data;
    switch (action) {
      case "place":
        if (!mayRead(game.journal.get(id))) return;
        this.selected = id;
        this.roomId = "";
        this.repositioning = false;
        return this.render();
      case "tab":
        if (!TABS.some(([tab]) => tab === id)) return;
        this.tab = id;
        this.repositioning = false;
        return this.render();
      case "selectRoom":
        this.roomId = id;
        this.tab = "plan";
        return this.render();
      case "moveRoom":
        if (!mayManage()) return;
        this.repositioning = !this.repositioning;
        return this.render();
      case "refresh":
        return this.render();
      default:
        break;
    }

    clearTimeout(this.scrollTimer);
    this.busy = true;
    try {
      if (action === "newPlace") {
        if (!mayManage()) throw new RuleError("gmOnly");
        const fields = readForm(await dialogs.profile(null, game.scenes.contents, false));
        if (fields) this.focusPlace(await createPlace(fields, t));
        return;
      }
      if (action === "hotelNew") {
        if (!mayManage()) throw new RuleError("gmOnly");
        const snapshot = await hotel.project();
        if (!snapshot?.buildings.length) throw new RuleError("hotelUnavailable");
        const fields = readForm(await dialogs.hotelPlace(snapshot.buildings));
        if (!fields) return;
        const building = byId(snapshot.buildings, fields.building);
        if (!building) throw new RuleError("changed");
        this.focusPlace(await createHotelPlace(fields, building));
        return;
      }
      if (action === "legacy") {
        const candidates = legacyPlaces();
        if (!candidates.length) throw new RuleError("legacyMissing");
        const fields = readForm(await dialogs.legacy(candidates));
        if (fields) this.focusPlace(await copyBastion(fields.id, t("workshop")));
        return;
      }
      const doc = game.journal.get(placeId);
      if (!mayRead(doc)) return;
      const state = stateOf(doc);
      if (action === "openScene") return readableScene(state.sceneId)?.view();
      if (action === "openActor" && mayReadActor(id) && state.people.some(person => person.actorId === id)) {
        return game.actors.get(id).sheet.render({ force: true });
      }
      if (action === "openHotel") {
        if (!hotel.open()) throw new RuleError("hotelUnavailable");
        return;
      }
      if (action === "talk") {
        if (!await hotel.talk(id, state.hotel.building)) throw new RuleError("changed");
        return;
      }
      if (action === "play") {
        const room = byId(state.rooms, data.room);
        if (!room || room.archived || room.sourceBuilding !== state.hotel.building ||
          !await hotel.play(state.hotel.building, room.sourceRoom, id)) throw new RuleError("changed");
        return;
      }
      if (!mayManage()) throw new RuleError("gmOnly");
      await this.manage(doc, state, action, data);
    } catch (error) {
      if (!(error instanceof RuleError)) console.error(ID, error);
      ui.notifications.warn(t(error instanceof RuleError ? error.code : "actionFailed"));
    } finally {
      this.busy = false;
      if (this.rendered) await this.render();
    }
  }

  focusPlace(doc) {
    this.selected = doc.id;
    this.roomId = "";
    this.tab = "plan";
    this.repositioning = false;
  }

  async manage(doc, state, action, data) {
    const id = data.id;
    const rooms = state.rooms.filter(room => !room.archived);
    const room = byId(state.rooms, id);
    const currency = state.currency || t("coins");
    const commit = (command, fields) => fields &&
      perform(doc.id, command, fields, { expectedRevision: state.revision });
    switch (action) {
      case "constructionImport": {
        const file = (await dialogs.constructionImport())?.get("book");
        if (!file) return;
        if (file.size > 5_000_000) throw new RuleError("constructionInvalid");
        let catalog;
        try { catalog = readConstructionBook(JSON.parse(await file.text())); }
        catch { throw new RuleError("constructionInvalid"); }
        if (!mayManage()) throw new RuleError("gmOnly");
        return game.settings.set(ID, "constructionBook", catalog);
      }
      case "constructionCatalog": {
        const catalog = game.settings.get(ID, "constructionBook");
        const pick = readForm(await dialogs.constructionPick(catalog));
        if (!pick) return;
        const rule = byId(catalog, pick.rule);
        if (!rule) throw new RuleError("changed");
        const bases = rooms.filter(row => row.status === "open" && row.construction?.kind === "structure" &&
          row.construction.points >= (rule.minBasePoints ?? 0));
        if (rule.kind === "expansion" && !bases.length) throw new RuleError("constructionBase");
        const bonuses = rule.kind === "structure" ? catalog.filter(row => row.kind === "expansion" &&
          (row.key === rule.bonus || (/^any room/.test(rule.bonus) && row.points <= 2))) : [];
        const fields = readForm(await dialogs.constructionPlan(rule, bases, currency, bonuses));
        if (!fields) return;
        if (rule.requirement && !fields.qualified) throw new RuleError("requirementsMet");
        const included = byId(bonuses, fields.bonus);
        const written = await commit("room", {
          name: fields.name, type: fields.type, days: rule.days, cost: rule.cost,
          status: rule.kind === "structure" && fields.existing ? "open" : "planned",
          construction: { ...rule, parent: fields.parent || "", included: included ?? null }
        });
        if (written) this.roomId = stateOf(game.journal.get(doc.id)).rooms.findLast(row => row.construction?.id === rule.id)?.id;
        return;
      }
      case "edit":
        return commit("edit", readForm(await dialogs.profile(state, game.scenes.contents, doc.ownership.default >= 2)));
      case "fund":
        return commit("fund", readForm(await dialogs.fund()));
      case "room": {
        if (id && !room) throw new RuleError("changed");
        const fields = readForm(await dialogs.room(room));
        if (!fields) return;
        if (room) fields.layout = { x: fields.x, y: fields.y, w: fields.w, h: fields.h };
        const written = await commit("room", { ...fields, id, status: fields.existing ? "open" : "planned" });
        if (!room && written) this.roomId = stateOf(game.journal.get(doc.id)).rooms.at(-1)?.id;
        return;
      }
      case "position":
        return commit("position", data);
      case "build": {
        if (!room) throw new RuleError("changed");
        const message = `<p><strong>${escape(room.name)}</strong> · ${room.buildDays} ${t("days")} · ${room.cost} ${escape(currency)}</p>`;
        if (await dialogs.confirm("build", message)) return commit("build", { id });
        return;
      }
      case "archive":
        if (room && await dialogs.confirm("archiving", `<p>${escape(room.name)}</p>`)) return commit("archive", { id });
        return;
      case "restore":
        return commit("restore", { id });
      case "hire":
      case "person": {
        const person = action === "person" ? byId(state.people, id) : null;
        if (action === "person" && !person) throw new RuleError("changed");
        const actors = [...game.actors].sort((a, b) => a.name.localeCompare(b.name));
        const fields = readForm(await dialogs.person(person, rooms, actors, id));
        if (fields && (!fields.actorId || game.actors.has(fields.actorId))) return commit(action, { ...fields, id });
        return;
      }
      case "dismiss": {
        const person = byId(state.people, id);
        if (person && await dialogs.confirm("dismiss", `<p>${escape(person.name)}</p>`)) return commit("dismiss", { id });
        return;
      }
      case "recipe": {
        const fields = readForm(await dialogs.recipe());
        return fields && commit("recipe", { ...fields, roomId: id });
      }
      case "editRecipe": {
        const recipe = byId(state.recipes, id);
        if (!recipe) throw new RuleError("changed");
        const fields = readForm(await dialogs.recipe(recipe));
        return fields && commit("recipe", { ...fields, id });
      }
      case "recipeRemove": {
        const recipe = byId(state.recipes, id);
        if (recipe && await dialogs.confirm("removeRecipe", `<p>${escape(recipe.name)}</p>`)) return commit("recipeRemove", { id });
        return;
      }
      case "produce": {
        const recipe = byId(state.recipes, id);
        if (!recipe) throw new RuleError("changed");
        const workers = state.people.filter(person => person.role === "worker" && person.roomId === recipe.roomId &&
          !state.orders.some(order => order.workerId === person.id));
        if (!workers.length) throw new RuleError("workerUnavailable");
        const fields = readForm(await dialogs.produce(recipe, workers, currency));
        return fields && commit("produce", { ...fields, recipeId: id });
      }
      case "sell": {
        const batch = byId(state.stock, id);
        if (!batch) throw new RuleError("changed");
        const fields = readForm(await dialogs.sell(batch, currency));
        return fields && commit("sell", { ...fields, id });
      }
      case "event":
        return commit("event", readForm(await dialogs.event(rooms)));
      case "resolve": {
        const entry = byId(state.events, id);
        if (!entry) throw new RuleError("changed");
        const accept = data.accept === "yes";
        const amount = accept ? ` · ${entry.effect > 0 ? "+" : ""}${entry.effect} ${escape(currency)}` : "";
        if (await dialogs.confirm(accept ? "resolve" : "decline", `<p>${escape(entry.name)}${amount}</p>`)) {
          return commit("resolve", { id, accept });
        }
        return;
      }
      case "advance":
      case "shift": {
        if (state.hotel.follow) throw new RuleError("hotelClockAssigned");
        const fields = action === "advance" ? readForm(await dialogs.days()) : null;
        if (action === "advance" && !fields) return;
        const ticks = action === "shift" ? 1 : Number(fields.days) * 4;
        if (await dialogs.advance(previewAdvance(state, ticks), currency)) return commit("advance", { ticks });
        return;
      }
      case "hotelDisconnect":
        if (await dialogs.confirm("disconnect", `<p>${escape(state.name)}</p>`)) return commit("hotelDisconnect", {});
        return;
      case "hotelLocal":
        return commit("hotelClock", { building: state.hotel.building, follow: false });
      case "hotelLink":
      case "hotelGuests":
      case "hotelClock":
      case "hotelSync":
        return this.manageHotel(state, action, commit);
      default:
        throw new RuleError("actionFailed");
    }
  }

  async manageHotel(state, action, commit) {
    const snapshot = await hotel.project();
    if (!snapshot) throw new RuleError("hotelUnavailable");
    const buildingId = state.hotel.building;
    const building = byId(snapshot.buildings, buildingId);
    if (action === "hotelLink") {
      const fields = readForm(await dialogs.plan(building ? [building] : snapshot.buildings, buildingId));
      if (!fields) return;
      const source = byId(snapshot.buildings, fields.building);
      if (!source) throw new RuleError("changed");
      return commit(action, { building: source.id, name: source.name, rooms: source.rooms });
    }
    if (!building) throw new RuleError("notLinked");
    if (action === "hotelGuests") {
      const already = new Set(state.people.map(person => person.hotelGuest));
      const candidates = snapshot.guests.filter(guest => guest.building === buildingId && !already.has(guest.id));
      if (!candidates.length) return;
      const selections = await dialogs.guests(candidates);
      if (!selections) return;
      const ids = new Set(selections.getAll("guest"));
      return commit(action, { building: buildingId, guests: candidates.filter(guest => ids.has(guest.id)) });
    }
    if (snapshot.tick == null) throw new RuleError("hotelUnavailable");
    if (action === "hotelClock") {
      const title = state.hotel.follow ? "resetClock" : "followClock";
      if (await dialogs.confirm(title, `<p>${t("hotelClockHelp")}</p>`)) {
        return commit(action, { building: buildingId, follow: true, cursor: snapshot.tick });
      }
      return;
    }
    if (!state.hotel.follow || snapshot.tick <= state.hotel.cursor) return;
    const ticks = Math.min(snapshot.tick - state.hotel.cursor, 1460);
    if (await dialogs.advance(previewAdvance(state, ticks), state.currency || t("coins"))) {
      return commit(action, { building: buildingId, cursor: snapshot.tick });
    }
  }
}
