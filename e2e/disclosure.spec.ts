import { expect, test, type Locator, type Page } from "@playwright/test";

// Click-to-open boxes on the text-heavy case studies: closed by default, opened by click or Enter,
// opened by a jump-list entry or a link to a heading inside them, printed open, and no wider than a phone.

const PHONE = { width: 390, height: 844 };

interface Case {
  path: string;
  boxes: string[];
  /** A heading inside a box, with the index of that box. */
  anchor: { id: string; box: number };
  /** An "On this page" entry that targets a heading inside a box, if the page has a jump list. */
  jump?: { text: string; id: string; box: number };
  /** Text that must stay visible with every box closed. */
  visible: string[];
}

const CASES: Case[] = [
  {
    path: "/projects/catalog-pipelines/",
    boxes: ["Click for the step-by-step pipeline diagrams", "Click for the prompt refactor", "Click for known limits"],
    anchor: { id: "attribute-discovery", box: 0 },
    jump: { text: "Prompt refactor", id: "prompt-refactor", box: 1 },
    visible: [
      "Sanitized for portfolio use. Names, tables and data are omitted or synthetic.",
      "cut total copy effort per page by about 75%",
      "the result belongs to the whole system, not to these two pipelines alone",
      "I owned and designed the two pipelines shown here end to end",
    ],
  },
  {
    path: "/projects/10k-kb/",
    boxes: ["Show the other 7 of 12 measured evaluations", "Click for why not a simpler solution", "Click for how the pipeline and its filing signals work", "Click for known limits & sample caveats"],
    anchor: { id: "filing-signals-shadow-mode-only", box: 2 },
    visible: [
      "research knowledge base for SEC filings. I ask it ad-hoc questions",
      "The private corpus holds 973 filings from 186 companies",
      "394,913 text chunks",
      "I ran thirteen questions.",
      "I set the architecture: bitemporal versioning",
      "The public pipeline repository on GitHub",
    ],
  },
  {
    path: "/projects/vc-diligence/",
    boxes: ["Click for valuation methods", "Click for how it works", "Click for how it was evaluated"],
    anchor: { id: "evaluation", box: 2 },
    visible: [
      "All deal data, company names and fund figures omitted.",
      "The sample is small: 4 deals before and 4 after.",
      "Download the Example Crisps model (.xlsx, synthetic)",
      "I designed, directed and approved the platform.",
    ],
  },
  {
    path: "/projects/portfolio-manager/",
    boxes: ["Click for the models: regime encoder, regimes and engines", "Click for safeguards: tax checks and promotion gates"],
    anchor: { id: "the-regime-encoder", box: 0 },
    jump: { text: "Tax awareness", id: "tax-awareness", box: 1 },
    visible: [
      "Personal research project; not investment advice.",
      "Every order needs my approval, given over Telegram, before the system sends it to the broker by API.",
      "What is live and what is gated today",
      "I designed the decision loop and its controls",
      "This page shows no holdings, positions, returns or account values.",
    ],
  },
];

const boxesOf = (page: Page) => page.locator("article details");
const isOpen = (box: Locator) => box.evaluate((el) => (el as HTMLDetailsElement).open);
const openStates = (page: Page) => boxesOf(page).evaluateAll((els) => els.map((el) => (el as HTMLDetailsElement).open));

async function topBarBottom(page: Page): Promise<number> {
  return page.locator("header.site-topbar").evaluate((el) => el.getBoundingClientRect().bottom);
}

for (const c of CASES) {
  test.describe(c.path, () => {
    test("every box is closed by default under its own label, and the headline text stays visible", async ({ page }) => {
      await page.goto(c.path);
      await expect(boxesOf(page).locator(":scope > summary")).toHaveText(c.boxes);
      expect(await openStates(page)).toEqual(c.boxes.map(() => false));
      await expect(page.locator(`#${c.anchor.id}`)).toBeHidden();
      for (const text of c.visible) await expect(page.getByText(text, { exact: false }).first(), text).toBeVisible();
    });

    test("a click opens a box, and Enter on a focused summary opens another with a visible focus ring", async ({ page }) => {
      await page.goto(c.path);
      const first = boxesOf(page).nth(0);
      await first.locator("summary").click();
      expect(await isOpen(first)).toBe(true);
      await expect(first.locator(":scope > div")).toBeVisible();

      const last = boxesOf(page).nth(c.boxes.length - 1);
      const summary = last.locator("summary");
      await summary.focus();
      await page.keyboard.press("Enter");
      expect(await isOpen(last)).toBe(true);
      await expect(last.locator(":scope > div")).toBeVisible();
      await expect(summary).toBeFocused();
      expect(await summary.evaluate((el) => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none")).toBe(true);
      // Enter again closes it.
      await page.keyboard.press("Enter");
      expect(await isOpen(last)).toBe(false);
    });

    test("opening the page with a hash for a heading inside a box opens that box and shows the heading", async ({ page }) => {
      await page.goto(`${c.path}#${c.anchor.id}`);
      const heading = page.locator(`#${c.anchor.id}`);
      await expect.poll(() => isOpen(boxesOf(page).nth(c.anchor.box))).toBe(true);
      await expect(heading).toBeInViewport();
      await expect.poll(async () => (await heading.boundingBox())!.y).toBeGreaterThanOrEqual(await topBarBottom(page));
      // Only the box holding the target opened.
      expect(await openStates(page)).toEqual(c.boxes.map((_, i) => i === c.anchor.box));
    });

    if (c.jump) {
      const jump = c.jump;
      test(`the "${jump.text}" jump-list entry opens its box, also after the box is closed again`, async ({ page }) => {
        await page.goto(c.path);
        const box = boxesOf(page).nth(jump.box);
        const link = page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: jump.text, exact: true });
        await expect(link).toHaveAttribute("href", `#${jump.id}`);
        const heading = page.locator(`#${jump.id}`);
        for (let round = 0; round < 2; round++) {
          if (round === 1) {
            await box.locator("summary").click();
            expect(await isOpen(box)).toBe(false);
            await page.evaluate(() => window.scrollTo(0, 0));
          }
          await link.click();
          await expect(page).toHaveURL(new RegExp(`#${jump.id}$`));
          await expect.poll(() => isOpen(box), `round ${round}`).toBe(true);
          await expect(heading, `round ${round}`).toBeInViewport();
        }
      });
    }

    test("print shows the text of a closed box", async ({ page }) => {
      await page.goto(c.path);
      const supported = await page.evaluate(() => CSS.supports("selector(::details-content)"));
      const heading = page.locator(`#${c.anchor.id}`);
      await expect(heading).toBeHidden();
      await page.emulateMedia({ media: "print" });
      if (supported) {
        await expect(heading).toBeVisible();
        await expect(boxesOf(page).locator("summary").first()).toBeHidden();
      } else {
        // Without ::details-content a closed box cannot print its body, so its label stays on paper.
        await expect(boxesOf(page).locator("summary").first()).toBeVisible();
      }
      expect(await openStates(page)).toEqual(c.boxes.map(() => false));
    });

    test.describe("at 390 px", () => {
      test.use({ viewport: PHONE });

      test("no horizontal page scroll with every box closed or open", async ({ page }) => {
        await page.goto(c.path);
        const width = () => page.evaluate(() => document.documentElement.scrollWidth);
        expect(await width(), "closed").toBeLessThanOrEqual(PHONE.width);
        for (const summary of await boxesOf(page).locator(":scope > summary").all()) await summary.click();
        expect(await openStates(page)).toEqual(c.boxes.map(() => true));
        expect(await width(), "open").toBeLessThanOrEqual(PHONE.width);
      });
    });

    test.describe("without JavaScript", () => {
      test.use({ javaScriptEnabled: false });

      test("a link to a heading inside a box lands on that box, and a click still opens it", async ({ page }) => {
        await page.goto(`${c.path}#${c.anchor.id}`);
        const box = boxesOf(page).nth(c.anchor.box);
        await expect(box).toBeInViewport();
        if (!(await isOpen(box))) await box.locator("summary").click();
        await expect(page.locator(`#${c.anchor.id}`)).toBeVisible();
      });
    });
  });
}
