import { checkExpansion } from "./construction.mjs";

export const ID = "arkhron-establishment-manager";
export const PERIODS = ["morning", "afternoon", "evening", "night"];
export const KINDS = ["inn", "village", "estate", "workshop", "farm", "other"];
export const ROOM_TYPES = ["lodging", "workshop", "commerce", "civic", "farm", "storage", "other"];
export const ROLES = ["worker", "guard", "resident", "guest"];
const LIMIT = 999_999_999;
const LOG_LIMIT = 120;

export class RuleError extends Error {
  constructor(code) { super(code); this.code = code; }
}

const clean = (value, size = 100) => String(value ?? "").trim().slice(0, size);
const requireRule = (test, code) => { if (!test) throw new RuleError(code); };
const required = value => {
  const name = clean(value);
  requireRule(name, "requiredName");
  return name;
};
const number = (value, min, max = LIMIT) => {
  const parsed = Number(value);
  requireRule(value !== "" && value != null && Number.isInteger(parsed) && parsed >= min && parsed <= max, "invalidValue");
  return parsed;
};
const optionalNumber = (value, fallback, min, max) => number(value === "" || value == null ? fallback : value, min, max);
const oneOf = (value, choices, fallback) => choices.includes(value) ? value : fallback;
const get = (list, id) => list.find(entry => entry.id === id);
const usableRoom = (state, id) => state.rooms.find(room => room.id === id && !room.archived);
export const dayOf = tick => Math.floor(tick / PERIODS.length) + 1;
export const periodOf = tick => PERIODS[tick % PERIODS.length];
export const daysLeft = (due, now) => Math.max(0, Math.ceil((due - now) / PERIODS.length));

export function imagePath(value) {
  const path = clean(value, 500);
  if (!path || /[<>\u0000-\u001f]/.test(path)) return "";
  if (/^https:\/\//i.test(path)) {
    try { return new URL(path).href; } catch { return ""; }
  }
  if (/^(\/\/|[a-z]+:)/i.test(path)) return "";
  return path;
}

export function createEstablishment(input) {
  return {
    schema: 1, revision: 0, tick: 0, cash: optionalNumber(input.cash, 0, 0, LIMIT),
    name: required(input.name), kind: oneOf(input.kind, KINDS, "other"),
    description: clean(input.description, 1600), currency: clean(input.currency, 12),
    map: imagePath(input.map), sceneId: clean(input.sceneId),
    rooms: [], people: [], recipes: [], orders: [], stock: [], events: [], ledger: [],
    hotel: { building: "", follow: false, cursor: null }, legacy: ""
  };
}

export function starterLayout(current, makeId, t) {
  const layouts = {
    inn: [["commonHall", "commerce"], ["guestRooms", "lodging"], ["kitchen", "workshop"]],
    village: [["villageSquare", "civic"], ["market", "commerce"], ["workshop", "workshop"], ["fields", "farm"]],
    estate: [["commonHall", "civic"], ["guestRooms", "lodging"], ["storage", "storage"]],
    workshop: [["workshop", "workshop"], ["storage", "storage"], ["market", "commerce"]],
    farm: [["fields", "farm"], ["storage", "storage"], ["workshop", "workshop"]]
  };
  const state = structuredClone(current);
  const layout = layouts[state.kind] ?? [];
  for (const [index, [name, type]] of layout.entries()) {
    state.rooms.push(newRoom(state, {
      name: t(name), type, status: index < 2 ? "open" : "planned",
      days: 3, layout: { x: 4 + index % 2 * 48, y: 6 + Math.floor(index / 2) * 47, w: 44, h: 40 }
    }, makeId()));
  }
  return state;
}

function record(state, type, name = "", change = null, tick = state.tick, quantity = null) {
  state.ledger.unshift({ tick, type, name, change, quantity, balance: state.cash });
  if (state.ledger.length > LOG_LIMIT) state.ledger.length = LOG_LIMIT;
}

function money(state, amount, type, name, tick = state.tick, quantity = null) {
  const next = state.cash + amount;
  requireRule(next >= 0, "notEnoughCash");
  state.cash = number(next, 0);
  record(state, type, name, amount, tick, quantity);
}

export function roomLayout(input, index = 0) {
  const col = index % 4;
  const row = Math.floor(index / 4) % 4;
  const width = optionalNumber(input.w, 21, 8, 100);
  const height = optionalNumber(input.h, 19, 8, 100);
  return {
    x: Math.min(optionalNumber(input.x, 4 + col * 24, 0, 100), 100 - width),
    y: Math.min(optionalNumber(input.y, 4 + row * 24, 0, 100), 100 - height),
    w: width, h: height
  };
}

function newRoom(state, data, id) {
  const open = data.status === "open";
  const interval = optionalNumber(data.interval, 7, 1, 365) * 4;
  const income = optionalNumber(data.income, 0, 0, LIMIT);
  return {
    id, name: required(data.name), type: oneOf(data.type, ROOM_TYPES, "other"), archived: false,
    note: clean(data.note, 1000), image: imagePath(data.image), layout: roomLayout(data.layout ?? {}, state.rooms.length),
    sourceRoom: clean(data.sourceRoom), sourceBuilding: clean(data.sourceBuilding), status: open ? "open" : "planned",
    buildDays: optionalNumber(data.days, 1, 1, 3650), cost: optionalNumber(data.cost, 0, 0, LIMIT),
    builtAt: null, started: null, income, interval,
    nextIncome: open && income ? state.tick + interval : null
  };
}

function updateRoom(state, room, data) {
  room.name = required(data.name);
  room.type = oneOf(data.type, ROOM_TYPES, room.type);
  room.note = clean(data.note, 1000);
  room.image = imagePath(data.image);
  room.layout = roomLayout(data.layout ?? room.layout);
  if (room.status === "planned") {
    room.buildDays = number(data.days, 1, 3650);
    room.cost = number(data.cost, 0);
  }
  const income = optionalNumber(data.income, room.income, 0, LIMIT);
  const interval = optionalNumber(data.interval, room.interval / 4, 1, 365) * 4;
  if (income !== room.income || interval !== room.interval) {
    room.nextIncome = room.status === "open" && income ? state.tick + interval : null;
  }
  room.income = income;
  room.interval = interval;
}

function advance(state, amount) {
  const target = number(state.tick + number(amount, 1, 1460), 0);
  const updates = [];
  for (const room of state.rooms) {
    if (room.archived) continue;
    if (room.status === "building" && room.builtAt <= target) {
      room.status = "open";
      room.nextIncome = room.income ? room.builtAt + room.interval : null;
      addIncludedRoom(state, room);
      updates.push({ tick: room.builtAt, type: "built", name: room.name });
    }
    if (room.status === "open" && room.income && room.nextIncome != null && room.nextIncome <= target) {
      const cycles = Math.floor((target - room.nextIncome) / room.interval) + 1;
      const last = room.nextIncome + (cycles - 1) * room.interval;
      room.nextIncome = last + room.interval;
      updates.push({ tick: last, type: "serviceEarned", name: room.name, amount: room.income * cycles, quantity: cycles });
    }
  }
  for (const order of state.orders) {
    if (order.due > target) continue;
    state.stock.push({
      id: order.id, name: order.name, roomId: order.roomId, quantity: order.quantity,
      price: order.price, readyAt: order.due
    });
    updates.push({ tick: order.due, type: "batchReady", name: order.name, quantity: order.quantity });
  }
  state.orders = state.orders.filter(order => order.due > target);
  for (const event of state.events) {
    if (event.status !== "scheduled" || event.due > target) continue;
    event.status = "pending";
    updates.push({ tick: event.due, type: "eventReady", name: event.name });
  }
  for (const entry of updates.sort((a, b) => a.tick - b.tick)) {
    if (entry.amount) money(state, entry.amount, entry.type, entry.name, entry.tick, entry.quantity);
    else record(state, entry.type, entry.name, null, entry.tick, entry.quantity ?? null);
  }
  state.tick = target;
  record(state, "advanced", "", null, target, amount);
  return updates;
}

function addIncludedRoom(state, room) {
  const included = room.construction?.included;
  if (!included) return;
  const id = room.id + "-included";
  if (state.rooms.some(row => row.id === id)) return;
  const extra = newRoom(state, { name: included.name, status: "open" }, id);
  extra.construction = { ...included, parent: room.id, points: 0 };
  state.rooms.push(extra);
}

export function previewAdvance(current, ticks) {
  const state = structuredClone(current);
  const updates = advance(state, ticks);
  return { tick: state.tick, updates, income: state.cash - current.cash };
}

function addHotelGuest(state, guest, makeId) {
  const guestId = required(guest.id);
  const existing = state.people.find(person => person.hotelGuest === guestId);
  if (existing) return false;
  const roomId = state.rooms.find(room => !room.archived && room.sourceBuilding === state.hotel.building && room.sourceRoom === guest.room)?.id ?? "";
  state.people.push({
    id: makeId(), name: required(guest.name), role: "guest", roomId,
    actorId: clean(guest.actorId), image: imagePath(guest.image),
    job: clean(guest.role), hotelGuest: guestId
  });
  return true;
}

export function changeEstablishment(current, command, data, makeId) {
  const state = structuredClone(current);
  switch (command) {
    case "edit": {
      state.name = required(data.name);
      state.kind = oneOf(data.kind, KINDS, state.kind);
      state.description = clean(data.description, 1600);
      state.currency = clean(data.currency, 12);
      state.map = imagePath(data.map);
      state.sceneId = clean(data.sceneId);
      break;
    }
    case "fund": {
      const amount = number(data.amount, -LIMIT, LIMIT);
      requireRule(amount !== 0, "invalidValue");
      money(state, amount, amount > 0 ? "deposit" : "withdrawal", clean(data.reason));
      break;
    }
    case "room": {
      if (data.id) {
        const room = get(state.rooms, data.id);
        requireRule(room, "missingRoom");
        updateRoom(state, room, data);
      } else {
        requireRule(state.rooms.length < 120, "capacity");
        const room = newRoom(state, data, makeId());
        if (data.construction) {
          room.construction = data.construction;
          const problem = room.status === "open" && checkExpansion(state, room.construction, room.id);
          if (problem) throw new RuleError(problem);
        }
        state.rooms.push(room);
        if (room.status === "open") addIncludedRoom(state, room);
        record(state, "roomAdded", room.name);
      }
      break;
    }
    case "position": {
      const room = get(state.rooms, data.id);
      requireRule(room, "missingRoom");
      room.layout = roomLayout({ ...room.layout, x: data.x, y: data.y });
      break;
    }
    case "build": {
      const room = get(state.rooms, data.id);
      requireRule(room?.status === "planned" && !room.archived, "notPlanned");
      const problem = checkExpansion(state, room.construction, room.id);
      if (problem) throw new RuleError(problem);
      money(state, -room.cost, "buildStarted", room.name);
      room.status = "building";
      room.started = state.tick;
      room.builtAt = state.tick + room.buildDays * 4;
      break;
    }
    case "archive": {
      const room = get(state.rooms, data.id);
      requireRule(room && !room.archived, "missingRoom");
      requireRule(!state.rooms.some(row => !row.archived && row.construction?.parent === room.id), "spaceUsed");
      requireRule(room.status !== "building" && !state.people.some(row => row.roomId === room.id) &&
        !state.orders.some(row => row.roomId === room.id) && !state.stock.some(row => row.roomId === room.id) &&
        !state.events.some(row => row.roomId === room.id && ["scheduled", "pending"].includes(row.status)), "spaceUsed");
      room.archived = true;
      room.nextIncome = null;
      record(state, "archiving", room.name);
      break;
    }
    case "restore": {
      const room = get(state.rooms, data.id);
      requireRule(room?.archived, "missingRoom");
      const problem = room.status !== "planned" && checkExpansion(state, room.construction, room.id);
      if (problem) throw new RuleError(problem);
      room.archived = false;
      room.nextIncome = room.status === "open" && room.income ? state.tick + room.interval : null;
      record(state, "restored", room.name);
      break;
    }
    case "hire": {
      const cost = optionalNumber(data.cost, 0, 0, LIMIT);
      const name = required(data.name);
      requireRule(!data.roomId || usableRoom(state, data.roomId), "missingRoom");
      requireRule(state.people.length < 500, "capacity");
      money(state, -cost, "hired", name);
      state.people.push({
        id: makeId(), name, job: clean(data.job), role: oneOf(data.role, ROLES, "resident"),
        roomId: clean(data.roomId), actorId: clean(data.actorId), image: imagePath(data.image), hotelGuest: ""
      });
      break;
    }
    case "person": {
      const person = get(state.people, data.id);
      requireRule(person, "missingPerson");
      requireRule(!data.roomId || usableRoom(state, data.roomId), "missingRoom");
      const role = oneOf(data.role, ROLES, person.role);
      if (role !== person.role || (data.roomId || "") !== person.roomId) {
        requireRule(!state.orders.some(order => order.workerId === person.id), "workerBusy");
      }
      Object.assign(person, {
        name: required(data.name), role, job: clean(data.job), roomId: clean(data.roomId),
        actorId: clean(data.actorId), image: imagePath(data.image)
      });
      break;
    }
    case "dismiss": {
      const person = get(state.people, data.id);
      requireRule(person, "missingPerson");
      requireRule(!state.orders.some(order => order.workerId === person.id), "workerBusy");
      state.people = state.people.filter(entry => entry.id !== data.id);
      record(state, "dismissed", person.name);
      break;
    }
    case "recipe": {
      const existing = data.id ? get(state.recipes, data.id) : null;
      requireRule(!data.id || existing, "missingRecipe");
      const roomId = existing?.roomId ?? data.roomId;
      requireRule(usableRoom(state, roomId), "missingRoom");
      requireRule(existing || state.recipes.length < 500, "capacity");
      const recipe = {
        id: existing?.id ?? makeId(), roomId, name: required(data.name),
        days: number(data.days, 1, 365), quantity: number(data.quantity, 1, 1000),
        cost: number(data.cost, 0), price: number(data.price, 0)
      };
      if (existing) {
        Object.assign(existing, recipe);
        record(state, "recipeEdited", recipe.name);
      } else {
        state.recipes.push(recipe);
        record(state, "recipeAdded", recipe.name);
      }
      break;
    }
    case "recipeRemove": {
      const existing = get(state.recipes, data.id);
      requireRule(existing, "missingRecipe");
      state.recipes = state.recipes.filter(row => row.id !== existing.id);
      record(state, "recipeRemoved", existing.name);
      break;
    }
    case "produce": {
      const recipe = get(state.recipes, data.recipeId);
      requireRule(recipe, "missingRecipe");
      const room = get(state.rooms, recipe.roomId);
      requireRule(room?.status === "open" && !room.archived, "roomClosed");
      const worker = get(state.people, data.workerId);
      requireRule(worker?.role === "worker" && worker.roomId === recipe.roomId, "workerUnavailable");
      requireRule(!state.orders.some(order => order.workerId === worker.id), "workerBusy");
      requireRule(state.orders.length + state.stock.length < 1000, "capacity");
      money(state, -recipe.cost, "productionStarted", recipe.name);
      state.orders.push({
        id: makeId(), name: recipe.name, roomId: room.id, workerId: worker.id, workerName: worker.name,
        quantity: recipe.quantity, price: recipe.price, started: state.tick, due: state.tick + recipe.days * 4
      });
      break;
    }
    case "sell": {
      const batch = get(state.stock, data.id);
      requireRule(batch, "missingBatch");
      const quantity = number(data.quantity, 1, batch.quantity);
      money(state, batch.price * quantity, "sold", batch.name, state.tick, quantity);
      batch.quantity -= quantity;
      if (!batch.quantity) state.stock = state.stock.filter(row => row.id !== batch.id);
      break;
    }
    case "event": {
      requireRule(state.events.length < 250, "capacity");
      requireRule(!data.roomId || usableRoom(state, data.roomId), "missingRoom");
      const wait = number(data.days, 0, 365);
      state.events.unshift({
        id: makeId(), name: required(data.name), note: clean(data.note, 800), roomId: clean(data.roomId),
        due: state.tick + wait * 4, effect: number(data.effect, -LIMIT, LIMIT), status: wait ? "scheduled" : "pending"
      });
      break;
    }
    case "resolve": {
      const event = get(state.events, data.id);
      requireRule(event?.status === "pending", "missingEvent");
      if (data.accept) money(state, event.effect, "eventResolved", event.name);
      else record(state, "eventDismissed", event.name);
      event.status = data.accept ? "resolved" : "dismissed";
      break;
    }
    case "advance":
      requireRule(!state.hotel.follow, "hotelClockAssigned");
      advance(state, data.ticks);
      break;
    case "hotelLink": {
      requireRule(!state.hotel.building || state.hotel.building === data.building, "disconnectFirst");
      state.hotel.building = required(data.building);
      let added = 0;
      for (const source of data.rooms ?? []) {
        if (state.rooms.some(room => room.sourceBuilding === state.hotel.building && room.sourceRoom === source.sourceRoom)) continue;
        requireRule(state.rooms.length < 120, "capacity");
        const room = newRoom(state, { ...source, sourceBuilding: state.hotel.building, image: "", status: "open" }, makeId());
        room.fallbackImage = imagePath(source.image);
        state.rooms.push(room);
        added++;
      }
      if (added || current.hotel.building !== state.hotel.building) record(state, "hotelLinked", clean(data.name), null, state.tick, added);
      else return current;
      break;
    }
    case "hotelGuests": {
      requireRule(state.hotel.building && state.hotel.building === data.building, "notLinked");
      let imported = 0;
      for (const guest of data.guests ?? []) {
        if (state.people.some(person => person.hotelGuest === guest.id)) continue;
        requireRule(state.people.length < 500, "capacity");
        if (addHotelGuest(state, guest, makeId)) imported++;
      }
      if (!imported) return current;
      record(state, "guestsImported", "", null, state.tick, imported);
      break;
    }
    case "hotelDisconnect":
      state.hotel = { building: "", follow: false, cursor: null };
      record(state, "hotelDisconnected");
      break;
    case "hotelClock":
      requireRule(state.hotel.building && state.hotel.building === data.building, "notLinked");
      state.hotel.follow = Boolean(data.follow);
      state.hotel.cursor = state.hotel.follow ? number(data.cursor, 0) : null;
      record(state, state.hotel.follow ? "clockLinked" : "clockLocal");
      break;
    case "hotelSync": {
      requireRule(state.hotel.follow && state.hotel.building === data.building, "hotelClockLocal");
      const tick = number(data.cursor, 0);
      if (tick <= state.hotel.cursor) return current;
      const delta = Math.min(tick - state.hotel.cursor, 1460);
      advance(state, delta);
      state.hotel.cursor += delta;
      break;
    }
    default: throw new RuleError("actionFailed");
  }
  state.revision += 1;
  return state;
}

export function importBastion(name, profile, management, sourceId, makeId, workshopName) {
  const state = createEstablishment({
    name, kind: "estate", description: profile.description, cash: management.gold,
    map: profile.cover, sceneId: profile.sceneId, currency: "gp"
  });
  state.tick = Math.min(Math.max(0, (Number(management.day) || 1) - 1), 100_000) * 4;
  state.legacy = sourceId;
  if (management.jobs?.length) {
    state.rooms.push(newRoom(state, { name: workshopName || name, type: "workshop", status: "open" }, makeId()));
  }
  const peopleIds = new Map();
  for (const person of management.people ?? []) {
    const id = makeId();
    state.people.push({
      id, name: required(person.name), job: "", role: oneOf(person.role, ROLES, "resident"),
      roomId: "", actorId: /^Actor\.[\w-]+$/.test(person.actor ?? "") ? person.actor.slice(6) : "",
      image: "", hotelGuest: ""
    });
    peopleIds.set(person.id, id);
  }
  for (const order of management.jobs ?? []) {
    const workerId = peopleIds.get(order.worker) ?? "";
    const room = state.rooms[0];
    const person = get(state.people, workerId);
    if (person && !person.roomId) person.roomId = room.id;
    const start = Math.max(0, Number(order.started || 1) - 1) * 4;
    const due = Math.max(0, Number(order.ready || 1) - 1) * 4;
    const batch = { id: makeId(), name: required(order.name), roomId: room.id, quantity: order.quantity, price: order.price };
    if (due <= state.tick) state.stock.push({ ...batch, readyAt: due });
    else state.orders.push({ ...batch, workerId, workerName: clean(order.workerName), started: start, due });
  }
  const oldLedger = {
    Deposit: "deposit", Withdrawal: "withdrawal", Recruited: "hired", Dismissed: "dismissed",
    "Production started": "productionStarted", "Batch ready": "batchReady", "Batch sold": "sold", "Days advanced": "advanced"
  };
  for (const entry of (management.log ?? []).slice(0, LOG_LIMIT - 1)) {
    const sign = ["Withdrawal", "Recruited", "Production started"].includes(entry.event) ? -1 : 1;
    state.ledger.push({
      tick: Math.max(0, Number(entry.day || 1) - 1) * 4, type: oldLedger[entry.event] ?? "bastionImported",
      name: clean(entry.name), change: entry.amount == null || entry.event === "Days advanced" ? null : sign * entry.amount,
      balance: null, quantity: entry.event === "Days advanced" ? entry.amount * 4 : null
    });
  }
  record(state, "bastionImported", name);
  return state;
}
