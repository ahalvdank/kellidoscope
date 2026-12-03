/**
 * Places on the segmentation map (US, state, ZIP3, county) and the (county, ZIP3) cells each one
 * covers. Counties and ZIP3 areas do not nest: a ZIP3's counties are counted by their part inside it,
 * while a selected county is always the whole county. State membership comes from the county, so a
 * ZIP3 that crosses a state line is a separate place in each state.
 */
import cellData from "../../data/segmentation/geo/cells.json";
import { STATE_LIST, stateOfCounty } from "../../data/segmentation/states";
import { CELLS, type Cell } from "./companies";

/**
 * A place at one map level. A county's optional `zip3` records the ZIP3 it was reached from (for the
 * way back up); it does not narrow the county, which always covers all its cells.
 */
export type Place =
  | { level: "us" }
  | { level: "state"; st: string }
  | { level: "zip3"; st: string; zip3: string }
  | { level: "county"; st: string; county: string; zip3?: string };

/** A frozen list of frozen cells. */
export type CellList = readonly Readonly<Cell>[];

const NONE: CellList = Object.freeze([]);

const STATE_NAMES = new Map(STATE_LIST.map((s) => [s.st, s.name]));

/** County names as published in cells.json; each already carries its suffix (County, Parish, city...). */
const COUNTY_NAMES = new Map(cellData.counties as [string, string][]);

function groupCells(key: (cell: Readonly<Cell>, st: string) => string): Map<string, CellList> {
  const groups = new Map<string, Readonly<Cell>[]>();
  for (const cell of CELLS) {
    const k = key(cell, stateOfCounty(cell.county));
    const list = groups.get(k);
    if (list) list.push(cell);
    else groups.set(k, [cell]);
  }
  for (const list of groups.values()) Object.freeze(list);
  return groups;
}

const BY_STATE = groupCells((_, st) => st);
const BY_ZIP3 = groupCells((cell, st) => `${st}|${cell.zip3}`);
const BY_COUNTY = groupCells((cell, st) => `${st}|${cell.county}`);

/** Each state's ZIP3 codes, sorted. */
const STATE_ZIP3S = new Map<string, string[]>(
  [...BY_STATE].map(([st, cells]) => [st, [...new Set(cells.map((c) => c.zip3))].sort()]),
);

/**
 * The cells a place covers, in the order of CELLS.
 * @param place Any place.
 * @returns A frozen list: every cell for the US; the cells of the state's counties for a state; the
 *   state's part of the ZIP3 for a ZIP3; all the county's cells for a county (its `zip3` is ignored).
 *   Empty for a place that does not exist, including a county paired with the wrong state.
 */
export function cellsIn(place: Place): CellList {
  switch (place.level) {
    case "us":
      return CELLS;
    case "state":
      return BY_STATE.get(place.st) ?? NONE;
    case "zip3":
      return BY_ZIP3.get(`${place.st}|${place.zip3}`) ?? NONE;
    case "county":
      return BY_COUNTY.get(`${place.st}|${place.county}`) ?? NONE;
  }
}

/**
 * A county's published name, such as "Franklin County" or "Orleans Parish".
 * @param fips 5-digit county FIPS.
 * @returns The name, or the code itself when it is not a known county.
 */
export function countyName(fips: string): string {
  return COUNTY_NAMES.get(fips) ?? fips;
}

/**
 * The places one level down.
 * @param place Any place.
 * @returns The 51 states (by name) for the US; the state's ZIP3s (by code) for a state; the county
 *   parts (by county name, each carrying the ZIP3) for a ZIP3; nothing for a county.
 */
export function children(place: Place): Place[] {
  switch (place.level) {
    case "us":
      return STATE_LIST.map(({ st }) => ({ level: "state", st }));
    case "state":
      return (STATE_ZIP3S.get(place.st) ?? []).map((zip3) => ({ level: "zip3", st: place.st, zip3 }));
    case "zip3": {
      const counties = [...new Set(cellsIn(place).map((c) => c.county))];
      counties.sort((a, b) => countyName(a).localeCompare(countyName(b)) || a.localeCompare(b));
      return counties.map((county) => ({ level: "county", st: place.st, county, zip3: place.zip3 }));
    }
    case "county":
      return [];
  }
}

/**
 * The place one level up, for the breadcrumb.
 * @param place Any place.
 * @returns The ZIP3 a county was reached from, else the county's state; the state for a ZIP3; the US
 *   for a state; null for the US.
 */
export function parent(place: Place): Place | null {
  switch (place.level) {
    case "us":
      return null;
    case "state":
      return { level: "us" };
    case "zip3":
      return { level: "state", st: place.st };
    case "county":
      return place.zip3 === undefined
        ? { level: "state", st: place.st }
        : { level: "zip3", st: place.st, zip3: place.zip3 };
  }
}

/**
 * The place in plain words, for captions and headings.
 * @param place Any place.
 * @returns "the United States"; the state name; "ZIP3 432 in Ohio"; "Franklin County, Ohio" (the
 *   county name alone when it equals the state name, as for the District of Columbia). Unknown codes
 *   are shown as given.
 */
export function placeName(place: Place): string {
  if (place.level === "us") return "the United States";
  const state = STATE_NAMES.get(place.st) ?? place.st;
  switch (place.level) {
    case "state":
      return state;
    case "zip3":
      return `ZIP3 ${place.zip3} in ${state}`;
    case "county": {
      const county = countyName(place.county);
      return county === state ? county : `${county}, ${state}`;
    }
  }
}
