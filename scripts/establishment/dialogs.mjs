import { KINDS, ROLES, ROOM_TYPES, dayOf, periodOf } from "./domain.mjs";

export const escape = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

export function forms(t, Dialog) {
  const input = (key, name, value, options = "") =>
    `<label><span>${t(key)}</span><input name="${name}" value="${escape(value)}" ${options}></label>`;
  const numeric = (key, name, value, min = 0, max = 999999999) =>
    input(key, name, value, `type="number" step="1" min="${min}" max="${max}" required`);
  const area = (name, value, limit = 1600) =>
    `<label><span>${t("description")}</span><textarea name="${name}" rows="3" maxlength="${limit}">${escape(value)}</textarea></label>`;
  const check = (key, name, value) =>
    `<label class="aem-check"><input type="checkbox" name="${name}" ${value ? "checked" : ""}><span>${t(key)}</span></label>`;
  const asset = (key, name, value) =>
    `<label><span>${t(key)}</span><file-picker name="${name}" value="${escape(value)}" type="image"></file-picker></label>`;
  const select = (key, name, list, selected) =>
    `<label><span>${t(key)}</span><select name="${name}">${list.map(([value, label]) =>
      `<option value="${escape(value)}"${value === selected ? " selected" : ""}>${escape(label)}</option>`).join("")}</select></label>`;
  const options = values => values.map(value => [value, t(value)]);
  const empty = list => [["", t("none")], ...list];
  const rows = list => list.map(entry => [entry.id, entry.name]);
  const grid = (...parts) => `<div class="aem-form-grid">${parts.join("")}</div>`;
  const help = key => `<p class="aem-dialog-help">${t(key)}</p>`;
  const section = (key, icon, body) => `<section class="aem-form-section"><h3><i class="fa-solid ${icon}" aria-hidden="true"></i> ${t(key)}</h3>${body}</section>`;

  function ask(title, content, { action = "save", width = 470, profile = false } = {}) {
    return Dialog.wait({
      classes: profile ? ["aem-dialog", "aem-profile"] : ["aem-dialog"], position: { width }, window: { title: t(title) },
      content: `<div class="aem-form">${content}</div>`,
      buttons: [
        { action: "accept", label: t(action), default: true,
          callback: (_event, button) => button.form.reportValidity() ? new FormData(button.form) : null },
        { action: "cancel", label: t("cancel"), callback: () => null }
      ],
      rejectClose: false
    });
  }

  function confirm(key, content) {
    return Dialog.confirm({
      window: { title: t(key) }, classes: ["aem-dialog"],
      content: `<div class="aem-confirm">${content}</div>`,
      yes: { label: t(key) }, no: { label: t("cancel") }, rejectClose: false
    });
  }

  return {
    confirm,
    profile: (place, scenes, shared) => ask(place ? "edit" : "newPlace",
      section("identity", "fa-house-flag", grid(input("name", "name", place?.name, 'required maxlength="100"'),
        select("kind", "kind", options(KINDS), place?.kind ?? "inn"))) +
      section("setup", "fa-sliders", grid(input("currency", "currency", place?.currency, 'maxlength="12"'),
        place ? "" : numeric("startingCash", "cash", 0)) +
        check("shared", "shared", shared) + (place ? "" : check("starter", "starter", true))) +
      `<details class="aem-form-section" ${place?.description || place?.map || place?.sceneId ? "open" : ""}>
        <summary><i class="fa-solid fa-map" aria-hidden="true"></i> ${t("presentation")}</summary>${area("description", place?.description)}
        ${select("scene", "sceneId", empty(rows(scenes)), place?.sceneId)}${asset("mapImage", "map", place?.map)}</details>`,
      { width: 640, profile: true }),
    room: room => ask(room ? "edit" : "newRoom",
      grid(input("name", "name", room?.name, 'required maxlength="100"'),
        select("kind", "type", options(ROOM_TYPES), room?.type ?? "workshop")) +
      (!room ? check("existing", "existing", false) : "") +
      (room && room.status !== "planned" ? "" :
        grid(numeric("buildDays", "days", room?.buildDays ?? 3, 1, 3650), numeric("buildCost", "cost", room?.cost ?? 0))) +
      grid(numeric("income", "income", room?.income ?? 0), numeric("interval", "interval", room ? room.interval / 4 : 7, 1, 365)) +
      area("note", room?.note, 1000) + asset("image", "image", room?.image) +
      (room ? `<fieldset><legend>${t("position")}</legend>${grid(
        numeric("X", "x", room.layout.x, 0, 100), numeric("Y", "y", room.layout.y, 0, 100),
        numeric("width", "w", room.layout.w, 8, 100), numeric("height", "h", room.layout.h, 8, 100))}</fieldset>` : ""),
      { width: 590 }),
    constructionImport: () => ask("constructionImport", help("constructionHelp") +
      '<input type="file" name="book" accept=".json,application/json" required>', { action: "constructionImport" }),
    constructionPick: catalog => ask("constructionCatalog",
      select("room", "rule", catalog.map(rule => [rule.id,
        `${t(rule.kind === "structure" ? "structure" : "expansion")} · ${rule.name} · ${rule.points} RP · ${rule.cost} GP · ${rule.days} ${t("days")}`])),
      { width: 680 }),
    constructionPlan: (rule, bases, currency, bonuses) => ask("constructionCatalog",
      `<strong>${escape(rule.name)}</strong><p>${rule.cost} ${escape(currency)} · ${rule.days} ${t("days")} · ${rule.points} RP</p>` +
      (rule.minBasePoints ? `<small>${t("walrockMinimum")} · ${rule.minBasePoints} RP</small>` : "") +
      ((rule.requirementKey || rule.requirement) ?
        `<p>${escape(rule.requirementKey ? t(rule.requirementKey) : rule.requirement)}</p>` + check("requirementsMet", "qualified", false) : "") +
      `<small>${t("constructionUpkeep")} · ${escape(rule.upkeep || "—")} | ${t("constructionIncome")} · ${escape(rule.income || "—")}</small>` +
      (rule.kind === "expansion" ? select("structure", "parent", rows(bases)) : "") +
      (rule.kind === "structure" ? check("existing", "existing", false) : "") +
      (bonuses?.length ? select("includedRoom", "bonus", rows(bonuses)) : "") +
      input("name", "name", rule.name, 'required maxlength="100"') +
      select("kind", "type", options(ROOM_TYPES), "other"),
      { width: 580 }),
    person: (person, rooms, actors, preferredRoom) => ask(person ? "edit" : "hire",
      grid(input("name", "name", person?.name, 'required maxlength="100"'),
        select("role", "role", options(ROLES), person?.role ?? "worker")) +
      input("job", "job", person?.job, 'maxlength="100"') +
      grid(select("room", "roomId", empty(rows(rooms)), person?.roomId ?? preferredRoom),
        select("actor", "actorId", empty(rows(actors)), person?.actorId)) +
      (person ? "" : numeric("hiringCost", "cost", 0)) + asset("image", "image", person?.image),
      { action: person ? "save" : "hire", width: 525 }),
    recipe: recipe => ask(recipe ? "editRecipe" : "recipe", input("product", "name", recipe?.name, 'required maxlength="100"') +
      grid(numeric("days", "days", recipe?.days ?? 3, 1, 365), numeric("quantity", "quantity", recipe?.quantity ?? 1, 1, 1000),
        numeric("materialCost", "cost", recipe?.cost ?? 0), numeric("price", "price", recipe?.price ?? 1))),
    produce: (recipe, workers, currency) => ask("produce",
      `<p><strong>${escape(recipe.name)}</strong> ×${recipe.quantity} · ${recipe.days} ${t("days")} · ${t("materialCost")} ${recipe.cost} ${escape(currency)}</p>` +
      select("worker", "workerId", rows(workers)), { action: "produce" }),
    sell: (batch, currency) => ask("sell", `<p><strong>${escape(batch.name)}</strong> · ${t("price")} ${batch.price} ${escape(currency)}</p>` +
      numeric("quantity", "quantity", batch.quantity, 1, batch.quantity), { action: "sell" }),
    fund: () => ask("fund", numeric("amount", "amount", 0, -999999999) + input("reason", "reason", "", 'maxlength="100"')),
    days: () => ask("advance", numeric("days", "days", 7, 1, 365), { action: "advance" }),
    advance: (preview, currency) => confirm("advance",
      `<p><strong>${t("day")} ${dayOf(preview.tick)}</strong> · ${t(periodOf(preview.tick))}</p>` +
      (preview.updates.length ? `<h3>${t("projected")}</h3><ul>${preview.updates.map(entry =>
        `<li>${t(entry.type)} · ${escape(entry.name)}${entry.quantity != null ? ` ×${entry.quantity}` : ""}</li>`).join("")}</ul>` : "") +
      (preview.income ? `<p><strong>+${preview.income} ${escape(currency)}</strong> · ${t("treasury")}</p>` : "")),
    event: rooms => ask("newEvent", input("name", "name", "", 'required maxlength="100"') + area("note", "", 800) +
      select("room", "roomId", empty(rows(rooms))) +
      grid(numeric("days", "days", 0, 0, 365), numeric("effect", "effect", 0, -999999999)),
      { action: "newEvent" }),
    plan: (buildings, active) => ask("importPlan", help("hotelHelp") +
      select("places", "building", rows(buildings), active), { action: "importPlan" }),
    hotelPlace: buildings => ask("newHotelPlace", select("places", "building", rows(buildings)) +
      input("name", "name", "", 'maxlength="100"') + grid(select("kind", "kind", options(KINDS), "inn"),
        numeric("startingCash", "cash", 0)) + check("shared", "shared", false), { action: "newPlace" }),
    guests: guests => ask("importGuests", `<div class="aem-check-list">${guests.map(guest =>
      `<label class="aem-check"><input type="checkbox" name="guest" value="${escape(guest.id)}"><span>${escape(guest.name)}<small>${escape(guest.role)}</small></span></label>`).join("")}</div>`, { action: "importGuests" }),
    legacy: records => ask("legacy", help("legacyHelp") +
      select("places", "id", rows(records)), { action: "legacy" })
  };
}
