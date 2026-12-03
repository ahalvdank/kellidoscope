import { expect, test, type Page } from "@playwright/test";

// The segmentation dashboard island on its case-study page, served with the production CSP.

const PAGE = "/projects/segmentation-dashboard/";
const PHONE = { width: 390, height: 844 };
const NOSCRIPT = "The interactive dashboard needs JavaScript. It shows synthetic data only.";
const DISCLAIMER = /Rebuilt on synthetic data/;
const QUESTIONS_PROSE = /how do the performance measures \(revenue, orders, lines per order and profit\) vary/;
const LOADING_HINT = "The interactive controls are loading. If they do not respond, the table shows the default view.";

declare global {
  interface Window {
    __cspViolations: string[];
  }
}

/** Collects console errors, page errors and CSP violations for the page's lifetime. */
async function watchProblems(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || /content security policy|refused to/i.test(msg.text())) {
      problems.push(`${msg.type()}: ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      window.__cspViolations.push(`${e.violatedDirective} blocked ${e.blockedURI || "inline"}`);
    });
  });
  return problems;
}

/** Loads the page and waits until the island has hydrated (Astro drops `ssr` then). */
async function openHydrated(page: Page): Promise<void> {
  await page.goto(PAGE);
  const island = page.locator("astro-island");
  await expect(island).toHaveCount(1);
  await expect(island).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
}

const frame = (page: Page) => page.getByRole("group", { name: "Interactive dashboard on synthetic data" });
// The industry table; the ZIP3 values table inside the <details> has its own tbody rows.
const industryTable = (page: Page) => page.getByTestId("table-scroll");
const firstRowName = (page: Page) => industryTable(page).locator("tbody tr").first().locator("th").innerText();
const captionText = (page: Page) => page.locator("[aria-live='polite']").innerText();

test("hydrates under the production CSP with no console errors or violations", async ({ page }) => {
  const problems = await watchProblems(page);
  await openHydrated(page);
  await expect(frame(page)).toContainText("Synthetic data");
  await expect(frame(page)).toContainText("Periods are fictional: Q4 Y6 is the latest quarter");
  // The server-rendered loading hint is gone once the island has mounted.
  await expect(frame(page).getByText(LOADING_HINT)).toHaveCount(0);
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
  expect(problems).toEqual([]);
});

test("choosing a measure and a column header re-sorts the table and updates the caption", async ({ page }) => {
  await openHydrated(page);
  const before = await firstRowName(page);

  // Profit sorted by percent change has a different leader than the default (revenue, by value)
  // in the seeded synthetic data.
  const column = "Percent change from prior year";
  await page.getByLabel("Measure", { exact: true }).selectOption("profit");
  await page.getByRole("button", { name: column }).click();

  await expect.poll(() => captionText(page)).toContain("percent change from prior year in profit");
  expect(await firstRowName(page)).not.toBe(before);
  await expect(page.locator("th", { has: page.getByRole("button", { name: column }) })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  // The rendered column is in descending order with any "n/a" last. Importing the dashboard
  // library here is not an option: Playwright's loader rejects its JSON geometry imports.
  const index = (await industryTable(page).locator("thead th").allInnerTexts()).findIndex((t) => t.trim() === column);
  expect(index).toBeGreaterThan(0);
  const cells = await industryTable(page)
    .locator("tbody tr")
    .evaluateAll((rows, i) => rows.map((r) => (r.children[i]?.textContent ?? "").trim()), index);
  const values = cells.map((c) => (c === "n/a" ? null : Number(c.replace(/[^\d.-]/g, ""))));
  const present = values.filter((v): v is number => v !== null);
  expect(present.length).toBeGreaterThan(1);
  expect(values.slice(0, present.length)).toEqual([...present].sort((a, b) => b - a));
  expect(values.slice(present.length).every((v) => v === null)).toBe(true);
});

test("every control is reachable by Tab and operable by Enter or Space (Review Focus 4)", async ({ page, browserName }) => {
  // WebKit follows Safari's default: Tab skips buttons and Option-Tab reaches every control.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await openHydrated(page);
  await page.getByLabel("State", { exact: true }).focus();
  const order = ["State", "Measure", "Period", "Industry", "Sort ascending", "Sort descending", "Return to full state"];
  for (const name of order.slice(1)) {
    await page.keyboard.press(tab);
    const focused = await page.evaluate(() => {
      const el = document.activeElement;
      if (el instanceof HTMLSelectElement) return el.labels?.[0]?.textContent ?? "";
      return el?.textContent ?? "";
    });
    expect(focused.trim()).toBe(name);
  }

  // Space on a focused sort button.
  await page.getByRole("button", { name: "Sort ascending" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Sort ascending" })).toHaveAttribute("aria-pressed", "true");

  // Enter on a column header button.
  const cagr = page.getByRole("button", { name: "5-year CAGR" });
  await cagr.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("th", { has: cagr })).toHaveAttribute("aria-sort", "descending");

  // Industry filter, then Return to full state with Enter.
  await page.getByLabel("Industry", { exact: true }).selectOption({ index: 2 });
  await page.getByRole("button", { name: "Return to full state" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Industry", { exact: true })).toHaveValue("");

  // Focusing a row shows its sparkline.
  const row = industryTable(page).locator("tbody tr").first();
  const name = await row.locator("th").innerText();
  await row.focus();
  await expect(page.getByRole("img", { name: new RegExp(`^${name}: revenue by quarter`) })).toBeVisible();
});

test("the map values table opens with Enter on its summary and lists ZIP3 values (Review Focus 4)", async ({ page }) => {
  await openHydrated(page);
  const details = frame(page).locator("details", { has: page.locator("summary", { hasText: "Map values by ZIP3" }) });
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true);
  const rows = details.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(1);
  await expect(rows.first().locator("th")).toHaveText(/^\d{3}$/);
});

test.describe("phone layout at 390 px (Review Focus 3)", () => {
  test.use({ viewport: PHONE });

  test("the map stacks above the table, which scrolls inside its own container with every header unclipped", async ({ page }) => {
    await openHydrated(page);
    const map = await page.getByTestId("map-panel").boundingBox();
    const scroller = page.getByTestId("table-scroll");
    const box = await scroller.boundingBox();
    expect(map && box).toBeTruthy();
    expect(map!.y + map!.height).toBeLessThanOrEqual(box!.y);

    const m = await scroller.evaluate((el) => {
      const c = el.getBoundingClientRect();
      const ths = [...el.querySelectorAll("thead th")].map((th) => {
        const r = th.getBoundingClientRect();
        return { text: (th.textContent ?? "").trim(), left: r.left, top: r.top, bottom: r.bottom, scrollW: th.scrollWidth, clientW: th.clientWidth };
      });
      return { scrollLeft: el.scrollLeft, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, left: c.left, top: c.top, bottom: c.bottom, ths };
    });
    expect(m.scrollLeft).toBe(0);
    expect(m.scrollWidth).toBeGreaterThan(m.clientWidth);
    expect(m.ths).toHaveLength(6);
    for (const th of m.ths) {
      expect(th.left, th.text).toBeGreaterThanOrEqual(m.left - 0.5);
      expect(th.top, th.text).toBeGreaterThanOrEqual(m.top - 0.5);
      expect(th.bottom, th.text).toBeLessThanOrEqual(m.bottom + 0.5);
      // Header text is never truncated inside its own cell.
      expect(th.scrollW, th.text).toBeLessThanOrEqual(th.clientW);
    }
    // The page itself does not scroll sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  });
});

test.describe("without JavaScript (Review Focus 5)", () => {
  test.use({ javaScriptEnabled: false });

  test("the noscript notice, the disclaimer, the questions text and the server-rendered table are visible", async ({ page }) => {
    await page.goto(PAGE);
    // getByText skips <noscript> content, so locate the rendered paragraph directly.
    const notice = frame(page).locator("noscript p");
    await expect(notice).toHaveText(NOSCRIPT);
    await expect(notice).toBeVisible();
    expect((await notice.boundingBox())?.height).toBeGreaterThan(0);
    await expect(page.getByText(DISCLAIMER)).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "The questions it answers" })).toBeVisible();
    await expect(page.getByText(QUESTIONS_PROSE)).toBeVisible();
    await expect(industryTable(page).locator("tbody tr").first()).toBeVisible();
    // Without JavaScript the server-rendered loading hint stays, next to the noscript notice.
    await expect(frame(page).getByText(LOADING_HINT)).toBeVisible();
  });
});

test.describe("Jump to the dashboard", () => {
  for (const viewport of [{ width: 1280, height: 900 }, PHONE]) {
    test(`at ${viewport.width} px it scrolls the dashboard frame into view below the top bar`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openHydrated(page);
      const link = page.getByRole("link", { name: "Jump to the dashboard ↓" });
      await expect(link).toHaveAttribute("href", "#dashboard");
      expect(await link.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(viewport.width);
      await link.click();
      await expect(page).toHaveURL(/#dashboard$/);
      await expect(frame(page)).toHaveAttribute("id", "dashboard");
      await expect(frame(page)).toBeInViewport();
      const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
      await expect.poll(() => frame(page).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  }
});
