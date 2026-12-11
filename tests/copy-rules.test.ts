import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { copyViolations, OWN_AND_AGENT_CODE_CLAUSE } from "../scripts/copy-rules.mjs";

// Every public sentence must trace to an agreed fact. These rules catch the known ways copy drifts:
// wrong role wording, scrubbed VC deal data, stale sample numbers, a parity figure, missing
// disclaimers and a missing sentiment-truncation disclosure. The banned patterns live in
// scripts/copy-rules.mjs, which scripts/check-rendered-copy.mjs also runs over the built pages.

const ROOT = join(__dirname, "..");
const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

function walk(dir: string, ext: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = join(dir, entry.name);
    if (entry.isDirectory()) return walk(rel, ext);
    return entry.name.endsWith(ext) ? [relative(ROOT, join(ROOT, rel))] : [];
  });
}

const CONTENT_MD = readdirSync(join(ROOT, "content"))
  .filter((name) => name.endsWith(".md"))
  .map((name) => `content/${name}`);

/** The copy files the site renders. */
const PAGE_COPY = [
  "content/copy-home.md",
  "content/copy-10k-kb.md",
  "content/copy-vc-diligence.md",
  "content/copy-portfolio-manager.md",
  "content/copy-segmentation-dashboard.md",
  "content/copy-catalog-pipelines.md",
  "content/copy-wine-platform.md",
  "content/architecture-matrix.md",
];

const PAGES = [
  "src/pages/index.astro",
  "src/pages/projects/10k-kb.astro",
  "src/pages/projects/vc-diligence.astro",
  "src/pages/projects/portfolio-manager.astro",
  "src/pages/projects/segmentation-dashboard.astro",
  "src/pages/projects/catalog-pipelines.astro",
  "src/pages/projects/wine-platform.astro",
  "src/pages/404.astro",
];

/** Sources that can hold visible copy: pages and components, including the TraceViewer island. */
const ASTRO_SOURCES = [
  ...walk("src/pages", ".astro"),
  ...walk("src/components", ".astro"),
  ...walk("src/components", ".tsx"),
];

/** Everything the global rules apply to. */
const ALL_COPY = [...CONTENT_MD, ...ASTRO_SOURCES];

const VC_ROLE = "designed, directed and approved";
const VC_DISCLAIMER = "All deal data, company names and fund figures omitted.";
const PM_DISCLAIMER = "Personal research project; not investment advice.";
// The wine section per the v4.1 spec (Andrew, 2026-12-04): facts PJ3, PJ3a, PJ3b, PJ3d-g, PJ3i, PJ3j.
const BLIND_TASTING_CARD_SENTENCE =
  "Practice deductive tasting without the cost of frequent in-person blind tastings. You can't smell through a phone, so the game uses visual aroma cues as the nearest stand-in: swirl, nose and sip a simulated glass, fill in the sheet and get a 25-point breakdown.";
const CLASS_TASTING_CARD_SENTENCE =
  "Replaces paper tasting sheets in wine classes. Students calibrate their tasting in real time, answer keys stay on the server, and each sheet is scored point by point at the reveal. Demoed to the program, revised to its requests, dry-run tested, and now used live in every class of a Chicago wine professional program.";
/** The four wine-journal entries' anchors, in order. Statuses may change (a one-line flip), but only to an allowed label. */
const WINE_ANCHORS = ["3d-cellar", "wine-atlas", "map-prints", "sommelier"];
const ALLOWED_STATUSES = ["Live demo", "Live", "Studio live · ordering off", "In development"];
/** Words the wine copy must never use: overclaims, the school's name, plans Andrew keeps private. */
const WINE_BANNED = [/commerce/i, /300[- ]?DPI/i, /\bevaluated\b/i, /source-grounded/i, /guard-?rail/i, /Kendall/i, /National Louis/i, /\bWSET\b/, /\bCMS\b/, /Court of Master/i, /first pilot/i];

describe("copy-rules inputs", () => {
  it("finds every page, every rendered copy file and the components", () => {
    for (const rel of [...PAGE_COPY, ...PAGES]) expect(ALL_COPY).toContain(rel);
    expect(ALL_COPY).toContain("src/components/EvalsLedger.astro");
    expect(ALL_COPY).toContain("src/components/TopBar.astro");
    expect(ALL_COPY).toContain("src/components/TraceViewer.tsx");
  });
});

// Rule ids are listed in scripts/copy-rules.mjs; tests/rendered-copy.test.ts covers each one.
describe("global copy rules", () => {
  it.each(ALL_COPY)("%s", (rel) => {
    expect(copyViolations(read(rel))).toEqual([]);
  });
});

describe("rendered copy rules (sample size, repo statistics)", () => {
  it.each([...PAGE_COPY, ...ASTRO_SOURCES])("%s", (rel) => {
    expect(copyViolations(read(rel), { rendered: true, employer: rel === "content/copy-home.md" })).toEqual([]);
  });
});

describe("the fund is named only in the work history", () => {
  it("the home work history names the employer once, as the résumé does", () => {
    expect(read("content/copy-home.md").match(/beckett[^\n]*/gi)).toEqual(["Beckett Industries"]);
  });

  it("allows only the full employer name, and only where asked to", () => {
    const opts = { rendered: true, employer: true };
    expect(copyViolations("Beckett Industries", opts)).toEqual([]);
    expect(copyViolations("the Beckett platform", opts)).toEqual(["fund-name"]);
    expect(copyViolations("Beckett Industries", { rendered: true })).toEqual(["fund-name"]);
  });

  it("no other page or component source names the fund", () => {
    // Every file under src/ and content/; binary files (images, .DS_Store) hold NUL bytes and are skipped.
    const offending = [...walk("src", ""), ...walk("content", "")].filter((rel) => {
      if (rel === "content/copy-home.md") return false;
      const bytes = readFileSync(join(ROOT, rel));
      return !bytes.includes(0) && /beckett/i.test(bytes.toString("utf8"));
    });
    expect(offending, `these files name the fund: ${offending.join(", ")}`).toEqual([]);
  });
});

describe("sentiment truncation is disclosed where signals are described", () => {
  // Ruling T5 r1 (minor 11): on the 10-K page the disclosure lives in Signals and Known limits
  // only. The matrix and the diagram render on that same page, so they are exempt.
  const EXEMPT = new Set(["content/architecture-matrix.md"]);
  const files = [...PAGE_COPY, ...PAGES, "src/components/EvalsLedger.astro", "src/components/TraceViewer.tsx"];
  it.each(files.filter((rel) => !EXEMPT.has(rel)))("%s", (rel) => {
    const text = read(rel);
    if (/FinBERT|sentiment/i.test(text)) expect(text).toMatch(/truncat/i);
  });

  it("the 10-K copy states the truncation share in both Signals and Known limits", () => {
    const copy = read("content/copy-10k-kb.md");
    const signals = copy.slice(copy.indexOf("## Filing signals"), copy.indexOf("## The public rewrite"));
    const limits = copy.slice(copy.indexOf("## Known limits"));
    expect(signals).toMatch(/747 of the 2,898 chunks/);
    expect(limits).toMatch(/747 of the 2,898 chunks/);
  });

  it("the matrix no longer carries its own truncation footnote", () => {
    expect(read("content/architecture-matrix.md")).not.toMatch(/truncat/i);
  });
});

describe("no 'production' for the 10-K KB or the portfolio manager", () => {
  it.each([
    "content/copy-home.md",
    "content/copy-10k-kb.md",
    "content/copy-portfolio-manager.md",
    "content/copy-segmentation-dashboard.md",
    "content/copy-catalog-pipelines.md",
    "content/copy-wine-platform.md",
    "content/architecture-matrix.md",
    "src/pages/index.astro",
    "src/pages/projects/10k-kb.astro",
    "src/pages/projects/portfolio-manager.astro",
    "src/pages/projects/segmentation-dashboard.astro",
    "src/pages/projects/catalog-pipelines.astro",
    "src/pages/projects/wine-platform.astro",
    "src/components/EvalsLedger.astro",
    "src/components/ProofStrip.astro",
    "src/components/WorkCard.astro",
    "src/components/SystemSchematic.astro",
    "src/components/TelegramApprovalPreview.astro",
    "src/components/PortfolioClip.astro",
  ])("%s", (rel) => {
    expect(copyViolations(read(rel), { production: true })).toEqual([]);
  });
});

describe("role wording", () => {
  it.each(["content/copy-10k-kb.md", "content/copy-portfolio-manager.md", "content/copy-wine-platform.md"])(
    "%s has its own My role with the code clause and no retired boilerplate",
    (rel) => {
      const text = read(rel);
      const role = text.slice(text.indexOf("\n## My role\n"), text.indexOf("\n## ", text.indexOf("\n## My role\n") + 1));
      expect(role).toContain(`${OWN_AND_AGENT_CODE_CLAUSE}.`);
      expect(role).not.toMatch(/engineering team lead|staff engineer|architect, product manager/);
      expect(role.split(/(?<=\.)\s/).length).toBeGreaterThanOrEqual(3);
    },
  );

  it("VC diligence is designed, directed and approved", () => {
    expect(read("content/copy-vc-diligence.md")).toContain(VC_ROLE);
    expect(read("content/copy-vc-diligence.md")).toContain(OWN_AND_AGENT_CODE_CLAUSE);
  });
});

describe("fixed copy", () => {
  it("VC diligence carries its disclaimer", () => {
    expect(read("content/copy-vc-diligence.md")).toContain(VC_DISCLAIMER);
  });

  it("the portfolio manager carries its disclaimer and its status facts", () => {
    const pm = read("content/copy-portfolio-manager.md");
    expect(pm).toContain(PM_DISCLAIMER);
    expect(pm).toContain("AI governance sandbox for high-stakes decisions");
    expect(pm).toContain("decision support for a small personal allocation");
    expect(pm).toContain("protective stop orders are the one automated exception");
    expect(pm).toContain("## What is live and what is gated today");
    expect(pm).not.toContain("trades some live money");
    expect(pm).toContain("The committee runs every Sunday in shadow mode, after the weekly discovery run. Its verdicts are recorded");
    expect(pm).toMatch(/run daily since spring 2025/i);
  });

  it("the wine platform page lists its four parts in order, each with an allowed status, and leads with the demo link", () => {
    const wine = read("content/copy-wine-platform.md");
    const parts = wine.slice(wine.indexOf("parts:\n"), wine.indexOf("apps:\n"));
    expect([...parts.matchAll(/^ {4}anchor: (\S+)$/gm)].map((m) => m[1])).toEqual(WINE_ANCHORS);
    const statuses = [...parts.matchAll(/^ {4}status: (.+)$/gm)].map((m) => m[1]);
    expect(statuses).toHaveLength(4);
    for (const status of statuses) expect(ALLOWED_STATUSES).toContain(status);
    // The demo link is counted as "demo-cellar", like the class-tasting demo's "demo-class".
    expect(wine).toContain("- label: Open the demo collection\n        href: cellarApp\n        event: demo-cellar");
  });

  it("home independent products are three compact tiles, one link each", () => {
    const home = read("content/copy-home.md");
    const builds = home.slice(home.indexOf("builds:\n"), home.indexOf("contact:\n"));
    expect(builds).toContain("builds:\n  heading: Independent products\n");
    expect([...builds.matchAll(/^ {4}- name: (.*)$/gm)].map((m) => m[1])).toEqual(["Wine journal & 3D atlas", "Class tasting", "Blind-tasting game"]);
    expect(builds.match(/^ {8}- label: /gm)).toHaveLength(3);
    expect(builds).toContain("- label: Explore platform\n          href: /projects/wine-platform\n");
    expect(builds).toContain("- label: Try demo\n          href: classTastingDemo\n          event: demo-class");
    expect(builds).toContain("- label: Play it\n          href: blindTastingApp\n");
    expect(builds).not.toMatch(/clip:|entries:/);
  });

  it("wine copy uses none of the banned overclaims, names or plans, and no sommelier numbers", () => {
    for (const rel of ["content/copy-home.md", "content/copy-wine-platform.md"].filter((r) => CONTENT_MD.includes(r))) {
      const text = read(rel);
      for (const pattern of WINE_BANNED) expect(text, `${rel} ${pattern}`).not.toMatch(pattern);
    }
  });

  it("the wine platform's app cards keep the blind-tasting sentence and the agreed link labels", () => {
    const wine = read("content/copy-wine-platform.md");
    expect(wine).toContain(BLIND_TASTING_CARD_SENTENCE);
    expect(wine).toContain("label: Play it");
    expect(wine).toContain("label: Code");
    expect(wine).toContain("label: Open the demo collection");
  });

  it("the wine platform carries the class-tasting card with its agreed copy", () => {
    const wine = read("content/copy-wine-platform.md");
    expect(wine).toContain(CLASS_TASTING_CARD_SENTENCE);
    expect(wine).toContain("label: Overview");
    expect(wine).toContain("href: classTastingApp");
    // The demo link comes first (it renders as the primary button) and is counted as "demo-class".
    expect(wine).toContain("- label: Try demo\n        href: classTastingDemo\n        event: demo-class");
    expect(wine.indexOf("label: Try demo")).toBeLessThan(wine.indexOf("label: Overview"));
    // Only the blind-tasting card has a Code link: the class-tasting repo is private.
    expect(wine.match(/label: Code/g)).toHaveLength(1);
  });

  it("home hero uses the agreed headline", () => {
    expect(read("content/copy-home.md")).toContain("headline: Operating & AI leader. From business case to adoption.\n");
  });

  it("home track record uses the résumé's titles and agreed figures", () => {
    const home = read("content/copy-home.md").replace(/\*\*/g, "");
    for (const title of ["Research & Strategy Manager", "Product Development Manager", "FP&A Project Manager", "Commercial Scheduler, North America Ethane & Ethylene", "Strategic Business Analyst, Gulf Coast Growth Ventures (ExxonMobil–SABIC JV)", "Process Engineer"]) {
      expect(home).toContain(`- title: ${title}\n`);
    }
    expect(home).toContain("Senior Associate (part-time)");
    expect(home).toContain("40–60% across 10 pilots");
    expect(home).toContain("from 43 to 57 data requests per person per day (~33%)");
    expect(home).toContain("Cut copy effort per product page ~75%");
    expect(home).toContain("Designed, directed and approved Fund I's agentic diligence platform");
    expect(home).toContain("help capture $7M margin");
    expect(home).not.toMatch(/Analytics Mgr|\+35%|1,500\+|captured \$7M|secured \$7M/);
  });

  it("keeps the Tyree & D'Angelo screening and the Claude-skills handoff in separate sentences (fact TD5)", () => {
    const home = read("content/copy-home.md");
    const screening = home.split("\n").find((line) => line.includes("Identified 100+ staffing acquisition targets"))!;
    expect(screening).toBeDefined();
    expect(screening).not.toMatch(/Claude skills/);
    expect(home).toContain("- Encoded the screening method in reusable Claude skills so the firm can continue the screening work after the internship.\n");
  });

  it("keeps community solar in the Impact Engine thesis", () => {
    expect(read("content/copy-home.md")).toContain("residential, community, C&I and utility-scale solar");
  });

  it("no copy file keeps the retired staff-engineer role boilerplate", () => {
    for (const rel of ["content/copy-home.md", "content/copy-10k-kb.md", "content/copy-portfolio-manager.md", "content/copy-wine-platform.md", "content/copy-vc-diligence.md"]) {
      expect(read(rel)).not.toMatch(/staff engineers|engineering team lead/);
    }
  });

  it("home carries the agreed card metrics", () => {
    const home = read("content/copy-home.md");
    expect(home).toContain("973 filings · 186 companies");
    expect(home).toContain("~60h → ~25h per deal");
    expect(home).toContain("Daily use since spring 2025");
  });

  it("the VC diligence case study keeps its sample size", () => {
    expect(read("content/copy-vc-diligence.md")).toContain("4 deals before and 4 after");
  });

  it("the top bar lists three home sections, with no Query Traces link and no Work menu", () => {
    const topBar = read("src/components/TopBar.astro");
    for (const [label, href] of [
      ["Leadership", "/#leadership"],
      ["Case Studies", "/#work"],
      ["Contact", "/#contact"],
    ]) {
      expect(topBar).toContain(`{ label: "${label}", href: "${href}" }`);
    }
    expect(topBar.match(/\{ label: "/g)).toHaveLength(3);
    expect(topBar).not.toMatch(/Query Traces|NavGroups/);
  });

  it("the top bar says Résumé", () => {
    const topBar = read("src/components/TopBar.astro");
    expect(topBar).toContain("Résumé");
    expect(topBar).not.toContain("Resume PDF");
  });
});
