import { expect, test, type Page } from "@playwright/test";
import { WALKTHROUGH, WALKTHROUGH_END } from "../src/data/walkthrough";

// The top bar's four destinations, the phone menu, and the case-study walkthrough (← All work, Next case study).

const bar = (page: Page) => page.locator("header.site-topbar");

test("the top bar names three home sections plus the résumé, and no Work menu or Query Traces link", async ({ page }) => {
  await page.goto("/projects/vc-diligence/");
  const nav = bar(page).getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link")).toHaveText(["Leadership", "Case Studies", "Contact"]);
  await expect(nav.getByRole("link", { name: "Leadership" })).toHaveAttribute("href", "/#leadership");
  await expect(nav.getByRole("link", { name: "Case Studies" })).toHaveAttribute("href", "/#work");
  await expect(nav.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/#contact");
  await expect(bar(page).getByRole("link", { name: "Résumé", exact: true }).last()).toHaveAttribute("href", "/andrew-kell-resume.pdf");
  await expect(bar(page).getByRole("link", { name: "Query Traces" })).toHaveCount(0);
  await expect(bar(page).locator("details[data-menu]:not(.site-menu)")).toHaveCount(0);
});

test("on a phone the menu lists the same destinations and closes on following a link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await bar(page).locator(".site-menu > summary").click();
  const menu = bar(page).getByRole("navigation", { name: "Mobile" });
  for (const name of ["Leadership", "Case Studies", "Contact", "Résumé"]) await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await menu.getByRole("link", { name: "Leadership" }).click();
  await expect(bar(page).locator(".site-menu")).not.toHaveAttribute("open", "");
  await expect(page.locator("#leadership h2")).toBeInViewport();
});

test("the phone menu closes on Escape and returns focus to its button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const summary = bar(page).locator(".site-menu > summary");
  await summary.click();
  await page.keyboard.press("Escape");
  await expect(bar(page).locator(".site-menu")).not.toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
});

test("the top bar carries a small portrait on every page", async ({ page }) => {
  for (const path of ["/", "/projects/portfolio-manager/", "/demos/10k-kb/"]) {
    await page.goto(path);
    const thumb = bar(page).locator('img[src="/headshot-thumb.jpg"]');
    await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth), path).toBeGreaterThan(0);
    expect(await thumb.boundingBox(), path).toMatchObject({ width: 28, height: 28 });
  }
});

test("the walkthrough leads through every case study in order and ends at the contact section", async ({ page }) => {
  const expected = [...WALKTHROUGH.slice(1), WALKTHROUGH_END];
  for (const [index, step] of WALKTHROUGH.entries()) {
    await page.goto(step.href);
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "← All work" })).toHaveAttribute("href", "/#work");
    const next = page.getByRole("navigation", { name: "Next case study" }).getByRole("link");
    await expect(next, step.href).toHaveText(`${expected[index].label} →`);
    await expect(next, step.href).toHaveAttribute("href", expected[index].href);
  }
  await page.getByRole("navigation", { name: "Next case study" }).getByRole("link").click();
  await expect(page.locator("#contact h2")).toBeInViewport();
});

test("the segmentation page and the trace demo carry the walkthrough; the home page does not", async ({ page }) => {
  for (const [path, next] of [
    ["/projects/segmentation-dashboard/", "VC Diligence →"],
    ["/demos/10k-kb/", "AI Governance Sandbox →"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "← All work" }), path).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Next case study" }).getByRole("link"), path).toHaveText(next);
  }
  await page.goto("/");
  await expect(page.getByRole("link", { name: "← All work" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Next case study" })).toHaveCount(0);
});
