import { expect, test } from "@playwright/test";

const PAGE = "/projects/vc-diligence/";
const FRAME = "Synthetic CPG example · illustrative workflow (no real deal data)";
const TABS = [
  { label: "Fact basis", panel: "fact-basis" },
  { label: "Method selection", panel: "method-selection" },
  { label: "Valuation", panel: "valuation" },
  { label: "Revenue quality", panel: "revenue-quality" },
  { label: "Committee review", panel: "committee" },
  { label: "Journal and lesson", panel: "journal" },
];

test.describe("VC diligence workflow preview tabs without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("each tab label shows its panel and hides the others", async ({ page }) => {
    await page.goto(PAGE);
    const frame = page.getByRole("group", { name: FRAME });
    await expect(frame.locator("[data-vc-panel]")).toHaveCount(TABS.length);
    for (const tab of TABS) {
      await frame.locator("label").getByText(tab.label, { exact: true }).click();
      for (const other of TABS) {
        const panel = frame.locator(`[data-vc-panel="${other.panel}"]`);
        if (other.panel === tab.panel) await expect(panel).toBeVisible();
        else await expect(panel).toBeHidden();
      }
    }
  });

  test("radios are keyboard-focusable and ArrowRight moves through all six tabs", async ({ page }) => {
    await page.goto(PAGE);
    const frame = page.getByRole("group", { name: FRAME });
    await frame.getByRole("radio").first().focus();
    await expect(frame.locator(`[data-vc-panel="${TABS[0].panel}"]`)).toBeVisible();
    for (const tab of TABS.slice(1)) {
      await page.keyboard.press("ArrowRight");
      await expect(frame.locator(`[data-vc-panel="${tab.panel}"]`), tab.panel).toBeVisible();
      for (const other of TABS.filter((t) => t !== tab)) {
        await expect(frame.locator(`[data-vc-panel="${other.panel}"]`), other.panel).toBeHidden();
      }
    }
  });
});

test.describe("VC diligence workflow preview at phone width", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the page does not overflow horizontally on any tab", async ({ page }) => {
    await page.goto(PAGE);
    const frame = page.getByRole("group", { name: FRAME });
    for (const tab of TABS) {
      await frame.locator("label").getByText(tab.label, { exact: true }).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });

  test("the Method selection table wraps its reasons instead of scrolling sideways", async ({ page }) => {
    await page.goto(PAGE);
    const frame = page.getByRole("group", { name: FRAME });
    await frame.locator("label").getByText("Method selection", { exact: true }).click();
    const wrapper = frame.locator('[data-vc-panel="method-selection"] .overflow-x-auto');
    const { scroll, client } = await wrapper.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(scroll).toBeLessThanOrEqual(client);
    await expect(frame.locator('[data-vc-panel="method-selection"] td').last()).toBeVisible();
    await page.screenshot({ path: "/tmp/vc-method-selection-390.png", fullPage: false });
  });

  test("the fact table scrolls inside its frame wrapper", async ({ page }) => {
    await page.goto(PAGE);
    const wrapper = page.getByRole("group", { name: FRAME }).locator('[data-vc-panel="fact-basis"] .overflow-x-auto');
    const { scroll, client } = await wrapper.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(scroll).toBeGreaterThan(client);
  });

  test("each IRR table scrolls inside its own wrapper", async ({ page }) => {
    await page.goto(PAGE);
    const frame = page.getByRole("group", { name: FRAME });
    await frame.locator("label").getByText("Valuation", { exact: true }).click();
    for (const years of [3, 5]) {
      const wrapper = frame.locator(`[data-vc-panel="valuation"] .overflow-x-auto:has(> table[data-irr-years="${years}"])`);
      await expect(wrapper).toBeVisible();
      const { scroll, client } = await wrapper.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
      expect(scroll, `${years}-year table`).toBeGreaterThan(client);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("Portfolio manager composite card at phone width", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the page does not overflow horizontally", async ({ page }) => {
    await page.goto("/projects/portfolio-manager/");
    await expect(page.getByRole("group", { name: /^Illustrative composite/ })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test("the portfolio clip slot shows the demo recording with its caption", async ({ page }) => {
  await page.goto("/projects/portfolio-manager/");
  const slot = page.locator('[data-slot="portfolio-clip"]');
  await expect(slot).toHaveCount(1);
  await expect(slot.locator("video")).toHaveAttribute("src", "/media/portfolio-demo-clip.mp4");
  await expect(slot.locator("figcaption")).toBeVisible();
  await expect(slot.locator("figcaption")).toHaveText(
    "Demo mode on synthetic data. Personal research project; not investment advice.",
  );
});

test("the VC diligence page shows the workbook clip with its caption", async ({ page }) => {
  await page.goto(PAGE);
  const slot = page.locator('[data-slot="vc-model-clip"]');
  await expect(slot).toHaveCount(1);
  await expect(slot.locator("video")).toHaveAttribute("src", "/media/vc-model-clip.mp4");
  await expect(slot.locator("video")).toHaveAttribute("poster", "/media/vc-model-clip-poster.jpg");
  await expect(slot.locator("figcaption")).toBeVisible();
  await expect(slot.locator("figcaption")).toHaveText(
    "Screen recording of the synthetic Example Crisps workbook: assumptions, VC method, IRR sensitivity and revenue quality. Every number is invented.",
  );
});

test("the VC diligence page links the synthetic workbook, which downloads as a non-empty xlsx", async ({ page, request }) => {
  await page.goto(PAGE);
  const link = page.getByRole("link", { name: "Download the Example Crisps model (.xlsx, synthetic)", exact: true });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute("href", "/media/example-crisps-model.xlsx");
  await expect(link).toHaveAttribute("download", "");
  await expect(link).toHaveAttribute("data-goatcounter-click", "vc-model-download");
  // The link sits above the synthetic frame, not inside it.
  await expect(page.getByRole("group", { name: FRAME }).getByRole("link", { name: /Example Crisps model/ })).toHaveCount(0);
  const response = await request.get("/media/example-crisps-model.xlsx");
  expect(response.status()).toBe(200);
  const body = await response.body();
  expect(body.length).toBeGreaterThan(1000);
  expect(body.subarray(0, 2).toString("latin1")).toBe("PK");
});

test("the VC diligence page orders the download link, then the workbook clip, then the six-tab frame", async ({ page }) => {
  await page.goto(PAGE);
  const link = page.getByRole("link", { name: "Download the Example Crisps model (.xlsx, synthetic)", exact: true });
  const clip = page.locator('[data-slot="vc-model-clip"]');
  const frame = page.getByRole("group", { name: FRAME });
  await expect(link).toHaveCount(1);
  await expect(clip).toHaveCount(1);
  await expect(frame).toHaveCount(1);
  const tops = await Promise.all([link, clip, frame].map((l) => l.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)));
  expect(tops[0]).toBeLessThan(tops[1]);
  expect(tops[1]).toBeLessThan(tops[2]);
});
