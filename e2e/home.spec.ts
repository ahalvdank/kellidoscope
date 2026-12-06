import { expect, test, type Page } from "@playwright/test";

// Home page: hero and proof strip above the fold, selected work outweighing the independent products, and the clip lightbox.

const WINE_TRIGGER = 'a[data-clip-open][data-clip-title="Wine journal & 3D atlas screen recording"]';

async function openWineClip(page: Page) {
  await page.goto("/");
  const trigger = page.locator(WINE_TRIGGER);
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const dialog = page.locator("dialog#clip-modal");
  await expect(dialog).toBeVisible();
  return { trigger, dialog, video: dialog.locator("video") };
}

test("hero copy, CTAs and the proof strip are above the fold at 1440x900", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  for (const locator of [
    page.getByRole("heading", { level: 1 }),
    page.getByRole("list", { name: "Credentials" }),
    page.getByRole("link", { name: /Inspect 10-K Query Traces/ }),
    page.getByRole("link", { name: "View Résumé" }),
    page.getByRole("complementary").filter({ hasText: "Live trace" }),
    page.getByRole("img", { name: "Andrew Kell" }),
  ]) {
    await expect(locator).toBeInViewport({ ratio: 1 });
  }
});

for (const width of [880, 1024, 1280, 1440]) test(`at ${width} px Selected work takes 1.25x the page area of the independent products`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");
  // The grids, not the sections: every chapter band carries the same padding.
  const area = (id: string) =>
    page.locator(`#${id} div.grid`).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.width * r.height;
    });
  // Cards without diagrams are shorter than v3's, so the margin is 1.25x (it was 2x).
  expect(await area("work")).toBeGreaterThan(1.25 * (await area("experiments")));
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  test(`the opening chapter owns the first screen at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.getByRole("complementary").filter({ hasText: "Live trace" })).toBeInViewport({ ratio: 1 });
    // Not even the next band's tint shows: it starts at or below the bottom edge.
    expect(await page.locator("#work").evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(size.height);
  });
}

test("phone: the headline is on the first screen beside a small portrait", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
  expect(await page.getByRole("img", { name: "Andrew Kell" }).boundingBox()).toMatchObject({ width: 72, height: 72 });
});

test("the credential row shows four logos that load, each named for screen readers", async ({ page }) => {
  await page.goto("/");
  const logos = page.getByRole("list", { name: "Credentials" }).getByRole("img");
  await expect(logos).toHaveCount(4);
  for (const name of ["Georgia Tech ChemE", "Ex-ExxonMobil", "Ex-McMaster-Carr", "Kellogg MBA '26"]) {
    const logo = page.getByRole("img", { name });
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth), name).toBeGreaterThan(0);
  }
  const llms = await (await page.request.get("/llms.txt")).text();
  expect(llms).toContain("Georgia Tech ChemE · Ex-ExxonMobil · Ex-McMaster-Carr · Kellogg MBA '26");
});

test("anchor jumps are smooth only when motion is welcome, and nothing snaps", async ({ page }) => {
  const style = () => page.evaluate(() => [getComputedStyle(document.documentElement).scrollBehavior, getComputedStyle(document.documentElement).scrollSnapType]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  expect(await style()).toEqual(["smooth", "none"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await style()).toEqual(["auto", "none"]);
});

test("no clip loads before a visitor opens one", async ({ page }) => {
  const videoRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".mp4")) videoRequests.push(request.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(videoRequests).toEqual([]);
  await expect(page.locator("dialog#clip-modal video")).not.toHaveAttribute("src", /.+/);
});

test("the clip opens in a modal with its caption and closes on Escape, returning focus and unloading the video", async ({ page }) => {
  const { trigger, dialog, video } = await openWineClip(page);
  await expect(dialog.getByRole("heading", { name: "Wine journal & 3D atlas screen recording" })).toBeVisible();
  await expect(dialog).toContainText("read-only demo collection");
  await expect(video).toHaveAttribute("src", "/media/wine-journal-clip.mp4");
  await expect(dialog.getByRole("button", { name: /Close/ })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  // Polled: the browser hides the dialog and restores focus before the close handler runs.
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => ({ paused: v.paused, src: v.getAttribute("src") }))).toEqual({
    paused: true,
    src: null,
  });
});

test("the clip modal closes on a backdrop click and on the Close button", async ({ page }) => {
  const { dialog } = await openWineClip(page);
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();

  await page.locator(WINE_TRIGGER).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /Close/ }).click();
  await expect(dialog).toBeHidden();
});

for (const size of [
  { width: 1280, height: 900 },
  { width: 1440, height: 900 },
]) {
  test(`at ${size.width} px the wine journal card spans the section above two side-by-side cards`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    const cards = page.locator("#experiments div.grid").first().locator("article");
    await expect(cards).toHaveCount(3);
    const [wine, classTasting, blind] = await Promise.all([0, 1, 2].map(async (i) => (await cards.nth(i).boundingBox())!));
    const grid = (await page.locator("#experiments div.grid").first().boundingBox())!;
    expect(wine.width).toBeCloseTo(grid.width, 0);
    expect(classTasting.y).toBeGreaterThan(wine.y + wine.height - 1);
    expect(blind.y).toBeCloseTo(classTasting.y, 0);
    // Horizontal cards: each card's image sits beside its text.
    for (const i of [0, 1, 2]) {
      const img = (await cards.nth(i).locator("img").boundingBox())!;
      const title = (await cards.nth(i).locator("h3").boundingBox())!;
      expect(title.x).toBeGreaterThan(img.x + img.width - 1);
    }
  });
}

test("each wine entry links to its section of the wine platform page, which shows the same status", async ({ page }) => {
  await page.goto("/");
  const entries = page.locator('#experiments a[href^="/projects/wine-platform/#"]');
  await expect(entries).toHaveCount(4);
  const hrefs = await entries.evaluateAll((links) => links.map((l) => l.getAttribute("href")));
  const statuses = await page.locator("#experiments li [data-entry-status]").allTextContents();
  await page.goto(hrefs[2]!);
  const heading = page.locator(`h2#${hrefs[2]!.split("#")[1]}`);
  await expect(heading).toBeInViewport();
  for (const status of statuses) await expect(page.getByText(status, { exact: true })).toBeVisible();
});

test("the demo-collection link is counted as demo-cellar", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('#experiments a[data-goatcounter-click="demo-cellar"]')).toHaveText(/Open the demo collection/);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a Watch demo trigger is a plain link to the clip file", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(WINE_TRIGGER)).toHaveAttribute("href", "/media/wine-journal-clip.mp4");
  });
});

test("every external link on the home page opens in a new tab with noopener", async ({ page }) => {
  await page.goto("/");
  const bad = await page.locator('a[href^="http"]').evaluateAll((links) =>
    links
      .filter((a) => a.getAttribute("target") !== "_blank" || !/noopener/.test(a.getAttribute("rel") ?? ""))
      .map((a) => a.getAttribute("href")),
  );
  expect(bad).toEqual([]);
});

test.describe("Selected work and background links", () => {
  const PAGES = ["/projects/catalog-pipelines", "/projects/segmentation-dashboard"];

  test("four selected-work cards in an equal-height 2x2 grid, with no diagrams", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Engineer. Operator. Investor. Built to own the whole stack.");
    await expect(page.locator("#work h2")).toHaveText("Selected work");
    await expect(page.locator("#work article")).toHaveCount(4);
    await expect(page.locator("#work figure")).toHaveCount(0);
    const boxes = await page.locator("#work article").evaluateAll((cards) =>
      cards.map((c) => c.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), left: Math.round(r.left), height: Math.round(r.height) })),
    );
    expect(boxes[0]).toMatchObject({ top: boxes[1].top, height: boxes[1].height });
    expect(boxes[2]).toMatchObject({ top: boxes[3].top, height: boxes[3].height, left: boxes[0].left });
    expect(boxes[2].top).toBeGreaterThan(boxes[0].top);
    await expect(page.locator(`#work a[href="${PAGES[0]}"]`)).toHaveCount(1);
  });

  test("the background links only the segmentation dashboard, and both McMaster pages load", async ({ page, request }) => {
    await page.goto("/");
    const role = page.locator("#background li").filter({ hasText: "McMaster-Carr" });
    await expect(role.locator(`a[href="${PAGES[1]}/#dashboard"]`)).toHaveCount(1);
    await expect(page.locator('#background a[href^="/projects/"]')).toHaveCount(1);
    await expect(page.locator("main")).not.toContainText("See the work:");
    await expect(page.locator('#background li[data-track="Full-Time Operating"]')).toHaveCount(2);
    await expect(page.locator('#background li[data-track="MBA Investing"]')).toHaveCount(2);
    await expect(page.locator('#background li[data-track="Part-Time Investing"]').filter({ hasText: "Beckett Industries" })).toHaveCount(1);
    for (const path of PAGES) expect((await request.get(`${path}/`)).status(), path).toBe(200);
  });

  test("repeated card link labels stay distinct to screen readers", async ({ page }) => {
    await page.goto("/");
    for (const [name, href] of [
      ["How it works: 10-K / 10-Q research knowledge base →", "/projects/10k-kb"],
      ["How it works: VC deal-diligence platform →", "/projects/vc-diligence"],
      ["How it works: Portfolio manager →", "/projects/portfolio-manager"],
      ["See the pipelines: Catalog content pipelines →", "/projects/catalog-pipelines"],
    ] as const) {
      // Browsers differ on whether the visually hidden suffix adds a space before its colon.
      const pattern = new RegExp(`^${name.replace(/[/]/g, "\\/").replace(": ", "\\s*: ").replace(" →", "\\s*→")}$`);
      await expect(page.getByRole("link", { name: pattern }), name).toHaveAttribute("href", href);
    }
  });

  test("the dashboard artifact link opens the segmentation page at the dashboard frame", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /^Interactive artifact: Customer segmentation dashboard/ }).click();
    await expect(page).toHaveURL(/\/projects\/segmentation-dashboard\/#dashboard$/);
    const frame = page.getByRole("group", { name: "Interactive dashboard on synthetic data" });
    await expect(frame).toBeInViewport();
    const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
    await expect.poll(() => frame.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
  });

  test("the portrait is a framed 4:5 column in the hero, and appears once", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const portrait = page.getByRole("img", { name: "Andrew Kell" });
    await expect(portrait).toHaveCount(1);
    await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(640);
    const box = (await portrait.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(320);
    expect(box.height / box.width).toBeCloseTo(1.25, 1);
    expect(box.x).toBeGreaterThan((await page.getByRole("heading", { level: 1 }).boundingBox())!.x + 400);
  });

  for (const anchor of ["work", "systems", "more-work", "background", "experiments", "builds", "wine-apps"]) {
    test(`/#${anchor} lands on its section with the heading clear of the top bar`, async ({ page }) => {
      await page.goto(`/#${anchor}`);
      const section = page.locator("section", { has: page.locator(`#${anchor}`) }).or(page.locator(`section#${anchor}`)).first();
      const heading = section.locator("h2").first();
      await expect(heading).toBeInViewport();
      const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
      await expect.poll(() => heading.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
    });
  }

  test("nothing overflows at 390 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const selector of ["#work", "#background", "#experiments"]) {
      const right = await page.locator(selector).evaluate((el) => el.getBoundingClientRect().right);
      expect(right, selector).toBeLessThanOrEqual(390);
    }
  });
});
