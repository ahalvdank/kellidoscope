import { INDUSTRIES } from "../../data/segmentation/industries";
import { STATES, getGeo, type StateId } from "../../data/segmentation/states";
import { LATEST, PERIODS, factsFor, fiveYearsAgo, priorYear, type PeriodId } from "./generate";
import { ZERO_FACTS, addFacts, cagr, delta, measureOf, pctChange, type BaseFacts, type MeasureId } from "./metrics";

/** The five table columns; the selected one also colours the map. */
export type ColumnId = "value" | "changePrior" | "pctPrior" | "changeFive" | "cagr";

/** Everything the dashboard shows is a pure function of this state. */
export interface DashboardState {
  stateId: StateId;
  measure: MeasureId;
  column: ColumnId;
  period: PeriodId;
  sortKey: ColumnId;
  sortDir: "asc" | "desc";
  industry: string | null;
}

/** A user interaction; see {@link reduce}. */
export type Action =
  | { type: "state" | "measure" | "period"; value: string }
  | { type: "column"; value: ColumnId }
  | { type: "sortDir"; value: "asc" | "desc" }
  | { type: "industry"; value: string | null };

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

/**
 * The state shown on first load: first state, revenue, value column, latest period, all industries.
 * @returns A fresh DashboardState.
 */
export function initialState(): DashboardState {
  return {
    stateId: STATES[0].id,
    measure: "revenue",
    column: "value",
    period: LATEST,
    sortKey: "value",
    sortDir: "desc",
    industry: null,
  };
}

/**
 * Applies one interaction. Choosing a column sets both `column` and `sortKey` (descending first);
 * choosing the already-selected column flips `sortDir`. Changing state clears the industry,
 * because industry selection is per state.
 * @param s Current state (not mutated).
 * @param a The action.
 * @returns The next state.
 */
export function reduce(s: DashboardState, a: Action): DashboardState {
  switch (a.type) {
    case "state":
      return { ...s, stateId: a.value, industry: null };
    case "measure":
      return { ...s, measure: a.value as MeasureId };
    case "period":
      return { ...s, period: a.value };
    case "column":
      if (a.value === s.column && a.value === s.sortKey) {
        return { ...s, sortDir: s.sortDir === "desc" ? "asc" : "desc" };
      }
      return { ...s, column: a.value, sortKey: a.value, sortDir: "desc" };
    case "sortDir":
      return { ...s, sortDir: a.value };
    case "industry":
      return { ...s, industry: a.value };
  }
}

/** Sums facts over the given ZIP3s for one industry and quarter. */
function sumFacts(stateId: StateId, zips: string[], industryId: string, period: PeriodId): BaseFacts {
  let total = ZERO_FACTS;
  for (const zip3 of zips) total = addFacts(total, factsFor(stateId, zip3, industryId, period));
  return total;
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

/** Cells for one cell-set: facts come from `factsAt`, summed by the caller. */
function cellsAt(
  s: DashboardState,
  factsAt: (period: PeriodId) => BaseFacts,
): Record<ColumnId, number | null> {
  const p = priorYear(s.period);
  const f = fiveYearsAgo(s.period);
  return cellsFrom(s.measure, factsAt(s.period), p ? factsAt(p) : null, f ? factsAt(f) : null);
}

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
 * One table row per industry for the selected state, with all five cells, sorted by
 * `sortKey`/`sortDir`. Null cells sort last in both directions.
 * @param s Dashboard state.
 * @returns Sorted rows.
 */
export function industryRows(s: DashboardState): { id: string; name: string; cells: Record<ColumnId, number | null> }[] {
  const zips = getGeo(s.stateId).regions.map((r) => r.zip3);
  const rows = INDUSTRIES.map((ind) => ({
    id: ind.id,
    name: ind.name,
    cells: cellsAt(s, (p) => sumFacts(s.stateId, zips, ind.id, p)),
  }));
  return rows.sort((a, b) => compareNullsLast(a.cells[s.sortKey], b.cells[s.sortKey], s.sortDir));
}

/**
 * The map's values: one entry per ZIP3 of the state, for the selected industry (or all
 * industries summed) and the selected column. A ZIP3 with no data gives null, never NaN.
 * @param s Dashboard state.
 * @returns One entry per ZIP3, in geometry order.
 */
export function zipValues(s: DashboardState): { zip3: string; value: number | null }[] {
  const ids = s.industry === null ? INDUSTRIES.map((i) => i.id) : [s.industry];
  return getGeo(s.stateId).regions.map(({ zip3 }) => ({
    zip3,
    value: cellsAt(s, (p) => ids.reduce((t, id) => addFacts(t, factsFor(s.stateId, zip3, id, p)), ZERO_FACTS))[s.column],
  }));
}

/**
 * The measure over every period for one industry across the whole state (hover line chart).
 * @param s Dashboard state (state and measure are used).
 * @param industryId Industry id.
 * @returns One point per period in PERIODS order; null where the measure is undefined.
 */
export function series(s: DashboardState, industryId: string): { period: PeriodId; value: number | null }[] {
  const zips = getGeo(s.stateId).regions.map((r) => r.zip3);
  return PERIODS.map((period) => ({
    period,
    value: measureOf(sumFacts(s.stateId, zips, industryId, period), s.measure),
  }));
}

/** Mid-sentence phrase per non-value column; keeps the CAGR acronym capitalised. */
export const CAPTION_PHRASES: Record<ColumnId, string> = {
  value: "value",
  changePrior: "change from prior year",
  pctPrior: "percent change from prior year",
  changeFive: "change from five years ago",
  cagr: "5-year CAGR",
};

/**
 * The selected industry's name, or "all industries" when none is selected.
 * @param s Dashboard state.
 * @returns Display text.
 */
export function industryLabel(s: DashboardState): string {
  return s.industry === null ? "all industries" : (INDUSTRIES.find((i) => i.id === s.industry)?.name ?? s.industry);
}

/**
 * The caption sentence under the map, restating the current selections in plain words.
 * @param s Dashboard state.
 * @returns Caption text.
 */
export function caption(s: DashboardState): string {
  const measure = MEASURE_LABELS[s.measure].toLowerCase();
  const stateName = STATES.find((st) => st.id === s.stateId)?.name ?? s.stateId;
  const industry = industryLabel(s);
  const subject = s.column === "value" ? measure : `${CAPTION_PHRASES[s.column]} in ${measure}`;
  const greater = s.column === "value" ? measure : CAPTION_PHRASES[s.column];
  return (
    `This is the distribution of the ${subject} in ${stateName} in ${s.period} ` +
    `based on three-digit ZIP codes across ${industry}. ` +
    `Darker greens correspond with greater ${greater}. ` +
    `Click a column header to sort the table and colour the map by it. ` +
    `Hovering over an industry shows a line chart of the measure.`
  );
}
