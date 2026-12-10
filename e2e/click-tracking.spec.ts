import { expect, test, type Page } from "@playwright/test";

// Counted clicks reach Vercel's event queue under the production CSP, carrying the ?ref= link tag.
// The local server serves an empty stand-in for Vercel's script, so queued events stay readable.

const queued = (page: Page) =>
  page.evaluate(() => ((window as unknown as { vaq?: ArrayLike<unknown>[] }).vaq ?? []).map((a) => Array.from(a)[1]));

/** Stops links from navigating, so the queue stays on this page. */
const holdLinks = (page: Page) => page.evaluate(() => document.addEventListener("click", (e) => e.preventDefault()));

test("home page clicks queue with the tag from the link", async ({ page }) => {
  await page.goto("/?ref=acme");
  await holdLinks(page);
  await page.locator('a[data-goatcounter-click="hero-track-record"]').click();
  await page.locator('#work a[data-goatcounter-click="work-card"]').first().click();
  await page.locator('#contact a[data-goatcounter-click="linkedin"]').click();
  expect(await queued(page)).toEqual(
    ["hero-track-record", "work-card", "linkedin"].map((name) => ({ name, data: { ref: "acme", page: "/" } })),
  );
});

test("the tag follows the visitor to a trace page, where an island click is queued once", async ({ page }) => {
  await page.goto("/?ref=acme");
  await page.goto("/demos/10k-kb/q/ba-liquidity-and-debt-fy24-fy25/");
  await expect(page.locator("astro-island")).not.toHaveAttribute("ssr", /.*/, { timeout: 10_000 });
  await page.locator(".prose button").filter({ hasText: /^\[\d+\]$/ }).first().click();
  expect(await queued(page)).toEqual([
    { name: "citation", data: { ref: "acme", page: "/demos/10k-kb/q/ba-liquidity-and-debt-fy24-fy25/" } },
  ]);
});
