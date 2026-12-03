// Plain-text versions of the catalog case study's diagrams and QA summary for /llms-full.txt, rendered
// from the same data the page draws, so the text cannot drift from the page.
import { COPY_FLOW, DISCOVERY_DETAILED, DISCOVERY_HIGH, FADED_ROW_NOTE, FLOW_LABELS, type FlowNode, type FlowRow } from "../../data/catalog/flows";
import { QA_FAMILIES } from "../../data/catalog/qaDataset";
import { QA_SYNTHETIC_NOTE, ROLLUP_CAPTION, ROLLUP_HEADERS, familyRollup, summary, type QaFamily } from "./qaStats";

function nodeLines(node: FlowNode): string[] {
  const lines = [`- ${node.badge}: ${node.title}${node.tag ? ` (${node.tag})` : ""}`, ...node.bullets.map((b) => `  - ${b}`)];
  if (node.gate) lines.push(`  - Pass: ${node.gate.pass}`, `  - Fail: ${node.gate.fail}`);
  return lines;
}

/**
 * One process diagram as Markdown: a heading, then each row's label and its steps in step order.
 * @param title The diagram's label on the page.
 * @param rows The diagram's rows, as drawn by FlowDiagram.
 * @returns Markdown with no trailing newline.
 */
export function flowText(title: string, rows: FlowRow[]): string {
  const blocks = rows.map((row) =>
    [`${row.label}${row.faded ? ` ${FADED_ROW_NOTE}` : ""}:`, "", ...row.nodes.flatMap(nodeLines)].join("\n"),
  );
  return [`#### ${title}`, ...blocks].join("\n\n");
}

/**
 * The QA view's headline counts and its leadership roll-up table, labelled synthetic.
 * @param families The (synthetic) QA families.
 * @returns Markdown with no trailing newline.
 */
export function qaSummaryText(families: QaFamily[]): string {
  const t = summary(families);
  const rows = families.map((family) => {
    const r = familyRollup(family);
    return `| ${family.name} | ${r.presentations} | ${r.avgKept.toFixed(1)} | ${r.keptStablePct}% | ${r.excluded} |`;
  });
  return [
    "### QA view summary (synthetic data)",
    "",
    `Synthetic data. ${QA_SYNTHETIC_NOTE}`,
    "",
    `All families: ${t.presentations} presentations, ${t.candidates} candidate attributes, ${t.kept} kept, ${t.excluded} excluded, ${t.keptStablePct}% kept and stable (4/5+).`,
    "",
    `${ROLLUP_CAPTION}:`,
    "",
    `| ${ROLLUP_HEADERS.join(" | ")} |`,
    `|${ROLLUP_HEADERS.map(() => "---").join("|")}|`,
    ...rows,
  ].join("\n");
}

/** The catalog case study's appendix in /llms-full.txt: the three diagrams, then the QA summary. */
export function catalogLlmsAppendix(): string {
  return [
    "### Process diagrams as text",
    flowText(FLOW_LABELS.copy, COPY_FLOW),
    flowText(FLOW_LABELS.discoveryHigh, DISCOVERY_HIGH),
    flowText(FLOW_LABELS.discoveryDetailed, DISCOVERY_DETAILED),
    qaSummaryText(QA_FAMILIES),
  ].join("\n\n");
}
