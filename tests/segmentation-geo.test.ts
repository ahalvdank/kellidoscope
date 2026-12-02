import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { findBudgetedFiles, gzipBytes } from "../scripts/check-bundle-budget.mjs";
import { STATES, getGeo } from "../src/data/segmentation/states";

const gzip: (paths: string[]) => number = gzipBytes;
const find: (distDir: string) => string[] = findBudgetedFiles;

describe("segmentation geometry", () => {
  it("offers three states", () => {
    expect(STATES).toHaveLength(3);
    expect(STATES.map((s) => s.id)).not.toContain("tx");
  });

  for (const state of STATES) {
    describe(state.name, () => {
      const geo = getGeo(state.id);

      it("matches its STATES entry", () => {
        expect(geo.stateId).toBe(state.id);
        expect(geo.viewBox).toBe(state.viewBox);
        expect(geo.viewBox).toMatch(/^0 0 \d+(\.\d)? \d+(\.\d)?$/);
      });

      it("has at least 20 regions", () => {
        expect(geo.regions.length).toBeGreaterThanOrEqual(20);
      });

      it("has unique three-digit zip3 codes", () => {
        const codes = geo.regions.map((r) => r.zip3);
        for (const c of codes) expect(c).toMatch(/^\d{3}$/);
        expect(new Set(codes).size).toBe(codes.length);
      });

      it("has non-empty path strings starting with M", () => {
        for (const r of geo.regions) {
          expect(r.d.length).toBeGreaterThan(0);
          expect(r.d.startsWith("M")).toBe(true);
        }
      });

      it("rounds coordinates to one decimal", () => {
        for (const r of geo.regions) expect(r.d).not.toMatch(/\d\.\d\d/);
      });
    });
  }

  it("getGeo rejects an unknown state", () => {
    expect(() => getGeo("zz")).toThrow(/zz/);
  });

  it("keeps total gzipped geometry under 150000 bytes", () => {
    const total = STATES.reduce(
      (sum, s) => sum + gzipSync(JSON.stringify(getGeo(s.id)), { level: 9 }).length,
      0,
    );
    expect(total).toBeLessThan(150000);
  });
});

describe("check-bundle-budget", () => {
  function tmp(): string {
    return mkdtempSync(join(tmpdir(), "budget-"));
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
        "SegmentationDashboard.L6CLggN-.js",
        "TraceViewer.Mn06sZhs.js",
        "client.Bz692-Ao.js",
        "index.DMvID2K4.css",
        "other.js",
      ];
      for (const n of files) writeFileSync(join(dir, "_astro", n), "{}");
      const names = find(dir).map((p) => p.split("/").pop()).sort();
      expect(names).toEqual(["SegmentationDashboard.L6CLggN-.js", "oh.AbC123.json", "pa.B1_x-9.js"]);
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

  it("the CLI fails when no island chunk is found and passes with one under budget", () => {
    const dir = tmp();
    const script = join(__dirname, "..", "scripts", "check-bundle-budget.mjs");
    try {
      mkdirSync(join(dir, "_astro"));
      writeFileSync(join(dir, "_astro", "oh.AbC123.json"), "{}");
      const missing = spawnSync(process.execPath, [script, dir, "250000"], { encoding: "utf8" });
      expect(missing.status).toBe(1);
      expect(missing.stderr).toMatch(/no SegmentationDashboard island chunk/);

      writeFileSync(join(dir, "_astro", "SegmentationDashboard.xyz.js"), "export {};");
      const ok = spawnSync(process.execPath, [script, dir, "250000"], { encoding: "utf8" });
      expect(ok.status).toBe(0);
      expect(ok.stdout).toMatch(/across 2 file\(s\)/);

      const over = spawnSync(process.execPath, [script, dir, "1"], { encoding: "utf8" });
      expect(over.status).toBe(1);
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
});
