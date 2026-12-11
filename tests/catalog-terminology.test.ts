import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogLlmsAppendix } from "../src/lib/catalog/llmsText";

// Andrew, 2026-12-11: the catalog work says "product page", never "presentation" (McMaster's internal term).
// The 10-K traces keep "presentation" where an SEC filing says it ("Basis of Presentation"), so this guard
// covers only the catalog case study, its components, data and the llms appendix.
const ROOT = join(__dirname, "..");
const files = [
  "content/copy-catalog-pipelines.md",
  "content/copy-home.md",
  ...["src/components/catalog", "src/lib/catalog", "src/data/catalog"].flatMap((dir) =>
    readdirSync(join(ROOT, dir)).filter((f) => /\.(ts|tsx|astro)$/.test(f)).map((f) => `${dir}/${f}`)),
  "src/pages/projects/catalog-pipelines.astro",
];

describe("catalog terminology", () => {
  it.each(files)("%s says product page, not presentation", (file) => {
    expect(readFileSync(join(ROOT, file), "utf8")).not.toMatch(/presentation/i);
  });

  it("the llms appendix says product pages", () => {
    const text = catalogLlmsAppendix();
    expect(text).not.toMatch(/presentation/i);
    expect(text).toMatch(/product pages/);
  });
});
