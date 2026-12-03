import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";

// The home page's "Enterprise work" band and the McMaster role's "See the work" links point at the two
// McMaster case studies, without changing the hero or the three flagship systems' content.

const home = readFileSync("content/copy-home.md", "utf8");

/** The frontmatter lines from `key:` up to the next top-level key. */
function block(key: string): string {
  const match = home.match(new RegExp(`^${key}:\\n(?:(?: .*)?\\n)+`, "m"));
  if (!match) throw new Error(`copy-home.md has no top-level "${key}" key`);
  return match[0];
}

// The hero as it stands (subhead reworded 2026-12-02 on Andrew's request). The band must not change it.
const HERO = `hero:
  eyebrow: Auditable AI decision systems
  headline: I architect and ship auditable AI systems for high-stakes decisions.
  subhead: Enterprise operator working across AI transformation, analytics and venture diligence, from a bitemporal SEC-filings knowledge graph to a venture fund's standard diligence workflow.
  credentials:
    - Kellogg MBA '26
    - Ex-McMaster-Carr (Research & Strategy Manager)
    - Ex-ExxonMobil
    - Georgia Tech ChemE
  cta:
    label: Inspect 10-K Query Traces
    href: /demos/10k-kb
  secondaryCta:
    label: View Résumé
    href: resumePath
`;

const CATALOG = "/projects/catalog-pipelines";
const SEGMENTATION = "/projects/segmentation-dashboard";

describe("home page entry for the McMaster case studies", () => {
  it("leaves the hero block unchanged", () => {
    expect(block("hero")).toBe(HERO);
  });

  it("keeps exactly three flagship systems, none of them a McMaster case study", () => {
    const flagships = block("flagships");
    expect(flagships.match(/^ {2}- name: /gm)).toHaveLength(3);
    expect(flagships).not.toContain(CATALOG);
    expect(flagships).not.toContain(SEGMENTATION);
  });

  it("each flagship's case-study link has its own label, and no home link says just \"Case study\"", () => {
    const flagships = block("flagships");
    expect(flagships).toContain("- label: How the knowledge base works\n        href: /projects/10k-kb\n");
    expect(flagships).toContain("- label: How the diligence platform works\n        href: /projects/vc-diligence\n");
    expect(flagships).toContain("- label: How the portfolio manager works\n        href: /projects/portfolio-manager\n");
    expect(home).not.toMatch(/label: Case study\b/);
  });

  it("places the Enterprise work band between the flagships and the background", () => {
    expect(home.indexOf("\nflagships:")).toBeLessThan(home.indexOf("\nmoreWork:"));
    expect(home.indexOf("\nmoreWork:")).toBeLessThan(home.indexOf("\nbackground:"));
  });

  it("the Enterprise work band has two cards, each with one specific link to its page", () => {
    const band = block("moreWork");
    expect(band).toContain("  heading: Enterprise work\n");
    expect(band.match(/^ {4}- name: /gm)).toHaveLength(2);
    expect(band).toContain(`- name: Catalog content pipelines`);
    expect(band).toContain(`- name: Segmentation dashboard`);
    expect(band).toContain(`- label: See the pipelines\n          href: ${CATALOG}\n`);
    expect(band).toContain(`- label: Try the dashboard\n          href: ${SEGMENTATION}/#dashboard\n`);
  });

  it("the segmentation card names the original's audience and says what the rebuild lets a visitor do", () => {
    const band = block("moreWork");
    expect(band).toContain(
      'summary: "An interactive rebuild, on synthetic data, of a self-serve dashboard I built in Tableau, used by FP&A, senior leadership, customer service and marketing. The rebuild drills from the whole US down to a county, opens an industry to its companies and ranks top and bottom performers."',
    );
    expect(band).not.toMatch(/built in Tableau:/);
    expect(band).not.toMatch(/three-digit ZIP|early stage|one view|some marketing/i);
  });

  it("the Enterprise work band passes the home page's copy rules and never names the employer", () => {
    const band = block("moreWork");
    expect(copyViolations(band, { rendered: true, production: true })).toEqual([]);
    expect(band).not.toMatch(/McMaster/i);
  });

  it("the Fund I role links to the VC diligence case study", () => {
    const background = block("background");
    const role = background.slice(background.indexOf("- org: Early-stage CPG venture fund (Fund I)"), background.indexOf("- org: McMaster-Carr"));
    expect(role).toContain("- label: VC deal-diligence platform\n          href: /projects/vc-diligence\n");
  });

  it("the McMaster role links to both case studies", () => {
    const background = block("background");
    const role = background.slice(background.indexOf("- org: McMaster-Carr"), background.indexOf("- org: ExxonMobil"));
    expect(role).toContain(`- label: Catalog content pipelines\n          href: ${CATALOG}\n`);
    expect(role).toContain(`- label: Segmentation dashboard\n          href: ${SEGMENTATION}\n`);
  });
});
