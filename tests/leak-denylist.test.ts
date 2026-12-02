import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { leakHits, loadDenylist, parseDenylist } from "../scripts/check-leak-denylist.mjs";

const hits: (text: string, terms: string[]) => string[] = leakHits;
const load: () => string[] | null = loadDenylist;
const parse: (raw: string) => { global: string[]; newPages: string[] } = parseDenylist;

const SCRIPT = fileURLToPath(new URL("../scripts/check-leak-denylist.mjs", import.meta.url));

describe("leakHits", () => {
  it("matches a whole phrase case-insensitively", () => {
    expect(hits("Zorblax Quux rose", ["zorblax quux"])).toEqual(["zorblax quux"]);
  });

  it("does not match a term inside a longer word", () => {
    expect(hits("Flarport", ["Flar"])).toEqual([]);
    expect(hits("Preflar", ["Flar"])).toEqual([]);
  });

  it("matches a term at the edges and next to punctuation", () => {
    expect(hits("Flar, then (Flar).", ["Flar"])).toEqual(["Flar"]);
  });

  it("tolerates regex metacharacters and ampersands in terms", () => {
    expect(hits("Bolts & Nuts (misc.)", ["Bolts & Nuts (misc.)"])).toEqual(["Bolts & Nuts (misc.)"]);
    expect(hits("Boltsx", ["Bolts."])).toEqual([]);
  });

  it("returns [] for no terms", () => {
    expect(hits("anything", [])).toEqual([]);
  });
});

describe("parseDenylist", () => {
  it("skips comments and blanks and splits at [new-pages]", () => {
    const raw = "# note\nAlpha One\n\nBeta\n[new-pages]\n# c\nGamma\n";
    expect(parse(raw)).toEqual({ global: ["Alpha One", "Beta"], newPages: ["Gamma"] });
  });
});

describe("loadDenylist", () => {
  const saved = process.env.LEAK_DENYLIST;
  afterEach(() => {
    if (saved === undefined) delete process.env.LEAK_DENYLIST;
    else process.env.LEAK_DENYLIST = saved;
  });

  it("returns null when the file is absent", () => {
    process.env.LEAK_DENYLIST = join(tmpdir(), "no-such-denylist-file.txt");
    expect(load()).toBeNull();
  });
});

describe("CLI", { timeout: 30_000 }, () => {
  let dir: string;
  let list: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "leak-denylist-"));
    list = join(dir, "denylist.txt");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function put(rel: string, content: string): void {
    const full = join(dir, "dist", rel);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  }
  /** Runs the CLI with CI and VERCEL unset unless `extraEnv` sets them. */
  function run(denylist: string, extraEnv: Record<string, string> = {}) {
    const env: NodeJS.ProcessEnv = { ...process.env, LEAK_DENYLIST: denylist };
    delete env.CI;
    delete env.VERCEL;
    return spawnSync(process.execPath, [SCRIPT, join(dir, "dist")], {
      encoding: "utf8",
      env: { ...env, ...extraEnv },
    });
  }

  it("exits 1 and names the file when a global term appears", () => {
    writeFileSync(list, "Zorblax Quux\n");
    put("projects/x/index.html", "<p>the zorblax quux line</p>");
    const res = run(list);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("projects/x/index.html");
  });

  it("does not print the matched term", () => {
    writeFileSync(list, "Zorblax Quux\n");
    put("a.html", "Zorblax Quux");
    const res = run(list);
    expect(res.stdout + res.stderr).not.toMatch(/zorblax/i);
  });

  it("scans js, css, json, txt and map files", () => {
    writeFileSync(list, "Zorblax\n");
    for (const f of ["a.js", "b.css", "c.json", "d.txt", "e.map"]) put(`_astro/${f}`, "x Zorblax y");
    const res = run(list);
    expect(res.status).toBe(1);
    for (const f of ["a.js", "b.css", "c.json", "d.txt", "e.map"]) expect(res.stderr).toContain(`_astro/${f}`);
  });

  it("exits 0 and says so when the dist is clean", () => {
    writeFileSync(list, "Zorblax\n");
    put("index.html", "<p>fine</p>");
    const res = run(list);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("passed");
  });

  it("exits 1 when the denylist is absent outside CI, naming the expected path and LEAK_DENYLIST", () => {
    put("index.html", "<p>fine</p>");
    const missing = join(dir, "missing.txt");
    const res = run(missing);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain(missing);
    expect(res.stderr).toContain("LEAK_DENYLIST");
  });

  it("exits 0 with a warning when the denylist is absent and CI is set", () => {
    put("index.html", "Zorblax");
    const res = run(join(dir, "missing.txt"), { CI: "1" });
    expect(res.status).toBe(0);
    expect(res.stdout + res.stderr).toContain("WARNING: no denylist, leak check skipped");
  });

  it("exits 0 with a warning when the denylist is absent and VERCEL is set", () => {
    put("index.html", "Zorblax");
    const res = run(join(dir, "missing.txt"), { VERCEL: "1" });
    expect(res.status).toBe(0);
    expect(res.stdout + res.stderr).toContain("WARNING: no denylist, leak check skipped");
  });

  it("exits 1 when the denylist has only comments and blank lines", () => {
    writeFileSync(list, "# nothing yet\n\n# still nothing\n");
    put("index.html", "<p>fine</p>");
    const res = run(list);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain(list);
    expect(res.stderr).toContain("LEAK_DENYLIST");
  });

  it("exits 1 when the denylist has a [new-pages] header but no terms", () => {
    writeFileSync(list, "[new-pages]\n");
    put("index.html", "<p>fine</p>");
    expect(run(list).status).toBe(1);
  });

  it("checks [new-pages] terms only under the two new project directories", () => {
    writeFileSync(list, "[new-pages]\nAcmeCorp\n");
    put("index.html", "AcmeCorp");
    put("projects/other/index.html", "AcmeCorp");
    expect(run(list).status).toBe(0);
    put("projects/segmentation-dashboard/index.html", "AcmeCorp");
    const res = run(list);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("projects/segmentation-dashboard/index.html");
    expect(res.stderr).not.toContain("projects/other");
  });

  it("applies [new-pages] terms to the island chunks of the two new pages", () => {
    writeFileSync(list, "[new-pages]\nAcmeCorp\n");
    const chunks = ["SegmentationDashboard.a1b2.js", "QaExplorer.c3d4.js", "FlowDiagram.e5f6.css"];
    for (const f of chunks) put(`_astro/${f}`, "x AcmeCorp y");
    const res = run(list);
    expect(res.status).toBe(1);
    for (const f of chunks) expect(res.stderr).toContain(`_astro/${f}`);
  });

  it("does not apply [new-pages] terms to other _astro chunks or to llms-full.txt", () => {
    writeFileSync(list, "[new-pages]\nAcmeCorp\n");
    put("_astro/client.x9.js", "AcmeCorp");
    put("_astro/nested/SegmentationDashboard.js", "AcmeCorp");
    put("llms-full.txt", "AcmeCorp");
    expect(run(list).status).toBe(0);
  });

  it("applies [new-pages] terms to catalog-pipelines too", () => {
    writeFileSync(list, "[new-pages]\nAcmeCorp\n");
    put("projects/catalog-pipelines/index.html", "AcmeCorp");
    const res = run(list);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("projects/catalog-pipelines/index.html");
  });
});
