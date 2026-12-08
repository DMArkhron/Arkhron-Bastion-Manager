import assert from "node:assert/strict";
import { test } from "node:test";
import { ID, createEstablishment } from "../scripts/establishment/domain.mjs";
import { perform, mayRead } from "../scripts/establishment/persistence.mjs";

test("the active GM serializes changes and a stale confirmation cannot double-book the treasury", async () => {
  let state = createEstablishment({ name:"Inn", cash:5 });
  const doc = {
    getFlag: () => state, testUserPermission: () => false,
    update: async changes => { state = changes[`flags.${ID}.establishment`]; return doc; }
  };
  globalThis.game = { user:{ id:"gm", isGM:true }, users:{activeGM:{id:"gm"}}, journal:new Map([["inn",doc]]) };
  globalThis.foundry = { utils:{randomID:()=>"id"} };
  const changes = await Promise.allSettled([
    perform("inn", "fund", {amount:2}, {expectedRevision:0}),
    perform("inn", "fund", {amount:2}, {expectedRevision:0})
  ]);
  assert.equal(changes[0].status, "fulfilled");
  assert.equal(changes[1].reason.code, "changed");
  assert.equal(state.cash, 7);
  game.user = {id:"player",isGM:false};
  assert.equal(mayRead(doc), false);
  doc.testUserPermission = () => true;
  assert.equal(mayRead(doc), true);
  await assert.rejects(perform("inn", "fund", {amount:10}), { code:"gmOnly" });
  assert.equal(state.cash, 7);
});

test("the add-on registers a Hub button in an Old-School Essentials world", async () => {
  const once = new Map();
  const on = new Map();
  const modules = new Map([[ID, {}], ["arkhron-hub", {active:true}]]);
  let options;
  Object.assign(globalThis, {
    foundry:{ applications:{api:{
      ApplicationV2:class {}, HandlebarsApplicationMixin:Base=>Base, DialogV2:{}
    }} },
    game:{ modules, system:{id:"ose"}, settings:{ get:()=>"en", register() {} } },
    Hooks:{ once:(key,fn)=>once.set(key,fn), on:(key,fn)=>on.set(key,fn) },
    Handlebars:{ registerHelper(){} },
    ui:{ controls:{render: value=>{options=value;}} }
  });
  await import("../scripts/establishment/main.mjs");
  once.get("init")();
  once.get("ready")();
  assert.equal(options.reset, true);
  const controls = { tokens:{ order:0, tools:{} }, "arkhron-hub":{order:5, tools:{other:{order:0}}} };
  on.get("getSceneControlButtons")(controls);
  assert.ok(controls["arkhron-hub"].tools.other);
  assert.equal(controls["arkhron-hub"].tools["arkhron-hub-establishments"].title, "Establishment Manager");
  assert.equal(Object.keys(controls.tokens.tools).length, 0);
  assert.equal(typeof modules.get(ID).api.openEstablishments, "function");
});
