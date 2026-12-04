#!/usr/bin/env node
// Post-build guard for what machines read: the JSON-LD on every page and the /llms*.txt files.
// They get the same banned-copy rules as visible text, plus: JSON-LD must parse, must use absolute
// https ids and urls on this site's host, and every name/headline/description/jobTitle in it must
// appear in the page's own visible text. A structured claim the page does not make fails the build.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { copyViolations } from "./copy-rules.mjs";
import { visibleText } from "./check-rendered-copy.mjs";

const LD_RE = /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script\s*>/gi;
/** Keys whose string values are claims, so each must also be on the page. */
const PARITY_KEYS = new Set(["name", "headline", "description", "jobTitle"]);
const LLMS_FILES = ["llms.txt", "llms-full.txt"];

function* htmlFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(full);
    else if (entry.isFile() && entry.name.endsWith(".html")) yield full;
  }
}

/** The JSON text of every JSON-LD block in a page. */
export function jsonLdBlocks(html) {
  return [...html.matchAll(LD_RE)].map((match) => match[1]);
}

function* walkStrings(node, key = "") {
  if (typeof node === "string") yield [key, node];
  else if (Array.isArray(node)) for (const item of node) yield* walkStrings(item, key);
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) yield* walkStrings(v, k);
}

/**
 * Problems in one page's JSON-LD.
 * @param {string} html the built page
 * @param {string} origin the site origin, e.g. "https://portfolio.kellidoscope.com"
 * @returns {string[]} problem ids; [] when clean
 */
export function jsonLdProblems(html, origin) {
  const problems = [];
  const text = visibleText(html);
  for (const block of jsonLdBlocks(html)) {
    let data;
    try {
      data = JSON.parse(block);
    } catch {
      problems.push("jsonld-invalid-json");
      continue;
    }
    for (const [key, value] of walkStrings(data)) {
      if ((key === "@id" || key === "url") && !value.startsWith(`${origin}/`)) problems.push(`jsonld-foreign-${key}:${value}`);
      if (key === "sameAs" && !value.startsWith("https://")) problems.push(`jsonld-insecure-sameAs:${value}`);
      if (PARITY_KEYS.has(key) && !text.includes(value)) problems.push(`jsonld-not-on-page:${key}=${value.slice(0, 50)}`);
      for (const rule of copyViolations(value, { rendered: true })) problems.push(`jsonld-${rule}`);
    }
  }
  return [...new Set(problems)];
}

/** Problems in the built llms files: missing, banned copy, or a link to this site that does not exist in dist/. */
export function llmsProblems(distDir, origin) {
  const problems = [];
  for (const name of LLMS_FILES) {
    const file = join(distDir, name);
    if (!existsSync(file)) {
      problems.push(`${name}:missing`);
      continue;
    }
    const text = readFileSync(file, "utf8");
    // Both llms files list the work history, which names the employer.
    for (const rule of copyViolations(text, { rendered: true, employer: true })) problems.push(`${name}:${rule}`);
    for (const [, url] of text.matchAll(/\((https:\/\/[^)\s]+)\)/g)) {
      if (!url.startsWith(`${origin}/`)) continue;
      const path = url.slice(origin.length).split("#")[0];
      const target = join(distDir, path);
      const exists = path.endsWith("/") ? existsSync(join(target, "index.html")) : existsSync(target) && statSync(target).isFile();
      if (!exists) problems.push(`${name}:dead-link:${path}`);
    }
  }
  return problems;
}

/** All problems in a built site: "page:problem" entries, sorted. */
export function checkMachineReadable(distDir, origin) {
  if (!statSync(distDir).isDirectory()) throw new Error(`${distDir} is not a directory`);
  const problems = [];
  for (const file of htmlFiles(distDir)) {
    const rel = relative(distDir, file).split(sep).join("/");
    if (rel.startsWith("demos/")) continue; // trace pages quote SEC filings
    for (const problem of jsonLdProblems(readFileSync(file, "utf8"), origin)) problems.push(`${rel}:${problem}`);
  }
  problems.push(...llmsProblems(distDir, origin));
  return problems.sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const distDir = process.argv[2] ?? "dist";
  const origin = process.argv[3] ?? "https://portfolio.kellidoscope.com";
  const problems = checkMachineReadable(distDir, origin);
  if (problems.length > 0) {
    console.error(`Machine-readable check FAILED: ${problems.length} problems in ${distDir}/`);
    for (const entry of problems) console.error(`  ${entry}`);
    process.exit(1);
  }
  console.log(`Machine-readable check passed: JSON-LD and llms files in ${distDir}/ match the pages and the copy rules.`);
}
