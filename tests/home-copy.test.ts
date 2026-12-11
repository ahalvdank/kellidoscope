import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";

// The home page's structure (v5): hero and scope bar, a track record of <details> rows in two groups, two-column
// operating principles, four case-study cards in two labeled pairs, three product tiles and a bare contact block.

const home = readFileSync("content/copy-home.md", "utf8");

/** The frontmatter lines from `key:` up to the next top-level key. */
function block(key: string): string {
  const match = home.match(new RegExp(`^${key}:\\n(?:(?: .*)?\\n)+`, "m"));
  if (!match) throw new Error(`copy-home.md has no top-level "${key}" key`);
  return match[0];
}

// The hero per the v5 "Operating & AI leader" spec (2026-12-09). A change here is a deliberate copy decision.
const HERO = `hero:
  headline: Operating & AI leader. From business case to adoption.
  subhead: Most initiatives stall between executive economics and technical execution. Across enterprise operations and venture investing, I own that handoff—guiding teams and pairing commercial judgment with hands-on AI depth so what gets built holds up in practice.
  credentials:
    - text: Georgia Tech ChemE
      logo: /logos/georgia-tech.svg
      note: ChemE
    - text: Ex-ExxonMobil
      logo: /logos/exxonmobil.svg
      note: 2018–23
    - text: Ex-McMaster-Carr
      logo: /logos/mcmaster-carr.svg
      note: 2023–26
    - text: Kellogg MBA '26
      logo: /logos/kellogg.png
      logoDark: /logos/kellogg-white.png
      note: MBA '26
  cta:
    label: See track record & work ↓
    href: /#leadership
  secondaryCta:
    label: View Résumé
    href: resumePath
`;

const CATALOG = "/projects/catalog-pipelines";
const SEGMENTATION = "/projects/segmentation-dashboard";

/** One list item of a block, from its `- <key>: <value>` line to the next item. */
function item(blockText: string, marker: string): string {
  const start = blockText.indexOf(marker);
  if (start === -1) throw new Error(`no "${marker}"`);
  // The next item at the same indent: nested lists are indented further, so they do not match.
  const next = blockText.indexOf(`\n${marker.slice(0, marker.indexOf("- ") + 2)}`, start + marker.length);
  return blockText.slice(start, next === -1 ? undefined : next + 1);
}

describe("home page structure", () => {
  it("carries the agreed page title", () => {
    expect(home).toContain("title: Andrew Kell | Operating & AI Leader\n");
  });

  it("carries the agreed hero", () => {
    expect(block("hero")).toBe(HERO);
  });

  it("has a three-column scope bar with leadership, rollout and governance results", () => {
    const scope = block("scope");
    expect([...scope.matchAll(/^ {4}- heading: (.*)$/gm)].map((m) => m[1])).toEqual(["Team & operating leadership", "0→1 AI rollout & adoption", "Hands-on evals & governance"]);
    expect(scope).toContain("**8-person team**");
    expect(scope).toContain("**43 → 57**");
    expect(scope).toContain("**0.96 recall@10** on a 30-question eval");
  });

  it("shows four case-study cards in two labeled pairs, each with a metric, a status and one Read case study link", () => {
    const work = block("work");
    expect([...work.matchAll(/^ {4}- heading: (.*)$/gm)].map((m) => m[1])).toEqual(["Organizational rollouts & adoption", "Evaluation harnesses & AI governance"]);
    expect([...work.matchAll(/^ {8}- name: (.*)$/gm)].map((m) => m[1])).toEqual([
      "Catalog AI transformation",
      "VC deal-diligence platform",
      "10-K / 10-Q research knowledge base",
      "AI governance sandbox",
    ]);
    for (const key of ["metric", "status", "summary"]) {
      expect(work.match(new RegExp(`^ {10}${key}:`, "gm")), key).toHaveLength(4);
    }
    expect(work.match(/- label: Read case study\n/g)).toHaveLength(4);
    // Only the knowledge base carries a second, quiet link.
    expect(work.match(/^ {12}- label: /gm)).toHaveLength(5);
    expect(item(work, "        - name: 10-K / 10-Q research knowledge base")).toContain("- label: Live query traces\n              href: /demos/10k-kb\n");
    expect(work).not.toContain("schematic:");
  });

  it("states each card in one sentence", () => {
    const summaries = [...block("work").matchAll(/^ {10}summary: "?(.*?)"?$/gm)].map((m) => m[1]);
    for (const summary of summaries) expect(summary.split(/(?<=[a-z0-9)%]\.)\s+(?=[A-Z])/).length, summary).toBe(1);
  });

  it("credits the launch-time result to the product-development system, not to the two catalog pipelines", () => {
    const card = item(block("work"), "        - name: Catalog AI transformation");
    expect(card).toContain("I led the 8-person team whose agentic product-development system cut new-product launch time 40–60% across 10 pilots");
    expect(card).toContain("metric: ~75% less copy effort\n");
    expect(card).not.toMatch(/metric:.*40/);
    expect(card).toContain(`- label: Read case study\n              href: ${CATALOG}\n`);
  });

  it("names the 10-K evals with the sample they were measured on", () => {
    const card = item(block("work"), "        - name: 10-K / 10-Q research knowledge base");
    expect(card).toContain("on a public 61-filing sample, scored 0.96 recall@10, with 101 of 126 answer sentences supported by their citations and 42 of 50 extracted claims fully correct");
    expect(card).not.toMatch(/daily use|production/i);
  });

  it("groups the track record into operating and investing, tagging how each role was held", () => {
    const roles = [...block("leadership").matchAll(/^ {8}- org: (.*)\n {10}dates: .*\n {10}track: (.*)$/gm)];
    expect(roles.map((m) => [m[1], m[2]])).toEqual([
      ["McMaster-Carr", "Full-Time Operating"],
      ["ExxonMobil", "Full-Time Operating"],
      ["Beckett Industries", "Part-Time Investing"],
      ["MBA investing internships", "MBA Investing"],
    ]);
    expect([...block("leadership").matchAll(/^ {4}- heading: (.*)$/gm)].map((m) => m[1])).toEqual(["Operating & product leadership", "Investing & advisory"]);
  });

  it("dates every McMaster-Carr and ExxonMobil role", () => {
    const leadership = block("leadership");
    for (const [title, dates] of [
      ["Research & Strategy Manager", "Aug 2025 – Aug 2026"],
      ["Product Development Manager", "Sep 2024 – Aug 2025"],
      ["FP&A Project Manager", "Mar 2023 – May 2024"],
      ["Commercial Scheduler, North America Ethane & Ethylene", "Aug 2022 – Mar 2023"],
      ["Strategic Business Analyst, Gulf Coast Growth Ventures (ExxonMobil–SABIC JV)", "Oct 2020 – Aug 2022"],
      ["Process Engineer", "Dec 2018 – Oct 2020"],
    ]) {
      expect(leadership).toContain(`- title: ${title}\n              dates: ${dates}\n`);
    }
  });

  it("gives every McMaster-Carr and ExxonMobil role at least one bullet", () => {
    const leadership = block("leadership");
    for (const org of ["McMaster-Carr", "ExxonMobil"]) {
      const roles = item(leadership, `        - org: ${org}`).split(/\n {12}- title: /).slice(1);
      expect(roles.length, org).toBe(3);
      for (const role of roles) expect(role, role.split("\n")[0]).toMatch(/\n {14}bullets:\n {16}- /);
    }
  });

  it("states the ExxonMobil scheduling scope and month-end close (facts XM12a, XM12b)", () => {
    const exxon = item(block("leadership"), "        - org: ExxonMobil");
    expect(exxon).toContain("ethane feedstock (340+ kb/d) and ethylene output (~6.2M MT/yr against 7.2M MT/yr of capacity)");
    expect(exxon).toContain("(Baytown, Corpus Christi/GCGV, Baton Rouge and Beaumont)");
    expect(exxon).toContain("resolving pipeline imbalances, exchange statements and cavern inventory variances");
  });

  it("links the segmentation dashboard under McMaster-Carr and the VC platform under Beckett, and nothing else", () => {
    const leadership = block("leadership");
    expect(leadership.match(/^ {10}artifact:/gm)).toHaveLength(2);
    expect(item(leadership, "        - org: McMaster-Carr")).toContain(`href: ${SEGMENTATION}/#dashboard\n`);
    expect(item(leadership, "        - org: Beckett Industries")).toContain("href: /projects/vc-diligence\n");
    expect(leadership).not.toContain(CATALOG);
  });

  it("keeps the Beckett deal counts and dollar figures off the site", () => {
    expect(copyViolations(block("leadership"), { rendered: true, employer: true })).toEqual([]);
  });

  it("states four operating and four AI-governance principles, with no How I build sidebar", () => {
    const principles = block("principles");
    expect([...principles.matchAll(/^ {4}- heading: (.*)$/gm)].map((m) => m[1])).toEqual(["Operating & leadership", "AI & technical governance"]);
    expect(principles.match(/^ {8}- title: /gm)).toHaveLength(8);
    expect(home).not.toMatch(/^howIBuild:/m);
  });

  it("the contact block is the heading, the links and one logistics line, with no role menu", () => {
    expect(block("contact")).toBe("contact:\n  heading: Let's talk\n  note: Chicago, IL · relocating to Atlanta in early 2027 · open to remote.\n");
  });

  it("the portfolio manager case study states its five layers, its graduation ladder and its planned work", () => {
    const study = readFileSync("content/copy-portfolio-manager.md", "utf8");
    for (const layer of ["1 · Evidence & state store", "2 · Regime & risk context", "3 · Quantitative screening & veto", "4 · Governed specialist committee", "5 · Portfolio, tax & human gate"]) {
      expect(study).toContain(`- title: ${layer}\n`);
    }
    for (const stage of ["0 · Offline research", "1 · Shadow, logged", "2 · Advisory or veto", "3 · Live, gated"]) expect(study).toContain(`| ${stage} |`);
    expect(study).toContain("### Planned next (not yet built)");
    expect(study).toContain("not as 5-day price predictors");
    expect(study).toContain("Shadow; runs weekly, verdicts recorded");
    expect(study).toContain("Live, exit urgency only");
    expect(study).not.toMatch(/catboost|0 logged runs/i);
    expect(study).toContain("## The regime encoder");
  });

  it("the case study keeps the status next to the work: retrains not promoted, harvesting not switched on", () => {
    const study = readFileSync("content/copy-portfolio-manager.md", "utf8");
    expect(study).toContain("Three retrain runs failed them");
    expect(study).toContain("loss-harvesting scanner is built but not yet switched on");
    expect(study).toContain("Automated pipeline recommendations arrive in Telegram as a read-only report with no Execute button.");
  });

  it("the selected-work cards pass the home page's copy rules and never name the employer", () => {
    const work = block("work");
    expect(copyViolations(work, { rendered: true, production: true })).toEqual([]);
    expect(work).not.toMatch(/McMaster/i);
  });

  it("the whole home copy passes the rendered rules, with the employer named only in the track record", () => {
    expect(copyViolations(home, { rendered: true, production: true, employer: true })).toEqual([]);
  });
});
