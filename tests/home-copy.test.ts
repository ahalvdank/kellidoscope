import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";

// The home page's "More work" band and the McMaster role's "See the work" links point at the two
// McMaster case studies, without changing the hero or the three flagship systems.

const home = readFileSync("content/copy-home.md", "utf8");

/** The frontmatter lines from `key:` up to the next top-level key. */
function block(key: string): string {
  const match = home.match(new RegExp(`^${key}:\\n(?:(?: .*)?\\n)+`, "m"));
  if (!match) throw new Error(`copy-home.md has no top-level "${key}" key`);
  return match[0];
}

// The hero as it stood before the band was added (2026-12-02). It must not change.
const HERO = `hero:
  eyebrow: Auditable AI decision systems
  headline: I architect and ship auditable AI systems for high-stakes decisions.
  subhead: Enterprise operator and AI systems builder across analytics, venture diligence and multi-agent engineering, from a bitemporal SEC-filings knowledge graph to a venture fund's standard diligence workflow.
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

  it("places the More work band between the flagships and the background", () => {
    expect(home.indexOf("\nflagships:")).toBeLessThan(home.indexOf("\nmoreWork:"));
    expect(home.indexOf("\nmoreWork:")).toBeLessThan(home.indexOf("\nbackground:"));
  });

  it("the More work band has two cards, each with one Case study link to its page", () => {
    const band = block("moreWork");
    expect(band).toContain("  heading: More work\n");
    expect(band.match(/^ {4}- name: /gm)).toHaveLength(2);
    expect(band).toContain(`- name: Catalog content pipelines`);
    expect(band).toContain(`- name: Segmentation dashboard`);
    expect(band).toContain(`- label: Case study\n          href: ${CATALOG}\n`);
    expect(band).toContain(`- label: Case study\n          href: ${SEGMENTATION}\n`);
  });

  it("the More work band passes the home page's copy rules and never names the employer", () => {
    const band = block("moreWork");
    expect(copyViolations(band, { rendered: true, production: true })).toEqual([]);
    expect(band).not.toMatch(/McMaster/i);
  });

  it("the McMaster role links to both case studies", () => {
    const background = block("background");
    const role = background.slice(background.indexOf("- org: McMaster-Carr"), background.indexOf("- org: ExxonMobil"));
    expect(role).toContain(`- label: Catalog content pipelines\n          href: ${CATALOG}\n`);
    expect(role).toContain(`- label: Segmentation dashboard\n          href: ${SEGMENTATION}\n`);
  });
});
