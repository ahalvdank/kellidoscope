# TICKET-001: Douro quinta fly-through clip on the wine case study

**Status:** open
**Opened:** 2026-12-10, at Andrew's request
**Repo:** kellidoscope (recording drives the live wine journal at `siteConfig.cellarApp`; no wine-journal change unless labels need one)

## Why

The wine case study says the Douro quinta close-ups are in beta and that "this page shows no footage of them yet". Andrew wants a short video that flies around the Douro and zooms into the labeled quintas, so visitors can see the 3D atlas work instead of reading about it. The rights hold is lifted (fact PJ3d2), and the current wording is fact PJ3d3.

## What exists

- **The tour.** The live wine journal has a guided tour, `douroTour` ("Central Douro estates"), in `wine-journal/src/atlasTours.ts`. It's offered while one of the Douro places is selected (`placeIds` eu2022-pdo-pt-a1539 / a1540). Its 7 stops each have a name, a caption, a camera pose (zoom 14.6, pitch 64, per-stop bearing) and OSM sources:
  - Quinta de Santa Eufémia
  - Graham's · Quinta dos Malvedos
  - Dow's · Quinta do Bomfim
  - Quinta das Carvalhas
  - Sandeman · Quinta do Seixo
  - Croft · Quinta da Roêda
  - Taylor's · Quinta de Vargellas
- **The close-up.** The 3D scene lives in `wine-journal/src/closeup/` (`DouroCloseupScene.ts`) and is deployed.
- **Capture tooling** in this repo:
  - `scripts/capture/wine-journal.capture.ts` records the live demo with Playwright, with a warm-up pass and `guards.ts` (no sign-in, no account requests);
  - `scripts/compress-clips.sh` makes a web MP4 under 5 MB plus a poster frame;
  - `ClipModal` and the `clip` / `clipCaption` fields in `content/copy-wine-platform.md` show a clip on a card.

## Scope

1. **Capture script.** Add `scripts/capture/douro-tour.capture.ts`. It opens the live atlas signed out, selects the Douro, starts the Central Douro tour, flies stop to stop with each quinta's name and caption on screen, and opens the close-up at 2 or 3 of the stops for a slow camera move.
   - Record at desktop size (1280×800), after a warm-up pass so the clip doesn't open on a loading screen.
   - Reuse `guards.ts`.
2. **Trim and compress** with `compress-clips.sh`, to under 5 MB with a poster frame.
3. **Page.** Add the clip to the wine journal & 3D atlas card. The caption says it's a screen recording of the live atlas's Central Douro tour and that the quinta close-ups are in beta.
4. **Copy.** Replace "this page shows no footage of them yet" in the Wine atlas section and in Known limits. Keep "in beta" and "the full valley render is not deployed".
5. **Tests.** Update `tests/case-studies.test.ts`, which currently requires the beta wording and rejects the old line, to require the clip and its caption and to reject the "no footage" line. The build's CSP, bundle-budget and copy checks must pass.

## Acceptance criteria

- **Functional:**
  - The clip plays from the wine page in Chromium and WebKit, with a poster frame.
  - Each quinta shown is labeled on screen, by the tour caption or a label.
  - No signed-in UI or account request appears in the recording; the guards enforce this.
  - `npm run build` and `npm test` pass, as do the wine-platform and disclosure e2e specs.
- **User-facing:** a visitor on `/projects/wine-platform/` opens the atlas card's clip and watches a smooth fly-through of at least 4 labeled quintas, including one close-up, in under about 45 seconds.
- **Operational:** GoatCounter records clip opens (the existing clip events, if any); a production check after merge confirms that the clip URL and the poster return 200.

## Risks and open questions

- **Choppy WebGL in headless capture.** If the recording stutters, record the same script in a headed browser with GPU acceleration, then trim.
- **Labels inside the close-up.** If the 3D close-up doesn't show the quinta name, the tour caption labels the stop. Labels inside the scene would be a wine-journal change, out of scope here unless Andrew asks.
- **How the close-up opens from a tour stop.** Confirm the UI path in `atlasExplorer.ts` / `closeup/` before scripting it.
- **OSM attribution (ODbL).** Keep the map's attribution visible in the frame, or credit OpenStreetMap contributors in the caption.
- **Size.** Seven stops plus close-ups may exceed 5 MB. If so, cut to the 4 or 5 strongest stops.

## Out of scope

- The full Douro valley render, which isn't deployed.
- Changes to the wine journal app.
- Making the chatbot answer questions about the tour (the chatbot is parked).
