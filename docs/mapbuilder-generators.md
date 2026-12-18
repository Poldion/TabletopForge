# Map builder generators – developer notes

Generators build a complete, editable map-builder scene from a few key settings. They live in `public/js/gen/`,
one module per kind, registered with their settings in `public/js/gen/index.js` (which drives the “Generate map”
dialog and the AI planner). The town/village generator is `public/js/mb-settle.js` (rules: `docs/settlements.md`).
Design rules for the other kinds come from research into good published battle maps and real architecture; the
research notes are summarised in the generator modules' header comments.

## Files

| Kind | Entry | Helpers | Catalogue items |
|---|---|---|---|
| `settlement` | `mb-settle.js` | – | castle kit in `mb-assets5.js` |
| `region` | `gen/region.js` | `region-land.js` (height, coast, relief), `region-water.js` (drainage, rivers, lakes), `region-people.js` (settlements, roads, A*), `region-cover.js` (forest, swamp, fields), `region-labels.js` (label placement), `region-names.js` (name tables, `namesFrom()` for names from elsewhere), `region-paint.js` (ground and water painting for scale `region`), `region-terrain.js` (`regionTerrain(scene)` → travel terrain grid), `region-art.js` (illustrated style), `region-sketch.js` (scene from a fixed description) and `region-regarion.js` (Regarion), `region-font.js` (banner typeface), `region-util.js` | `gen/assets-region.js` (symbols in colour and parchment, fill kinds `rg*`) |
| `quarter` (town quarter) | `gen/town.js` | `town-grid.js`, `town-geom.js` (slanted streets and plots), `town-plan.js` (blocks, plots, enterable houses), `town-build.js` (houses, roofs, yards), `town-dress.js` (stalls, crowds, ladders, lights), `town-sets.js` (set pieces), `town-roof.js` (rooftop floor, planks), `town-walk.js` (walk grid, repair), `town-dims.js`; enterable houses in `building-house.js` | `gen/assets-town.js` |
| `castle` | `gen/castle.js` | `castle-core.js`, `castle-shape.js` (irregular curtain: projecting flanks with slanted or curved walls, outer ring on the attack side), `castle-parts.js` (towers, gatehouse, keep), `castle-dress.js` (buildings, furnishing, set pieces), `castle-check.js` (reachability), `castle-dims.js` | `gen/assets-castle.js` (shared with `tower`; e.g. `walkway` = wall-walk paving on slanted walls, `roofPlane` = blocking lean-to roof) |
| `tower` | `gen/tower.js` | `tower-rooms.js` (programme per floor) | `gen/assets-castle.js` |
| `building` | `gen/building.js` | `building-core.js` (rooms on the grid, doors, partitions, placing without overlap), `building-tavern.js` (inns and taverns), `building-other.js` (smithy, chapel, guard post, farmhouse), `building-furnish.js` (table groups, walkways, windows), `building-site.js` (yard, stable, garden, street), `building-dims.js` (sizes shared with the drawings) | `gen/assets-building.js` |
| `ship` | `gen/ship.js` | `ship-yard.js` (types and hull sections), `ship-build.js` (decks, bulkheads, fittings), `ship-site.js` (sea, boarding, pier, anchor, wreck), `ship-dims.js` | `gen/assets-ship.js` |
| `dungeon` | `gen/dungeon.js` | `dungeon-core.js` (grid of areas, corridors, doors, loops – shared with `crypt`), `dungeon-dress.js` (focal points, pillar rows, benches, torches – shared with `crypt`), `dungeon-sewer.js` (archetype `sewer`: channels, walkways, shafts, outfall, cistern) | `gen/assets-dungeon.js` |
| `crypt` | `gen/crypt.js` | `dungeon-core.js`, `dungeon-dress.js` | `gen/assets-crypt.js` |
| `cave` | `gen/cave.js` | `cave-layout.js` (chambers and passages), `cave-relief.js` (rock islands, water, terraces), `cave-dress.js` (set pieces, inhabitants, scatter), `cave-util.js` (test grid, A*, noise), `cave-underdark.js` (pattern `underdark`: vast cavern, abyss with bridges, levels, fungus groves, rock-cut settlement) | `gen/assets-cave.js` |
| `ruin` | `gen/ruin.js` | `ruin-plan.js` (intact plans), `ruin-dress.js` (surroundings, rubble, plants, set pieces), `ruin-check.js` (playability), `ruin-util.js` (occupancy, noise, Poisson), `ruin-code.js` (variant encoding shared with the drawings) | `gen/assets-ruin.js` |
| `outdoor` | `gen/outdoor.js` | `outdoor-arch.js` (clearing, road ambush, river crossing, camp, swamp, mountain pass and set pieces), `outdoor-graveyard.js` (graveyard), `outdoor-camps.js` (army camp, siege camp), `outdoor-arena.js` (arena, fighting pit), `outdoor-works.js` (rooms, walls, doors, labels and a lower floor for outdoor maps), `outdoor-terrain.js` (ridges, rivers, paths), `outdoor-nature.js` (trees and undergrowth in layers), `outdoor-world.js` (map model with cover, blocking, rooms and walls), `outdoor-geo.js` (grids, distance fields, A*) | `gen/assets-outdoor.js` |

Tests: `test/mb-settle.test.js` and `test/gen-<kind>.test.js` (determinism, size limits, reachability, no
overlaps, valid scene). The templates in `public/mb-templates/` (`<id>.json` + 420 × 240 `<id>.webp`) are generated
maps; `TEMPLATES` in `mb-templates.js` lists them. Templates with `gen: { kind, params, seed }` (castle, tower,
realm) or `sketch` (Regarion, a fixed description built by `gen/region-sketch.js`) have no `.json`: they are
generated when loaded, so their labels follow the interface language. When such a generator changes, render the
preview `.webp` again with the same settings and seed.

A sketch (`region-regarion.js`, format in the header comment of `buildSketch` in `region-sketch.js`) places everything
by hand in the coordinates of `ref`, among others `sea`, `lakes`, `rivers`, `forests`, `mountains` (single massifs
`[art, x, y, s, snow, variant]` – draw chains as a few large massifs, the front ones larger and lower so that each
covers the foot of the one behind; the older `ranges` with `pts` still work), `places` (with `settle` for settlements
and `banner` for the banner position), `roads`, `fields`, `deco`, `labels`, `fog` (veils `[x, y, s, variant]`) and
`furniture` (cartouche, compass, scale bar). Banners of the illustrated style use the bundled typeface **IM Fell
English SC** (`public/fonts/IMFeENsc28P.ttf`, SIL OFL 1.1, unmodified because the font name is reserved): labels with
`font: 'banner'` are drawn with `bannerFont()` from `gen/region-font.js`, which loads the font from the app's own
server (no internet needed on kiosks); without it Georgia steps in.

## Module contract

```js
// public/js/gen/<kind>.js
export function generate(params, o) { return { scene, rooms }; }
```

- `params`: normalised settings (see `GENERATORS[kind].params` in `gen/index.js`; `genParams()` fills defaults). A
  setting with `hidden: true` is not shown in the dialog but offered to the AI (e.g. the surroundings of a town).
  `genAlias()` maps words of the AI to a kind plus preset settings (`village` → settlement of size village).
- `o.seed` (integer) – the same seed must give the same scene (use `rng(seed)` from `mb-geom.js`, never
  `Math.random`), `o.uid()` – new ids, `o.size(t)` → `[w, h]` in map pixels of catalogue item `t` at scale 1 (its
  drawn footprint, rotation 0), `o.known(t)` – whether `t` exists in the catalogue, `o.mod` – `MODULES` (castle kit).
- `scene`: a scene as created by `newScene(cols, rows, biome)` in `mb-geom.js`.
- `rooms` (optional): `[{ id, theme }]` – rooms the map builder furnishes afterwards with a theme from
  `mb-themes.js` (`furnish`). Only rooms of the ground floor are furnished this way. Generators may instead place
  furniture themselves (preferred where layout matters).
- Fill areas (`scene.fills`) may be left empty; the map builder fills them (trees, houses …) afterwards.
- A module may only import `mb-geom.js`, `mb-themes.js` and its own helper files, so it also runs in node tests.

## Scene format (map pixels, `CELL` = 70 px = one 5-ft square)

| Key | Content |
|---|---|
| `cols`, `rows` | map size in squares (each ≤ 80, product ≤ 3600) |
| `biome` | `meadow shire desert tundra swamp magic town dungeon cave` – `dungeon`/`cave` = solid rock everywhere except rooms and painted cave floor |
| `scale` | absent = battle map; `'overview'` = small trees/houses (towns) |
| `seed` | seed of the procedural ground textures |
| `rooms` | `{ id, k: 'rect', x, y, w, h, floor }` or `{ id, k: 'circle', cx, cy, r, floor }`; `floor`: `wood woodDark woodLight stone cobble earth`; flags `open` (no walls), `ruin` (crumbling walls, overgrown floor), `timber` (log walls). Rooms snap to half squares (35 px). Overlapping/touching rooms merge into one building, the outer wall follows the merged outline (stone, 14 px). |
| `walls` | free-standing walls `{ id, x1, y1, x2, y2, kind: 'wood'|'stone'|'rampart'|'palisade', bend? }` (interior walls, castle walls) |
| `openings` | `{ id, k: 'door'|'window'|'secret'|'gate'|'gap', x, y, a, w, locked? }` on a room edge or wall; `a` = wall direction in radians normalised to −π/2…π/2, `w` = width in px (door 70, gate 140); `gap` = open breach without a door (e.g. an arch between two rooms); `locked: true` = starts locked in play |
| `objects` | `{ id, t, x, y, rot (deg), s (scale), v (variant), flip? }` – catalogue items (`mb-assets*.js`, `gen/assets-*.js`); items with `size` (tree, bush, rock) scale freely |
| `water paths roads dirt grounds high cave` | brush strokes `{ k: 'brush', r, pts: [[x, y] …] }` (one point = round patch, `sub: true` erases). `grounds` add `g`: `forest gravel ruin mud leaves ash snow gloom`; `high` adds `lvl` 1–3 (raised plateau with cliff edge – also used for cave terraces); `cave` = cave floor in solid rock (`r` 46–400) |
| `fields` | farmland `{ id, pts (outline), crop, border, dir?, strip?, seed }` |
| `fills` | fill areas `{ id, kind: trees|bushes|rocks|mixed|swamp|ruins|deadwood|graves|houses, density, seed, shape }` – shape `rect`, `ellipse` or `{ k: 'poly', pts }` |
| `labels` | `{ id, x, y, text, size: s|m|l|xl, kind: place|area, tone?, font? }` (not part of the image; `tone: 'ink'` = dark area name on light ground; `font: 'banner'` = banner typeface of the illustrated style) |
| `uppers`, `lowers` | further storeys `{ rooms, walls, openings, objects, labels }` (+ `cave` for basements) |

Lights come from catalogue items with `light` (hearth, brazier, crystals …). Doors and gates open and close in play.

Further scene fields (round 2):

| Field | Content |
|---|---|
| `rooms[].thick`, `walls[].thick` | wall thickness in px (massive masonry). Rooms: outside the floor area; free walls (`stone`, `rampart`): centred on the line, also with `bend`. Openings go through the whole thickness (play data: `deep`). Absent = thin wall as before |
| `walls[].kind: 'rail'`, `rooms[].wall: 'rail'`, `mat: 'stone'|'wood'`, `cren` | railing/parapet: no light/sight wall in play, but counts for room zones; `cren` draws crenellations (free wall: `1`/`-1` = side, room: `true` = outside) |
| `rooms[]` with `k: 'hull'` | ship hull `{ x, y (stem), rot (bow direction, 0 = up), beam, n (midship sections of 2 squares), bow, stern, taper?, ship?, wall: 'rail'|'hull'|'none', part?: 'fore'|'aft', len?, inset?, encl?: [fore, aft], ruin? }`; all decks of one ship share `x/y/rot`; ship parts carry `ship: <hull id>` |
| `objects[].open` | an object whose catalogue item has `block: true` (e.g. a roof) blocks light and sight in play (`blockWalls`), unless `open: true` (walkable rooftop level) |
| `objects[].settle`, `objects[].place` | region maps: settlement symbols carry the settlement generator's settings (`name, size, site, castle, roads, wealth, biome`), other places `{ name, kind }` (castle, ruin, dungeon, bridge, ford …) |
| `scale: 'region'`, `region`, `style` | travel maps: `region = { scale: local|county|realm|continent, milesAcross, hexMiles, hexPx, orient: 'flat' }`, `style = colour|parchment|illustrated`; biomes `region`/`parchment`/`regionArt` (hidden); places may carry `culture: 'elf'|'dwarf'`, place kinds include `orc_camp`, `crater`, `mill`, `wreck`; `rgBanner` objects are banners under names |
| `time` | `day|evening|night` – sets the lighting when the map is applied |
| `still` | no animated water on the table |
| biomes `sky`, `hold` | airship surroundings; dark water under a ship's decks |

When a map is applied, travel maps also store `map.grid` with `type: 'hex'`, `orient`, `unit: 'mi'`, `per`
(miles per hex), `map.terrain = regionTerrain(scene)` (`{ step, cols, rows, codes }`, codes `r o f h m s d t w`),
`map.places` (settlements and places, with `mapId` for a linked town map) and `map.travel` (route of the travel
tool). See `public/js/hexgrid.js`, `travel.js`, `region-play.js`.

## Using the generators from other parts of the app

- Generators from asset packs (`public/js/pack-gen.js`) are added to `GENERATORS` at run time as
  `pack:<pack>/<generator>` (with `pack: { id, name, version }`); they show up in the dialog and in `generateScene`,
  but not in `genSchemaText`/`genAlias` (the AI). They run in a sandboxed worker (`/js/pack-sandbox.js`, built by
  `server/pack-sandbox.js` from `mb-geom.js`, `gen/building-core.js` and `server/sandbox-runtime.js`), and their result
  is rebuilt by `shared/gen-result.js`. Pack authors: see [asset-packs.md](asset-packs.md). Keep `mb-geom.js` and
  `gen/building-core.js` free of other imports and DOM access – the sandbox inlines them.

- `askGenerate(kind, prev, { intro, name })` in `mb-templates.js` shows the “Generate map” dialog and returns
  `{ kind, params }`; `intro` replaces the introduction text (in play a new map is created instead of replacing the
  content), `name` is the default for an empty “Map name”. `pickTemplate({ name })` passes the name on as well.
  `generateScene(kind, params, seed)` builds the scene without a dialog.
- `createBuilderView(ctx)(mapId, { auto: (ok) => … })` in `mb-editor.js` runs the map builder without showing it: it
  applies the template reserved with `reserveTemplate(mapId, 'gen:<kind>:<params JSON>')`, bakes the map image and
  reports `ok`. Improvise › “Generate map” (`public/js/improvise.js`) uses this; the map must already be known to the
  server (`sync.flush()`), because saving the blueprint needs it.
- `setBuilderReturn(mapId, { route, label })` gives the map builder's back button another target (“‹ Back to the
  session” when a map is built from a scene picker); it only lives in the page's memory.
- Room themes (`mb-themes.js`, labels in `mb-editor.js`): the storage room is labelled “Lagerraum”/“Storeroom”, the
  outdoor kind “Lager” is “Camp”.

## Style of new catalogue items

New items go into the generator's own file `public/js/gen/assets-<kind>.js` (already registered in `mb-assets.js`).
Follow the existing hand-drawn style – look at `mb-assets5.js` (towers, gatehouse, castle buildings) and
`mb-assets.js`/`mb-assets2.js`/`mb-assets6.js` (furniture, dungeon, ruins):
- `svg(w, h, body, wob)` wraps the SVG body with the house filter (slight wobble, grain, darker rim); size in map px
  at scale 1 (one square = 70 px).
- Outlines in `INK` (`#2a1e10`) via the attribute strings `O` (outline) and `T` (thin outline); muted colours; light
  from the top left (lighter top-left, shadow bottom-right); roofs that must keep their lit side when rotated use
  `lit: true` and draw by `rot`.
- Every item: `{ cat, label: tr('German label'), h (shadow height), make: (v, B, px, rot) => svg(...) }`, optional
  `layer: 'rug'` (drawn below everything), `light`, `size` (free scaling, nature only), variants via `v`.
- German label in `tr()`; the English translation goes into `public/i18n/en.js`.
- Items whose size depends on the variant (`runner`, `dais`, `loculi` …) need `v` (and the shared size table, e.g.
  `building-dims.js`) when a generator places them; `o.size(t)` only gives the size of variant 0.

## Checking results

- `node --test test/*.test.js`.
- Look at the result: generate the map in the map builder (“Generate map”), or render it headless – load the app in a
  browser (e.g. Playwright), import `/js/gen/index.js` and the generator module, call `generate()` and draw the scene
  with `SceneRenderer` from `/js/mb-render.js` (`compose(scene)` returns the canvas). Every change to layout or
  assets should be checked visually.
