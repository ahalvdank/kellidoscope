import { expect, test, type Page } from "@playwright/test";

// Light and dark: the system setting decides, the top bar toggle overrides it, text stays readable.

const DARK_BG = "rgb(13, 15, 18)";
const LIGHT_BG = "rgb(255, 255, 255)";
const PAGES = [
  "/",
  "/projects/10k-kb/",
  "/projects/vc-diligence/",
  "/projects/catalog-pipelines/",
  "/projects/portfolio-manager/",
  "/projects/segmentation-dashboard/",
  "/projects/wine-platform/",
  "/demos/10k-kb/",
];

const bodyBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const toggle = (page: Page) => page.getByRole("button", { name: /^Color theme:/ });

test("the page follows the system setting, live, with no stored choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  expect(await bodyBg(page)).toBe(DARK_BG);
  await page.emulateMedia({ colorScheme: "light" });
  expect(await bodyBg(page)).toBe(LIGHT_BG);
  await expect(toggle(page)).toHaveAccessibleName("Color theme: System. Switch to Light");
});

test("the toggle overrides the system, is remembered on other pages and returns to System", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await toggle(page).click();
  await toggle(page).click();
  await expect(toggle(page)).toHaveAccessibleName("Color theme: Dark. Switch to System");
  expect(await bodyBg(page)).toBe(DARK_BG);
  await page.goto("/projects/vc-diligence/");
  expect(await bodyBg(page)).toBe(DARK_BG);
  await toggle(page).click();
  expect(await bodyBg(page)).toBe(LIGHT_BG);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();
});

test("a stored Light choice beats a dark system, from the first paint", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    localStorage.setItem("theme", "light");
    document.addEventListener("readystatechange", () => {
      (window as unknown as { early?: string }).early ??= document.documentElement.dataset.theme;
    });
  });
  await page.goto("/");
  expect(await bodyBg(page)).toBe(LIGHT_BG);
  expect(await page.evaluate(() => (window as unknown as { early?: string }).early)).toBe("light");
});

test("printing is light even in dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", media: "print" });
  await page.goto("/projects/10k-kb/");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--editorial-ink").trim())).toBe("#0f172a");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("dark still follows the system and no dead toggle shows", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("[data-theme-toggle]")).toBeHidden();
    expect(await bodyBg(page)).toBe(DARK_BG);
  });
});

test("logos keep their own colors in both themes, with no boxes behind them", async ({ page }) => {
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const logos = await page.getByRole("list", { name: "Credentials" }).getByRole("img").evaluateAll((imgs) =>
      imgs.map((img) => [getComputedStyle(img).backgroundColor, getComputedStyle(img).padding, /brightness|invert|hue|saturate|grayscale/.test(getComputedStyle(img).filter)]),
    );
    expect(logos, colorScheme).toEqual([0, 1, 2, 3].map(() => ["rgba(0, 0, 0, 0)", "0px", false]));
  }
});

/** Visible text whose contrast against its painted background is below the WCAG AA level. */
async function lowContrast(page: Page): Promise<string[]> {
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = !d.closest("header"))));
  return page.evaluate(() => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
    const background = (el: Element) => {
      const layers: number[][] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      return layers.reverse().reduce((under, top) => over(top, under), rgba(getComputedStyle(document.body).backgroundColor));
    };
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bad: string[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("svg, video, [aria-hidden='true'], .sr-only")) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join(" ").trim();
      if (!/[A-Za-z0-9]/.test(own)) continue;
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || style.visibility === "hidden" || !(el as HTMLElement).checkVisibility({ opacityProperty: true })) continue;
      const bg = background(el);
      const fg = over(rgba(style.color), bg);
      const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) bad.push(`${ratio.toFixed(2)} ${el.tagName.toLowerCase()} "${own.slice(0, 40)}" ${el.getAttribute("class")?.slice(0, 60) ?? ""}`);
    }
    return [...new Set(bad)].slice(0, 25);
  });
}

for (const path of PAGES) {
  test(`dark text is readable on ${path}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await lowContrast(page)).toEqual([]);
  });
}

test("the Kellogg logo is Kellogg's official purple lockup in light and its official white lockup in dark", async ({ page }) => {
  for (const [colorScheme, file] of [["light", "/logos/kellogg.png"], ["dark", "/logos/kellogg-white.png"]] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const kellogg = page.getByRole("list", { name: "Credentials" }).getByRole("img", { name: "Kellogg MBA '26" });
    await expect(kellogg, colorScheme).toHaveCount(1);
    await expect(kellogg, colorScheme).toHaveAttribute("src", file);
    await expect.poll(() => kellogg.evaluate((img: HTMLImageElement) => img.naturalWidth), colorScheme).toBeGreaterThan(0);
  }
});
