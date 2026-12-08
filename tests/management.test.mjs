import {test} from "node:test";
import assert from "node:assert/strict";
import {manage, readManagement} from "../scripts/management.mjs";

test("the bastion can hire without an actor and sell a produced batch once", () => {
  const state = readManagement({getFlag: () => undefined}, "test");
  manage(state, "fund", {amount: 40});
  manage(state, "hire", {name: "Marta", role: "worker", cost: 5}, "worker");
  assert.equal(state.people[0].actor, "");
  const batch = {name: "Candles", worker: "worker", days: 3, quantity: 4, price: 6, cost: 8};
  manage(state, "produce", batch, "batch");
  assert.equal(state.gold, 27);
  assert.throws(() => manage(state, "produce", batch, "second"), /Worker unavailable/);
  assert.throws(() => manage(state, "dismiss", {id: "worker"}), /Worker busy/);
  manage(state, "advance", {days: 2});
  assert.throws(() => manage(state, "sell", {id: "batch"}), /Goods unavailable/);
  manage(state, "advance", {days: 1});
  assert.equal(state.day, 4);
  assert.equal(state.log.filter(entry => entry.event === "Batch ready").length, 1);
  manage(state, "sell", {id: "batch"});
  assert.equal(state.gold, 51);
  assert.throws(() => manage(state, "sell", {id: "batch"}), /Goods unavailable/);
});

test("invalid costs and days leave the treasury and calendar intact", () => {
  const state = readManagement({getFlag: () => undefined}, "test");
  assert.throws(() => manage(state, "hire", {name: "Marta", role: "guard", cost: 2}, "guard"), /Insufficient gold/);
  assert.throws(() => manage(state, "advance", {days: 0}), /Invalid number/);
  assert.equal(state.day, 1);
  assert.equal(state.gold, 0);
  assert.equal(state.people.length, 0);
});
