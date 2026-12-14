# Card shelf (65.18) — look spec

One world: glossy/satin black objects on a dark seamless sweep, soft warm key, a soft reflection on the floor.
Same as the box poster and Pour. The only color in a tile comes from paper, the orange cut line and the stamp.

## The six shelves

| Shelf | Object (glossy black, one per tile) | Stamp mark | Stamp color |
|---|---|---|---|
| Money | Reeded coin stack + one coin on edge with a raised $ | $ | Green #0a7c55 |
| Scheduling | Twin-bell alarm clock, hands at 10:10 | Clock face | Blue #1f4fd1 |
| A customer is upset | Teacup of tea on a saucer | Teacup | Violet #5b3cc4 |
| Reviews and thanks | Faceted star standing on two points | Star | Gold #b38b12 |
| Saying no or changing prices | Price tag on a loop of string | Tag | Red #b4233c |
| Winning them back | Horseshoe magnet, steel tips | Magnet | Rust #c4410c |

Stamp colors come from the label swatches (65.15), plus gold, so it all reads as one family.
Objects are things you'd find on a counter, not cartoon icons. Each one has to work as a silhouette at 40px.

## Rack and cards

- Rack: a two-tier countertop card rack in satin black. Front pocket plus a raised back row, back panel
  leaning 14 degrees, 2.8 mm bevels on every edge. Base: near-black, roughness 0.42, clear coat 0.75.
  This is the same rack in every tile. Only the cards, stamp and object change.
- Cards: folded greeting cards, 105 x 148 mm, 0.55 mm leaves with a visible fold and a 2-3 degree opening.
  Paper #f7f2e8, roughness 0.78, light sheen, fine fibre bump, slightly darker handled edges.
- Print, in 65.15 label language, with no words (the app is English and Spanish): soft grey bars where the
  caption, title, preview lines and footer go, stamp top right, orange cut line #ff9a3c across the top third,
  dashed rule at the foot. Paper bows ~1.7 mm across the width and curls a little at the top.
- Stamp: perforated edges cut out for real, colored panel with an inner paper frame, mark in paper white,
  a partial postmark (rings + wavy lines) running off its left edge onto the card.
- Three cards per tile: two on the back row, one in front, slightly fanned (-1.5 to 3 degrees).

## Tile framing (2-column phone grid, ~170 px wide)

- Square 1:1, rendered at 640, shipped as WEBP q85 in public/tools/shelves/<id>.webp.
- 70 mm lens, camera low and a little to the right (about 15 degrees up), looking slightly down into the rack.
- Rack fills ~70% of the width, object sits front-right, scaled up 1.25-1.7x on the floor so it reads first along with the stamp color.
- Top ~15% is quiet dark sweep: the shelf name goes in HTML under the tile, never baked into the render.
- At 170 px, what has to read: black rack, three white cards, stamp color, the object's silhouette.
  Card titles are texture at that size; they only need to be real words, not readable.

## Lighting and render

- Key: warm soft area light (top left front, 65 degree spread) makes the pool. Wide, dim softbox overhead
  for the long highlights on black edges. Two neutral-warm rims from behind, a dim wall light for the poster-style backdrop glow so black reads against black.
  A low kick light from the front right for the object's edges.
- World near black. Floor: near-black, roughness 0.13-0.24 noise, gives the soft reflection from the box poster.
- Cycles, 160 samples + denoise, Khronos PBR Neutral view, exposure -0.2. AgX turned the orange salmon
  and the green mint, so don't use it.
- No text in any render says AI. No generated environments, only the sweep.

Script: concepts/card-shelf/shelves.py renders all six (ids: money, schedule, upset, thanks, no, winback).
money.py is the first look test.
