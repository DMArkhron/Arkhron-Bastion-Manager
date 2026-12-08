const text = (value, max) => String(value ?? "").trim().slice(0, max);
const int = (value, min, max) => {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) throw Error("Invalid number");
  return number;
};
const MAX_GOLD = 999_999_999;

export function readManagement(doc, namespace) {
  const saved = doc.getFlag(namespace, "management") ?? {};
  return {
    day: saved.day ?? 1, gold: saved.gold ?? 0,
    people: (saved.people ?? []).map(person => ({ ...person })),
    jobs: (saved.jobs ?? []).map(job => ({ ...job })),
    log: (saved.log ?? []).map(entry => ({ ...entry }))
  };
}

export function manage(state, action, data, id) {
  const log = (event, name, amount) => {
    state.log.unshift({ event, name, amount, day: state.day });
    state.log.length = Math.min(state.log.length, 40);
  };
  const spend = amount => {
    if (amount > state.gold) throw Error("Insufficient gold");
    state.gold -= amount;
  };
  switch (action) {
    case "fund": {
      const amount = int(data.amount, -MAX_GOLD, MAX_GOLD);
      if (!amount) throw Error("Invalid amount");
      state.gold = int(state.gold + amount, 0, MAX_GOLD);
      log(amount > 0 ? "Deposit" : "Withdrawal", "", Math.abs(amount));
      break;
    }
    case "hire": {
      const name = text(data.name, 100);
      if (!name || !["worker", "guard", "resident"].includes(data.role) || state.people.length >= 200) throw Error("Invalid recruit");
      const cost = int(data.cost, 0, MAX_GOLD);
      spend(cost);
      state.people.push({ id, name, role: data.role, actor: data.actor || "", cost });
      log("Recruited", name, cost);
      break;
    }
    case "dismiss": {
      const person = state.people.find(entry => entry.id === data.id);
      if (!person || state.jobs.some(job => job.worker === person.id && job.ready > state.day)) throw Error("Worker busy");
      state.people = state.people.filter(entry => entry.id !== person.id);
      log("Dismissed", person.name);
      break;
    }
    case "produce": {
      const name = text(data.name, 100);
      const worker = state.people.find(person => person.id === data.worker && person.role === "worker");
      if (!name || !worker || state.jobs.length >= 200 || state.jobs.some(job => job.worker === worker.id && job.ready > state.day)) throw Error("Worker unavailable");
      const days = int(data.days, 1, 365);
      const quantity = int(data.quantity, 1, 1000);
      const price = int(data.price, 0, 999999);
      const cost = int(data.cost, 0, MAX_GOLD);
      spend(cost);
      state.jobs.push({ id, name, worker: worker.id, workerName: worker.name, started: state.day, ready: state.day + days, quantity, price, cost });
      log("Production started", name, cost);
      break;
    }
    case "sell": {
      const job = state.jobs.find(entry => entry.id === data.id && entry.ready <= state.day);
      if (!job) throw Error("Goods unavailable");
      const amount = job.quantity * job.price;
      state.gold = int(state.gold + amount, 0, MAX_GOLD);
      state.jobs = state.jobs.filter(entry => entry.id !== job.id);
      log("Batch sold", job.name, amount);
      break;
    }
    case "advance": {
      const days = int(data.days, 1, 365);
      const previous = state.day;
      state.day += days;
      log("Days advanced", "", days);
      for (const job of state.jobs.filter(job => job.ready > previous && job.ready <= state.day)) log("Batch ready", job.name);
      break;
    }
    default: throw Error("Unknown action");
  }
  return state;
}
