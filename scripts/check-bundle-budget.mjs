#!/usr/bin/env node
// Post-build size gate: the segmentation dashboard's geometry JSON plus its island chunk must stay
// within a gzipped byte budget.
//   node scripts/check-bundle-budget.mjs dist 250000
// Sums those files in <dist>/_astro. Vite inlines the JSON geometry into the island chunk
// (SegmentationDashboard.<hash>.js); GEOMETRY_RE also catches it if a later build splits it out.
// Fails when no island chunk is found, so a rename cannot silently turn the gate into a no-op.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** A geometry module split into its own chunk or asset: Vite names it <source name>.<hash>.<ext>. */
const GEOMETRY_RE = /^(oh|ga|pa)\.[\w-]+\.(js|json)$/;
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [distDir = "dist", budgetArg = "250000"] = process.argv.slice(2);
  const budget = Number(budgetArg);
  if (!Number.isInteger(budget) || budget <= 0) {
    console.error(`Bundle budget check FAILED: budget "${budgetArg}" is not a positive integer.`);
    process.exit(2);
  }
  const files = findBudgetedFiles(distDir);
  if (!files.some((f) => ISLAND_RE.test(basename(f)))) {
    console.error(`Bundle budget check FAILED: no SegmentationDashboard island chunk in ${join(distDir, "_astro")}.`);
    process.exit(1);
  }
  const total = gzipBytes(files);
  if (total > budget) {
    console.error(`Bundle budget check FAILED: ${total} gzipped bytes > ${budget} across ${files.length} file(s):`);
    for (const f of files) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log(`Bundle budget check passed: ${total} of ${budget} gzipped bytes across ${files.length} file(s):`);
  for (const f of files) console.log(`  ${f} (${gzipBytes([f])} gzipped bytes)`);
}
