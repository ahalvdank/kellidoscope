import { expect, test, type Page } from "@playwright/test";

// The segmentation dashboard island on its case-study page, served with the production CSP.

const PAGE = "/projects/segmentation-dashboard/";
const PHONE = { width: 390, height: 844 };
const NOSCRIPT = "The interactive dashboard needs JavaScript. It shows synthetic data only.";
const DISCLAIMER = /Synthetic data and invented company names\. The original is confidential\./;
const QUESTIONS_PROSE = /how do the performance measures \(revenue, orders, lines per order and profit\) vary/;
const LOADING_HINT = "The interactive controls are loading. If they do not respond, the table shows the default view.";
const SYNTHETIC_COMPANIES = "Synthetic data. Company names are invented.";
const BOXES = [
  { label: "Click for instructions", inside: /Hover over or focus a table row to see its measure over time above the table/ },
  { label: "Click for additional details", inside: QUESTIONS_PROSE },
] as const;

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

/** Loads the page (optionally with a hash) and waits until the island has hydrated (Astro drops `ssr`). */
async function openHydrated(page: Page, hash = ""): Promise<void> {
  await page.goto(`${PAGE}${hash}`);
  const island = page.locator("astro-island");
  await expect(island).toHaveCount(1);
  await expect(island).not.toHaveAttribute("ssr", /.*/, { timeout: 30_000 });
}

const frame = (page: Page) => page.getByRole("group", { name: "Interactive dashboard on synthetic data" });
const table = (page: Page) => page.getByTestId("table-scroll");
const firstRowName = (page: Page) => table(page).locator("tbody tr").first().locator("th").innerText();
const captionText = (page: Page) => frame(page).locator("[aria-live='polite']").innerText();
const breadcrumb = (page: Page) => page.getByRole("navigation", { name: "Map level" });
const currentCrumb = (page: Page) => breadcrumb(page).locator("[aria-current]");
const mapAt = (page: Page, level: string, st?: string) =>
  frame(page).locator(st ? `svg[data-level='${level}'][data-st='${st}']` : `svg[data-level='${level}']`);
const box = (page: Page, label: string) => page.locator("article details", { has: page.locator("summary", { hasText: label }) });
const summary = (page: Page, label: string) => box(page, label).locator(":scope > summary");
const heading3 = (page: Page) => frame(page).getByRole("heading", { level: 3 });

/** Clicks a map shape with the mouse at a point where it is the topmost element. */
async function clickShape(page: Page, id: string): Promise<void> {
  const shape = frame(page).locator(`svg[data-level] path[data-place-id='${id}']`);
  await expect(shape).toHaveCount(1);
  await shape.scrollIntoViewIfNeeded();
  const point = await shape.evaluate((el) => {
    // Of the sample points where the shape is topmost, take the one nearest its centre: points near an
    // edge can land on a neighbour once the browser rounds (WebKit does).
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let best: { x: number; y: number; d: number } | null = null;
    for (let i = 1; i < 12; i++) {
      for (let j = 1; j < 12; j++) {
        const x = r.left + (r.width * i) / 12;
        const y = r.top + (r.height * j) / 12;
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (document.elementFromPoint(x, y) === el && (best === null || d < best.d)) best = { x, y, d };
      }
    }
    return best;
  });
  expect(point, `a clickable point on ${id}`).not.toBeNull();
  await page.mouse.click(point!.x, point!.y);
}

/** Presses Tab (Alt+Tab on WebKit, which skips buttons otherwise) until the focused element's text starts with `text`. */
async function tabTo(page: Page, browserName: string, text: string, max = 150): Promise<void> {
  const key = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(key);
    const focused = await page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
    if (focused.startsWith(text)) return;
  }
  throw new Error(`Tab never reached "${text}"`);
}

const focusedHeading = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return { tag: el?.tagName ?? "", text: (el?.textContent ?? "").trim() };
  });

test("hydrates and drills under the production CSP with no console errors or violations", async ({ page }) => {
  const problems = await watchProblems(page);
  await openHydrated(page);
  await expect(frame(page)).toContainText("Synthetic data");
  await expect(frame(page)).toContainText("Periods are fictional: Q4 Y6 is the latest quarter");
  await expect(frame(page).getByText(LOADING_HINT)).toHaveCount(0);
  await expect(frame(page).getByRole("tablist")).toBeVisible();
  await expect(mapAt(page, "us")).toBeVisible();
  // A state file is fetched from the site's own origin (connect-src 'self').
  await frame(page).getByRole("button", { name: /^Ohio\b/ }).click();
  await expect(mapAt(page, "state", "oh")).toBeVisible();
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
  expect(problems).toEqual([]);
});

test("drills US → Ohio → ZIP3 → county with the mouse, updating breadcrumb, table and hash", async ({ page }) => {
  await openHydrated(page);
  await clickShape(page, "oh");
  await expect(mapAt(page, "state", "oh")).toBeVisible();
  await expect(currentCrumb(page)).toHaveText("Ohio");
  await expect(page).toHaveURL(/#dashboard\/oh$/);

  await clickShape(page, "432");
  await expect(mapAt(page, "zip3")).toBeVisible();
  await expect(currentCrumb(page)).toHaveText("ZIP3 432");
  await expect.poll(() => captionText(page)).toContain("ZIP3 432 in Ohio");

  await clickShape(page, "39049");
  await expect(mapAt(page, "county").locator("path[data-selected='true']")).toHaveCount(1);
  await expect(currentCrumb(page)).toHaveText("Franklin County");
  await expect(breadcrumb(page)).toContainText("ZIP3 432");
  await expect(heading3(page)).toHaveText("Franklin County, Ohio");
  await expect(page).toHaveURL(/#dashboard\/oh\/432\/39049$/);
  await expect.poll(() => captionText(page)).toContain("for the whole county");
  // The county's industry table lists every industry.
  await expect(table(page).locator("tbody tr")).toHaveCount(20);

  // The breadcrumb leads back up.
  await breadcrumb(page).getByRole("button", { name: "Ohio" }).click();
  await expect(mapAt(page, "state", "oh")).toBeVisible();
});

test("drills to a county with the keyboard only; focus lands on each new level's heading", async ({ page, browserName }) => {
  await openHydrated(page);
  await page.getByLabel("State", { exact: true }).focus();
  await tabTo(page, browserName, "Ohio");
  await page.keyboard.press("Enter");
  await expect(mapAt(page, "state", "oh")).toBeVisible();
  expect(await focusedHeading(page)).toEqual({ tag: "H3", text: "Ohio" });

  await tabTo(page, browserName, "ZIP3 432");
  await page.keyboard.press("Enter");
  await expect(currentCrumb(page)).toHaveText("ZIP3 432");
  expect(await focusedHeading(page)).toEqual({ tag: "H3", text: "ZIP3 432 in Ohio" });

  await tabTo(page, browserName, "Franklin County");
  await page.keyboard.press("Space");
  await expect(currentCrumb(page)).toHaveText("Franklin County");
  expect(await focusedHeading(page)).toEqual({ tag: "H3", text: "Franklin County, Ohio" });

  // Focusing an industry row shows its trend.
  await tabTo(page, browserName, (await firstRowName(page)).trim());
  const name = await firstRowName(page);
  await expect(frame(page).getByRole("img", { name: new RegExp(`^${name}: revenue by quarter`) })).toBeVisible();

  // Back up by the breadcrumb, from the keyboard.
  await breadcrumb(page).getByRole("button", { name: "United States" }).focus();
  await page.keyboard.press("Enter");
  await expect(mapAt(page, "us")).toBeVisible();
  expect(await focusedHeading(page)).toEqual({ tag: "H3", text: "United States" });
});

test("choosing an industry lists its companies, labelled as invented; Back returns", async ({ page }) => {
  await openHydrated(page, "#dashboard/oh");
  await frame(page).getByRole("tab", { name: "Industries" }).click();
  await expect(heading3(page)).toHaveText("Industries in Ohio");
  await expect(page.getByLabel("Industry", { exact: true })).toBeDisabled();
  await expect(frame(page).getByText("Industry filter does not apply to this view")).toBeVisible();
  // Showing a trend on hover must not move the table under the pointer.
  const top = () => table(page).evaluate((el) => el.getBoundingClientRect().top - el.closest("[role='tabpanel']")!.getBoundingClientRect().top);
  const before = await top();
  await table(page).getByRole("button", { name: "Manufacturing" }).hover();
  await expect(frame(page).getByRole("img", { name: /^Manufacturing: revenue by quarter/ })).toBeVisible();
  expect(await top()).toBe(before);
  await table(page).getByRole("button", { name: "Manufacturing" }).click();
  await expect(heading3(page)).toHaveText("Manufacturing companies in Ohio");
  await expect(frame(page).getByText(SYNTHETIC_COMPANIES)).toBeVisible();
  await expect(table(page).locator("thead th").first()).toHaveText("Company");
  expect(await table(page).locator("tbody tr").count()).toBeGreaterThan(1);
  await table(page).locator("tbody tr").first().hover();
  const company = await firstRowName(page);
  await expect(frame(page).getByRole("img", { name: new RegExp(`^${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: revenue by quarter`) })).toBeVisible();
  await expect(page).toHaveURL(/#dashboard\/oh\?tab=industries&open=manufacturing$/);

  await frame(page).getByRole("button", { name: /Back to industries/ }).click();
  await expect(heading3(page)).toHaveText("Industries in Ohio");
  await expect(table(page).locator("tbody tr")).toHaveCount(20);
});

test("Bottom 5 customers ranks five customers from the smallest, labelled as invented", async ({ page }) => {
  await openHydrated(page);
  await frame(page).getByRole("tab", { name: "Top / Bottom N" }).click();
  await frame(page).getByRole("button", { name: "Bottom", exact: true }).click();
  await frame(page).getByRole("button", { name: "5", exact: true }).click();
  await expect(heading3(page)).toHaveText("Bottom 5 customers by revenue in the United States");
  await expect(frame(page).getByText(SYNTHETIC_COMPANIES)).toBeVisible();
  await expect(frame(page).getByTestId("topn-count")).toHaveText("5 customers shown.");
  const rows = table(page).locator("tbody tr");
  await expect(rows).toHaveCount(5);
  const values = await rows.evaluateAll((trs) => trs.map((tr) => Number((tr.children[2]?.textContent ?? "").replace(/[^\d.-]/g, ""))));
  expect(values).toEqual([...values].sort((a, b) => a - b));
  await expect(page).toHaveURL(/#dashboard\/us\?tab=topn&end=bottom&n=5$/);
});

test("a deep link to a county restores it and scrolls the dashboard into view below the top bar", async ({ page }) => {
  const problems = await watchProblems(page);
  await openHydrated(page, "#dashboard/oh/432/39049");
  await expect(currentCrumb(page)).toHaveText("Franklin County");
  await expect(breadcrumb(page)).toContainText("ZIP3 432");
  await expect(mapAt(page, "county").locator("path[data-selected='true']")).toHaveCount(1);
  await expect(frame(page)).toBeInViewport();
  const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
  await expect.poll(() => frame(page).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom - 1);
  await expect(page).toHaveURL(/#dashboard\/oh\/432\/39049$/);
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
  expect(problems).toEqual([]);
});

test("a blocked state file shows a readable error, the list keeps working, and Try again draws the state (Review Focus 1)", async ({ page }) => {
  await openHydrated(page);
  let blocked = true;
  await page.route("**/geo/segmentation/ri.json", (route) =>
    blocked ? route.fulfill({ status: 503, body: "unavailable" }) : route.continue(),
  );
  await frame(page).getByRole("button", { name: /^Rhode Island\b/ }).click();
  await expect(frame(page).getByRole("status")).toContainText("The map of Rhode Island could not be loaded");
  await expect(mapAt(page, "us")).toBeVisible();
  await expect(frame(page).getByText("ZIP3 areas in Rhode Island")).toBeVisible();
  await expect(table(page).locator("tbody tr")).toHaveCount(20);

  blocked = false;
  const retry = frame(page).getByRole("button", { name: "Try again" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(mapAt(page, "state", "ri")).toBeVisible();
  await expect(frame(page).getByRole("button", { name: "Try again" })).toHaveCount(0);
  expect((await focusedHeading(page)).tag).toBe("H3");
});

test("at 1280 px the industry table shows all five columns beside the map, without sideways scroll", async ({ page }) => {
  for (const hash of ["", "#dashboard/oh/432", "#dashboard/oh/432/39049"]) {
    await openHydrated(page, hash);
    await expect(table(page).locator("tbody tr")).toHaveCount(20);
    const m = await table(page).evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(m.scroll, hash || "US").toBeLessThanOrEqual(m.client);
    const map = await page.getByTestId("map-panel").boundingBox();
    const box = await table(page).boundingBox();
    expect(map!.x + map!.width, `map left of table ${hash}`).toBeLessThanOrEqual(box!.x);
  }
});

test("at 1280 px map value labels are about 11 px on screen at every level", async ({ page }) => {
  for (const [hash, level] of [
    ["", "us"],
    ["#dashboard/oh", "state"],
    ["#dashboard/oh/432", "zip3"],
  ] as const) {
    await openHydrated(page, hash);
    const svg = mapAt(page, level);
    await expect(svg).toBeVisible();
    await expect(svg.locator("text[data-label-for]").first()).toBeVisible();
    // Labels are sized after the map is measured, so poll until the measured size is in place.
    await expect
      .poll(
        () =>
          svg.evaluate((el: SVGSVGElement) => {
            const size = Number(el.querySelector("g[font-size]")!.getAttribute("font-size"));
            return Math.round(size * el.getScreenCTM()!.a * 10) / 10;
          }),
        { message: `label size on screen ${hash || "US"}` },
      )
      .toBeCloseTo(11, 0);
  }
});

test("choosing a measure and a column header re-sorts the table and updates the caption", async ({ page }) => {
  await openHydrated(page);
  const before = await firstRowName(page);
  const column = "Percent change from prior year";
  await page.getByLabel("Measure", { exact: true }).selectOption("profit");
  await table(page).getByRole("button", { name: column }).click();
  await expect.poll(() => captionText(page)).toContain("percent change from prior year in profit");
  expect(await firstRowName(page)).not.toBe(before);
  const header = table(page).locator("th", { has: page.getByRole("button", { name: column }) });
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await expect(header).toContainText("▼");
  const index = (await table(page).locator("thead th").allInnerTexts()).findIndex((t) => t.startsWith(column));
  expect(index).toBeGreaterThan(0);
  const cells = await table(page)
    .locator("tbody tr")
    .evaluateAll((rows, i) => rows.map((r) => (r.children[i]?.textContent ?? "").trim()), index);
  const values = cells.map((c) => (c === "n/a" ? null : Number(c.replace(/[^\d.-]/g, ""))));
  const present = values.filter((v): v is number => v !== null);
  expect(present.length).toBeGreaterThan(1);
  expect(values.slice(0, present.length)).toEqual([...present].sort((a, b) => b - a));
});

test("every control is reachable by Tab in order and operable by Enter or Space", async ({ page, browserName }) => {
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await openHydrated(page);
  await page.getByLabel("State", { exact: true }).focus();
  const order = ["Measure", "Period", "Industry", "Sort ascending", "Sort descending", "Return to geography", "Geography"];
  for (const name of order) {
    await page.keyboard.press(tab);
    const focused = await page.evaluate(() => {
      const el = document.activeElement;
      if (el instanceof HTMLSelectElement) return el.labels?.[0]?.textContent ?? "";
      return el?.textContent ?? "";
    });
    expect(focused.trim()).toBe(name);
  }
  // Arrow keys move between tabs.
  await page.keyboard.press("ArrowRight");
  await expect(frame(page).getByRole("tab", { name: "Industries" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(frame(page).getByRole("tab", { name: "Geography" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Sort ascending" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Sort ascending" })).toHaveAttribute("aria-pressed", "true");
  const cagr = table(page).getByRole("button", { name: "5-year CAGR" });
  await cagr.focus();
  await page.keyboard.press("Enter");
  await expect(table(page).locator("th", { has: page.getByRole("button", { name: "5-year CAGR" }) })).toHaveAttribute("aria-sort", "descending");
});

test.describe("phone layout at 390 px", () => {
  test.use({ viewport: PHONE });

  test("the map stacks above the table, the table scrolls in its own box, and the page never overflows", async ({ page }) => {
    await openHydrated(page);
    for (const step of ["us", "oh", "432"]) {
      if (step !== "us") await frame(page).getByRole("button", { name: new RegExp(`^(ZIP3 )?${step === "oh" ? "Ohio" : step}\\b`) }).click();
      if (step === "oh") await expect(mapAt(page, "state", "oh")).toBeVisible();
      if (step === "432") await expect(mapAt(page, "zip3")).toBeVisible();
      const map = await page.getByTestId("map-panel").boundingBox();
      const box = await table(page).boundingBox();
      expect(map && box).toBeTruthy();
      expect(map!.y + map!.height, step).toBeLessThanOrEqual(box!.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), step).toBeLessThanOrEqual(PHONE.width);
    }
    const m = await table(page).evaluate((el) => {
      const c = el.getBoundingClientRect();
      const ths = [...el.querySelectorAll("thead th")].map((th) => {
        const r = th.getBoundingClientRect();
        return { text: (th.textContent ?? "").trim(), left: r.left, scrollW: th.scrollWidth, clientW: th.clientWidth };
      });
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, left: c.left, ths };
    });
    expect(m.scrollWidth).toBeGreaterThan(m.clientWidth);
    expect(m.ths).toHaveLength(6);
    for (const th of m.ths) {
      expect(th.left, th.text).toBeGreaterThanOrEqual(m.left - 0.5);
      expect(th.scrollW, th.text).toBeLessThanOrEqual(th.clientW);
    }
    const tops = await frame(page).getByRole("tab").evaluateAll((tabs) => tabs.map((t) => Math.round(t.getBoundingClientRect().top)));
    expect(new Set(tops).size, "tabs on one row").toBe(1);
    for (const name of ["Industries", "Top / Bottom N"]) {
      await frame(page).getByRole("tab", { name }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(PHONE.width);
    }
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the noscript notice, the disclaimer and the server-rendered map and table are visible, and the boxes open", async ({ page }) => {
    await page.goto(PAGE);
    // getByText skips <noscript> content, so locate the rendered paragraph directly.
    const notice = frame(page).locator("noscript p");
    await expect(notice).toHaveText(NOSCRIPT);
    await expect(notice).toBeVisible();
    await expect(page.getByText(DISCLAIMER)).toBeVisible();
    for (const { label, inside } of BOXES) {
      await expect(page.getByText(inside), label).toBeHidden();
      await summary(page, label).click();
      await expect(page.getByText(inside), label).toBeVisible();
    }
    await expect(page.getByRole("heading", { level: 2, name: "The questions it answers" })).toBeVisible();
    await expect(mapAt(page, "us")).toBeVisible();
    await expect(table(page).locator("tbody tr").first()).toBeVisible();
    await expect(frame(page).getByText(LOADING_HINT)).toBeVisible();
  });
});

test.describe("instructions and details boxes", () => {
  test("are closed by default, with their text in the page but not on screen", async ({ page }) => {
    await openHydrated(page);
    await expect(page.locator("article details")).toHaveCount(BOXES.length);
    for (const { label, inside } of BOXES) {
      await expect(box(page, label), label).not.toHaveAttribute("open", /.*/);
      await expect(summary(page, label), label).toBeVisible();
      await expect(box(page, label).getByText(inside), label).toBeHidden();
    }
    await expect(page.getByRole("heading", { level: 2, name: "My role" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Jump to the dashboard/ })).toHaveCount(0);
  });

  for (const how of ["click", "Enter"] as const) {
    test(`open and close by ${how}`, async ({ page }) => {
      await openHydrated(page);
      for (const { label, inside } of BOXES) {
        const toggle = async () => {
          if (how === "click") return summary(page, label).click();
          await summary(page, label).focus();
          await page.keyboard.press("Enter");
        };
        await toggle();
        await expect(box(page, label).getByText(inside), label).toBeVisible();
        await toggle();
        await expect(box(page, label).getByText(inside), label).toBeHidden();
      }
    });
  }

  test("a summary reached by Tab shows a focus outline", async ({ page, browserName }) => {
    await openHydrated(page);
    const key = browserName === "webkit" ? "Alt+Tab" : "Tab";
    const target = summary(page, BOXES[0].label);
    for (let i = 0; i < 30 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press(key);
    await expect(target).toBeFocused();
    expect(await target.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  });

  for (const viewport of [{ width: 1280, height: 900 }, PHONE]) {
    test(`at ${viewport.width} px the dashboard starts on the first screen and open boxes never overflow`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openHydrated(page);
      const top = await frame(page).evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      expect(top).toBeLessThan(viewport.height);
      for (const { label } of BOXES) await summary(page, label).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });

    test(`at ${viewport.width} px the bare #dashboard anchor scrolls the frame into view below the top bar`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openHydrated(page, "#dashboard");
      await expect(frame(page)).toHaveAttribute("id", "dashboard");
      await expect(frame(page)).toBeInViewport();
      const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
      await expect.poll(() => frame(page).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
    });
  }
});
