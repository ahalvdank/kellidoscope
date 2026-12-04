import { expect, test, type Page } from "@playwright/test";
import { NAV_GROUPS } from "../src/data/navMenu";
import { siteConfig } from "../src/data/siteConfig";

// The Work menu: every page and demo reachable from any page, plus the small portrait in the top bar.

const bar = (page: Page) => page.locator("header.site-topbar");
const arrow = (page: Page) => bar(page).locator("details[data-menu]:not(.site-menu) > summary");
const panel = (page: Page) => bar(page).locator("details[data-menu]:not(.site-menu) > div");
const LINKS = NAV_GROUPS.flatMap((group) => group.links);

test("the arrow beside Work lists every page and demo, and each site link resolves", async ({ page, request }) => {
  await page.goto("/projects/vc-diligence/");
  await expect(panel(page)).toBeHidden();
  await arrow(page).click();
  await expect(panel(page).getByRole("link")).toHaveCount(LINKS.length);
  const box = (await panel(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(panel(page).locator('[aria-current="page"]')).toHaveText("VC deal-diligence platform");
  for (const { href } of LINKS.filter((l) => l.href.startsWith("/"))) {
    const [path, id] = href.split("#");
    const response = await request.get(path);
    expect(response.status(), href).toBe(200);
    if (id) expect(await response.text(), href).toContain(`id="${id}"`);
  }
  await expect(panel(page).getByRole("link", { name: "Wine journal", exact: true })).toHaveAttribute("href", siteConfig.cellarApp);
  await expect(panel(page).getByRole("link", { name: "Wine journal", exact: true })).toHaveAttribute("target", "_blank");
});

test("the menu closes on Escape, on an outside click and on following a link", async ({ page }) => {
  await page.goto("/");
  await arrow(page).click();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(arrow(page)).toBeFocused();
  await arrow(page).click();
  await page.mouse.click(5, 400);
  await expect(panel(page)).toBeHidden();
  await arrow(page).click();
  await panel(page).getByRole("link", { name: "All independent products" }).click();
  await expect(panel(page)).toBeHidden();
  await expect(page.locator("#experiments h2")).toBeInViewport();
});

test("at 768px the open menu stays on screen", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/projects/10k-kb/");
  await arrow(page).click();
  const box = (await panel(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(768);
});

test("on a phone the list sits under Work in the menu and does not overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await bar(page).locator(".site-menu > summary").click();
  await bar(page).getByText("All pages and demos", { exact: true }).click();
  await expect(bar(page).locator(".site-menu").getByRole("link", { name: "Segmentation dashboard" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await bar(page).locator(".site-menu").getByRole("link", { name: "Segmentation dashboard" }).click();
  await expect(page).toHaveURL(/segmentation-dashboard\/#dashboard$/);
});

test("the top bar carries a small portrait on every page", async ({ page }) => {
  for (const path of ["/", "/projects/portfolio-manager/", "/demos/10k-kb/"]) {
    await page.goto(path);
    const thumb = bar(page).locator('img[src="/headshot-thumb.jpg"]');
    await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth), path).toBeGreaterThan(0);
    expect(await thumb.boundingBox(), path).toMatchObject({ width: 28, height: 28 });
  }
});
