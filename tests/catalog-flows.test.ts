import { describe, expect, it } from "vitest";
import { COPY_FLOW, DISCOVERY_DETAILED, DISCOVERY_HIGH, type FlowNode, type FlowRow } from "../src/data/catalog/flows";
import { copyViolations } from "../scripts/copy-rules.mjs";

const FLOWS: [string, FlowRow[]][] = [
  ["COPY_FLOW", COPY_FLOW],
  ["DISCOVERY_HIGH", DISCOVERY_HIGH],
  ["DISCOVERY_DETAILED", DISCOVERY_DETAILED],
];

const nodesOf = (rows: FlowRow[]): FlowNode[] => rows.flatMap((r) => r.nodes);
const textOf = (rows: FlowRow[]): string[] =>
  rows.flatMap((r) => [
    r.label,
    ...r.nodes.flatMap((n) => [n.badge, n.title, ...n.bullets, ...(n.gate ? [n.gate.pass, n.gate.fail] : [])]),
  ]);

/** Dropped claims and banned verbs; none may appear in any flow sentence. */
const BANNED = /\b(wrote|coded)\b|2\.5 minutes|pass rate|embedding|noisiest|strictest/i;

describe.each(FLOWS)("%s", (_name, rows) => {
  it("gives every node a non-empty title and at least one non-empty bullet", () => {
    for (const n of nodesOf(rows)) {
      expect(n.title.trim()).not.toBe("");
      expect(n.bullets.length).toBeGreaterThan(0);
      for (const b of n.bullets) expect(b.trim()).not.toBe("");
    }
  });

  it("lists nodes in step order: badge numbers run 1..N across rows", () => {
    const numbers = nodesOf(rows).map((n) => Number(/^(\d+)\b/.exec(n.badge)?.[1]));
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });

  it("contains no dropped claim or banned verb", () => {
    for (const t of textOf(rows)) expect(t).not.toMatch(BANNED);
  });

  it("passes the site's rendered-copy rules, including the production ban", () => {
    for (const t of textOf(rows)) expect(copyViolations(t, { rendered: true, production: true })).toEqual([]);
  });

  it("alternates row direction like the snake layout", () => {
    expect(rows.map((r) => r.direction)).toEqual(rows.map((_, i) => (i % 2 === 0 ? "ltr" : "rtl")));
  });
});

describe("COPY_FLOW", () => {
  it("has 12 steps in 4 rows, with the first row faded as upstream preparation", () => {
    expect(COPY_FLOW).toHaveLength(4);
    expect(nodesOf(COPY_FLOW)).toHaveLength(12);
    expect(COPY_FLOW.map((r) => r.faded ?? false)).toEqual([true, false, false, false]);
  });
  it("puts the pass/fail gate on the scoring step only", () => {
    const gated = nodesOf(COPY_FLOW).filter((n) => n.gate);
    expect(gated).toHaveLength(1);
    expect(gated[0].title).toMatch(/Score the Drafts/);
    expect(gated[0].bullets.join(" ")).toMatch(/copy-quality rubric/);
  });
});

describe("DISCOVERY_HIGH and DISCOVERY_DETAILED", () => {
  it("have 8 and 12 steps", () => {
    expect(nodesOf(DISCOVERY_HIGH)).toHaveLength(8);
    expect(nodesOf(DISCOVERY_DETAILED)).toHaveLength(12);
  });
  it("describe the cross-family search as an Elasticsearch search over a catalog index", () => {
    const search = nodesOf(DISCOVERY_DETAILED).find((n) => n.title === "Cross-Family Search");
    expect(search?.bullets.join(" ")).toMatch(/Elasticsearch search over a catalog index/);
  });
  it("keeps the per-role confidence floor without saying which role is noisiest", () => {
    const validate = nodesOf(DISCOVERY_DETAILED).find((n) => n.title === "Confidence and Priority");
    const text = validate?.bullets.join(" ") ?? "";
    expect(text).toMatch(/minimum confidence/);
    expect(text).not.toMatch(/strictest floor for the noisiest role|noisiest|strictest/i);
  });
});
