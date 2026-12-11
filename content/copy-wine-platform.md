---
title: Wine journal & 3D atlas | Andrew Kell
description: A journal of my own wine tastings with a 3D cellar and an atlas of wine regions on 3D terrain, plus a public map print studio with ordering off and an offline sommelier knowledge base in development.
schematic:
  label: How the wine journal's parts fit together
  stages:
    - title: Tasting journal
      detail: My tastings, the wines behind them and the bottles I hold
    - title: Open to visitors
      nodes: [3D cellar, Wine atlas on 3D terrain, Map print studio (ordering off)]
      highlight: true
    - title: Not open to visitors
      nodes: [Sommelier knowledge base]
  footer: The cellar and atlas are live in a read-only demo, the print studio is public with ordering off, and the sommelier is in development
# Flipping a part's status (Map prints to live, say) is one line here; also update that part's section below.
parts:
  - name: 3D cellar
    summary: A Three.js cellar of bottle models with photo labels, where a usable photo exists.
    status: Live demo
    anchor: 3d-cellar
  - name: Wine atlas
    summary: A MapLibre atlas of wine regions on 3D terrain.
    status: Live
    anchor: wine-atlas
  - name: Map prints
    summary: Poster studio for region maps; checkout and fulfillment code built, tested only against stand-ins.
    status: Studio live · ordering off
    anchor: map-prints
  - name: Sommelier
    summary: Offline knowledge base built from four wine reference books.
    status: In development
    anchor: sommelier
apps:
  - name: Wine journal & 3D atlas
    preview: cellarPreview
    previewAlt: Screenshot of the wine journal's 3D cellar, a stone-vaulted passage between wooden wine racks
    clip: cellarClip
    clipCaption: "Screen recording of the live wine journal's read-only demo collection: the 3D cellar, the catalog, one bottle and the atlas."
    summary: A journal of my own tastings, shown as a 3D cellar and an atlas of wine regions on 3D terrain.
    links:
      - label: Open the demo collection
        href: cellarApp
        event: demo-cellar
  - name: Class tasting
    preview: classTastingPreview
    previewPortrait: classTastingPortraitPreview
    previewDim: true
    previewAlt: Screenshot of a student's class-tasting sheet
    clip: classTastingClip
    clipCaption: "Screen recording of a staged class on a local copy of the app: invented instructor and students, one wine, reveal and scoring. The instructor's console is on the left, one student's phone on the right."
    summary: Replaces paper tasting sheets in wine classes. Students calibrate their tasting in real time, answer keys stay on the server, and each sheet is scored point by point at the reveal. Demoed to the program, revised to its requests, dry-run tested, and now used live in every class of a Chicago wine professional program.
    links:
      - label: Try demo
        href: classTastingDemo
        event: demo-class
      - label: Overview
        href: classTastingApp
  - name: Blind-tasting game
    preview: blindTastingPreview
    previewPortrait: blindTastingPortraitPreview
    previewDim: true
    previewAlt: Screenshot of the blind-tasting game
    clip: blindTastingClip
    clipCaption: "Screen recording of the live blind-tasting game, one practice round. The recording script simulated the phone's motion sensors for the swirl, nose and sip."
    summary: "Practice deductive tasting without the cost of frequent in-person blind tastings. You can't smell through a phone, so the game uses visual aroma cues as the nearest stand-in: swirl, nose and sip a simulated glass, fill in the sheet and get a 25-point breakdown."
    links:
      - label: Play it
        href: blindTastingApp
      - label: Code
        href: blindTastingRepo
        event: repo
---

A journal of my own wine tastings, with stock tracking for the bottles I hold. It shows the collection two ways: a 3D cellar of photo-labeled bottles and an atlas of wine regions on 3D terrain. A map print studio is public, with ordering switched off, and an offline sommelier knowledge base is in development. [Open the demo collection](https://cellar.kellidoscope.com) to browse a read-only copy.

## 3D cellar

- **The room.** A Three.js cellar with bottle models made in Blender.
- **Photo cleanup.** Each bottle photo is cut out with a machine-learning matting model (ISNet), then set on one canvas at one bottle height and baseline. The cleanup runs consistency checks on each photo.
- **Labels.** Where a usable photo exists, a curved label strip from it is wrapped onto the bottle model. Bottles without one are drawn as plain stylized bottles.
- **Fallback.** If 3D graphics fail, an HTML bottle list shows the same collection.

The bottles are generic models carrying photo labels, not 3D reconstructions of each bottle. Stock counts in the public demo are randomly assigned sample values.

## Wine atlas

The atlas is built on MapLibre with 3D terrain. A tilt control switches the map into its 3D view.

- **Base map and boundaries.** An OpenFreeMap base map, with INAO appellation boundaries (France) and TTB AVA boundaries (Bay Area) drawn as GeoJSON fill and line layers draped over MapLibre terrain.
- **Terrain.** A Terrarium elevation model served through a custom `wine-dem://` protocol, which switches to Mapterhorn LiDAR inside the regions it covers.
- **Collection layer.** Bottle-icon and count overlays, placed by matching each wine's region text to a geography.

Close-ups of individual Douro quintas, reached from the atlas tour stops, are in beta. The full valley render is not deployed.

## Map prints

A public print studio frames a wine region as an 18×24 or 24×36 map poster, with a headless-browser renderer built for the final print. Checkout (Stripe) and print fulfillment (Prodigi) are built and merged, and tested only against stand-ins for those services.

Ordering is switched off. The renderer is not hosted and no paper proof has been made yet.

## Sommelier

An offline knowledge base built locally from four wine reference books, searched with hybrid keyword and embedding retrieval. It is not open to visitors.

It stays held back until it passes two promotion gates: a source-overlap gate and a judge-agreement gate.

## My role

I chose generic Blender bottle models carrying photo labels over per-bottle 3D reconstructions, with an HTML list as the fallback when 3D graphics fail. I kept print ordering switched off while checkout and fulfillment are tested only against stand-ins, and held the sommelier back behind source-overlap and judge-agreement gates. I wrote code, and AI coding agents multiplied execution.

## Known limits

- Print ordering is off, the print renderer is not hosted and no paper proof exists.
- The Douro quinta close-ups are in beta and the full valley render is not deployed; this page shows no footage of them yet.
- The sommelier knowledge base is not open to visitors.
- In the public demo, stock counts are sample values and some wines show plain bottles.
