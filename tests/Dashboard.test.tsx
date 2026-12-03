// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StateShapes } from "../src/data/segmentation/states";

const { loadMock } = vi.hoisted(() => ({ loadMock: vi.fn<(st: string) => Promise<StateShapes>>() }));
vi.mock("../src/data/segmentation/states", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/data/segmentation/states")>()),
  loadStateGeo: loadMock,
}));

// Imported after the mock so the island loads state shapes through the controllable loader.
import { LOADING_HINT } from "../src/components/LoadingHint";
import IndustryTable from "../src/components/segmentation/IndustryTable";
import { COMPANY_LIMIT, SYNTHETIC_COMPANIES } from "../src/components/segmentation/IndustriesView";
import SegmentationDashboard, { FALLBACK_GAP_MS, FULL_IDLE_MS, eachWhenIdle } from "../src/components/segmentation/SegmentationDashboard";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { LATEST } from "../src/lib/segmentation/generate";
import { caption, companyRows, industryRows, sortRows, topN, type Query } from "../src/lib/segmentation/queries";

const OHIO = { level: "state", st: "oh" } as const;
const ZIP3 = { level: "zip3", st: "oh", zip3: "432" } as const;
const COUNTY = { level: "county", st: "oh", county: "39049", zip3: "432" } as const;
const SYNTH_FILE = (st: string): StateShapes => JSON.parse(readFileSync(`public/geo/segmentation/${st}.json`, "utf8"));

const query = (over: Partial<Query> = {}): Query => ({
  place: { level: "us" },
  measure: "revenue",
  period: LATEST,
  industry: null,
  ...over,
});

beforeEach(() => {
  loadMock.mockReset();
  loadMock.mockImplementation(async (st) => SYNTH_FILE(st));
  window.history.replaceState(null, "", "/projects/segmentation-dashboard/");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/projects/segmentation-dashboard/");
});

/** Lets pending promise callbacks (state shapes) and the React updates they cause run. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const table = (): HTMLTableElement => screen.getByTestId("table-scroll").querySelector("table")!;
const bodyRows = (): HTMLTableRowElement[] => [...table().querySelectorAll<HTMLTableRowElement>("tbody tr")];
const rowNames = (): string[] => bodyRows().map((r) => r.querySelector("th")!.textContent ?? "");
const crumbs = (): string => screen.getByRole("navigation", { name: "Map level" }).textContent ?? "";
const current = (): string => screen.getByRole("navigation", { name: "Map level" }).querySelector("[aria-current]")!.textContent ?? "";
const listButton = (name: string): HTMLElement => screen.getByRole("button", { name: new RegExp(`^${name}\\b`) });
const tab = (name: string): HTMLElement => screen.getByRole("tab", { name });
const noCrumbs = (): boolean => screen.queryByRole("navigation", { name: "Map level" }) === null;
const industrySelect = (): HTMLSelectElement => screen.getByLabelText("Industry") as HTMLSelectElement;
const FILTER_NOTE = "Industry filter does not apply to this view";

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("SegmentationDashboard: tabs", () => {
  it("has a tablist of three tabs, Geography selected, and switches panels on click", () => {
    render(<SegmentationDashboard />);
    const tabs = within(screen.getByRole("tablist")).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Geography", "Industries", "Top / Bottom N"]);
    expect(tab("Geography").getAttribute("aria-selected")).toBe("true");
    const panel = screen.getByRole("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(tab("Geography").id);
    expect(tab("Geography").getAttribute("aria-controls")).toBe(panel.id);

    fireEvent.click(tab("Industries"));
    expect(tab("Industries").getAttribute("aria-selected")).toBe("true");
    expect(tab("Geography").getAttribute("aria-selected")).toBe("false");
    expect(screen.getByRole("heading", { level: 3, name: "Industries in the United States" })).toBeTruthy();
  });

  it("moves between tabs with the arrow keys, one tab stop for the list", () => {
    render(<SegmentationDashboard />);
    expect(tab("Geography").tabIndex).toBe(0);
    expect(tab("Industries").tabIndex).toBe(-1);
    tab("Geography").focus();
    fireEvent.keyDown(tab("Geography"), { key: "ArrowRight" });
    expect(tab("Industries").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("Industries"));
    fireEvent.keyDown(tab("Industries"), { key: "End" });
    expect(tab("Top / Bottom N").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tab("Top / Bottom N"), { key: "ArrowRight" });
    expect(tab("Geography").getAttribute("aria-selected")).toBe("true");
  });
});

describe("SegmentationDashboard: geography drill", () => {
  it("starts at the US with the map caption, the synthetic-data label and the period note", () => {
    render(<SegmentationDashboard />);
    const live = screen.getByText(caption(query(), "value"));
    expect(live.closest("[aria-live='polite']")).not.toBeNull();
    expect(screen.getAllByText(/Synthetic data/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Periods are fictional: Q4 Y6 is the latest quarter/)).toBeTruthy();
    // At the US level there is nothing to go back to, so no breadcrumb repeats the heading.
    expect(noCrumbs()).toBe(true);
    expect(screen.getAllByText("United States", { selector: "span, h3" })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 2, name: `Revenue, ${LATEST}` })).toBeTruthy();
    expect(screen.getByText("Color scale and sort: Revenue")).toBeTruthy();
    expect(screen.getByRole("img", { name: /^Map of the United States by state/ })).toBeTruthy();
    expect(rowNames()).toEqual(sortRows(industryRows(query()), "value", "desc").map((r) => r.name));
  });

  it("state, ZIP3 and county each update the breadcrumb, the heading and the industry table", async () => {
    render(<SegmentationDashboard />);
    fireEvent.click(listButton("Ohio"));
    await settle();
    expect(current()).toBe("Ohio");
    expect(screen.getByRole("heading", { level: 3, name: "Ohio" })).toBeTruthy();
    expect(rowNames()).toEqual(sortRows(industryRows(query({ place: OHIO })), "value", "desc").map((r) => r.name));
    expect(document.querySelector("svg[data-level='state'][data-st='oh']")).not.toBeNull();

    fireEvent.click(listButton("ZIP3 432"));
    await settle();
    expect(crumbs()).toMatch(/United States.*Ohio.*ZIP3 432/);
    expect(current()).toBe("ZIP3 432");
    const zipRows = sortRows(industryRows(query({ place: ZIP3 })), "value", "desc");
    expect(rowNames()).toEqual(zipRows.map((r) => r.name));

    fireEvent.click(listButton("Franklin County"));
    await settle();
    expect(current()).toBe("Franklin County");
    expect(crumbs()).toMatch(/Ohio.*ZIP3 432.*Franklin County/);
    expect(screen.getByRole("heading", { level: 3, name: "Franklin County, Ohio" })).toBeTruthy();
    // No place list at the county level; the map highlights the county; the table is the county's.
    expect(screen.queryByText(/^Counties in ZIP3/)).toBeNull();
    expect(document.querySelector("svg[data-level='county'] path[data-selected='true']")).not.toBeNull();
    const countyRows = sortRows(industryRows(query({ place: COUNTY })), "value", "desc");
    expect(rowNames()).toEqual(countyRows.map((r) => r.name));
    expect(countyRows).not.toEqual(zipRows);
    expect(screen.getByText(/for the whole county/, { selector: "[aria-live]" })).toBeTruthy();

    // The breadcrumb leads back up.
    fireEvent.click(within(screen.getByRole("navigation", { name: "Map level" })).getByRole("button", { name: "Ohio" }));
    expect(current()).toBe("Ohio");
  });

  it("choosing a place from the keyboard moves focus to the new level's heading, not to the page", async () => {
    render(<SegmentationDashboard />);
    const ohio = listButton("Ohio");
    ohio.focus();
    fireEvent.click(ohio);
    await settle();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "Ohio" }));

    const crumb = within(screen.getByRole("navigation", { name: "Map level" })).getByRole("button", { name: "United States" });
    crumb.focus();
    fireEvent.click(crumb);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "United States" }));
  });

  it("a state file that fails shows Try again; retrying draws the state and keeps focus in the dashboard", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    loadMock.mockRejectedValueOnce(new Error("HTTP 503"));
    render(<SegmentationDashboard />);
    fireEvent.click(listButton("Rhode Island"));
    await settle();
    expect(screen.getByRole("status").textContent).toMatch(/map of Rhode Island could not be loaded/);
    expect(warn).toHaveBeenCalledTimes(1);
    // The list and the industry table still work while the map is unavailable.
    expect(screen.getByText("ZIP3 areas in Rhode Island")).toBeTruthy();
    expect(bodyRows()).toHaveLength(INDUSTRIES.length);

    const retry = screen.getByRole("button", { name: "Try again" });
    retry.focus();
    fireEvent.click(retry);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "Rhode Island" }));
    await settle();
    expect(document.querySelector("svg[data-level='state'][data-st='ri']")).not.toBeNull();
  });

  it("a late load for an earlier state never replaces the current one (Review Focus 5)", async () => {
    const loads = new Map<string, Deferred<StateShapes>>();
    loadMock.mockImplementation((st) => {
      const d = deferred<StateShapes>();
      loads.set(st, d);
      return d.promise;
    });
    render(<SegmentationDashboard />);
    fireEvent.click(listButton("Ohio"));
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "tx" } });
    await settle();
    expect(current()).toBe("Texas");
    loads.get("tx")!.resolve(SYNTH_FILE("tx"));
    await settle();
    expect(document.querySelector("svg[data-level='state'][data-st='tx']")).not.toBeNull();
    loads.get("oh")!.resolve(SYNTH_FILE("oh"));
    await settle();
    expect(document.querySelector("svg[data-level='state'][data-st='tx']")).not.toBeNull();
    expect(document.querySelector("svg[data-st='oh']")).toBeNull();
    expect(current()).toBe("Texas");
  });

  it("hovering or focusing an industry row shows its trend", () => {
    render(<SegmentationDashboard />);
    const [first, second] = bodyRows();
    const nameOf = (r: HTMLTableRowElement) => r.querySelector("th")!.textContent!;
    fireEvent.mouseEnter(first);
    expect(screen.getByRole("img", { name: new RegExp(`^${nameOf(first)}: revenue by quarter`) })).toBeTruthy();
    fireEvent.focus(second);
    expect(screen.getByRole("img", { name: new RegExp(`^${nameOf(second)}: revenue by quarter`) })).toBeTruthy();
    expect(screen.queryByRole("img", { name: new RegExp(`^${nameOf(first)}: revenue by quarter`) })).toBeNull();
  });

  it("sorting by a header re-sorts the rows, sets aria-sort and the arrow, and a second click flips it", () => {
    render(<SegmentationDashboard />);
    const header = () => screen.getByRole("button", { name: "Change from five years ago" });
    fireEvent.click(header());
    expect(rowNames()).toEqual(sortRows(industryRows(query()), "changeFive", "desc").map((r) => r.name));
    expect(header().closest("th")!.getAttribute("aria-sort")).toBe("descending");
    expect(header().textContent).toContain("▼");
    expect(screen.getByRole("button", { name: "Revenue" }).closest("th")!.getAttribute("aria-sort")).toBe("none");
    expect(screen.getByText(/change from five years ago in revenue/)).toBeTruthy();
    fireEvent.click(header());
    expect(header().closest("th")!.getAttribute("aria-sort")).toBe("ascending");
    expect(header().textContent).toContain("▲");
  });

  it("the state select jumps to a state, and Return to geography clears the filter and the opened industry", async () => {
    render(<SegmentationDashboard />);
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "tx" } });
    await settle();
    expect(current()).toBe("Texas");
    fireEvent.change(screen.getByLabelText("Industry"), { target: { value: INDUSTRIES[3].id } });
    fireEvent.click(tab("Industries"));
    fireEvent.click(screen.getByRole("button", { name: INDUSTRIES[0].name }));
    fireEvent.click(screen.getByRole("button", { name: "Return to geography" }));
    await settle();
    expect(tab("Geography").getAttribute("aria-selected")).toBe("true");
    expect((screen.getByLabelText("Industry") as HTMLSelectElement).value).toBe("");
    expect(current()).toBe("Texas");
  });
});

describe("SegmentationDashboard: industries", () => {
  it("clicking an industry lists its companies with the synthetic label; Back returns and focuses the heading", () => {
    render(<SegmentationDashboard />);
    fireEvent.click(tab("Industries"));
    const mining = INDUSTRIES.find((i) => i.id === "mining")!;
    const open = screen.getByRole("button", { name: mining.name });
    open.focus();
    fireEvent.click(open);

    const heading = screen.getByRole("heading", { level: 3, name: `${mining.name} companies in the United States` });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText(SYNTHETIC_COMPANIES)).toBeTruthy();
    const all = sortRows(companyRows(query(), mining.id), "value", "desc");
    expect(all.length).toBeGreaterThan(COMPANY_LIMIT);
    expect(rowNames()).toEqual(all.slice(0, COMPANY_LIMIT).map((r) => r.name));
    expect(screen.getByText(new RegExp(`Showing the first ${COMPANY_LIMIT} of`))).toBeTruthy();

    // A company's trend on hover.
    fireEvent.mouseEnter(bodyRows()[0]);
    expect(screen.getByRole("img", { name: new RegExp(`^${all[0].name}: revenue by quarter`) })).toBeTruthy();

    const back = screen.getByRole("button", { name: /Back to industries/ });
    back.focus();
    fireEvent.click(back);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "Industries in the United States" }));
    expect(bodyRows()).toHaveLength(INDUSTRIES.length);
  });

  it("in a county the company list is every company of the industry there", () => {
    window.history.replaceState(null, "", "#dashboard/oh/432/39049?tab=industries");
    render(<SegmentationDashboard />);
    const ind = INDUSTRIES.find((i) => companyRows(query({ place: COUNTY }), i.id).length > 0)!;
    fireEvent.click(screen.getByRole("button", { name: ind.name }));
    const expected = sortRows(companyRows(query({ place: COUNTY }), ind.id), "value", "desc");
    expect(rowNames()).toEqual(expected.map((r) => r.name));
    expect(screen.getByText(SYNTHETIC_COMPANIES)).toBeTruthy();
  });

  it("disables the industry filter on the Industries tab with a note, and restores it on Geography", () => {
    render(<SegmentationDashboard />);
    fireEvent.change(industrySelect(), { target: { value: "mining" } });
    fireEvent.click(tab("Industries"));
    expect(industrySelect().disabled).toBe(true);
    expect(industrySelect().value).toBe("mining");
    expect(screen.getByText(FILTER_NOTE)).toBeTruthy();
    expect(industrySelect().getAttribute("aria-describedby")).toBe(screen.getByText(FILTER_NOTE).id);
    fireEvent.click(tab("Geography"));
    expect(industrySelect().disabled).toBe(false);
    expect(industrySelect().value).toBe("mining");
    expect(screen.queryByText(FILTER_NOTE)).toBeNull();
  });

  it("industry rows are reached through their name buttons, one tab stop per row", () => {
    render(<SegmentationDashboard />);
    fireEvent.click(tab("Industries"));
    for (const r of bodyRows()) {
      expect(r.hasAttribute("tabindex")).toBe(false);
      const button = r.querySelector("th button")!;
      expect(button.getAttribute("type")).toBe("button");
    }
    // Focus on the button bubbles to the row, which shows the trend.
    const button = bodyRows()[2].querySelector<HTMLButtonElement>("th button")!;
    fireEvent.focus(button);
    expect(screen.getByRole("img", { name: new RegExp(`^${button.textContent}: revenue by quarter`) })).toBeTruthy();
  });
});

describe("SegmentationDashboard: Top / Bottom N", () => {
  const count = () => screen.getByTestId("topn-count").textContent ?? "";

  it("the toggles change the rows and the count; customers carry the synthetic label", () => {
    render(<SegmentationDashboard />);
    fireEvent.click(tab("Top / Bottom N"));
    const opts = { kind: "customers", direction: "top", n: 10, column: "value" } as const;
    expect(rowNames()).toEqual(topN(query(), opts).map((r) => r.name));
    expect(count()).toBe("10 customers shown.");
    expect(screen.getByText(SYNTHETIC_COMPANIES)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Top 10 customers by revenue in the United States" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Bottom" }));
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(screen.getByRole("button", { name: "Bottom" }).getAttribute("aria-pressed")).toBe("true");
    expect(rowNames()).toEqual(topN(query(), { ...opts, direction: "bottom", n: 5 }).map((r) => r.name));
    expect(bodyRows()).toHaveLength(5);
    expect(count()).toBe("5 customers shown.");

    fireEvent.click(screen.getByRole("button", { name: "Industries" }));
    fireEvent.click(screen.getByRole("button", { name: "20" }));
    expect(rowNames()).toEqual(topN(query(), { ...opts, kind: "industries", direction: "bottom", n: 20 }).map((r) => r.name));
    expect(screen.queryByText(SYNTHETIC_COMPANIES)).toBeNull();
    // Ranks run 1..n.
    expect(bodyRows().map((r) => r.querySelector("td")!.textContent)).toEqual(bodyRows().map((_, i) => String(i + 1)));
  });

  it("ranks by any column header and never shows a row whose ranked value is n/a (Review Focus 4)", () => {
    render(<SegmentationDashboard />);
    fireEvent.click(tab("Top / Bottom N"));
    fireEvent.click(screen.getByRole("button", { name: "Percent change from prior year" }));
    fireEvent.click(screen.getByRole("button", { name: "20" }));
    const expected = topN(query(), { kind: "customers", direction: "top", n: 20, column: "pctPrior" });
    expect(rowNames()).toEqual(expected.map((r) => r.name));
    const index = [...table().querySelectorAll("thead th")].findIndex((th) => th.textContent?.startsWith("Percent change"));
    for (const r of bodyRows()) expect(r.children[index].textContent).not.toBe("n/a");

    // Q1 Y1 has no prior year: nothing can be ranked, and the count says so instead of an empty table.
    fireEvent.change(screen.getByLabelText("Period"), { target: { value: "Q1 Y1" } });
    expect(screen.queryByTestId("table-scroll")).toBeNull();
    expect(count()).toMatch(/^No customers in the United States have a value for percent change from prior year in revenue/);
  });

  it("shows fewer than N with the real count when a small place has fewer ranked rows", () => {
    const ranked = (industry: string) =>
      topN(query({ place: COUNTY, industry }), { kind: "customers", direction: "top", n: 20, column: "value" });
    const industry = INDUSTRIES.map((i) => i.id).find((id) => ranked(id).length > 0 && ranked(id).length < 20)!;
    expect(industry).toBeDefined();
    window.history.replaceState(null, "", `#dashboard/oh/432/39049?tab=topn&n=20&industry=${industry}`);
    render(<SegmentationDashboard />);
    const rows = ranked(industry);
    expect(bodyRows()).toHaveLength(rows.length);
    const name = INDUSTRIES.find((i) => i.id === industry)!.name;
    expect(count()).toMatch(new RegExp(`^Only ${rows.length} ${name} customers in Franklin County, Ohio have a value for revenue in ${LATEST}`));
    expect(screen.getByRole("heading", { level: 3, name: `Top 20 ${name} customers by revenue in Franklin County, Ohio` })).toBeTruthy();
  });

  it("customer rankings name the industry filter in the heading, the count and the caption", () => {
    window.history.replaceState(null, "", "#dashboard/oh?tab=topn&industry=manufacturing");
    render(<SegmentationDashboard />);
    const rows = topN(query({ place: OHIO, industry: "manufacturing" }), { kind: "customers", direction: "top", n: 10, column: "value" });
    expect(rowNames()).toEqual(rows.map((r) => r.name));
    expect(screen.getByRole("heading", { level: 3, name: "Top 10 Manufacturing customers by revenue in Ohio" })).toBeTruthy();
    expect(count()).toMatch(/Manufacturing customers/);
    expect(screen.getByText(/^Top 10 Manufacturing customers by revenue in Ohio, /, { selector: "[aria-live]" })).toBeTruthy();
    expect(industrySelect().disabled).toBe(false);
    expect(screen.queryByText(FILTER_NOTE)).toBeNull();
  });

  it("industry rankings disable the industry filter with a note, keeping the chosen value", () => {
    window.history.replaceState(null, "", "#dashboard/oh?tab=topn&industry=manufacturing");
    render(<SegmentationDashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Industries" }));
    expect(industrySelect().disabled).toBe(true);
    expect(industrySelect().value).toBe("manufacturing");
    expect(screen.getByText(FILTER_NOTE)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Top 10 industries by revenue in Ohio" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Customers" }));
    expect(industrySelect().disabled).toBe(false);
  });

  it("the Whole US control resets the scope", () => {
    window.history.replaceState(null, "", "#dashboard/oh?tab=topn");
    render(<SegmentationDashboard />);
    const reset = screen.getByRole("button", { name: "Whole US" });
    reset.focus();
    fireEvent.click(reset);
    expect(screen.queryByRole("button", { name: "Whole US" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: /in the United States$/ }));
  });
});

describe("SegmentationDashboard: URL hash", () => {
  it("writes the view into the hash once the user changes it, without a history entry", async () => {
    render(<SegmentationDashboard />);
    const length = window.history.length;
    expect(window.location.hash).toBe("");
    fireEvent.click(listButton("Ohio"));
    await settle();
    expect(window.location.hash).toBe("#dashboard/oh");
    fireEvent.click(tab("Top / Bottom N"));
    expect(window.location.hash).toBe("#dashboard/oh?tab=topn");
    expect(window.history.length).toBe(length);
  });

  it("restores a linked view after mounting, from the first render's initial view", async () => {
    window.history.replaceState(null, "", "#dashboard/oh/432/39049?tab=industries&measure=orders");
    // The server renders the initial view; the hash is applied only after hydration.
    expect(renderToString(<SegmentationDashboard />)).toContain(caption(query(), "value"));
    render(<SegmentationDashboard />);
    await settle();
    expect(tab("Industries").getAttribute("aria-selected")).toBe("true");
    expect(current()).toBe("Franklin County");
    expect(crumbs()).toMatch(/ZIP3 432/);
    expect((screen.getByLabelText("Measure") as HTMLSelectElement).value).toBe("orders");
    expect(window.location.hash).toBe("#dashboard/oh/432/39049?tab=industries&measure=orders");
  });

  it("never writes the initial view over an incoming dashboard link", async () => {
    window.history.replaceState(null, "", "#dashboard/oh/432?measure=orders");
    const replace = vi.spyOn(window.history, "replaceState");
    render(<SegmentationDashboard />);
    await settle();
    expect(replace.mock.calls.map((c) => String(c[2]))).toEqual([]);
    expect(window.location.hash).toBe("#dashboard/oh/432?measure=orders");
    expect(current()).toBe("ZIP3 432");
  });

  it("scrolls the dashboard frame into view for a linked view only", () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      render(<SegmentationDashboard />);
      expect(scroll).not.toHaveBeenCalled();
      cleanup();
      window.history.replaceState(null, "", "#dashboard/oh");
      render(<SegmentationDashboard />);
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      // jsdom has no scrollIntoView of its own.
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("leaves another anchor alone until the user changes the view", () => {
    window.history.replaceState(null, "", "#work");
    render(<SegmentationDashboard />);
    expect(window.location.hash).toBe("#work");
    expect(noCrumbs()).toBe(true);
    fireEvent.click(tab("Industries"));
    expect(window.location.hash).toBe("#dashboard/us?tab=industries");
  });

  /** Sets the hash as a clicked link would and fires hashchange. */
  function followLink(hash: string): void {
    window.history.replaceState(null, "", hash);
    act(() => {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
  }

  it("follows a later dashboard link; the bare #dashboard jump link keeps the view and writes it back", async () => {
    render(<SegmentationDashboard />);
    followLink("#dashboard/tx");
    await settle();
    expect(current()).toBe("Texas");
    expect(window.location.hash).toBe("#dashboard/tx");
    followLink("#dashboard");
    expect(current()).toBe("Texas");
    expect(window.location.hash).toBe("#dashboard/tx");
  });

  it("leaves a bare #dashboard jump link alone while the dashboard does not own the hash", () => {
    render(<SegmentationDashboard />);
    followLink("#dashboard");
    expect(window.location.hash).toBe("#dashboard");
    expect(noCrumbs()).toBe(true);
  });

  it("writes a later link back in canonical form, and the next change is written too", async () => {
    render(<SegmentationDashboard />);
    followLink("#dashboard/oh/999?tab=nope");
    await settle();
    expect(current()).toBe("Ohio");
    expect(window.location.hash).toBe("#dashboard/oh");
    fireEvent.click(tab("Industries"));
    expect(window.location.hash).toBe("#dashboard/oh?tab=industries");
  });

  it("falls back to the nearest valid place for an unknown hash, never a blank island (Review Focus 2)", () => {
    window.history.replaceState(null, "", "#dashboard/oh/999/00000?tab=nope&n=7");
    render(<SegmentationDashboard />);
    expect(current()).toBe("Ohio");
    expect(tab("Geography").getAttribute("aria-selected")).toBe("true");
    expect(bodyRows()).toHaveLength(INDUSTRIES.length);
    // An N other than 5, 10 or 20 falls back to 10.
    fireEvent.click(tab("Top / Bottom N"));
    expect(screen.getByRole("button", { name: "10" }).getAttribute("aria-pressed")).toBe("true");
    expect(bodyRows()).toHaveLength(10);
  });
});

describe("SegmentationDashboard: loading and controls", () => {
  it("server markup carries the loading hint, and it is gone once the island has mounted", () => {
    expect(renderToString(<SegmentationDashboard />)).toContain(LOADING_HINT);
    render(<SegmentationDashboard />);
    expect(screen.queryByText(LOADING_HINT)).toBeNull();
  });

  it("every control is a native, tabbable button or select", () => {
    render(<SegmentationDashboard />);
    const controls = [
      ...["State", "Measure", "Period", "Industry"].map((l) => screen.getByLabelText(l)),
      ...screen.getAllByRole("button"),
    ];
    for (const c of controls) {
      expect(["BUTTON", "SELECT"]).toContain(c.tagName);
      expect((c as HTMLButtonElement).disabled).toBe(false);
      if (c.tagName === "BUTTON") expect(c.getAttribute("type")).toBe("button");
    }
    for (const r of bodyRows()) expect(r.tabIndex).toBe(0);
    for (const th of within(table()).getAllByRole("columnheader")) expect(th.getAttribute("scope")).toBe("col");
  });
});

describe("IndustryTable", () => {
  it("shows n/a for null and non-finite cells, never NaN or Infinity", () => {
    const rows = [
      { id: "a", name: "A", cells: { value: Number.NaN, changePrior: Infinity, pctPrior: -Infinity, changeFive: null, cagr: 0.05 } },
    ];
    render(
      <IndustryTable
        rows={rows}
        measure="revenue"
        column="value"
        sortDir="desc"
        nameHeader="Industry"
        caption="Test"
        onSort={() => {}}
        onActivateRow={() => {}}
        activeRowId={null}
      />,
    );
    const cells = [...bodyRows()[0].querySelectorAll("td")].map((c) => c.textContent);
    expect(cells).toEqual(["n/a", "n/a", "n/a", "n/a", "+5.0%"]);
  });
});

describe("eachWhenIdle", () => {
  /** A controllable requestIdleCallback: each test hands out idle periods with chosen time left. */
  let pending: Map<number, IdleRequestCallback>;
  let nextId: number;
  function installIdle(): void {
    pending = new Map();
    nextId = 1;
    window.requestIdleCallback = ((cb: IdleRequestCallback) => {
      pending.set(nextId, cb);
      return nextId++;
    }) as typeof window.requestIdleCallback;
    window.cancelIdleCallback = (id: number) => {
      pending.delete(id);
    };
  }
  /** Runs the one pending idle callback with `left` ms remaining in the period. */
  function idlePeriod(left: number): void {
    expect(pending.size).toBe(1);
    const [[id, cb]] = [...pending];
    pending.delete(id);
    cb({ didTimeout: false, timeRemaining: () => left });
  }
  afterEach(() => {
    delete (window as Partial<Window>).requestIdleCallback;
    delete (window as Partial<Window>).cancelIdleCallback;
    vi.useRealTimers();
  });

  it("does one item per idle period, and the first only in a nearly full period", () => {
    installIdle();
    const done: number[] = [];
    eachWhenIdle([1, 2, 3], (n) => done.push(n));
    idlePeriod(FULL_IDLE_MS - 1);
    expect(done).toEqual([]);
    idlePeriod(50);
    expect(done).toEqual([1]);
    idlePeriod(50);
    idlePeriod(50);
    expect(done).toEqual([1, 2, 3]);
    expect(pending.size).toBe(0);
  });

  it("waits for a period with as much time left as the last item took", () => {
    installIdle();
    // Each item appears to take 30 ms.
    let clock = 0;
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    const done: number[] = [];
    eachWhenIdle([1, 2], (n) => {
      clock += 30;
      done.push(n);
    });
    idlePeriod(50);
    idlePeriod(20);
    expect(done).toEqual([1]);
    idlePeriod(30);
    expect(done).toEqual([1, 2]);
  });

  it("cancel stops the remaining work", () => {
    installIdle();
    const done: number[] = [];
    const cancel = eachWhenIdle([1, 2, 3], (n) => done.push(n));
    idlePeriod(50);
    cancel();
    expect(pending.size).toBe(0);
    expect(done).toEqual([1]);
  });

  it("without requestIdleCallback, runs one item every FALLBACK_GAP_MS", () => {
    vi.useFakeTimers();
    const done: number[] = [];
    const cancel = eachWhenIdle([1, 2, 3], (n) => done.push(n));
    vi.advanceTimersByTime(FALLBACK_GAP_MS - 1);
    expect(done).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(done).toEqual([1]);
    vi.advanceTimersByTime(FALLBACK_GAP_MS);
    expect(done).toEqual([1, 2]);
    cancel();
    vi.advanceTimersByTime(FALLBACK_GAP_MS * 4);
    expect(done).toEqual([1, 2]);
  });
});
