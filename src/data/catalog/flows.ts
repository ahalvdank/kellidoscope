/**
 * Process diagrams for the catalog content pipelines case study. Each flow is a "snake": rows
 * alternate left-to-right and right-to-left. Nodes are stored in step order; `direction` tells the
 * renderer which way to lay a row out, so a right-to-left row is not reversed here.
 *
 * `kind` sets the node's accent colour: input (blue), sql (teal), llm (purple), search (amber),
 * validate (coral: assembly and selection), write (amber copy steps), check (green: scoring and
 * confidence checks), output (grey).
 */
export interface FlowNode {
  badge: string;
  title: string;
  bullets: string[];
  kind: "input" | "sql" | "llm" | "search" | "validate" | "write" | "check" | "output";
  tag?: "LLM" | "SQL" | "SEARCH";
  gate?: { pass: string; fail: string };
}

export interface FlowRow {
  label: string;
  direction: "ltr" | "rtl";
  nodes: FlowNode[];
  /** Upstream preparation, drawn faded. */
  faded?: boolean;
}

/** Shown after a faded row's label, on the page and in /llms-full.txt. */
export const FADED_ROW_NOTE = "(upstream preparation)";

/** Each diagram's accessible name on the page, also its heading in /llms-full.txt. */
export const FLOW_LABELS = {
  copy: "Copy generation pipeline",
  discoveryHigh: "Attribute discovery pipeline, high-level flow",
  discoveryDetailed: "Attribute discovery pipeline, detailed flow",
} as const;

/** Copy generation: product data to finished presentation copy, with a draft, score and revise loop. */
export const COPY_FLOW: FlowRow[] = [
  {
    label: "Prepare the inputs",
    direction: "ltr",
    faded: true,
    nodes: [
      {
        badge: "1 Input",
        title: "Product Presentations",
        kind: "input",
        bullets: [
          "For each new presentation, the source products an upstream matching pipeline linked to it",
          "Plus the attributes gathered for those products: the raw material for features and copy",
        ],
      },
      {
        badge: "2 Analyze",
        title: "Identify Key Features",
        kind: "llm",
        tag: "LLM",
        bullets: [
          "A SQL lookup finds similar presentations from other product families and pulls their existing copy as reference",
          "The LLM reads the product specs plus that reference copy and lists the features worth highlighting",
        ],
      },
      {
        badge: "3 Analyze",
        title: "Clean Up and Compare",
        kind: "llm",
        tag: "LLM",
        bullets: [
          "Merges duplicate or inconsistent feature wording into one standard form",
          "Flags which features set this presentation apart from its neighbors",
        ],
      },
    ],
  },
  {
    label: "Build the brief",
    direction: "rtl",
    nodes: [
      {
        badge: "4 Analyze",
        title: "Turn Features into Benefits",
        kind: "llm",
        tag: "LLM",
        bullets: [
          "Explains what each feature does for the customer's job, in plain, specific language",
          "Features with no real customer value are dropped",
        ],
      },
      {
        badge: "5 Assemble",
        title: "Build the Writing Brief",
        kind: "input",
        bullets: [
          "Combines product facts, differentiating features and customer benefits into one structured brief",
          "Gives the copywriting steps a single source of truth",
        ],
      },
      {
        badge: "6 Write",
        title: "Step 1: Read the Brief",
        kind: "write",
        tag: "LLM",
        bullets: [
          "Reads the completed writing brief once before drafting begins",
          "Runs a single time and sets up everything the next steps need",
        ],
      },
    ],
  },
  {
    label: "Draft, review and revise",
    direction: "ltr",
    nodes: [
      {
        badge: "7 Write",
        title: "Step 2: Write the Opening Line",
        kind: "write",
        tag: "LLM",
        bullets: [
          "Drafts two candidate opening lines, the most important sentence in any presentation",
          "On repeat rounds, the previous reviewer feedback is included so the model knows what to fix",
        ],
      },
      {
        badge: "8 Write",
        title: "Step 3: Write the Full Body",
        kind: "write",
        tag: "LLM",
        bullets: [
          "Builds one complete narrative for each of the two opening lines",
          "Reviewer feedback from the previous round is applied here too",
        ],
      },
      {
        badge: "9 Check",
        title: "Step 4: Score the Drafts",
        kind: "check",
        tag: "LLM",
        bullets: [
          "Scores both drafts against a copy-quality rubric (0 to 14) and picks a winner",
          "Loops back to Steps 2 and 3 until the quality bar is met",
        ],
        gate: { pass: "Move to Step 5", fail: "Send feedback back to Steps 2 and 3" },
      },
    ],
  },
  {
    label: "Finish and save",
    direction: "rtl",
    nodes: [
      {
        badge: "10 Write",
        title: "Step 5: Final Polish",
        kind: "write",
        tag: "LLM",
        bullets: [
          "One last pass on the winning draft for readability, grammar and house style",
          "Always runs once at the end, however many revision rounds happened",
        ],
      },
      {
        badge: "11 Output",
        title: "Finished Copy",
        kind: "output",
        bullets: [
          "The completed presentation copy, ready for review",
          "Includes the opening line, full narrative and a quality score",
        ],
      },
      {
        badge: "12 Output",
        title: "Saved for Next Steps",
        kind: "output",
        tag: "SQL",
        bullets: [
          "Copy is written back to the database for downstream use",
          "Feature and benefit content is also saved to support future presentations in the same family",
        ],
      },
    ],
  },
];

/** Attribute discovery, plain-language view. Running example: primary feature "Cordless". */
export const DISCOVERY_HIGH: FlowRow[] = [
  {
    label: "Find the right comparisons",
    direction: "ltr",
    nodes: [
      {
        badge: "1 Start",
        title: "New Presentation",
        kind: "input",
        bullets: [
          "A new presentation needs to know which attributes will describe and organize it",
          'Example: primary feature "Cordless"',
        ],
      },
      {
        badge: "2 Load",
        title: "Set Two Reference Points",
        kind: "sql",
        tag: "SQL",
        bullets: [
          "Nearest neighbor: the most similar existing presentation and the attributes it already has",
          "Context blueprint: the standard attributes for this product family",
        ],
      },
      {
        badge: "3 Search",
        title: "Find Presentations with the Same Primary Feature",
        kind: "search",
        tag: "SEARCH",
        bullets: [
          "Looks across other product families for presentations built around the same primary feature",
          "Example: cordless saws, grinders, impact wrenches",
        ],
      },
    ],
  },
  {
    label: "Build the candidate list",
    direction: "rtl",
    nodes: [
      {
        badge: "4 Assemble",
        title: "Build the Candidate List",
        kind: "validate",
        bullets: [
          "Collect attributes from every matched presentation",
          "Drop anything the nearest neighbor already has",
          "Add back blueprint attributes the nearest neighbor is missing",
        ],
      },
      {
        badge: "5 Trim",
        title: "Pre-filter",
        kind: "search",
        bullets: ["A fast text-similarity filter narrows the list to the strongest candidates before the LLM passes"],
      },
      {
        badge: "6 Decide",
        title: "LLM Selects and Labels",
        kind: "llm",
        tag: "LLM",
        bullets: [
          "Three review passes per candidate:",
          "1. Does it relate to the primary feature?",
          "2. Does it make sense for this family?",
          "3. What role does it play?",
        ],
      },
    ],
  },
  {
    label: "Decide and save",
    direction: "ltr",
    nodes: [
      {
        badge: "7 Validate",
        title: "Keep the Confident Ones",
        kind: "check",
        bullets: [
          "Keep only attributes with high confidence and a valid role, then set their priority order",
          "ORGANIZING defines the presentation",
          "COMPARING drives selection",
          "CONFIRMING confirms fit",
        ],
      },
      {
        badge: "8 Output",
        title: "Saved for Copywriting",
        kind: "output",
        tag: "SQL",
        bullets: ["Discovered attributes and their roles are recorded, ready for the copy generation step"],
      },
    ],
  },
];

/** Attribute discovery with the mechanics: what is loaded, how candidates are assembled and selected. */
export const DISCOVERY_DETAILED: FlowRow[] = [
  {
    label: "Load and search",
    direction: "ltr",
    nodes: [
      {
        badge: "1 Input",
        title: "Presentation IDs",
        kind: "input",
        bullets: [
          "Presentations come from the earlier naming stage, grouped by product family so each family is processed together",
        ],
      },
      {
        badge: "2 Load",
        title: "Presentation and Product Data",
        kind: "sql",
        tag: "SQL",
        bullets: [
          "Pulls each presentation, its source products and its primary feature",
          "Queries run in chunks to stay under the database parameter limit",
        ],
      },
      {
        badge: "3 Load",
        title: "Reference Points",
        kind: "sql",
        tag: "SQL",
        bullets: [
          "Nearest neighbor: its full attribute list, looked up by presentation",
          "Context blueprint: base-family attributes, looked up by product family plus context",
        ],
      },
    ],
  },
  {
    label: "Retrieve and assemble",
    direction: "rtl",
    nodes: [
      {
        badge: "4 Search",
        title: "Cross-Family Search",
        kind: "search",
        tag: "SEARCH",
        bullets: [
          "An Elasticsearch search over a catalog index finds presentations that share the same primary feature in other families",
        ],
      },
      {
        badge: "5 Rank",
        title: "Rank the Matches",
        kind: "search",
        bullets: [
          "Matches are ranked by how close they sit to the new presentation in the product hierarchy",
          "A quality floor rejects weak matches even when the list would otherwise be short",
        ],
      },
      {
        badge: "6 Assemble",
        title: "Candidate List",
        kind: "validate",
        bullets: [
          "Step A: collect attributes from all matched presentations",
          "Step B: remove anything the nearest neighbor already has (matched by attribute ID)",
          "Step C: add back blueprint attributes the neighbor is missing",
        ],
      },
    ],
  },
  {
    label: "Select with the LLM",
    direction: "ltr",
    nodes: [
      {
        badge: "7 Filter",
        title: "Pre-filter",
        kind: "search",
        bullets: ["Text-similarity scoring (TF-IDF) ranks candidates; the top set goes forward to the LLM passes"],
      },
      {
        badge: "8 LLM",
        title: "Relevance Passes",
        kind: "llm",
        tag: "LLM",
        bullets: [
          "Pass 1: does the attribute relate to the primary feature?",
          "Pass 2: does it make sense for this specific family?",
          "Example: battery voltage fits drills",
        ],
      },
      {
        badge: "9 LLM",
        title: "Role Assignment",
        kind: "llm",
        tag: "LLM",
        bullets: [
          "Pass 3: classify each survivor into a role",
          "ORGANIZING defines the presentation",
          "COMPARING drives selection",
          "CONFIRMING confirms fit",
        ],
      },
    ],
  },
  {
    label: "Validate and save",
    direction: "rtl",
    nodes: [
      {
        badge: "10 Select",
        title: "Adaptive Quality Selection",
        kind: "validate",
        bullets: ["Keeps as many attributes as clear the quality bar, rather than a fixed count per presentation"],
      },
      {
        badge: "11 Validate",
        title: "Confidence and Priority",
        kind: "check",
        bullets: ["Each role has its own minimum confidence", "Survivors get a priority order"],
      },
      {
        badge: "12 Output",
        title: "Record Results",
        kind: "output",
        tag: "SQL",
        bullets: ["Writes attributes, roles and reference copy links for the copywriting stage"],
      },
    ],
  },
];
