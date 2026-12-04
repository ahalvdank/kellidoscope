// Banned-copy rules shared by tests/copy-rules.test.ts (source files) and
// scripts/check-rendered-copy.mjs (visible text of the built pages).

export const OWN_AND_AGENT_CODE_CLAUSE = "I wrote code, and AI coding agents acted like my staff engineers and force multipliers";
export const AI_BUILD_ROLE_SENTENCE = `I was the architect, product manager and engineering team lead. ${OWN_AND_AGENT_CODE_CLAUSE}`;

/** A North-American style number: 404-357-9516, (404) 357 9516, +1 404.357.9516. */
export const PHONE_NUMBER = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/;

/** Rules for every copy file and every rendered page. Each returns true when the text violates it. */
const GLOBAL_RULES = [
  // Andrew wrote code himself; AI agents multiplied that work and were not the only coders.
  // This rule still flags "coded" anywhere, and "wrote" outside the approved clause above.
  ["wrote-or-coded", (t) => /\bwrote\b|\bcoded\b/i.test(t.split(OWN_AND_AGENT_CODE_CLAUSE).join(""))],
  [
    "team-lead-outside-role-sentence",
    (t) => (t.match(/engineering team lead/gi) ?? []).length !== t.split(AI_BUILD_ROLE_SENTENCE).length - 1,
  ],
  // The staff-engineer comparison is a metaphor; never imply he managed human engineers.
  ["my-team", (t) => /\bmy team\b|managed (a |my )?team/i.test(t)],
  ["vendor-or-deal-figure", (t) => /PitchBook|Mintel|IBISWorld|Euromonitor|\$4M|\$50M|8 deals|6 closed|SPV/.test(t)],
  ["partner-permission", (t) => /partner permission/i.test(t)],
  ["needs-fact", (t) => t.includes("[NEEDS FACT")],
  ["clean-room", (t) => /clean[- ]?room/i.test(t)],
  ["parity", (t) => /parity|matched[- ]claim recall/i.test(t)],
  // No phone number anywhere public: pages, structured data, llms files, the résumé PDF's text.
  ["phone-number", (t) => PHONE_NUMBER.test(t)],
  ["parity-recall-figure", (t) => /\b(87\.3|97\.1|77\.8|79\.5|86\.4|84\.8|95\.9|73\.6|84\.1)%/.test(t)],
];

/** Rules the public résumé PDF is exempt from: it carries the fund's deal figures by Andrew's decision. */
const RESUME_EXEMPT = new Set(["vendor-or-deal-figure"]);

/** Rules for copy that reaches the site (not the internal content/ planning files). */
const RENDERED_RULES = [
  ["stale-8-company-sample", (t) => /8[- ]compan|16[- ]filing|16 10-Ks/i.test(t)],
  ["blind-tasting-repo-stats", (t) => /68 test files/i.test(t)],
  // The site calls the fund platform "VC diligence". The employer is named only where the work history
  // lists it (opts.employer); everywhere else, and in any other form, the name is banned.
  ["fund-name", (t) => /beckett/i.test(t)],
];

/** The employer as the work history lists it. */
export const EMPLOYER_NAME = "Beckett Industries";

/** "production" is banned for the 10-K KB and the portfolio manager (the VC diligence case study may use it). */
const PRODUCTION_RULE = ["production", (t) => /production/i.test(t)];

/**
 * Ids of the rules a text breaks.
 * @param {string} text copy to check
 * @param {{ rendered?: boolean, production?: boolean, resume?: boolean, employer?: boolean }} [opts]
 *   employer: the text lists the work history, so it may name the employer as EMPLOYER_NAME; rendered: also apply the
 *   site-copy rules; production: also ban the word "production"; resume: the public résumé PDF's text,
 *   which keeps the deal figures Andrew approved for it (2026-11-23) but is held to every other rule
 * @returns {string[]} violated rule ids, [] when clean
 */
export function copyViolations(text, { rendered = false, production = false, resume = false, employer = false } = {}) {
  const rules = [...GLOBAL_RULES, ...(rendered ? RENDERED_RULES : []), ...(production ? [PRODUCTION_RULE] : [])];
  return rules
    .filter(([id]) => !(resume && RESUME_EXEMPT.has(id)))
    .filter(([id, broken]) => broken(employer && id === "fund-name" ? text.split(EMPLOYER_NAME).join("") : text))
    .map(([id]) => id);
}
