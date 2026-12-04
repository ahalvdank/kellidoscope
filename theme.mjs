// Light and dark colors for the whole site. Tailwind's palettes are served from CSS variables, so the
// components keep their usual classes (bg-white, text-slate-700) and the theme swaps underneath them.
// Dark is not a second set of classes: each shade takes the value of its mirror (50 <-> 950), and
// `white` becomes the dark card surface, so a filled button turns into a light fill with dark text.
// `black` is left alone, for things that stay dark in both themes (video frames).
import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

const PALETTES = ["slate", "stone", "zinc", "indigo", "emerald", "amber", "rose", "red", "green", "teal", "sky", "violet", "orange", "blue", "purple", "yellow", "gray"];
const SHADES = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];
const MIRROR = { 50: "950", 100: "900", 200: "800", 300: "700", 400: "500", 500: "400", 600: "300", 700: "300", 800: "200", 900: "100", 950: "50" };

// The neutrals are tuned by hand: a navy canvas, cards one step lighter, borders a step above that.
const NEUTRAL_DARK = ["#0f1729", "#1b2437", "#263247", "#3a475e", "#64748b", "#94a3b8", "#aab6ca", "#cbd5e1", "#e2e8f0", "#f1f5f9", "#f8fafc"];
const NEUTRALS = {
  slate: NEUTRAL_DARK,
  stone: ["#0f1729", "#0f1626", ...NEUTRAL_DARK.slice(2)],
  zinc: NEUTRAL_DARK,
  gray: NEUTRAL_DARK,
};

const SURFACES = {
  light: {
    "--editorial-bg": "#fafaf9", "--editorial-surface": "#ffffff", "--editorial-ink": "#0f172a",
    "--editorial-muted": "#475569", "--editorial-border": "#e2e8f0", "--editorial-accent": "#3730a3",
    "--workspace-bg": "#f8fafc", "--workspace-surface": "#ffffff", "--workspace-ink": "#0f172a",
    "--workspace-muted": "#475569", "--workspace-border": "#cbd5e1",
  },
  dark: {
    "--editorial-bg": "#0b1120", "--editorial-surface": "#141d30", "--editorial-ink": "#e2e8f0",
    "--editorial-muted": "#a8b3c7", "--editorial-border": "#263247", "--editorial-accent": "#a5b4fc",
    "--workspace-bg": "#0b1120", "--workspace-surface": "#141d30", "--workspace-ink": "#e2e8f0",
    "--workspace-muted": "#a8b3c7", "--workspace-border": "#3a475e",
  },
};

/** The architecture diagrams carry their light colors as SVG attributes; these replace them in dark. */
const DIAGRAM_DARK = {
  fill: {
    "#f1f5f9": "#1b2437", "#eef2ff": "#1e1b4b", "#ecfdf5": "#052e22",
    "#0f172a": "#f1f5f9", "#475569": "#aab6ca", "#1e1b4b": "#e0e7ff", "#3730a3": "#a5b4fc",
    "#064e3b": "#d1fae5", "#065f46": "#6ee7b7", "#64748b": "#94a3b8",
  },
  stroke: { "#94a3b8": "#64748b", "#6366f1": "#818cf8", "#10b981": "#34d399", "#64748b": "#94a3b8" },
};

const PROSE_DARK = {
  body: "#cbd5e1", headings: "#f1f5f9", lead: "#aab6ca", links: "#a5b4fc", bold: "#f1f5f9", counters: "#94a3b8",
  bullets: "#64748b", hr: "#263247", quotes: "#f1f5f9", "quote-borders": "#3a475e", captions: "#94a3b8",
  kbd: "#f1f5f9", code: "#f1f5f9", "pre-code": "#e2e8f0", "pre-bg": "#0f1729", "th-borders": "#3a475e", "td-borders": "#263247",
};

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");

function variables(mode) {
  const out = { "color-scheme": mode, ...SURFACES[mode], "--c-white": channels(mode === "light" ? "#ffffff" : SURFACES.dark["--editorial-surface"]) };
  for (const name of PALETTES) {
    SHADES.forEach((shade, i) => {
      const hex = mode === "light" ? colors[name][shade] : (NEUTRALS[name]?.[i] ?? colors[name][MIRROR[shade]]);
      out[`--c-${name}-${shade}`] = channels(hex);
    });
  }
  return out;
}

const themed = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
export const themedColors = {
  white: themed("white"),
  ...Object.fromEntries(PALETTES.map((name) => [name, Object.fromEntries(SHADES.map((shade) => [shade, themed(`${name}-${shade}`)]))])),
};

/** Rules that apply in dark only, written against a root selector. */
function darkRules(root) {
  const rules = { [root]: variables("dark") };
  for (const [attribute, map] of Object.entries(DIAGRAM_DARK)) {
    for (const [from, to] of Object.entries(map)) rules[`${root} svg[data-variant] [${attribute}="${from}"]`] = { [attribute]: to };
  }
  // The typography plugin writes its own hex colors, so prose is re-colored here. Code blocks stay dark.
  rules[`${root} .prose`] = Object.fromEntries(Object.entries(PROSE_DARK).map(([key, value]) => [`--tw-prose-${key}`, value]));
  // Company and school logos keep their own colors, so each sits on a light chip.
  rules[`${root} .logo-chip`] = { "background-color": "#f8fafc", "border-radius": "6px", padding: "4px 6px", "box-sizing": "content-box" };
  return rules;
}

// Dark follows the system unless the visitor picked light; picking dark wins either way. Both are
// screen only, so printing is always light. `.keep-light` holds a subtree (the data map) in light.
export const themePlugin = plugin(({ addBase }) => {
  addBase({
    ":root": variables("light"),
    "@media screen and (prefers-color-scheme: dark)": darkRules(':root:not([data-theme="light"])'),
    "@media screen": darkRules(':root[data-theme="dark"]'),
  });
  addBase({ ".keep-light": variables("light") });
});
