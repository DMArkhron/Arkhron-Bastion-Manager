import { PERIODS } from "./domain.mjs";

export const HOTEL_ID = "hotel-tales";
const MODULE_PATH = `modules/${HOTEL_ID}`;
const ROOM_TYPES = {
  guest: "lodging", lodging: "lodging", bedroom: "lodging", service: "commerce",
  kitchen: "workshop", garden: "farm", storage: "storage", common: "civic"
};

function text(value, size = 100) {
  return String(value ?? "").trim().slice(0, size);
}

function art(value) {
  const path = text(value, 360);
  return /^modules\/hotel-tales\/assets\/[\w./ -]+\.(?:webp|png|jpe?g|avif)$/i.test(path)
    && !path.split("/").some(part => part === ".." || part === ".") ? path : "";
}

function roomType(room) {
  const id = String(room.id ?? "");
  if (/^(quarto|dormitorio)/.test(id)) return "lodging";
  if (/cozinha|kitchen|botica|lavanderia/.test(id)) return "workshop";
  if (/taberna|re[cç]ep[cç][aã]o|refeitorio/.test(id)) return "commerce";
  if (/adega|despensa/.test(id)) return "storage";
  if (/jardim|horta/.test(id)) return "farm";
  return ROOM_TYPES[room.type] ?? "other";
}

function layout(bounds) {
  if (!bounds) return undefined;
  const rounded = Object.fromEntries(["x", "y", "w", "h"].map(key => [key, Math.round(Number(bounds[key]))]));
  return Object.values(rounded).every(value => Number.isInteger(value) && value >= 0 && value <= 100) ?
    { ...rounded, w: Math.max(8, rounded.w), h: Math.max(8, rounded.h) } : undefined;
}

function readGuest(guest, store, maps, period, actorAllowed) {
  const location = maps.resolveGuestBuildingAndRoom(guest, period, {
    building: store.state?.guestBuildingOverrides ?? {}
  });
  const actorId = typeof guest.actorId === "string" && actorAllowed(guest.actorId) ? guest.actorId : "";
  return {
    id: text(guest.id), name: text(guest.name), role: text(guest.role),
    actorId, image: art(guest.defaultPortrait), building: text(location?.buildingId), room: text(location?.roomId),
    present: store.isGuestPresentInManor?.(guest.id) !== false,
    busy: Boolean(store.isLockedByOther?.(guest.id)),
    dialogue: typeof guest.startDialogue === "string" ? text(guest.startDialogue) : null
  };
}

export function hotelProjection(api, maps, { actorAllowed = () => false, includeEconomy = false } = {}) {
  const store = api?.store;
  if (!store || typeof store.getAllGuests !== "function" || typeof maps?.getWorldBuildings !== "function"
    || typeof maps.resolveGuestBuildingAndRoom !== "function") return null;
  const day = Number(store.state?.day);
  const rawPeriod = Number(store.state?.periodIndex);
  const validClock = Number.isInteger(day) && day >= 1 && day <= 250_000_000 &&
    Number.isInteger(rawPeriod) && rawPeriod >= 0 && rawPeriod < PERIODS.length;
  const periodIndex = validClock ? rawPeriod : 0;
  const period = PERIODS[periodIndex];
  const buildings = maps.getWorldBuildings().map(building => ({
    id: text(building.id), name: text(building.name), note: text(building.description, 260),
    rooms: (building.rooms ?? []).map(room => ({
      sourceRoom: text(room.id), name: text(room.name), note: text(room.description, 420),
      type: roomType(room), layout: layout(room.bounds),
      image: art(room.defaultImages?.[period] ?? room.defaultImages?.morning),
      minigames: (room.actions ?? []).filter(action => action.type === "minigame" && action.minigame &&
        store.isMinigameEnabled?.(action.minigame) !== false)
        .map(action => ({ id: text(action.minigame), name: text(action.label) }))
    })).filter(room => room.sourceRoom && room.name)
  })).filter(building => building.id && building.name);
  const guestList = store.getAllGuests();
  const guests = (Array.isArray(guestList) ? guestList : []).filter(guest => guest && (!guest.actorId || actorAllowed(guest.actorId)))
    .map(guest => readGuest(guest, store, maps, period, actorAllowed))
    .filter(guest => guest.id && guest.name);
  const currency = Number(store.state?.coins);
  const prestige = Number(store.state?.reputation);
  return {
    day: validClock ? day : null, tick: validClock ? (day - 1) * 4 + periodIndex : null,
    period, buildings, guests,
    cash: includeEconomy && Number.isFinite(currency) ? currency : null,
    prestige: includeEconomy && Number.isFinite(prestige) ? prestige : null
  };
}

export class HotelConnection {
  constructor({ getModule, resolveRoute, mayUseHotel, actorAllowed }) {
    this.getModule = getModule;
    this.resolveRoute = resolveRoute;
    this.mayUseHotel = mayUseHotel;
    this.actorAllowed = actorAllowed;
    this.maps = null;
  }

  get api() {
    if (!this.mayUseHotel()) return null;
    const module = this.getModule(HOTEL_ID);
    return module?.active ? module.api : null;
  }

  async loadMaps() {
    if (this.maps) return this.maps;
    // Use the installed module's own room definitions, never a remote or imported ZIP URL.
    const url = this.resolveRoute(`${MODULE_PATH}/scripts/core/world-map.js`);
    this.maps = import(url).catch(() => {
      this.maps = null;
      return null;
    });
    return this.maps;
  }

  async project({ includeEconomy = false } = {}) {
    const api = this.api;
    if (!api) return null;
    try {
      const maps = await this.loadMaps();
      return hotelProjection(api, maps, { actorAllowed: this.actorAllowed, includeEconomy });
    } catch (error) {
      console.warn("Establishment Manager | Hotel Tales adapter unavailable", error?.name);
      return null;
    }
  }

  subscribe(onChange) {
    const store = this.api?.store;
    return store?.subscribe?.((_data, event) => {
      if (event?.type !== "simulationTick" && event?.type !== "spicyKey") onChange();
    });
  }

  open() {
    const api = this.api;
    if (typeof api?.open !== "function") return false;
    api.open({ skipCinematic: true });
    return true;
  }

  async talk(guestId, buildingId) {
    const projection = await this.project();
    const guest = projection?.guests.find(row => row.id === guestId && row.building === buildingId);
    const api = this.api;
    if (!guest?.present || guest.busy || typeof api?.openDialogue !== "function") return false;
    api.openDialogue(guest.dialogue, guest.id);
    return true;
  }

  async play(buildingId, roomId, gameId) {
    const projection = await this.project();
    const building = projection?.buildings.find(row => row.id === buildingId);
    const room = building?.rooms.find(row => row.sourceRoom === roomId);
    const api = this.api;
    if (!room?.minigames.some(row => row.id === gameId) || typeof api?.openMinigame !== "function") return false;
    api.openMinigame(gameId);
    return true;
  }
}
