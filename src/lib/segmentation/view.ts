/**
 * What the segmentation dashboard is showing, how each interaction changes it, and how it is written
 * into the page's URL hash so a view can be linked.
 *
 * Hash form: "#dashboard" is the initial view; otherwise
 * "#dashboard/<st|us>[/<zip3>][/<county>][?key=value&...]", listing only the fields that differ from
 * the initial view.
 */
import { INDUSTRIES } from "../../data/segmentation/industries";
import { LATEST, PERIODS, type PeriodId } from "./generate";
import type { MeasureId } from "./metrics";
import { cellsIn, type Place } from "./places";
import { COLUMN_LABELS, MEASURE_LABELS, type ColumnId } from "./queries";

const TABS = ["geography", "industries", "topn"] as const;
const SORT_DIRS = ["asc", "desc"] as const;
const TOP_KINDS = ["customers", "industries"] as const;
const TOP_DIRS = ["top", "bottom"] as const;
const TOP_COUNTS = [5, 10, 20] as const;

/** Everything the dashboard shows is a pure function of this view. */
export interface View {
  tab: (typeof TABS)[number];
  place: Place;
  measure: MeasureId;
  /** The selected column: it shades the map, sorts the tables and ranks Top/Bottom N. */
  column: ColumnId;
  sortDir: (typeof SORT_DIRS)[number];
  period: PeriodId;
  /** The industry filter, or null for all industries. */
  industry: string | null;
  /** The industry whose companies are listed, or null for the industry table. */
  openIndustry: string | null;
  topKind: (typeof TOP_KINDS)[number];
  topDir: (typeof TOP_DIRS)[number];
  topCount: (typeof TOP_COUNTS)[number];
}

/** A user interaction (or a restore from the hash); see {@link reduceView}. */
export type ViewAction =
  | { type: "tab"; tab: View["tab"] }
  | { type: "place"; place: Place }
  | { type: "measure"; measure: MeasureId }
  | { type: "column"; column: ColumnId }
  | { type: "sortDir"; sortDir: View["sortDir"] }
  | { type: "period"; period: PeriodId }
  | { type: "industry"; industry: string | null }
  | { type: "openIndustry"; industry: string | null }
  | { type: "topKind"; topKind: View["topKind"] }
  | { type: "topDir"; topDir: View["topDir"] }
  | { type: "topCount"; topCount: View["topCount"] }
  | { type: "restore"; view: View };

/**
 * The view on first load: the Geography tab for the whole US, revenue by value (largest first) in the
 * latest quarter, all industries, and top 10 customers on the Top / Bottom N tab.
 * @returns A fresh View.
 */
export function initialView(): View {
  return {
    tab: "geography",
    place: { level: "us" },
    measure: "revenue",
    column: "value",
    sortDir: "desc",
    period: LATEST,
    industry: null,
    openIndustry: null,
    topKind: "customers",
    topDir: "top",
    topCount: 10,
  };
}

/** The place as hash path segments: "us", "oh", "oh/432", "oh/39049" or "oh/432/39049". */
function placePath(place: Place): string {
  switch (place.level) {
    case "us":
      return "us";
    case "state":
      return place.st;
    case "zip3":
      return `${place.st}/${place.zip3}`;
    case "county":
      return [place.st, place.zip3, place.county].filter((part) => part !== undefined).join("/");
  }
}

/**
 * Applies one interaction. Moving to a different place closes the opened industry (its company list
 * belongs to the old place) and keeps the industry filter. Choosing a new column sorts it largest
 * first; choosing the selected column flips the direction.
 * @param v Current view (not mutated).
 * @param a The action. Its values are trusted; untrusted input goes through {@link decodeHash}.
 * @returns The next view; `v` itself when the place chosen is already shown.
 */
export function reduceView(v: View, a: ViewAction): View {
  switch (a.type) {
    case "tab":
      return { ...v, tab: a.tab };
    case "place":
      return placePath(a.place) === placePath(v.place) ? v : { ...v, place: a.place, openIndustry: null };
    case "measure":
      return { ...v, measure: a.measure };
    case "column":
      if (a.column === v.column) return { ...v, sortDir: v.sortDir === "desc" ? "asc" : "desc" };
      return { ...v, column: a.column, sortDir: "desc" };
    case "sortDir":
      return { ...v, sortDir: a.sortDir };
    case "period":
      return { ...v, period: a.period };
    case "industry":
      return { ...v, industry: a.industry };
    case "openIndustry":
      return { ...v, openIndustry: a.industry };
    case "topKind":
      return { ...v, topKind: a.topKind };
    case "topDir":
      return { ...v, topDir: a.topDir };
    case "topCount":
      return { ...v, topCount: a.topCount };
    case "restore":
      return a.view;
  }
}

// ---- URL hash ----

const ANCHOR = "dashboard";

/** Longer than any hash encodeHash writes; anything longer is not parsed. */
const MAX_HASH_LENGTH = 512;

/** "Q3 Y4" is written "q3y4". */
const periodToken = (period: PeriodId): string => period.replace(" ", "").toLowerCase();

const PERIOD_TOKENS = PERIODS.map(periodToken);
const INDUSTRY_IDS = INDUSTRIES.map((i) => i.id);
const MEASURES = Object.keys(MEASURE_LABELS) as MeasureId[];
const COLUMNS = Object.keys(COLUMN_LABELS) as ColumnId[];

/**
 * Writes a view as a URL hash, keeping the page's "#dashboard" anchor as its prefix.
 * @param v The view.
 * @returns "#dashboard" for the initial view, else "#dashboard/<place>[?changed fields]".
 */
export function encodeHash(v: View): string {
  const start = initialView();
  const changed: [key: string, value: string | null, initial: string | null][] = [
    ["tab", v.tab, start.tab],
    ["measure", v.measure, start.measure],
    ["column", v.column, start.column],
    ["order", v.sortDir, start.sortDir],
    ["period", periodToken(v.period), periodToken(start.period)],
    ["industry", v.industry, start.industry],
    ["open", v.openIndustry, start.openIndustry],
    ["kind", v.topKind, start.topKind],
    ["end", v.topDir, start.topDir],
    ["n", String(v.topCount), String(start.topCount)],
  ];
  const query = changed
    .filter(([, value, initial]) => value !== initial)
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const path = placePath(v.place);
  if (query) return `#${ANCHOR}/${path}?${query}`;
  return path === "us" ? `#${ANCHOR}` : `#${ANCHOR}/${path}`;
}

/** The allowed value whose text is exactly `text`, else the fallback. */
function oneOf<T, F>(text: string | null, allowed: readonly T[], fallback: F): T | F {
  return allowed.find((value) => String(value) === text) ?? fallback;
}

const exists = (place: Place): boolean => cellsIn(place).length > 0;

/**
 * Reads place path segments, falling back to the nearest place that exists: an unknown state gives
 * the US; an unknown ZIP3 its state; an unknown county the ZIP3 in the path, else the state. A
 * county's ZIP3 is kept only when the county overlaps it, so parent() never leads nowhere.
 */
function readPlace(path: string): Place {
  const [first, second, third] = path.split("/");
  const st = first.toLowerCase();
  const state: Place = { level: "state", st };
  if (!exists(state)) return { level: "us" };
  if (second === undefined) return state;

  if (second.length === 5) {
    const county: Place = { level: "county", st, county: second };
    return exists(county) ? county : state;
  }

  const zip3: Place = { level: "zip3", st, zip3: second };
  const nearest = exists(zip3) ? zip3 : state;
  if (third === undefined) return nearest;

  const county: Place = { level: "county", st, county: third };
  if (!exists(county)) return nearest;
  return cellsIn(county).some((cell) => cell.zip3 === second) ? { ...county, zip3: second } : county;
}

/**
 * Reads a view from a URL hash. Never throws: anything that is not a dashboard hash (including other
 * anchors and over-long input) gives the initial view, and within a dashboard hash each unknown value
 * falls back on its own (place to the nearest one that exists, industries to null, N to 10).
 * @param hash A location hash, with or without the leading "#".
 * @returns A view whose place and ids are all safe to query.
 */
export function decodeHash(hash: string): View {
  const start = initialView();
  if (hash.length > MAX_HASH_LENGTH) return start;
  const text = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!text.startsWith(`${ANCHOR}/`)) return start;

  const rest = text.slice(ANCHOR.length + 1);
  const mark = rest.indexOf("?");
  const path = mark === -1 ? rest : rest.slice(0, mark);
  const params = new URLSearchParams(mark === -1 ? "" : rest.slice(mark + 1));
  const period = params.get("period");

  return {
    tab: oneOf(params.get("tab"), TABS, start.tab),
    place: readPlace(path),
    measure: oneOf(params.get("measure"), MEASURES, start.measure),
    column: oneOf(params.get("column"), COLUMNS, start.column),
    sortDir: oneOf(params.get("order"), SORT_DIRS, start.sortDir),
    period: PERIODS[PERIOD_TOKENS.indexOf(period ?? "")] ?? LATEST,
    industry: oneOf(params.get("industry"), INDUSTRY_IDS, null),
    openIndustry: oneOf(params.get("open"), INDUSTRY_IDS, null),
    topKind: oneOf(params.get("kind"), TOP_KINDS, start.topKind),
    topDir: oneOf(params.get("end"), TOP_DIRS, start.topDir),
    topCount: oneOf(params.get("n"), TOP_COUNTS, start.topCount),
  };
}
