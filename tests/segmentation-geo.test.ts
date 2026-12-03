import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { findBudgetedFiles, gzipBytes } from "../scripts/check-bundle-budget.mjs";
import cellsJson from "../src/data/segmentation/geo/cells.json";
import {
  STATES,
  STATE_LIST,
  STATE_LOAD_TIMEOUT_MS,
  US,
  getGeo,
  loadStateGeo,
  stateOfCounty,
  type StateShapes,
} from "../src/data/segmentation/states";

const gzip: (paths: string[]) => number = gzipBytes;
const find: (distDir: string) => string[] = findBudgetedFiles;

const STATE_DIR = join(__dirname, "..", "public", "geo", "segmentation");
const STATE_FILE_LIMIT = 80000;
const TERRITORY_FIPS = ["60", "66", "69", "72", "78"];
/** Counties and county equivalents in the 50 states and DC in the 2020 cartographic boundary file. */
const COUNTY_COUNT = 3143;
/** Path data: absolute M/L/Z commands with integer coordinates. */
const PATH_RE = /^(M-?\d+ -?\d+(L-?\d+ -?\d+)*Z)+$/;

/** Smallest drawn area, in viewBox units squared: a 6 x 6 square. */
const MIN_AREA = 36;

/** Net drawn area of a path: outer rings clockwise, holes anticlockwise, so signed areas sum to it. */
function pathArea(d: string): number {
  let total = 0;
  for (const ring of d.split("Z").filter(Boolean)) {
    const pts = ring.replace("M", "").split("L").map((p) => p.split(" ").map(Number));
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      total += (x1 * y2 - x2 * y1) / 2;
    }
  }
  return Math.abs(total);
}

/** Every shape is visible and clickable, and arrays run largest first so small shapes draw on top. */
function expectVisibleLargestFirst(label: string, ds: string[]): void {
  const areas = ds.map(pathArea);
  areas.forEach((a, i) => expect(a, `${label} #${i}`).toBeGreaterThanOrEqual(MIN_AREA));
  for (let i = 1; i < areas.length; i++) expect(areas[i], `${label} order at #${i}`).toBeLessThanOrEqual(areas[i - 1]);
}

const cells = cellsJson as { counties: [string, string][]; cells: [string, string][] };

function readStateFile(st: string): StateShapes {
  return JSON.parse(readFileSync(join(STATE_DIR, `${st}.json`), "utf8"));
}

const stateFiles = new Map(STATE_LIST.map((s) => [s.st, readStateFile(s.st)]));

describe("national shapes (us.json)", () => {
  it("has the 50 states and DC, no territories", () => {
    expect(US.states).toHaveLength(51);
    const fips = US.states.map((s) => s.fips);
    expect(new Set(fips).size).toBe(51);
    for (const f of TERRITORY_FIPS) expect(fips).not.toContain(f);
    const sts = US.states.map((s) => s.st);
    for (const st of ["dc", "ak", "hi", "tx", "pa"]) expect(sts).toContain(st);
    for (const s of US.states) {
      expect(s.st).toMatch(/^[a-z]{2}$/);
      expect(s.fips).toMatch(/^\d{2}$/);
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.d).toMatch(PATH_RE);
    }
  });

  it("has an integer viewBox", () => {
    expect(US.viewBox).toMatch(/^0 0 \d+ \d+$/);
  });

  it("STATE_LIST lists us.json's states by name", () => {
    const expected = US.states.map(({ st, fips, name }) => ({ st, fips, name }));
    expected.sort((a, b) => a.name.localeCompare(b.name));
    expect(STATE_LIST).toEqual(expected);
  });

  it(`draws every state with at least ${MIN_AREA} square units, largest first`, () => {
    expectVisibleLargestFirst("us", US.states.map((s) => s.d));
  });
});

describe("state files (public/geo/segmentation)", () => {
  it("has exactly one file per state in us.json", () => {
    const files = readdirSync(STATE_DIR).filter((f) => f.endsWith(".json")).sort();
    expect(files).toEqual(STATE_LIST.map((s) => `${s.st}.json`).sort());
  });

  for (const { st } of STATE_LIST) {
    it(`${st}: well-formed and gzips to at most ${STATE_FILE_LIMIT} bytes`, () => {
      const geo = stateFiles.get(st)!;
      expect(geo.st).toBe(st);
      expect(geo.viewBox).toMatch(/^0 0 \d+ \d+$/);
      expect(geo.zip3.length).toBeGreaterThanOrEqual(1);
      expect(geo.counties.length).toBeGreaterThanOrEqual(1);
      const zips = geo.zip3.map((z) => z.zip3);
      expect(new Set(zips).size).toBe(zips.length);
      for (const z of geo.zip3) {
        expect(z.zip3).toMatch(/^\d{3}$/);
        expect(z.d).toMatch(PATH_RE);
      }
      const fips = geo.counties.map((c) => c.fips);
      expect(new Set(fips).size).toBe(fips.length);
      for (const c of geo.counties) {
        expect(c.fips).toMatch(/^\d{5}$/);
        expect(c.name.length).toBeGreaterThan(0);
        expect(c.d).toMatch(PATH_RE);
      }
      expect(gzip([join(STATE_DIR, `${st}.json`)])).toBeLessThanOrEqual(STATE_FILE_LIMIT);
      expectVisibleLargestFirst(`${st} zip3`, geo.zip3.map((z) => z.d));
      expectVisibleLargestFirst(`${st} counties`, geo.counties.map((c) => c.d));
    });
  }

  it("keeps small urban ZIP3s inside counties with a large bounding box", () => {
    expect(stateFiles.get("hi")!.zip3.map((z) => z.zip3)).toContain("968");
    expect(stateFiles.get("ca")!.zip3.map((z) => z.zip3)).toContain("904");
  });

  it("DC has at least one county and one ZIP3", () => {
    const dc = stateFiles.get("dc")!;
    expect(dc.counties.length).toBeGreaterThanOrEqual(1);
    expect(dc.zip3.length).toBeGreaterThanOrEqual(1);
  });
});

describe("cells.json", () => {
  const countyFips = cells.counties.map(([f]) => f);

  it(`lists the ${COUNTY_COUNT} counties of the 50 states and DC, each once`, () => {
    expect(cells.counties).toHaveLength(COUNTY_COUNT);
    expect(new Set(countyFips).size).toBe(COUNTY_COUNT);
    for (const f of countyFips) expect(TERRITORY_FIPS).not.toContain(f.slice(0, 2));
  });

  it("keeps county names unique within a state and in UTF-8", () => {
    const seen = new Set<string>();
    for (const [fips, name] of cells.counties) {
      const key = `${fips.slice(0, 2)}|${name}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    expect(cells.counties.map(([, n]) => n)).toContain("Doña Ana County");
  });

  it("matches each county's state by FIPS prefix", () => {
    const byFips = new Map(STATE_LIST.map((s) => [s.fips, s.st]));
    for (const f of countyFips) expect(stateOfCounty(f)).toBe(byFips.get(f.slice(0, 2)));
  });

  it("puts every county, under the same name, in its state's file and nothing else there", () => {
    for (const { st } of STATE_LIST) {
      const inFile = stateFiles.get(st)!.counties.map((c) => [c.fips, c.name]).sort();
      const inCells = cells.counties.filter(([f]) => stateOfCounty(f) === st).sort();
      expect(inFile, st).toEqual(inCells);
    }
  });

  it("has unique cells whose county is listed", () => {
    const keys = cells.cells.map(([f, z]) => `${f}|${z}`);
    expect(new Set(keys).size).toBe(keys.length);
    const known = new Set(countyFips);
    for (const [f, z] of cells.cells) {
      expect(known.has(f), f).toBe(true);
      expect(z).toMatch(/^\d{3}$/);
    }
  });

  it("gives every county at least one cell", () => {
    const withCell = new Set(cells.cells.map(([f]) => f));
    for (const f of countyFips) expect(withCell.has(f), f).toBe(true);
  });

  it("draws every cell's ZIP3 in its county's state file, and only those ZIP3s", () => {
    const zipsByState = new Map<string, Set<string>>();
    for (const [f, z] of cells.cells) {
      const st = stateOfCounty(f);
      if (!zipsByState.has(st)) zipsByState.set(st, new Set());
      zipsByState.get(st)!.add(z);
    }
    for (const { st } of STATE_LIST) {
      const drawn = stateFiles.get(st)!.zip3.map((z) => z.zip3).sort();
      expect(drawn, st).toEqual([...(zipsByState.get(st) ?? [])].sort());
    }
  });
});

describe("stateOfCounty", () => {
  it("maps a county FIPS to its state", () => {
    expect(stateOfCounty("42003")).toBe("pa");
    expect(stateOfCounty("11001")).toBe("dc");
    expect(stateOfCounty("02016")).toBe("ak");
  });

  it("throws on a territory, an unknown prefix or a malformed code", () => {
    expect(() => stateOfCounty("72001")).toThrow(/72001/);
    expect(() => stateOfCounty("99001")).toThrow(/99001/);
    expect(() => stateOfCounty("4200")).toThrow(/4200/);
    expect(() => stateOfCounty("")).toThrow();
  });
});

describe("loadStateGeo", () => {
  const copyOf = (st: string): StateShapes => structuredClone(stateFiles.get(st)!);
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it("fetches the state file from the site's own origin", async () => {
    const fetcher = vi.fn(async () => ok(copyOf("pa")));
    const geo = await loadStateGeo("pa", fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledWith(
      "/geo/segmentation/pa.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(geo.st).toBe("pa");
    expect(geo.counties.length).toBe(stateFiles.get("pa")!.counties.length);
  });

  it("rejects on a 404, does not cache the failure, then caches the success", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValue(ok(copyOf("de")));
    const f = fetcher as unknown as typeof fetch;
    await expect(loadStateGeo("de", f)).rejects.toThrow(/404/);
    const geo = await loadStateGeo("de", f);
    expect(geo.st).toBe("de");
    expect(await loadStateGeo("de", f)).toBe(geo);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("rejects a network failure and retries on the next call", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(ok(copyOf("ri")));
    const f = fetcher as unknown as typeof fetch;
    await expect(loadStateGeo("ri", f)).rejects.toThrow(/Failed to fetch/);
    expect((await loadStateGeo("ri", f)).st).toBe("ri");
  });

  it("rejects a body of the wrong shape or for another state", async () => {
    const nj = copyOf("nj");
    const wrong = [
      { st: "nj" },
      { ...nj, st: "oh" },
      { ...nj, counties: [{ fips: 1 }] },
      { ...nj, zip3: "x" },
      { ...nj, viewBox: 3 },
      [],
      null,
    ];
    for (const body of wrong) {
      const fetcher = vi.fn(async () => ok(body));
      await expect(loadStateGeo("nj", fetcher as unknown as typeof fetch)).rejects.toThrow(/nj/);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });

  it("times out a stalled load, aborts it, and retries on the next call", async () => {
    vi.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      const stalled = vi.fn((_url: string, init?: RequestInit) => {
        signal = init?.signal ?? undefined;
        return new Promise<Response>(() => {});
      });
      const first = loadStateGeo("vt", stalled as unknown as typeof fetch, 15000);
      const settled = expect(first).rejects.toThrow(/vt.*timed out/);
      await vi.advanceTimersByTimeAsync(14999);
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await settled;
      expect(signal?.aborted).toBe(true);

      const fetcher = vi.fn(async () => ok(copyOf("vt")));
      expect((await loadStateGeo("vt", fetcher as unknown as typeof fetch, 15000)).st).toBe("vt");
      expect(fetcher).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses a 15 second default time limit", () => {
    expect(STATE_LOAD_TIMEOUT_MS).toBe(15000);
  });

  it("rejects an unknown state without fetching", async () => {
    const fetcher = vi.fn();
    await expect(loadStateGeo("pr", fetcher as unknown as typeof fetch)).rejects.toThrow(/pr/);
    await expect(loadStateGeo("../x", fetcher as unknown as typeof fetch)).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

// The three-state geometry below feeds the current dashboard until the rebuild replaces it (Task 6).
describe("legacy three-state geometry", () => {
  it("offers three states", () => {
    expect(STATES).toHaveLength(3);
  });

  for (const state of STATES) {
    it(`${state.name} matches its STATES entry and has unique ZIP3 regions`, () => {
      const geo = getGeo(state.id);
      expect(geo.stateId).toBe(state.id);
      expect(geo.viewBox).toBe(state.viewBox);
      const codes = geo.regions.map((r) => r.zip3);
      expect(codes.length).toBeGreaterThanOrEqual(20);
      expect(new Set(codes).size).toBe(codes.length);
    });
  }

  it("getGeo rejects an unknown state", () => {
    expect(() => getGeo("zz")).toThrow(/zz/);
  });
});

describe("check-bundle-budget", () => {
  const script = join(__dirname, "..", "scripts", "check-bundle-budget.mjs");
  function tmp(): string {
    return mkdtempSync(join(tmpdir(), "budget-"));
  }
  function run(...args: string[]) {
    return spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  }
  /** A dist with an island chunk and the given state files (name -> content). */
  function dist(files: Record<string, string>): string {
    const dir = tmp();
    mkdirSync(join(dir, "_astro"));
    writeFileSync(join(dir, "_astro", "SegmentationDashboard.xyz.js"), "export {};");
    mkdirSync(join(dir, "geo", "segmentation"), { recursive: true });
    for (const [n, body] of Object.entries(files)) writeFileSync(join(dir, "geo", "segmentation", n), body);
    return dir;
  }

  it("gzipBytes sums the gzip size of each file", () => {
    const dir = tmp();
    try {
      const a = join(dir, "a.json");
      const b = join(dir, "b.json");
      writeFileSync(a, "x".repeat(10000));
      writeFileSync(b, "yz".repeat(5000));
      const expected = gzipSync("x".repeat(10000), { level: 9 }).length + gzipSync("yz".repeat(5000), { level: 9 }).length;
      expect(gzip([a, b])).toBe(expected);
      expect(gzip([a])).toBeLessThan(200);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("gzipBytes of no files is 0", () => {
    expect(gzip([])).toBe(0);
  });

  it("gzipBytes throws on a missing file", () => {
    expect(() => gzip(["/nonexistent/file.json"])).toThrow();
  });

  it("findBudgetedFiles picks geometry and island chunks and ignores other assets", () => {
    const dir = tmp();
    try {
      mkdirSync(join(dir, "_astro"));
      // Names as Vite emits them (hashes may contain - and _), plus real neighbours that must not count.
      const files = [
        "oh.AbC123.json",
        "pa.B1_x-9.js",
        "us.Q9z-1a.js",
        "cells.Zz_09.json",
        "SegmentationDashboard.L6CLggN-.js",
        "TraceViewer.Mn06sZhs.js",
        "client.Bz692-Ao.js",
        "index.DMvID2K4.css",
        "other.js",
      ];
      for (const n of files) writeFileSync(join(dir, "_astro", n), "{}");
      const names = find(dir).map((p) => p.split("/").pop()).sort();
      expect(names).toEqual([
        "SegmentationDashboard.L6CLggN-.js",
        "cells.Zz_09.json",
        "oh.AbC123.json",
        "pa.B1_x-9.js",
        "us.Q9z-1a.js",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("findBudgetedFiles only looks inside _astro", () => {
    const dir = tmp();
    try {
      mkdirSync(join(dir, "data"));
      writeFileSync(join(dir, "data", "oh.AbC123.json"), "{}");
      writeFileSync(join(dir, "SegmentationDashboard.xyz.js"), "{}");
      expect(find(dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("findBudgetedFiles returns nothing when neither exists", () => {
    const dir = tmp();
    try {
      writeFileSync(join(dir, "index.html"), "<html></html>");
      expect(find(dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("the CLI fails when no island chunk is found and passes with one under budget", () => {
    const dir = tmp();
    try {
      mkdirSync(join(dir, "_astro"));
      writeFileSync(join(dir, "_astro", "oh.AbC123.json"), "{}");
      const missing = run(dir, "250000");
      expect(missing.status).toBe(1);
      expect(missing.stderr).toMatch(/no SegmentationDashboard island chunk/);

      writeFileSync(join(dir, "_astro", "SegmentationDashboard.xyz.js"), "export {};");
      const ok = run(dir, "250000");
      expect(ok.status).toBe(0);
      expect(ok.stdout).toMatch(/across 2 file\(s\)/);

      expect(run(dir, "1").status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("counts extra source files in the first load", () => {
    const dir = dist({ "pa.json": "{}" });
    try {
      const extra = join(dir, "us.json");
      writeFileSync(extra, "q".repeat(50000) + Math.PI.toString().repeat(3000));
      const total = gzip([join(dir, "_astro", "SegmentationDashboard.xyz.js"), extra]);
      const ok = run(dir, String(total), "80000", extra);
      expect(ok.status).toBe(0);
      expect(ok.stdout).toMatch(new RegExp(`${total} of ${total} gzipped bytes across 2 file\\(s\\)`));
      expect(run(dir, String(total - 1), "80000", extra).status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when a state file is over the per-file limit", () => {
    const big = Array.from({ length: 4000 }, (_, i) => `${(i * 7919) % 10007}`).join(",");
    const dir = dist({ "pa.json": "{}", "tx.json": `[${big}]` });
    try {
      const txBytes = gzip([join(dir, "geo", "segmentation", "tx.json")]);
      expect(run(dir, "250000", String(txBytes)).status).toBe(0);
      const over = run(dir, "250000", String(txBytes - 1));
      expect(over.status).toBe(1);
      expect(over.stderr).toMatch(/tx\.json/);
      expect(over.stderr).not.toMatch(/pa\.json/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when the per-file limit is given but there are no state files", () => {
    const dir = dist({});
    try {
      const r = run(dir, "250000", "80000");
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/no state files/);
      rmSync(join(dir, "geo"), { recursive: true, force: true });
      expect(run(dir, "250000", "80000").status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects a per-file limit that is not a positive integer", () => {
    const dir = dist({ "pa.json": "{}" });
    try {
      expect(run(dir, "250000", "abc").status).toBe(2);
      expect(run(dir, "250000", "0").status).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when an extra source file is missing", () => {
    const dir = dist({ "pa.json": "{}" });
    try {
      expect(existsSync(join(dir, "nope.json"))).toBe(false);
      expect(run(dir, "250000", "80000", join(dir, "nope.json")).status).not.toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
