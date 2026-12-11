import { readFileSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copyViolations, PHONE_NUMBER } from "../scripts/copy-rules.mjs";

const RESUME_PDF = join(__dirname, "..", "public", "andrew-kell-resume.pdf");
/** Served as a static download; keep it small enough to open instantly. */
const MAX_BYTES = 1024 * 1024;

const tool = (name: string, ...args: string[]) => spawnSync(name, args, { encoding: "utf8" });
const HAS_POPPLER = tool("pdftotext", "-v").error === undefined && tool("pdfinfo", "-v").error === undefined;

describe("public résumé PDF", () => {
  it("exists and is a PDF under 1 MB", () => {
    const { size } = statSync(RESUME_PDF);
    expect(size).toBeGreaterThan(0);
    expect(size).toBeLessThan(MAX_BYTES);
    expect(readFileSync(RESUME_PDF).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("links to the portfolio, LinkedIn and the contact email", () => {
    const uris = [...readFileSync(RESUME_PDF).toString("latin1").matchAll(/\/URI\s*\(([^)]*)\)/g)].map((m) => m[1]);
    expect(uris).toContain("https://portfolio.kellidoscope.com/");
    expect(uris).toContain("mailto:andrew@kellidoscope.com");
    expect(uris.some((uri) => uri.includes("linkedin.com/in/andrewhkell"))).toBe(true);
  });

  it("links bullet phrases to the matching case studies", () => {
    const uris = [...readFileSync(RESUME_PDF).toString("latin1").matchAll(/\/URI\s*\(([^)]*)\)/g)].map((m) => m[1]);
    for (const slug of ["vc-diligence", "catalog-pipelines", "segmentation-dashboard", "portfolio-manager", "10k-kb"]) {
      expect(uris).toContain(`https://portfolio.kellidoscope.com/projects/${slug}/`);
    }
  });
});

// The résumé is a public file on the site, so its text gets the same guard as a page: no phone
// number, no stale or retired figures, no banned wording. The deal figures Andrew approved for it
// (8 deals, 6 closed, $4M) are exempt; see copy-rules.mjs. Skipped where poppler is not installed.
describe.skipIf(!HAS_POPPLER)("public résumé PDF text layer", () => {
  const text = tool("pdftotext", RESUME_PDF, "-").stdout;

  it("extracts as readable text in reading order, with the header first", () => {
    expect(text.length).toBeGreaterThan(2000);
    expect(text.trimStart().startsWith("ANDREW KELL")).toBe(true);
    expect(text.indexOf("EDUCATION")).toBeLessThan(text.indexOf("PROFESSIONAL EXPERIENCE"));
    expect(text.indexOf("PROFESSIONAL EXPERIENCE")).toBeLessThan(text.indexOf("PROJECTS"));
    expect(text.indexOf("PROJECTS")).toBeLessThan(text.indexOf("SKILLS"));
  });

  it("has no phone number", () => {
    expect(PHONE_NUMBER.test(text)).toBe(false);
  });

  it("passes the banned-copy rules, apart from the approved deal figures", () => {
    expect(copyViolations(text, { resume: true })).toEqual([]);
  });

  it("prints the portfolio address and the current titles", () => {
    expect(text).toContain("portfolio.kellidoscope.com");
    for (const title of ["Research & Strategy Manager", "Product Development Manager", "FP&A Project Manager", "MBA Investment Intern"]) {
      expect(text).toContain(title);
    }
  });

  it("carries none of the retired or unconfirmed claims", () => {
    for (const stale of [/21 FTE/, /~35%/, /Analytics Mgr/, /Fund V\b/, /founded 2 committees/i, /89%/, /\$50M(?! target)/, /some marketing staff/i, /Winter Storm Uri/, /Fed the agents/, /50,000/, /trades some live money/, /Built first demand forecast/]) {
      expect(text).not.toMatch(stale);
    }
  });

  it("names Winter Storm Elliott for the scheduling work (the 2021 storm, Uri, predates the role)", () => {
    expect(text).toContain("during Winter Storm Elliott");
  });

  it("states the retrieval rebuild, and that the portfolio manager trades live money after its governance bars", () => {
    expect(text).toContain("recall@10 43% to 79%");
    expect(text).toContain("trades live money after passing governance bars");
  });

  it("has its Title and Author set", () => {
    const info = tool("pdfinfo", RESUME_PDF).stdout;
    expect(info).toMatch(/^Title:\s+Andrew Kell/m);
    expect(info).toMatch(/^Author:\s+Andrew Kell/m);
    expect(info).toMatch(/^Pages:\s+1$/m);
  });
});

describe("résumé exemption in copyViolations", () => {
  it("lets the approved deal figures through in résumé mode only", () => {
    const line = "Led diligence on 8 deals; 6 closed with $4M deployed";
    expect(copyViolations(line)).toContain("vendor-or-deal-figure");
    expect(copyViolations(line, { resume: true })).toEqual([]);
  });

  it("still applies every other rule in résumé mode", () => {
    expect(copyViolations("I wrote the platform. Call 404-357-9516.", { resume: true }).sort()).toEqual(["phone-number", "wrote-or-coded"]);
  });
});
