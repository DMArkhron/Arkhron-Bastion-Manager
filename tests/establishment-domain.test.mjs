import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createEstablishment, changeEstablishment, starterLayout, previewAdvance, importBastion,
  dayOf, periodOf, imagePath
} from "../scripts/establishment/domain.mjs";

function workshop() {
  let next = 0;
  const id = () => String(++next);
  let state = createEstablishment({ name: "Bridge House", kind: "village", cash: 100 });
  const change = (action, data) => (state = changeEstablishment(state, action, data, id));
  return { state: () => state, id, change };
}

test("a village can build, employ a worker without an Actor, produce, sell part of a batch and resolve an event", () => {
  const { state, change } = workshop();
  change("room", { name: "Forge", type: "workshop", days: 2, cost: 10, income: 3, interval: 2 });
  const roomId = state().rooms[0].id;
  change("position", { id: roomId, x: 95, y: 8 });
  assert.equal(state().rooms[0].layout.x, 79);
  change("build", { id: roomId });
  change("hire", { name: "Marta", role: "worker", roomId, cost: 5 });
  const workerId = state().people[0].id;
  assert.equal(state().people[0].actorId, "");
  change("recipe", { roomId, name: "Horseshoes", days: 3, quantity: 5, price: 4, cost: 9 });
  const recipeId = state().recipes[0].id;
  assert.throws(() => change("produce", { recipeId, workerId }), { code: "roomClosed" });
  const preview = previewAdvance(state(), 8);
  assert.deepEqual(preview.updates.map(entry => entry.type), ["built"]);
  assert.equal(state().rooms[0].status, "building");
  change("advance", { ticks: 8 });
  change("produce", { recipeId, workerId });
  assert.throws(() => change("produce", { recipeId, workerId }), { code: "workerBusy" });
  change("recipe", { id: recipeId, name: "Heavy horseshoes", days: 4, quantity: 2, price: 9, cost: 4 });
  change("event", { name: "Market day", roomId, days: 2, effect: 4 });
  change("advance", { ticks: 12 });
  assert.equal(dayOf(state().tick), 6);
  assert.equal(periodOf(state().tick), "morning");
  assert.equal(state().stock[0].quantity, 5);
  assert.equal(state().stock[0].price, 4);
  assert.equal(state().cash, 79);
  const batchId = state().stock[0].id;
  change("sell", { id: batchId, quantity: 2 });
  assert.equal(state().stock[0].quantity, 3);
  assert.throws(() => change("sell", { id: batchId, quantity: 4 }), { code: "invalidValue" });
  const eventId = state().events[0].id;
  change("resolve", { id: eventId, accept: true });
  assert.equal(state().cash, 91);
  assert.throws(() => change("resolve", { id: eventId, accept: true }), { code: "missingEvent" });
  assert.throws(() => change("archive", { id: roomId }), { code: "spaceUsed" });
  assert.equal(state().ledger[0].balance, 91);
});

test("a calendar jump collects each due service cycle once and keeps the room's next due date", () => {
  const { state, change } = workshop();
  change("room", { name: "Guest rooms", status: "open", interval: 7, income: 13 });
  change("advance", { ticks: 4 * 21 });
  assert.equal(state().cash, 139);
  assert.equal(state().ledger.find(row => row.type === "serviceEarned").quantity, 3);
  change("advance", { ticks: 1 });
  assert.equal(state().cash, 139);
  const id = state().rooms[0].id;
  change("archive", { id });
  change("advance", { ticks: 4 * 7 });
  assert.equal(state().cash, 139);
  change("restore", { id });
  change("advance", { ticks: 4 * 7 });
  assert.equal(state().cash, 152);
});

test("a linked Hotel clock applies elapsed periods once, and a rewind leaves local state intact", () => {
  const { state, change } = workshop();
  change("hotelLink", { building: "inn", rooms: [{ name: "Tavern", sourceRoom: "tavern" }] });
  change("hotelGuests", { building: "inn", guests: [{ id: "guest-a", name: "Morgan", room: "tavern" }] });
  assert.equal(state().people[0].roomId, state().rooms[0].id);
  const imported = state();
  change("hotelGuests", { building: "inn", guests: [{ id: "guest-a", name: "Morgan", room: "tavern" }] });
  assert.equal(state(), imported);
  change("hotelLink", { building: "inn", rooms: [{ name: "Tavern", sourceRoom: "tavern" }] });
  assert.equal(state(), imported);
  assert.throws(() => change("hotelLink", { building: "different", rooms: [] }), { code: "disconnectFirst" });
  change("hotelClock", { building: "inn", follow: true, cursor: 500 });
  assert.throws(() => change("advance", { ticks: 4 }), { code: "hotelClockAssigned" });
  change("hotelSync", { building: "inn", cursor: 505 });
  const synced = state();
  assert.equal(synced.tick, 5);
  assert.equal(synced.hotel.cursor, 505);
  change("hotelSync", { building: "inn", cursor: 505 });
  change("hotelSync", { building: "inn", cursor: 501 });
  assert.equal(state(), synced);
  change("hotelDisconnect", {});
  change("advance", { ticks: 3 });
  assert.equal(state().tick, 8);
  assert.equal(state().rooms.length, 1);
});

test("starter plans and legacy records preserve space, production and accounting independently", () => {
  const { state, id } = workshop();
  const seeded = starterLayout(state(), id, key => key);
  assert.equal(seeded.rooms.length, 4);
  assert.equal(state().rooms.length, 0);
  assert.ok(seeded.rooms.some(room => room.status === "planned"));
  const old = importBastion("Old property", { cover: "worlds/campaign/map.webp" }, {
    day: 6, gold: 25, people: [{id:"worker", name:"Selma", role:"worker"}],
    jobs: [
      {name:"Bread", worker:"worker", workerName:"Selma", started:2, ready:4, quantity:10, price:2},
      {name:"Tools", worker:"worker", workerName:"Selma", started:5, ready:7, quantity:2, price:5}
    ],
    log: [{ event:"Batch sold", name:"Water", day:3, amount:10 }]
  }, "source", id, "Workshop");
  assert.equal(dayOf(old.tick), 6);
  assert.equal(old.cash, 25);
  assert.equal(old.stock[0].name, "Bread");
  assert.equal(old.orders[0].workerId, old.people[0].id);
  assert.equal(old.ledger[1].change, 10);
  assert.equal(old.legacy, "source");
  assert.equal(imagePath("javascript:alert(1)"), "");
  assert.equal(imagePath("worlds/campaign/map.webp"), "worlds/campaign/map.webp");
});
