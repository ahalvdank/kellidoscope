import { expect, test } from "@playwright/test";

// What crawlers and AI agents fetch: robots.txt, the sitemap, /llms*.txt (with the headers
// vercel.json sets) and the JSON-LD in each page's head.

const ORIGIN = "https://portfolio.kellidoscope.com";

test("robots.txt allows everything and names the sitemap index", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toMatch(/User-agent: \*\s+Allow: \//);
  expect(body).toContain(`Sitemap: ${ORIGIN}/sitemap-index.xml`);
});

test("the sitemap index leads to a sitemap listing the home page, case studies and every trace", async ({ request }) => {
  const index = await request.get("/sitemap-index.xml");
  expect(index.status()).toBe(200);
  const sitemapUrl = /<loc>([^<]*sitemap-0\.xml)<\/loc>/.exec(await index.text())?.[1];
  expect(sitemapUrl).toBe(`${ORIGIN}/sitemap-0.xml`);

  const sitemap = await (await request.get("/sitemap-0.xml")).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  for (const path of ["/", "/projects/10k-kb/", "/projects/vc-diligence/", "/projects/portfolio-manager/", "/projects/segmentation-dashboard/", "/projects/catalog-pipelines/", "/projects/wine-platform/", "/demos/10k-kb/"]) {
    expect(urls).toContain(`${ORIGIN}${path}`);
  }
  expect(urls.filter((url) => url.includes("/demos/10k-kb/q/"))).toHaveLength(8);
  expect(urls.every((url) => url.startsWith(`${ORIGIN}/`))).toBe(true);
  expect(urls.some((url) => url.includes("404"))).toBe(false);
});

for (const file of ["/llms.txt", "/llms-full.txt"]) {
  test(`${file} is inline UTF-8 text that search engines are told not to index`, async ({ request }) => {
    const response = await request.get(file);
    expect(response.status()).toBe(200);
    const headers = response.headers();
    expect(headers["content-type"]).toBe("text/plain; charset=utf-8");
    expect(headers["content-disposition"]).toBe("inline");
    expect(headers["x-robots-tag"]).toBe("noindex");
    expect(await response.text()).toMatch(/^# Andrew Kell\n/);
  });
}

test("llms.txt links to pages that exist", async ({ request }) => {
  const text = await (await request.get("/llms.txt")).text();
  const links = [...text.matchAll(/\((https:\/\/portfolio\.kellidoscope\.com[^)]*)\)/g)].map((m) => m[1].replace(ORIGIN, ""));
  expect(links.length).toBeGreaterThan(10);
  for (const path of links) expect((await request.get(path)).status(), path).toBe(200);
});

const MCMASTER_PAGES = ["/projects/segmentation-dashboard/", "/projects/catalog-pipelines/"];

test("llms.txt and llms-full.txt both list the segmentation and catalog case studies", async ({ request }) => {
  for (const file of ["/llms.txt", "/llms-full.txt"]) {
    const text = await (await request.get(file)).text();
    for (const path of MCMASTER_PAGES) expect(text, `${file} ${path}`).toContain(`${ORIGIN}${path}`);
  }
});

test("the llms files describe the segmentation dashboard as it really was", async ({ request }) => {
  // llms.txt lists each page with its description; llms-full.txt carries the page body instead.
  const index = await (await request.get("/llms.txt")).text();
  expect(index).toContain("Andrew Kell built the original dashboard in Tableau; this page shows it on synthetic data");
  for (const file of ["/llms.txt", "/llms-full.txt"]) {
    const text = await (await request.get(file)).text();
    expect(text, file).not.toMatch(/three states|Ohio, Georgia|early stage of|one view of|some marketing|external economic/i);
  }
  const full = await (await request.get("/llms-full.txt")).text();
  expect(full).toContain("roughly 100-person customer service department");
});

test("each new case study's JSON-LD headline is visible text on its page", async ({ page }) => {
  for (const path of MCMASTER_PAGES) {
    await page.goto(path);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.headline, path).toBeTruthy();
    expect((await page.locator("body").innerText()).toLowerCase(), path).toContain(String(ld.headline).toLowerCase());
  }
});

test("the home page's JSON-LD describes one Person that every case study's author points at", async ({ request }) => {
  const ld = async (path: string) => {
    const html = await (await request.get(path)).text();
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map((m) => JSON.parse(m[1]));
    expect(blocks, path).toHaveLength(1);
    return blocks[0];
  };
  const home = await ld("/");
  const person = home["@graph"].find((node: { "@type": string }) => node["@type"] === "Person");
  expect(person["@id"]).toBe(`${ORIGIN}/#person`);
  expect(home["@graph"].find((n: { "@type": string }) => n["@type"] === "ProfilePage").mainEntity).toEqual({ "@id": person["@id"] });

  for (const path of ["/projects/10k-kb/", "/projects/vc-diligence/", "/projects/portfolio-manager/", ...MCMASTER_PAGES]) {
    const study = await ld(path);
    expect(study["@type"], path).toBe("TechArticle");
    expect(study.author, path).toEqual({ "@id": person["@id"] });
    expect(study.url, path).toBe(`${ORIGIN}${path}`);
  }
});

test("canonical, og:url and og:image all use the portfolio host", async ({ request }) => {
  for (const path of ["/", "/projects/10k-kb/", "/demos/10k-kb/"]) {
    const html = await (await request.get(path)).text();
    for (const pattern of [/<link rel="canonical" href="([^"]*)"/, /property="og:url" content="([^"]*)"/, /property="og:image" content="([^"]*)"/]) {
      expect(pattern.exec(html)?.[1], `${path} ${pattern}`).toMatch(/^https:\/\/portfolio\.kellidoscope\.com\//);
    }
  }
});

test("the résumé PDF is served", async ({ request }) => {
  const response = await request.get("/andrew-kell-resume.pdf");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/pdf");
});
