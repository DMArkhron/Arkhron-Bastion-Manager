import {test} from "node:test";
import assert from "node:assert/strict";

test("advancing one bastion sends the chosen duration to relevant native characters", async () => {
  let dashboard;
  let state;
  const ready = new Map();
  const module = {};
  const calls = [];
  const character = (id, progress) => ({id, type: "character", itemTypes: {
    facility: [{system: {progress: {max: progress}}}]
  }});
  const owners = [character("building", 20), character("idle", null), character("unlinked", 10)];
  const doc = {
    id: "bastion",
    getFlag: (_module, key) => key === "bastion" ? {owners: ["building", "idle"]} : state,
    setFlag: async (_module, _key, value) => { state = value; return doc; }
  };
  Object.assign(globalThis, {
    Hooks: {once: (name, callback) => ready.set(name, callback), on() {}},
    foundry: {
      utils: {randomID: () => "id"},
      applications: {api: {
        ApplicationV2: class { render() { dashboard = this; } },
        HandlebarsApplicationMixin: Base => Base,
        DialogV2: {wait: async () => ({days: "7"})}
      }}
    },
    game: {
      user: {id: "gm", isGM: true}, users: {activeGM: {id: "another-gm"}},
      journal: new Map([[doc.id, doc]]), actors: new Map(owners.map(actor => [actor.id, actor])),
      system: {id: "dnd5e"}, modules: new Map([["arkhron-bastion-manager", module]]),
      settings: {get: () => "en"},
      dnd5e: {bastion: {advanceAllFacilities: async (actor, options) => calls.push([actor.id, options.duration])}}
    }
  });
  await import("../scripts/main.mjs");
  ready.get("ready")();
  module.api.openBastions();
  dashboard.selectedId = doc.id;
  await dashboard.manageBastion({manage: "advance", days: "7"});
  assert.equal(state, undefined);
  game.users.activeGM = game.user;
  await dashboard.manageBastion({manage: "advance", days: "7"});
  assert.equal(state.day, 8);
  assert.deepEqual(calls, [["building", 7]]);
});
