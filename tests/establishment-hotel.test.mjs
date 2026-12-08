import assert from "node:assert/strict";
import { test } from "node:test";
import { HotelConnection, hotelProjection } from "../scripts/establishment/hotel.mjs";
import { createEstablishment, changeEstablishment } from "../scripts/establishment/domain.mjs";
import { makeView } from "../scripts/establishment/view.mjs";

function hotelFixture() {
  const calls = [];
  const store = {
    state: {
      day: 3, periodIndex: 2, coins: 18, reputation: 10,
      liveRoomOverrides: { mira: "elsewhere" }, config: { aiApiKey: "test-only-marker" },
      customAssets: { rooms: { kitchen: "https://media.invalid/private.webp" } }
    },
    getAllGuests: () => [
      { id:"mira", name:"Mira", role:"Cook", startDialogue:"mira_intro", defaultPortrait:"modules/hotel-tales/assets/portraits/mira.webp" },
      { id:"other", name:"Private actor", actorId:"private" },
      { id:"away", name:"Traveler" }
    ],
    isGuestPresentInManor: id => id !== "away",
    isLockedByOther: () => false,
    isMinigameEnabled: id => id !== "disabled"
  };
  return {
    calls, store, api: {
      store, open: options => calls.push(["open", options.skipCinematic]),
      openDialogue: (...args) => calls.push(["talk", ...args]),
      openMinigame: id => calls.push(["play", id])
    },
    maps: {
      getWorldBuildings: () => [{
        id: "inn", name: "The Inn", rooms: [{
          id: "kitchen", name: "Kitchen", bounds: {x:5.4,y:20,w:35,h:30},
          defaultImages: { evening:"modules/hotel-tales/assets/rooms/kitchen.webp" },
          actions: [
            { type:"minigame", minigame:"kitchen", label:"Cook" },
            { type:"minigame", minigame:"disabled", label:"Hidden" }
          ]
        }]
      }],
      resolveGuestBuildingAndRoom: () => ({ buildingId: "inn", roomId: "kitchen" })
    }
  };
}

test("Hotel Tales projection supplies the plan and active schedule using an allowlist", () => {
  const { api, maps } = hotelFixture();
  const projected = hotelProjection(api, maps);
  const room = projected.buildings[0].rooms[0];
  assert.equal(projected.tick, 10);
  assert.equal(projected.period, "evening");
  assert.equal(projected.guests.length, 2);
  assert.equal(projected.guests[0].room, "kitchen");
  assert.equal(projected.guests[0].present, true);
  assert.equal(projected.guests[1].present, false);
  assert.equal(room.type, "workshop");
  assert.deepEqual(room.layout, { x:5, y:20, w:35, h:30 });
  assert.deepEqual(room.minigames.map(row => row.id), ["kitchen"]);
  assert.equal(projected.cash, null);
  assert.equal(hotelProjection(api, maps, { includeEconomy: true }).cash, 18);
  assert.ok(!JSON.stringify(projected).includes("test-only-marker"));
  assert.ok(!JSON.stringify(projected).includes("Private actor"));
  assert.ok(!JSON.stringify(projected).includes("media.invalid"));
});

test("launch actions use Hotel Tales itself and honor user, room, presence and game availability", async () => {
  const { api, maps, calls } = hotelFixture();
  let allowed = true;
  const connection = new HotelConnection({
    getModule: () => ({ active:true, api }), resolveRoute: () => { throw Error("unexpected route"); },
    mayUseHotel: () => allowed, actorAllowed: () => false
  });
  connection.maps = Promise.resolve(maps);
  assert.equal(connection.open(), true);
  assert.equal(await connection.talk("mira", "other"), false);
  assert.equal(await connection.talk("away", "inn"), false);
  assert.equal(await connection.talk("mira", "inn"), true);
  assert.equal(await connection.play("inn", "kitchen", "disabled"), false);
  assert.equal(await connection.play("inn", "kitchen", "kitchen"), true);
  allowed = false;
  assert.equal(connection.open(), false);
  assert.equal(await connection.project(), null);
  assert.deepEqual(calls, [["open",true], ["talk","mira_intro","mira"], ["play","kitchen"]]);
});

test("the plan shows live visitors and artwork while imported work stays locally owned", () => {
  const { api, maps } = hotelFixture();
  const snapshot = hotelProjection(api, maps);
  const original = createEstablishment({ name: "Inn" });
  const state = changeEstablishment(original, "hotelLink", {
    building: "inn", rooms: snapshot.buildings[0].rooms
  }, () => "space");
  const view = makeView(state, { t:key=>key, asset:path=>path, getActor:()=>null, hotel:snapshot, roomId:"space" });
  assert.equal(view.selectedRoom.visiting[0].name, "Mira");
  assert.equal(view.selectedRoom.minigames[0].id, "kitchen");
  assert.equal(view.selectedRoom.image, "modules/hotel-tales/assets/rooms/kitchen.webp");
  assert.equal(view.hotel.hasNewGuests, true);
  assert.equal(state.cash, 0);
  const offline = makeView(state, { t:key=>key, asset:path=>path, getActor:()=>null, hotel:null, roomId:"space" });
  assert.equal(offline.selectedRoom.visiting.length, 0);
  assert.equal(offline.selectedRoom.image, view.selectedRoom.image);
});
