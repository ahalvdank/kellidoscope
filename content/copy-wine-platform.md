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

Next is full open-world exploration of the most commercially relevant wine appellations, in development with the Douro Valley as the pilot. Close-ups anchored to individual Douro estates already open from the atlas's tour stops; the full valley render is not deployed yet.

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
- The full Douro Valley render is in development and not deployed; this page shows no footage of it yet.
- The sommelier knowledge base is not open to visitors.
- In the public demo, stock counts are sample values and some wines show plain bottles.
