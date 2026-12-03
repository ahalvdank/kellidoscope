import type { StateId } from "../../data/segmentation/states";
import { ZERO_FACTS, type BaseFacts } from "./metrics";

/** A quarter such as "Q3 Y4" (quarter 1-4 of year 1-6). */
export type PeriodId = string;

const YEARS = 6;

export const PERIODS: PeriodId[] = Array.from({ length: YEARS * 4 }, (_, i) => `Q${(i % 4) + 1} Y${Math.floor(i / 4) + 1}`);

/** The reference period: the last quarter listed (Q4 Y6), which has both a prior year and a five-years-ago period. */
export const LATEST: PeriodId = PERIODS[PERIODS.length - 1];

const PERIOD_RE = /^Q([1-4]) Y([1-9]\d*)$/;

function shiftYears(p: PeriodId, years: number): PeriodId | null {
  const m = PERIOD_RE.exec(p);
  if (!m) throw new Error(`Bad period "${p}"`);
  const year = Number(m[2]) - years;
  return year < 1 ? null : `Q${m[1]} Y${year}`;
}

/** Same quarter one year earlier, or null before Y2. */
export function priorYear(p: PeriodId): PeriodId | null {
  return shiftYears(p, 1);
}

/** Same quarter five years earlier, or null before Y6. */
export function fiveYearsAgo(p: PeriodId): PeriodId | null {
  return shiftYears(p, 5);
}

const SEED = "segmentation-synthetic-v1";

/** FNV-1a string hash to an unsigned 32-bit integer. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: returns a generator of floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable float in [0, 1) from a label, independent of the period. */
export function unitFromKey(key: string): number {
  return mulberry32(hashString(`${SEED}|${key}`))();
}

/**
 * Smooth per-state density in (0, 1]: two sine waves over the numeric ZIP3, with
 * state-specific phases, so neighbouring codes have similar values.
 */
function density(stateId: StateId, zip3: string): number {
  const n = Number(zip3);
  const p1 = unitFromKey(`${stateId}|phase1`) * 2 * Math.PI;
  const p2 = unitFromKey(`${stateId}|phase2`) * 2 * Math.PI;
  const wave = 0.6 * Math.sin(n * 0.16 + p1) + 0.4 * Math.sin(n * 0.055 + p2);
  return 0.55 + 0.45 * wave;
}

/**
 * Deterministic synthetic base facts for one (state, ZIP3, industry, quarter) cell.
 * Pure: the same arguments always return the same values. Some cells return ZERO_FACTS.
 * @param stateId State id (see STATES).
 * @param zip3 Three-digit ZIP prefix.
 * @param industryId Industry id (see INDUSTRIES).
 * @param period Quarter such as "Q2 Y3".
 * @returns Non-negative finite facts; lines >= orders whenever orders > 0.
 * @throws Error when the period is malformed.
 */
export function factsFor(stateId: StateId, zip3: string, industryId: string, period: PeriodId): BaseFacts {
  const m = PERIOD_RE.exec(period);
  if (!m) throw new Error(`Bad period "${period}"`);
  const quarters = (Number(m[2]) - 1) * 4 + (Number(m[1]) - 1);

  const dens = density(stateId, zip3);
  const rand = mulberry32(hashString(`${SEED}|${stateId}|${zip3}|${industryId}|${period}`));

  // Sparse cells: low-density areas are empty more often.
  if (rand() < 0.04 + 0.3 * (1 - dens) ** 2) return ZERO_FACTS;

  const scale = 40 + 260 * unitFromKey(`${industryId}|scale`);
  const annualGrowth = -0.04 + 0.16 * unitFromKey(`${industryId}|growth`);
  const trend = (1 + annualGrowth) ** (quarters / 4);
  const season = 1 + 0.08 * Math.sin((quarters % 4) * (Math.PI / 2));

  const orders = Math.max(1, Math.round(scale * dens * trend * season * (0.7 + 0.6 * rand())));
  const lines = orders + Math.round(orders * (0.5 + 3.5 * unitFromKey(`${industryId}|depth`)) * (0.8 + 0.4 * rand()));
  const revenue = Math.round(lines * (40 + 120 * rand()) * 100) / 100;
  const profit = Math.round(revenue * (0.08 + 0.2 * rand()) * 100) / 100;
  return { orders, lines, revenue, profit };
}
