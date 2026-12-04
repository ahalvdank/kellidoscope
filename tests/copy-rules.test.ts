import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { copyViolations, AI_BUILD_ROLE_SENTENCE, OWN_AND_AGENT_CODE_CLAUSE } from "../scripts/copy-rules.mjs";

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
  "content/architecture-matrix.md",
];

const PAGES = [
  "src/pages/index.astro",
  "src/pages/projects/10k-kb.astro",
  "src/pages/projects/vc-diligence.astro",
  "src/pages/projects/portfolio-manager.astro",
  "src/pages/projects/segmentation-dashboard.astro",
  "src/pages/projects/catalog-pipelines.astro",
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
// The tasting-app card sentences as reworded on Andrew's instruction (2026-12-03); same agreed facts.
const BLIND_TASTING_CARD_SENTENCE =
  "Phone-motion practice app for the Wine Professional Level III deductive tasting exam: swirl, nose and sip a simulated glass, submit your tasting sheet and get a 25-point rubric breakdown.";
const TASTING_JOURNAL_CARD_SENTENCE =
  "Full-stack cellar manager pairing tasting notes and inventory tracking with a 3D rack of photo-labeled bottles and an interactive terrain atlas of wine regions.";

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
    "content/architecture-matrix.md",
    "src/pages/index.astro",
    "src/pages/projects/10k-kb.astro",
    "src/pages/projects/portfolio-manager.astro",
    "src/pages/projects/segmentation-dashboard.astro",
    "src/pages/projects/catalog-pipelines.astro",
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
  it.each(["content/copy-10k-kb.md", "content/copy-portfolio-manager.md"])(
    "%s carries the full role sentence",
    (rel) => {
      expect(read(rel)).toContain(AI_BUILD_ROLE_SENTENCE);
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
    expect(pm).toMatch(/in daily use/i);
    expect(pm).toContain("trades some live money");
    expect(pm).toContain("paper trading / shadow mode");
    expect(pm).toMatch(/running since spring 2025/i);
  });

  it("home wine cards use the blind-tasting and tasting-journal sentences and the agreed link labels", () => {
    const home = read("content/copy-home.md");
    expect(home).toContain(BLIND_TASTING_CARD_SENTENCE);
    expect(home).toContain(TASTING_JOURNAL_CARD_SENTENCE);
    expect(home).toContain("label: Play it");
    expect(home).toContain("label: Code");
    expect(home).toContain("label: Open the demo collection");
  });

  it("home carries the class-tasting card with its agreed copy", () => {
    const home = read("content/copy-home.md");
    expect(home).toContain(
      "Wine Professional 25-point tasting platform for wine classes. Answer keys are isolated on the server, so students can never read them; each sheet is scored point by point at the reveal, and the class sees an anonymous comparison of answers.",
    );
    expect(home).toContain("Built for a Level III class; first pilot not yet run.");
    expect(home).toContain("label: See how it works");
    expect(home).toContain("href: classTastingApp");
    // The demo link comes first (it renders as the primary button) and is counted as "demo-class".
    expect(home).toContain("- label: Try the demo class\n          href: classTastingDemo\n          event: demo-class");
    expect(home.indexOf("label: Try the demo class")).toBeLessThan(home.indexOf("label: See how it works"));
    // Only the blind-tasting card has a Code link: the class-tasting repo is private.
    expect(home.match(/label: Code/g)).toHaveLength(1);
  });

  it("home hero uses the agreed headline", () => {
    expect(read("content/copy-home.md")).toContain("Engineer. Operator. Investor. Built to own the whole stack.");
  });

  it("home background uses the résumé's titles and agreed figures", () => {
    const home = read("content/copy-home.md").replace(/\*\*/g, "");
    expect(home).toContain("Research & Strategy Manager · Product Development Manager · FP&A Project Manager");
    expect(home).toContain("Senior Associate (part-time)");
    expect(home).toContain("40–60% across 10 pilots");
    expect(home).toContain("throughput rose ~33%");
    expect(home).toContain("copy effort per product page ~75%");
    expect(home).toContain("Designed, directed and approved the fund's multi-agent diligence platform");
    expect(home).toContain("help capture $7M margin");
    expect(home).not.toMatch(/Analytics Mgr|\+35%|1,500\+/);
  });

  it("home keeps the staff-engineer role sentence off the page; the case studies keep it", () => {
    expect(read("content/copy-home.md")).not.toContain("staff engineers");
    expect(read("content/copy-10k-kb.md")).toContain(AI_BUILD_ROLE_SENTENCE);
    expect(read("content/copy-portfolio-manager.md")).toContain(AI_BUILD_ROLE_SENTENCE);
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

  it("the top bar lists three home sections and Query Traces, not the experiments", () => {
    const topBar = read("src/components/TopBar.astro");
    for (const [label, href] of [
      ["Work", "/#work"],
      ["Query Traces", "/demos/10k-kb"],
      ["Background", "/#background"],
      ["Contact", "/#contact"],
    ]) {
      expect(topBar).toContain(`{ label: "${label}", href: "${href}"`);
    }
    expect(topBar.match(/\{ label: "/g)).toHaveLength(4);
  });

  it("the top bar says Résumé", () => {
    const topBar = read("src/components/TopBar.astro");
    expect(topBar).toContain("Résumé");
    expect(topBar).not.toContain("Resume PDF");
  });
});
