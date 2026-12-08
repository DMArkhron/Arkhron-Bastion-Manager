import { ID, RuleError, changeEstablishment, createEstablishment, importBastion, starterLayout } from "./domain.mjs";

const LEGACY_ID = "arkhron-bastion-manager";
const updating = new Map();
const GM_KEY = "create-establishment";

export const mayManage = () => Boolean(game.user?.isGM && (!game.users.activeGM || game.users.activeGM.id === game.user.id));
export const stateOf = doc => doc?.getFlag(ID, "establishment");
export const mayRead = doc => stateOf(doc)?.schema === 1 &&
  (game.user?.isGM || doc.testUserPermission(game.user, "OBSERVER"));
export const places = () => game.journal.filter(mayRead).sort((a, b) => a.name.localeCompare(b.name));

export function mayReadActor(id) {
  const actor = game.actors?.get(id);
  return Boolean(actor && (game.user?.isGM || actor.testUserPermission(game.user, "OBSERVER")));
}

export function readableScene(id) {
  const scene = game.scenes?.get(id);
  return scene && (game.user?.isGM || scene.visible) ? scene : null;
}

function assertGM() {
  if (!mayManage()) throw new RuleError("gmOnly");
}

function serialize(key, operation) {
  const task = (updating.get(key) ?? Promise.resolve()).catch(() => {}).then(operation);
  updating.set(key, task);
  return task.finally(() => {
    if (updating.get(key) === task) updating.delete(key);
  });
}

async function saveNew(state, shared) {
  const folder = game.folders.find(row => row.type === "JournalEntry" && row.getFlag(ID, "root")) ??
    await Folder.implementation.create({ name: "Arkhron — Establishments", type: "JournalEntry", flags: { [ID]: { root: true } } });
  const created = await JournalEntry.implementation.create({
    name: state.name, folder: folder?.id, ownership: { default: shared ? 2 : 0 },
    flags: { [ID]: { establishment: state } }
  });
  if (!created) throw new RuleError("actionFailed");
  return created;
}

export function createPlace(data, t) {
  return serialize(GM_KEY, async () => {
    assertGM();
    const state = createEstablishment(data);
    const seeded = data.starter ? starterLayout(state, () => foundry.utils.randomID(), t) : state;
    return saveNew(seeded, Boolean(data.shared));
  });
}

export function createHotelPlace(data, building) {
  return serialize(GM_KEY, async () => {
    assertGM();
    const original = createEstablishment({ ...data, name: data.name.trim() || building.name });
    const state = changeEstablishment(original, "hotelLink", {
      building: building.id, name: building.name, rooms: building.rooms
    }, () => foundry.utils.randomID());
    return saveNew(state, Boolean(data.shared));
  });
}

export function legacyPlaces() {
  if (!mayManage()) return [];
  const mapped = new Set(places().map(doc => stateOf(doc).legacy).filter(Boolean));
  return game.journal.filter(doc => doc.getFlag(LEGACY_ID, "bastion") && !mapped.has(doc.id));
}

export function copyBastion(id, workshopName) {
  return serialize(GM_KEY, async () => {
    assertGM();
    const doc = legacyPlaces().find(row => row.id === id);
    if (!doc) throw new RuleError("legacyMissing");
    const profile = doc.getFlag(LEGACY_ID, "bastion");
    const management = doc.getFlag(LEGACY_ID, "management") ?? {};
    const state = importBastion(doc.name, profile, management, doc.id, () => foundry.utils.randomID(), workshopName);
    return saveNew(state, false);
  });
}

export function perform(id, command, data, { expectedRevision } = {}) {
  return serialize(id, async () => {
    assertGM();
    const doc = game.journal.get(id);
    if (!mayRead(doc)) throw new RuleError("changed");
    const current = stateOf(doc);
    if (expectedRevision != null && current.revision !== expectedRevision) throw new RuleError("changed");
    const updated = changeEstablishment(current, command, data, () => foundry.utils.randomID());
    if (updated === current) return false;
    const changes = { [`flags.${ID}.establishment`]: updated };
    if (command === "edit") {
      changes.name = updated.name;
      changes["ownership.default"] = data.shared ? 2 : 0;
    }
    const saved = await doc.update(changes);
    if (!saved) throw new RuleError("actionFailed");
    return true;
  });
}
