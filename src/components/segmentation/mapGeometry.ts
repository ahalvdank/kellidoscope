// Plain geometry over the map's SVG path data, for zooming and value labels. The shape files use only
// absolute M, L and Z commands (scripts/geo/build-us.mts), so a ring is the list of points after each M.

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ShapeGeometry {
  /** Closed rings as flat [x, y, x, y, ...] lists; holes are rings too (even-odd rule). */
  rings: number[][];
  /** Bounding box of every ring, or null for an empty path. */
  box: Box | null;
  /** Area-weighted centroid of the largest ring, or null for an empty or degenerate path. */
  centroid: { x: number; y: number } | null;
}

const cache = new Map<string, ShapeGeometry>();
/** Enough for a state's ZIP3s and counties plus the US; older entries are dropped first. */
const CACHE_LIMIT = 2000;

/**
 * Parses M/L/Z path data into rings, a box and a centroid. Results are cached by path text.
 * @param d SVG path data using absolute M, L and Z commands only.
 * @returns The geometry; an empty path gives no rings and null box and centroid.
 */
export function shapeGeometry(d: string): ShapeGeometry {
  const hit = cache.get(d);
  if (hit) return hit;
  const rings: number[][] = [];
  for (const part of d.split("M")) {
    const nums = part.match(/-?\d+(?:\.\d+)?/g);
    if (!nums || nums.length < 6) continue;
    rings.push(nums.slice(0, nums.length - (nums.length % 2)).map(Number));
  }
  const geometry = { rings, box: boxOf(rings), centroid: centroidOf(rings) };
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(d, geometry);
  return geometry;
}

function boxOf(rings: number[][]): Box | null {
  if (rings.length === 0) return null;
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      box.x0 = Math.min(box.x0, ring[i]);
      box.x1 = Math.max(box.x1, ring[i]);
      box.y0 = Math.min(box.y0, ring[i + 1]);
      box.y1 = Math.max(box.y1, ring[i + 1]);
    }
  }
  return box;
}

/** Signed area and area-weighted centroid of one ring (shoelace formula). */
function ringMoments(ring: number[]): { area: number; cx: number; cy: number } {
  let a = 0;
  let cx = 0;
  let cy = 0;
  const n = ring.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = ring[2 * i];
    const y0 = ring[2 * i + 1];
    const x1 = ring[2 * j];
    const y1 = ring[2 * j + 1];
    const cross = x0 * y1 - x1 * y0;
    a += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  return { area: a / 2, cx, cy };
}

function centroidOf(rings: number[][]): { x: number; y: number } | null {
  let best: { area: number; cx: number; cy: number } | null = null;
  for (const ring of rings) {
    const m = ringMoments(ring);
    if (!best || Math.abs(m.area) > Math.abs(best.area)) best = m;
  }
  if (!best || best.area === 0) return null;
  return { x: best.cx / (6 * best.area), y: best.cy / (6 * best.area) };
}

/** Even-odd point-in-polygon test over every ring of a shape. */
export function containsPoint(shape: ShapeGeometry, x: number, y: number): boolean {
  let inside = false;
  for (const ring of shape.rings) {
    const n = ring.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = ring[2 * i];
      const yi = ring[2 * i + 1];
      const xj = ring[2 * j];
      const yj = ring[2 * j + 1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** The label box's centre, four corners and edge midpoints. */
function probePoints(x: number, y: number, w: number, h: number): [number, number][] {
  const hw = w / 2;
  const hh = h / 2;
  return [
    [x, y],
    [x - hw, y - hh],
    [x + hw, y - hh],
    [x - hw, y + hh],
    [x + hw, y + hh],
    [x, y - hh],
    [x, y + hh],
    [x - hw, y],
    [x + hw, y],
  ];
}

/** True when the segment from (ax, ay) to (bx, by) touches the box (Liang-Barsky clipping). */
function segmentHitsBox(ax: number, ay: number, bx: number, by: number, r: Box): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, ax - r.x0],
    [dx, r.x1 - ax],
    [-dy, ay - r.y0],
    [dy, r.y1 - ay],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

/** True when any edge of any ring of the shape touches the box. */
function ringsTouchBox(shape: ShapeGeometry, r: Box): boolean {
  if (!shape.box || !boxesOverlap(shape.box, r)) return false;
  for (const ring of shape.rings) {
    const n = ring.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      if (segmentHitsBox(ring[2 * j], ring[2 * j + 1], ring[2 * i], ring[2 * i + 1], r)) return true;
    }
  }
  return false;
}

/**
 * Where a w-by-h label can sit centred inside a shape, if anywhere. Tries the box centre, then the
 * largest ring's centroid (and, with a clip, the centre of the two boxes' overlap). A candidate fits
 * when the label's centre, corners and edge midpoints lie inside the shape (and `clip`), no edge of the
 * shape or the clip crosses the label box, and no `obstacle` (a shape drawn on top) touches or covers it.
 * @param shape The shape to label.
 * @param w Label width in the shape's units.
 * @param h Label height in the shape's units.
 * @param clip Optional second shape the label must also sit inside (the ZIP3 a county is clipped to).
 * @param obstacles Shapes drawn after this one, which would hide the label.
 * @returns The label centre, or null when the label does not fit.
 */
export function labelAnchor(
  shape: ShapeGeometry,
  w: number,
  h: number,
  clip?: ShapeGeometry,
  obstacles: readonly ShapeGeometry[] = [],
): { x: number; y: number } | null {
  const { box } = shape;
  if (!box || box.x1 - box.x0 < w || box.y1 - box.y0 < h) return null;
  const candidates: { x: number; y: number }[] = [{ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }];
  if (shape.centroid) candidates.push(shape.centroid);
  if (clip?.box && clip.centroid) {
    const cb = clip.box;
    candidates.push({ x: (Math.max(box.x0, cb.x0) + Math.min(box.x1, cb.x1)) / 2, y: (Math.max(box.y0, cb.y0) + Math.min(box.y1, cb.y1)) / 2 });
  }
  for (const c of candidates) {
    const rect = { x0: c.x - w / 2, y0: c.y - h / 2, x1: c.x + w / 2, y1: c.y + h / 2 };
    const inside = probePoints(c.x, c.y, w, h).every(
      ([px, py]) => containsPoint(shape, px, py) && (!clip || containsPoint(clip, px, py)),
    );
    if (!inside || ringsTouchBox(shape, rect) || (clip && ringsTouchBox(clip, rect))) continue;
    if (obstacles.some((o) => ringsTouchBox(o, rect) || containsPoint(o, c.x, c.y))) continue;
    return c;
  }
  return null;
}

/** True when two boxes overlap (touching edges do not count). */
export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/**
 * A viewBox around a box with padding on every side, widened or heightened so its height is between
 * `minAspect` and `maxAspect` times its width (so a long thin area does not make a very tall map).
 * @param box The area to show.
 * @param pad Padding as a fraction of the larger side.
 * @returns viewBox text "x y w h" with up to two decimals.
 */
export function viewBoxAround(box: Box, pad = 0.06, minAspect = 0.55, maxAspect = 1): string {
  let w = box.x1 - box.x0;
  let h = box.y1 - box.y0;
  const p = Math.max(w, h, 1) * pad;
  w += 2 * p;
  h += 2 * p;
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  if (h < w * minAspect) h = w * minAspect;
  if (h > w * maxAspect) w = h / maxAspect;
  const r = (v: number) => Math.round(v * 100) / 100;
  return `${r(cx - w / 2)} ${r(cy - h / 2)} ${r(w)} ${r(h)}`;
}
