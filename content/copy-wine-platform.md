---
title: Wine platform | Andrew Kell
description: A journal of my own wine tastings with a 3D cellar and an atlas of wine regions on 3D terrain, plus a map print studio and an offline sommelier knowledge base that are not open to visitors yet.
schematic:
  label: How the wine journal's parts fit together
  stages:
    - title: Tasting journal
      detail: My tastings, the wines behind them and the bottles I hold
    - title: Live for visitors
      nodes: [3D cellar, Wine atlas on 3D terrain]
      highlight: true
    - title: Built, not open to visitors
      nodes: [Map print studio, Sommelier knowledge base]
  footer: The cellar and atlas are live in a read-only demo; print ordering is off and the sommelier is in development
---

A journal of my own wine tastings, with stock tracking for the bottles I hold. It shows the collection two ways: a 3D cellar of photo-labelled bottles and an atlas of wine regions on 3D terrain. Two more parts are built but not open to visitors: a map print studio and an offline sommelier knowledge base. [Open the demo collection](https://cellar.kellidoscope.com) to browse a read-only copy.

## 3D cellar

- **The room.** A Three.js cellar with bottle models made in Blender.
- **Photo cleanup.** Each bottle photo is cut out with a machine-learning matting model (ISNet), then set on one canvas at one bottle height and baseline. Consistency checks decide whether a photo is usable.
- **Labels.** Where a usable photo exists, a curved label strip from it is wrapped onto the bottle model. Bottles without one are drawn as plain stylised bottles.
- **Fallback.** If 3D graphics fail, an HTML bottle list shows the same collection.

The bottles are generic models carrying photo labels, not 3D reconstructions of each bottle. Stock counts in the public demo are randomly assigned sample values.

## Wine atlas

The atlas is built on MapLibre with 3D terrain. A tilt control switches the map into its 3D view.

A separate Three.js close-up of the Douro is in development and not deployed.

## Map prints

A public print studio frames a wine region as an 18×24 or 24×36 map poster, rendered by a headless browser. Checkout (Stripe) and print fulfilment (Prodigi) are built and merged, and tested only against stand-ins for those services.

Ordering is switched off. The renderer is not hosted and no paper proof has been made yet.

## Sommelier

An offline knowledge base built locally from four wine reference books, searched with hybrid keyword and embedding retrieval. It is not open to visitors.

It stays held back until it passes two promotion gates: one on how much its text overlaps the source books, and one on how well an automated judge agrees with human grading.

## My role

I was the architect, product manager and engineering team lead. I wrote code, and AI coding agents acted like my staff engineers and force multipliers.

## Known limits

- Print ordering is off, the print renderer is not hosted and no paper proof exists.
- The Douro close-up is in development; this page shows no footage of it.
- The sommelier knowledge base is not open to visitors.
- In the public demo, stock counts are sample values and some wines show plain bottles.
