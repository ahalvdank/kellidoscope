import { expect, test, type Page } from "@playwright/test";

// Home page: hero above the fold, Systems outweighing the builds, and the clip lightbox.

const WINE_TRIGGER = 'a[data-clip-open][data-clip-title="Wine journal screen recording"]';

async function openWineClip(page: Page) {
  await page.goto("/");
  const trigger = page.locator(WINE_TRIGGER);
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const dialog = page.locator("dialog#clip-modal");
  await expect(dialog).toBeVisible();
  return { trigger, dialog, video: dialog.locator("video") };
}

test("hero copy, CTAs and the trace card are above the fold at 1440x900", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  for (const locator of [
    page.getByRole("heading", { level: 1 }),
    page.getByRole("list", { name: "Credentials" }),
    page.getByRole("link", { name: /Inspect 10-K Query Traces/ }),
    page.getByRole("link", { name: "View Résumé" }),
    page.getByRole("complementary").filter({ hasText: "QUERY:" }),
  ]) {
    await expect(locator).toBeInViewport({ ratio: 1 });
  }
});

test("Systems takes more page area than the product builds", async ({ page }) => {
  await page.goto("/");
  const area = (id: string) =>
    page.locator(`#${id}`).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.width * r.height;
    });
  expect(await area("systems")).toBeGreaterThan(2 * (await area("builds")));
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
  await expect(dialog.getByRole("heading", { name: "Wine journal screen recording" })).toBeVisible();
  await expect(dialog).toContainText("read-only demo collection");
  await expect(video).toHaveAttribute("src", "/media/wine-journal-clip.mp4");
  await expect(dialog.getByRole("button", { name: /Close/ })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await video.evaluate((v: HTMLVideoElement) => ({ paused: v.paused, src: v.getAttribute("src") }))).toEqual({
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

test("the class-tasting pilot note sits in the clip caption, not on the card", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#builds article").filter({ hasText: "Class tasting" })).not.toContainText("first pilot not yet run");
  await page.locator('a[data-clip-open][data-clip-title="Class tasting screen recording"]').click();
  await expect(page.locator("dialog#clip-modal")).toContainText("first pilot not yet run");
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

test.describe("McMaster case-study links", () => {
  const PAGES = ["/projects/catalog-pipelines", "/projects/segmentation-dashboard"];

  test("the hero and the three Systems cards are unchanged", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("I architect and ship auditable AI systems for high-stakes decisions.");
    await expect(page.locator("#systems article")).toHaveCount(3);
    for (const path of PAGES) await expect(page.locator(`#systems a[href="${path}"]`)).toHaveCount(0);
  });

  test("the Enterprise work band and the McMaster role both link to each page, and each page loads", async ({ page, request }) => {
    await page.goto("/");
    const band = page.locator("#work");
    await expect(band.getByRole("heading", { level: 2, name: "Enterprise work" })).toBeVisible();
    await expect(band.locator("article")).toHaveCount(2);
    const role = page.locator("#background li").filter({ hasText: "McMaster-Carr" });
    await expect(role).toContainText("See the work:");
    await expect(band.locator(`a[href="${PAGES[0]}"]`)).toHaveCount(1);
    await expect(band.locator(`a[href="${PAGES[1]}/#dashboard"]`)).toHaveCount(1);
    for (const path of PAGES) {
      await expect(role.locator(`a[href="${path}"]`)).toHaveCount(1);
      expect((await request.get(`${path}/`)).status(), path).toBe(200);
    }
    // The band sits between Systems and Background.
    const top = (id: string) => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top);
    expect(await top("systems")).toBeLessThan(await top("work"));
    expect(await top("work")).toBeLessThan(await top("background"));
  });

  test("each case-study link has its own label, and none says just Case study", async ({ page }) => {
    await page.goto("/");
    for (const [name, href] of [
      ["How the knowledge base works →", "/projects/10k-kb"],
      ["How the diligence platform works →", "/projects/vc-diligence"],
      ["How the portfolio manager works →", "/projects/portfolio-manager"],
      ["See the pipelines →", "/projects/catalog-pipelines"],
      ["Try the dashboard →", "/projects/segmentation-dashboard/#dashboard"],
    ] as const) {
      await expect(page.getByRole("link", { name, exact: true }), name).toHaveAttribute("href", href);
    }
    await expect(page.locator("main").getByRole("link", { name: /^Case study/ })).toHaveCount(0);
  });

  test("Try the dashboard opens the segmentation page at the dashboard frame", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Try the dashboard →", exact: true }).click();
    await expect(page).toHaveURL(/\/projects\/segmentation-dashboard\/#dashboard$/);
    const frame = page.getByRole("group", { name: "Interactive dashboard on synthetic data" });
    await expect(frame).toBeInViewport();
    const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
    await expect.poll(() => frame.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
  });

  test("the old /#more-work anchor still lands on the Enterprise work band", async ({ page }) => {
    await page.goto("/#more-work");
    await expect(page.locator("#more-work")).toHaveCount(1);
    const heading = page.locator("#work h2");
    await expect(heading).toBeInViewport();
    const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
    await expect.poll(() => heading.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
  });

  test("the Fund I role links to the VC diligence case study", async ({ page }) => {
    await page.goto("/");
    const role = page.locator("#background li").filter({ hasText: "Early-stage CPG venture fund" });
    await expect(role).toContainText("See the work:");
    await expect(role.getByRole("link", { name: "VC deal-diligence platform →" })).toHaveAttribute("href", "/projects/vc-diligence");
  });

  test("the top bar's Work link scrolls to the Enterprise work band with its heading clear of the bar", async ({ page }) => {
    await page.goto("/projects/10k-kb/");
    const bar = page.locator("header.site-topbar");
    await bar.getByRole("link", { name: "Work", exact: true }).click();
    await expect(page).toHaveURL(/\/#work$/);
    const heading = page.locator("#work h2");
    await expect(heading).toHaveText("Enterprise work");
    await expect(heading).toBeInViewport();
    await expect.poll(() => heading.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(
      await bar.evaluate((el) => el.getBoundingClientRect().bottom),
    );
  });

  test("the band and the role links do not overflow at 390 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const selector of ["#work", '#background li:has-text("McMaster-Carr")', '#background li:has-text("Early-stage CPG venture fund")']) {
      const right = await page.locator(selector).evaluate((el) => el.getBoundingClientRect().right);
      expect(right, selector).toBeLessThanOrEqual(390);
    }
  });
});
