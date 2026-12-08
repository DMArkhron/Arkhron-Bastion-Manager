import assert from "node:assert/strict";
import { test } from "node:test";
import { readConstructionBook } from "../scripts/establishment/construction.mjs";
import { changeEstablishment, createEstablishment } from "../scripts/establishment/domain.mjs";
import { constructionCatalog } from "../scripts/establishment/walrock-catalog.mjs";

test("a fresh world has 63 construction plans and existing overrides take precedence", () => {
  const catalog = constructionCatalog([]);
  assert.equal(catalog.length, 63);
  assert.equal(new Set(catalog.map(rule => rule.id)).size, 63);
  const inn = catalog.find(rule => rule.key === "inn, rural roadside");
  assert.deepEqual([inn.cost, inn.days, inn.points, inn.bonus], [5000, 60, 2, "lodgings"]);
  const overridden = constructionCatalog([{ ...inn, cost: 4000 }]);
  assert.equal(overridden.length, 63);
  assert.equal(overridden.find(rule => rule.id === inn.id).cost, 4000);
  const tower = catalog.find(rule => rule.key === "clock tower");
  assert.equal(tower.minBasePoints, 6);
  assert.equal(tower.requirementKey, "walrockClockwork");
});

test("the catalog retains paired variants, special prerequisites and optional upkeep", () => {
  const catalog = readConstructionBook({
    _meta: { sources: [{ json: "FT&S" }] },
    table: [
      { source: "FT&S", name: "Buildable Structures", rows: [["Inn", "2", "5,000 gp", "60 days", "", "Lodgings", "5", "10", "10 gp"]] },
      { source: "FT&S", name: "Room Expansions", rows: [["Test", "1/2 room points", "2,500/5,000 gp", "15/30 days", "Yes", "", "", "", "2 gp*"]] }
    ],
    reward: [{ name: "Test", entries: [{ items: [{ name: "Requirements:", entries: ["A structure with at least 6 total room points"] }] }] }]
  });
  assert.deepEqual(catalog.filter(x => x.kind === "expansion").map(x => [x.points, x.cost, x.days]), [[1, 2500, 15], [2, 5000, 30]]);
  assert.equal(catalog.at(-1).minBasePoints, 6);
  assert.equal(catalog.at(-1).upkeep, "2 gp*");
});

test("a structure unlocks its included expansion at completion and reserves paid expansion capacity", () => {
  let state = createEstablishment({ name: "Inn", cash: 20000 });
  let next = 0;
  const change = (action, data) => (state = changeEstablishment(state, action, data, () => String(++next)));
  const included = { name:"Lodgings", key:"lodgings", kind:"expansion", points:1, repeatable:true };
  change("room", { name:"Inn", cost:5000, days:60, construction:{kind:"structure", points:2, included} });
  change("room", { name:"Forge", cost:2500, days:15,
    construction:{kind:"expansion", parent:"1", key:"forge", points:1, repeatable:false} });
  assert.throws(() => change("build", {id:"2"}), {code:"constructionBase"});
  change("build", {id:"1"});
  change("advance", {ticks:240});
  assert.equal(state.rooms.find(room=>room.id==="1-included").construction.points, 0);
  change("build", {id:"2"});
  change("room", { name:"Other forge", construction:{kind:"expansion", parent:"1", key:"forge", points:1, repeatable:false} });
  assert.throws(() => change("build", {id:"3"}), {code:"constructionRepeat"});
  change("room", { name:"Large pen", construction:{kind:"expansion", parent:"1", key:"pen", points:2, repeatable:true} });
  assert.throws(() => change("build", {id:"4"}), {code:"constructionCapacity"});
  assert.equal(state.cash, 12500);
});
