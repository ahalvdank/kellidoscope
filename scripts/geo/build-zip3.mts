// One-off builder for the synthetic segmentation dashboard's map shapes. Run by hand; the output
// (src/data/segmentation/geo/*.json) is committed, the raw download is not.
//
//   npm run geo -- <path to cb_2020_us_zcta520_500k.shp> [simplify-percent]
//
// Source: US Census Bureau 2020 cartographic boundary file, ZIP Code Tabulation Areas, 1:500,000
//   https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_zcta520_500k.zip  (US federal data, public domain)
//   Downloaded 2026-12-02. Unzip it into its own empty directory and pass the .shp path here.
//
// Method: keep the ZCTAs whose 3-digit prefix falls in a state's USPS ZIP3 ranges, dissolve them to
// ZIP3, simplify with mapshaper (`npx -y mapshaper@0.8.17`, not a project dependency), then project to one
// planar space per state and write SVG path strings rounded to 1 decimal.
//
// Version pin: 0.8.17 is the only mapshaper in the local npx cache, so it is taken to be the version the
// committed geometry was built with (inferred; the build did not record it).
//
// Known limitation: ZCTAs approximate ZIP delivery areas and ignore state lines, so a ZIP3 polygon can
// extend slightly across its state's border (and its border neighbours' ZIP3s may be absent). Fine for a
// schematic map; no basemap or state outline is drawn.
//
// Projection: equirectangular scaled by cos(state centre latitude), y flipped, origin at the data's
// top-left corner, 1000 units on the longer side.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export interface StateSpec {
  id: string;
  name: string;
  /** Inclusive USPS ZIP3 prefix ranges. */
  zip3Ranges: [number, number][];
}

export const STATE_SPECS: StateSpec[] = [
  { id: "oh", name: "Ohio", zip3Ranges: [[430, 458]] },
  { id: "ga", name: "Georgia", zip3Ranges: [[300, 319], [398, 399]] },
  { id: "pa", name: "Pennsylvania", zip3Ranges: [[150, 196]] },
];

const DEFAULT_SIMPLIFY_PERCENT = 8;
const LONGER_SIDE = 1000;

type Ring = [number, number][];
interface GeoFeature {
  properties: { zip3: string };
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
}

function rangeExpression(ranges: [number, number][]): string {
  return ranges.map(([lo, hi]) => `(+ZCTA5CE20.substr(0, 3) >= ${lo} && +ZCTA5CE20.substr(0, 3) <= ${hi})`).join(" || ");
}

function runMapshaper(shp: string, spec: StateSpec, percent: number, outFile: string): void {
  execFileSync(
    "npx",
    [
      "-y", "mapshaper@0.8.17", shp,
      "-filter", rangeExpression(spec.zip3Ranges),
      "-each", "zip3 = ZCTA5CE20.substr(0, 3)",
      "-dissolve", "zip3",
      "-simplify", `${percent}%`, "keep-shapes",
      "-filter-fields", "zip3",
      "-o", outFile, "format=geojson",
    ],
    { stdio: ["ignore", "inherit", "inherit"] },
  );
}

function polygonsOf(f: GeoFeature): Ring[][] {
  return f.geometry.type === "Polygon"
    ? [f.geometry.coordinates as Ring[]]
    : (f.geometry.coordinates as Ring[][]);
}

/** Projects features to one planar space and returns the viewBox plus rounded path strings. */
export function projectState(features: GeoFeature[]): { viewBox: string; regions: { zip3: string; d: string }[] } {
  const pts = features.flatMap((f) => polygonsOf(f).flatMap((poly) => poly.flat()));
  const lons = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const w = (maxLon - minLon) * k;
  const h = maxLat - minLat;
  const scale = LONGER_SIDE / Math.max(w, h);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const x = (lon: number) => r1((lon - minLon) * k * scale);
  const y = (lat: number) => r1((maxLat - lat) * scale);

  const regions = features
    .map((f) => ({
      zip3: f.properties.zip3,
      d: polygonsOf(f)
        .flatMap((poly) => poly)
        .map((ring) => `M${ring.map(([lo, la]) => `${x(lo)} ${y(la)}`).join("L")}Z`)
        .join(""),
    }))
    .sort((a, b) => a.zip3.localeCompare(b.zip3));
  return { viewBox: `0 0 ${r1(w * scale)} ${r1(h * scale)}`, regions };
}

export function buildState(shp: string, spec: StateSpec, percent: number, outDir: string): number {
  const tmp = mkdtempSync(join(tmpdir(), "zip3-"));
  try {
    const tmpOut = join(tmp, `${spec.id}.json`);
    runMapshaper(shp, spec, percent, tmpOut);
    const features: GeoFeature[] = JSON.parse(readFileSync(tmpOut, "utf8")).features;
    const { viewBox, regions } = projectState(features);
    writeFileSync(join(outDir, `${spec.id}.json`), `${JSON.stringify({ stateId: spec.id, viewBox, regions })}\n`);
    return regions.length;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const shp = process.argv[2];
  if (!shp) {
    console.error("usage: npm run geo -- <path to cb_2020_us_zcta520_500k.shp> [simplify-percent]");
    process.exit(2);
  }
  const percent = Number(process.argv[3] ?? DEFAULT_SIMPLIFY_PERCENT);
  const outDir = fileURLToPath(new URL("../../src/data/segmentation/geo/", import.meta.url));
  for (const spec of STATE_SPECS) {
    console.log(`${spec.name}: ${buildState(shp, spec, percent, outDir)} ZIP3 regions`);
  }
}
