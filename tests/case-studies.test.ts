import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import EvalsLedger from "../src/components/EvalsLedger.astro";
import { leakHits, loadDenylistSections } from "../scripts/check-leak-denylist.mjs";
import { PJ4_FULL } from "../scripts/copy-rules.mjs";

const copy = readFileSync("content/copy-10k-kb.md", "utf8");
const body = copy.replace(/^---\n[\s\S]*?\n---\n/, "");
const headingIndex = (h: string) => body.indexOf(`\n## ${h}\n`);

describe("10-K case study copy", () => {
  it("the 10-K intro no longer opens with the role sentence", () => {
    const intro = body.slice(0, body.indexOf("\n## "));
    expect(intro).not.toContain(PJ4_FULL);
    expect(copy).toContain(PJ4_FULL);
  });

  it("the 10-K My role section sits between The public rewrite and Known limits", () => {
    const rewrite = headingIndex("The public rewrite");
    const role = headingIndex("My role");
    const limits = headingIndex("Known limits");
    expect(rewrite).toBeGreaterThan(-1);
    expect(role).toBeGreaterThan(rewrite);
    expect(limits).toBeGreaterThan(role);
    expect(body.slice(role, limits)).toContain(PJ4_FULL);
  });
});

describe("EvalsLedger", () => {
  it("renders the 12 measured rows, including the 4 v2 evals, and no planned line", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(EvalsLedger);
    const tbody = html.match(/<tbody[\s\S]*?<\/tbody>/)?.[0] ?? "";
    expect(tbody.match(/<tr[\s>]/g)).toHaveLength(12);
    expect(html).not.toContain("Planned for v2");
    expect(tbody.match(/>\s*Measured\s*</g)).toHaveLength(12);
    for (const name of ["Retrieval recall@k", "Citation faithfulness", "Claim extraction audit", "Cost per 10-K"]) {
      expect(tbody).toContain(name);
    }
    expect(html).toContain("https://github.com/ahalvdank/filings-kb#v2-evals");
  });
});

describe("VC diligence and Portfolio Manager case study copy", () => {
  const vc = readFileSync("content/copy-vc-diligence.md", "utf8");
  const vcBody = vc.replace(/^---\n[\s\S]*?\n---\n/, "");
  const pm = readFileSync("content/copy-portfolio-manager.md", "utf8");
  const pmBody = pm.replace(/^---\n[\s\S]*?\n---\n/, "");
  const at = (text: string, h: string) => text.indexOf(`\n## ${h}\n`);

  it("PM intro no longer opens with the role sentence; a My role section follows How it works", () => {
    const intro = pmBody.slice(0, pmBody.indexOf("\n## "));
    expect(intro).not.toContain(PJ4_FULL);
    const how = at(pmBody, "How it works");
    const role = at(pmBody, "My role");
    const leaves = at(pmBody, "What this page leaves out");
    expect(how).toBeGreaterThan(-1);
    expect(role).toBeGreaterThan(how);
    expect(leaves).toBeGreaterThan(role);
    expect(pmBody.slice(role, leaves)).toContain(PJ4_FULL);
  });

  it("VC diligence My role follows How it works", () => {
    const how = at(vcBody, "How it works");
    const engineering = vcBody.indexOf("\n### Engineering\n");
    const role = at(vcBody, "My role");
    const evaluation = at(vcBody, "Evaluation");
    expect(how).toBeGreaterThan(-1);
    expect(role).toBeGreaterThan(engineering);
    expect(engineering).toBeGreaterThan(how);
    expect(evaluation).toBeGreaterThan(role);
    expect(vcBody.slice(role, evaluation)).toContain("designed, directed and approved");
  });

  it("neither page renders an amber disclaimer box but both keep the disclaimer as a quiet italic note", () => {
    for (const file of ["vc-diligence", "portfolio-manager"]) {
      const src = readFileSync(`src/pages/projects/${file}.astro`, "utf8");
      expect(src).not.toContain("bg-amber-50");
      expect(src).toMatch(/<p[^>]*\bitalic\b[^>]*\btext-xs\b[^>]*>\{data\.disclaimer\}<\/p>|<p[^>]*\btext-xs\b[^>]*\bitalic\b[^>]*>\{data\.disclaimer\}<\/p>/);
    }
  });

  it("VC diligence copy carries the corrected orchestrator and retrospective bullets", () => {
    expect(vc).toContain(
      "**One orchestrator,** in custom Python rather than an agent framework, runs the stages. The model writes its reasoning to a separate journal, with my responses, so the reasoning can be reviewed independently of the result.",
    );
    expect(vc).toContain(
      "**A retrospective** reviews that journal after a deal and records lessons for the next diligence; so far I have run it by hand.",
    );
    expect(vc).not.toContain("It writes its reasoning out separately");
    expect(vc).not.toContain("writes lessons into persistent memory");
  });

  it("VC diligence keeps the provenance sentence", () => {
    expect(vc).toContain(
      "Every chunk and every fact carries its source, page, document name, date and exact original wording.",
    );
  });

  it("VC diligence Methods section is exactly the agreed VD-M1, VD-M2 and VD-M6 sentences, shown above the clip and the preview", () => {
    const start = at(vcBody, "Methods");
    expect(start).toBeGreaterThan(-1);
    const afterHeading = vcBody.slice(start + "\n## Methods\n".length);
    const next = afterHeading.indexOf("\n## ");
    const section = (next === -1 ? afterHeading : afterHeading.slice(0, next)).trim();
    expect(section).toBe(
      [
        "The platform selects valuation methods by company stage and the data available: revenue multiples, the VC method for convertible notes and SAFEs, DCF (CAPM, a VC-adjusted CAPM, or WACC when the company has debt), and a scorecard method for seed-stage companies with a benchmark.",
        "It presents every method's result, flags methods that differ by more than 50%, and recommends one method with a justification rather than blending them.",
        "Its financial models are Excel workbooks with live formulas, so the numbers in the memo can be audited cell by cell.",
      ].join(" "),
    );
    const page = readFileSync("src/pages/projects/vc-diligence.astro", "utf8");
    // Order: Methods paragraph, workbook download link, workbook clip, six-tab preview, and nothing else between them.
    expect(page).toMatch(
      /<Prose html=\{html\.methods\}[^>]*\/>\s*<p\b[^>]*>\s*<a\b[^>]*>Download the Example Crisps model \(\.xlsx, synthetic\)<\/a>\s*<\/p>\s*<VcModelClip\b[^>]*\/>\s*<VcFlowPreview \/>/,
    );
  });

  it("VC diligence links the synthetic workbook download from siteConfig, tracked and asset-checked", () => {
    const page = readFileSync("src/pages/projects/vc-diligence.astro", "utf8");
    const link = page.match(/<a\b[^>]*>Download the Example Crisps model \(\.xlsx, synthetic\)<\/a>/)?.[0] ?? "";
    expect(link).toContain("href={siteConfig.vcModelWorkbook}");
    expect(link).toMatch(/\sdownload[\s>]/);
    expect(link).toContain('data-goatcounter-click="vc-model-download"');
    expect(page).toMatch(/assertPublicAssets\(siteConfig\.vcModelWorkbook, siteConfig\.vcModelClip, siteConfig\.vcModelClipPoster\)/);
  });

  it("VC diligence shows the workbook clip from siteConfig directly above the synthetic frame", () => {
    const page = readFileSync("src/pages/projects/vc-diligence.astro", "utf8");
    expect(page).toMatch(
      /<\/p>\s*<VcModelClip src=\{siteConfig\.vcModelClip\} poster=\{siteConfig\.vcModelClipPoster\} \/>\s*<VcFlowPreview \/>\s*<VcArchDiagram \/>/,
    );
  });
});

describe("McMaster case-study shells", () => {
  const llmsInputs = readFileSync("src/lib/llmsInputs.ts", "utf8");
  it.each([
    ["copy-segmentation-dashboard", "/projects/segmentation-dashboard/"],
    ["copy-catalog-pipelines", "/projects/catalog-pipelines/"],
  ])("both McMaster copy files carry a disclaimer and appear in llms inputs: %s", (id, path) => {
    const text = readFileSync(`content/${id}.md`, "utf8");
    expect(text).toMatch(/^disclaimer:.*synthetic/im);
    expect(llmsInputs).toContain(`id: "${id}", path: "${path}"`);
  });
});

describe("Segmentation dashboard case study copy", () => {
  const seg = readFileSync("content/copy-segmentation-dashboard.md", "utf8");
  const segBody = seg.replace(/^---\n[\s\S]*?\n---\n/, "");
  const headings = {
    questions: "The questions it answers",
    howToRead: "How to read",
    design: "Design decisions",
    role: "My role",
    limits: "What this page leaves out",
  };
  const at = (h: string) => segBody.indexOf(`\n## ${h}\n`);
  /** Body text of one `## ` section, without its heading. */
  const section = (h: string) => {
    const start = at(h);
    expect(start, h).toBeGreaterThan(-1);
    const after = segBody.slice(start + `\n## ${h}\n`.length);
    const next = after.indexOf("\n## ");
    return next === -1 ? after : after.slice(0, next);
  };

  it("has an intro, then questions, how to read, design decisions, my role and what this page leaves out, in order", () => {
    const intro = segBody.slice(0, segBody.indexOf("\n## ")).trim();
    expect(intro.length).toBeGreaterThan(0);
    const order = Object.values(headings).map(at);
    expect(order.every((i) => i > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(segBody.match(/^## /gm)).toHaveLength(5);
  });

  it("the questions section names the four measures and the five-year CAGR", () => {
    const q = section(headings.questions).toLowerCase();
    for (const measure of ["revenue", "orders", "lines per order", "profit", "five-year compound annual growth rate (cagr)"]) {
      expect(q).toContain(measure);
    }
  });

  it("my role says he built the dashboard himself and that it was one view of a larger segmentation project", () => {
    const role = section(headings.role);
    expect(role).toContain("I built");
    expect(role).toContain("myself");
    expect(role).toContain("one view of a larger segmentation project");
  });

  it("what this page leaves out names the other views not shown and the rebuild on synthetic data", () => {
    const limits = section(headings.limits);
    expect(limits).toContain("other views");
    expect(limits).toContain("not shown");
    expect(limits).toContain("rebuilt on synthetic data");
  });

  it("the copy names neither the employer nor the map vendor and never says wrote or coded", () => {
    for (const banned of [/McMaster/i, /\bwrote\b/i, /\bcoded\b/i, /my team/i]) {
      expect(seg).not.toMatch(banned);
    }
    // The map vendor's name is a local denylist term, so it is checked from there, not named here.
    const sections = loadDenylistSections();
    if (sections === null) {
      console.log("leak denylist absent: segmentation copy check skipped");
      return;
    }
    // Assert on the count only: a failure must never print a denylist term.
    expect(leakHits(seg, [...sections.global, ...sections.newPages]).length).toBe(0);
  });

  it("the description mentions three-digit ZIP codes and synthetic data, not counties", () => {
    const description = seg.match(/^description: (.*)$/m)?.[1] ?? "";
    expect(description).toMatch(/three-digit ZIP code/);
    expect(description).toMatch(/synthetic data/);
    expect(description).not.toMatch(/county/i);
  });

  it("the page places intro, questions and how to read above the dashboard frame, and the rest below it", () => {
    const page = readFileSync("src/pages/projects/segmentation-dashboard.astro", "utf8");
    expect(page).toMatch(
      /<h1\b[^>]*>Segmentation dashboard<\/h1>\s*<p\b[^>]*>\{data\.disclaimer\}<\/p>\s*<Prose html=\{html\.intro\} \/>\s*<\/header>\s*<section\b[^>]*>\s*<Prose html=\{html\.questions\} \/>\s*<Prose html=\{html\.howToRead\} \/>\s*<\/section>\s*<ProductFrame\b[\s\S]*?<\/ProductFrame>\s*<section\b[^>]*>\s*<Prose html=\{html\.design\} \/>\s*<Prose html=\{html\.role\} \/>\s*<Prose html=\{html\.limits\} \/>\s*<\/section>/,
    );
    expect(page).not.toContain("placeholder");
  });
});
