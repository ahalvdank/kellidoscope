// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StateShapes } from "../src/data/segmentation/states";
import type { ColumnId, Row } from "../src/lib/segmentation/queries";
import { cellsIn, children, type Place } from "../src/lib/segmentation/places";

const { loadMock } = vi.hoisted(() => ({ loadMock: vi.fn<(st: string) => Promise<StateShapes>>() }));
vi.mock("../src/data/segmentation/states", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/data/segmentation/states")>()),
  loadStateGeo: loadMock,
}));

// Imported after the mock so the hook sees the controllable loader.
import Breadcrumb from "../src/components/segmentation/Breadcrumb";
import DrillMap from "../src/components/segmentation/DrillMap";
import PlaceList from "../src/components/segmentation/PlaceList";
import { labelAnchor, shapeGeometry } from "../src/components/segmentation/mapGeometry";
import { useStateGeo } from "../src/components/segmentation/useStateGeo";
import { cellValue, formatCell, formatCompact } from "../src/components/segmentation/format";
import { contrastRatio, labelInk, rampColour } from "../src/components/segmentation/ramp";
import { placeRows } from "../src/lib/segmentation/queries";
import { LATEST } from "../src/lib/segmentation/generate";
import { US } from "../src/data/segmentation/states";

function fixture(st: string): StateShapes {
  return JSON.parse(readFileSync(`public/geo/segmentation/${st}.json`, "utf8"));
}

const TX = fixture("tx");
const RI = fixture("ri");

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: Error): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets pending promise callbacks and the React updates they cause run. */
async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

function childId(child: Place): string {
  switch (child.level) {
    case "us":
      return "us";
    case "state":
      return child.st;
    case "zip3":
      return child.zip3;
    case "county":
      return child.county;
  }
}

/** One row per child of `place`, every column valued by `value(index, id)`. */
function rowsFor(place: Place, value: (i: number, id: string) => number | null): Row[] {
  return children(place).map((child, i) => {
    const id = childId(child);
    const v = value(i, id);
    return { id, name: id, cells: { value: v, changePrior: v, pctPrior: v, changeFive: v, cagr: v } };
  });
}

/** Map shapes for places one level down (the clip path and the outline carry no data-place-id). */
function childPaths(container: HTMLElement): SVGPathElement[] {
  return [...container.querySelectorAll<SVGPathElement>("svg path[data-place-id]")];
}

function mapSvg(container: HTMLElement): SVGSVGElement {
  const svg = container.querySelector<SVGSVGElement>("svg[data-level]");
  if (!svg) throw new Error("no map svg");
  return svg;
}

function Harness(props: { place: Place; rows: Row[]; onSelect?: (p: Place) => void; column?: ColumnId }): JSX.Element {
  const { geo, status, retry } = useStateGeo(props.place.level === "us" ? null : props.place.st);
  return (
    <DrillMap
      place={props.place}
      geo={geo}
      status={status}
      onRetry={retry}
      rows={props.rows}
      column={props.column ?? "value"}
      measure="revenue"
      onSelect={props.onSelect ?? (() => {})}
    />
  );
}

const TX_STATE: Place = { level: "state", st: "tx" };
const RI_STATE: Place = { level: "state", st: "ri" };

/** A Texas ZIP3 with at least three overlapping counties. */
const TX_ZIP3: Place = (() => {
  for (const { zip3 } of TX.zip3) {
    const place: Place = { level: "zip3", st: "tx", zip3 };
    if (children(place).length >= 3) return place;
  }
  throw new Error("no Texas ZIP3 with three counties");
})();

function zip3Count(county: string): number {
  return new Set(cellsIn({ level: "county", st: "tx", county }).map((c) => c.zip3)).size;
}
const SPLIT_COUNTY = TX.counties.find((c) => zip3Count(c.fips) > 1)!.fips;
const WHOLE_COUNTY = TX.counties.find((c) => zip3Count(c.fips) === 1)!.fips;

beforeEach(() => {
  loadMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("useStateGeo", () => {
  it("is idle with no state and never loads", () => {
    const { result } = renderHook(() => useStateGeo(null));
    expect(result.current.status).toBe("idle");
    expect(result.current.geo).toBeNull();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it("is loading while the file is pending, then ready with that state's shapes", async () => {
    const tx = deferred<StateShapes>();
    loadMock.mockReturnValueOnce(tx.promise);
    const { result } = renderHook(() => useStateGeo("tx"));
    expect(result.current.status).toBe("loading");
    expect(result.current.geo).toBeNull();
    tx.resolve(TX);
    await settle();
    expect(result.current.status).toBe("ready");
    expect(result.current.geo).toBe(TX);
  });

  it("a late response for an earlier state never becomes the current state's shapes", async () => {
    const tx = deferred<StateShapes>();
    const ri = deferred<StateShapes>();
    loadMock.mockImplementation((st) => (st === "tx" ? tx.promise : ri.promise));
    const { result, rerender } = renderHook(({ st }) => useStateGeo(st), { initialProps: { st: "tx" } });
    rerender({ st: "ri" });
    tx.resolve(TX);
    await settle();
    expect(result.current.status).toBe("loading");
    expect(result.current.geo).toBeNull();
    ri.resolve(RI);
    await settle();
    expect(result.current.geo).toBe(RI);
  });

  it("an earlier state's late failure does not mark the current state as failed", async () => {
    const tx = deferred<StateShapes>();
    const ri = deferred<StateShapes>();
    loadMock.mockImplementation((st) => (st === "tx" ? tx.promise : ri.promise));
    const { result, rerender } = renderHook(({ st }) => useStateGeo(st), { initialProps: { st: "tx" } });
    rerender({ st: "ri" });
    ri.resolve(RI);
    await settle();
    tx.reject(new Error("network"));
    await settle();
    expect(result.current.status).toBe("ready");
    expect(result.current.geo).toBe(RI);
  });

  it("errors, then retry loads again and succeeds", async () => {
    loadMock.mockRejectedValueOnce(new Error("HTTP 500")).mockResolvedValueOnce(TX);
    const { result } = renderHook(() => useStateGeo("tx"));
    await settle();
    expect(result.current.status).toBe("error");
    expect(result.current.geo).toBeNull();
    act(() => result.current.retry());
    expect(result.current.status).toBe("loading");
    await settle();
    expect(loadMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe("ready");
    expect(result.current.geo).toBe(TX);
  });

  it("after leaving a failed state and coming back, shows loading (not the old error) while it reloads", async () => {
    const again = deferred<StateShapes>();
    loadMock.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(again.promise);
    const { result, rerender } = renderHook(({ st }) => useStateGeo(st), { initialProps: { st: "tx" as string | null } });
    await settle();
    expect(result.current.status).toBe("error");
    rerender({ st: null });
    expect(result.current.status).toBe("idle");
    rerender({ st: "tx" });
    expect(result.current.status).toBe("loading");
    again.resolve(TX);
    await settle();
    expect(result.current.status).toBe("ready");
  });

  it("keeps a stable retry function across renders", async () => {
    loadMock.mockResolvedValue(TX);
    const { result, rerender } = renderHook(() => useStateGeo("tx"));
    const first = result.current.retry;
    rerender();
    await settle();
    expect(result.current.retry).toBe(first);
  });
});

describe("DrillMap loading and errors (Review Focus 1)", () => {
  it("shows loading text while the state file is pending", () => {
    loadMock.mockReturnValueOnce(new Promise(() => {}));
    render(<Harness place={TX_STATE} rows={rowsFor(TX_STATE, () => 1)} />);
    expect(screen.getByRole("status").textContent).toMatch(/Loading the map of Texas/);
  });

  it("keeps the US level drawn and clickable while a state loads", () => {
    loadMock.mockReturnValueOnce(new Promise(() => {}));
    const onSelect = vi.fn();
    const { container } = render(<Harness place={TX_STATE} rows={rowsFor(TX_STATE, () => 1)} onSelect={onSelect} />);
    expect(mapSvg(container).dataset.level).toBe("us");
    const pending = container.querySelectorAll('path[data-selected="true"]');
    expect(pending).toHaveLength(1);
    expect(pending[0].getAttribute("d")).toBe(US.states.find((s) => s.st === "tx")!.d);
    expect(pending[0].querySelector("title")!.textContent).toBe("Texas");
    const titles = childPaths(container).map((p) => p.querySelector("title")!.textContent);
    expect(titles).toContain("Ohio");
    for (const t of titles) expect(t).not.toMatch(/no data/);
    const ohio = container.querySelector('path[data-place-id="oh"]')!;
    fireEvent.click(ohio);
    expect(onSelect).toHaveBeenCalledWith({ level: "state", st: "oh" });
  });

  it("shows a readable error and a Try again button that refetches and draws the state", async () => {
    loadMock.mockRejectedValueOnce(new Error("HTTP 503")).mockResolvedValueOnce(TX);
    const { container } = render(<Harness place={TX_STATE} rows={rowsFor(TX_STATE, () => 1)} />);
    await settle();
    expect(screen.getByRole("status").textContent).toMatch(/The map of Texas could not be loaded/);
    expect(mapSvg(container).dataset.level).toBe("us");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(loadMock).toHaveBeenCalledTimes(2);
    expect(mapSvg(container).dataset.level).toBe("state");
    expect(mapSvg(container).dataset.st).toBe("tx");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("treats shapes for another state as not ready", () => {
    const { container } = render(
      <DrillMap
        place={TX_STATE}
        geo={RI}
        status="ready"
        onRetry={() => {}}
        rows={rowsFor(TX_STATE, () => 1)}
        column="value"
        measure="revenue"
        onSelect={() => {}}
      />,
    );
    expect(mapSvg(container).dataset.level).toBe("us");
    expect(screen.getByRole("status").textContent).toMatch(/Loading the map of Texas/);
  });
});

describe("DrillMap fast clicks across states (Review Focus 5)", () => {
  it("resolving state A after moving to state B leaves B drawn", async () => {
    const tx = deferred<StateShapes>();
    const ri = deferred<StateShapes>();
    loadMock.mockImplementation((st) => (st === "tx" ? tx.promise : ri.promise));
    const { container, rerender } = render(<Harness place={TX_STATE} rows={rowsFor(TX_STATE, () => 1)} />);
    rerender(<Harness place={RI_STATE} rows={rowsFor(RI_STATE, () => 1)} />);
    ri.resolve(RI);
    await settle();
    tx.resolve(TX);
    await settle();
    expect(mapSvg(container).dataset.st).toBe("ri");
    expect(childPaths(container).map((p) => p.dataset.placeId).sort()).toEqual(RI.zip3.map((z) => z.zip3).sort());
  });

  it("A resolving first while B is pending does not draw A", async () => {
    const tx = deferred<StateShapes>();
    const ri = deferred<StateShapes>();
    loadMock.mockImplementation((st) => (st === "tx" ? tx.promise : ri.promise));
    const { container, rerender } = render(<Harness place={TX_STATE} rows={rowsFor(TX_STATE, () => 1)} />);
    rerender(<Harness place={RI_STATE} rows={rowsFor(RI_STATE, () => 1)} />);
    tx.resolve(TX);
    await settle();
    expect(mapSvg(container).dataset.level).toBe("us");
    expect(screen.getByRole("status").textContent).toMatch(/Rhode Island/);
    ri.resolve(RI);
    await settle();
    expect(mapSvg(container).dataset.st).toBe("ri");
  });
});

/** Renders DrillMap with shapes already loaded. */
function renderReady(place: Place, rows: Row[], extra: Partial<Parameters<typeof DrillMap>[0]> = {}) {
  return render(
    <DrillMap
      place={place}
      geo={place.level === "us" ? null : place.st === "ri" ? RI : TX}
      status={place.level === "us" ? "idle" : "ready"}
      onRetry={() => {}}
      rows={rows}
      column="value"
      measure="revenue"
      onSelect={() => {}}
      {...extra}
    />,
  );
}

describe("DrillMap levels", () => {
  it("US level draws one path per state", () => {
    const us: Place = { level: "us" };
    const { container } = renderReady(us, rowsFor(us, (i) => i));
    const ids = childPaths(container).map((p) => p.dataset.placeId);
    expect(ids).toHaveLength(51);
    expect(new Set(ids)).toEqual(new Set(children(us).map(childId)));
  });

  it("draws the US states in array order, largest first, so small shapes sit on top", () => {
    const us: Place = { level: "us" };
    const { container } = renderReady(us, rowsFor(us, (i) => i));
    expect(childPaths(container).map((p) => p.dataset.placeId)).toEqual(US.states.map((s) => s.st));
  });

  it("state level draws one path per ZIP3, with land outside every ZIP3 hatched underneath", () => {
    const { container } = renderReady(TX_STATE, rowsFor(TX_STATE, (i) => i));
    const ids = childPaths(container).map((p) => p.dataset.placeId);
    expect(ids).toEqual(TX.zip3.map((z) => z.zip3));
    expect(new Set(ids)).toEqual(new Set(children(TX_STATE).map(childId)));
    const svg = mapSvg(container);
    const hatchId = svg.querySelector("pattern")!.id;
    expect(svg.querySelector("path[data-underlay]")!.getAttribute("fill")).toBe(`url(#${hatchId})`);
  });

  it("ZIP3 level draws each overlapping county whole, clipped by the ZIP3 shape", () => {
    const { container } = renderReady(TX_ZIP3, rowsFor(TX_ZIP3, (i) => i));
    const svg = mapSvg(container);
    const paths = childPaths(container);
    expect(paths.map((p) => p.dataset.placeId).sort()).toEqual(children(TX_ZIP3).map(childId).sort());
    const zip3Shape = TX.zip3.find((z) => z.zip3 === (TX_ZIP3 as { zip3: string }).zip3)!;
    const hatchId = svg.querySelector("pattern")!.id;
    expect(svg.querySelector("path[data-underlay]")!.getAttribute("fill")).toBe(`url(#${hatchId})`);
    for (const path of paths) {
      const county = TX.counties.find((c) => c.fips === path.dataset.placeId)!;
      expect(path.getAttribute("d")).toBe(county.d);
      const group = path.closest("g[clip-path]")!;
      const clipId = /^url\(#(.+)\)$/.exec(group.getAttribute("clip-path")!)![1];
      const clip = svg.querySelector(`clipPath[id="${clipId}"]`)!;
      expect(clip.querySelector("path")!.getAttribute("d")).toBe(zip3Shape.d);
    }
  });

  it("county level highlights the whole county without clipping", () => {
    const place: Place = { level: "county", st: "tx", county: WHOLE_COUNTY };
    const { container } = renderReady(place, []);
    const selected = container.querySelectorAll<SVGPathElement>('path[data-selected="true"]');
    expect(selected).toHaveLength(1);
    expect(selected[0].getAttribute("d")).toBe(TX.counties.find((c) => c.fips === WHOLE_COUNTY)!.d);
    expect(selected[0].closest("g[clip-path]")).toBeNull();
    expect(childPaths(container)).toHaveLength(0);
  });

  it("a split county shows the whole-county note; a county in one ZIP3 does not", () => {
    renderReady({ level: "county", st: "tx", county: SPLIT_COUNTY, zip3: undefined }, []);
    expect(
      screen.getByText("Parts of this county are in other ZIP3 areas; totals here are for the whole county."),
    ).toBeTruthy();
    cleanup();
    renderReady({ level: "county", st: "tx", county: WHOLE_COUNTY }, []);
    expect(screen.queryByText(/Parts of this county/)).toBeNull();
  });

  it("shows the split-county note while the state's shapes are still loading or failed", () => {
    const county: Place = { level: "county", st: "tx", county: SPLIT_COUNTY };
    for (const status of ["loading", "error"] as const) {
      renderReady(county, [], { geo: null, status });
      expect(screen.getByText(/^Parts of this county are in other ZIP3 areas/)).toBeTruthy();
      cleanup();
    }
  });

  it("clicking a shape selects that child place", () => {
    const onSelect = vi.fn();
    const { container } = renderReady(TX_ZIP3, rowsFor(TX_ZIP3, (i) => i), { onSelect });
    const first = childPaths(container)[0];
    fireEvent.click(first);
    const zip3 = (TX_ZIP3 as { zip3: string }).zip3;
    expect(onSelect).toHaveBeenCalledWith({ level: "county", st: "tx", county: first.dataset.placeId, zip3 });
  });

  it("does not make map shapes tab stops (the place list is the keyboard path)", () => {
    const { container } = renderReady(TX_STATE, rowsFor(TX_STATE, (i) => i));
    expect(container.querySelectorAll("svg [tabindex]")).toHaveLength(0);
  });
});

describe("DrillMap shading and labels", () => {
  it("fills a null value with the hatch pattern defined in the same map", () => {
    const { container } = renderReady(TX_STATE, rowsFor(TX_STATE, (i) => (i === 0 ? null : i)));
    const svg = mapSvg(container);
    const hatch = `url(#${svg.querySelector("pattern")!.id})`;
    const nullId = children(TX_STATE).map(childId)[0];
    expect(svg.querySelector(`path[data-place-id="${nullId}"]`)!.getAttribute("fill")).toBe(hatch);
    const others = childPaths(container).filter((p) => p.dataset.placeId !== nullId);
    for (const p of others) expect(p.getAttribute("fill")).toMatch(/^hsl\(/);
  });

  it("gives every shape a title with its name and value, 'no data' for null", () => {
    const { container } = renderReady(TX_STATE, rowsFor(TX_STATE, (i) => (i === 0 ? null : 1234)));
    const titles = childPaths(container).map((p) => p.querySelector("title")!.textContent);
    expect(titles).toContain(`ZIP3 ${children(TX_STATE).map(childId)[0]}: no data`);
    expect(titles.filter((t) => t!.endsWith("$1,234"))).toHaveLength(TX.zip3.length - 1);
  });

  it("two maps on one page never share pattern or clip path ids", () => {
    const { container } = render(
      <>
        {[0, 1].map((k) => (
          <DrillMap
            key={k}
            place={TX_ZIP3}
            geo={TX}
            status="ready"
            onRetry={() => {}}
            rows={rowsFor(TX_ZIP3, () => null)}
            column="value"
            measure="revenue"
            onSelect={() => {}}
          />
        ))}
      </>,
    );
    const ids = [...container.querySelectorAll("pattern, clipPath")].map((el) => el.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z][\w-]*$/);
  });

  it("labels a large shape with its value and leaves a tiny one to the title", () => {
    const us: Place = { level: "us" };
    const { container } = renderReady(us, rowsFor(us, () => 5_000_000));
    expect(container.querySelector('text[data-label-for="tx"]')!.textContent).toBe("$5.0M");
    expect(container.querySelector('text[data-label-for="dc"]')).toBeNull();
  });

  it("never labels a null value", () => {
    const us: Place = { level: "us" };
    const { container } = renderReady(us, rowsFor(us, () => null));
    expect(container.querySelectorAll("text[data-label-for]")).toHaveLength(0);
  });

  describe("label size on screen", () => {
    /** A ResizeObserver stand-in that reports the size the test chooses. */
    const observers: { callback: ResizeObserverCallback; target: Element | null; disconnected: boolean }[] = [];
    class FakeResizeObserver {
      private readonly record: (typeof observers)[number];
      constructor(callback: ResizeObserverCallback) {
        this.record = { callback, target: null, disconnected: false };
        observers.push(this.record);
      }
      observe(target: Element): void {
        this.record.target = target;
      }
      unobserve(): void {}
      disconnect(): void {
        this.record.disconnected = true;
      }
    }
    function resize(width: number, height: number): void {
      act(() => {
        for (const o of observers.filter((x) => !x.disconnected && x.target)) {
          const entry = { target: o.target, contentRect: { width, height } } as unknown as ResizeObserverEntry;
          o.callback([entry], o as unknown as ResizeObserver);
        }
      });
    }
    const fontSize = (container: HTMLElement): number =>
      Number(container.querySelector("g[font-size]")!.getAttribute("font-size"));
    const [, , VB_W, VB_H] = US.viewBox.split(" ").map(Number);
    const us: Place = { level: "us" };

    beforeEach(() => {
      observers.length = 0;
      vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("starts at the server size, so hydration matches, then sets labels to 11 px on screen", () => {
      const { container } = renderReady(us, rowsFor(us, () => 5_000_000));
      const serverSize = Math.round(VB_W * 0.017 * 100) / 100;
      expect(fontSize(container)).toBe(serverSize);
      expect(observers.map((o) => o.target)).toEqual([mapSvg(container)]);

      // A 1/3-wide desktop column: about 370 px, the height following the aspect ratio.
      resize(370, (370 * VB_H) / VB_W);
      const scale = 370 / VB_W;
      expect(fontSize(container) * scale).toBeCloseTo(11, 1);
      expect(fontSize(container)).toBeGreaterThan(serverSize);
    });

    it("uses the height when the map is letterboxed by its maximum height", () => {
      const { container } = renderReady(us, rowsFor(us, () => 5_000_000));
      // Wider than tall: the drawing is scaled to fit the height.
      resize(2000, 300);
      expect(fontSize(container) * (300 / VB_H)).toBeCloseTo(11, 1);
    });

    it("drops labels that no longer fit at the larger size", () => {
      const { container } = renderReady(us, rowsFor(us, () => 5_000_000));
      const before = container.querySelectorAll("text[data-label-for]").length;
      resize(300, (300 * VB_H) / VB_W);
      const after = container.querySelectorAll("text[data-label-for]").length;
      expect(after).toBeGreaterThan(0);
      expect(after).toBeLessThan(before);
    });

    it("keeps the server size when the map has no size (hidden) and stops observing on unmount", () => {
      const { container, unmount } = renderReady(us, rowsFor(us, () => 5_000_000));
      const serverSize = fontSize(container);
      resize(0, 0);
      expect(fontSize(container)).toBe(serverSize);
      unmount();
      expect(observers.every((o) => o.disconnected)).toBe(true);
    });
  });

  it("labels do not overlap one another", () => {
    for (const place of [{ level: "us" } as Place, TX_STATE, TX_ZIP3]) {
      const { container } = renderReady(place, rowsFor(place, (i) => 1_000_000 + i * 12_345));
      const boxes = [...container.querySelectorAll<SVGTextElement>("text[data-label-for]")].map((t) => ({
        x0: Number(t.dataset.x0),
        y0: Number(t.dataset.y0),
        x1: Number(t.dataset.x1),
        y1: Number(t.dataset.y1),
      }));
      expect(boxes.length).toBeGreaterThan(0);
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
          expect(overlap).toBe(false);
        }
      }
      cleanup();
    }
  });

  it("names the shaded column in the colour-scale legend with its range", () => {
    renderReady(TX_STATE, rowsFor(TX_STATE, (i) => i * 10), { column: "changePrior" });
    const legend = screen.getByTestId("drill-map-legend");
    expect(legend.textContent).toContain("Color scale: Change from prior year in revenue");
    expect(legend.textContent).toContain("Low: $0");
    expect(legend.textContent).toContain(`High: +$${((TX.zip3.length - 1) * 10).toLocaleString("en-US")}`);
    expect(legend.textContent).toContain("No data");
  });

  it("puts no NaN, Infinity or undefined in any attribute at any level", () => {
    const cases: [Place, (i: number) => number | null][] = [
      [{ level: "us" }, () => null],
      [{ level: "us" }, () => 7],
      [TX_STATE, (i) => (i % 3 === 0 ? null : -i)],
      [TX_ZIP3, () => 0],
      [{ level: "county", st: "tx", county: SPLIT_COUNTY, zip3: (TX_ZIP3 as { zip3: string }).zip3 }, () => null],
      [RI_STATE, () => null],
    ];
    for (const [place, value] of cases) {
      const { container } = renderReady(place, rowsFor(place, value));
      for (const el of container.querySelectorAll("*")) {
        for (const attr of el.attributes) expect(attr.value, `${el.tagName} ${attr.name}`).not.toMatch(/NaN|Infinity|undefined/);
      }
      cleanup();
    }
  });
});

describe("DrillMap with real place rows", () => {
  it("shades every county part of a ZIP3 from placeRows, ids matching the shapes", () => {
    const rows = placeRows({ place: TX_ZIP3, measure: "revenue", period: LATEST, industry: null });
    const { container } = renderReady(TX_ZIP3, rows);
    const paths = childPaths(container);
    expect(paths.map((p) => p.dataset.placeId).sort()).toEqual(rows.map((r) => r.id).sort());
    for (const p of paths) {
      const row = rows.find((r) => r.id === p.dataset.placeId)!;
      if (row.cells.value !== null) expect(p.getAttribute("fill")).toMatch(/^hsl\(/);
    }
  });
});

describe("formatCell", () => {
  it("shows percentages with exactly one decimal, so values in a column line up", () => {
    expect(formatCell(0.05, "pctPrior", "revenue")).toBe("+5.0%");
    expect(formatCell(0.1234, "cagr", "orders")).toBe("+12.3%");
    expect(formatCell(-0.02, "pctPrior", "profit")).toBe("-2.0%");
    expect(formatCell(0, "cagr", "revenue")).toBe("0.0%");
    expect(formatCell(0.00049, "pctPrior", "revenue")).toBe("0.0%");
  });
});

describe("formatCompact", () => {
  it("shortens money, counts and percentages for labels, signing changes", () => {
    expect(formatCompact(5_000_000, "value", "revenue")).toBe("$5.0M");
    expect(formatCompact(1234, "value", "orders")).toBe("1.2K");
    expect(formatCompact(-2500, "changePrior", "profit")).toBe("-$2.5K");
    expect(formatCompact(0.034, "pctPrior", "revenue")).toBe("+3%");
    expect(formatCompact(0, "cagr", "orders")).toBe("0%");
    expect(formatCompact(3.456, "value", "linesPerOrder")).toBe("3.46");
    expect(formatCompact(0.5, "changeFive", "linesPerOrder")).toBe("+0.50");
  });

  it("keeps one decimal on abbreviated money, so a label never reads as a round figure like $4M", () => {
    expect(formatCompact(4_000_000, "value", "revenue")).toBe("$4.0M");
    expect(formatCompact(50_000_000, "value", "profit")).toBe("$50.0M");
    expect(formatCompact(4_049_999, "changeFive", "revenue")).toBe("+$4.0M");
    expect(formatCompact(12_000, "value", "revenue")).toBe("$12.0K");
    // Unabbreviated amounts and counts are unchanged.
    expect(formatCompact(950, "value", "revenue")).toBe("$950");
    expect(formatCompact(4_000_000, "value", "orders")).toBe("4M");
  });
});

describe("label ink", () => {
  it("picks whichever of white and dark text has more contrast on the ramp colour", () => {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const ink = labelInk(t);
      const other = ink === "#ffffff" ? "#0f172a" : "#ffffff";
      expect(contrastRatio(ink, rampColour(t))).toBeGreaterThanOrEqual(contrastRatio(other, rampColour(t)));
    }
  });

  it("uses dark text at mid-high positions and white only on the darkest greens", () => {
    expect(labelInk(0.6)).toBe("#0f172a");
    expect(labelInk(0.7)).toBe("#0f172a");
    expect(labelInk(1)).toBe("#ffffff");
    for (const t of [0, 0.5, 0.7, 1]) expect(contrastRatio(labelInk(t), rampColour(t))).toBeGreaterThanOrEqual(4.5);
  });

  it("draws a label at t = 0.7 in dark text on the map", () => {
    const us: Place = { level: "us" };
    const rows = rowsFor(us, (_, id) => (id === "ne" ? 70 : id === "tx" ? 100 : id === "mt" ? 0 : null));
    const { container } = renderReady(us, rows);
    expect(container.querySelector('text[data-label-for="ne"]')!.getAttribute("fill")).toBe("#0f172a");
    expect(container.querySelector('text[data-label-for="tx"]')!.getAttribute("fill")).toBe("#ffffff");
  });
});

describe("non-finite values", () => {
  it("cellValue turns NaN and infinities into null, keeping zero and negatives", () => {
    const row: Row = { id: "x", name: "x", cells: { value: NaN, changePrior: Infinity, pctPrior: -Infinity, changeFive: 0, cagr: -2 } };
    expect(cellValue(row, "value")).toBeNull();
    expect(cellValue(row, "changePrior")).toBeNull();
    expect(cellValue(row, "pctPrior")).toBeNull();
    expect(cellValue(row, "changeFive")).toBe(0);
    expect(cellValue(row, "cagr")).toBe(-2);
    expect(cellValue(undefined, "value")).toBeNull();
  });

  it("shows a non-finite value as no data on the map (hatch, title, no label) and in the list", () => {
    const us: Place = { level: "us" };
    const rows = rowsFor(us, (_, id) => (id === "tx" ? NaN : 5_000_000));
    const { container } = renderReady(us, rows);
    const svg = mapSvg(container);
    const tx = svg.querySelector('path[data-place-id="tx"]')!;
    expect(tx.getAttribute("fill")).toBe(`url(#${svg.querySelector("pattern")!.id})`);
    expect(tx.querySelector("title")!.textContent).toBe("Texas: no data");
    expect(container.querySelector('text[data-label-for="tx"]')).toBeNull();
    cleanup();
    render(<PlaceList place={us} rows={rows} column="value" measure="revenue" onSelect={() => {}} />);
    expect(screen.getByRole("button", { name: /^Texas/ }).textContent).toContain("no data");
  });
});

describe("mapGeometry", () => {
  it("rejects a position when a ring of the shape crosses the label box between probe points", () => {
    // A small hole sits inside the label box but misses every probe point.
    const holed = shapeGeometry("M0 0L100 0L100 100L0 100ZM55 49L57 49L57 51L55 51Z");
    expect(labelAnchor(holed, 40, 10)).toBeNull();
  });

  it("rejects a position covered by a shape drawn later, and keeps it when the later shape is elsewhere", () => {
    const square = shapeGeometry("M0 0L100 0L100 100L0 100Z");
    const onTop = shapeGeometry("M60 46L62 46L62 48L60 48Z");
    const away = shapeGeometry("M5 5L7 5L7 7L5 7Z");
    expect(labelAnchor(square, 40, 10, undefined, [onTop])).toBeNull();
    expect(labelAnchor(square, 40, 10, undefined, [away])).toEqual({ x: 50, y: 50 });
  });

  it("computes a shape's box from M/L/Z path data", () => {
    const g = shapeGeometry("M0 0L10 0L10 4L0 4ZM20 20L22 20L22 22Z");
    expect(g.box).toEqual({ x0: 0, y0: 0, x1: 22, y1: 22 });
    expect(g.rings).toHaveLength(2);
  });

  it("gives an empty path an empty geometry, not NaN", () => {
    const g = shapeGeometry("");
    expect(g.rings).toHaveLength(0);
    expect(g.box).toBeNull();
  });

  it("anchors a label only where the whole label box is inside the shape", () => {
    const square = shapeGeometry("M0 0L100 0L100 100L0 100Z");
    expect(labelAnchor(square, 40, 10)).toEqual({ x: 50, y: 50 });
    expect(labelAnchor(square, 120, 10)).toBeNull();
    // A U shape: the box centre is in the gap, so no anchor fits there.
    const u = shapeGeometry("M0 0L10 0L10 90L90 90L90 0L100 0L100 100L0 100Z");
    const anchor = labelAnchor(u, 40, 6);
    expect(anchor === null || anchor.y > 90).toBe(true);
  });

  it("can require the label to sit inside a clip shape as well", () => {
    const wide = shapeGeometry("M0 0L100 0L100 100L0 100Z");
    const clip = shapeGeometry("M60 0L100 0L100 100L60 100Z");
    const anchor = labelAnchor(wide, 20, 10, clip)!;
    expect(anchor.x - 10).toBeGreaterThanOrEqual(60);
  });
});

describe("Breadcrumb", () => {
  it("lists the way up from a county reached through a ZIP3; ancestors are buttons", () => {
    const onSelect = vi.fn();
    const zip3 = (TX_ZIP3 as { zip3: string }).zip3;
    const county = childId(children(TX_ZIP3)[0]);
    render(<Breadcrumb place={{ level: "county", st: "tx", county, zip3 }} onSelect={onSelect} />);
    const nav = screen.getByRole("navigation", { name: "Map level" });
    const buttons = within(nav).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["United States", "Texas", `ZIP3 ${zip3}`]);
    expect(nav.querySelector('[aria-current="location"]')).not.toBeNull();
    fireEvent.click(buttons[2]);
    expect(onSelect).toHaveBeenLastCalledWith({ level: "zip3", st: "tx", zip3 });
    fireEvent.click(buttons[0]);
    expect(onSelect).toHaveBeenLastCalledWith({ level: "us" });
  });

  it("shows only the current place at the US level", () => {
    render(<Breadcrumb place={{ level: "us" }} onSelect={() => {}} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByText("United States").getAttribute("aria-current")).toBe("location");
  });
});

describe("PlaceList", () => {
  it("offers one button per child with its shaded value; activating one selects the child place", () => {
    const onSelect = vi.fn();
    const rows = rowsFor(TX_ZIP3, (i) => (i === 0 ? null : 2500));
    render(<PlaceList place={TX_ZIP3} rows={rows} column="value" measure="revenue" onSelect={onSelect} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(children(TX_ZIP3).length);
    expect(buttons[0].textContent).toContain("no data");
    expect(buttons[1].textContent).toContain("$2,500");
    for (const b of buttons) {
      expect(b.tagName).toBe("BUTTON");
      expect(b.getAttribute("type")).toBe("button");
    }
    // Enter on a native <button> fires click in browsers (checked in a real browser, see the task report).
    buttons[1].focus();
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.click(buttons[1]);
    expect(onSelect).toHaveBeenCalledWith(children(TX_ZIP3)[1]);
  });

  it("names ZIP3 rows as ZIP3 areas and has nothing to offer at the county level", () => {
    const { rerender } = render(
      <PlaceList place={TX_STATE} rows={rowsFor(TX_STATE, () => 1)} column="value" measure="revenue" onSelect={() => {}} />,
    );
    expect(screen.getAllByRole("button")[0].textContent).toContain(`ZIP3 ${children(TX_STATE).map(childId)[0]}`);
    rerender(
      <PlaceList place={{ level: "county", st: "tx", county: WHOLE_COUNTY }} rows={[]} column="value" measure="revenue" onSelect={() => {}} />,
    );
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
