// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { LOADING_HINT } from "../src/components/LoadingHint";
import SegmentationDashboard from "../src/components/segmentation/SegmentationDashboard";
import { formatCell } from "../src/components/segmentation/format";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { STATES, getGeo } from "../src/data/segmentation/states";
import { caption, initialState, industryRows, reduce, zipValues, type DashboardState } from "../src/lib/segmentation/dashboard";

afterEach(cleanup);

const NO_DATA_FILL = "url(#seg-no-data)";

function mapPaths(): SVGPathElement[] {
  return [...screen.getByRole("img", { name: /map of/i }).querySelectorAll<SVGPathElement>("path[data-zip3]")];
}

/** The industry table (the ZIP3 values table inside the <details> is separate). */
function industryTable(): HTMLTableElement {
  return screen.getByTestId("table-scroll").querySelector("table")!;
}

function bodyRows(): HTMLTableRowElement[] {
  return [...industryTable().querySelectorAll<HTMLTableRowElement>("tbody tr")];
}

function zipTable(): HTMLTableElement {
  return document.querySelector<HTMLTableElement>("details table")!;
}

/** [ZIP3, shown value] for each row of the ZIP3 values table. */
function zipTableRows(): [string, string][] {
  return [...zipTable().querySelectorAll("tbody tr")].map((r) => [
    r.querySelector("th")!.textContent ?? "",
    r.querySelector("td")!.textContent ?? "",
  ]);
}

function firstCellNames(): string[] {
  return bodyRows().map((r) => r.querySelector("th, td")!.textContent ?? "");
}

function header(name: string | RegExp): HTMLTableCellElement {
  return screen.getByRole("button", { name }).closest("th") as HTMLTableCellElement;
}

function select(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("SegmentationDashboard", () => {
  it("shows the initial caption, the synthetic-data label and the fictional-period note", () => {
    render(<SegmentationDashboard />);
    const live = screen.getByText(caption(initialState()));
    expect(live.closest("[aria-live='polite']")).not.toBeNull();
    expect(screen.getAllByText(/Synthetic data/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Periods are fictional: Q4 Y6 is the latest quarter/)).toBeTruthy();
  });

  it("renders one table row per industry and one map region per ZIP3 of the first state", () => {
    render(<SegmentationDashboard />);
    expect(bodyRows()).toHaveLength(INDUSTRIES.length);
    expect(mapPaths()).toHaveLength(getGeo(STATES[0].id).regions.length);
  });

  it("sorting by the five-year change header re-sorts rows and sets aria-sort on that header only", () => {
    render(<SegmentationDashboard />);
    const before = firstCellNames();
    fireEvent.click(screen.getByRole("button", { name: "Change from five years ago" }));
    const expected = industryRows(reduce(initialState(), { type: "column", value: "changeFive" })).map((r) => r.name);
    expect(firstCellNames()).toEqual(expected);
    expect(firstCellNames()).not.toEqual(before);

    expect(header("Change from five years ago").getAttribute("aria-sort")).toBe("descending");
    for (const name of ["Revenue", "Change from prior year", "Percent change from prior year", "5-year CAGR"]) {
      expect(header(name).getAttribute("aria-sort")).toBe("none");
    }
    // The caption follows the selected column.
    expect(screen.getByText(/change from five years ago in revenue/)).toBeTruthy();

    // Clicking it again flips the direction.
    fireEvent.click(screen.getByRole("button", { name: "Change from five years ago" }));
    expect(header("Change from five years ago").getAttribute("aria-sort")).toBe("ascending");
  });

  it("the sort-direction buttons flip the order and report aria-pressed", () => {
    render(<SegmentationDashboard />);
    const asc = screen.getByRole("button", { name: "Sort ascending" });
    const desc = screen.getByRole("button", { name: "Sort descending" });
    expect(desc.getAttribute("aria-pressed")).toBe("true");
    expect(asc.getAttribute("aria-pressed")).toBe("false");
    const before = firstCellNames();
    fireEvent.click(asc);
    expect(asc.getAttribute("aria-pressed")).toBe("true");
    expect(firstCellNames()).toEqual(industryRows(reduce(initialState(), { type: "sortDir", value: "asc" })).map((r) => r.name));
    expect(firstCellNames()).not.toEqual(before);
  });

  it("the value column header is labelled with the current measure", () => {
    render(<SegmentationDashboard />);
    expect(screen.getByRole("button", { name: "Revenue" })).toBeTruthy();
    select("Measure", "orders");
    expect(screen.getByRole("button", { name: "Orders" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Revenue" })).toBeNull();
  });

  it("selecting a second state changes the number of map regions", () => {
    render(<SegmentationDashboard />);
    const second = STATES[1];
    expect(getGeo(second.id).regions.length).not.toBe(getGeo(STATES[0].id).regions.length);
    select("State", second.id);
    expect(mapPaths()).toHaveLength(getGeo(second.id).regions.length);
  });

  it("selecting an industry keeps every table row but changes the map's fills", () => {
    render(<SegmentationDashboard />);
    const fills = () => mapPaths().map((p) => p.getAttribute("fill"));
    const before = fills();
    select("Industry", INDUSTRIES[3].id);
    expect(bodyRows()).toHaveLength(INDUSTRIES.length);
    expect(fills()).not.toEqual(before);
    expect(screen.getByText(new RegExp(`across ${INDUSTRIES[3].name}`))).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Return to full state" }));
    expect(fills()).toEqual(before);
    expect((screen.getByLabelText("Industry") as HTMLSelectElement).value).toBe("");
  });

  it("the industry select lists All industries first", () => {
    render(<SegmentationDashboard />);
    const options = within(screen.getByLabelText("Industry")).getAllByRole("option");
    expect(options[0].textContent).toBe("All industries");
    expect(options).toHaveLength(INDUSTRIES.length + 1);
  });

  it("a ZIP3 whose value is null renders with the no-data pattern, never a colour (Review Focus 1)", () => {
    // Find a real null: lines per order is 0/0 where an industry has no orders in a ZIP3.
    let found: { state: DashboardState; zip3: string } | null = null;
    outer: for (const st of STATES) {
      for (const ind of INDUSTRIES) {
        const s: DashboardState = { ...initialState(), stateId: st.id, measure: "linesPerOrder", industry: ind.id };
        const hit = zipValues(s).find((z) => z.value === null);
        if (hit) {
          found = { state: s, zip3: hit.zip3 };
          break outer;
        }
      }
    }
    expect(found, "synthetic data should contain at least one empty ZIP3").not.toBeNull();
    const { state, zip3 } = found!;

    render(<SegmentationDashboard />);
    select("State", state.stateId);
    select("Measure", "linesPerOrder");
    select("Industry", state.industry!);
    const path = mapPaths().find((p) => p.getAttribute("data-zip3") === zip3)!;
    expect(path.getAttribute("fill")).toBe(NO_DATA_FILL);
    expect(path.textContent).toMatch(/no data/i);
    // Non-null regions are coloured, and no fill is ever NaN.
    for (const p of mapPaths()) expect(p.getAttribute("fill")).not.toMatch(/NaN/);
    expect(mapPaths().some((p) => p.getAttribute("fill") !== NO_DATA_FILL)).toBe(true);
    // The legend explains the pattern.
    expect(screen.getByText("No data")).toBeTruthy();
  });

  it("percent change and CAGR cells with a null value render n/a (Review Focus 2)", () => {
    render(<SegmentationDashboard />);
    select("Period", "Q1 Y1");
    for (const row of bodyRows()) {
      const cells = [...row.querySelectorAll("td")].map((c) => c.textContent);
      // cells: value, change prior, pct prior, change five, CAGR
      expect(cells).toHaveLength(5);
      expect(cells[0]).not.toBe("n/a");
      expect(cells.slice(1)).toEqual(["n/a", "n/a", "n/a", "n/a"]);
    }
    for (const p of mapPaths()) expect(p.getAttribute("fill")).not.toMatch(/NaN/);
  });

  it("formats percent and CAGR cells as percentages at the latest period", () => {
    render(<SegmentationDashboard />);
    const row = bodyRows()[0];
    const cells = [...row.querySelectorAll("td")].map((c) => c.textContent ?? "");
    expect(cells[2]).toMatch(/^[−+-]?\d+(\.\d)?%$|^n\/a$/);
    expect(cells[4]).toMatch(/^[−+-]?\d+(\.\d)?%$|^n\/a$/);
  });

  it("hovering or focusing a row shows that industry's sparkline", () => {
    render(<SegmentationDashboard />);
    const [first, second] = bodyRows();
    const nameOf = (r: HTMLTableRowElement) => r.querySelector("th")!.textContent!;
    fireEvent.mouseEnter(first);
    expect(screen.getByRole("img", { name: new RegExp(`^${nameOf(first)}: revenue by quarter`, "i") })).toBeTruthy();
    fireEvent.focus(second);
    expect(screen.getByRole("img", { name: new RegExp(`^${nameOf(second)}: revenue by quarter`, "i") })).toBeTruthy();
    expect(screen.queryByRole("img", { name: new RegExp(`^${nameOf(first)}: revenue by quarter`, "i") })).toBeNull();
  });

  it("every control is a native, tabbable button or select (Review Focus 4)", () => {
    render(<SegmentationDashboard />);
    const controls = [
      screen.getByLabelText("State"),
      screen.getByLabelText("Measure"),
      screen.getByLabelText("Period"),
      screen.getByLabelText("Industry"),
      screen.getByRole("button", { name: "Sort ascending" }),
      screen.getByRole("button", { name: "Sort descending" }),
      screen.getByRole("button", { name: "Return to full state" }),
      ...screen.getAllByRole("columnheader").flatMap((th) => [...th.querySelectorAll("button")]),
    ];
    expect(controls.filter((c) => c.tagName === "BUTTON" && c.closest("th")).length).toBe(5);
    for (const c of controls) {
      expect(["BUTTON", "SELECT"]).toContain(c.tagName);
      expect((c as HTMLButtonElement).disabled).toBe(false);
      expect(c.tabIndex).toBeGreaterThanOrEqual(0);
      if (c.tagName === "BUTTON") expect(c.getAttribute("type")).toBe("button");
    }
    // Rows are focusable so keyboard users can reach the sparkline.
    for (const r of bodyRows()) expect(r.tabIndex).toBe(0);
    // Every column header has scope="col"; the sortable ones carry aria-sort.
    for (const th of screen.getAllByRole("columnheader")) {
      expect(th.getAttribute("scope")).toBe("col");
      if (th.querySelector("button")) expect(["ascending", "descending", "none"]).toContain(th.getAttribute("aria-sort"));
    }
  });

  it("server markup carries the loading hint, and it is gone once the island has mounted (Review Focus 5)", () => {
    expect(renderToString(<SegmentationDashboard />)).toContain(LOADING_HINT);
    render(<SegmentationDashboard />);
    expect(screen.queryByText(LOADING_HINT)).toBeNull();
  });

  it("a collapsed 'Map values by ZIP3' table lists every region, sorted by ZIP3, formatted like the legend (Review Focus 4)", () => {
    render(<SegmentationDashboard />);
    const details = document.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Map values by ZIP3");
    expect(zipTable().querySelector("caption")!.textContent).toMatch(/Revenue by three-digit ZIP code in Ohio, Q4 Y6/);
    const s = initialState();
    const expected = zipValues(s)
      .map((z): [string, string] => [z.zip3, formatCell(z.value, s.column, s.measure)])
      .sort((a, b) => a[0].localeCompare(b[0]));
    expect(zipTableRows()).toEqual(expected);
    expect(zipTableRows()).toHaveLength(getGeo(s.stateId).regions.length);
  });

  it("the ZIP3 table shows 'no data' for a null region and follows the selections", () => {
    // Same search as the map test: lines per order is 0/0 where an industry has no orders in a ZIP3.
    let found: { state: DashboardState; zip3: string } | null = null;
    outer: for (const st of STATES) {
      for (const ind of INDUSTRIES) {
        const s: DashboardState = { ...initialState(), stateId: st.id, measure: "linesPerOrder", industry: ind.id };
        const hit = zipValues(s).find((z) => z.value === null);
        if (hit) {
          found = { state: s, zip3: hit.zip3 };
          break outer;
        }
      }
    }
    expect(found).not.toBeNull();
    const { state, zip3 } = found!;
    render(<SegmentationDashboard />);
    select("State", state.stateId);
    select("Measure", "linesPerOrder");
    select("Industry", state.industry!);
    const rows = zipTableRows();
    expect(rows).toHaveLength(getGeo(state.stateId).regions.length);
    expect(rows.find(([z]) => z === zip3)).toEqual([zip3, "no data"]);
    for (const [z, shown] of rows) {
      const v = zipValues(state).find((x) => x.zip3 === z)!.value;
      expect(shown).toBe(v === null ? "no data" : formatCell(v, state.column, state.measure));
    }
  });

  it("the legend labels the minimum and maximum of the visible values", () => {
    render(<SegmentationDashboard />);
    const legend = screen.getByTestId("map-legend");
    expect(within(legend).getByText(/^Low:/)).toBeTruthy();
    expect(within(legend).getByText(/^High:/)).toBeTruthy();
  });
});
