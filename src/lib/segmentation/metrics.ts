/** The four measures the segmentation dashboard can colour and rank by. */
export type MeasureId = "linesPerOrder" | "orders" | "revenue" | "profit";

/** Additive base facts for one cell (a ZIP3, an industry, a year, or any sum of those). */
export interface BaseFacts {
  orders: number;
  lines: number;
  revenue: number;
  profit: number;
}

/** The additive identity: facts for an empty cell. Frozen, because it is shared by reference. */
export const ZERO_FACTS: Readonly<BaseFacts> = Object.freeze({ orders: 0, lines: 0, revenue: 0, profit: 0 });

/**
 * Sums two sets of base facts field by field.
 * @param a First set.
 * @param b Second set.
 * @returns A new BaseFacts; neither input is mutated.
 */
export function addFacts(a: BaseFacts, b: BaseFacts): BaseFacts {
  return {
    orders: a.orders + b.orders,
    lines: a.lines + b.lines,
    revenue: a.revenue + b.revenue,
    profit: a.profit + b.profit,
  };
}

/**
 * Reads one measure from base facts. Lines per order is a ratio, so it is null (not NaN or 0)
 * when there are no orders; the map renders null as "no data".
 * @param f Base facts.
 * @param m Which measure to read.
 * @returns The measure value, or null when undefined.
 */
export function measureOf(f: BaseFacts, m: MeasureId): number | null {
  switch (m) {
    case "linesPerOrder":
      return f.orders === 0 ? null : f.lines / f.orders;
    case "orders":
      return f.orders;
    case "revenue":
      return f.revenue;
    case "profit":
      return f.profit;
  }
}

/**
 * Absolute change from a base value.
 * @param current Current value.
 * @param base Base value.
 * @returns current - base, or null when either is null.
 */
export function delta(current: number | null, base: number | null): number | null {
  if (current === null || base === null) return null;
  return current - base;
}

/**
 * Fractional change from a base value (0.1 means +10%).
 * @param current Current value.
 * @param base Base value.
 * @returns (current - base) / base, or null when either is null or the base is zero or negative.
 */
export function pctChange(current: number | null, base: number | null): number | null {
  if (current === null || base === null || base <= 0) return null;
  return (current - base) / base;
}

/**
 * Compound annual growth rate over a span of years.
 * @param end Value at the end of the span.
 * @param start Value at the start of the span.
 * @param years Length of the span in years.
 * @returns (end / start)^(1 / years) - 1, or null when either value is null, start is zero or
 *   negative, end is negative, or years is not positive.
 */
export function cagr(end: number | null, start: number | null, years: number): number | null {
  if (end === null || start === null || start <= 0 || end < 0 || !(years > 0)) return null;
  return Math.pow(end / start, 1 / years) - 1;
}
