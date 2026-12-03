// One-off builder for the segmentation dashboard's geography: national state shapes, one file of ZIP3 and
// county shapes per state, and the list of (county, ZIP3) cells every synthetic company sits in. Run by
// hand; the outputs are committed, the downloads are not.
//
//   npm run geo -- <census dir> [--work <dir>]
//
// <census dir> holds the three unzipped Census files below (each .shp may sit in its own subdirectory).
// --work keeps the intermediate files in <dir> and reuses each finished stage (national pass, sample
// points, joins) if it is already there, for tuning; without it a temporary directory is used and removed.
//
// Sources: US Census Bureau 2020 cartographic boundary files, 1:500,000 (US federal data, public domain),
// downloaded 2026-12-02:
//   https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_zcta520_500k.zip  (ZIP Code Tabulation Areas)
//   https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_county_500k.zip   (counties and equivalents)
//   https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_state_500k.zip    (states)
// Geometry work runs in mapshaper 0.8.17 (`npx -y -p mapshaper@0.8.17 mapshaper-xl`, not a project
// dependency).
//
// Outputs:
//   src/data/segmentation/geo/us.json     50 states and DC, Albers USA (Alaska and Hawaii as insets)
//   src/data/segmentation/geo/cells.json  every county, and every (county, ZIP3) cell
//   public/geo/segmentation/<st>.json     per state: ZIP3 shapes clipped to the state, and its counties
//
// Scope: the 50 states and DC. Territories (state FIPS 60, 66, 69, 72, 78) are dropped, and with them
// the ZIP3s that only exist there.
//
// Cell rule. Counties and ZIP3 areas do not nest, so the build samples each county: a regular grid of
// GRID x GRID points over the county's bounding box in an equal-area projection, plus one point that
// mapshaper guarantees is inside the county. Points outside the county are discarded; each remaining
// point takes the ZIP3 (first three digits of the ZCTA) whose dissolved shape contains it, or none
// (land with no ZCTA). Each point stands for an equal share of its county's bounding box, so summing
// points gives an area estimate for every (county, ZIP3) pair. A pair becomes a cell when its area is at
// least CELL_SHARE_MIN (5%) of the county's sampled area OR of the ZIP3's sampled area (the second keeps
// dense urban ZIP3s inside large counties); smaller pairs are edge slivers where ZCTA and county lines
// disagree. The county's largest ZIP3 and the ZIP3's largest county are always kept, so every county
// with ZCTA land, and every ZIP3 that any sample point hits, has a cell. A ZIP3 too small for the grid
// to hit (common in big-bounding-box counties such as Los Angeles or Honolulu) gets one cell, in the
// county that holds the inside point of its largest ZCTA by land area, so every ZIP3 with a ZCTA in the
// 50 states and DC appears. A county where no sample point hits a ZIP3 (no ZCTA land, or only ZCTA land
// the grid missed) takes the ZIP3 of the nearest sampled point in the same state (distance from the county's inside point; ties go to the lower ZIP3). Ties in
// "largest" go to the lower code.
//
// State membership comes from the county: a ZIP3 that crosses a state line is drawn, clipped, in every
// state where it has a cell. A state's ZIP3 layer shows only the ZIP3s with a cell there; any other
// land is left undrawn (the dashboard hatches it as "no data").
//
// Projection and size. us.json uses mapshaper's albersusa. Each state uses an Albers equal-area conic
// centred on that state (which keeps Alaska's Aleutians, across the 180th meridian, in one piece).
// Shapes are simplified with a fixed interval of SIMPLIFY_UNITS output units (US_SIMPLIFY_UNITS for
// us.json), then scaled so the longer side is LONGER_SIDE units and rounded to integers; rings that
// rounding collapses are dropped. Every shape keeps a visible, clickable footprint: one whose drawn area
// is under MIN_SIDE x MIN_SIDE (36) square units is drawn as a MIN_SIDE square centred on its largest
// part. Arrays (us.json states, each state's zip3 and counties) are ordered largest area first, so a
// renderer drawing in array order puts small shapes, and these squares, on top of their neighbours.
// Path data is absolute M/L/Z commands; outer rings run clockwise on screen and holes anticlockwise.
// Output is deterministic: the same inputs give byte-identical files.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MAPSHAPER = ["-y", "-p", "mapshaper@0.8.17", "mapshaper-xl"];
const TERRITORY_FIPS = ["60", "66", "69", "72", "78"];
/** Grid points per side of a county's bounding box. */
export const GRID = 20;
/** Minimum share of a county's sampled points for a (county, ZIP3) pair to become a cell. */
export const CELL_SHARE_MIN = 0.05;
export const LONGER_SIDE = 1000;
/** Simplification interval for state files, in output units (1/LONGER_SIDE of the longer side). */
export const SIMPLIFY_UNITS = 1;
/** Finer interval for us.json, which is drawn large and ships with the page. */
export const US_SIMPLIFY_UNITS = 0.6;
/** Smallest drawn footprint: a shape below MIN_SIDE x MIN_SIDE units of area is drawn as that square. */
export const MIN_SIDE = 6;
/** Equal-area CRS used only for sampling. */
const SAMPLE_CRS = "+proj=aea +lat_0=23 +lon_0=-96 +lat_1=29.5 +lat_2=45.5 +datum=NAD83 +units=m";

type Position = number[];
type Ring = Position[];
interface Geometry {
  type: "Polygon" | "MultiPolygon";
  coordinates: Ring[] | Ring[][];
}
interface Feature<P> {
  properties: P;
  geometry: Geometry | null;
}
interface Collection<P> {
  features: Feature<P>[];
}
type StateProps = { STATEFP: string; STUSPS: string; NAME: string };
type CountyProps = { GEOID: string; STATEFP: string; NAMELSAD: string };
type Zip3Props = { zip3: string };

function mapshaper(args: string[]): void {
  execFileSync("npx", [...MAPSHAPER, ...args], { stdio: ["ignore", "inherit", "inherit"] });
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function polygonsOf(g: Geometry | null): Ring[][] {
  if (!g) return [];
  return g.type === "Polygon" ? [g.coordinates as Ring[]] : (g.coordinates as Ring[][]);
}

function findShp(dir: string, stem: string): string {
  for (const p of [join(dir, `${stem}.shp`), join(dir, stem, `${stem}.shp`)]) if (existsSync(p)) return p;
  throw new Error(`${stem}.shp not found in ${dir}`);
}

const territoryFilter = `[${TERRITORY_FIPS.map((f) => `'${f}'`).join(",")}].indexOf(STATEFP) == -1`;

/** National pass: filtered lon/lat layers, the ZIP3 dissolve, and sampling-CRS copies. */
function nationalPass(census: string, work: string): void {
  const st = findShp(census, "cb_2020_us_state_500k");
  const co = findShp(census, "cb_2020_us_county_500k");
  const zc = findShp(census, "cb_2020_us_zcta520_500k");
  mapshaper(["-i", st, "-filter", territoryFilter, "-filter-fields", "STATEFP,STUSPS,NAME",
    "-o", join(work, "states_ll.json"), "format=geojson"]);
  mapshaper(["-i", co, "-filter", territoryFilter, "-filter-fields", "GEOID,STATEFP,NAMELSAD",
    "-o", join(work, "counties_ll.json"), "format=geojson",
    "-proj", SAMPLE_CRS, "-o", join(work, "counties_aea.json"), "format=geojson",
    "-points", "inner", "-o", join(work, "county_inner_aea.json"), "format=geojson"]);
  mapshaper(["-i", zc, "-each", "zip3 = ZCTA5CE20.slice(0, 3)", "-dissolve", "zip3",
    "-o", join(work, "zip3_ll.json"), "format=geojson",
    "-proj", SAMPLE_CRS, "-o", join(work, "zip3_aea.partial.json"), "format=geojson"]);
  // zip3_aea.json marks the national pass as complete (see main); renamed only once it is.
  renameSync(join(work, "zip3_aea.partial.json"), join(work, "zip3_aea.json"));
}

/**
 * Writes the sample points (CSV: cf = county the point was made for, inner = 1 for the inside point,
 * x, y in the sampling CRS).
 */
function writeSamplePoints(work: string): void {
  const counties = readJson<Collection<CountyProps>>(join(work, "counties_aea.json")).features;
  const inner = readJson<{ features: { properties: CountyProps; geometry: { coordinates: Position } }[] }>(
    join(work, "county_inner_aea.json"),
  ).features;
  const lines = ["cf,inner,x,y"];
  for (const c of counties) {
    const pts = polygonsOf(c.geometry).flat(2);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        const x = x0 + ((i + 0.5) * (x1 - x0)) / GRID;
        const y = y0 + ((j + 0.5) * (y1 - y0)) / GRID;
        lines.push(`${c.properties.GEOID},0,${x.toFixed(1)},${y.toFixed(1)}`);
      }
    }
  }
  for (const p of inner) {
    const [x, y] = p.geometry.coordinates;
    lines.push(`${p.properties.GEOID},1,${x.toFixed(1)},${y.toFixed(1)}`);
  }
  writeFileSync(join(work, "points.partial.csv"), `${lines.join("\n")}\n`);
  renameSync(join(work, "points.partial.csv"), join(work, "points.csv"));
}

interface ZctaPoint {
  zcta: string;
  aland: number;
  county: string;
}

/** Inside point of every ZCTA, joined to the county that holds it (county "" when none does). */
function zctaPoints(census: string, work: string): ZctaPoint[] {
  const out = join(work, "zcta_points.csv");
  if (!existsSync(out)) {
    mapshaper(["-i", findShp(census, "cb_2020_us_zcta520_500k"), "-points", "inner",
      "-filter-fields", "ZCTA5CE20,ALAND20", "-proj", SAMPLE_CRS,
      "-join", join(work, "counties_aea.json"), "fields=GEOID",
      "-o", join(work, "zcta_points.partial.csv")]);
    renameSync(join(work, "zcta_points.partial.csv"), out);
  }
  const [header, ...rows] = readFileSync(out, "utf8").trim().split("\n");
  const col = Object.fromEntries(header.split(",").map((h, i) => [h, i]));
  for (const k of ["ZCTA5CE20", "ALAND20", "GEOID"]) if (!(k in col)) throw new Error(`zcta_points.csv lacks ${k}`);
  return rows.map((row) => {
    const f = row.split(",");
    const g = f[col.GEOID];
    return { zcta: f[col.ZCTA5CE20].padStart(5, "0"), aland: Number(f[col.ALAND20]), county: g ? g.padStart(5, "0") : "" };
  });
}

interface Sample {
  cf: string;
  inner: boolean;
  x: number;
  y: number;
  zip3: string;
}

/** Joins each sample point to its county and ZIP3; keeps the points inside the county they were made for. */
function samplePoints(work: string): Sample[] {
  if (!existsSync(join(work, "samples.csv"))) {
    mapshaper(["-i", join(work, "points.csv"), "string-fields=cf,inner", "-points", "x=x", "y=y",
      "-join", join(work, "counties_aea.json"), "fields=GEOID",
      "-join", join(work, "zip3_aea.json"), "fields=zip3",
      "-o", join(work, "samples.partial.csv")]);
    // Renamed only when complete, so an interrupted run is never reused.
    renameSync(join(work, "samples.partial.csv"), join(work, "samples.csv"));
  }
  const [header, ...rows] = readFileSync(join(work, "samples.csv"), "utf8").trim().split("\n");
  const col = Object.fromEntries(header.split(",").map((h, i) => [h, i]));
  for (const k of ["cf", "inner", "x", "y", "GEOID", "zip3"]) if (!(k in col)) throw new Error(`samples.csv lacks ${k}`);
  const out: Sample[] = [];
  for (const row of rows) {
    const f = row.split(",");
    const cf = f[col.cf].padStart(5, "0");
    if (f[col.GEOID].padStart(5, "0") !== cf) continue;
    const z = f[col.zip3];
    out.push({ cf, inner: f[col.inner] === "1", x: Number(f[col.x]), y: Number(f[col.y]), zip3: z ? z.padStart(3, "0") : "" });
  }
  return out;
}

/** Area each sample point of a county stands for: its bounding box (sampling CRS) over GRID x GRID. */
function pointWeights(work: string): Map<string, number> {
  const counties = readJson<Collection<CountyProps>>(join(work, "counties_aea.json")).features;
  return new Map(
    counties.map((c) => {
      const pts = polygonsOf(c.geometry).flat(2);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
      return [c.properties.GEOID, area / (GRID * GRID)];
    }),
  );
}

/** Largest entry of a Map by value; ties go to the lower key. */
function largest(m: Map<string, number>): string {
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

/**
 * Applies the cell rule (see header).
 * @param countyFips every county.
 * @param samples sample points inside the county they were made for.
 * @param weightOf area each of a county's sample points stands for.
 * @param zctas every ZCTA's inside point and county, for ZIP3s the grid misses.
 * @returns cells sorted by county FIPS then ZIP3, and the counties that took the nearest ZIP3.
 * @throws {Error} when a county has no sample point, or no ZIP3 exists in its state.
 */
export function cellsFrom(
  countyFips: string[],
  samples: Sample[],
  weightOf: Map<string, number>,
  zctas: ZctaPoint[],
): { cells: [string, string][]; fallbacks: string[]; missed: string[] } {
  const countyArea = new Map<string, number>();
  const pairArea = new Map<string, Map<string, number>>(); // county -> zip3 -> area
  const zip3Pairs = new Map<string, Map<string, number>>(); // zip3 -> county -> area
  const hitsByState = new Map<string, Sample[]>();
  for (const s of samples) {
    const w = weightOf.get(s.cf);
    if (w === undefined) throw new Error(`no weight for county ${s.cf}`);
    countyArea.set(s.cf, (countyArea.get(s.cf) ?? 0) + w);
    if (!s.zip3) continue;
    if (!pairArea.has(s.cf)) pairArea.set(s.cf, new Map());
    pairArea.get(s.cf)!.set(s.zip3, (pairArea.get(s.cf)!.get(s.zip3) ?? 0) + w);
    if (!zip3Pairs.has(s.zip3)) zip3Pairs.set(s.zip3, new Map());
    zip3Pairs.get(s.zip3)!.set(s.cf, (zip3Pairs.get(s.zip3)!.get(s.cf) ?? 0) + w);
    const st = s.cf.slice(0, 2);
    if (!hitsByState.has(st)) hitsByState.set(st, []);
    hitsByState.get(st)!.push(s);
  }
  const zip3Area = new Map([...zip3Pairs].map(([z, m]) => [z, [...m.values()].reduce((a, b) => a + b, 0)]));
  const zip3Top = new Map([...zip3Pairs].map(([z, m]) => [z, largest(m)]));

  const cells: [string, string][] = [];
  const fallbacks: string[] = [];
  for (const fips of [...countyFips].sort()) {
    const total = countyArea.get(fips);
    if (!total) throw new Error(`county ${fips} has no sample point inside it`);
    const pairs = pairArea.get(fips);
    if (!pairs) {
      // No sample point hit a ZIP3: nearest sampled ZIP3 point in the same state, from the inside point.
      const origin = samples.find((p) => p.cf === fips && p.inner) ?? samples.find((p) => p.cf === fips)!;
      let best: Sample | undefined;
      let bestD = Infinity;
      for (const h of hitsByState.get(fips.slice(0, 2)) ?? []) {
        const d = (h.x - origin.x) ** 2 + (h.y - origin.y) ** 2;
        if (d < bestD || (d === bestD && best && h.zip3 < best.zip3)) [best, bestD] = [h, d];
      }
      if (!best) throw new Error(`county ${fips}: no ZIP3 anywhere in its state`);
      cells.push([fips, best.zip3]);
      fallbacks.push(fips);
      continue;
    }
    const top = largest(pairs);
    const kept = [...pairs]
      .filter(
        ([z, a]) =>
          z === top ||
          zip3Top.get(z) === fips ||
          a / total >= CELL_SHARE_MIN ||
          a / zip3Area.get(z)! >= CELL_SHARE_MIN,
      )
      .map(([z]) => z)
      .sort();
    for (const z of kept) cells.push([fips, z]);
  }

  // ZIP3s the grid missed: the county holding the inside point of the largest ZCTA (ties: lower ZCTA).
  const known = new Set(countyFips);
  const hit = new Set(cells.map(([, z]) => z));
  const biggest = new Map<string, ZctaPoint>();
  for (const p of zctas) {
    if (!known.has(p.county)) continue;
    const z = p.zcta.slice(0, 3);
    const b = biggest.get(z);
    if (!b || p.aland > b.aland || (p.aland === b.aland && p.zcta < b.zcta)) biggest.set(z, p);
  }
  const missed = [...biggest.keys()].filter((z) => !hit.has(z)).sort();
  for (const z of missed) cells.push([biggest.get(z)!.county, z]);
  cells.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  return { cells, fallbacks, missed };
}

/** Bounding box in lon/lat, with longitudes east of 0 moved west by 360 for states that span the antimeridian. */
function lonLatBox(features: Feature<unknown>[]): { lon0: number; lon1: number; lat0: number; lat1: number } {
  const pts = features.flatMap((f) => polygonsOf(f.geometry).flat(2));
  let lons = pts.map((p) => p[0]);
  if (Math.max(...lons) - Math.min(...lons) > 180) lons = lons.map((l) => (l > 0 ? l - 360 : l));
  const lats = pts.map((p) => p[1]);
  return { lon0: Math.min(...lons), lon1: Math.max(...lons), lat0: Math.min(...lats), lat1: Math.max(...lats) };
}

/** Albers equal-area conic centred on the box, with standard parallels at 1/6 and 5/6 of its height. */
function stateCrs(b: ReturnType<typeof lonLatBox>): { crs: string; metresPerUnit: number } {
  const lat0 = (b.lat0 + b.lat1) / 2;
  const lon0 = (b.lon0 + b.lon1) / 2;
  const h = b.lat1 - b.lat0;
  const crs = `+proj=aea +lat_0=${lat0.toFixed(4)} +lon_0=${lon0.toFixed(4)} +lat_1=${(b.lat0 + h / 6).toFixed(4)} +lat_2=${(b.lat1 - h / 6).toFixed(4)} +datum=NAD83 +units=m`;
  const widthM = (b.lon1 - b.lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180);
  const heightM = h * 110574;
  return { crs, metresPerUnit: Math.max(widthM, heightM) / LONGER_SIDE };
}

type Pt = [number, number];

/** Signed area of a closed ring (shoelace); positive is clockwise on screen (y down). */
function ringArea(r: Pt[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[(i + 1) % r.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/**
 * Scales projected features to a LONGER_SIDE box (y down) and renders integer SVG path data.
 * Outer rings are written clockwise and holes anticlockwise (on screen), so a path's net area is the
 * absolute value of its summed signed ring areas. A feature whose drawn area would fall below
 * MIN_SIDE x MIN_SIDE units (it would be invisible or unclickable) is drawn instead as a MIN_SIDE square
 * centred on its largest part; `area` lets callers draw small shapes last, on top of their neighbours.
 */
export function toPaths<P>(features: Feature<P>[]): {
  viewBox: string;
  paths: { props: P; d: string; area: number; footprint: boolean }[];
} {
  const pts = features.flatMap((f) => polygonsOf(f.geometry).flat(2));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = LONGER_SIDE / Math.max(maxX - minX, maxY - minY);
  const width = Math.round((maxX - minX) * scale);
  const height = Math.round((maxY - minY) * scale);
  const toScreen = ([x, y]: Position): Pt => [(x - minX) * scale, (maxY - y) * scale];
  const ringPath = (r: Pt[]) => `M${r.map(([x, y]) => `${x} ${y}`).join("L")}Z`;

  const paths = features.map((f) => {
    const rings: Pt[][] = [];
    for (const poly of polygonsOf(f.geometry)) {
      poly.forEach((ring, i) => {
        const out: Pt[] = [];
        for (const pos of ring) {
          const [sx, sy] = toScreen(pos);
          const p: Pt = [Math.round(sx), Math.round(sy)];
          const last = out[out.length - 1];
          if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
        }
        if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
        const a = ringArea(out);
        if (out.length < 3 || a === 0) return; // collapsed by rounding
        const outer = i === 0;
        rings.push((a > 0) === outer ? out : out.reverse());
      });
    }
    const area = Math.abs(rings.reduce((sum, r) => sum + ringArea(r), 0));
    if (area >= MIN_SIDE * MIN_SIDE) return { props: f.properties, d: rings.map(ringPath).join(""), area, footprint: false };
    // Too small to see or click: a square on the centre of the largest part (unrounded).
    const parts = polygonsOf(f.geometry).map((poly) => poly[0].map(toScreen));
    if (parts.length === 0) throw new Error(`empty shape for ${JSON.stringify(f.properties)}`);
    const biggest = parts.reduce((a, b) => (Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a));
    const bx = biggest.map((p) => p[0]);
    const by = biggest.map((p) => p[1]);
    const clamp = (v: number, hi: number) => Math.min(Math.max(v, 0), Math.max(hi, 0));
    const x0 = clamp(Math.round((Math.min(...bx) + Math.max(...bx)) / 2 - MIN_SIDE / 2), width - MIN_SIDE);
    const y0 = clamp(Math.round((Math.min(...by) + Math.max(...by)) / 2 - MIN_SIDE / 2), height - MIN_SIDE);
    const square: Pt[] = [[x0, y0], [x0 + MIN_SIDE, y0], [x0 + MIN_SIDE, y0 + MIN_SIDE], [x0, y0 + MIN_SIDE]];
    return { props: f.properties, d: ringPath(square), area: MIN_SIDE * MIN_SIDE, footprint: true };
  });
  return { viewBox: `0 0 ${width} ${height}`, paths };
}

/** Largest first (ties by id), so a renderer drawing in array order puts small shapes on top. */
function largestFirst<T extends { area: number }>(rows: T[], id: (r: T) => string): T[] {
  return [...rows].sort((a, b) => b.area - a.area || id(a).localeCompare(id(b)));
}

function featureCollection<P>(features: Feature<P>[]): string {
  return JSON.stringify({ type: "FeatureCollection", features: features.map((f) => ({ type: "Feature", ...f })) });
}

function buildUs(work: string, states: Feature<StateProps>[]): object {
  // albersusa output is in metres at roughly 4,800 km across.
  const interval = Math.round((4_800_000 / LONGER_SIDE) * US_SIMPLIFY_UNITS);
  mapshaper(["-i", join(work, "states_ll.json"), "-proj", "albersusa",
    "-simplify", `interval=${interval}`, "keep-shapes", "-o", join(work, "states_us.json"), "format=geojson"]);
  const projected = readJson<Collection<StateProps>>(join(work, "states_us.json")).features;
  if (projected.length !== states.length) throw new Error("albersusa dropped a state");
  const { viewBox, paths } = toPaths(projected);
  const squares = paths.filter((p) => p.footprint).map((p) => p.props.STUSPS);
  if (squares.length) console.log(`us.json: drawn as a ${MIN_SIDE}-unit square: ${squares.join(" ")}`);
  return {
    viewBox,
    states: largestFirst(paths, (p) => p.props.STUSPS).map(({ props, d }) => ({
      st: props.STUSPS.toLowerCase(),
      fips: props.STATEFP,
      name: props.NAME,
      d,
    })),
  };
}

function buildState(
  work: string,
  state: Feature<StateProps>,
  counties: Feature<CountyProps>[],
  zip3s: Feature<Zip3Props>[],
): object {
  const st = state.properties.STUSPS.toLowerCase();
  const dir = join(work, "states", st);
  mkdirSync(join(dir, "out"), { recursive: true });
  writeFileSync(join(dir, "state.json"), featureCollection([state]));
  writeFileSync(join(dir, "counties.json"), featureCollection(counties));
  writeFileSync(join(dir, "zip3.json"), featureCollection(zip3s));
  const { crs, metresPerUnit } = stateCrs(lonLatBox([state]));
  mapshaper(["-i", join(dir, "counties.json"), join(dir, "zip3.json"), join(dir, "state.json"), "combine-files",
    "-clip", "state", "target=zip3",
    "-proj", crs, "target=*",
    "-simplify", `interval=${Math.max(1, Math.round(metresPerUnit * SIMPLIFY_UNITS))}`, "keep-shapes", "target=*",
    "-o", `${join(dir, "out")}/`, "format=geojson", "target=counties,zip3"]);
  const pc = readJson<Collection<CountyProps>>(join(dir, "out", "counties.json")).features;
  const pz = readJson<Collection<Zip3Props>>(join(dir, "out", "zip3.json")).features.filter((f) => f.geometry);
  const wanted = new Set(zip3s.map((z) => z.properties.zip3));
  const got = new Set(pz.map((z) => z.properties.zip3));
  for (const z of wanted) if (!got.has(z)) throw new Error(`${st}: ZIP3 ${z} has a cell but nothing left after clipping`);
  // Fit both layers into one box so counties and ZIP3s overlay exactly.
  const tagged: Feature<{ kind: "c" | "z"; id: string; name: string }>[] = [
    ...pc.map((f) => ({ properties: { kind: "c" as const, id: f.properties.GEOID, name: f.properties.NAMELSAD }, geometry: f.geometry })),
    ...pz.map((f) => ({ properties: { kind: "z" as const, id: f.properties.zip3, name: "" }, geometry: f.geometry })),
  ];
  const { viewBox, paths } = toPaths(tagged);
  const squares = paths.filter((p) => p.footprint).map((p) => p.props.id);
  if (squares.length) console.log(`${st}: drawn as a ${MIN_SIDE}-unit square: ${squares.join(" ")}`);
  const ordered = largestFirst(paths, (p) => p.props.id);
  return {
    st,
    viewBox,
    zip3: ordered.filter((p) => p.props.kind === "z").map((p) => ({ zip3: p.props.id, d: p.d })),
    counties: ordered.filter((p) => p.props.kind === "c").map((p) => ({ fips: p.props.id, name: p.props.name, d: p.d })),
  };
}

function main(): void {
  const args = process.argv.slice(2);
  const census = args[0];
  const workIdx = args.indexOf("--work");
  if (!census || census.startsWith("--")) {
    console.error("usage: npm run geo -- <census dir> [--work <dir>]");
    process.exit(2);
  }
  const keepWork = workIdx !== -1;
  const work = keepWork ? args[workIdx + 1] : mkdtempSync(join(tmpdir(), "geo-us-"));
  mkdirSync(work, { recursive: true });
  const repo = fileURLToPath(new URL("../../", import.meta.url));
  try {
    if (!existsSync(join(work, "zip3_aea.json"))) nationalPass(census, work);
    if (!existsSync(join(work, "points.csv"))) writeSamplePoints(work);
    const samples = samplePoints(work);

    const states = readJson<Collection<StateProps>>(join(work, "states_ll.json")).features;
    const counties = readJson<Collection<CountyProps>>(join(work, "counties_ll.json")).features;
    const zip3All = readJson<Collection<Zip3Props>>(join(work, "zip3_ll.json")).features;
    if (states.length !== 51) throw new Error(`expected 51 states, got ${states.length}`);

    const countyList = counties
      .map((c) => [c.properties.GEOID, c.properties.NAMELSAD] as [string, string])
      .sort((a, b) => a[0].localeCompare(b[0]));
    const { cells, fallbacks, missed } = cellsFrom(
      countyList.map(([f]) => f),
      samples,
      pointWeights(work),
      zctaPoints(census, work),
    );
    writeFileSync(join(repo, "src/data/segmentation/geo/cells.json"), `${JSON.stringify({ counties: countyList, cells })}\n`);
    console.log(`${countyList.length} counties, ${cells.length} cells, ${fallbacks.length} nearest-ZIP3 fallbacks: ${fallbacks.join(" ")}; ${missed.length} ZIP3s placed by ZCTA point: ${missed.join(" ")}`);

    writeFileSync(join(repo, "src/data/segmentation/geo/us.json"), `${JSON.stringify(buildUs(work, states))}\n`);

    const outDir = join(repo, "public/geo/segmentation");
    mkdirSync(outDir, { recursive: true });
    for (const f of readdirSync(outDir)) if (f.endsWith(".json")) rmSync(join(outDir, f));
    const zip3ById = new Map(zip3All.map((z) => [z.properties.zip3, z]));
    for (const state of [...states].sort((a, b) => a.properties.STUSPS.localeCompare(b.properties.STUSPS))) {
      const fp = state.properties.STATEFP;
      const stCounties = counties.filter((c) => c.properties.STATEFP === fp);
      const zips = [...new Set(cells.filter(([f]) => f.startsWith(fp)).map(([, z]) => z))].sort();
      const stZips = zips.map((z) => {
        const f = zip3ById.get(z);
        if (!f) throw new Error(`ZIP3 ${z} missing from the dissolve`);
        return f;
      });
      const geo = buildState(work, state, stCounties, stZips);
      const text = `${JSON.stringify(geo)}\n`;
      writeFileSync(join(outDir, `${state.properties.STUSPS.toLowerCase()}.json`), text);
      console.log(`${state.properties.STUSPS}: ${stCounties.length} counties, ${zips.length} ZIP3s, ${text.length} bytes`);
    }
  } finally {
    if (!keepWork) rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
