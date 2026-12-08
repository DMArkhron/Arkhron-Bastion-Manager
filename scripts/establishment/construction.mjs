const tag = value => String(value ?? "").replace(/\{@\w+ ([^}]+)\}/g, (_, parts) => {
  const fields = parts.split("|");
  return fields[2] || fields[0];
}).trim().slice(0, 300);
const keyOf = value => tag(value).toLowerCase();
const values = cell => tag(cell).replaceAll(",", "").match(/\d+/g)?.map(Number) ?? [];
const rowName = row => tag(row[0]);

export function readConstructionBook(book) {
  if (!book?._meta?.sources?.some(source => source.json === "FT&S") || !Array.isArray(book.table)) throw Error("Invalid construction book");
  const table = name => book.table.find(entry => entry.name === name && entry.source === "FT&S")?.rows;
  const structures = table("Buildable Structures");
  const expansions = table("Room Expansions");
  if (!Array.isArray(structures) || !Array.isArray(expansions) || structures.length > 200 || expansions.length > 200) throw Error("Invalid construction tables");
  const requirements = new Map();
  for (const reward of (Array.isArray(book.reward) ? book.reward : []).slice(0, 400)) {
    const items = (Array.isArray(reward.entries) ? reward.entries : []).flatMap(entry => Array.isArray(entry?.items) ? entry.items : []);
    const requirement = items.find(item => /^requirements:?$/i.test(item.name));
    if (requirement) requirements.set(keyOf(reward.name), tag(requirement.entry ?? requirement.entries?.[0]));
  }
  const catalog = [];
  for (const [kind, rows] of [["structure", structures], ["expansion", expansions]]) {
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const points = values(row[1]), costs = values(row[2]), days = values(row[3]);
      if (!points.length || !costs.length || !days.length) continue;
      for (const [i, point] of points.entries()) {
        const name = rowName(row);
        const requirement = requirements.get(keyOf(name)) ?? "";
        catalog.push({ id: `${kind}:${keyOf(name)}:${i}`, key: keyOf(name), name, kind, points: point,
          cost: costs[i] ?? costs[0], days: days[i] ?? days[0], repeatable: kind === "expansion" && /^yes/i.test(tag(row[4])),
          bonus: kind === "structure" ? keyOf(row[5]) : "",
          requirement, minBasePoints: Number(requirement.match(/at least (\d+) total room points/i)?.[1] ?? 0), upkeep: tag(row[8]),
          staffing: [tag(row[6]), tag(row[7])], income: kind === "expansion" ? tag(row[5]) : "" });
      }
    }
  }
  if (!catalog.some(row => row.kind === "structure") || !catalog.some(row => row.kind === "expansion")) throw Error("Empty construction tables");
  return catalog;
}

export function checkExpansion(state, rule, roomId) {
  if (rule?.kind !== "expansion") return null;
  const base = state.rooms.find(room => room.id === rule.parent && !room.archived && room.status === "open" && room.construction?.kind === "structure");
  if (!base) return "constructionBase";
  if (base.construction.points < (rule.minBasePoints ?? 0)) return "constructionCapacity";
  const used = state.rooms.filter(room => room.id !== roomId && !room.archived && room.status !== "planned" && room.construction?.parent === base.id);
  if ((!rule.repeatable && used.some(room => room.construction.key === rule.key))) return "constructionRepeat";
  return used.reduce((sum, room) => sum + room.construction.points, rule.points) > base.construction.points ? "constructionCapacity" : null;
}
