/**
 * The case-study walkthrough: the order a visitor is led through the work by each page's "Next case study" bar,
 * ending back on the home page's contact section. Pages outside the sequence (the segmentation dashboard, the
 * query-trace demo) continue to the step after their parent case study.
 */
export interface WalkthroughStep {
  label: string;
  href: string;
}

export const WALKTHROUGH: WalkthroughStep[] = [
  { label: "Catalog AI", href: "/projects/catalog-pipelines/" },
  { label: "VC Diligence", href: "/projects/vc-diligence/" },
  { label: "10-K KB", href: "/projects/10k-kb/" },
  { label: "AI Governance Sandbox", href: "/projects/portfolio-manager/" },
  { label: "Wine Platform", href: "/projects/wine-platform/" },
];

/** The walkthrough's end: back to the overview and the contact links. */
export const WALKTHROUGH_END: WalkthroughStep = { label: "Back to Overview & Contact", href: "/#contact" };

/** Pages that carry the walkthrough without being steps, mapped to the step they belong to. */
const ATTACHED: Record<string, string> = {
  "/projects/segmentation-dashboard/": "/projects/catalog-pipelines/",
  "/demos/10k-kb/": "/projects/10k-kb/",
};

/**
 * The walkthrough position of a page.
 * @param pathname the page's URL path, with or without a trailing slash
 * @returns the next step (or the end) for a walkthrough page, null for any other page
 */
export function nextStep(pathname: string): WalkthroughStep | null {
  const path = pathname.replace(/\/?$/, "/");
  const anchor = ATTACHED[path] ?? path;
  const index = WALKTHROUGH.findIndex((step) => step.href === anchor);
  if (index === -1) return null;
  return WALKTHROUGH[index + 1] ?? WALKTHROUGH_END;
}
