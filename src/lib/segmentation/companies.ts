/**
 * The atom of the dashboard's data: invented companies, each in one (county, ZIP3) cell and one
 * industry, with base facts per quarter. Everything is synthetic and derived from seeded hashes, so
 * the same inputs always give the same companies and numbers.
 */
import cellData from "../../data/segmentation/geo/cells.json";
import { INDUSTRIES } from "../../data/segmentation/industries";
import { NAME_ENDS, NAME_KINDS, NAME_STARTS } from "../../data/segmentation/nameParts";
import { PERIODS, hashString, mulberry32, unitFromKey, type PeriodId } from "./generate";
import { ZERO_FACTS, type BaseFacts } from "./metrics";

/** The part of a county that lies in one ZIP3 area. */
export interface Cell {
  /** 5-digit county FIPS. */
  county: string;
  zip3: string;
}

export interface Company {
  id: string;
  name: string;
  industry: string;
  county: string;
  zip3: string;
}

/** Every (county, ZIP3) pair that overlaps, in the order of cells.json. Frozen, as is each cell. */
export const CELLS: readonly Readonly<Cell>[] = Object.freeze(
  (cellData.cells as [string, string][]).map(([county, zip3]) => Object.freeze({ county, zip3 })),
);

const cellKey = (cell: Cell): string => `${cell.county}-${cell.zip3}`;

// ---- How many companies each cell has ----

/**
 * Companies per cell: an invented, skewed density per county (not census population) times a per-cell
 * jitter. Some cells get none; a county that would get none at all gets one in its first cell.
 */
function countCells(): Map<string, { count: number; firstNumber: number }> {
  const counts = CELLS.map((cell) => {
    if (unitFromKey(`companies|empty|${cellKey(cell)}`) < 0.03) return 0;
    const countyMean = 1 + 17.5 * unitFromKey(`companies|density|${cell.county}`) ** 2.5;
    return Math.round(countyMean * (0.3 + 1.4 * unitFromKey(`companies|count|${cellKey(cell)}`)));
  });

  const countyTotal = new Map<string, number>();
  CELLS.forEach((cell, i) => countyTotal.set(cell.county, (countyTotal.get(cell.county) ?? 0) + counts[i]));

  // Names are numbered through the county, which makes them unique within it.
  const nextNumber = new Map<string, number>();
  const out = new Map<string, { count: number; firstNumber: number }>();
  CELLS.forEach((cell, i) => {
    const count = countyTotal.get(cell.county) === 0 && !nextNumber.has(cell.county) ? 1 : counts[i];
    const firstNumber = nextNumber.get(cell.county) ?? 1;
    nextNumber.set(cell.county, firstNumber + count);
    out.set(cellKey(cell), { count, firstNumber });
  });
  return out;
}

const CELL_COUNTS = countCells();

// ---- Per-industry and per-company constants ----

interface IndustryProfile {
  /** Natural log of the yearly growth factor. */
  logGrowth: number;
  /** Extra lines per order beyond the first. */
  depth: number;
  /** Dollars per line. */
  price: number;
}

const INDUSTRY_PROFILES = new Map<string, IndustryProfile>(
  INDUSTRIES.map(({ id }) => [
    id,
    {
      logGrowth: Math.log(0.96 + 0.16 * unitFromKey(`companies|${id}|growth`)),
      depth: 0.5 + 3.5 * unitFromKey(`companies|${id}|depth`),
      price: 40 + 120 * unitFromKey(`companies|${id}|price`),
    },
  ]),
);

/** Invented, uneven industry shares as a running total, for weighted assignment. */
const INDUSTRY_SHARES: number[] = INDUSTRIES.reduce<number[]>((running, { id }) => {
  running.push((running[running.length - 1] ?? 0) + 0.3 + unitFromKey(`companies|${id}|share`));
  return running;
}, []);

function pickIndustry(companyId: string): string {
  const target = unitFromKey(`companies|industry|${companyId}`) * INDUSTRY_SHARES[INDUSTRY_SHARES.length - 1];
  return INDUSTRIES[INDUSTRY_SHARES.findIndex((total) => target < total)].id;
}

interface CompanyProfile {
  seed: number;
  /** Typical orders per quarter at the start of the data. */
  scale: number;
  /** Company's own log growth per year, added to its industry's. */
  logDrift: number;
  depthFactor: number;
  priceFactor: number;
  /** Profit as a share of revenue. */
  margin: number;
  /** Chance of a quarter with no orders. */
  skipChance: number;
  /** Active from this period index (inclusive) up to `end` (exclusive). */
  start: number;
  end: number;
}

/** Derived from the id alone, so the cache never changes a result. */
const profiles = new Map<string, CompanyProfile>();

function profileOf(id: string): CompanyProfile {
  let profile = profiles.get(id);
  if (profile) return profile;
  const seed = hashString(`companies|profile|${id}`);
  const rand = mulberry32(seed);
  const size = rand();
  // About 12% start after the first quarter (new customers); about 5% of the rest stop buying.
  const isNew = rand() < 0.12;
  const startDraw = rand();
  const stops = rand() < 0.05;
  const endDraw = rand();
  profile = {
    seed,
    scale: 2 * Math.exp(4 * size * size),
    logDrift: 0.12 * (rand() - 0.5),
    depthFactor: 0.6 + 0.8 * rand(),
    priceFactor: 0.7 + 0.6 * rand(),
    margin: 0.08 + 0.2 * rand(),
    skipChance: 0.01 + 0.08 * (1 - size),
    start: isNew ? 1 + Math.floor(startDraw * (PERIODS.length - 1)) : 0,
    end: !isNew && stops ? 8 + Math.floor(endDraw * (PERIODS.length - 8)) : PERIODS.length,
  };
  profiles.set(id, profile);
  return profile;
}

// ---- Companies ----

const companyCache = new Map<string, readonly Readonly<Company>[]>();

const pick = <T>(list: T[], unit: number): T => list[Math.floor(unit * list.length)];

function makeCompany(cell: Cell, index: number, number: number): Company {
  const id = `${cellKey(cell)}-${index}`;
  const rand = mulberry32(hashString(`companies|name|${id}`));
  const name = `${pick(NAME_STARTS, rand())}${pick(NAME_ENDS, rand())} ${pick(NAME_KINDS, rand())} ${number}`;
  return Object.freeze({ id, name, industry: pickIndustry(id), county: cell.county, zip3: cell.zip3 });
}

/**
 * The companies of one cell, generated on first request and cached.
 * @param cell A (county, ZIP3) pair.
 * @returns The same frozen array of frozen companies on every call; empty for a cell with no
 *   companies and for a pair that is not in CELLS.
 */
export function companiesIn(cell: Cell): readonly Readonly<Company>[] {
  const key = cellKey(cell);
  let companies = companyCache.get(key);
  if (companies) return companies;
  const counted = CELL_COUNTS.get(key);
  if (!counted) return [];
  companies = Object.freeze(
    Array.from({ length: counted.count }, (_, i) => makeCompany(cell, i, counted.firstNumber + i)),
  );
  companyCache.set(key, companies);
  return companies;
}

const PERIOD_INDEX = new Map<PeriodId, number>(PERIODS.map((p, i) => [p, i]));

const SEASON = [0, 1, 2, 3].map((quarter) => 1 + 0.08 * Math.sin(quarter * (Math.PI / 2)));

/**
 * One company's base facts for one quarter. Pure and deterministic. Money is in whole dollars, so
 * sums over any grouping of companies are exact.
 * @param company A company from companiesIn.
 * @param period One of PERIODS.
 * @returns Non-negative integers; lines >= orders whenever orders > 0; ZERO_FACTS for a quarter
 *   without sales (before the first order, after the last, or a skipped quarter).
 * @throws Error when the period is not in PERIODS or the company's industry is unknown.
 */
export function companyFacts(company: Company, period: PeriodId): BaseFacts {
  const q = PERIOD_INDEX.get(period);
  if (q === undefined) throw new Error(`Unknown period "${period}"`);
  const industry = INDUSTRY_PROFILES.get(company.industry);
  if (!industry) throw new Error(`Unknown industry "${company.industry}"`);
  const p = profileOf(company.id);
  if (q < p.start || q >= p.end) return ZERO_FACTS;

  const rand = mulberry32((p.seed ^ Math.imul(q + 1, 0x9e3779b1)) >>> 0);
  if (rand() < p.skipChance) return ZERO_FACTS;

  const trend = Math.exp((industry.logGrowth + p.logDrift) * (q / 4));
  const orders = Math.max(1, Math.round(p.scale * trend * SEASON[q % 4] * (0.75 + 0.5 * rand())));
  const lines = orders + Math.round(orders * industry.depth * p.depthFactor * (0.85 + 0.3 * rand()));
  const revenue = Math.round(lines * industry.price * p.priceFactor * (0.85 + 0.3 * rand()));
  const profit = Math.round(revenue * (p.margin + 0.06 * (rand() - 0.5)));
  return { orders, lines, revenue, profit };
}
