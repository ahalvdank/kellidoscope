/** One run of text from a copy string, with `**bold**` spans marked. */
export interface TextRun {
  text: string;
  strong: boolean;
}

/**
 * Splits copy that marks key figures as `**bold**` into runs the page renders as <strong>.
 * @throws Error on an unclosed `**`, so a typo fails the build instead of showing stray asterisks.
 */
export function emphasize(copy: string): TextRun[] {
  const parts = copy.split("**");
  if (parts.length % 2 === 0) throw new Error(`Unclosed ** in copy: "${copy.slice(0, 60)}"`);
  return parts.map((text, index) => ({ text, strong: index % 2 === 1 })).filter((run) => run.text !== "");
}

/** The copy as plain text, for meta tags, JSON-LD and plain-text files. */
export const plainText = (copy: string): string =>
  emphasize(copy)
    .map((run) => run.text)
    .join("");
