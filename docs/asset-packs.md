# Building asset packs

*Deutsche Fassung: [asset-packs.de.md](asset-packs.de.md)*

An **asset pack** adds pieces to the Tabletop Forge map builder – furniture, buildings, plants, effects – without an
app update. A pack can also bring **map generators**: new kinds of maps in the “Generate map” dialog. This guide
describes everything a pack may contain, with every field, limit and default, so that you (or another LLM) can build
a working pack without reading the source code. A complete example is in
[`examples/packs/huettenstadt`](../examples/packs/huettenstadt) (“Smelter Town”), explained step by step at the end.

Contents: [What a pack is](#what-a-pack-is) · [ZIP layout](#zip-layout) · [pack.json reference](#packjson-reference)
· [Pieces](#pieces) · [Images and SVG rules](#images-and-svg-rules) · [Light](#light) · [Layers, height and sight](#layers-height-and-sight)
· [Animation](#animation) · [Map generators](#map-generators) · [Generator API](#generator-api-apiversion-1)
· [Scene format](#scene-format) · [Installing, updating, versions](#installing-updating-versions)
· [Error messages and common mistakes](#error-messages-and-common-mistakes) · [Example pack step by step](#example-pack-step-by-step)

## What a pack is

- A ZIP file with a `pack.json` and image files (SVG, PNG, WebP). Optionally JavaScript files for map generators.
- Installed under **Settings › Asset packs › Install pack (ZIP)**. Packs apply to **all campaigns** of the server and
  can be switched on and off one by one. Switched-off or removed packs leave placeholders (a dashed frame with the
  name) where their pieces were placed; nothing breaks.
- Every pack piece appears in the map builder's catalogue under the id `pack:<pack id>/<piece id>`, in its category,
  and can be found by its name, its tags and the pack name.
- **Image packs** (pieces only) may be installed by every game master. **Generator packs** contain program code and
  may only be installed by **admins** (without accounts everybody counts as admin). See [Security](#security).
- Packs are stored on the server (`DATA_DIR/packs/`), **not** in a campaign backup. A campaign restored on another
  server shows placeholders until the same packs are installed there. Map images that were already applied keep
  their pieces.
- Single images can also be uploaded directly in the map builder (tool “Object” › “Own piece …”). They end up in the
  pack “Own pieces” (id `eigene`, reserved).

## ZIP layout

```
smelter-town-1.0.0.zip
├── pack.json                 ← required, at the top (or inside exactly one folder)
├── images/
│   ├── blast-furnace.svg
│   └── casting-bed-hot.svg
└── gen/
    └── smiths-quarter.js     ← only for map generators
```

- Paths in `pack.json` are relative to `pack.json`, use `/`, at most three folders deep, each part made of letters,
  digits, `_`, `.`, `-` (no leading dot, at most 80 characters). Images end in `.svg`, `.png` or `.webp`, scripts in
  `.js`. `..`, absolute paths, links and other files are not accepted; files not mentioned in `pack.json` are ignored.
- Limits: archive 50 MB, at most 1000 entries, 250 MB unpacked, `pack.json` 1 MB, SVG 2 MB, PNG/WebP 10 MB (animated
  images 20 MB), at most 4096 px per side, scripts 1 MB each. For all packs together: at most 100 packs and 1 GB.
- Any ZIP tool works. The repository has a dependency-free helper:
  `node examples/packs/tools/zip-pack.mjs <folder> [out.zip]` (pack.json ends up at the top, hidden files are skipped).

## pack.json reference

Texts shown to users may be a plain string or an object `{ "de": "…", "en": "…" }` (at least one; the other language
falls back to it). Tabletop Forge shows the language of the interface.

| Field | Type | Required | Rules / default |
|---|---|---|---|
| `packFormat` | number | no | `1` (the only format so far; a higher number is rejected with “please update”) |
| `id` | string | **yes** | lowercase letters, digits, `-`; 1–40 characters; no `-` at start or end; `eigene` is reserved. Same id = same pack (update) |
| `name` | text | **yes** | ≤ 80 characters |
| `version` | string | **yes** | semantic version `MAJOR.MINOR.PATCH`, optional `-suffix` (e.g. `1.2.0`, `2.0.0-beta.1`) |
| `author` | string | **yes** | ≤ 80 characters |
| `description` | text | no | ≤ 500 characters, shown in the pack list |
| `license` | string | no | ≤ 80 characters (e.g. `CC-BY-4.0`) |
| `categories` | list | no | own catalogue categories, ≤ 40, see below |
| `pieces` | list | yes¹ | 1–500 pieces, see [Pieces](#pieces) |
| `generators` | list | no | ≤ 20 map generators, see [Map generators](#map-generators) – admins only |

¹ A pack with at least one generator may have no pieces (`pieces` missing or `[]`).

Unknown fields anywhere are errors (typos like `hieght` are reported instead of silently ignored).

**Own categories** – `{ "id": "ironworks", "name": { "de": "Hüttenwerk", "en": "Ironworks" } }`. The id follows the
piece id rules and must not be a built-in category. Built-in categories: `furniture`, `goods`, `dungeon`, `building`,
`fortress`, `outdoor`, `nature`, `ship`, `region`. The catalogue shows an own category as “Name · Pack name”.

## Pieces

| Field | Type | Required | Rules / default |
|---|---|---|---|
| `id` | string | **yes** | letters, digits, `_`, `-`; starts with a letter or digit; ≤ 40 characters; unique in the pack |
| `name` | text | **yes** | ≤ 60 characters |
| `category` | string | **yes** | built-in category or one of the pack's `categories` |
| `tags` | list of strings | no | ≤ 20 search words, each ≤ 30 characters |
| `size` | `[w, h]` | one of both | size in squares (1 square = 5 ft = 70 px), each 0.1–40 |
| `sizePx` | `[w, h]` | one of both | size in map pixels, each 4–2800 |
| `scalable` | bool | no | `false`; `true` lets the map builder scale the piece freely (0.2–4) |
| `images` | list | one of both | 1–16 image paths; each image is one variant |
| `variants` | list | one of both | 1–16 objects `{ image, name?, light? }`, see below |
| `layer` | string | no | `normal` (default), `rug` (on the floor, under everything), `roof` (above everything, like roofs or tree crowns) |
| `height` | number | no | 0–120 feet; default 10 (`rug`: 0). Affects the drop shadow |
| `blocksSight` | bool | no | `false`; `true` = blocks light and sight in play like a closed building (unless the placed object is marked open) |
| `wallMount` | bool or number | no | `false`; `true` = the back edge touches the wall when placed against a wall; a number (0–140 px) = distance of the centre from the wall |
| `noFlip` | bool | no | `false`; `true` = never mirrored (for images with a fixed light and shadow side) |
| `light` | object | no | light source, see [Light](#light) |
| `animation` | object | no | see [Animation](#animation) |

**Variants.** With `images`, variant *n* is simply the *n*-th image. With `variants` every entry can have a name
(shown in the map builder) and its own light: `"light": { … }` replaces the piece's light for this variant, `"light":
null` means this variant gives no light. A placed object chooses its variant with its number `v` (`v` modulo the
number of variants). Example – a casting bed that glows only when hot:

```json
"variants": [
  { "image": "images/casting-bed-cold.svg", "name": { "de": "erkaltet", "en": "cold" }, "light": null },
  { "image": "images/casting-bed-hot.svg", "name": { "de": "glühend", "en": "glowing" }, "light": { "bright": 5, "dim": 10, "color": "#ff8a3a", "flicker": true } }
]
```

## Images and SVG rules

- Draw pieces **seen from above**, with a transparent background. The image is stretched to the piece size; keep the
  aspect ratio of `size`/`sizePx`. The built-in catalogue uses a dark outline (`#2b2118`-ish), muted colours and light
  from the top left – pieces that follow this look fit in best.
- **SVG** is preferred (sharp at every zoom). Every SVG is rebuilt from an allow-list when the pack is installed:
  - kept: shapes, paths, text, groups, `defs`/`use`/`symbol`, gradients, patterns, clip paths, masks, markers,
    `style`, all SVG filters (`filter`, `fe…`), embedded raster images as `data:image/png|jpeg|gif|webp;base64,…`;
  - removed: `script`, `foreignObject`, animation elements (`animate`, `set`, …), links (`a`), event attributes
    (`on…`), foreign namespaces (Inkscape, Sodipodi …), `DOCTYPE`/entities, any reference to another file or address
    (`href` only to `#id`, `url(#id)` only), CSS `@import`, `@font-face`, `image-set`, CSS declarations with
    backslash escapes (`u\72l(…)`);
  - against “render bombs”: at most 100 `<use>` per file, and no `<use>` whose target is itself a `<use>` or contains
    one (nested `<use>` multiply exponentially); such `<use>` are removed with a warning. More than 20 000 elements
    are rejected (“Image … is too complex”). Draw repeated parts directly or reference only plain shapes.
  - If something was removed, the installer reports “Image …: n disallowed parts removed”. Inkscape users: save as
    “Plain SVG”.
- **PNG** and **WebP** are checked with an image library (real image, ≤ 4096 px per side). Use them for painted
  pieces; size them at about 70 px per square or up to twice that for sharpness.
- Images are served only to the app itself (with `nosniff` and a sandbox policy); they never run as pages.

## Light

`"light": { "bright": 15, "dim": 30, "color": "#ff8a3a", "flicker": true, "at": [0, -20] }`

| Field | Rules / default |
|---|---|
| `bright` | radius of bright light in feet, 0–200 |
| `dim` | radius of dim light in feet, 0–200 (at least one of `bright`/`dim`) |
| `color` | `#rrggbb`, default `#ffd9a0` (warm candle light) |
| `flicker` | `true` = flickering fire, default `false` |
| `at` | `[x, y]` offset of the light from the centre of the piece in px (−1400…1400), rotated and mirrored with the piece |

Lights work in play when dynamic lighting is on (map settings). Variants can override the light (see above).

## Layers, height and sight

- `layer: "rug"` lies flat under everything (carpets, casting beds, puddles); `normal` is furniture height;
  `roof` is drawn above all other pieces, like roofs and tree crowns.
- `height` (feet) sets the drop shadow length in the map image.
- `blocksSight: true` turns the piece's rotated outline into walls for light and sight in play (like a closed house
  seen from outside).

## Animation

`"animation": { "effect": "glow", "speed": 0.8, "color": "#ff8a3a", "at": [0, 0] }` – or an own animated image:
`"animation": { "image": "images/wheel-anim.webp", "speed": 1 }`.

| Field | Rules |
|---|---|
| `effect` | `sway` (sways, like trees or banners), `glow` (pulsing glow; `pulse` is the same), `spin` (turns, like mill wheels), `bob` (bobs, like boats), `smoke` (rising smoke) |
| `image` | animated WebP or PNG (APNG) in the pack, drawn over the piece instead of an effect (either `effect` or `image`) |
| `speed` | 0.25–4, default 1 |
| `at` | `[x, y]` px offset from the centre (default: the light position, else the centre) |
| `color` | `#rrggbb` for `glow` and `smoke` |

Animations run when the map is animated (map builder checkbox “Animated”, also in the map settings). On weak table devices (lean
mode, e.g. a Raspberry Pi or Orange Pi kiosk) at most 30 effect animations run and own animated images stay still;
on normal devices up to 200 effects and 60 animated images. Animations pause when a kiosk gets too hot. The map image
itself always contains the still piece.

## Map generators

A generator is an ES module (`.js`) in the pack that builds a complete map from a few settings. It appears as an extra
tab in the “Generate map” dialog (map builder › Select tool › “Generate map …”, “Generate map” for a new map, and in
play under Improvise › Generate map), next to the built-in kinds, with the pack name in its description. Generators
are not offered to the AI map designer.

```json
"generators": [
  {
    "id": "smithsQuarter",
    "apiVersion": 1,
    "name": { "de": "Schmiedeviertel", "en": "Smiths' quarter" },
    "description": { "de": "Gasse mit Schmieden …", "en": "A lane with smithies …" },
    "script": "gen/smiths-quarter.js",
    "uses": ["anvil", "barrel", "streetLamp"],
    "params": [
      { "id": "size", "type": "select", "label": { "de": "Größe", "en": "Size" }, "default": "M",
        "options": [ { "value": "S", "label": "Small" }, { "value": "M", "label": "Medium" } ] },
      { "id": "forges", "type": "number", "label": "Smithies", "min": 1, "max": 4, "step": 1, "default": 2 },
      { "id": "night", "type": "bool", "label": "Night", "default": false },
      { "id": "name", "type": "text", "label": "Name", "default": "" }
    ]
  }
]
```

| Field | Type | Required | Rules / default |
|---|---|---|---|
| `id` | string | **yes** | like a piece id; unique in the pack. The kind is `pack:<pack id>/<id>` |
| `apiVersion` | number | **yes** | `1` – the version of the [Generator API](#generator-api-apiversion-1). Other values are rejected |
| `name` | text | **yes** | ≤ 60 characters, tab label in the dialog |
| `description` | text | no | ≤ 300 characters, shown under the tabs |
| `script` | string | **yes** | path of the `.js` file in the pack |
| `uses` | list | no | ≤ 300 catalogue ids the generator wants the **size** of (`api.size`), e.g. `"anvil"` or `"pack:other/crate"`. Sizes of the pack's own pieces are always provided |
| `params` | list | no | ≤ 12 settings shown in the dialog, see below |

**Settings (`params`)** – each `{ id, type, label, … }`; `id`: a letter, then letters, digits, `_` (≤ 30 characters,
unique); `label`: text ≤ 60 characters.

| `type` | Extra fields | Dialog | Value passed to `generate` |
|---|---|---|---|
| `select` | `options`: 1–30 × `{ value, label }` (`value` = id-like string ≤ 40 characters or number), `default` (one of the values; default: first) | row of buttons | the chosen `value` |
| `number` | `min`, `max` (min < max), `step` (> 0, default 1), `default` (default: `min`) | slider with value | number, clamped to min…max |
| `bool` | `default` (`true`/`false`, default `false`) | No / Yes buttons | `true` or `false` |
| `text` | `default` (string ≤ 60, default `""`) | text field | string ≤ 60 characters |

Values that do not fit fall back to the default. A setting with id `time` and the values `day`, `evening`, `night`
also sets the lighting of the applied map (you can as well set `scene.time` yourself).

### The script

One ES module, **no imports**, that exports `generate` (or a default function):

```js
export function generate(params, api) {
  const scene = api.newScene(30, 20, 'town');
  const b = api.builder(scene);
  const room = b.room(2, 2, 6, 5, 'wood');  // squares
  b.door(4, 6, 2);                           // door in the bottom wall
  b.put('anvil', 5 * api.CELL, 4 * api.CELL);
  return { scene, rooms: [{ id: room.id, theme: 'smithy' }] };
}
```

- `params`: the setting values (see table above). `api`: the helper object described next.
- Return `{ scene, rooms? }` (or just the scene). May be `async`.
- Use **only** `api.random` / `api.rng(seed)` for randomness, never `Math.random`: each click on “Generate” passes a
  new seed (a new variant); the same seed must give the same map.
- Must finish within **20 seconds**; the JSON of the result may be at most 8 MB.
- `console.log` works and shows in the browser's developer tools (worker console). Errors are shown to the user with
  the line in your script, e.g. `Error in the generator: … (smiths-quarter.js:42:7)`.

### Security

Generator code is third-party code. Tabletop Forge treats it like that:

1. **Admins only.** `POST /api/packs` rejects packs with `generators` for game masters who are not admin (HTTP 403,
   “This pack contains map generators (program code) – only admins may install it.”). Image packs stay open to every
   game master. Only install generator packs from sources you trust.
2. **Script served as text.** Scripts are delivered by `/api/packs/<id>/scripts/<path>` only if they are named in
   `generators[].script`, only to logged-in game masters, as `text/plain` with `nosniff` – the browser never runs them
   as page scripts.
3. **Sandbox.** The map builder starts a dedicated Web Worker from `/js/pack-sandbox.js`. That worker script carries
   its own Content-Security-Policy `default-src 'none'; script-src blob:` – no `fetch`, XHR, WebSocket, EventSource,
   no nested workers, no loading of scripts from the app or other servers, no `eval`/`new Function`. Before your
   module is loaded, the worker additionally removes `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`,
   `importScripts`, `indexedDB`, `caches`, `BroadcastChannel`, `Worker`, `postMessage`, `navigator.storage` and
   similar. There is no DOM, no `window`, no `document`, no cookies, no `localStorage`. Your module is loaded from a
   `blob:` address, so relative imports cannot work – put everything in one file.
4. **Time limit.** After 20 seconds without an answer the worker is terminated; the page stays usable all along
   (endless loops only block the worker).
5. **Result check.** The returned scene is rebuilt field by field (see [Scene format](#scene-format)): only known
   fields with valid values, finite numbers within limits, limited list lengths, valid and unique ids, unknown
   catalogue ids are dropped (the user sees “n unknown pieces left out (…)”), texts lose control characters and angle
   brackets and are treated as plain text. Only then does the scene replace the map builder's content (undo with
   Ctrl+Z). If the generator fails, the map stays as it was.

**Known limit:** browsers do not limit the memory of a worker. A generator that allocates huge amounts of memory can
crash the browser tab before the time limit takes effect. Another reason to install generator packs only from
trusted sources.

## Generator API (apiVersion 1)

`api` is frozen; everything below is stable for `apiVersion: 1`.

| Member | Description |
|---|---|
| `api.apiVersion` | `1` |
| `api.CELL` | `70` – pixels per square (5 ft) |
| `api.seed` | seed of this run (integer) |
| `api.lang` | `'de'` or `'en'` – interface language (for room or place names) |
| `api.params` | the setting values (same as the first argument) |
| `api.random` | seeded random source of this run: `R()` → [0, 1), `rnd(a, b)` → [a, b), `int(n)` → 0…n−1, `pick(list)` |
| `api.rng(seed)` | a new independent random source with the same methods |
| `api.shuffle(list, P = api.random)` | shuffles in place (Fisher–Yates), returns the list |
| `api.uid()` | new id string for scene elements |
| `api.known(t)` | does the catalogue piece `t` exist (and is its pack switched on)? |
| `api.size(t)` | `[w, h]` in px of piece `t` at scale 1 – for the pack's own pieces and those in `uses`; otherwise `[70, 70]` |
| `api.pieces()` | all catalogue ids |
| `api.packId` | id of this pack; `api.piece(id)` → `'pack:<pack id>/<id>'` |
| `api.text(t)` | text of `{ de, en }` in the interface language |
| `api.newScene(cols = 30, rows = 20, biome = 'meadow')` | empty scene (see [Scene format](#scene-format)), its `seed` set to `api.seed` |
| `api.storey(scene, 'upper' \| 'lower')` | adds an upper floor or basement to the scene and returns it |
| `api.builder(scene, storey = scene)` | building kit for the ground floor (or a storey from `api.storey`), see below |
| `api.geom` | geometry helpers: `polyArea(pts)`, `inPoly(pts, x, y)`, `chaikin(pts, closed, iter)`, `spline(pts, seg, closed)`, `resample(pts, step, closed)`, `simplify(pts, tol)`, `thin(pts, minDist)`, `normals(pts, closed)`, `roomBox(room)`, `roomMid(room)`, `inRoom(room, x, y, margin)`, `valueNoise(seed)` → `(x, y) → 0…1`, `hashStr(s)`, `mulberry(seed)`, `obbHit(a, b, pad)` |

**Building kit** (`const b = api.builder(scene)`) – the same tools the built-in building and town generators use.
Measures in **squares** for rooms and doors, in **pixels** for objects.

| Method | Description |
|---|---|
| `b.room(x, y, w, h, floor = 'wood', { open, timber, ruin })` | rectangular room in squares; returns the room (px) |
| `b.round(cx, cy, r, floor = 'stone')` | round room, centre and radius in squares |
| `b.door(i, j, side, kind = 'door', w = 70)` | opening on the edge of square (i, j): `side` 0 top, 1 right, 2 bottom, 3 left; `kind` `door`, `window`, `secret`, `gate` (w 140), `gap`. Keeps the squares in front and behind free |
| `b.innerWalls(kind = 'wood')` | walls between all touching closed rooms (`'wood'`, `'stone'` or a function `(a, b) → kind`) |
| `b.put(t, x, y, rot = 0, opt)` | place catalogue piece `t` at (x, y) px, rotation in degrees. Checks collisions; returns the object or `null`. `opt`: `s` scale, `v` variant, `room` (must stay inside this room), `out: true` (outside buildings), `walk: false` (may stand on reserved paths), `flat` (lies flat), `force: true` (no checks), `pad`, `dims: [w, h]` |
| `b.against(room, side, u, t, opt)` | place `t` with its back against a wall of `room` (`u` = position along the wall in px); `opt.with`: a companion piece in front (chair at a desk) |
| `b.remove(obj)` | remove a placed object again |
| `b.blocked(t, x, y, rot, opt)` | would `t` collide here? (`null` = free, otherwise a reason) |
| `b.reserve(i, j)`, `b.reserveRect(i0, j0, i1, j1)` | keep squares free as walking paths |
| `b.cellFree(i, j)` | is the square free of solid objects? |
| `b.floor` | the underlying floor (lists shared with the scene) |

Not available in the sandbox: the drawing code of the catalogue (`MODULES`), the built-in generators themselves and
anything that needs the page. To furnish rooms with the built-in look, return them in `rooms` with a theme – the map
builder furnishes them after the check: `tavern`, `kitchen`, `bedroom`, `storage`, `smithy`, `library`, `chapel`,
`barracks`, `crypt`, `cell`. Empty fill areas (`scene.fills`) are filled by the map builder as well (trees, houses …).

## Scene format

All measures in map pixels (`CELL` = 70 px = one 5-ft square), origin top left. The check accepts the fields below;
everything else is dropped. Limits in brackets.

| Field | Content |
|---|---|
| `cols`, `rows` | map size in squares (6–80 each, cols × rows ≤ 3600) |
| `biome` | `meadow shire desert tundra swamp magic town dungeon cave sky hold` (else `meadow`); `dungeon`/`cave` = solid rock except rooms and cave floor |
| `scale` | absent = battle map; `'overview'` = small trees and houses (town overviews). Travel maps are not possible for pack generators |
| `seed` | seed of the ground textures |
| `time` | `day`, `evening`, `night` – lighting when the map is applied |
| `still` | `true` = no animated water |
| `rooms` (400) | `{ id, k: 'rect', x, y, w, h }` or `{ id, k: 'circle', cx, cy, r }`, plus `floor` (`wood woodDark woodLight stone cobble earth`), flags `open` (no walls), `ruin`, `timber`, `cren`, `thick` (0–560 px wall thickness), `wall: 'rail'`, `mat` (`stone`/`wood`). Touching rooms merge into one building |
| `walls` (1500) | free walls `{ id, x1, y1, x2, y2, kind }`, `kind` `wood stone rampart palisade rail`; optional `bend`, `thick`, `mat`, `cren` (1/−1) |
| `openings` (800) | `{ id, k, x, y, a, w, locked? }`, `k` `door window secret gate gap`; `a` = wall direction in radians (0 horizontal, π/2 vertical), `w` = width in px (10–420; door 70, gate 140) |
| `objects` (6000 per floor, 12000 in total) | `{ id, t, x, y, rot?, s?, v?, flip?, open?, fill?, theme? }` – `t` catalogue id (`pack:<pack>/<piece>` for pack pieces), `rot` degrees, `s` scale 0.1–10, `v` variant, `open: true` = a sight-blocking piece does not block |
| `water paths roads dirt grounds high` (600 each) | brush strokes `{ k: 'brush', r, pts: [[x, y], …] }` (r 1–400 px, ≤ 4000 points; one point = round patch, `sub: true` erases); `grounds` need `g`: `forest gravel ruin mud leaves ash snow gloom`; `high` takes `lvl` 1–3 (raised plateau) |
| `cave` | cave floor strokes like above (`r` 46–400), for biome `dungeon`/`cave` and basements |
| `fields` (200) | farmland `{ id, pts (≥ 3 points), crop?, border?, dir?, strip?, seed }`, `crop` `grain young plowed meadow fallow beds vineyard`, `border` `none hedge stone fence` |
| `fills` (200) | fill areas `{ id, kind, density (0.2–3), seed, shape }`, `kind` `trees bushes rocks mixed ruins deadwood graves swamp houses`, `shape` `{ k: 'rect', x, y, w, h }`, `{ k: 'ellipse', cx, cy, rx, ry }` or `{ k: 'poly', pts }` |
| `labels` (300) | `{ id, x, y, text (≤ 80), size: s\|m\|l\|xl, kind: place\|area, tone?: 'ink' }` |
| `uppers` (4), `lowers` (3) | further storeys `{ rooms, walls, openings, objects, labels }` (+ `cave` for basements) |

Coordinates must be finite and within ±100000. Ids must match `[A-Za-z0-9][A-Za-z0-9_-]*` (≤ 40) and be unique,
otherwise new ids are assigned (references from `objects[].theme`/`fill` and `rooms` follow). `rooms` in the return
value: `[{ id, theme }]` with ids of ground-floor rooms and one of the themes listed above.

## Installing, updating, versions

- **Install:** Settings › Asset packs › “Install pack (ZIP) …”. The pack is checked completely first; if something is
  wrong, nothing is installed and every problem is listed with its place (“Piece castingBed: …”).
- **Update:** upload a ZIP with the same `id`. A higher (or equal) `version` replaces the installed pack; an older one
  is only installed after a confirmation, and only by an admin.
- **Who may manage a pack:** packs installed by an admin and packs with generators may only be updated, switched on or
  off and removed by admins (greyed out for game masters, “admins only”). Packs installed by a game master and the
  “Own pieces” pack may be managed by every game master. Placed pieces keep working as long as their piece ids stay the same – never
  rename a piece id in a later version; add a new piece instead.
- **Switch off / remove:** pieces become placeholders in the map builder; when a map is applied again, missing pieces
  are left out of the map image. Switching the pack on again brings them back.
- Open map builders reload the catalogue automatically when a pack changes.

## Error messages and common mistakes

| Message (shortened) | Cause |
|---|---|
| `pack.json is missing from the archive` | `pack.json` not at the top and not in exactly one folder |
| `pack.json: unknown field “…”` / `Piece x: unknown field “…”` | typo or field from another format |
| `id is missing or invalid` | upper case or spaces in the pack id (`Smelter Town` → `smelter-town`) |
| `Piece x: image … is missing` | path in `pack.json` and in the ZIP differ (case matters!) |
| `Piece x: either size or sizePx, not both` | give one size only |
| `Image …: n disallowed parts removed` | the SVG contained scripts, links or editor metadata – a warning, the pack is installed |
| `Image … is not a valid PNG image` | wrong file extension (e.g. a JPEG renamed to .png) |
| `This pack contains map generators (program code) – only admins may install it.` | install as admin, or remove `generators` |
| `Generator x: apiVersion … is not supported` | the pack needs a newer Tabletop Forge (or `apiVersion` is missing) |
| `Generator x: script … is missing` | `script` path does not match the ZIP |
| `Error in the generator: … (file.js:12:5)` | exception in your script at that line |
| `The generator did not answer within 20 seconds` | endless loop or too much work – reduce the map size or loops |
| `The generator returned no scene` | `generate` must return `{ scene }` with `cols` and `rows` |
| `n unknown pieces left out (…)` | catalogue ids that do not exist or whose pack is off – check with `api.known(t)` |
| `Evaluating a string as JavaScript violates … Content Security Policy` | `eval`/`new Function` are not allowed |

## Example pack step by step

The repository contains the complete pack **Smelter Town** (`examples/packs/huettenstadt/`): the five ironworks pieces
of the Stahlheim set as SVG and the generator “Smiths' quarter”. (The built-in Stahlheim pieces stay in the catalogue
for existing maps; the pack uses its own ids `pack:huettenstadt/…`, so there is no conflict.)

1. **Images.** `examples/packs/tools/export-stahlheim-svg.mjs` writes the drawings of the built-in catalogue as SVG
   files to `images/` (`node examples/packs/tools/export-stahlheim-svg.mjs`). Any drawing program works just as well –
   one file per piece or variant, seen from above, transparent background.
2. **pack.json.** Id `huettenstadt`, own category `ironworks`, five pieces:
   - `blastFurnace` 210 × 210 px (3 × 3 squares), height 40 ft, blocks sight, orange flickering light, `glow` animation;
   - `castingBed` 280 × 140 px on the `rug` layer with two variants: cold (no light) and glowing (own light);
   - `slagHeap` 280 × 220 px, scalable, `smoke` animation slightly off centre (`at`);
   - `tollBar` and `wantedPosts` (with `wallMount`) in the built-in category `outdoor`.
3. **Generator.** `gen/smiths-quarter.js` (about 100 lines, commented) with three settings – size (select), smithies
   (number 1–4), time of day (select `day/evening/night`, which also sets the lighting). It
   - creates a `town` scene and a cobbled lane (`roads` brush) through the middle,
   - builds terraced houses on both sides with `b.room`, doors to the lane with `b.door`, walls between them with
     `b.innerWalls`,
   - returns the first *n* houses as `smithy` rooms (furnished by the map builder with forge and anvil), the others as
     `bedroom` or `storage`,
   - places the pack's pieces with `api.piece('blastFurnace')` etc. in a walled ironworks yard (`scene.walls`), the
     casting bed glowing (variant 1) in the evening and at night, a toll barrier at the entrance, wanted posters on a
     front wall, street lamps at night, coal, timber and carts from the built-in catalogue (listed in `uses`),
   - adds two labels with `api.text({ de, en })`.
4. **Zip and install.** `node examples/packs/tools/zip-pack.mjs examples/packs/huettenstadt` → `huettenstadt-1.0.0.zip`;
   as admin: Settings › Asset packs › Install pack. The list shows “contains code · Map generators: Smiths' quarter”.
5. **Use.** Map builder › “Generate map …” › tab “Smiths' quarter” › choose settings › Generate › “Apply map”.

To start your own generator, copy the example folder, change `id`, `name` and the pieces, and replace the body of
`generate`. Keep `apiVersion: 1`.
