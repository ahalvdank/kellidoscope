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
      for (const n of ["oh.AbC123.json", "SegmentationDashboard.xyz.js", "other.js", "styles.css"]) {
        writeFileSync(join(dir, "_astro", n), "{}");
      }
      const names = find(dir).map((p) => p.split("/").pop()).sort();
      expect(names).toEqual(["SegmentationDashboard.xyz.js", "oh.AbC123.json"]);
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
