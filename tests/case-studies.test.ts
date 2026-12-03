import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import EvalsLedger from "../src/components/EvalsLedger.astro";
import { leakHits, loadDenylistSections } from "../scripts/check-leak-denylist.mjs";
import { AI_BUILD_ROLE_SENTENCE } from "../scripts/copy-rules.mjs";

const copy = readFileSync("content/copy-10k-kb.md", "utf8");
const body = copy.replace(/^---\n[\s\S]*?\n---\n/, "");
const headingIndex = (h: string) => body.indexOf(`\n## ${h}\n`);

describe("10-K case study copy", () => {
  it("the 10-K intro no longer opens with the role sentence", () => {
    const intro = body.slice(0, body.indexOf("\n## "));
    expect(intro).not.toContain(AI_BUILD_ROLE_SENTENCE);
    expect(copy).toContain(AI_BUILD_ROLE_SENTENCE);
  });

  it("the 10-K My role section sits between The public rewrite and Known limits", () => {
    const rewrite = headingIndex("The public rewrite");
    const role = headingIndex("My role");
    const limits = headingIndex("Known limits");
    expect(rewrite).toBeGreaterThan(-1);
    expect(role).toBeGreaterThan(rewrite);
    expect(limits).toBeGreaterThan(role);
    expect(body.slice(role, limits)).toContain(AI_BUILD_ROLE_SENTENCE);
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
    expect(intro).not.toContain(AI_BUILD_ROLE_SENTENCE);
    const how = at(pmBody, "How it works");
    const role = at(pmBody, "My role");
    const leaves = at(pmBody, "What this page leaves out");
    expect(how).toBeGreaterThan(-1);
    expect(role).toBeGreaterThan(how);
    expect(leaves).toBeGreaterThan(role);
    expect(pmBody.slice(role, leaves)).toContain(AI_BUILD_ROLE_SENTENCE);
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
      /<\/p>\s*<VcModelClip src=\{siteConfig\.vcModelClip\} poster=\{siteConfig\.vcModelClipPoster\} \/>\s*<VcFlowPreview \/>/,
    );
  });

  it.each([
    ["10k-kb", "<TenKArchDiagram />"],
    ["vc-diligence", "<VcArchDiagram />"],
    ["catalog-pipelines", "<SystemSchematic {...data.schematic} />"],
    ["portfolio-manager", "<SystemSchematic {...data.schematic} />"],
  ])("%s opens with its #architecture section, straight after the header", (page, diagram) => {
    const source = readFileSync(`src/pages/projects/${page}.astro`, "utf8");
    const after = source.slice(source.indexOf("</header>") + "</header>".length).trimStart();
    expect(after.startsWith('<section id="architecture"')).toBe(true);
    expect(after.slice(0, after.indexOf("</section>"))).toContain(diagram);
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
    howToUse: "How to use it",
    design: "Design decisions",
    role: "My role",
    about: "About this data",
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

  it("has an intro, then questions, how to use it, design decisions, my role and about this data, in order", () => {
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

  it("the intro names the audience, self-serve use by the customer service department and the replaced mainframe pulls", () => {
    const intro = segBody.slice(0, segBody.indexOf("\n## "));
    expect(intro).toContain("in Tableau in spring 2024 for an industrial supplier");
    for (const audience of ["FP&A", "senior leadership", "customer service", "marketing"]) {
      expect(intro, audience).toContain(audience);
    }
    expect(intro).toContain("managed customer accounts and tracked performance");
    expect(intro).toContain("self-serve");
    expect(intro).toContain("roughly 100-person customer service department");
    expect(intro).toContain("manual pulls from a legacy mainframe");
  });

  it("never says the retracted things about the original", () => {
    expect(seg).not.toMatch(/early stage|one view|one tab|other views|some marketing|external economic|redesign/i);
    expect(seg).not.toMatch(/three states|Ohio, Georgia|finance planning/i);
  });

  it("no number about the original other than spring 2024 and the roughly 100-person department", () => {
    // Numbered-list markers ("1. ") are not claims, so they are dropped first.
    const about = segBody.slice(0, segBody.indexOf("\n## How to use it\n")).replace(/^\d+\. /gm, "");
    const numbers = (about.match(/\d[\d,.]*/g) ?? []).sort();
    expect(numbers).toEqual(["100", "2024"]);
  });

  it("my role says he built the dashboard himself, cleaned and restructured the data and built a scheduled refresh", () => {
    const role = section(headings.role);
    expect(role).toContain("I built");
    expect(role).toContain("myself");
    expect(role).toContain("cleaned and restructured the data");
    expect(role).toContain("scheduled refresh");
  });

  it("how to use it names the four map levels, the companies and Top and Bottom N", () => {
    const read = section(headings.howToUse);
    for (const term of ["whole US", "state", "ZIP3", "county", "companies", "Top", "Bottom", "5, 10 or 20"]) {
      expect(read, term).toContain(term);
    }
    // The industry filter does not reach the industry table or industry rankings.
    expect(read).toContain("industry filter");
    expect(read).toMatch(/does not apply to the industry tables? or/);
  });

  it("describes the dashboard as it behaves: layout, header scope, Return to geography and the company cap", () => {
    const read = section(headings.howToUse);
    expect(read).toContain("the list below the map");
    expect(read).not.toMatch(/beside/);
    expect(read).toMatch(/measure and change column headers?/);
    expect(read).toMatch(/re-?ranks/);
    expect(read).toContain("switches between Top and Bottom");
    expect(read).toContain("first 100 in table order");
    expect(read).toMatch(/Return to geography[^.]*clears the industry filter[^.]*closes an open industry/);
    const design = section(headings.design);
    expect(design).toContain("On the original's map I used hue as the pre-attentive attribute, with value labels for magnitude.");
    expect(design).not.toMatch(/exact figures|before reading any number|beside/);
    expect(read).toContain("above the table");
    expect(section(headings.about)).toMatch(/On the state and ZIP3 views, land with no ZIP code data/);
    const intro = segBody.slice(0, segBody.indexOf("\n## "));
    expect(intro.match(/\bused\b/g)).toHaveLength(1);
  });

  it("how to use it lists the caption sentence, the hover trend and the quarter select as ordinary features", () => {
    const read = section(headings.howToUse);
    expect(read).toMatch(/live sentence restates the selections in plain words/);
    expect(read).toMatch(/[Hh]overing over or focusing a row shows its measure over time above the table/);
    expect(read).toMatch(/quarter select changes the period/);
  });

  it("design decisions keep the four decisions of the original and no list of additions", () => {
    const design = section(headings.design);
    const items = ["Hue on the map.", "Short-term and long-term change together.", "Drill-downs.", "Sort on the column header."];
    for (const item of items) expect(design, item).toContain(`- **${item}**`);
    expect(design.match(/^- \*\*/gm)).toHaveLength(items.length);
    expect(design).not.toMatch(/also adds|caption sentence|hover|quarter select/i);
  });

  it("never talks about a rebuild", () => {
    expect(seg).not.toMatch(/rebuil/i);
  });

  it("about this data names synthetic data, invented names, the ZIP3/county rule and the territory drill-downs", () => {
    const about = section(headings.about);
    expect(about).toMatch(/data is synthetic/);
    expect(about).toContain("company names are invented");
    expect(about).toContain("public US Census boundaries");
    expect(about).toMatch(/ZIP3 areas and counties do not nest/);
    expect(about).toContain("most of Alaska, is hatched as no data");
    expect(about).toContain("The original also drilled down by branch ownership territory, which this page does not include.");
    // Matches LATEST in lib/segmentation/generate.ts and the dashboard chrome.
    expect(about).toContain("Q4 Y6 is the latest quarter");
  });

  it("the disclaimer states synthetic data, invented names and the confidential original", () => {
    expect(seg).toContain("\ndisclaimer: Synthetic data and invented company names. The original is confidential.\n");
  });

  it("the copy names neither the employer nor the map vendor and never says wrote or coded", () => {
    for (const banned of [/McMaster/i, /\bwrote\b/i, /\bcoded\b/i, /my team/i]) {
      expect(seg).not.toMatch(banned);
    }
  });

  it("the copy matches no term in the local denylist (skipped when the file is absent)", (ctx) => {
    // The map vendor's name is a local denylist term, so it is checked from there, not named here.
    const sections = loadDenylistSections();
    if (sections === null) return ctx.skip("leak denylist absent");
    // Assert on the count only: a failure must never print a denylist term.
    expect(leakHits(seg, [...sections.global, ...sections.newPages]).length).toBe(0);
  });

  it("never mentions a redesign, in the copy or anywhere in the site's source", () => {
    expect(seg).not.toMatch(/redesign/i);
    const files = ["content", "src", "public"].flatMap((dir) =>
      readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && /\.(md|ts|tsx|astro|mjs|css|html|txt|json)$/.test(e.name))
        .map((e) => join(e.parentPath, e.name)),
    );
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((f) => /redesign/i.test(readFileSync(f, "utf8")))).toEqual([]);
  });

  it("the description mentions synthetic data and the drill-down from the whole US to counties, and names no audience", () => {
    const description = seg.match(/^description: (.*)$/m)?.[1] ?? "";
    expect(description).toMatch(/synthetic data/);
    expect(description).toMatch(/whole US/);
    expect(description).toMatch(/counties/);
    expect(description).not.toMatch(/FP&A|leadership|customer service|marketing|three states/i);
  });

  it("the description is one sentence that says Andrew built the original in Tableau and this page shows it on synthetic data", () => {
    const description = seg.match(/^description: (.*)$/m)?.[1] ?? "";
    expect(description).toMatch(/Andrew Kell built the original dashboard in Tableau/);
    expect(description).toContain("this page shows it on synthetic data");
    expect(description.match(/[.!?](\s|$)/g)).toHaveLength(1);
    expect(description).not.toMatch(/\d|%|McMaster|\bwrote\b|\bcoded\b|my team/i);
  });

  it("the page places intro, questions and how to use it above the dashboard frame, and the rest below it", () => {
    const page = readFileSync("src/pages/projects/segmentation-dashboard.astro", "utf8");
    expect(page).toMatch(
      /<h1\b[^>]*>Segmentation dashboard<\/h1>\s*<p\b[^>]*>\{data\.disclaimer\}<\/p>\s*<Prose html=\{html\.intro\} \/>\s*<a href="#dashboard"[^>]*>\s*Jump to the dashboard[\s\S]*?<\/a>\s*<\/header>\s*<section\b[^>]*>\s*<Prose html=\{html\.questions\} \/>\s*<Prose html=\{html\.howToUse\} \/>\s*<\/section>\s*<ProductFrame\b[^>]*\bid="dashboard"[\s\S]*?<\/ProductFrame>\s*<section\b[^>]*>\s*<Prose html=\{html\.design\} \/>\s*<Prose html=\{html\.role\} \/>\s*<Prose html=\{html\.about\} \/>\s*<\/section>/,
    );
    expect(page).not.toContain("placeholder");
  });
});

describe("Catalog pipelines case study copy", () => {
  const cat = readFileSync("content/copy-catalog-pipelines.md", "utf8");
  const catBody = cat.replace(/^---\n[\s\S]*?\n---\n/, "");
  const headings = {
    overview: "Two connected pipelines",
    copyFlow: "Copy generation",
    discovery: "Attribute discovery",
    qa: "QA view",
    refactor: "Prompt refactor",
    role: "My role",
    limits: "Known limits",
  };
  const at = (h: string) => catBody.indexOf(`\n## ${h}\n`);
  /** Body text of one `## ` section, without its heading. */
  const section = (h: string) => {
    const start = at(h);
    expect(start, h).toBeGreaterThan(-1);
    const after = catBody.slice(start + `\n## ${h}\n`.length);
    const next = after.indexOf("\n## ");
    return next === -1 ? after : after.slice(0, next);
  };

  it("has an intro, then the seven sections in order and no others", () => {
    const intro = catBody.slice(0, catBody.indexOf("\n## ")).trim();
    expect(intro.length).toBeGreaterThan(0);
    const order = Object.values(headings).map(at);
    expect(order.every((i) => i > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(catBody.match(/^## /gm)).toHaveLength(7);
  });

  it("my role says he owned and designed the two pipelines and led the team that built the wider system they belong to", () => {
    const role = section(headings.role);
    expect(role).toContain("owned and designed the two pipelines");
    expect(role).toContain("end to end");
    expect(role).toContain("led the team that built the wider");
    expect(role).toContain("part of that larger system");
  });

  it("the description is one sentence that says Andrew owned and designed the two pipelines for an industrial supplier", () => {
    const description = cat.match(/^description: (.*)$/m)?.[1] ?? "";
    expect(description).toMatch(/Andrew Kell owned and designed/);
    expect(description).toMatch(/an industrial supplier/);
    expect(description.match(/[.!?](\s|$)/g)).toHaveLength(1);
    expect(description).not.toMatch(/\d|%|McMaster|\bwrote\b|\bcoded\b|my team/i);
  });

  it("known limits says the page is sanitized, the QA data synthetic and the rest of the system not shown", () => {
    const limits = section(headings.limits).toLowerCase();
    for (const phrase of ["sanitized", "synthetic", "not shown", "project files"]) expect(limits).toContain(phrase);
  });

  it("never carries a dropped claim, the employer name or a banned word", () => {
    for (const banned of [
      /2\.5/,
      /pass rate/i,
      /embedding/i,
      /noisiest|noise source|main source of variance|most of the run-to-run|strictest floor/i,
      /reconciliation module|ranking stage/i,
      /\b400\b|\b600\b/,
      /cannot be fixed later|highest-leverage/i,
      /hours saved|labou?r hours/i,
      /McMaster/i,
      /\bwrote\b/i,
      /\bcoded\b/i,
      /my team|managed (a |my )?team/i,
      /production/i,
    ]) {
      expect(cat).not.toMatch(banned);
    }
  });

  it("the QA section states the repeated-run stability method and per-role confidence floors, floors only as synthetic settings", () => {
    const qa = section(headings.qa);
    expect(qa).toMatch(/run several times/);
    expect(qa).toMatch(/how many of the 5 runs agreed/);
    expect(qa).toMatch(/per-role confidence floor/);
    if (/0\.50|0\.65/.test(cat)) expect(qa).toContain("settings in this synthetic view");
  });

  it("the stack names Elasticsearch, SQL Server and TF-IDF pre-filtering and nothing outside the source list", () => {
    const overview = section(headings.overview);
    const stack = overview.match(/^\*\*Stack:\*\* (.*)$/m)?.[1] ?? "";
    const items = stack.replace(/\.$/, "").split(/, (?:and )?/);
    expect(items).toEqual([
      "Python",
      "SQL Server",
      "Elasticsearch",
      "TF-IDF pre-filtering",
      "LLM chat completions",
      "prompt engineering with a role/task/context/output structure in XML sections",
      "HTML QA dashboards",
    ]);
  });

  it("outcome figures are only the agreed ones, with the launch-time cut credited to the wider system", () => {
    expect(cat).toContain("about 75%");
    expect(cat).toContain("time study of about 100 product pages");
    expect(cat).toMatch(/40–60%/);
    expect(cat).toContain("10 pilot projects");
    const launch = cat.split(/(?<=\.)\s/).find((s) => s.includes("40–60%")) ?? "";
    expect(launch).toMatch(/wider system/);
  });

  it("the refactor section has goals, execution order, a before/after block, a prompt inventory table and outcomes", () => {
    const refactor = section(headings.refactor);
    for (const sub of ["### Goals", "### Execution order", "### Before and after", "### Prompt inventory", "### Outcomes"]) {
      expect(refactor).toContain(sub);
    }
    expect(refactor.match(/^```/gm)?.length ?? 0).toBeGreaterThanOrEqual(4);
    // The before/after prompts are labelled illustrative, not presented as verbatim.
    const beforeAfter = refactor.slice(refactor.indexOf("### Before and after"));
    expect(beforeAfter.slice(0, beforeAfter.indexOf("```"))).toContain("Example (illustrative)");
    expect(refactor).toMatch(/^\| Stage \| Role in pipeline \| Notes \|$/m);
  });

  it("the page places the diagrams after their sections, the QA explorer after its section, with a noscript notice", () => {
    const page = readFileSync("src/pages/projects/catalog-pipelines.astro", "utf8");
    expect(page).toMatch(
      /<h1\b[^>]*>Catalog content pipelines<\/h1>\s*<p\b[^>]*>\{data\.disclaimer\}<\/p>\s*<Prose html=\{html\.intro\} \/>\s*<nav aria-label="On this page"[\s\S]*?<\/nav>\s*<\/header>\s*<section id="architecture"[\s\S]*?<SystemSchematic \{\.\.\.data\.schematic\} \/>\s*<\/section>\s*<section\b[^>]*>\s*<Prose html=\{html\.overview\}[^>]*\/>\s*<Prose html=\{html\.copyFlow\}[^>]*\/>\s*<FlowDiagram rows=\{COPY_FLOW\}[^>]*\/>\s*<Prose html=\{html\.discovery\}[^>]*\/>[\s\S]*?<FlowDiagram rows=\{DISCOVERY_HIGH\}[^>]*\/>[\s\S]*?<FlowDiagram rows=\{DISCOVERY_DETAILED\}[^>]*\/>\s*<Prose html=\{html\.qa\}[^>]*\/>\s*<\/section>\s*<ProductFrame\b[\s\S]*?<noscript>[\s\S]*?The interactive QA view needs JavaScript\. It shows synthetic data only\.[\s\S]*?<\/noscript>\s*<QaExplorer client:load \/>\s*<\/ProductFrame>\s*<section\b[^>]*>\s*<Prose html=\{html\.refactor\} \/>\s*<Prose html=\{html\.role\} \/>\s*<Prose html=\{html\.limits\} \/>\s*<\/section>\s*<nav aria-label="Next case study"[\s\S]*?href="\/projects\/segmentation-dashboard\/"[\s\S]*?<\/nav>\s*<\/article>/,
    );
    expect(page).not.toMatch(/placeholder|<details|role="tab"/);
  });
});
