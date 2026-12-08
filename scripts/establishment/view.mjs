import { dayOf, daysLeft, periodOf } from "./domain.mjs";

const ROOM_ICONS = {
  lodging: "fa-bed", workshop: "fa-hammer", commerce: "fa-store", civic: "fa-landmark",
  farm: "fa-wheat-awn", storage: "fa-boxes-stacked", other: "fa-door-open"
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const progress = (start, now, due) => clamp(Math.round(100 * (now - start) / Math.max(1, due - start)), 0, 100);

export function makeView(state, { t, asset, getActor, scene, hotel, roomId, fixedTime }) {
  const activeHotel = hotel?.buildings.find(building => building.id === state.hotel.building);
  const guests = (hotel?.guests ?? []).filter(guest => guest.building === activeHotel?.id);
  const roomsById = new Map(state.rooms.map(room => [room.id, room]));
  const hotelRooms = new Map(activeHotel?.rooms.map(room => [room.sourceRoom, room]) ?? []);
  const roomName = id => roomsById.get(id)?.name ?? "";
  const currency = state.currency || t("coins");
  const busyIds = new Set(state.orders.map(order => order.workerId));
  const people = state.people.map(person => {
    const actor = person.actorId ? getActor(person.actorId) : null;
    return {
      ...person, portrait: asset(person.image || actor?.img), actorId: actor?.id,
      label: t(person.role), busy: busyIds.has(person.id), room: roomName(person.roomId)
    };
  });
  const orders = state.orders.map(order => ({
    ...order, room: roomName(order.roomId),
    remaining: daysLeft(order.due, state.tick), pct: progress(order.started, state.tick, order.due)
  }));
  const stock = state.stock.map(batch => ({ ...batch, room: roomName(batch.roomId), value: batch.quantity * batch.price }));
  const rooms = state.rooms.filter(room => !room.archived).map(room => {
    const matched = Boolean(activeHotel && room.sourceBuilding === activeHotel.id);
    const visiting = matched ? guests.filter(guest => guest.room === room.sourceRoom && guest.present) : [];
    const staff = people.filter(person => person.roomId === room.id);
    const available = staff.some(person => person.role === "worker" && !person.busy);
    const localOrders = orders.filter(order => order.roomId === room.id);
    const recipes = state.recipes.filter(recipe => recipe.roomId === room.id).map(recipe => ({
      ...recipe, enabled: room.status === "open" && available
    }));
    const source = matched ? hotelRooms.get(room.sourceRoom) : null;
    const building = room.status === "building";
    const { x, y, w, h } = room.layout;
    const rule = room.construction;
    const reserved = rule?.kind === "structure" ? state.rooms.filter(row => row.construction?.parent === room.id &&
      !row.archived && row.status !== "planned").reduce((sum, row) => sum + row.construction.points, 0) : null;
    return {
      ...room, icon: ROOM_ICONS[room.type] ?? ROOM_ICONS.other, selected: room.id === roomId,
      position: `--aem-x:${x}%;--aem-y:${y}%;--aem-w:${w}%;--aem-h:${h}%`,
      label: t(room.type), statusLabel: t(room.status), planned: room.status === "planned",
      building, remaining: building ? daysLeft(room.builtAt, state.tick) : null,
      pct: building ? progress(room.started, state.tick, room.builtAt) : 0,
      portraits: visiting.slice(0, 3).filter(guest => guest.image).map(guest => asset(guest.image)),
      image: asset(room.image || source?.image || room.fallbackImage), staff, recipes, localOrders, available,
      onsite: new Set([...staff.map(person => person.hotelGuest || person.id), ...visiting.map(guest => guest.id)]).size,
      visiting: visiting.map(guest => ({ ...guest, portrait: asset(guest.image) })),
      minigames: source?.minigames ?? [],
      constructionLabel: rule && (reserved == null ? `${rule.points} RP · ${roomName(rule.parent)}` : `${reserved} / ${rule.points} RP`),
      hasConstruction: Boolean(rule),
      constructionRequirement: rule?.requirementKey ? t(rule.requirementKey) : rule?.requirement,
      stock: stock.filter(batch => batch.roomId === room.id)
    };
  });
  const guestIds = new Set(state.people.map(person => person.hotelGuest));
  const events = state.events.map(event => ({
    ...event, label: t(event.status), room: roomName(event.roomId), day: dayOf(event.due),
    pending: event.status === "pending", change: event.effect ? `${event.effect > 0 ? "+" : ""}${event.effect} ${currency}` : ""
  }));
  const last = state.hotel.cursor;
  const now = hotel?.tick;
  const comparable = state.hotel.follow && Number.isInteger(last) && Number.isInteger(now);
  return {
    kind: t(state.kind), day: dayOf(state.tick), period: t(periodOf(state.tick)), currency,
    people, orders, stock, rooms, events, fixedTime, scene,
    archived: state.rooms.filter(room => room.archived),
    map: asset(state.map), selectedRoom: rooms.find(room => room.selected),
    inWork: rooms.filter(room => room.building).length + orders.length,
    pendingEvents: events.filter(event => event.pending).length,
    stockUnits: stock.reduce((sum, row) => sum + row.quantity, 0),
    ledger: state.ledger.map(entry => ({
      label: t(entry.type), day: dayOf(entry.tick), name: entry.name,
      quantity: entry.type === "advanced" && entry.quantity ? `${entry.quantity} ${t("periods")}` : entry.quantity,
      signed: entry.change != null ? `${entry.change > 0 ? "+" : ""}${entry.change} ${currency}` : "",
      running: entry.balance != null ? `${entry.balance} ${currency}` : ""
    })),
    hotel: {
      connected: Boolean(hotel), linked: Boolean(state.hotel.building), building: activeHotel?.name ?? state.hotel.building,
      follow: state.hotel.follow, day: hotel?.day, period: t(hotel?.period),
      clockReady: Number.isInteger(now),
      elapsed: comparable ? Math.max(0, now - last) : 0, canSync: comparable && now > last,
      behind: comparable && now < last,
      cash: hotel?.cash, prestige: hotel?.prestige, showEconomy: hotel?.cash != null && hotel?.prestige != null,
      hasNewGuests: guests.some(guest => !guestIds.has(guest.id)),
      guests: guests.map(guest => ({
        ...guest, imported: guestIds.has(guest.id), portrait: asset(guest.image), canTalk: guest.present && !guest.busy,
        roomName: hotelRooms.get(guest.room)?.name
      }))
    }
  };
}
