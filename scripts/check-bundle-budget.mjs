#!/usr/bin/env node
// Post-build size gates for the segmentation dashboard.
//   node scripts/check-bundle-budget.mjs dist 250000 [80000 [source.json ...]]
// First load: the island chunk (SegmentationDashboard.<hash>.js), plus any geometry module Vite splits
// into its own chunk or asset, plus each extra source file named after the per-file limit, must total at
// most <budget> gzipped bytes. Vite inlines statically imported JSON into the island chunk; the extra
// files let the gate count national shapes and the cell list before the island imports them (once it
// does, drop them from the command, or they are counted twice).
// Per state: with a per-file limit, every <dist>/geo/segmentation/*.json must gzip to at most that many
// bytes. Fails when no island chunk (or, with a limit, no state file) is found, so a rename cannot
// silently turn a gate into a no-op.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** A geometry module split into its own chunk or asset: Vite names it <source name>.<hash>.<ext>. */
const GEOMETRY_RE = /^(oh|ga|pa|us|cells)\.[\w-]+\.(js|json)$/;
/** The dashboard island chunk(s), named after src/components/segmentation/SegmentationDashboard.tsx. */
export const ISLAND_RE = /^SegmentationDashboard\.[\w-]+\.js$/;

/**
 * Total gzip size, in bytes, of the given files.
 * @param {string[]} paths files to read; throws if one is unreadable.
 * @returns {number}
 */
export function gzipBytes(paths) {
  return paths.reduce((sum, p) => sum + gzipSync(readFileSync(p), { level: 9 }).length, 0);
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

/**
 * Finds the geometry and island files in a built site's _astro directory.
 * @param {string} distDir
 * @returns {string[]} empty when dist has no _astro directory.
 * @throws {Error} when distDir is not a directory.
 */
export function findBudgetedFiles(distDir) {
  if (!statSync(distDir).isDirectory()) throw new Error(`${distDir} is not a directory`);
  const assets = join(distDir, "_astro");
  if (!existsSync(assets)) return [];
  const out = [];
  for (const file of walk(assets)) {
    const name = basename(file);
    if (GEOMETRY_RE.test(name) || ISLAND_RE.test(name)) out.push(file);
  }
  return out;
}

/**
 * The per-state geometry files a built site serves.
 * @param {string} distDir
 * @returns {string[]} sorted; empty when there is no geo/segmentation directory.
 */
export function findStateFiles(distDir) {
  const dir = join(distDir, "geo", "segmentation");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((n) => join(dir, n));
}

function positiveInt(arg, what) {
  const n = Number(arg);
  if (!Number.isInteger(n) || n <= 0) {
    console.error(`Bundle budget check FAILED: ${what} "${arg}" is not a positive integer.`);
    process.exit(2);
  }
  return n;
}

function checkFirstLoad(distDir, budget, extras) {
  const found = findBudgetedFiles(distDir);
  if (!found.some((f) => ISLAND_RE.test(basename(f)))) {
    console.error(`Bundle budget check FAILED: no SegmentationDashboard island chunk in ${join(distDir, "_astro")}.`);
    process.exit(1);
  }
  const files = [...found, ...extras];
  const total = gzipBytes(files);
  if (total > budget) {
    console.error(`Bundle budget check FAILED: ${total} gzipped bytes > ${budget} across ${files.length} file(s):`);
    for (const f of files) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log(`Bundle budget check passed: ${total} of ${budget} gzipped bytes across ${files.length} file(s):`);
  for (const f of files) console.log(`  ${f} (${gzipBytes([f])} gzipped bytes)`);
}

function checkStateFiles(distDir, limit) {
  const files = findStateFiles(distDir);
  if (files.length === 0) {
    console.error(`State file check FAILED: no state files in ${join(distDir, "geo", "segmentation")}.`);
    process.exit(1);
  }
  const sizes = files.map((f) => ({ f, n: gzipBytes([f]) }));
  const over = sizes.filter((s) => s.n > limit);
  if (over.length > 0) {
    console.error(`State file check FAILED: ${over.length} file(s) over ${limit} gzipped bytes:`);
    for (const s of over) console.error(`  ${s.f} (${s.n} gzipped bytes)`);
    process.exit(1);
  }
  const sorted = sizes.map((s) => s.n).sort((a, b) => a - b);
  const largest = sizes.reduce((a, b) => (b.n > a.n ? b : a));
  console.log(
    `State file check passed: ${files.length} file(s), each at most ${limit} gzipped bytes ` +
      `(largest ${basename(largest.f)} ${largest.n}, median ${sorted[Math.floor((sorted.length - 1) / 2)]}).`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [distDir = "dist", budgetArg = "250000", limitArg, ...extras] = process.argv.slice(2);
  const budget = positiveInt(budgetArg, "budget");
  const limit = limitArg === undefined ? undefined : positiveInt(limitArg, "per-file limit");
  checkFirstLoad(distDir, budget, extras);
  if (limit !== undefined) checkStateFiles(distDir, limit);
}
