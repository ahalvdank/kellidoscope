#!/usr/bin/env node
// Post-build guard: fails if any term from a LOCAL-ONLY denylist appears in built output. The
// denylist holds confidential strings, so it lives outside the repo (never committed) and this
// script never prints a matched term, only the file that contains it.
//
// File format: one term per line, "#" comments, blank lines ignored. Terms before a "[new-pages]"
// header are checked everywhere; terms after it are checked only under NEW_PAGE_DIRS and in the
// _astro/ chunks named by NEW_PAGE_CHUNK_PREFIXES (the two new pages' islands and diagram styles).
//
// A missing denylist, or one with no terms, fails the check (exit 1) so a local build never passes
// without scanning. On CI or Vercel (CI or VERCEL set), where the file cannot exist, it only warns.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_DENYLIST = join(homedir(), ".config", "kellidoscope", "leak-denylist.txt");
export const NEW_PAGE_DIRS = ["projects/segmentation-dashboard/", "projects/catalog-pipelines/"];
/** Built chunks (directly under _astro/) that belong to the two new pages; llms-full.txt is deliberately not here. */
export const NEW_PAGE_CHUNK_PREFIXES = ["SegmentationDashboard", "QaExplorer", "FlowDiagram"];
const TEXT_EXTENSIONS = [".html", ".js", ".css", ".json", ".txt", ".map"];
const NEW_PAGES_HEADER = "[new-pages]";

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Case-insensitive whole-phrase matches: a term does not match inside a longer word.
 * @param {string} text
 * @param {string[]} terms
 * @returns {string[]} the terms found, as given
 */
export function leakHits(text, terms) {
  return terms.filter((term) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "iu").test(text));
}

/**
 * @param {string} raw denylist file contents
 * @returns {{global: string[], newPages: string[]}}
 */
export function parseDenylist(raw) {
  const sections = { global: [], newPages: [] };
  let current = sections.global;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    if (trimmed.toLowerCase() === NEW_PAGES_HEADER) current = sections.newPages;
    else current.push(trimmed);
  }
  return sections;
}

function denylistPath() {
  return process.env.LEAK_DENYLIST ?? DEFAULT_DENYLIST;
}

/** @returns {{global: string[], newPages: string[]} | null} null when the file is absent */
export function loadDenylistSections() {
  const path = denylistPath();
  return existsSync(path) ? parseDenylist(readFileSync(path, "utf8")) : null;
}

/** @returns {string[] | null} every term, all sections; null when the file is absent */
export function loadDenylist() {
  const sections = loadDenylistSections();
  return sections === null ? null : [...sections.global, ...sections.newPages];
}

/** Whether a dist-relative path gets the [new-pages] terms as well as the global ones. */
function isNewPageFile(rel) {
  if (NEW_PAGE_DIRS.some((d) => rel.startsWith(d))) return true;
  const chunk = rel.startsWith("_astro/") ? rel.slice("_astro/".length) : null;
  return chunk !== null && !chunk.includes("/") && NEW_PAGE_CHUNK_PREFIXES.some((p) => chunk.startsWith(p));
}

function* textFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* textFiles(full);
    else if (entry.isFile() && TEXT_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) yield full;
  }
}

/**
 * @param {string} distDir built site; throws if it is not a directory
 * @param {{global: string[], newPages: string[]}} sections
 * @returns {{offenders: string[], scanned: number}} sorted relative paths with a hit
 */
export function checkLeakDenylist(distDir, sections) {
  if (!statSync(distDir).isDirectory()) throw new Error(`${distDir} is not a directory`);
  const offenders = [];
  let scanned = 0;
  for (const file of textFiles(distDir)) {
    const rel = relative(distDir, file).split(sep).join("/");
    const terms = isNewPageFile(rel) ? [...sections.global, ...sections.newPages] : sections.global;
    scanned += 1;
    if (leakHits(readFileSync(file, "utf8"), terms).length > 0) offenders.push(rel);
  }
  return { offenders: offenders.sort(), scanned };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const distDir = process.argv[2] ?? "dist";
  const sections = loadDenylistSections();
  const termCount = sections === null ? 0 : sections.global.length + sections.newPages.length;
  if (termCount === 0) {
    const problem = sections === null ? "no denylist" : "denylist has no terms";
    if (process.env.CI || process.env.VERCEL) {
      console.warn(`WARNING: ${problem}, leak check skipped (CI or VERCEL is set)`);
    } else {
      console.error(
        `Leak denylist check FAILED: ${problem} at ${denylistPath()}. ` +
          "Create it there (one term per line) or point the LEAK_DENYLIST env var at it.",
      );
      process.exit(1);
    }
  } else {
    const { offenders, scanned } = checkLeakDenylist(distDir, sections);
    if (offenders.length > 0) {
      console.error(`Leak denylist check FAILED: ${offenders.length} files in ${distDir}/ contain denylisted terms`);
      for (const entry of offenders) console.error(`  ${entry}`);
      process.exit(1);
    }
    console.log(`Leak denylist check passed: ${scanned} files in ${distDir}/ scanned.`);
  }
}
