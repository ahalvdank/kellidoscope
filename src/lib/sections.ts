/**
 * Splits rendered Markdown HTML at its `<h2 id="...">` headings so a page can place components
 * (diagrams, the evals ledger, the trace teaser) between copy sections.
 *
 * Content before the first h2 is the section "intro". Each other section keeps its own h2.
 */
export interface SectionReader {
  /** HTML of one section; throws when the copy has no such section. */
  get(id: string): string;
  /** Throws when a section was never read, so no copy is silently dropped from a page. */
  assertAllUsed(): void;
  /** Each h2 section's id and plain heading text, in page order (for an "On this page" list). */
  headings(): { id: string; text: string }[];
}

const H2_TEXT = /^<h2\b[^>]*>([\s\S]*?)<\/h2>/;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Decodes numeric (&#38;, &#x26; as Astro emits) and the basic named entities; leaves others as written. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] !== "#") return NAMED[body.toLowerCase()] ?? entity;
    const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

/** A heading's inner HTML as plain text: tags dropped, entities decoded. */
function plainHeading(sectionHtml: string): string {
  const inner = H2_TEXT.exec(sectionHtml)?.[1] ?? "";
  return decodeEntities(inner.replace(/<[^>]+>/g, "")).trim();
}

const H2_START = /<h2\b[^>]*\bid="([^"]+)"[^>]*>/g;

export function splitSections(html: string, source: string): SectionReader {
  const sections = new Map<string, string>();
  const starts = Array.from(html.matchAll(H2_START));

  const intro = html.slice(0, starts[0]?.index ?? html.length).trim();
  if (intro) sections.set("intro", intro);

  starts.forEach((match, i) => {
    const id = match[1];
    if (sections.has(id)) throw new Error(`${source}: duplicate section "${id}"`);
    const end = starts[i + 1]?.index ?? html.length;
    sections.set(id, html.slice(match.index, end).trim());
  });

  const used = new Set<string>();
  return {
    get(id) {
      const section = sections.get(id);
      if (section === undefined) {
        throw new Error(`${source}: no section "${id}" (have: ${[...sections.keys()].join(", ")})`);
      }
      used.add(id);
      return section;
    },
    assertAllUsed() {
      const unused = [...sections.keys()].filter((id) => !used.has(id));
      if (unused.length > 0) throw new Error(`${source}: sections not placed on the page: ${unused.join(", ")}`);
    },
    headings() {
      return [...sections.entries()].filter(([id]) => id !== "intro").map(([id, section]) => ({ id, text: plainHeading(section) }));
    },
  };
}
