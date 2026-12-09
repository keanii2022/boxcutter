# Desk models

Built headless in Blender from `assets-raw/portal/build_shelf.py`:

```
blender -b -P assets-raw/portal/build_shelf.py -- <project root>            # shelf glb + stills
blender -b -P assets-raw/portal/build_shelf.py -- <project root> --props    # sweep props
npx @gltf-transform/cli meshopt assets-raw/portal/<name>.raw.glb public/portal/models/<name>.glb
```

Sources: `assets-raw/portal/desk-shelf.blend`, `sweep-props.blend`. Uncompressed exports sit next to them as `*.raw.glb`.

Load with `useGLTF(url, false, true)`: meshopt on, Draco off (Draco's decoder comes from a CDN).

Units are meters, glTF Y-up, objects face +Z (toward a camera in front).
Materials are shared by name across both files: `graphite`, `graphite_light`, `inner_dark`, `orange`, `cream`, `brass`, `glass`, `window`, `ink`.

**Pivot rule.** Meshopt quantization rewrites the transforms of nodes that hold meshes. So every part that moves is an empty
carrying the name and pivot, with a `<name>_mesh` child under it. Animate the empty, never the `_mesh` node.

## Jack (`public/site/media/jack-rigged.glb`)

- The original file is Draco-compressed; the portal loads the meshopt copy `public/portal/models/jack-sweep.glb` (473 KB, same skin and clips).
- Native size, no scale on the root: about **0.35 tall** (sitting), 0.25 wide, 0.16 deep. His base sits on y = 0.
- Nodes: `jack` > `root` > `base`/`spine_01..03`/`neck`/`head`/`jaw`/`ear_L|R`/`eye_L|R`/`tail_01..05`; meshes `jack_body`, `jack_eye_L|R`, `jack_cornea_L|R`, `jack_whiskers`.
- Clips: `blink`, `earTwitch`, `hop`, `idle`, `lookLeft`, `lookRight`, `outfitPop`, `phone`, `sitSettle`, `typing`, `wave`.
- Material `jack_goo` is clearcoat glossy (roughness 0.035).

## `public/portal/models/sweep-props.glb` (56 KB, not animated)

Sized for Jack at his native scale. Every node's origin is at the **center of its base** (sits on y = 0).
The file lays them out in a row at z = +0.3 so it opens readable; reposition freely.

| Node | Size x × y(height) × z (m) | Notes |
| --- | --- | --- |
| `jack_desk` | 0.44 × 0.151 × 0.264 | At the origin. Tabletop surface at y = 0.151. Thin orange edge on the front (+Z). |
| `envelope` | 0.07 × 0.005 × 0.045 | Lies flat. Ink V flap lines, orange stamp. |
| `receipt` | 0.034 × 0.002 × 0.06 | Lies flat. Ink lines, orange total. |
| `calendar_page` | 0.05 × 0.003 × 0.055 | Lies flat. Orange header band, one orange day. |
| `coin` | 0.028 × 0.007 × 0.028 | Brass, lies flat. |
| `star_small` | 0.039 × 0.0375 × 0.008 | Brass, stands upright facing +Z. |
| `speech_bubble` | 0.05 × 0.042 × 0.010 | Cream, stands upright facing +Z, three graphite dots, tail bottom left. |
| `tray_1` … `tray_4` | 0.09 × 0.024 × 0.073 | Graphite sorting trays, low front lip with an orange tab facing +Z. Four fit across the desk. |

## `public/portal/models/desk-shelf.glb` (213 KB)

Seven top-level roots, each at the origin and posed in R3F by `tools.ts`. Moving parts (driven in `acts.ts`):

- `brain`: `brain_folds` (the pink folds, tubes laid over the core; glows pink) and `brain_core` (darker inner shape). Both pivot at the brain's center, so they beat (scale) and turn (rotate y) together.
- `leads`: `magnifier` (+ child `magnifier_lens`), `shop_1|2|3`, `shop_N_window` (emissive glow, own material per window at runtime).
- `boomerang`: `boomerang_body`.
- `reviews`: `star` (spin y), `star_bubble` (pivot at tail tip), `star_sparkle`.
- `quotes`: `printer_paper` (slides up out of the slot), `printer_button`, `printer_body`.
- `posts`: `camera_lens` (twist z), `camera_flash` (emissive + point light), `camera_button`, `camera_body`.
- `money`: `jar_fill` (scale y = level), `jar_coin_1|2|3` (drop), `jar_glass`, `jar_lid`, `jar_loose`.

Stills for the reduced-motion grid: `public/portal/models/stills/<tool>.png` (480 px, transparent).
