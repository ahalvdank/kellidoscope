#!/usr/bin/env node
// Draws the share images link previews show (og:image) into public/. Run after changing their text:
//   node scripts/make-og-images.mjs
// The PNGs are committed; the build does not run this.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { webkit } from "@playwright/test";

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));
export const SIZE = { width: 1200, height: 630 };

export const IMAGES = [
  {
    file: "og-default.png",
    eyebrow: "Strategy Through Applied AI",
    title: "Andrew Kell",
    line: "Engineer. Operator. Investor. Built to own the whole stack.",
    chips: ["10-K knowledge base", "VC diligence platform", "Portfolio manager"],
    address: "portfolio.kellidoscope.com",
  },
  {
    file: "og-10k-demo.png",
    eyebrow: "10-K query traces",
    title: "Check the answer against the filing",
    line: "Replayable answers over SEC filings, each citing its filing and section.",
    chips: ["Citations", "Source passages", "Audit notes"],
    address: "portfolio.kellidoscope.com/demos/10k-kb",
  },
];

const html = ({ eyebrow, title, line, chips, address }) => `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Newsreader:opsz,wght@6..72,500&display=swap" rel="stylesheet">
<style>
  html,body{margin:0;width:${SIZE.width}px;height:${SIZE.height}px;overflow:hidden}
  body{box-sizing:border-box;padding:72px 80px;background:#ffffff;color:#0f172a;font-family:Inter,system-ui,sans-serif;
       display:flex;flex-direction:column;border-top:14px solid #7c2d37}
  .eyebrow{align-self:flex-start;font:600 22px Inter,system-ui,sans-serif;letter-spacing:0.08em;text-transform:uppercase;
           color:#7c2d37;background:#fdf2f4;border:2px solid #f5c6ce;border-radius:4px;padding:10px 20px}
  h1{margin:40px 0 0;font-family:Newsreader,Georgia,serif;font-optical-sizing:auto;font-weight:500;
     font-size:${title.length > 20 ? 66 : 104}px;line-height:1.05;letter-spacing:-0.015em}
  p{margin:24px 0 0;font-size:34px;line-height:1.35;color:#475569;max-width:960px}
  .chips{display:flex;gap:16px;margin-top:auto}
  .chip{font:500 22px Inter,system-ui,sans-serif;background:#fff;border:2px solid #cbd5e1;border-radius:4px;padding:12px 18px}
  .address{margin-top:28px;font:600 24px Inter,system-ui,sans-serif;color:#7c2d37}
</style></head><body>
  <div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${line}</p>
  <div class="chips">${chips.map((chip) => `<span class="chip">${chip}</span>`).join("")}</div>
  <div class="address">${address}</div>
</body></html>`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: SIZE });
  for (const image of IMAGES) {
    await page.setContent(html(image), { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(PUBLIC, image.file) });
    console.log(`wrote public/${image.file}`);
  }
  await browser.close();
}
