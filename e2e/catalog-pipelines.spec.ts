import { expect, test, type Page } from "@playwright/test";

// The catalog pipelines case study: three process diagrams in a click-to-open box and the synthetic
// QA explorer island, served with the production CSP.

const PAGE = "/projects/catalog-pipelines/";
const PHONE = { width: 390, height: 844 };
const NOSCRIPT = "The interactive QA view needs JavaScript. It shows synthetic data only.";
const LOADING_HINT = "The interactive controls are loading. If they do not respond, the table shows the default view.";
const DIAGRAMS = [
  "Copy generation pipeline",
  "Attribute discovery pipeline, high-level flow",
  "Attribute discovery pipeline, detailed flow",
];
const SECTIONS = ["Architecture", "Two connected pipelines", "Copy generation", "Attribute discovery", "QA view", "Retrieval rebuild", "Prompt refactor", "My role", "Known limits"];
/** Sections shown without opening anything; the rest sit in click-to-open boxes. */
const OPEN_SECTIONS = ["Architecture", "Two connected pipelines", "QA view", "Retrieval rebuild", "My role"];
const DIAGRAM_BOX = "Click for the step-by-step pipeline diagrams";

/** Opens every closed box in the case study by clicking its summary. */
async function openAllBoxes(page: Page): Promise<void> {
  // The locator re-queries after each click, so always open the first box still closed.
  const closed = page.locator("article details:not([open]) > summary");
  while ((await closed.count()) > 0) await closed.first().click();
}

/** All three diagrams sit in one closed box; opened, every diagram and every one of its steps is visible. */
async function expectDiagramsVisible(page: Page): Promise<void> {
  const box = page.locator("article details", { has: page.locator("summary", { hasText: DIAGRAM_BOX }) });
  await expect(box).toHaveCount(1);
  expect(await box.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  for (const label of DIAGRAMS) await expect(box.getByRole("figure", { name: label, includeHidden: true })).toHaveCount(1);
  await expect(page.getByRole("figure", { name: DIAGRAMS[0] })).toBeHidden();
  await box.locator("summary").click();
  for (const label of DIAGRAMS) {
    const figure = page.getByRole("figure", { name: label });
    await expect(figure, label).toBeVisible();
    const nodes = figure.locator("[data-node]");
    expect(await nodes.count(), label).toBeGreaterThanOrEqual(8);
    for (const node of await nodes.all()) await expect(node, label).toBeVisible();
  }
  // No tab hides a diagram.
  await expect(page.locator("article").getByRole("tab")).toHaveCount(0);
}

test("hydrates under the production CSP with no console errors; visible text carries no dropped claim", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || /content security policy|refused to/i.test(msg.text())) problems.push(msg.text());
  });
  page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
  await page.goto(PAGE);
  const island = page.locator("astro-island");
  await expect(island).toHaveCount(1);
  await expect(island).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
  await expect(page.getByRole("group", { name: "Interactive QA view on synthetic data" })).toContainText("Synthetic data");
  await expect(page.getByText(LOADING_HINT)).toHaveCount(0);

  await openAllBoxes(page);
  const text = await page.locator("body").innerText();
  for (const banned of [/2\.5 minutes/, /pass rate/i, /noisiest/i, /McMaster/i, /\bwrote\b/i, /\bcoded\b/i]) {
    expect(text).not.toMatch(banned);
  }
  expect(problems).toEqual([]);
});

test.describe("phone layout at 390 px", () => {
  test.use({ viewport: PHONE });

  test("no horizontal page scroll, and all three diagrams visible once their box is opened", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator("astro-island")).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
    await expectDiagramsVisible(page);
    await openAllBoxes(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the noscript notice and the open sections are visible, and the boxes open to the rest and the diagrams", async ({ page }) => {
    await page.goto(PAGE);
    // getByText skips <noscript> content, so locate the rendered paragraph directly.
    const notice = page.getByRole("group", { name: "Interactive QA view on synthetic data" }).locator("noscript p");
    await expect(notice).toHaveText(NOSCRIPT);
    await expect(notice).toBeVisible();
    await expect(page.getByText(LOADING_HINT)).toBeVisible();
    for (const name of OPEN_SECTIONS) await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    await expect(page.getByText("led the team that built the wider")).toBeVisible();
    await expectDiagramsVisible(page);
    await openAllBoxes(page);
    for (const name of SECTIONS) await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  });
});

test.describe("in-page navigation", () => {
  test("the On this page list links to every h2 section, each id exists, and a jump lands below the top bar", async ({ page }) => {
    await page.goto(PAGE);
    const nav = page.getByRole("navigation", { name: "On this page" });
    const links = nav.getByRole("link");
    await expect(links).toHaveText(SECTIONS);
    const h2Ids = await page.locator("article h2[id]").evaluateAll((els) => els.map((el) => el.id));
    const hrefs = await links.evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    expect(hrefs).toEqual(h2Ids.map((id) => `#${id}`));
    for (const id of h2Ids) await expect(page.locator(`#${id}`)).toHaveCount(1);

    // Keyboard: focus the "Known limits" link and press Enter; its closed box opens.
    const limitsBox = page.locator("article details").filter({ has: page.locator("#known-limits") });
    expect(await limitsBox.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    const last = links.last();
    await last.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#known-limits$/);
    await expect.poll(() => limitsBox.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true);
    const heading = page.locator("#known-limits");
    await expect(heading).toBeInViewport();
    const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
    await expect.poll(() => heading.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
  });

  test("the Related link at the bottom opens the segmentation dashboard", async ({ page }) => {
    await page.goto(PAGE);
    const next = page.getByRole("navigation", { name: "Related case study" }).getByRole("link");
    await expect(next).toHaveText("Related: Segmentation dashboard →");
    await next.click();
    await expect(page).toHaveURL(/\/projects\/segmentation-dashboard\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Segmentation dashboard");
  });

  test("at 390 px the jump list, the related link and the walkthrough bar fit the screen", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto(PAGE);
    for (const name of ["On this page", "Related case study", "Next case study"]) {
      const right = await page.getByRole("navigation", { name }).evaluate((el) => el.getBoundingClientRect().right);
      expect(right, name).toBeLessThanOrEqual(PHONE.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  });
});
