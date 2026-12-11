import { expect, test, type Page } from "@playwright/test";

// Home page (v5): hero and scope bar on the first screen, the track record as <details> rows, case studies outweighing
// the independent products, a bare contact block. The clip lightbox now lives on the wine platform page.

const WINE_PAGE = "/projects/wine-platform/";
const WINE_TRIGGER = 'a[data-clip-open][data-clip-title="Wine journal & 3D atlas screen recording"]';
const scope = (page: Page) => page.getByRole("region", { name: "Executive scope" });

async function openWineClip(page: Page) {
  await page.goto(WINE_PAGE);
  const trigger = page.locator(WINE_TRIGGER);
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const dialog = page.locator("dialog#clip-modal");
  await expect(dialog).toBeVisible();
  return { trigger, dialog, video: dialog.locator("video") };
}

test("hero copy, CTAs, the portrait and the scope bar are above the fold at 1440x900", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  for (const locator of [
    page.getByRole("heading", { level: 1 }),
    page.getByRole("list", { name: "Credentials" }),
    page.getByRole("link", { name: "See track record & work ↓" }),
    page.getByRole("link", { name: "View Résumé" }),
    scope(page),
    page.getByRole("img", { name: "Andrew Kell" }),
  ]) {
    await expect(locator).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByRole("link", { name: "See track record & work ↓" })).toHaveAttribute("href", "/#leadership");
});

test("the headline keeps its two lines and its 60px size at 1280 and 1440", async ({ page }) => {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveText("Operating & AI leader. From business case to adoption.");
    expect(await h1.evaluate((el) => getComputedStyle(el).fontSize), `${width}`).toBe("60px");
    expect(await h1.locator("span").evaluateAll((spans) => spans.map((s) => s.getClientRects().length)), `${width}`).toEqual([1, 1]);
  }
});

test("the scope bar is three framed columns with no tabs or buttons", async ({ page }) => {
  await page.goto("/");
  await expect(scope(page).getByRole("heading", { level: 2 })).toHaveText(["Team & operating leadership", "0→1 AI rollout & adoption", "Hands-on evals & governance"]);
  await expect(scope(page).locator("button, [role=tab]")).toHaveCount(0);
  const tops = await scope(page).locator("h2").evaluateAll((hs) => hs.map((h) => Math.round(h.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test("the home page no longer quotes the NVIDIA filing; the 10-K case study does", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Live trace")).toHaveCount(0);
  await page.goto("/projects/10k-kb/");
  await expect(page.getByRole("complementary").filter({ hasText: "Live trace" })).toBeVisible();
  await expect(page.getByRole("complementary").filter({ hasText: "Live trace" })).toContainText("$4.5 billion charge");
});

for (const width of [880, 1024, 1280, 1440]) test(`at ${width} px Selected work takes 1.25x the page area of the independent products`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");
  // The grids, not the sections: every chapter band carries the same padding. The first grid in #work holds both pairs.
  const area = (id: string) =>
    page.locator(`#${id} div.grid`).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.width * r.height;
    });
  expect(await area("work")).toBeGreaterThan(1.25 * (await area("experiments")));
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  test(`the opening chapter owns the first screen at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(scope(page)).toBeInViewport({ ratio: 1 });
    // Not even the next band's tint shows: it starts at or below the bottom edge.
    expect(await page.locator("#leadership").evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(size.height);
  });
}

test("the sections run Leadership, Selected systems, Independent products, Let's talk, numbered 01 to 04", async ({ page }) => {
  await page.goto("/");
  const ids = await page.locator("main > section[id]").evaluateAll((sections) => sections.map((s) => s.id));
  expect(ids).toEqual(["leadership", "work", "experiments", "contact"]);
  await expect(page.locator("#leadership h2")).toHaveText("Leadership & track record");
  await expect(page.locator("#work h2")).toHaveText("Selected systems & case studies");
  await expect(page.locator("#experiments h2")).toHaveText("Independent products");
  await expect(page.locator("#contact h2")).toHaveText("Let's talk");
  for (const [id, n] of [["leadership", "01"], ["work", "02"], ["experiments", "03"], ["contact", "04"]]) {
    await expect(page.locator(`#${id} p`).first(), id).toHaveText(n);
  }
});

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

test.describe("track record", () => {
  test("each employer is a closed <details> row whose dated roles are in the HTML", async ({ page }) => {
    await page.goto("/");
    const rows = page.locator("#leadership details");
    await expect(rows).toHaveCount(4);
    for (const row of await rows.all()) await expect(row).not.toHaveAttribute("open", "");
    const html = await page.locator("#leadership").innerHTML();
    for (const text of ["Research &amp; Strategy Manager", "Aug 2025 – Aug 2026", "Strategic Business Analyst", "Dec 2018 – Oct 2020", "Senior Associate (part-time), Early-Stage CPG Fund I", "VC Lab Fellow"]) {
      expect(html).toContain(text);
    }
  });

  test("a summary opens its row by keyboard, showing the roles and the artifact link", async ({ page }) => {
    await page.goto("/");
    const row = page.locator("#leadership li").filter({ hasText: "McMaster-Carr" });
    await row.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(row.locator("details")).toHaveAttribute("open", "");
    await expect(row.getByText("Product Development Manager")).toBeVisible();
    await row.getByRole("link", { name: /Customer segmentation dashboard/ }).click();
    await expect(page).toHaveURL(/\/projects\/segmentation-dashboard\/#dashboard$/);
  });

  test("tags full-time operating, part-time investing and MBA investing apart", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('#leadership li[data-track="Full-Time Operating"]')).toHaveCount(2);
    await expect(page.locator('#leadership li[data-track="MBA Investing"]')).toHaveCount(1);
    await expect(page.locator('#leadership li[data-track="Part-Time Investing"]').filter({ hasText: "Beckett Industries" })).toHaveCount(1);
    await expect(page.locator('#leadership a[href^="/projects/"]')).toHaveCount(2);
  });

  test("the floating How I build sidebar is gone and the principles sit in two columns of four", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    await expect(page.locator("aside#how-i-build, #how-i-build")).toHaveCount(0);
    const columns = page.locator("#principles ol");
    await expect(columns).toHaveCount(2);
    for (const column of await columns.all()) await expect(column.locator("li")).toHaveCount(4);
    const [left, right] = await Promise.all([columns.nth(0).boundingBox(), columns.nth(1).boundingBox()]);
    expect(right!.x).toBeGreaterThan(left!.x + left!.width - 1);
    expect(right!.y).toBeCloseTo(left!.y, 0);
  });
});

test("independent products are three tiles in one row from sm up, with one link each and no clip", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const tiles = page.locator("#experiments article");
  await expect(tiles).toHaveCount(3);
  const tops = await tiles.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  for (const tile of await tiles.all()) {
    await expect(tile.getByRole("link")).toHaveCount(1);
    const frame = (await tile.locator("img").boundingBox())!;
    expect(frame.width / frame.height).toBeCloseTo(1.6, 1);
  }
  await expect(page.locator("#experiments [data-clip-open]")).toHaveCount(0);
  await expect(tiles.nth(0).getByRole("link")).toHaveAttribute("href", WINE_PAGE.replace(/\/$/, ""));
});

test("the contact block is the heading, four links and one logistics line", async ({ page }) => {
  await page.goto("/");
  const contact = page.locator("#contact");
  await expect(contact.getByRole("link")).toHaveText(["andrew@kellidoscope.com", "LinkedIn ↗", "GitHub ↗", "Résumé (PDF) ↗"]);
  await expect(contact).toContainText("Chicago, IL · relocating to Atlanta in early 2027 · open to remote.");
  await expect(contact).not.toContainText("Open to leadership");
});

test("no clip loads before a visitor opens one", async ({ page }) => {
  const videoRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".mp4")) videoRequests.push(request.url());
  });
  await page.goto(WINE_PAGE);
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

test("the wine platform page shows each part's status on its section", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${WINE_PAGE}#map-prints`);
  await expect(page.locator("h2#map-prints")).toBeInViewport();
  for (const status of ["Live demo", "Live", "Studio live · ordering off", "In development"]) await expect(page.getByText(status, { exact: true })).toBeVisible();
});

test("the demo-collection link is counted as demo-cellar", async ({ page }) => {
  await page.goto(WINE_PAGE);
  await expect(page.locator('#apps a[data-goatcounter-click="demo-cellar"]')).toHaveText(/Open the demo collection/);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a Watch demo trigger is a plain link to the clip file", async ({ page }) => {
    await page.goto(WINE_PAGE);
    await expect(page.locator(WINE_TRIGGER)).toHaveAttribute("href", "/media/wine-journal-clip.mp4");
  });

  test("the track record rows open without JavaScript", async ({ page }) => {
    await page.goto("/");
    const row = page.locator("#leadership li").filter({ hasText: "ExxonMobil" });
    await row.locator("summary").click();
    await expect(row.getByText("Commercial Scheduler, North America Ethane & Ethylene")).toBeVisible();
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

test.describe("Selected systems", () => {
  test("four case-study cards in two labeled pairs of equal-height cards, with no diagrams", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#work h3").filter({ hasText: /&/ })).toHaveText(["Organizational rollouts & adoption", "Evaluation harnesses & AI governance"]);
    await expect(page.locator("#work article")).toHaveCount(4);
    await expect(page.locator("#work figure")).toHaveCount(0);
    const boxes = await page.locator("#work article").evaluateAll((cards) =>
      cards.map((c) => c.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), left: Math.round(r.left), height: Math.round(r.height) })),
    );
    expect(boxes[0]).toMatchObject({ top: boxes[1].top, height: boxes[1].height });
    expect(boxes[2]).toMatchObject({ top: boxes[3].top, height: boxes[3].height, left: boxes[0].left });
    expect(boxes[2].top).toBeGreaterThan(boxes[0].top);
  });

  test("each card has one Read case study link, and only the knowledge base a quiet traces link", async ({ page }) => {
    await page.goto("/");
    for (const [name, href] of [
      ["Catalog AI transformation", "/projects/catalog-pipelines"],
      ["VC deal-diligence platform", "/projects/vc-diligence"],
      ["10-K / 10-Q research knowledge base", "/projects/10k-kb"],
      ["AI governance sandbox", "/projects/portfolio-manager"],
    ] as const) {
      // Browsers differ on whether the visually hidden suffix adds a space before its colon.
      const pattern = new RegExp(`^Read case study\\s*: ${name.replace(/[/]/g, "\\/")}\\s*→$`);
      await expect(page.getByRole("link", { name: pattern }), name).toHaveAttribute("href", href);
    }
    await expect(page.locator("#work article").getByRole("link", { name: /^Live query traces/ })).toHaveAttribute("href", "/demos/10k-kb");
    await expect(page.locator("#work article a")).toHaveCount(5);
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

  for (const anchor of ["leadership", "background", "principles", "work", "systems", "more-work", "experiments", "builds", "wine-apps", "contact"]) {
    test(`/#${anchor} lands on its section with the heading clear of the top bar`, async ({ page }) => {
      // Where the jump lands, not how it animates (the smooth-scroll test covers that): with smooth scrolling, WebKit
      // under heavy machine load can take longer than the assertion window to travel 3,000+ px.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`/#${anchor}`);
      const target = page.locator(`#${anchor}`);
      const heading = (await target.locator("h2, h3").count()) > 0 ? target.locator("h2, h3").first() : page.locator("section", { has: target }).locator("h2").first();
      await expect(heading).toBeInViewport();
      const barBottom = await page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
      await expect.poll(() => heading.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(barBottom);
    });
  }

  test("nothing overflows at 390 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const selector of ["#leadership", "#work", "#experiments", "#contact"]) {
      const right = await page.locator(selector).evaluate((el) => el.getBoundingClientRect().right);
      expect(right, selector).toBeLessThanOrEqual(390);
    }
  });
});
