import { describe, expect, it } from "vitest";
import { nextStep, WALKTHROUGH, WALKTHROUGH_END } from "../src/data/walkthrough";

describe("case-study walkthrough", () => {
  it("runs Catalog AI → VC Diligence → 10-K KB → AI Governance Sandbox → Wine Platform → contact", () => {
    expect(WALKTHROUGH.map((step) => step.label)).toEqual(["Catalog AI", "VC Diligence", "10-K KB", "AI Governance Sandbox", "Wine Platform"]);
    expect(nextStep("/projects/catalog-pipelines/")).toEqual(WALKTHROUGH[1]);
    expect(nextStep("/projects/wine-platform/")).toEqual(WALKTHROUGH_END);
    expect(WALKTHROUGH_END).toEqual({ label: "Back to Overview & Contact", href: "/#contact" });
  });

  it("accepts a path with or without its trailing slash", () => {
    expect(nextStep("/projects/vc-diligence")).toEqual(nextStep("/projects/vc-diligence/"));
  });

  it("continues attached pages from their parent case study", () => {
    expect(nextStep("/projects/segmentation-dashboard/")?.label).toBe("VC Diligence");
    expect(nextStep("/demos/10k-kb/")?.label).toBe("AI Governance Sandbox");
  });

  it("returns null off the walkthrough: home, trace pages, unknown paths", () => {
    for (const path of ["/", "/demos/10k-kb/q/nvda-export-control-risk-fy22-fy26/", "/projects/unknown/", "/404"]) expect(nextStep(path), path).toBeNull();
  });
});
