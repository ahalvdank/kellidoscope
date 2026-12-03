/**
 * Every number the segmentation dashboard shows, as pure functions of a Query. All values are sums of
 * synthetic companies (see companies.ts), so a place, its children, its industries and its companies
 * always agree; ratios such as lines per order are derived after summing.
 */
import { INDUSTRIES } from "../../data/segmentation/industries";
import { STATE_LIST } from "../../data/segmentation/states";
import { companiesIn, companyFacts, type Company } from "./companies";
import { PERIODS, fiveYearsAgo, priorYear, type PeriodId } from "./generate";
import { cagr, delta, measureOf, pctChange, type BaseFacts, type MeasureId } from "./metrics";
import { cellsIn, children, countyName, placeName, type CellList, type Place } from "./places";

// ---- Columns, labels and shared helpers ----

/** The five table columns; the selected one also shades the map and ranks Top/Bottom N. */
export type ColumnId = "value" | "changePrior" | "pctPrior" | "changeFive" | "cagr";

/** Column header text. The value column is labelled by the current measure in the UI and caption. */
export const COLUMN_LABELS: Record<ColumnId, string> = {
  value: "Value",
  changePrior: "Change from prior year",
  pctPrior: "Percent change from prior year",
  changeFive: "Change from five years ago",
  cagr: "5-year CAGR",
};

/** Measure names for the selector, table and caption. */
export const MEASURE_LABELS: Record<MeasureId, string> = {
  linesPerOrder: "Lines per order",
  orders: "Orders",
  revenue: "Revenue",
  profit: "Profit",
};

/** Mid-sentence phrase per non-value column; keeps the CAGR acronym capitalised. */
export const CAPTION_PHRASES: Record<ColumnId, string> = {
  value: "value",
  changePrior: "change from prior year",
  pctPrior: "percent change from prior year",
  changeFive: "change from five years ago",
  cagr: "5-year CAGR",
};

/**
 * Comparator for sorting nullable numbers: nulls go last in both directions.
 * @param x First value.
 * @param y Second value.
 * @param dir Sort direction applied to non-null values.
 * @returns Negative, zero or positive, as for Array.prototype.sort.
 */
export function compareNullsLast(x: number | null, y: number | null, dir: "asc" | "desc"): number {
  if (x === null && y === null) return 0;
  if (x === null) return 1;
  if (y === null) return -1;
  return dir === "asc" ? x - y : y - x;
}

/**
 * Derives all five column cells from facts at the period, a year earlier and five years earlier.
 * Facts are summed before this point; the measure is derived here, so ratios are never averaged.
 * A missing counterpart period (before Y2 or Y6) yields null cells.
 */
export function cellsFrom(
  m: MeasureId,
  now: BaseFacts,
  prior: BaseFacts | null,
  five: BaseFacts | null,
): Record<ColumnId, number | null> {
  const value = measureOf(now, m);
  const priorValue = prior ? measureOf(prior, m) : null;
  const fiveValue = five ? measureOf(five, m) : null;
  return {
    value,
    changePrior: delta(value, priorValue),
    pctPrior: pctChange(value, priorValue),
    changeFive: delta(value, fiveValue),
    cagr: cagr(value, fiveValue, 5),
  };
}

/** Everything a table, map or chart needs to know about the current selection. */
export interface Query {
  place: Place;
  measure: MeasureId;
  period: PeriodId;
  /** An industry id to restrict place rows, totals and customer rankings to, or null for all. */
  industry: string | null;
}

/** One table row: a place, an industry or a company, with all five column cells. */
export interface Row {
  id: string;
  name: string;
  cells: Record<ColumnId, number | null>;
}

/** Base facts summed over some companies, with how many companies were summed. */
interface Agg extends BaseFacts {
  count: number;
}

/** One Agg per industry, in INDUSTRIES order. */
type ByIndustry = readonly Agg[];

const INDUSTRY_INDEX = new Map(INDUSTRIES.map((ind, i) => [ind.id, i]));

function industryIndex(id: string): number {
  const i = INDUSTRY_INDEX.get(id);
  if (i === undefined) throw new Error(`Unknown industry "${id}"`);
  return i;
}

const zeroAgg = (): Agg => ({ orders: 0, lines: 0, revenue: 0, profit: 0, count: 0 });

function addCompany(into: Agg, company: Readonly<Company>, period: PeriodId): void {
  const f = companyFacts(company, period);
  into.orders += f.orders;
  into.lines += f.lines;
  into.revenue += f.revenue;
  into.profit += f.profit;
  into.count += 1;
}

function addAgg(into: Agg, a: Agg): void {
  into.orders += a.orders;
  into.lines += a.lines;
  into.revenue += a.revenue;
  into.profit += a.profit;
  into.count += a.count;
}

/** Sums every company in the cells by industry for one quarter. */
function aggregate(cells: CellList, period: PeriodId): Agg[] {
  const out = INDUSTRIES.map(zeroAgg);
  for (const cell of cells) {
    for (const company of companiesIn(cell)) addCompany(out[industryIndex(company.industry)], company, period);
  }
  return out;
}

// ---- Memoised state and national sums: base facts do not depend on the measure, so the key is the quarter ----

/** Freezes by-industry sums before they are shared through a memo. */
const freezeAggs = (aggs: Agg[]): ByIndustry => Object.freeze(aggs.map((a) => Object.freeze(a)));

const KNOWN_STATES = new Set(STATE_LIST.map((s) => s.st));
const EMPTY_BY_INDUSTRY: ByIndustry = freezeAggs(INDUSTRIES.map(zeroAgg));

/** Keyed by "st|period"; each state is summed only when first asked for. */
const stateMemo = new Map<string, ByIndustry>();
const usMemo = new Map<PeriodId, ByIndustry>();

function stateAggs(st: string, period: PeriodId): ByIndustry {
  if (!KNOWN_STATES.has(st)) return EMPTY_BY_INDUSTRY;
  const key = `${st}|${period}`;
  let aggs = stateMemo.get(key);
  if (!aggs) {
    aggs = freezeAggs(aggregate(cellsIn({ level: "state", st }), period));
    stateMemo.set(key, aggs);
  }
  return aggs;
}

function usAggs(period: PeriodId): ByIndustry {
  let total = usMemo.get(period);
  if (!total) {
    const sum = INDUSTRIES.map(zeroAgg);
    for (const { st } of STATE_LIST) stateAggs(st, period).forEach((a, i) => addAgg(sum[i], a));
    total = freezeAggs(sum);
    usMemo.set(period, total);
  }
  return total;
}

/** A place's sums by industry for one quarter: memoised for the US and states, computed for smaller places. */
function placeAggs(place: Place, period: PeriodId): ByIndustry {
  switch (place.level) {
    case "us":
      return usAggs(period);
    case "state":
      return stateAggs(place.st, period);
    default:
      return aggregate(cellsIn(place), period);
  }
}

/** Collapses by-industry sums to one industry, or to all of them when `industry` is null. */
function pick(byIndustry: ByIndustry, industry: number | null): Agg {
  if (industry !== null) return byIndustry[industry];
  const sum = zeroAgg();
  for (const a of byIndustry) addAgg(sum, a);
  return sum;
}

const filterOf = (q: Query): number | null => (q.industry === null ? null : industryIndex(q.industry));

// ---- Rows ----

const NULL_CELLS: Readonly<Record<ColumnId, null>> = Object.freeze({
  value: null,
  changePrior: null,
  pctPrior: null,
  changeFive: null,
  cagr: null,
});

/**
 * The five cells for one row. Facts are read at the quarter, a year earlier and five years earlier;
 * a row with no companies at all gets null in every cell (shown as "no data"), never 0 or NaN.
 */
function rowCells(q: Query, aggAt: (period: PeriodId) => Agg): Record<ColumnId, number | null> {
  const now = aggAt(q.period);
  if (now.count === 0) return { ...NULL_CELLS };
  const prior = priorYear(q.period);
  const five = fiveYearsAgo(q.period);
  return cellsFrom(q.measure, now, prior ? aggAt(prior) : null, five ? aggAt(five) : null);
}

/** Wraps a per-quarter source so each quarter is computed at most once per call. */
function perPeriod<T>(compute: (period: PeriodId) => T): (period: PeriodId) => T {
  const seen = new Map<PeriodId, T>();
  return (period) => {
    let value = seen.get(period);
    if (value === undefined) {
      value = compute(period);
      seen.set(period, value);
    }
    return value;
  };
}

const placeId = (place: Place): string => {
  switch (place.level) {
    case "us":
      return "us";
    case "state":
      return place.st;
    case "zip3":
      return place.zip3;
    case "county":
      return place.county;
  }
};

/**
 * The place's own total row (for headings and the map's legend).
 * @param q The query; its industry filter applies.
 * @returns A row named by placeName; all cells null when the place has no companies.
 * @throws Error for an unknown industry.
 */
export function placeTotal(q: Query): Row {
  const industry = filterOf(q);
  return {
    id: placeId(q.place),
    name: placeName(q.place),
    cells: rowCells(q, (p) => pick(placeAggs(q.place, p), industry)),
  };
}

/**
 * One row per child place, in children() order: states at the US level, ZIP3s in a state, and in a
 * ZIP3 each county's part inside that ZIP3 (so the rows sum to the ZIP3). A county has no child rows.
 * Row ids are the state code, the ZIP3 or the county FIPS; names are the state name, the ZIP3 and the
 * county name.
 * @param q The query; its industry filter applies.
 * @returns Rows; a child with no companies has null cells.
 * @throws Error for an unknown industry.
 */
export function placeRows(q: Query): Row[] {
  const industry = filterOf(q);
  const { place } = q;
  return children(place).map((child): Row => {
    switch (child.level) {
      case "state": {
        const name = STATE_LIST.find((s) => s.st === child.st)?.name ?? child.st;
        return { id: child.st, name, cells: rowCells(q, (p) => pick(placeAggs(child, p), industry)) };
      }
      case "zip3":
        return { id: child.zip3, name: child.zip3, cells: rowCells(q, (p) => pick(placeAggs(child, p), industry)) };
      case "county": {
        const part = cellsIn(child).filter((c) => place.level !== "zip3" || c.zip3 === place.zip3);
        return {
          id: child.county,
          name: countyName(child.county),
          cells: rowCells(q, (p) => pick(aggregate(part, p), industry)),
        };
      }
      case "us":
        throw new Error("The US is never a child place");
    }
  });
}

/**
 * One row per industry for the place, in INDUSTRIES order. The industry filter does not apply: the
 * table always lists every industry.
 * @param q The query.
 * @returns Rows; an industry with no companies in the place has null cells.
 */
export function industryRows(q: Query): Row[] {
  const aggsAt = perPeriod((p) => placeAggs(q.place, p));
  return INDUSTRIES.map((ind, i) => ({ id: ind.id, name: ind.name, cells: rowCells(q, (p) => aggsAt(p)[i]) }));
}

/** Rows for the place's companies that pass `keep`, in cell order. */
function companyRowsWhere(q: Query, keep: (company: Readonly<Company>) => boolean): Row[] {
  const rows: Row[] = [];
  for (const cell of cellsIn(q.place)) {
    for (const company of companiesIn(cell)) {
      if (!keep(company)) continue;
      rows.push({
        id: company.id,
        name: company.name,
        cells: rowCells(q, (p) => ({ ...companyFacts(company, p), count: 1 })),
      });
    }
  }
  return rows;
}

/**
 * One row per company of an industry in the place, in cell order. Ids are company ids.
 * @param q The query (its own industry filter is not used).
 * @param industry Industry id.
 * @returns Rows; a company without sales in a quarter has 0 facts there, so its change columns may be
 *   null (no base), but never NaN.
 * @throws Error for an unknown industry.
 */
export function companyRows(q: Query, industry: string): Row[] {
  industryIndex(industry);
  return companyRowsWhere(q, (c) => c.industry === industry);
}

const COMPANY_ID = /^(\d{5})-(\d{3})-\d+$/;

function findCompany(id: string): Readonly<Company> {
  const m = COMPANY_ID.exec(id);
  const company = m ? companiesIn({ county: m[1], zip3: m[2] }).find((c) => c.id === id) : undefined;
  if (!company) throw new Error(`Unknown company "${id}"`);
  return company;
}

/**
 * The measure in every quarter, for the trend chart.
 * @param q The query (place and measure; the industry filter applies only to the place total).
 * @param ref A company id, else an industry id within the place, else (empty) the place total.
 * @returns One point per quarter in PERIODS order; null where the measure is undefined or the
 *   industry has no companies in the place.
 * @throws Error for an unknown company or industry.
 */
export function series(
  q: Query,
  ref: { industry?: string; company?: string },
): { period: PeriodId; value: number | null }[] {
  let aggAt: (period: PeriodId) => Agg;
  if (ref.company !== undefined) {
    const company = findCompany(ref.company);
    aggAt = (p) => ({ ...companyFacts(company, p), count: 1 });
  } else {
    const industry = ref.industry !== undefined ? industryIndex(ref.industry) : filterOf(q);
    aggAt = (p) => pick(placeAggs(q.place, p), industry);
  }
  return PERIODS.map((period) => {
    const agg = aggAt(period);
    return { period, value: agg.count === 0 ? null : measureOf(agg, q.measure) };
  });
}

/**
 * Sorts rows by one column without changing the input; nulls go last in both directions.
 * @param rows Rows to sort.
 * @param column Column to sort by.
 * @param dir Direction for non-null values.
 * @returns A new, sorted array (stable for ties).
 */
export function sortRows(rows: readonly Row[], column: ColumnId, dir: "asc" | "desc"): Row[] {
  return [...rows].sort((a, b) => compareNullsLast(a.cells[column], b.cells[column], dir));
}

/**
 * Every customer or industry of the place that can be ranked by one column, unsorted. This is the
 * expensive part of a ranking (it reads every company in the place), so callers can keep it while
 * only the end or the count changes, and pass it to pickRanked.
 * @param q The query; for customers its industry filter applies, for industries it does not.
 * @param kind What to rank.
 * @param column The column to rank by.
 * @returns Rows whose ranked cell is not null. Ranking by the value column also excludes rows without
 *   orders in q.period (a customer or industry with no activity that quarter); the change columns keep
 *   them, since a drop to nothing is a real change.
 * @throws Error for an unknown industry.
 */
export function rankedRows(q: Query, kind: "customers" | "industries", column: ColumnId): Row[] {
  const industry = filterOf(q);
  const activeOnly = column === "value";
  let rows: Row[];
  if (kind === "industries") {
    const now = placeAggs(q.place, q.period);
    rows = industryRows(q).filter((r) => !activeOnly || now[industryIndex(r.id)].orders > 0);
  } else {
    rows = companyRowsWhere(
      q,
      (c) =>
        (industry === null || industryIndex(c.industry) === industry) &&
        (!activeOnly || companyFacts(c, q.period).orders > 0),
    );
  }
  return rows.filter((r) => r.cells[column] !== null);
}

/**
 * The top or bottom n of rows from rankedRows, without changing the input.
 * @param rows Rows whose cell in `column` is not null.
 * @param column The column to rank by.
 * @param direction "top" for largest first, "bottom" for smallest first.
 * @param n How many to keep.
 * @returns At most n rows; ties are broken by ascending id in both directions.
 */
export function pickRanked(rows: readonly Row[], column: ColumnId, direction: "top" | "bottom", n: number): Row[] {
  const dir = direction === "top" ? "desc" : "asc";
  return [...rows]
    .sort((a, b) => compareNullsLast(a.cells[column], b.cells[column], dir) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, n);
}

/**
 * The top or bottom N customers or industries of the place by one column: pickRanked of rankedRows.
 * @param q The query; for customers its industry filter applies, for industries it does not.
 * @param opts What to rank, which end, how many and by which column.
 * @returns At most n rows, best first for "top" and smallest first for "bottom", ties broken by id.
 *   Rows whose ranked cell is null are excluded, so fewer than n may come back (see rankedRows).
 * @throws Error for an unknown industry.
 */
export function topN(
  q: Query,
  opts: { kind: "customers" | "industries"; direction: "top" | "bottom"; n: 5 | 10 | 20; column: ColumnId },
): Row[] {
  return pickRanked(rankedRows(q, opts.kind, opts.column), opts.column, opts.direction, opts.n);
}

// ---- Caption ----

const BREAKDOWN: Record<Exclude<Place["level"], "county">, string> = {
  us: "by state",
  state: "by three-digit ZIP code",
  zip3: "by county, counting only the part of each county inside this ZIP3",
};

/**
 * The caption under the map, restating the current selection in plain words.
 * @param q The query.
 * @param column The column that shades the map and sorts the table.
 * @returns Caption text naming the place, measure, quarter, column and industry.
 * @throws Error for an unknown industry.
 */
export function caption(q: Query, column: ColumnId): string {
  const industry = filterOf(q);
  const industryText = industry === null ? "all industries" : INDUSTRIES[industry].name;
  const measure = MEASURE_LABELS[q.measure].toLowerCase();
  const subject = column === "value" ? measure : `${CAPTION_PHRASES[column]} in ${measure}`;
  const name = placeName(q.place);
  const where = `${subject} in ${name}${name.includes(",") ? "," : ""} in ${q.period}`;
  const hover = "Hovering over an industry shows a line chart of the measure.";
  if (q.place.level === "county") {
    return (
      `This shows the ${where} for the whole county, across ${industryText}. ` +
      `Click a column header to sort the table by it. ${hover}`
    );
  }
  const greater = column === "value" ? measure : CAPTION_PHRASES[column];
  return (
    `This map shows the ${where}, ${BREAKDOWN[q.place.level]}, across ${industryText}. ` +
    `Darker greens correspond with greater ${greater}. ` +
    `Click a column header to sort the table and shade the map by it. ${hover}`
  );
}
