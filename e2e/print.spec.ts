import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Prints pages to PDF and checks the PDF text layer, so clipped (scroll-boxed) content fails.
// page.pdf() is Chromium-only; text is extracted with poppler's pdftotext.

test.skip(({ browserName }) => browserName !== "chromium", "page.pdf() is Chromium-only");

const TRACE = "/demos/10k-kb/q/ba-liquidity-and-debt-fy24-fy25/";

const normalise = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
/** Whitespace-free form: pdftotext spaces table-like text differently from the DOM, but never drops characters. */
const compact = (s: string) => s.normalize("NFKC").replace(/\s+/g, "");
const EDGE = 40;

async function printedText(page: Page): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "kellidoscope-print-"));
  try {
    const pdf = join(dir, "page.pdf");
    writeFileSync(pdf, await page.pdf({ format: "Letter", printBackground: true }));
    return normalise(execFileSync("pdftotext", [pdf, "-"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The first and last 40 non-space characters of a block must both appear in the printed text. */
function expectEndsPrinted(printed: string, block: string, label: string) {
  const chars = compact(block);
  expect(chars.length, label).toBeGreaterThan(EDGE * 2);
  const text = compact(printed);
  expect(text, `${label}: start`).toContain(chars.slice(0, EDGE));
  expect(text, `${label}: end`).toContain(chars.slice(-EDGE));
}

test("trace page prints every inspector passage and the whole answer", async ({ page }) => {
  await page.goto(TRACE);
  await expect(page.locator("astro-island")).not.toHaveAttribute("ssr", /.*/, { timeout: 10_000 });
  await page.emulateMedia({ media: "print" });
  const passages = await page.locator("#inspector-panel article p.leading-relaxed").allInnerTexts();
  const answer = await page.locator("section.prose, .prose").first().innerText();
  expect(passages.length, "inspector has passages").toBeGreaterThan(3);

  const printed = await printedText(page);
  passages.forEach((p, i) => expectEndsPrinted(printed, p, `passage ${i + 1}`));
  expectEndsPrinted(printed, answer, "answer");
});

test("10-K case study prints its last paragraph and hides the top bar", async ({ page }) => {
  await page.goto("/projects/10k-kb/");
  await page.emulateMedia({ media: "print" });
  const paragraphs = await page.locator("main p").allInnerTexts();
  const last = paragraphs.filter((p) => compact(p).length > EDGE * 2).at(-1)!;
  const printed = await printedText(page);
  expectEndsPrinted(printed, last, "last paragraph");
  expect(normalise(printed)).not.toContain("Query Traces");
});

test("home page prints every closed track-record row, so a printed copy keeps the whole career history", async ({ page }) => {
  await page.goto("/");
  const rows = page.locator("#leadership details");
  await expect(rows).toHaveCount(4);
  for (const row of await rows.all()) expect(await row.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await page.emulateMedia({ media: "print" });
  const printed = compact(await printedText(page));
  for (const text of [
    "Identified savings equal to 9% of total non-payroll expenses through a 10-year ledger trend analysis.",
    "Commercial Scheduler, North America Ethane & Ethylene",
    "Dec 2018 – Oct 2020",
    "Senior Associate (part-time), Early-Stage CPG Fund I",
    "Encoded the screening method in reusable Claude skills",
  ]) {
    expect(printed, text).toContain(compact(text));
  }
});

test("10-K case study prints the closed Known limits disclosure", async ({ page }) => {
  await page.goto("/projects/10k-kb/");
  const details = page.locator("details", { has: page.locator("summary", { hasText: "Click for known limits & sample caveats" }) });
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  // textContent, not innerText: the closed disclosure's body is not rendered on screen.
  const limits = (await details.locator(":scope > :not(summary)").first().textContent()) ?? "";
  await page.emulateMedia({ media: "print" });
  const printed = await printedText(page);
  expectEndsPrinted(printed, limits, "Known limits");
  // Screen behaviour is unchanged: the disclosure is still closed.
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
});

test("VC diligence case study prints all six preview panels", async ({ page }) => {
  const panels = ["fact-basis", "method-selection", "valuation", "revenue-quality", "committee", "journal"];
  await page.goto("/projects/vc-diligence/");
  await expect(page.locator("[data-vc-panel]")).toHaveCount(panels.length);
  for (const panel of panels.slice(1)) await expect(page.locator(`[data-vc-panel="${panel}"]`), panel).toBeHidden();
  await page.emulateMedia({ media: "print" });
  for (const panel of panels) {
    await expect(page.locator(`[data-vc-panel="${panel}"]`), panel).toBeVisible();
  }
  // The last proceeds and IRR cells sit at the right edge of each IRR table, so a clipped table fails.
  const irrEdges = await page
    .locator('[data-vc-panel="valuation"] table[data-irr-years] tbody tr:last-child td:nth-last-child(-n+2)')
    .allInnerTexts();
  expect(irrEdges).toHaveLength(4);
  const printed = compact(await printedText(page));
  for (const edge of irrEdges) expect(printed, `IRR table edge ${edge}`).toContain(compact(edge));
  for (const marker of [
    "DOC-SOURCED",
    "Recommended",
    "5-year exit",
    "Gross-to-net bridge",
    "Combined verdict",
    "Andrew (simulated reply)",
  ]) {
    expect(printed, marker).toContain(compact(marker));
  }
});

test("catalog pipelines case study prints all three diagrams with every step", async ({ page }) => {
  const labels = [
    "Copy generation pipeline",
    "Attribute discovery pipeline, high-level flow",
    "Attribute discovery pipeline, detailed flow",
  ];
  await page.goto("/projects/catalog-pipelines/");
  await expect(page.locator("astro-island")).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
  await page.emulateMedia({ media: "print" });
  // Each text line of a step is checked on its own: pdftotext places a step's tag (LLM, SQL) after its body.
  const lines: string[] = [];
  for (const label of labels) {
    const figure = page.getByRole("figure", { name: label });
    await expect(figure, label).toBeVisible();
    const nodes = figure.locator("[data-node]");
    expect(await nodes.count(), label).toBeGreaterThanOrEqual(8);
    for (const node of await nodes.all()) {
      await expect(node, label).toBeVisible();
      lines.push(...(await node.innerText()).split("\n").filter((line) => compact(line).length > 4));
    }
  }
  const printed = compact(await printedText(page));
  expect(lines.length).toBeGreaterThan(30);
  for (const line of lines) expect(printed, `diagram step text ${line}`).toContain(compact(line));
});

test("segmentation dashboard case study prints its synthetic-data badge and disclaimer", async ({ page }) => {
  await page.goto("/projects/segmentation-dashboard/");
  await expect(page.locator("astro-island")).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
  await page.emulateMedia({ media: "print" });
  const badge = page.locator('[data-frame-slot="badge"]');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText("Synthetic data");
  const disclaimer = await page.locator("article header p.italic").innerText();
  const printed = await printedText(page);
  expect(printed).toContain("Synthetic data");
  expect(compact(printed), "disclaimer").toContain(compact(disclaimer));
  const last = (await page.locator("article section p").allInnerTexts()).filter((p) => compact(p).length > EDGE * 2).at(-1)!;
  expectEndsPrinted(printed, last, "last paragraph");
});

test("segmentation dashboard prints both closed boxes, without their click labels", async ({ page }) => {
  await page.goto("/projects/segmentation-dashboard/");
  await expect(page.locator("astro-island")).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
  const boxes = page.locator("article details");
  await expect(boxes).toHaveCount(2);
  // textContent, not innerText: a closed box's body is not rendered on screen.
  const blocks = await boxes.locator("h2, p, li").allTextContents();
  expect(blocks.length).toBeGreaterThan(10);
  await page.emulateMedia({ media: "print" });
  const printed = await printedText(page);
  for (const block of blocks) {
    if (compact(block).length > EDGE * 2) expectEndsPrinted(printed, block, block.slice(0, 30));
    else expect(compact(printed), block).toContain(compact(block));
  }
  expect(printed).not.toMatch(/Click for/);
  // Screen behaviour is unchanged: both boxes are still closed.
  expect(await boxes.evaluateAll((els) => els.map((el) => (el as HTMLDetailsElement).open))).toEqual([false, false]);
});

test("segmentation dashboard prints the whole place list and industry table, unclipped", async ({ page }) => {
  await page.goto("/projects/segmentation-dashboard/");
  await expect(page.locator("astro-island")).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
  await page.emulateMedia({ media: "print" });
  const list = page.getByRole("list", { name: "States" });
  const table = page.getByTestId("table-scroll");
  for (const [box, label] of [
    [list, "place list"],
    [table, "industry table"],
  ] as const) {
    const m = await box.evaluate((el) => ({
      height: el.scrollHeight - el.clientHeight,
      width: el.scrollWidth - el.clientWidth,
      overflow: getComputedStyle(el).overflow,
    }));
    expect(m.overflow, `${label} overflow`).toBe("visible");
    expect(m.height, `${label} hidden rows`).toBeLessThanOrEqual(0);
    expect(m.width, `${label} hidden columns`).toBeLessThanOrEqual(0);
  }
  const printed = compact(await printedText(page));
  // The last state in the list sits far below a screen-sized scroll box.
  expect(printed).toContain(compact(await list.locator("li").last().innerText()));
});

for (const path of ["/projects/catalog-pipelines/", "/projects/10k-kb/", "/projects/vc-diligence/", "/projects/portfolio-manager/"]) {
  test(`${path} prints every closed box's text, without the click labels`, async ({ page }) => {
    await page.goto(path);
    const boxes = page.locator("article details");
    expect(await boxes.count()).toBeGreaterThanOrEqual(2);
    // textContent, not innerText: a closed box's body is not rendered on screen. Table cells, code
    // and diagram steps are skipped: pdftotext lays them out in its own order (the catalog diagram
    // test above checks steps line by line). Lower-cased on both sides for CSS capitals.
    const blocks = (
      await boxes.locator("h2, h3, p, li").evaluateAll((els) => els.filter((el) => !el.closest("figure")).map((el) => el.textContent ?? ""))
    )
      .filter((b) => compact(b).length > 0)
      .map((b) => b.toLowerCase());
    expect(blocks.length).toBeGreaterThan(3);
    await page.emulateMedia({ media: "print" });
    const printed = (await printedText(page)).toLowerCase();
    for (const block of blocks) {
      if (compact(block).length > EDGE * 2) expectEndsPrinted(printed, block, block.slice(0, 30));
      else expect(compact(printed), block).toContain(compact(block));
    }
    expect(printed).not.toMatch(/click for/);
    // Screen behaviour is unchanged: every box is still closed.
    expect(new Set(await boxes.evaluateAll((els) => els.map((el) => (el as HTMLDetailsElement).open)))).toEqual(new Set([false]));
  });
}

test("case-study jump links and the next-case-study link do not print", async ({ page }) => {
  for (const [path, hidden] of [
    ["/projects/catalog-pipelines/", ["On this page", "Next case study"]],
    ["/projects/segmentation-dashboard/", ["Click for instructions", "Click for additional details"]],
  ] as const) {
    await page.goto(path);
    await page.emulateMedia({ media: "print" });
    const printed = await printedText(page);
    expect(printed, path).toContain(path.includes("catalog") ? "Known limits" : "About this data");
    for (const text of hidden) expect(printed, `${path}: ${text}`).not.toContain(text);
    await page.emulateMedia({ media: "screen" });
  }
});
