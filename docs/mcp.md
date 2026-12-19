# Building maps with a language model (MCP)

[Deutsch](mcp.de.md)

Tabletop Forge offers an interface for language models: through the
[Model Context Protocol](https://modelcontextprotocol.io) (MCP) a model reads and builds **map-builder maps** – rooms,
walls, doors and windows, furniture, terrain, labels, storeys – or lets one of the built-in generators build a whole
map. It works on the **plan** of a map, the same data the map builder in the browser edits. The finished map image
(textures, shadows, light) is still rendered by the browser: open the map in the map builder and press
**“Apply map”**.

Contents: [Setup](#setup) · [Workflow](#workflow) · [Coordinates](#coordinates) · [Tools](#tools) ·
[Operations of edit_plan](#operations-of-edit_plan) · [Limits](#limits) · [Security](#security) ·
[Troubleshooting](#troubleshooting)

## Setup

1. **Accounts are required.** Without accounts (open mode) the interface is switched off – everybody on the network
   could otherwise build maps. Set up login under Settings › System › Login.
2. **Create an API key:** Settings › My account › “API keys (MCP)” › enter a name (e.g. “language model on my laptop”)
   › “Create key”. The key (`tfk_…`) is shown **only once** – copy it right away. The list shows name, last four
   characters, creation time and “last used”; “Revoke” disables a key immediately. Each person manages only their
   own keys (at most 20).
3. **Address:** `https://<your server>/mcp` (shown on the same page). Transport: *Streamable HTTP*, authentication:
   header `Authorization: Bearer <key>`.

**MCP clients** with HTTP transport (configuration as JSON, e.g. in `.mcp.json`):

```json
{
  "mcpServers": {
    "tabletop-forge": {
      "type": "http",
      "url": "https://forge.example.org/mcp",
      "headers": { "Authorization": "Bearer tfk_…" }
    }
  }
}
```

Clients that only speak stdio can use a bridge such as `npx mcp-remote https://forge.example.org/mcp --header
"Authorization: Bearer tfk_…"`.

Behind a reverse proxy, `/mcp` must be forwarded like the rest of the app (plain HTTP POST, no WebSocket needed).
Use HTTPS when the server is reachable from the internet – the key travels in a header.

## Workflow

1. `list_campaigns` → `list_maps`. Only maps with `built: true` (made with the map builder) have a plan; uploaded
   map images cannot be edited.
2. New map: `create_map` (name, size in squares, biome; optionally the adventure it belongs to). The map appears in
   the campaign at once.
3. `edit_plan` with a list of operations – best in this order: rooms → `inner_walls` → doors and windows →
   furnishing (`furnish_room` with a theme, `place` for single pieces) → terrain, fill areas, labels.
   Or `generate` with a built-in generator and refine the result with `edit_plan`.
4. `preview` – a schematic PNG to check the result (also directly with `edit_plan … "preview": true`).
5. In the browser: open the map in the map builder (an adventure must be open, as for every map) and press
   **“Apply map”**. Until then the game table shows the previous image (or none). A map builder that is already open
   reloads the plan by itself when the model changes it (notice “The plan was changed from outside (MCP)”); the
   change can be undone with Ctrl+Z.

The tool `guide` (also as resource `tabletop-forge://guide`) gives the model the same workflow, rules of thumb for
good battle maps and a complete example.

## Coordinates

- Unit: **squares**. 1 square = 5 ft = 70 map pixels. Origin (0, 0) = top-left corner; x grows to the east (right),
  y to the south (down). Fractions are allowed: 3.5 is the middle of the fourth square.
- Rooms: top-left corner `x, y` and size `w, h` (or `cx, cy, r` for round rooms).
- Objects: `x, y` = centre. `rot` = degrees clockwise. At `rot` 0 the back of a piece (top edge of its picture) faces
  north – a bed at rot 0 has its head end at the north wall, a chair at rot 0 faces south. `place` with
  `{ room, against: "east" }` turns and moves the piece to the wall by itself.
- Footprints come from `catalog` (`size: [w, h]` in squares at scale 1, w along the back edge).
- Storeys: `floor` 0 = ground floor, 1…4 upper floors, −1…−3 basements.

## Tools

| Tool | Parameters | Result |
|---|---|---|
| `list_campaigns` | – | campaigns: id, name, number of maps |
| `list_maps` | `campaign`, `adventure?` | maps: id, name, kind, `built`, size in squares, `has_plan`, `image`, `image_current`, adventures |
| `catalog` | `query?`, `category?`, `limit?` (50), `offset?` | pieces: id, English/German name, `size` in squares, category, `light`, `layer` (floor/above), `wall_mounted`; without query and category also the categories; the room themes |
| `create_map` | `campaign`, `name`, `cols?` (30), `rows?` (20), `biome?`, `time?`, `scale?`, `adventure?` | id of the new map-builder map with an empty plan |
| `get_plan` | `campaign`, `map`, `floor?`, `detail?` (full/summary), `region?`, `limit?` (400) | rooms, walls, doors/windows, objects, labels; on the ground floor also terrain strokes (`water#0` …), fill areas and fields; element ids; whether the map image is current |
| `edit_plan` | `campaign`, `map`, `floor?`, `operations[]`, `preview?` | ids of new elements, warnings (e.g. overlapping furniture) – atomic, see below |
| `preview` | `campaign`, `map`, `floor?`, `scale?` (28 px per square), `include_map_image?` | PNG (MCP `image` content) and a legend; optionally the last applied map image |
| `list_generators` | – | built-in generators with parameters and allowed values |
| `generate` | `campaign`, `map`, `kind`, `params?`, `seed?`, `replace?`, `preview?` | replaces the plan with a generated map (needs `replace: true` if the plan already has content) |
| `guide` | – | short manual for the model |

`campaign` and `map` accept the id or the exact name. Errors come back as tool results with `isError: true` and a
message that names the problem (for example the operation number and the reason).

**Preview:** grid with square numbers on the edges, rooms filled by surface (wood, stone …) and numbered R1, R2 …,
thick walls, doors brown, windows blue, secret doors purple, gates dark, objects as rectangles at their real
footprint and rotation with a number per piece type (dark edge = back side, yellow outline = light source), water,
roads, paths, fill areas dashed, labels. The legend (rooms and pieces per number) is in the text part of the answer.

**Generators:** settlement, building (tavern, smithy …), dungeon, crypt, cave, ruin, outdoor, quarter, ship, castle,
tower, region – the same as “Generate map” in the map builder. They run on the server in a separate thread (at most
two at a time, 60 seconds). Rooms with a theme are furnished right away; fill areas (forests, rocks, houses) are
filled when the map is opened in the map builder. Generators from asset packs only run in the browser.

## Operations of edit_plan

All operations of one call are applied **atomically** in order: if one fails, nothing is saved and the answer says
`Operation 3 (place): unknown piece "tabel". Similar: … Nothing was changed.` Each operation may carry `floor` (other
storey) and, for new elements, its own `id` that later operations in the same call can refer to. At most 500
operations per call.

| Operation | Fields | Notes |
|---|---|---|
| `set_map` | `cols?`, `rows?`, `biome?`, `time?`, `scale?`, `still?` | 6–80 squares each, cols × rows ≤ 3600; biome `meadow shire desert tundra swamp magic town dungeon cave sky hold`; time `day evening night none`; scale `battle overview` |
| `add_floor` | `which`: `upper` / `basement` | returns the new floor number |
| `add_room` | `x, y, w, h` or `shape: "circle", cx, cy, r`; `surface?`, `open?`, `ruin?`, `timber?`, `rail?`, `wall_thickness?`, `material?`, `theme?` / `items?` | surface `wood woodDark woodLight stone cobble earth`; walls on the edges come by themselves (`open`: none); touching rooms merge into one building |
| `update_room` | `id` and changed fields, `move_contents?` | moving takes furniture, doors and labels along |
| `furnish_room` | `id`, `theme` (`tavern kitchen bedroom storage smithy library chapel barracks crypt cell`, `""` clears) or `items: [{ piece, count?, at?: wall/corner/center/floor, seats?, seat_count? }]`, `seed?` | like “Furnish room” in the map builder; keeps doors free; runs at the end of the call |
| `inner_walls` | `kind?` (`wood`/`stone`) | walls on all shared edges of touching closed rectangular rooms |
| `add_wall` | `x1, y1, x2, y2` or `points`, `kind?` (`wood stone rampart palisade rail`), `thickness?`, `material?` | free-standing walls |
| `add_opening` | `room, side` (`north east south west`), `at?` or `x, y, orientation` (`horizontal`/`vertical`) or `angle`; `kind?` (`door window secret gate gap`), `width?`, `locked?` | must lie on a room edge or wall; `at` = distance from the west or north end to the centre |
| `place` | `piece, x, y` or `piece, room, against, at?` or `piece, room, at_center`; `rot?`, `scale?`, `variant?`, `flip?`, `open?` | unknown pieces are errors with suggestions; overlapping solid pieces give a warning |
| `move` | `id`; `x, y` or `dx, dy`; `rot?`, `turn?`, `scale?`, `variant?`, `flip?`, `open?`, `width?`, `locked?`, `text?` | objects, labels, doors; rooms, walls, fill areas, fields with `dx, dy` |
| `remove` | `id`, `keep_furniture?` | removes one element; a room takes its furnishing along |
| `add_terrain` | `kind` (`water path road dirt ground high cave`), `points`, `width?`, `ground?`, `level?`, `erase?` | brush stroke; returns `water#0` etc. |
| `remove_terrain` | `ref` | e.g. `water#0`; indexes shift after removing |
| `add_fill` | `kind` (`trees bushes rocks mixed ruins deadwood graves swamp houses`), `shape` (`rect ellipse polygon`) with its fields, `density?` | filled by the map builder when the map is opened |
| `add_field` | `points`, `crop?`, `border?` | farmland |
| `add_label` | `text, x, y`, `size?` (`s m l xl`), `kind?` (`place`/`area`), `tone?` | name on the map (shown or hidden during play) |

Example – a small tavern on a 20 × 14 map:

```json
{
  "campaign": "My campaign", "map": "The Prancing Pony", "preview": true,
  "operations": [
    {"op": "add_room", "id": "hall", "x": 3, "y": 3, "w": 8, "h": 6, "surface": "wood"},
    {"op": "add_room", "id": "kitchen", "x": 11, "y": 3, "w": 4, "h": 6, "surface": "stone"},
    {"op": "inner_walls"},
    {"op": "add_opening", "room": "hall", "side": "south", "at": 4},
    {"op": "add_opening", "room": "kitchen", "side": "west", "at": 5},
    {"op": "add_opening", "kind": "window", "room": "hall", "side": "north", "at": 2},
    {"op": "place", "piece": "bar", "room": "hall", "against": "east", "at": 2.5},
    {"op": "place", "piece": "fireplace", "room": "hall", "against": "west", "at": 3},
    {"op": "place", "piece": "tableRound", "x": 6, "y": 5.5},
    {"op": "place", "piece": "stool", "x": 5, "y": 5.5},
    {"op": "place", "piece": "stool", "x": 7, "y": 5.5},
    {"op": "furnish_room", "id": "kitchen", "theme": "kitchen"},
    {"op": "add_terrain", "kind": "path", "points": [[7, 9], [7, 12]]},
    {"op": "add_label", "text": "The Prancing Pony", "x": 9, "y": 1.5, "size": "l"}
  ]
}
```

## Limits

Same as the scene format of the map builder ([asset-packs.md › Scene format](asset-packs.md#scene-format)): map
6–80 squares per side and at most 3600 squares; per storey 400 rooms, 1500 walls, 800 doors/windows, 300 labels,
6000 objects (12000 in the whole map); 600 strokes per terrain kind, 4000 points per stroke, 200 fill areas and
fields; 4 upper floors, 3 basements. Per call 500 operations; per key 240 calls per minute. Preview images are at most
2000 px wide.

## Security

- Only with accounts; a key belongs to one account and is stored only as a SHA-256 hash. It is shown once; revoking
  takes effect immediately; deleting an account removes its keys.
- A key opens **only** `/mcp` – none of the other interfaces or pages. Conversely, sessions of people and paired
  displays (cookies) do not count for `/mcp`.
- Rights: read and build maps in all campaigns (as a game master sees them). Removing single elements inside a plan
  is allowed; there is no tool to delete maps or campaigns, and none for accounts, settings, asset packs or backups.
  Generators from asset packs (program code) are not run on the server.
- Wrong keys are slowed down like wrong passwords (from the 5th failure per sender, growing lockouts up to
  15 minutes). Requests from foreign web pages (browser `Origin` of another host) are rejected. Keys are never
  written to the log.

## Troubleshooting

| Message | Cause |
|---|---|
| `The MCP interface needs accounts …` (HTTP 403) | open mode – set up login first |
| `Missing API key …` / `Invalid API key.` (HTTP 401) | header missing, typo, or the key was revoked |
| `Too many wrong API keys – try again in … s.` (HTTP 429) | lockout after several wrong keys from this address |
| `Map "…" is an uploaded image, not a map-builder map` | only map-builder maps have a plan – use `create_map` |
| `Operation n (…): … Nothing was changed.` | the named operation is wrong; fix it and send the whole list again |
| `there is no wall at (x, y)` | doors and windows must sit on a room edge or a wall – use `{ room, side, at }` |
| Plan changed, but the game table shows the old map | open the map in the map builder and press “Apply map” |
