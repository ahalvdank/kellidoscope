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
