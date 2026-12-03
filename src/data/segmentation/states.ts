import oh from "./geo/oh.json";
import ga from "./geo/ga.json";
import pa from "./geo/pa.json";
import us from "./geo/us.json";

// ---- National, state, ZIP3 and county geography (built by scripts/geo/build-us.mts) ----

/**
 * The 50 states and DC as SVG paths in one viewBox, Alaska and Hawaii as insets. `states` is ordered
 * largest first, so drawing in array order puts small shapes (DC is a small square) on top.
 */
export interface UsGeo {
  viewBox: string;
  states: { st: string; fips: string; name: string; d: string }[];
}

/**
 * One state's ZIP3 shapes (clipped to the state) and county shapes, in one viewBox. Each array is
 * ordered largest first; a shape too small to click is drawn as a small square, so draw in array order.
 */
export interface StateShapes {
  st: string;
  viewBox: string;
  zip3: { zip3: string; d: string }[];
  /** 5-digit county FIPS. */
  counties: { fips: string; name: string; d: string }[];
}

export const US: UsGeo = us;

/** The 50 states and DC, sorted by name; `st` is the lowercase USPS code. */
export const STATE_LIST: { st: string; fips: string; name: string }[] = US.states
  .map(({ st, fips, name }) => ({ st, fips, name }))
  .sort((a, b) => a.name.localeCompare(b.name));

const ST_BY_FIPS = new Map(STATE_LIST.map((s) => [s.fips, s.st]));
const KNOWN_ST = new Set(STATE_LIST.map((s) => s.st));

/**
 * Returns the lowercase USPS code of the state a county belongs to.
 * @param fips 5-digit county FIPS code.
 * @throws {Error} when the code is malformed or its state prefix is not one of the 50 states and DC.
 */
export function stateOfCounty(fips: string): string {
  const st = /^\d{5}$/.test(fips) ? ST_BY_FIPS.get(fips.slice(0, 2)) : undefined;
  if (!st) throw new Error(`No state for county FIPS "${fips}"`);
  return st;
}

function isRecordList(v: unknown, keys: string[]): boolean {
  return (
    Array.isArray(v) &&
    v.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        keys.every((k) => typeof (item as Record<string, unknown>)[k] === "string"),
    )
  );
}

function isStateShapes(v: unknown, st: string): v is StateShapes {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return (
    o.st === st &&
    typeof o.viewBox === "string" &&
    isRecordList(o.zip3, ["zip3", "d"]) &&
    isRecordList(o.counties, ["fips", "name", "d"])
  );
}

const stateCache = new Map<string, Promise<StateShapes>>();

/** How long a state file may take before the load is abandoned, in milliseconds. */
export const STATE_LOAD_TIMEOUT_MS = 15000;

/**
 * Loads one state's ZIP3 and county shapes from `/geo/segmentation/<st>.json` on the site's own origin.
 * Successes are cached (a repeat call returns the same object); a failure is not, so the next call retries.
 * A load that takes longer than `timeoutMs` is aborted and rejects, so a stalled request never sticks.
 * @param st lowercase USPS code from STATE_LIST.
 * @param fetcher fetch implementation (defaults to the global fetch); receives an AbortSignal.
 * @param timeoutMs time limit for the whole load (request and body), default STATE_LOAD_TIMEOUT_MS.
 * @returns the state's shapes.
 * @throws {Error} (as a rejection) for an unknown state, a network error, a timeout, a non-2xx status
 *   or a body of the wrong shape.
 */
export function loadStateGeo(
  st: string,
  fetcher: typeof fetch = fetch,
  timeoutMs: number = STATE_LOAD_TIMEOUT_MS,
): Promise<StateShapes> {
  if (!KNOWN_ST.has(st)) return Promise.reject(new Error(`Unknown state "${st}"`));
  const cached = stateCache.get(st);
  if (cached) return cached;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Loading the map for "${st}" timed out after ${timeoutMs} ms`));
    }, timeoutMs);
  });
  const load = (async () => {
    const res = await fetcher(`/geo/segmentation/${st}.json`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Could not load the map for "${st}" (HTTP ${res.status})`);
    const body: unknown = await res.json();
    if (!isStateShapes(body, st)) throw new Error(`The map file for "${st}" has an unexpected shape`);
    return body;
  })();
  const pending = Promise.race([load, timedOut]).finally(() => clearTimeout(timer));
  // The losing promise may reject later (an aborted fetch); that is expected, not unhandled.
  load.catch(() => {});
  timedOut.catch(() => {});
  stateCache.set(st, pending);
  pending.catch(() => {
    if (stateCache.get(st) === pending) stateCache.delete(st);
  });
  return pending;
}

// ---- Legacy three-state ZIP3 geometry: feeds the current dashboard until the rebuild replaces it ----

export type StateId = string;

export interface StateGeo {
  stateId: StateId;
  viewBox: string;
  regions: { zip3: string; d: string }[];
}

const GEOS: StateGeo[] = [oh, ga, pa];

export const STATES: { id: StateId; name: string; viewBox: string }[] = [
  { id: "oh", name: "Ohio", viewBox: oh.viewBox },
  { id: "ga", name: "Georgia", viewBox: ga.viewBox },
  { id: "pa", name: "Pennsylvania", viewBox: pa.viewBox },
];

/** Returns the ZIP3 map shapes for a state; throws on an unknown id. */
export function getGeo(id: StateId): StateGeo {
  const geo = GEOS.find((g) => g.stateId === id);
  if (!geo) throw new Error(`No geometry for state "${id}"`);
  return geo;
}
