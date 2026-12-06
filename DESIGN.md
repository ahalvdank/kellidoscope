# Design system: Option B, Crisp Archival Oxblood

The site's visual rules. Read this before changing any color, font, radius or card. The goal is an art-directed
editorial look: crisp white paper, a cool obsidian dark mode, one oxblood accent and a serif display face.
Do not drift back to default indigo, Inter-only headings, warm stone backgrounds or mixed corner radii.

## Where tokens live

- **Colors** are CSS variables defined once in `theme.mjs` (`SURFACES`, `NEUTRAL_DARK`, `CUSTOM_PALETTES`,
  `DIAGRAM_DARK`, `PROSE_DARK`). Tailwind's palettes are served from those variables, so components keep their
  usual classes (`bg-white`, `text-slate-700`) and dark mode swaps underneath them. Never write a second set
  of `dark:` classes. Each shade takes the value of its mirror (50 <-> 950) in dark, and `white` becomes the dark
  card surface, so a filled button turns into a light fill with dark text. `black` is left alone.
- **Fonts** are in `tailwind.config.mjs` (`font-sans`, `font-display`, `font-mono`) and loaded in `src/layouts/BaseLayout.astro`.
- **Heading rule, motion and the dark image filter** are in `src/styles/global.css`.
- The home page's chapter bands use `bg-editorial-band`, never a Tailwind stone or slate tint.

## Color

| Token | Light | Dark |
|---|---|---|
| `--editorial-bg` | `#ffffff` | `#0d0f12` |
| `--editorial-band` (alternating chapters) | `#f5f6f8` | `#12151b` |
| `--editorial-surface` (cards) | `#ffffff` | `#161a22` |
| `--editorial-border` | `#e2e8f0` | `#262b36` |
| `--editorial-ink` | `#0f172a` | `#e2e6ec` |
| `--editorial-muted` | `#475569` | `#a6afbd` |
| `--editorial-accent` | `#7c2d37` | `#fda4af` |
| `--editorial-accent-tint` (highlighted stage) | `#fdf2f4` | `#2a1419` |
| `--editorial-btn` (filled buttons and badges) | `#7c2d37` | `#963745` |
| `--editorial-btn-ink` (text on a filled button) | `#ffffff` | `#ffffff` |
| `--editorial-btn-edge` (inset ring on a filled button) | `#7c2d37` | `#b04257` |

- The accent family is the `oxblood` palette (`CUSTOM_PALETTES` in `theme.mjs`). There is no `indigo` palette; do not add one.
- Dark neutrals are cool charcoal, not navy, so the warm `#fda4af` reads balanced.
- Architecture diagrams carry light hex colors as SVG attributes; `DIAGRAM_DARK` maps each to its dark value.
  Change an SVG color and its `DIAGRAM_DARK` entry together.
- Category colors (the catalog flow's purple LLM node, the entity buckets) are data encodings, not accents. They stay distinct hues.
- Logos keep their own colors in both themes. Never recolor them or box them.
- In dark mode a logo may be swapped for its owner's official dark-surface (white or light) wordmark, as a `.light-only` /
  `.dark-only` pair. Only an official asset from the owner's brand guidelines qualifies; never a recolor, filter or knockout
  we make. Show a light/dark mockup before shipping a swap. Kellogg ships this way (approved 2026-12-06): Kellogg's official
  horizontal lockup, purple `kellogg.png` in light and white `kellogg-white.png` in dark (white is 19.19:1 on `#0d0f12`; the
  purple was 1.82:1). Both are PNGs trimmed from the 2026 `KSM-Primary-Logo.zip` on kellogg.northwestern.edu/brand-tools/logos,
  rendered at 4x (64px tall) because no SVG is supplied. Set `logoDark` on the credential in `content/copy-home.md`.
- Filled buttons, CTAs and badges use `bg-editorial-btn text-editorial-btn-ink ring-1 ring-inset ring-editorial-btn-edge`, never
  `bg-editorial-accent`. In dark the button stays deep oxblood with white text (7.17:1); the ring (3.12:1 against the `#161a22`
  card) gives its edge the 3:1 a component boundary needs. `text-white` is not used on fills: `white` is the dark card surface in dark.
- `--editorial-accent` (`#fda4af` in dark) is for text links, thin rules and schematic borders only.
- Every text-on-fill pair must pass WCAG AA in both themes (`e2e/theme.spec.ts` checks text contrast).

## Typography

- **Newsreader** (`font-display`, optical sizing auto, weights 400-600): `h1`, `h2`, `h3` on editorial pages (global rule,
  scoped to `body.bg-editorial-bg` so the dense workspace tier keeps Inter) and the verbatim SEC filing quotes in `ProofStrip`.
- **Inter**: body prose, navigation, buttons, badges and dates (use `tabular-nums` for dates and metrics).
- **JetBrains Mono**: only genuine system or filing telemetry: the `ProofStrip` trace tag and FY/Item lines, the
  `SystemSchematic` stage and node labels, and code or numeric tables. Not for credential notes, card metrics or status,
  track tags, job dates, product status tags, eyebrows or the footer.

## Shape

- Containers (cards, `ProofStrip`, the headshot, media frames, dialogs): `rounded` (4px).
- Clickable buttons and CTAs: `rounded-md` (6px).
- `rounded-full` only for the 28px nav avatar, the `ThemeToggle` icon button and decorative window-chrome dots.
- No decorative left-border stripes or boxed tag pills. Use hairline dividers and whitespace.
- Selected work cards: framed 16:7 preview strip, then a hairline meta bar (bold metric left, plain status right).
- Captures follow the theme. Where a view exists in both themes, ship both and pair them with `.light-only` / `.dark-only`
  (the Selected work previews; set `previewDark` in the copy). A stark white capture with no dark twin opts in to `dim-in-dark`
  (`brightness(0.88)` in dark; `previewDim: true` in the copy, `dimInDark` on a figure). Dark captures (the cellar, the atlas,
  the portfolio manager) stay unfiltered. All three helpers are screen-only, so print shows the light capture, undimmed.
- Every image carries its file's real `width` and `height`.

## Motion

Pure CSS, 150-200ms `ease-out`, always inside `@media (prefers-reduced-motion: no-preference)`: the clip dialog open,
the top-bar menu reveal and card border color. No animation libraries.

## Locked constraints

- `scripts/check-rendered-copy.mjs` runs `copyViolations` over the visible text of every built page, so design changes that
  add copy (captions, alt text, aria-labels) are checked too. Hero copy is pinned by `tests/home-copy.test.ts`; change it deliberately.
- `npm run build` must pass all six post-build checks, including the CSP hash check and the bundle budget (250 KB / 80 KB).
  Fonts load from Google Fonts, which the CSP in `vercel.json` already allows.
- On the home page, Selected work must stay at least 1.25x the area of Independent products (`e2e/home.spec.ts`).
- Maps keep their attribution: the atlas caption on `/projects/wine-platform` carries the OpenStreetMap, OpenFreeMap,
  OpenMapTiles, Mapzen/AWS, Mapterhorn, USDA and USGS credit.
