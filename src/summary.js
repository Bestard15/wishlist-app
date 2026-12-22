// Resumen de Regalar: solo con lo que ya ve quien regala. Lo entregado hace más de 45 días es de otras fiestas.
const RECENT = 45 * 86400000;
const recent = (t, now) => !!t && now - (t.toMillis?.() ?? t) < RECENT;

export function giftLine(g, wish, now) {
  const base = { price: g.price ?? null, shared: !!wish?.shared };
  if (wish?.fulfilledAt) return recent(wish.fulfilledAt, now) ? { ...base, state: "bought" } : null;
  return { ...base, state: g.bought ? "bought" : "buy" };
}
export function ideaLine(i, taken, uid, bought, now) {
  const people = Object.keys(taken || {});
  const base = { price: i.price ?? null, shared: people.length > 1 };
  if (i.done) return recent(i.doneAt, now) ? { ...base, state: "bought" } : null;
  if (bought[i.id]) return { ...base, state: "bought" };
  if (people.includes(uid)) return { ...base, state: "buy" };
  return { ...base, state: people.length ? "other" : "idea" };
}
const sum = (lines, state) => lines.filter((l) => l.state === state).reduce((s, l) => s + (l.price || 0), 0);
export const totals = (lines) => ({ spent: sum(lines, "bought"), toBuy: sum(lines, "buy") });

// rows: [{ name, lines }]. Cada persona sale una vez, en lo más urgente que tenga
export function summarize(rows) {
  const all = rows.flatMap((r) => r.lines);
  const groups = { buy: [], idea: [], none: [], bought: [], other: [] };
  for (const { name, lines, loose } of rows) {
    if (loose) continue; // «Sin asignar» suma dinero, pero no es nadie
    const has = (s) => lines.some((l) => l.state === s);
    groups[["buy", "bought", "other", "idea"].find(has) || "none"].push(name);
  }
  const mine = all.filter((l) => l.state === "bought" || l.state === "buy");
  return { ...totals(all), groups, unpriced: mine.filter((l) => l.price == null).length, shared: mine.some((l) => l.shared) };
}
