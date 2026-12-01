import { expect, test, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { beat } from "./guards";
import { isLocalUrl } from "./local-only";
import { renderWorkbookViewer } from "./workbook-viewer.mts";

// The synthetic Example Crisps workbook, recorded at desktop size in a dev-only spreadsheet viewer
// (workbook-viewer.html) served from memory on 127.0.0.1. Nothing leaves this machine.
// Run: npx playwright test -c scripts/capture/playwright.capture.config.ts vc-workbook
const SIZE = { width: 1280, height: 800 };

// How public/media/vc-model-clip.mp4 and its poster were made (recorded 2026-12-01 on a machine at load ~350):
//   1. Run this spec; the raw video is scripts/capture/out/<test dir>/video.webm (88.9 s that run).
//   2. The first 34 s were a half-size screencast artifact, so trim there and retime the remaining
//      54.92 s to 44 s (factor 44 / 54.92 = 0.8012, written 0.80 in the commit message):
//        ffmpeg -ss 34 -i video.webm -vf "setpts=0.8012*(PTS-STARTPTS)" -an -c:v libx264 -crf 16 \
//          -preset fast -pix_fmt yuv420p scripts/capture/out/vc-workbook-edit.mp4
//   3. Compress (also writes the default 2 s poster, which step 4 replaces):
//        scripts/compress-clips.sh scripts/capture/out/vc-workbook-edit.mp4 public/media/vc-model-clip.mp4
//   4. Poster: the IRR sensitivity sheet, taken from the final clip:
//        ffmpeg -ss 31.5 -i public/media/vc-model-clip.mp4 -frames:v 1 -q:v 3 public/media/vc-model-clip-poster.jpg
//   5. Review: scripts/capture/contact-sheet.sh public/media/vc-model-clip.mp4 media/review/vc-model-clip-contact.jpg
// A re-recording on an unloaded machine needs no trim or retime (an earlier unloaded run was 27 s): the
// spec logs "tour starts at N s"; use that N for -ss if the video has any lead-in, skip setpts, and
// run step 3 on the trimmed (or raw) file directly.
const WORKBOOK = "public/media/example-crisps-model.xlsx";

test.use({
  viewport: SIZE,
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
  video: { mode: "on", size: SIZE },
});

let server: Server;
let origin: string;

// Recalculate and render before the recorded page exists, so the video has no blank lead-in.
test.beforeAll(async () => {
  const html = await renderWorkbookViewer(WORKBOOK, "Assumptions");
  server = createServer((request, response) => {
    if (request.url !== "/") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

/** Click a cell on the visible sheet and check the formula bar shows its formula (or value). */
async function showCell(page: Page, address: string, expected: RegExp, pause = 1500): Promise<void> {
  await page.locator(`section:not([hidden]) td[data-addr="${address}"]`).click();
  await expect(page.getByLabel("Formula bar")).toHaveText(expected);
  await beat(page, pause);
}

async function openSheet(page: Page, name: string): Promise<void> {
  await page.getByRole("tab", { name, exact: true }).click();
  await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('section:not([hidden]) td[data-addr="A1"]')).toContainText("Synthetic example");
  await beat(page, 1500);
}

test("vc workbook: assumptions, VC method, IRR sensitivity, revenue quality", async ({ page, context }) => {
  test.setTimeout(900_000); // the tour plus video encoding at teardown, which takes minutes on a loaded machine
  const recordingStart = Date.now(); // `page` (the recorded tour) exists from here
  const refused: string[] = [];
  await context.route("**/*", (route) => {
    if (isLocalUrl(route.request().url())) return route.continue();
    refused.push(route.request().url());
    return route.abort();
  });

  await page.goto(origin);
  // The desktop override must win over the shared config's phone defaults.
  expect(await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, touch: "ontouchstart" in window }))).toEqual(
    { w: SIZE.width, h: SIZE.height, dpr: 1, touch: false },
  );
  await expect(page.locator('section:not([hidden]) td[data-addr="A1"]')).toContainText("Synthetic example");
  // Anything before here (blank or half-laid-out frames on a loaded machine) is lead-in; trim it with
  // `ffmpeg -ss <this offset>` before compressing.
  console.log(`vc-workbook capture: tour starts at ${((Date.now() - recordingStart) / 1000).toFixed(2)} s into video.webm`);
  await beat(page, 2000);

  // Assumptions: the inputs (blue), then scroll; the banner rows stay frozen.
  await showCell(page, "B5", /^\$750,000$/);
  await showCell(page, "B15", /^\$15,000,000$/, 1200);
  await page.locator("main").hover();
  await page.mouse.wheel(0, 500);
  await beat(page, 1500);
  await page.mouse.wheel(0, -500);
  await beat(page, 500);

  await openSheet(page, "VC method");
  await showCell(page, "D6", /^=\$B6\*D\$4$/);
  await showCell(page, "D11", /^=ROUND\('Cap table & note'!\$B\$20/, 2500);
  await showCell(page, "D16", /^=D11\/Principal$/);

  await openSheet(page, "IRR sensitivity");
  await showCell(page, "C7", /^=\('VC method'!D11\/Principal\)\^\(1\/\$B\$4\)-1$/, 2500);
  await showCell(page, "C13", /\$B\$10\)-1$/, 2000);

  await openSheet(page, "Revenue quality");
  await showCell(page, "D5", /^=C5\/B5$/);
  await showCell(page, "D14", /^=C14\/B14$/);
  await showCell(page, "B24", /^=B17-B23$/, 2000);

  expect(refused).toEqual([]);
});
