import { describe, expect, it } from "vitest";
import {
  ZERO_FACTS,
  addFacts,
  cagr,
  delta,
  measureOf,
  pctChange,
  type BaseFacts,
} from "../src/lib/segmentation/metrics";

const facts = (orders: number, lines: number, revenue = 0, profit = 0): BaseFacts => ({
  orders,
  lines,
  revenue,
  profit,
});

describe("addFacts", () => {
  it("sums all four fields", () => {
    expect(addFacts(facts(1, 2, 3, 4), facts(10, 20, 30, 40))).toEqual(facts(11, 22, 33, 44));
  });
  it("freezes ZERO_FACTS, so it cannot be changed through a shared reference", () => {
    expect(() => {
      (ZERO_FACTS as { orders: number }).orders = 1;
    }).toThrow(TypeError);
    expect(ZERO_FACTS.orders).toBe(0);
  });
  it("treats ZERO_FACTS as the identity", () => {
    expect(addFacts(facts(1, 2, 3, 4), ZERO_FACTS)).toEqual(facts(1, 2, 3, 4));
  });
});

describe("measureOf", () => {
  it("returns null for linesPerOrder when there are no orders", () => {
    expect(measureOf(facts(0, 0), "linesPerOrder")).toBeNull();
  });
  it("divides lines by orders for linesPerOrder", () => {
    expect(measureOf(facts(4, 10), "linesPerOrder")).toBe(2.5);
  });
  it("returns the plain fields for the other measures", () => {
    const f = facts(4, 10, 123.5, -7);
    expect(measureOf(f, "orders")).toBe(4);
    expect(measureOf(f, "revenue")).toBe(123.5);
    expect(measureOf(f, "profit")).toBe(-7);
  });
});

describe("delta", () => {
  it("is null when either side is null", () => {
    expect(delta(null, 3)).toBeNull();
    expect(delta(3, null)).toBeNull();
  });
  it("subtracts base from current", () => {
    expect(delta(5, 3)).toBe(2);
    expect(delta(3, 5)).toBe(-2);
  });
});

describe("pctChange", () => {
  it("computes the fractional change", () => {
    expect(Math.abs((pctChange(110, 100) as number) - 0.1)).toBeLessThan(1e-12);
  });
  it("is null for a zero, negative or null base", () => {
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(5, -2)).toBeNull();
    expect(pctChange(5, null)).toBeNull();
    expect(pctChange(null, 5)).toBeNull();
  });
});

describe("cagr", () => {
  it("computes the compound annual growth rate", () => {
    expect(Math.abs((cagr(200, 100, 5) as number) - (Math.pow(2, 0.2) - 1))).toBeLessThan(1e-12);
  });
  it("is null for a zero or negative start", () => {
    expect(cagr(100, 0, 5)).toBeNull();
    expect(cagr(100, -1, 5)).toBeNull();
  });
  it("is null for a negative end or null inputs", () => {
    expect(cagr(-1, 100, 5)).toBeNull();
    expect(cagr(null, 100, 5)).toBeNull();
    expect(cagr(100, null, 5)).toBeNull();
  });
  it("is -1 when the end is zero", () => {
    expect(cagr(0, 100, 5)).toBe(-1);
  });
  it("is null for a non-positive span", () => {
    expect(cagr(200, 100, 0)).toBeNull();
  });
});
