#!/usr/bin/env node
// Post-build size gate: the segmentation dashboard's geometry JSON plus its island chunk must stay
// within a gzipped byte budget.
//   node scripts/check-bundle-budget.mjs dist 250000
// Sums whichever of those files exist in <dist>/_astro; passes when none exist yet.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** Matches the built geometry assets (Astro/Vite hash JSON modules into JS chunks or .json files). */
const GEOMETRY_RE = /(^|[-_.])(oh|ga|pa)[-_.].*\.json$/i;
/** The dashboard island chunk(s). */
const ISLAND_RE = /^SegmentationDashboard.*\.js$/;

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
 * Finds the geometry and island files in a built site.
 * @param {string} distDir
 * @returns {string[]}
 */
export function findBudgetedFiles(distDir) {
  if (!statSync(distDir).isDirectory()) throw new Error(`${distDir} is not a directory`);
  const out = [];
  for (const file of walk(distDir)) {
    const name = file.slice(file.lastIndexOf("/") + 1);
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
  const total = gzipBytes(files);
  if (total > budget) {
    console.error(`Bundle budget check FAILED: ${total} gzipped bytes > ${budget} across ${files.length} file(s):`);
    for (const f of files) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log(`Bundle budget check passed: ${total} of ${budget} gzipped bytes across ${files.length} file(s).`);
}
