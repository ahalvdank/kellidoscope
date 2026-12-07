// Light and dark colors for the whole site. Tailwind's palettes are served from CSS variables, so the
// components keep their usual classes (bg-white, text-slate-700) and the theme swaps underneath them.
// Dark is not a second set of classes: each shade takes the value of its mirror (50 <-> 950), and
// `white` becomes the dark card surface, so a filled button turns into a light fill with dark text.
// `black` is left alone, for things that stay dark in both themes (video frames).
import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

const PALETTES = ["slate", "stone", "zinc", "oxblood", "emerald", "amber", "rose", "red", "green", "teal", "sky", "violet", "orange", "blue", "purple", "yellow", "gray"];
const SHADES = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];
// Not a strict reversal: 600 and 700 both map to 300 (a literal mirror would send 600 to 400). Deliberate: the coloured
// 600s and 700s are the category stripes and strong accents, and on dark surfaces they should read as bright as their
// light-mode role. Measured on the #161a22 card across the coloured palettes: at least 9.18:1 as 300, 6.30:1 as 400
// (both pass AA). The neutrals (slate, stone, zinc, gray) do not use this map; they take the hand-tuned NEUTRAL_DARK ramp.
const MIRROR = { 50: "950", 100: "900", 200: "800", 300: "700", 400: "500", 500: "400", 600: "300", 700: "300", 800: "200", 900: "100", 950: "50" };

// The accent family. Tailwind has no oxblood, so the ramp is written out; 700 is the light accent (#7c2d37) and
// 950 the tint behind highlighted stages in dark. Dark mode mirrors it like the built-in palettes (50 <-> 950).
const CUSTOM_PALETTES = {
  oxblood: {
    50: "#fdf2f4", 100: "#fbe4e8", 200: "#f5c6ce", 300: "#e99aa8", 400: "#d36a7e", 500: "#b04257",
    600: "#963745", 700: "#7c2d37", 800: "#62222b", 900: "#4a1a21", 950: "#2a1419",
  },
};

// The neutrals are tuned by hand: a cool obsidian canvas, cards one step lighter, borders a step above that.
// Neutral, not navy, so the warm rose accent reads balanced instead of pink-on-blue.
const NEUTRAL_DARK = ["#0d0f12", "#161a22", "#262b36", "#3a4150", "#646d7c", "#94a0b0", "#aab4c2", "#cbd2dc", "#e2e6ec", "#f1f3f6", "#f8f9fb"];
const NEUTRALS = {
  slate: NEUTRAL_DARK,
  stone: NEUTRAL_DARK,
  zinc: NEUTRAL_DARK,
  gray: NEUTRAL_DARK,
};

const SURFACES = {
  light: {
    "--editorial-bg": "#ffffff", "--editorial-band": "#f5f6f8", "--editorial-surface": "#ffffff", "--editorial-ink": "#0f172a",
    "--editorial-muted": "#475569", "--editorial-border": "#e2e8f0", "--editorial-accent": "#7c2d37", "--editorial-accent-tint": "#fdf2f4",
    "--editorial-btn": "#7c2d37", "--editorial-btn-ink": "#ffffff", "--editorial-btn-edge": "#7c2d37",
    "--workspace-bg": "#f8fafc", "--workspace-surface": "#ffffff", "--workspace-ink": "#0f172a",
    "--workspace-muted": "#475569", "--workspace-border": "#cbd5e1",
  },
  dark: {
    "--editorial-bg": "#0d0f12", "--editorial-band": "#12151b", "--editorial-surface": "#161a22", "--editorial-ink": "#e2e6ec",
    "--editorial-muted": "#a6afbd", "--editorial-border": "#262b36", "--editorial-accent": "#fda4af", "--editorial-accent-tint": "#2a1419",
    // Filled buttons stay deep oxblood with white text (7.17:1); the #fda4af accent is for links and rules only.
    // The edge (oxblood-500) gives the button a 3.12:1 boundary against the #161a22 cards.
    "--editorial-btn": "#963745", "--editorial-btn-ink": "#ffffff", "--editorial-btn-edge": "#b04257",
    "--workspace-bg": "#0d0f12", "--workspace-surface": "#161a22", "--workspace-ink": "#e2e6ec",
    "--workspace-muted": "#a6afbd", "--workspace-border": "#3a4150",
  },
};

/** The architecture diagrams carry their light colors as SVG attributes; these replace them in dark. */
const DIAGRAM_DARK = {
  fill: {
    "#f1f5f9": "#161a22", "#fdf2f4": "#2a1419", "#ecfdf5": "#052e22",
    "#0f172a": "#f1f3f6", "#475569": "#aab4c2", "#4a1a21": "#fbe4e8", "#7c2d37": "#fda4af",
    "#064e3b": "#d1fae5", "#065f46": "#6ee7b7", "#64748b": "#94a0b0",
  },
  stroke: { "#94a3b8": "#646d7c", "#b04257": "#e57285", "#10b981": "#34d399", "#64748b": "#94a0b0" },
};

const PROSE_DARK = {
  body: "#cbd2dc", headings: "#f1f3f6", lead: "#aab4c2", links: "#fda4af", bold: "#f1f3f6", counters: "#94a0b0",
  bullets: "#646d7c", hr: "#262b36", quotes: "#f1f3f6", "quote-borders": "#3a4150", captions: "#94a0b0",
  kbd: "#f1f3f6", code: "#f1f3f6", "pre-code": "#e2e6ec", "pre-bg": "#0d0f12", "th-borders": "#3a4150", "td-borders": "#262b36",
};

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");

function variables(mode) {
  const out = { "color-scheme": mode, ...SURFACES[mode], "--c-white": channels(mode === "light" ? "#ffffff" : SURFACES.dark["--editorial-surface"]) };
  for (const name of PALETTES) {
    SHADES.forEach((shade, i) => {
      const ramp = CUSTOM_PALETTES[name] ?? colors[name];
      const hex = mode === "light" ? ramp[shade] : (NEUTRALS[name]?.[i] ?? ramp[MIRROR[shade]]);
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
