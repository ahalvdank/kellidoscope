import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The case study moved from /projects/beckett-diligence to /projects/vc-diligence. Old links in
// résumés and messages must keep working, so vercel.json redirects both spellings of the old URL.

const ROOT = join(__dirname, "..");

interface Redirect {
  source: string;
  destination: string;
  permanent: boolean;
}

const vercel = JSON.parse(readFileSync(join(ROOT, "vercel.json"), "utf8")) as { redirects?: Redirect[] };
const redirects = vercel.redirects ?? [];

const DESTINATION = "/projects/vc-diligence/";

describe("old case-study URL redirects", () => {
  it.each(["/projects/beckett-diligence", "/projects/beckett-diligence/"])(
    "%s redirects permanently to the VC diligence page",
    (source) => {
      expect(redirects).toContainEqual({ source, destination: DESTINATION, permanent: true });
    },
  );

  it("the redirect destination is a real page", () => {
    expect(existsSync(join(ROOT, "src/pages/projects/vc-diligence.astro"))).toBe(true);
  });
});
