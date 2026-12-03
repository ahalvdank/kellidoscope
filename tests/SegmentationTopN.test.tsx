// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useReducer, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Counts every per-company fact lookup the query module makes, so the test measures work, not time.
const { factsSpy } = vi.hoisted(() => ({ factsSpy: { calls: 0 } }));
vi.mock("../src/lib/segmentation/companies", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/segmentation/companies")>();
  return {
    ...actual,
    companyFacts: (...args: Parameters<typeof actual.companyFacts>) => {
      factsSpy.calls += 1;
      return actual.companyFacts(...args);
    },
  };
});

import TopNView from "../src/components/segmentation/TopNView";
import type { Query } from "../src/lib/segmentation/queries";
import { initialView, reduceView, type View } from "../src/lib/segmentation/view";

afterEach(cleanup);

/** TopNView with its own view state, as the island gives it. */
function Harness({ start }: { start: View }): JSX.Element {
  const [view, dispatch] = useReducer(reduceView, start);
  const query = useMemo<Query>(
    () => ({ place: view.place, measure: view.measure, period: view.period, industry: view.industry }),
    [view.place, view.measure, view.period, view.industry],
  );
  const focusArmed = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  return <TopNView view={view} query={query} act={dispatch} armFocus={() => {}} focusArmed={focusArmed} headingRef={headingRef} />;
}

const rankedIds = (): string[] =>
  [...screen.getByTestId("table-scroll").querySelectorAll("tbody tr")].map((r) => r.getAttribute("data-row-id") ?? "");

describe("TopNView", () => {
  it("re-ranks for End and How many without scanning the companies again", () => {
    render(<Harness start={{ ...initialView(), tab: "topn", place: { level: "state", st: "oh" } }} />);
    const top10 = rankedIds();
    expect(top10).toHaveLength(10);
    expect(factsSpy.calls).toBeGreaterThan(0);

    const afterMount = factsSpy.calls;
    fireEvent.click(screen.getByRole("button", { name: "Bottom" }));
    const bottom10 = rankedIds();
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    const bottom5 = rankedIds();
    fireEvent.click(screen.getByRole("button", { name: "Top" }));
    expect(factsSpy.calls).toBe(afterMount);

    expect(bottom10).toHaveLength(10);
    expect(bottom10).not.toEqual(top10);
    expect(bottom5).toEqual(bottom10.slice(0, 5));
    expect(rankedIds()).toEqual(top10.slice(0, 5));

    // Changing what is ranked does scan again.
    fireEvent.click(screen.getByRole("button", { name: "Industries" }));
    expect(factsSpy.calls).toBeGreaterThan(afterMount);
  });
});
