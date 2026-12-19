// Kurzanleitung für Sprachmodelle, die über die MCP-Schnittstelle Karten bauen (Werkzeug „guide“ und Ressource
// tabletop-forge://guide). Englisch, weil sie an das Modell geht.
export const GUIDE = `# Building maps with Tabletop Forge (MCP)

You edit the **plan** of a map – the same data the map builder in the browser works on. The final map image
(textures, shadows, lighting) is rendered by the browser: after building, the user opens the map in the map builder
and presses **"Apply map"**. Until then the game table shows the old image (or none).

## Coordinates
- Unit: **squares**. 1 square = 5 ft = 70 px. Origin (0, 0) = top-left corner of the map; x grows east (right),
  y grows south (down). A map of cols × rows squares spans x 0…cols, y 0…rows.
- Square (i, j) covers x i…i+1, y j…j+1; its centre is (i + 0.5, j + 0.5).
- Rooms: top-left corner (x, y) plus size (w, h). Use whole squares for walls on the grid lines.
- Objects: (x, y) is the centre. rot = degrees clockwise. At rot 0 the back of a piece (top edge of its picture)
  faces north; a chair at rot 0 faces south. "Back against the east wall" = rot 90, south wall = 180, west = 270.
  The place op with { room, against } does this for you.
- Footprints come from the catalog tool (size [w, h] in squares at scale 1; w runs along the back edge).

## Workflow
1. list_campaigns → list_maps. Only maps with built: true (map-builder maps) have a plan. New map: create_map.
2. Plan the layout on paper first: overall size, rooms, where the entrances are, what the fight needs
   (cover, chokepoints, a second way round, light sources).
3. edit_plan, in this order (one call can hold many operations; ids you set with "id" can be used later in the
   same call):
   a. add_room for every room (touching rooms merge into one building).
   b. inner_walls – walls on shared edges of touching rooms.
   c. add_opening – doors (also between rooms, on the shared edge), windows, gates. Use { room, side, at }.
   d. furnish_room with a theme (fast, good defaults) and/or place single pieces (bar, altar, statue …).
   e. outside: add_terrain (water, roads, paths, ground), add_fill (forests, rocks), add_label.
4. preview – look at the picture, fix overlaps and blocked doors with move/remove, check the warnings.
5. Tell the user: open the map in the map builder and press "Apply map".

## Rules of thumb for good battle maps
- Size: a tavern 14–20 × 10–14 squares on a 24 × 18 map; a dungeon 30–50 squares; leave 2–4 squares of
  outside space around buildings for terrain.
- Rooms: corridor 1–2 squares wide; small room 3 × 3 to 5 × 4; hall 8 × 6 and more. Every room needs a door.
- Doors: 1 square (gate 2). Keep the square in front of and behind a door free.
- Furniture: leave walking lanes of 1 square; tables with seats around (tableRound + 4 stools); beds, shelves,
  bars and fireplaces against walls; barrels and crates in corners; light sources (fireplace, wallTorch, lantern,
  torch, campfire, candles) in every dark room.
- Themes for furnish_room: tavern, kitchen, bedroom, storage, smithy, library, chapel, barracks, crypt, cell.
  For anything else use items: [{ piece, count, at: wall|corner|center|floor, seats }].
- Biome sets the ground outside rooms: meadow, shire, desert, tundra, swamp, magic, town (paved), sky,
  dungeon/cave (solid rock – only rooms and cave floor are open), hold (ship's hold).
- Upper floors / basements: add_floor, then use "floor": 1 or -1 in get_plan/edit_plan/preview. Put stairs
  (stairs, stairsWood, ladder, spiral) at the same spot on both floors.
- Generators (list_generators, generate) build whole maps fast; refine them with edit_plan afterwards.

## Example: a small tavern (map 20 × 14, biome meadow)
\`\`\`json
[
  {"op":"add_room","id":"hall","x":3,"y":3,"w":8,"h":6,"surface":"wood"},
  {"op":"add_room","id":"kitchen","x":11,"y":3,"w":4,"h":6,"surface":"stone"},
  {"op":"inner_walls"},
  {"op":"add_opening","kind":"door","room":"hall","side":"south","at":4},
  {"op":"add_opening","kind":"door","room":"kitchen","side":"west","at":5},
  {"op":"add_opening","kind":"window","room":"hall","side":"north","at":2},
  {"op":"add_opening","kind":"window","room":"hall","side":"north","at":6},
  {"op":"place","piece":"bar","room":"hall","against":"east","at":2.5},
  {"op":"place","piece":"fireplace","room":"hall","against":"west","at":3},
  {"op":"place","piece":"tableRound","x":6,"y":5.5},
  {"op":"place","piece":"stool","x":5,"y":5.5},
  {"op":"place","piece":"stool","x":7,"y":5.5},
  {"op":"place","piece":"stool","x":6,"y":4.5},
  {"op":"place","piece":"stool","x":6,"y":6.5,"rot":180},
  {"op":"place","piece":"barrel","x":10.4,"y":8.4},
  {"op":"furnish_room","id":"kitchen","theme":"kitchen"},
  {"op":"add_terrain","kind":"path","points":[[7,9],[7,11],[9,13.5]]},
  {"op":"add_label","text":"The Prancing Pony","x":9,"y":1.5,"size":"l"}
]
\`\`\`
Then call preview and adjust. Remember: nothing is deleted except what you remove explicitly; maps themselves
cannot be deleted through this interface.
`;
