import { describe, expect, it } from "vitest";
import { giftLine, ideaLine, summarize } from "../src/summary.js";

const now = Date.parse("2026-12-22");
const day = 86400000;

describe("resumen de regalos", () => {
  it("cada persona sale una vez, en lo más urgente", () => {
    const s = summarize([
      { name: "Papá", lines: [{ state: "bought", price: 43 }, { state: "buy", price: 30 }] },
      { name: "Reyes", lines: [{ state: "bought", price: 54.5 }, { state: "idea", price: 200 }] },
      { name: "Mamá", lines: [{ state: "idea", price: 90 }] },
      { name: "Aina", lines: [{ state: "other", price: 60 }, { state: "idea", price: 5 }] },
      { name: "Topa", lines: [] },
      { name: "Sin asignar", loose: true, lines: [{ state: "buy", price: null }] }
    ]);
    expect(s).toEqual({
      spent: 97.5, toBuy: 30, unpriced: 1, shared: false,
      groups: { buy: ["Papá"], bought: ["Reyes"], idea: ["Mamá"], other: ["Aina"], none: ["Topa"] }
    });
  });
  it("lo entregado cuenta un tiempo y luego deja de sumar", () => {
    expect(ideaLine({ id: "a", price: 5, done: true, doneAt: now - 3 * day }, {}, "yo", {}, now).state).toBe("bought");
    expect(ideaLine({ id: "a", price: 5, done: true, doneAt: now - 90 * day }, {}, "yo", {}, now)).toBe(null);
    expect(ideaLine({ id: "a", price: 5, done: true }, {}, "yo", {}, now)).toBe(null);
    expect(giftLine({ price: 5 }, { fulfilledAt: now - 90 * day }, now)).toBe(null);
    expect(giftLine({ price: 5, bought: false }, { shared: true }, now)).toEqual({ price: 5, shared: true, state: "buy" });
  });
  it("una idea no cuenta como gasto hasta que alguien dice que la compra", () => {
    const i = { id: "a", price: 5 };
    expect(ideaLine(i, {}, "yo", {}, now).state).toBe("idea");
    expect(ideaLine(i, { yo: "Yo" }, "yo", {}, now).state).toBe("buy");
    expect(ideaLine(i, { otra: "Otra" }, "yo", {}, now).state).toBe("other");
    expect(ideaLine(i, { yo: "Yo" }, "yo", { a: true }, now).state).toBe("bought");
  });
});
