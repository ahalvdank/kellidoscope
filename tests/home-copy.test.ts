import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";

// The home page's structure: four flagship cards under Selected work, a background timeline that
// separates full-time operating roles from MBA-era investing roles, and the operating principles.

const home = readFileSync("content/copy-home.md", "utf8");

/** The frontmatter lines from `key:` up to the next top-level key. */
function block(key: string): string {
  const match = home.match(new RegExp(`^${key}:\\n(?:(?: .*)?\\n)+`, "m"));
  if (!match) throw new Error(`copy-home.md has no top-level "${key}" key`);
  return match[0];
}

// The hero per the 2026-12-03 v4 spec ("Fusion B"), after Andrew asked for a humanizer pass. A change here is a deliberate copy decision.
const HERO = `hero:
  headline: Engineer. Operator. Investor. Built to own the whole stack.
  subhead: Most initiatives stall between the executives who own the economics and the engineers who build the systems. I work across both. I look for failure modes early, translate between strategy and the details, and use AI to ship grounded solutions much faster.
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
    label: Inspect 10-K Query Traces
    href: /demos/10k-kb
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
    expect(home).toContain("title: Andrew Kell | Strategy Through Applied AI\n");
  });

  it("carries the agreed hero", () => {
    expect(block("hero")).toBe(HERO);
  });

  it("shows four selected-work cards in order, each with a metric and a status and no diagram", () => {
    const flagships = block("flagships");
    expect([...flagships.matchAll(/^ {2}- name: (.*)$/gm)].map((m) => m[1])).toEqual([
      "10-K / 10-Q research knowledge base",
      "VC deal-diligence platform",
      "Catalog content pipelines",
      "Portfolio manager",
    ]);
    for (const key of ["metric", "status", "summary"]) {
      expect(flagships.match(new RegExp(`^ {4}${key}:`, "gm")), key).toHaveLength(4);
    }
    expect(flagships).not.toContain("schematic:");
  });

  it("has no separate Enterprise work band", () => {
    expect(home).not.toMatch(/^moreWork:|Enterprise work/m);
  });

  it("credits the launch-time result to the product-development system, not to the two catalog pipelines", () => {
    const card = item(block("flagships"), "  - name: Catalog content pipelines");
    expect(card).toContain("one part of an agentic product-development system, built by the 8-person team I led, that cut new-product launch time 40–60% across 10 pilots");
    expect(card).toContain("metric: ~75% less copy effort\n");
    expect(card).not.toMatch(/metric:.*40/);
    expect(card).toContain(`- label: See the pipelines\n        href: ${CATALOG}\n`);
  });

  it("tags full-time operating roles, MBA internships and the part-time fund role apart", () => {
    const roles = [...block("background").matchAll(/^ {4}- org: (.*)\n(?: {6}.*\n)*? {6}track: (.*)$/gm)];
    expect(roles.map((m) => [m[1], m[2]])).toEqual([
      ["Tyree & D'Angelo Partners", "MBA Investing"],
      ["Beckett Industries", "Part-Time Investing"],
      ["Impact Engine", "MBA Investing"],
      ["McMaster-Carr", "Full-Time Operating"],
      ["ExxonMobil", "Full-Time Operating"],
    ]);
  });

  it("links only the segmentation dashboard from the background, under McMaster-Carr", () => {
    const background = block("background");
    expect(background.match(/^ {6}artifact:/gm)).toHaveLength(1);
    expect(item(background, "    - org: McMaster-Carr")).toContain(`href: ${SEGMENTATION}/#dashboard\n`);
    expect(background).not.toContain(CATALOG);
    expect(background).not.toContain("/projects/vc-diligence");
  });

  it("shows the custom regime transformer, drops the retired CatBoost, and says the committee runs in shadow mode", () => {
    const card = item(block("flagships"), "  - name: Portfolio manager");
    expect(card).toContain("custom transformer regime autoencoder");
    expect(card).toContain("shadow-mode agent committee");
    const study = readFileSync("content/copy-portfolio-manager.md", "utf8");
    expect(study).toContain(
      "nodes: [LightGBM / XGBoost, Random forest / ElasticNet, Custom transformer autoencoder, Hidden Markov regimes, LSTM volatility forecaster]\n",
    );
    expect(study).toContain("60-day windows of 15 market features");
    expect(study).toContain("Specialist agent committee (shadow mode)");
    expect(`${card}${study}`).not.toMatch(/catboost/i);
    expect(study).toContain("## The regime encoder");
  });

  it("the case study keeps the status next to the work: retrains not promoted, harvesting not switched on", () => {
    const study = readFileSync("content/copy-portfolio-manager.md", "utf8");
    expect(study).toContain("Three retrain runs failed them");
    expect(study).toContain("loss-harvesting scanner is built but not yet switched on");
    expect(study).toContain("Automated pipeline recommendations arrive in Telegram as a read-only report with no Execute button.");
  });

  it("the segmentation artifact names the original's audience, says the data is synthetic and what a visitor can do", () => {
    const role = item(block("background"), "    - org: McMaster-Carr");
    expect(role).toContain(
      'summary: "A self-serve dashboard I built in Tableau, used by FP&A, senior leadership, customer service and marketing. The version here runs on synthetic data and drills from the whole US down to a county, opens an industry to its companies and ranks top and bottom performers."',
    );
    expect(role).toContain('label: "Interactive artifact: Customer segmentation dashboard (synthetic data)"');
    expect(role).not.toMatch(/early stage|one view|some marketing|rebuil/i);
  });

  it("states three operating principles", () => {
    expect(block("howIBuild").match(/^ {6}- title: /gm)).toHaveLength(3);
    expect(block("howIBuild")).not.toContain("Strong hypotheses, zero ego");
  });

  it("the selected-work cards pass the home page's copy rules and never name the employer", () => {
    const flagships = block("flagships");
    expect(copyViolations(flagships, { rendered: true, production: true })).toEqual([]);
    expect(flagships).not.toMatch(/McMaster/i);
  });
});
