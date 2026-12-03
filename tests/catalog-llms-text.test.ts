import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";
import { COPY_FLOW, DISCOVERY_DETAILED, DISCOVERY_HIGH, FLOW_LABELS, type FlowRow } from "../src/data/catalog/flows";
import { QA_FAMILIES } from "../src/data/catalog/qaDataset";
import { catalogLlmsAppendix, flowText, qaSummaryText } from "../src/lib/catalog/llmsText";
import { familyRollup, summary } from "../src/lib/catalog/qaStats";

const ROWS: FlowRow[] = [
  {
    label: "First row",
    direction: "ltr",
    faded: true,
    nodes: [
      { badge: "1 Input", title: "Source", kind: "input", bullets: ["Reads A", "Reads B"] },
      { badge: "2 Check", title: "Score", kind: "check", tag: "LLM", bullets: ["Scores it"], gate: { pass: "Go on", fail: "Go back" } },
    ],
  },
  { label: "Second row", direction: "rtl", nodes: [{ badge: "3 Output", title: "Done", kind: "output", bullets: ["Ships"] }] },
];

describe("flowText", () => {
  it("renders the title, then each row label and each step's badge, title, bullets and gate in step order", () => {
    expect(flowText("Example flow", ROWS)).toBe(
      [
        "#### Example flow",
        "",
        "First row (upstream preparation):",
        "",
        "- 1 Input: Source",
        "  - Reads A",
        "  - Reads B",
        "- 2 Check: Score (LLM)",
        "  - Scores it",
        "  - Pass: Go on",
        "  - Fail: Go back",
        "",
        "Second row:",
        "",
        "- 3 Output: Done",
        "  - Ships",
      ].join("\n"),
    );
  });

  it.each([
    ["COPY_FLOW", COPY_FLOW],
    ["DISCOVERY_HIGH", DISCOVERY_HIGH],
    ["DISCOVERY_DETAILED", DISCOVERY_DETAILED],
  ] as const)("carries every row, step, bullet and gate of %s from the data, in order", (_name, rows) => {
    const text = flowText("T", rows);
    let cursor = 0;
    const expectNext = (line: string) => {
      const at = text.indexOf(line, cursor);
      expect(at, line).toBeGreaterThanOrEqual(cursor);
      cursor = at + line.length;
    };
    for (const row of rows) {
      expectNext(`\n${row.label}`);
      for (const node of row.nodes) {
        expectNext(`\n- ${node.badge}: ${node.title}`);
        for (const bullet of node.bullets) expectNext(`\n  - ${bullet}`);
        if (node.gate) {
          expectNext(`\n  - Pass: ${node.gate.pass}`);
          expectNext(`\n  - Fail: ${node.gate.fail}`);
        }
      }
    }
  });
});

describe("qaSummaryText", () => {
  const text = qaSummaryText(QA_FAMILIES);

  it("is labelled synthetic in its heading and its first line", () => {
    expect(text.startsWith("### QA view summary (synthetic data)\n\nSynthetic data. Invented families, presentations and attributes.")).toBe(true);
  });

  it("states the overall counts from summary()", () => {
    const t = summary(QA_FAMILIES);
    expect(text).toContain(
      `All families: ${t.presentations} presentations, ${t.candidates} candidate attributes, ${t.kept} kept, ${t.excluded} excluded, ${t.keptStablePct}% kept and stable (4/5+).`,
    );
  });

  it("has one rollup row per family, formatted as the view formats it", () => {
    expect(text).toContain("Leadership summary by family (synthetic):\n\n| Family | Presentations | Avg kept attrs | Kept and stable (4/5+) | Excluded |\n");
    for (const family of QA_FAMILIES) {
      const r = familyRollup(family);
      expect(text).toContain(`\n| ${family.name} | ${r.presentations} | ${r.avgKept.toFixed(1)} | ${r.keptStablePct}% | ${r.excluded} |`);
    }
  });
});

describe("catalogLlmsAppendix", () => {
  const text = catalogLlmsAppendix();

  it("holds the three diagrams under the page's own labels, then the QA summary", () => {
    const at = [
      text.indexOf("### Process diagrams as text"),
      text.indexOf(`#### ${FLOW_LABELS.copy}\n`),
      text.indexOf(`#### ${FLOW_LABELS.discoveryHigh}\n`),
      text.indexOf(`#### ${FLOW_LABELS.discoveryDetailed}\n`),
      text.indexOf("### QA view summary (synthetic data)"),
    ];
    expect(at.every((i) => i > -1)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("passes the site's rendered-copy rules, including the production ban", () => {
    expect(copyViolations(text, { rendered: true, production: true })).toEqual([]);
  });
});
