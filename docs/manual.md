# Tabletop Forge – Manual

🇬🇧 English · 🇩🇪 [Deutsch](handbuch.md)

Self-hosted web application for game masters: prepare campaigns, run sessions and drive a digital game table (a TV
lying flat) and a player display, all from one browser.

## Features

- **Clear interface:** two modes, switchable at the top – **Prepare** and **Play** (map with a map bar, next to it the
  panels Flow · Combat · Creatures · Map, plus Notes, Lore and Rules). The start page, the settings and the game master
  view share one header: “Campaigns” logo, path, **magnifier** (search across content and settings, Ctrl+K), the
  **Displays** chip (quick menu for game table and player display), rules code, connection dot and the **gear**
  (Settings, My account, Manual, Log out). All settings are in one place, see “Header, navigation and settings”.
  Confirmations (delete, clear, apply map image …) appear as dialogs of the app, not as browser pop-ups. On a phone:
  navigation at the bottom, lists and details one after the other.
  - **Playing on a phone:** the map is at the top, the panels lie below it as a **sheet you pull up** – folded (tabs
    only), half or almost full. The tab bar is the handle: dragging changes the height and snaps when you let go, a
    short tap picks the tab. The ⌄ arrow folds it in and out. Tapping a tab or a scene, an improvised NPC or the start
    of a combat pulls the sheet up halfway (an improvised NPC also opens the Creatures tab); only what you drag or pick
    with ⌄ is remembered. Tabs: Flow · Combat · Creatures · Map · **More** (Notes, Lore, Rules and the layout of this
    device). While the sheet is pulled up, the map bar hides and the bar below the map shows icons only – the map stays
    about twice as large; switch maps with the sheet folded or under More › Map. The scene bar shows the scenes at full
    width (the session name is in the header), “Improvise” and “End” appear as icons, as do the options of the select
    tool (Multiple, All hidden, All enemies). On a phone the **map tools** form a horizontal bar above the map: Select,
    Table view, Reveal, Hide, Token and Measure; **“…” (More)** expands the others (Rectangle, Room, Light, Spell, Pen,
    Eraser, Ping, Travel, Table look) as a second row. On a PC the vertical bar stays. A phone in landscape (little
    height) gets the same phone layout with the bottom bar instead of the sidebar.
- **Several campaigns**, stored strictly separately, organised into adventures and sessions; each can be backed up as
  one ZIP file with all its files, imported again and duplicated as a template (see “Backup, import and templates”).
- **Levels instead of one long sidebar:** preparation is organised as **Campaign › Adventure › Session**. The path at
  the top shows where you are (adventure and session can be switched right there; on a phone it is a button with the
  name of the current level that opens a picker sheet), the sidebar shows only the pages of the current level, on the
  desktop with “‹ Campaign” or “‹ Adventure” to the level above.
  - **Campaign:** overview (first steps, active session, adventures with progress, party), adventures, party, lore (all
    lore entries), creatures (all creatures and encounters), library (all maps, images and documents, grouped by
    day/week/month, filter by type and adventure), displays (operate what the game table and the player display show),
    rules (only with a rulebook) and settings (opens the campaign's settings as a sheet, including **Backup**, see
    “Backup, import and templates”). A new campaign opens the overview with “First steps”; under “For the game table” it
    also lists “Connect displays” (leads to the Displays page), “Enter the game table dimensions” and “Set up services
    (optional)” (both open the matching settings section as a sheet) – for game masters without admin rights only as a
    note that an admin sets this up.
  - **Adventure:** overview (what it is about, sessions as a timeline, contents), maps, handouts, lore, creatures &
    encounters – each only what belongs to the adventure. New items (including uploads, AI and BasaltNotes images) end
    up in it automatically; an item can belong to several adventures (“Adventure:” buttons, “+ Add from the campaign”).
    In the list of adventures every adventure has “Open”, the current one too (chip “current”).
  - **Session:** **Flow** as a sequence of scenes (read-aloud text, notes for you, map, handouts, encounter, NPCs, lore;
    sortable, can be ticked off as done; can be suggested by the AI) with the **session material** below it, **Ready?**
    (checks scenes, party, map grids, encounter difficulty, connected displays) with “Start session”, and **Wrap-up**.
    The pick lists of a scene (map, encounter, handouts, NPCs, lore) have two groups: “In this adventure” and “From the
    campaign” (creatures, lore, library, other adventures); whatever you pick from the campaign then also belongs to the
    adventure. “Ready?” reports each map only once, together with all scenes that use it; maps built in the map builder
    do not trigger a grid warning. A map without a map image (never applied in the map builder) is reported as missing,
    with “Apply in map builder”.
  - **Scene setup** (collapsible under every scene): floor, time of day/light (for this scene only, the map itself stays
    unchanged; fog belongs to the map), LED mood, table view and what the player display shows (an overview map such as
    the world map with a section and fog, a handout, blank or unchanged). A scene can have several encounters, each on
    a floor. **“Preview”** shows the scene's table and player display without changing the game (with the scene's
    light and time of day). Under “Player display”, “Overview map …” lists the scene map at the top as “(= scene map)”;
    with no choice the player display shows the first handout, or – for a travel/world map without a handout – the
    scene map. While playing, **“Start scene”** loads everything at once; if a fight is running, the app asks and ends it
    as a **flight** if you want. During play the map strip only shows the scene's maps; other maps via an
    **improvised scene**.
  - **“+ New …” in every scene picker:** each picker has “+ Create new map …”, “+ Create new encounter …”, “+ Create new
    handout …”, “+ Create new NPC / creature …” or “+ Create new lore entry …” at the top (the pickers for handouts,
    NPCs and lore are shown even when there is nothing yet). A small dialog opens; whatever you create there belongs to
    the scene and to the session's adventure right away, and you stay in the Flow.
    - *Map:* name, map type and image (“Upload & create”) – or “Build in map builder …” with the same choice as
      “Build your own map” (empty, template, generate, AI). The map becomes the scene's map at once; the name you
      entered is the default for “Map name” when generating. In the map builder the button at the top left then reads
      “‹ Back to the session” (from play “‹ Back to the game”). After reloading the map builder it leads to “Maps”
      again.
    - *NPC/creature:* name, kind (NPC or monster), role or challenge rating. “Roll” creates a random NPC with
      personality and stats; a name you typed and the role are kept (also for the hint and the portrait). “With AI …”
      is only there with a language model set up.
    - *Encounter:* name and opponents from your creatures (“In this adventure”/“From the campaign”) with a count; the
      difficulty for the party is shown right away. **“From the database …”** finds a monster in the SRD data, adds it
      to your index and straight into the encounter (needs internet).
  - **Encounter straight from the scene:** under “Encounter” every scene has **“New encounter”** (dialog as above) and
    **“Roll …”** (random encounter without AI); the result belongs to the scene right away, on maps with floors on the
    floor of the scene setup.
    - *Handout:* upload a file (image or PDF, several at once) or “Write text”. A text handout is saved as an image on
      parchment and can be shown to the players with one tap during play, like any image handout.
    - *Lore:* title, category, text (Markdown).
  - **Head of the flow:** the **gear** opens the session's name, date, status and adventure as well as “Delete session …”
    (with a confirmation); changes apply immediately, and if you change the adventure, path and sidebar follow. Next to
    it are **“Ready?”** and **“Play”**: Play makes the session the active one for all devices and switches to playing.
    On a phone the title takes the full width with the buttons below it.
  - **Session material** (below the scenes): “From the scenes” lists the maps, handouts, lore, creatures and encounters
    the scenes use, with scene numbers. The **“Without a scene”** tray holds maps, handouts and lore you want at hand
    without them belonging to a scene: add them (also “From the campaign”), remove them with ×, upload handouts. A map
    removed from a scene stays with the session and then shows up here. Below are the **“Session notes”** (Markdown with
    preview/edit, and the AI button when a language model is set up). There is no separate “Material” page any more;
    old links to it lead here.
  - **Moving scenes on:** didn't finish? **“Move open scenes on”** (also offered by “End”) puts the planning of
    the open scenes (title, read-aloud text, notes, map, handouts, encounter, NPCs, lore) at the start of the next
    session, creates it if needed and marks the current one as played. The played session keeps the scenes with the
    notes of the evening (“What happened?”) – the wrap-up and the recap still have them. There they show the state
    “continues in “Session 2”” instead of “open”, and the head of the flow counts “… · 3 moved on”.
    While playing, the adventure of the active session applies.
- **Play by the script:** above the map the **scene bar** of the active session; the **Flow** panel shows the current
  scene with everything you need: “Start scene” (map on the table), read-aloud text to the player display, encounter
  “place hidden & fight”, handouts, NPCs and lore with one tap, notes “What happened?” and “Done & next”. The scene bar
  scrolls to the current scene by itself. “Done & next” starts the next scene right away.
  - **Viewing and starting are separate:** tapping a scene in the bar (or the arrows in the panel, “Go to scene” in the
    search) only shows it as a **preview** – marked with a dashed outline and the band “Preview – “…” is running on the
    table”. Nothing changes on the table or the map, and there is no flight prompt. Only **“Start scene”** in the band
    activates it; “To the running scene” jumps back. While a scene runs, its button is replaced by the status “On the
    table”.
  - **Played or open:** starting another scene means the previous one was played – it is marked done automatically
    (improvised scenes too; scenes with a flight keep the “Fled” mark and give no XP for that encounter). Scenes you
    only viewed stay open. When ending the session the running scene also counts as played; only scenes never started
    are moved on.
  - **Encounter without a map:** if neither the scene nor the encounter has a map, “Place hidden & fight” asks which map
    the enemies go on (default: the table map; it goes on the table) – or “combat only, without tokens”. “Ready?” warns
    beforehand. While an encounter's fight is running, it only shows **“To combat”**. If a scene's map has no map image yet, “Start scene” does not put it on the
  table but offers “Open in map builder” (way back “‹ Back to the game”); the map bar shows a placeholder for it.
  - **Improvise** (menu in the scene bar; in layouts without a map in the panel) when the players leave the path; picking an entry closes the menu:
    - *Improvised scene* after the current one (it takes the map that is currently on the game table).
    - *Generate map:* choose the kind and its settings as in the map builder (outdoor encounter, cave, village, travel
      map …). A progress dialog shows the steps; the map is generated, applied, added as a new improvised scene
      “Improvised: <name>” after the current one (and to the session material) and is on the game table right away –
      without leaving play. The previous map stays unchanged. Depending on the kind this takes a few seconds (outdoor
      encounter about 5 s, town up to about 15 s); the device remembers the last kind and its settings. Without an
      active session the map goes on the table, but no scene is created. If something goes wrong, the dialog offers
      “Open in map builder”.
    - *Improvised NPC (AI)* or *(roll)*; it opens the Creatures tab right away.
    - *Random encounter (AI)* (with a language model, see “AI services”) and *Random encounter (roll)* – without AI and
      without internet: choose the terrain (suggested from the name of the table map, otherwise your last choice) and
      the difficulty; the party comes from the campaign. Challenge ratings and number are fitted to party and
      difficulty as in the AI version. The opponents come from the campaign's own **monsters** (no NPCs); the terrain is
      recognised from name and type (e.g. wolf → forest, skeleton → crypt). If no creature fits the terrain, the dialog
      rolls from creatures without a fixed terrain or all with a suitable level and says so; if none fits the level, a
      message names the challenge rating range needed. Create monsters under Creatures or import them (importing needs
      internet). Buttons: “Reroll”, “Add to scene”, “Place hidden & fight”.
    - *Quick search:* opens the search (see “Search”).
  - **“+ New for this scene …”** in the Flow panel: create an encounter, NPC/creature, handout, lore entry or map (the
    same dialogs as in preparation); the new item goes into the current scene. A new map forms an improvised scene if
    the scene already has a map. The scene's map picker also has “+ Create new map …” and then replaces its map.
  - **End** opens the dialog “End session?” (with the line “Played: n scenes · still open: m”) with checkboxes: “Move {n} open scenes to the next session”, “Pause
    displays” (darken the game table with the pause screen, clear the player display), “End combat” (only while one is
    running; participants and log are kept) and “Make “Session X” the active session” (the next planned one or the one
    created when moving scenes on). The first three are ticked by default; each device remembers your last choice, and
    “Cancel” changes nothing. Without the last tick no session is active afterwards, and “Play” offers the next planned
    one. Then the **wrap-up** opens: scenes with notes (the notes of the evening stay there), notes from play,
    experience points of the finished encounters, a “Previously on …” recap via AI (show it to the players or send it
    as a session note to BasaltNotes – needs a token with the “Inbox” right), prepare the next session.
  - **Without an active session** the scene bar and the Flow panel offer the next planned session (“Start
    “Session 3””; running before planned, the current adventure first). If there is none, “Plan a session” leads to
    the adventure. The picker for the active session in the header is grouped by adventure; on a phone you choose it in
    the path sheet (“Active session (for all devices)”).
  - **Map bar:** the map that is currently open is always in it – if it does not belong to the session, dashed at the
    front. To its left there are then “To the scene” and “To the session” (on a phone just “Scene” and “Session”).
    “To the scene” assigns the map to the current scene; if the scene already has another map, an improvised scene
    with this map is created after it and the planned scene stays unchanged. “Assign maps” leads to the session
    material in the Flow.
  - **Bar below the map:** “Game table” (this map on the table, black out/show, game table here, whole map, size) and
    “Player display” (show map, clear), the LED mood and on the right the **“Layout”** button (map + side panel, map
    only, panel only, companion – applies to this device, see “Header, navigation and settings”). On a tablet “Layout”
    shows only its icon, on a phone “Game table” and “Player display” are icons too.
  - **Panel tabs:** Flow · Combat · Creatures · Map are always there. If the panel next to the map is narrow (up to
    about 560 px), Map, Lore and Rules are under “More”, together with the layout; with “Companion” and “Panel only” all
    tabs stand on their own.
  - **Map in the Flow panel:** a scene without a map shows a map picker, for a scene with a map the pencil changes it
    (“Change the scene's map”). The picker lists the session's maps first, then those of the adventure, then “From
    the campaign”.
  - **Carried-over scenes:** if you pick a finished session and open a scene that was carried over, the panel says
    “This scene continues in “Session 2” …” and offers “Continue there” (activates the new session at the same
    scene).
- **AI creation:** NPCs, monsters and party characters from one sentence (“grumpy dwarf smith, CR 2”) – with a
  rules-compliant stat block or values (HP, AC, passive Perception), background and, if you like, a **portrait and a
  round token** (the token is stored separately as the creature's token image). Also while playing in the Creatures tab
  for improvised NPCs.
- **Portraits and tokens** are shown large on the sheet of the creature or character (show to players, optionally
  “In handouts”). They only appear among the handouts if you choose so; in the library they are marked as
  “Portrait”/“Token”. Older campaigns are assigned to adventures once during the update (one adventure: everything goes
  there; several: whatever the sessions linked).
- **Session material:** the maps, handouts and lore of a session at hand – from the scenes or in the “Without a scene”
  tray in the Flow (see “Session” above).
- **Maps:** battle, location and travel/world maps; align the grid via columns/rows or by drawing a rectangle.
- **Map settings:** grid, fog, light, atmosphere and travel of a map are in one panel that looks the same in
  preparation and in play. Preparation: Adventure › Maps › Edit map – the sections are below the preview, “Align the
  grid with a rectangle” stays at the preview. Play: the **“Map settings”** button in the Map panel with a summary next
  to it (e.g. “Fog on · Night · Grid on”); the option bars of the Reveal/Hide, Room and Travel tools have a gear for the
  same sheet. While playing it opens to the right of the map (the map stays visible), on a phone from the bottom; it
  closes with ×, Esc or a tap beside it, and every change applies immediately to the game table and the player
  display. The sections can be collapsed; each device remembers this separately for preparation and play (in
  play the grid starts collapsed).
  - **Grid:** squares or hexes, orientation, unit (battle map or miles), columns/rows or grid size with +/−, offset,
    feet/metres or miles per cell, line colour, opacity, “Show grid”, plus the image size.
  - **Fog:** fog of war on/off, fog style, soft edge, “Doors reveal” (only on maps with doors), reveal or hide all.
  - **Light:** dynamic lighting, ambient light, Day · Dusk · Night · Underground, “dark indoors only” (on maps with
    rooms) and the map's light sources, each with its own switch (“Light source 1, 2 …”, torches with the name of the
    token). Moving the ambient light slider switches lighting on.
  - **Atmosphere:** the map's LED mood and “Animated” (built maps only).
  - **Travel** (travel maps only): pace, 2014/2024 rules and “Follow roads”, see “Hex grid and travel”.
  - Fog and light apply to the floor shown; the sheet says which one it is.
- **Map builder** (Maps → “Build your own map”): put together maps in a hand-drawn style without an image file.
  - **Templates:** a new map starts empty, from a template or with “Generate map” (see below). The templates come
    from the generators: roadside inn, dockside tavern, market square, hilltop castle, wizard tower, boarding fight,
    underground cult temple, catacomb, cave with a goblin camp, temple ruin at the forest edge, forest camp, riverside
    village, riverside town, castle town on a spur, coastal realm and Regarion (illustrated travel map). Castle, tower and the two travel
    maps are built from their generator when loaded, so room and place names follow the language of the interface. The
    template is only the start; everything can be changed afterwards. In the select tool “Save blueprint”
    stores the map as a file and “Load blueprint” brings it back – in another campaign, too.
  - **Terrain** is painted with a brush: water (with a sandy rim and shoreline), paths (narrow trails), dirt (soft,
    trodden ground) and elevations – rock plateaus with an edge and a shadow, in up to three levels as terraces.
    “Erase” (or Alt) removes it again.
  - **Rooms** are drawn as rectangles or circles and snap to half squares. Overlapping and adjoining rooms merge into
    one building; the stone wall follows the combined outline by itself (round towers included). Set the **floor** of
    each room with one click: planks (three tones), flagstones, cobblestone, dirt. “Open” gives an area without walls
    (porch, jetty). Interior walls (wood or stone) are drawn from point to point; **doors and windows** are placed with
    a click on a wall.
  - **Objects** from the catalogue (about 150 pieces in the groups furniture, supplies, dungeon, buildings, outdoors,
    nature, ship & harbour, with a **search field** and a “Recently used” row; the list keeps its place when placing,
    undoing, selecting and switching tools, and after clearing the search the chosen piece is in view): click, place, rotate with R or Shift+mouse wheel, mirror
    with F, resize, duplicate (Ctrl+D), roll a different variant, bring to front or send to back (Page Up/Down). The
    arrow keys nudge the selection (Shift for fine steps); Alt+click on an object picks it as the template for the
    next one. Moving a room takes its doors, windows, interior walls and furniture along.
  - **Table frame and extending:** “Table” in the header shows a frame the size of the game table at the pointer, so
    you can see what fits on screen at once. “Extend …” adds five squares on one side of the map; on the left and
    top the content moves along.
  - **Dungeons and caves:** in the “Dungeon” and “Cave” environments the map is solid rock. Rooms and corridors are
    drawn as rooms (they merge like buildings); natural passages and caverns are painted in with the **Cave** terrain
    brush – with a rock rim, the shadow of the wall and rock islands where you leave them standing. The rock wall stops
    light. Trees become giant mushrooms there. The “Dungeon” catalogue has pillars, sarcophagus, altar, throne, cage,
    skeleton, traps (pit, spikes, pressure plate, trapdoor), lever, portcullis, spiral staircase, treasure, crystals,
    stalagmites, a magic circle and more.
  - **Ruins:** a room marked “Ruin” gets crumbling walls with gaps and loose stones, the floor is overgrown in places,
    and light falls through the gaps.
  - **Timber walls:** a room marked “Timber walls” gets sturdy beams and corner posts instead of masonry – for a log
    cabin, barn or hut. Where it adjoins a stone room, the wall changes exactly at the seam.
  - **Overview maps** (scale at the top set to “Overview map”): for villages, towns, castles and regions. Trees, bushes
    and rocks are placed small; the “Buildings” catalogue has houses with thatched, tiled and slate roofs, an L-shaped
    house, barn, church, windmill, round tower, keep, wall tower, gatehouse, stone bridge, fields, a ship and more. The
    bright side of a roof always faces the light when you rotate it. The **Castle wall** wall tool draws town and castle
    walls with battlements and towers at the ends; “Door” on the wall makes a gate. Maps may be up to 80 squares wide
    or high (3600 squares in total at most).
  - **Cities and fortresses:** the terrain brush **Street** paints paved streets and – with a large brush – squares.
    The fill area **Houses** fills a dragged-out area with rows of houses: small town houses in seven roof colours and
    several shapes, fronts facing the lane, neighbours often in the same colour; streets, paths, water and walls stay
    clear. Orientation, density and house size of the quarter can be set afterwards, and every house moved
    individually. With the wall tool you set long **wall runs** point by point: every click is a corner, a click on
    the start closes the ring, double-click, Enter or Esc finishes. Besides the castle wall (with a tower at every
    corner) there is the **palisade**. Closed wall rings carry their battlements on the outside only. A **gate**
    (under door/window) is two squares wide with two leaves and, in a castle wall, two gate towers; during play it
    opens and closes like a door. With a piece of a closed wall ring selected, “Moat around the ring” paints a water
    moat around the outside. Houses from a fill area first line streets and paths; the rows behind run in the same
    direction as their street, and small trees and bushes grow in the yards. New in the “Buildings” catalogue: town house, row of houses, courtyard house,
    town hall, great hall, warehouse, market hall, stable, square tower, large round tower, bastion, drawbridge.
    Paths, dirt and streets now also lie on raised ground – so the castle hill gets its approach road and yard.
    Where a path or street crosses the rock edge, the edge is left out: the way runs up as a ramp.
    Walled yards and cities can be revealed with the Room tool but count as outdoors for “dark indoors only”. Maps
    of 80 × 45 squares with well over a thousand objects stay smooth on a PC; on very large maps a ghost image moves
    while dragging and the map is redrawn on release.
  - **Curved and hand-built walls:** the wall tool draws walls **straight**, **curved** (every section joins the
    previous one smoothly) or **round** (drag out from the centre: a ring of curved wall with evenly spaced towers).
    New walls snap to existing wall ends and towers. Any wall can be bent later with the “Curve” slider. Castle walls,
    stone walls and palisades are drawn slightly irregular, as built by hand – small dents, varying thickness, uneven
    battlements and towers that are not perfectly round. “Moat around the ring” paints an irregular moat.
  - **Wall thickness and railings:** the “Wall thickness” slider in the wall and room tools makes massive walls (up
    to 4 squares). They are drawn as masonry; doors, gates, windows (as arrow slits) and passages go right through,
    light and sight stop at both faces of the wall. The wall kind **railing** (ship's rail, balustrade, parapet)
    stops figures by the rules but leaves sight clear (half cover) – for wall-walks, tower platforms, balconies and
    ship decks. A room can have a railing instead of walls.
  - **Ship hull** (room tool, shape “Ship hull”): drag from bow to stern. The hull consists of a bow, midship
    sections (two squares each) and a stern; in the sidebar you can change the ship type, bow and stern shape, beam
    and number of midship sections, and turn the ship (R). “+ Forecastle above”, “+ Quarterdeck above” and “+ Deck
    below” add further decks as floors. Masts, hatches, capstan, cannons, shrouds, rudder, bowsprit and ladders from
    the “Ship & harbour” catalogue snap onto the hull and move along when you rebuild it. The rail is a railing, the
    hull side below deck blocks light and sight, windows in it become gun ports. For airships there is the
    surroundings “Sky”.
  - **Castle kit** (catalogue group “Castle & fortress”): towers and bastions snap onto wall ends and replace the
    standard tower there; gatehouse and postern sit in the middle of a wall section and open it; half-round tower and
    machicolation sit on the enemy side, stairs to the wall walk on the courtyard side; drawbridge and barbican snap in
    front of a gate. Castle buildings – great hall (palas), chapel, barracks, stables, smithy, kitchen, armoury – lean
    against the inside of the wall and line up flush with each other. There is also a great keep with corner turrets.
    Hold Alt while moving a piece to place it freely. On overview maps small things (market stalls, carts, wells) are
    scaled down to the map scale automatically.
  - **Fields:** the terrain brush **Field** traces the outline of a field freehand. It becomes an open field of long,
    narrow strips (each with its own crop), slightly S-curved like a medieval ox plough, with furrows, a grassy headland
    and a soft edge into the meadow. Select a field to change its type (open field, grain, ploughed, meadow, fallow,
    vegetable beds, vineyard), strip direction and width, or give it a hedge, dry-stone wall or fence.
  - **Generate map** (select tool “Generate map …”, or “Generate map” for a new map): a complete map from a few
    settings, following the rules of real places and good battle maps. In the dialog, pick the kind of map at the top
    and its settings below. The generated map replaces the content (Ctrl+Z brings the old one back). Generating again
    gives another variant. The result is an ordinary map that can be edited freely. The name entered when the map was
    created is the default for “Map name” (cartouche of the travel map, name of the town). While playing, Improvise ›
    “Generate map” creates a new map without leaving play (see “Play by the script”).
    - **Regional or travel map:** a landscape for travel measured in days, at four scales – local area (30 miles,
      one hex = 1 mile), county (90 miles, 3 miles), realm (180 miles, 6 miles) and continent (720 miles, 24 miles =
      one day of travel) –, in colour, as ink on parchment or **illustrated** (rich green with wasteland and snow
      gradients, individually painted trees, large painted mountain groups, places as coloured picture symbols such as
      an elven city, a dwarven city in the mountain or an orc camp, names on banners, a dragon and a sea serpent). Also land form (inland with a great river, coast, bay,
      peninsula, islands, lake district), climate, settlement (heartland, frontier, wilderness), the share of forest
      and adventure sites, and the name. Rivers only flow downhill and merge, lakes have one outlet, mountains form
      ranges with passes; settlements grow at fords, confluences, coasts and passes, by rank and at realistic
      distances, linked by roads. Names are invented in the language of the interface. A compass rose, a scale bar
      (miles and km, with “1 day”) and a cartouche are included. In play a hex grid lies on top (see “Hex grid and
      travel”). The illustrated style has been reworked: warm meadow green, conifers drawn as flames and broadleaf
      trees as upright eggs with one dark outline, gnarled bare trees, mountains as large massifs with soft shadows,
      fields as small plots with fences and hay bales, ragged lake shores; houses have the same size everywhere
      (smaller places have fewer of them). Names are written in dark brown with a narrow parchment halo, natural
      features (forests, lakes, seas, mountains, heaths, rivers) in italics; names on water stay light. Banners sit
      above or below their place and use an old printing typeface, the bundled **IM Fell English SC** (SIL Open Font
      License, loaded from your own server, no internet needed). The **“Regarion”** template is redrawn in this style
      (mountain chains of large massifs, larger villages and hamlets, a veil of mist in the north). Illustrated maps
      applied with an older version show the new lettering and drawing in play only after “Apply map” again in the
      map builder.
      Since 0.65 the style is drawn in finer detail: every symbol with the same dark outline, light from the upper
      left and two or three tones – angular mountains with ridges, castle and towns in an oblique view, a dwarven gate
      in the rock, elven buildings, craters, ruins, arched bridges, a cliff with wrecks, field plots, firs, bare and
      snowy trees in several shapes; rivers and lakes grey-blue with light bank lines, the sea with a light shelf at
      the shore, mist in drifts in the north, banners as parchment scrolls with a torn end. All symbols are in the
      “Map” catalogue and can be placed by hand; with trees placed one by one instead of filled forests and
      colour zones for wasteland, heath and snow, an existing painted map can be rebuilt piece by piece and saved as
      a blueprint.
    - **Town or village** (overview map): size, site (plain, river, castle on a spur in a river bend), castle, grown
      or founded layout, number of long-distance roads, wealth and name. The generator follows how real medieval
      towns were laid out:
      - an irregular polygonal wall that follows the river; gates only where roads arrive;
      - the main street running gate to gate with bends, the market as a widening off the centre, the church one
        block away, lanes branching off as T and Y junctions;
      - dense houses at the market, gardens towards the wall, suburbs outside the gates, the castle at the strongest
        corner as part of the wall;
      - open fields divided into blocks of strips, forest at a distance.
    - **Town quarter** (battle map): market, craftsmen's quarter, wealthy quarter, slum, harbour or village green at
      street level. The main street bends, lanes join at an angle, houses stand slightly turned along the street with
      yards behind them. Houses you cannot enter show their roof – in play it blocks light and sight like a wall. One
      to four houses (shop, workshop, merchant's house, tenement, farmstead, warehouse, town hall) are furnished and
      have front, back and roof exits. The roofs also form an upper floor for chases, with planks across the lanes
      and ladders up. Also size, wealth, crowd, time of day and set pieces (church on the square, city wall with gate,
      river with quay and bridge, town hall, burnt-out plot, house under construction).
    - **Castle** (battle map with floors): curtain wall with corner towers, keep in the bailey, spur castle on a rock
      or concentric castle; on a plain with a moat, on a hill or by the water; garrisoned, besieged, abandoned or
      ruined. Massive walls with a wall-walk on the upper floor, a gatehouse with portcullises, murder holes and winch
      room, buildings against the wall, a keep entered on the first floor, cellars and a dungeon with an oubliette
      below. Set pieces: breach, feast hall with gallery, prison with oubliette and cells, stable fire, siege engine
      on a tower, water gate, escape tunnel, portcullis trap in the gate passage.
    - **Tower** (battle map with floors): wizard tower, watchtower, lighthouse, bell tower or tower windmill, round or
      square, with 3–5 floors, a cellar or dungeon below and its own layout on every floor. The spiral stair is in the
      same place on every floor, plus a second way up. Ruined if you like.
    - **Tavern or building:** country inn, town tavern, dockside tavern, dive, smithy, chapel, guard post or
      farmhouse, each with a real room programme, such as a taproom with a bar, kitchen, cellar, guest rooms, stable
      and yard. Also size, time of day, crowd (empty to full), wealth and surroundings.
    - **Ship** (battle map with decks as floors): rowing boat, river barge, longship, cog, caravel, carrack, galleon,
      galley or airship, modelled on real ships; crew (merchants, navy, pirates, nobility, smugglers); at sea,
      boarding (two ships side by side with planks and grappling hooks), at the pier, at anchor or as a wreck on a reef
      or beach. Set pieces such as a kraken, fire on board, broken mast, storm, brig, fight in the rigging or ghost
      ship.
    - **Dungeon:** temple, fortress, lair, vault, mine or ruler's hall. Rooms are furnished by their purpose, with
      chokepoints and secret doors. Settings: decay, inhabitants, layout (linear, branching, with loops, around a
      hall), water and up to three set pieces (chasm with a bridge, pillared hall, flooded wing, collapse, statue
      gallery, pit corridor, cistern, forge with a lava channel, portal, fighting pit). A kind of its own are the
      **sewers**: collectors with channel and walkways, manholes, grates, sluice gate, overflow weir, cistern and an
      outfall to the river, plus a thieves' hideout.
    - **Crypt or catacomb:** hall crypt, tomb axis with a false tomb, catacomb with burial niches, round tomb,
      mausoleum or ossuary. Also decay, inhabitants and set pieces such as a well-shaft trap, bone gallery, flooded
      crypt, light shaft or embalming hall.
    - **Cave:** branchwork along a stream, maze of fissures, great cavern with islands, lava tube, sea grotto or
      breakdown cave. Higher rock terraces are elevation levels. Also water, inhabitants and set pieces such as a
      natural bridge, crystal grotto, fungus forest, stalagmite forest, waterfall, sinkhole with daylight or worked
      hall. A kind of its own is the **Underdark**: a vast cavern with an abyss and bridges, several levels, fungus
      groves, a glowing lake and a settlement carved into the rock wall.
    - **Ruin:** temple, keep with a wall, abandoned village, stone circle or monastery. The generator first builds the
      intact structure and then lets it decay, set by a slider: corners stand longest, walls sink, rubble falls
      outwards, plants grow in.
    - **Outdoor encounter:** forest clearing, roadside ambush, river crossing, camp, swamp, mountain pass, graveyard
      (rows of graves, church, charnel house, mausoleum with a crypt below), army camp (Roman, with rampart and rows of
      tents), siege camp (in front of the besieged wall, with siege engines) or arena (stands, gates, cells, trapdoors
      with passages below; small as a fighting pit). Every map has two or three zones with cover, elevation, water and
      paths.

    Dark maps (dungeon, crypt, cave) and evening or night maps get suitable lighting when applied. If you set the
    lighting yourself afterwards, your setting is kept. With a language model set up, “Design map with AI …” uses
    the generators: the AI picks the kind of map and its settings, and the rules do the rest.
  - **Furnishing rooms:** select a room and choose a theme under “Furnish as” – taproom, kitchen, bedchamber,
    storeroom, smithy, library, chapel, guard room, crypt or prison cell. Fitting furniture is placed with its back to
    the wall, in the corners and in the middle (tables with stools or chairs); doors stay clear and whatever already
    stands in the room is worked around. “Re-roll” arranges it differently, “Dissolve” releases the furniture for
    editing.
  - **Names on the map:** the **Text** tool places names of places (bold lettering) and of quarters or regions
    (large, spaced). Names are not part of the map image: during play the game master clicks a name and shows or
    hides it for the players – so a place appears only once the party knows it.
  - **Several pieces at once:** a frame on free ground or Shift+click selects several items (on a tablet the
    “Multiple” switch). The selection can be dragged together, nudged with the arrow keys, duplicated, deleted and
    copied with Ctrl+C / Ctrl+V – into another map too. Rooms take their doors, interior walls and furniture along.
  - **Placing objects:** many objects come in several variants (bed linen, barrels, trees). The variant changes by
    itself with each placement; to keep one, click it under “Variant”. “Rotation when placing” sets each new piece
    slightly askew, in 90° steps or at any angle, and optionally mirrors it at random – so tables, crates and barrels
    do not look lined up. A tappable (i) explains the options; the same placement options are under Settings › This
    device › Map builder and apply to this browser.
  - **Storeys:** above the canvas, “+ Upper floor” adds a storey above the ground floor, “+” further ones on top (up
    to four); “+ Basement” builds downwards (up to three). On an upper floor you build rooms, walls, doors and
    furniture – a tower room, a gallery, an attic. Whatever is not built over below stays visible but darkened – the
    lower, the darker. A basement lies by itself in the rock: cellar, crypt or tunnels; the terrain brush paints cave
    floor there. A dashed outline shows where the storey above lies. Otherwise terrain belongs to the ground floor;
    an empty outermost storey disappears by itself.
    During play the map first shows the ground floor, uncovered. At the bottom of the game master's map view all
    storeys are offered: when the party takes the stairs, you bring in the next one – on the game table too. Each
    storey has its own doors, lights, names, fog and lighting (a cellar starts dark). **Tokens belong to a storey**
    and are only visible there: new tokens stand on the storey shown; in the inspector of a token (or of several
    selected ones) the “storey” choice moves them up or down.
  - **Building with AI** (only with a language model set up under Settings › Services): “Furnish with AI …” on a room takes
    a description in your own words (“alchemist's lab after an explosion”) and picks fitting furniture from the
    catalogue. “Design map with AI …” (or “Let the AI design it” for a new map) builds a whole draft from a
    description: rooms with doors and windows, furnishing, water, paths, groups of trees and place names. The AI only
    delivers the plan – it is built by the map builder's rules, and everything can be changed afterwards. Depending
    on the machine a draft takes one to three minutes.
  - **Fill:** drag out an area (circle or rectangle) – it fills itself with trees, bushes, rocks or a mix, but only on
    free ground (not in water, buildings, on paths or cliff edges). The density is adjustable, “Re-roll” distributes
    anew; afterwards every piece can be clicked and moved individually.
  - **Environment** at the top: meadow, desert (palms), tundra (conifers), magic forest, shire, town, dungeon, cave – ground, rock,
    water and trees change with it. Everything casts one shared, hard shadow in a single direction.
  - **Apply map** creates the map image (70 pixels per square, the grid fits right away) – the game table and the
    player display show it like any other map. The scene stays saved and can be edited again in the map builder at any
    time (“Edit in the map builder” on the map). Undo with Ctrl+Z. A newly built map gets the matching map type:
    regional map → travel/world map, overview map (e.g. town or village) → location map, otherwise battle map. If you
    changed the map type by hand, it stays; maps built earlier keep their map type. When leaving, the map builder only
    asks after real changes (“Apply” / “Don’t apply” – Esc leaves like “Don’t apply”, without a new map image). If the
    map has no map image at all, it asks about that explicitly (“Leave without map image” is possible; the map then
    stays with its scene and “Ready?” reports it).
  - **Roofs:** objects such as the roofs of closed houses block light and sight in play like a wall. On a rooftop
    level (upper floor) the same roofs can be walked on.
  - **Walls stop light:** on built maps light ends at the walls and falls through doors and windows. Fireplace,
    campfire, brazier, lantern, wall torch, candles, street lamp and other glowing things become light sources of the
    map (switch on in the map settings under Light › “Dynamic lighting”, where each light source can also be switched
    on and off on its own); your own lights are kept when you apply the map again. Dungeons and caves start with
    lighting switched on.
  - **Doors during play:** doors are not baked into the map image. A click by the game master on a door (tool
    “Select”) opens or closes it – on all displays. A closed door blocks light, an open one lets it out. In the panel
    on the right the door can be locked (lock symbol, game master only). The state is kept even when the map is
    changed in the map builder and applied again.
  - **Secret doors** look like wall on the game table; the game master sees them marked with a dashed outline. A
    click opens them: the passage appears and a piece of wall swings aside. After that the door counts as
    discovered – closed again, a fine seam stays visible in the wall (can be switched off on the right). Set them in
    the map builder with the door/window tool.
  - **Reveal room by room:** built maps know their rooms. The fog tool **Room** reveals the whole room you click in
    (walls and door frames included); with Shift it hides the room again. Doors, windows and interior walls separate
    rooms; outdoors keep using the brush or rectangle. With fog switched on, **opening a door** also reveals the rooms
    on both sides (switch off with “Doors reveal” – in the bar of the Room tool, where you can also toggle between
    revealing and hiding, and in the map settings under Fog).
  - **Lighting moods:** in the map settings under **Light** buttons switch between day, dusk, night and “Underground”. “Dark
    indoors only” keeps the outdoors bright and darkens only rooms and caves – for the cellar below the tavern or a
    cave mouth by day. Daylight then falls into the room through windows that face the outdoors and scatters there:
    the whole room gets brighter, most of all near the window. Which areas count
    as outdoors can be corrected: choose “Yard” in the Room tool and click the area (courtyard, garden) – useful
    above all for imported maps.
  - **Animated map:** on powerful displays (rendering “Smooth”, see “Rendering per device”, e.g. Orange Pi Zero 2W or
    a PC) the trees bend in the wind – the gusts travel across the map as a wave –, waves run to the shore
    and the water glitters, cloud shadows drift across the map and now and then a bird flies past. Weak devices (Pi
    Zero 2 W) show the same map without motion. Can be switched off per map with “Animated” – in the map builder or in
    the map settings under Atmosphere; both show and change the same value. Switching it off takes effect at once. If
    the map was applied without motion, the motion is only created the next time you “Apply map” in the map builder; a
    hint says so. The motion shows on the game table and the player display, not in the game master's view.
    Kiosk devices (single-board computers) get a lean version on the game table (expert setting “Animation and light
    effects”: Lean): fewer swaying crowns, no cloud shadows, torches without a flickering glow – in return the map runs
    several times smoother there. The kiosk's resolution has the biggest influence on the frame rate: on the Orange Pi
    Zero 2W the table view with tokens and fog reaches about 27 frames per second at 1080p, 38 at 1600 × 900 and 57 at
    720p (HDMI output under Settings › Displays & devices › Devices › Monitor).
    On the Orange Pi the kiosk shows at most 30 frames per second (Devices › Network and Wi-Fi › Frame rate, can be set
    to 60): that halves the work of the graphics chip, and the device stays a few degrees cooler.
    If a kiosk device gets too hot (from 87 °C), the animation pauses by itself until it has cooled down – the map
    then stands still, everything else keeps running. The device list shows the temperature and the heat protection.
- **Asset packs** (Settings › Asset packs): extra pieces for the map builder – furniture, buildings, plants,
  effects – as a ZIP file with `pack.json` and images (SVG, PNG, WebP), independent of app updates. Packs apply to all
  campaigns and can be switched on and off, updated and removed one by one; pieces of a missing pack show up as
  placeholders in the map builder. Single images are uploaded in the map builder (tool “Object” › “Own piece …”, pack
  “Own pieces”). A pack can also bring **map generators**: they appear in the “Generate map” dialog next to the
  built-in kinds. Because they contain program code, only admins may install such packs; the code runs sandboxed (its
  own Web Worker without network access, without access to the page or the login, 20-second time limit), and its
  result is checked before it is used. Packs are not part of the campaign backup. Building your own packs:
  [docs/asset-packs.md](asset-packs.md) (structure, every field, generator API, example pack “Smelter Town” in
  `examples/packs/huettenstadt`).
- **Building maps with a language model (MCP):** language models can read and build map-builder maps
  through the MCP interface at `/mcp` – rooms, walls, doors, furniture, terrain, generators and a schematic preview.
  Requires accounts; each person creates API keys under Settings › My account (shown once, revocable). A key can only
  read and build maps (no deleting, no other settings). The map image is still applied in the browser: open the map
  in the map builder and press “Apply map”. Setup and all tools: [docs/mcp.md](mcp.md).
- **Importing maps with walls:** files in the Universal VTT format (`.dd2vtt`, `.uvtt`, `.df2vtt`), as exported by
  many map makers and map packs, can be uploaded under “New map” like an image. The map image is extracted; grid,
  walls, doors and light sources come along. The game master opens and closes doors with a click, and the Room tool
  reveals enclosed rooms.
- **Hex grid and travel:** in the map settings under “Grid” you can choose a **hex grid** instead of squares (flat side
  or point up, cell size, offset, colour), on travel maps in miles per cell. Tokens snap to the cell centre. On travel maps the
  ruler measures the straight-line distance in miles and km with the travel time at normal pace, with the number of
  cells as an approximation. A travel map generated in the map builder brings its grid, terrain and places along
  when applied.
  - **Travel** (tool, key R, only on maps with a mile grid): set waypoints (Delete or Backspace removes the last one).
    Pace (fast 30, normal 24, slow 18 miles a day), the 2014 or 2024 rules and “Follow roads” apply **per map** and can
    be set before there is a route – in the tool's option bar (short form) or via its gear in the map settings under
    Travel. If you choose nothing for a map, it uses the **campaign's rules version** (Settings › Campaign › Rules &
    combat). Changing the values recalculates an existing route right away. With “Follow roads” each leg takes the
    fastest way across the terrain – along roads, over bridges and fords; forest, hills, mountains, swamp and snow slow
    you down. Distance, days and terrain per leg appear on the right; circles on the map mark the end of each day of
    travel. If you like, the game table and the player display show the route.
  - **Places:** clicking a settlement on a travel map offers “Generate town map”: the settlement generator builds the
    town from the place's settings (size, site, castle, roads, wealth). Afterwards “Open town map” leads there and
    “‹ Region …” back. Any place can also be linked to a map by hand.
- **Fog of war:** brush-based, rectangular or room by room, stored permanently across sessions; style and soft edge in
  the map settings.
- **Game table dimensions:** resolution, aspect ratio, diagonal or physical dimensions – one grid square on the game
  table is always exactly 1″ × 1″ (see “Setting the game table dimensions”).
- **Encounters:** place enemies/NPCs hidden in advance and reveal them with one tap.
- **Light:** static and flickering light sources, torches on tokens, ambient light.
- **Spells:** circle/sphere, cone, cube, line. By default an *effect*: it flashes briefly in the chosen colour on the
  table, the player display and the game master view (fireball wave, fanning cone, flaring cube; a line as projectile
  or beam) – six colours or your own. *Mark area* keeps it on the map with the affected squares highlighted (e.g. wall
  of fire); “Play effect” makes it flash again.
- **Creature index (NPCs and monsters):** creatures with a full 5e stat block, background and portrait. Import by copying and pasting a
  stat block (e.g. from D&D Beyond, German or English) or by searching freely licensed 5e data (SRD via open5e.com).
  While playing, place them directly as a token or add them to the initiative (d20 + DEX automatically).
- **NPC generator:** rolls name (matching the people), profession, appearance, personality, quirk, voice, ideal, bond,
  flaw, motivation and secret – each can be rerolled, with matching SRD stats. In play as an “improvised NPC” at the
  push of a button. Available in German and English.
- **Monster database:** search also with German names (“Eulenbär”, “roter Drache”), filter by type and challenge rating,
  preview of the stat block before importing.
- **Creature images:** when importing from the monster database, the image is taken over if Open5e has one (all monsters
  from “Tome of Beasts 2023”, only a few in the SRD). For NPCs and monsters there is a **portrait library** (70 images,
  sorted by people and gender) – the NPC generator suggests matching images from it, plus hand-drawn portraits; in the
  index via “Choose portrait”.
- **Encounter planner** (Creatures or Creatures & encounters → “New encounter” at the top of the list): put together
  enemies from the index (missing one? “From the database …” fetches it from the SRD data straight into the encounter)
  and set up the party with levels; the difficulty (trivial to deadly) is calculated following the Dungeon Master's Guide (XP × multiplier for the
  number of enemies, adjusted to the party size, against the party's XP thresholds), plus the XP reward. One click
  places the enemies hidden on the table map and adds them, together with the party, to the combat.
- **Combat manager** (5e rules, SRD): roll initiative (“Roll for enemies” rerolls all enemies and NPCs and writes
  every roll to the log), turns with automatic effects at the start/end of a turn
  (conditions with duration and saving throw, reaction, legendary actions, recharge 5–6, regeneration), damage with
  resistance/vulnerability/immunity and temporary HP, concentration checks, 0 HP with death saving throws and massive
  damage, roll attacks and damage right from the stat block and apply them to a target (with a hit check against AC),
  combat log. On the map HP bars above the token and condition markers; players see nothing, only a “bloodied” symbol
  (from 25 % or 50 %) or the bar, as you choose.
  - **Combat settings** are under Settings › Campaign › Rules & combat: what players see (enemy HP, when a token counts
    as “bloodied”, show conditions) and who rolls for the enemies (at the table: you roll yourself and enter the
    result; digital: the manager rolls attacks and damage). In the combat panel a summary line shows the choice (e.g.
    “Bloodied at 25% · Conditions hidden · Dice at the table”); **“Adjust …”** opens it as a sheet, even mid-combat.
  - **Combat log in your language:** the log and the prompts (death saving throw, concentration, saving throw) appear
    in the language of each view, even if a game master with another language triggered them. Conditions and damage
    types are called Blinded, Poisoned, Fire and so on in the English interface – in chips and pick lists too; in log
    sentences damage types are lower case (“takes 9 slashing damage”). Older log lines are translated where every part
    is known; otherwise they stay as they were.
- **Pause screen:** when the game master blacks out the table, it shows “Short break” with changing sayings or your own
  message (Settings › Campaign › Displays, where it can also be switched off). Available in German and English. On
  entry a die drops onto the map and a shock wave turns the table black; at the end it sinks into the table and a wave
  uncovers the map again.
- **Rendering per device:** *Smooth* (60 frames/s, the fog follows the brush directly while revealing and fades out
  softly) or *Economical* for weak devices (30 frames/s, fog in steps). *Automatic* (default): game table smooth, on
  kiosk devices depending on their hardware (Pi Zero 2 W/Pi 3 economical, Orange Pi and Pi 4/5 smooth); player display
  economical. It is set per device, for the game table and the player display:
  - for **this browser** under Settings › This device › “Rendering as a display” (e.g. a TV with a browser; applies
    the next time the game table or player display is opened),
  - for **kiosks and approved displays** in the device list › Rendering (admins only; collect your changes, then
    “Apply” – the display then reloads once by itself: a kiosk after about 5 s, a browser display at once).
  - **Expert settings** (expandable): animation and light effects (Automatic – lean on a kiosk game table, otherwise
    full –, Full, Lean), maximum frame rate of the map (Automatic, 30, 60, no limit) and drawing resolution (100, 75,
    50 %; fewer pixels relieve weak devices). For everyday use they replace the address parameters `?perf=low|high`,
    `?anim=lean`, `?maxfps=<number>` and `?scale=<factor>`, which keep working and take precedence – now on the player
    display too.
  - The first value that is set wins: address › device (device list) › this browser › older campaign default (game
    table only) › kiosk hardware (game table only) › default. Rendering used to be chosen per campaign; a value set that
    way remains the default for displays without their own rendering and is only shown as a note under Settings ›
    Campaign › Displays (“Older default of this campaign: …”).
- **LED strips (WLED):** any number of WLED controllers (ESP32/ESP8266), e.g. around the table and on the ceiling. Each
  strip either follows the game – combat glows red, blacking out calms it down, every map can have its own mood (map
  settings › Atmosphere: tavern, candlelight, campfire, forest, cave, night, thunderstorm, magic, underwater) – or always
  keeps the same mood, for example “reading light” for reading notes. Set up under Settings › Displays & devices › LED
  strips (WLED) (name, IP of the device, “Test connection”; with accounts admins only, game masters see a short view
  with the state there). Choose the mood of the following strips by hand on the Displays page or, while playing, in
  the bar below the map.
  The server must be able to reach the devices on the network (fixed IP recommended). The server computes the effects
  itself and streams them live via DDP (UDP port 4048, in WLED under Sync “Receive UDP realtime” – on by default);
  changes are crossfaded smoothly. If the stream does not arrive, each strip can be switched to “WLED effects”.
- **Everything about the map in one place:** the “Map” panel holds the notes, handouts and lore of the open map –
  editable right there, handouts on the player display with one tap –, plus “Map settings” (see “Map settings”).
- **Notes:** map notes, running session notes, campaign notepad, handwritten notepad.
- **Lore:** entries with categories, pinned or linked to maps/sessions – they appear in context.
- **Player display:** handouts, maps, lore entries or read-aloud texts with a smooth crossfade.
- **Tablet & pen:** touch-optimised, pinch zoom, pen pressure, palm rejection (fingers pan, the pen draws).
- **Several devices:** laptop or tablet alone – or both in parallel (layout “Companion”), everything in sync in real
  time.

## Start with Docker

Ready-made image from Docker Hub (`linux/amd64` and `linux/arm64`), straight from the published Compose file:

```bash
docker compose -f oci://docker.io/poldion/tabletop-forge-compose:latest up -d
```

Or with the `docker-compose.yml` from this repository:

```bash
docker compose up -d
```

Build from source yourself:

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

For **TrueNAS SCALE** there is a template for “Install via YAML” in
[`deploy/truenas/docker-compose.yml`](../deploy/truenas/docker-compose.yml) (data in the automatically created app
volume, optionally your own dataset).

Then open `http://<server-ip>:3000` in the browser. All data (campaigns, uploads, game table dimensions, accounts and
devices) is stored in the volume `forge-data` under `/data` (in the TrueNAS template `dnd-data` for compatibility
reasons). On the first start with an empty data folder an example campaign is created to try things out
(`DEMO_CAMPAIGN=en` for English, `0` turns it off).

**Updating from 0.63.0 or older:** behind a reverse proxy on another machine or in another container, set
`TRUST_PROXY` to its address first; if the server runs without an account under a domain name of its own, set
`ALLOWED_HOSTS` (see “Sign-in and access from the internet”). With accounts, only admins change the technical setup
(displays, devices, game table dimensions, kiosk updates, LED strips). Signed kiosk updates and the English kiosk setup
need the new kiosk image.

## Header, navigation and settings

### Header

The start page, the settings and all game master pages (prepare, play, map builder, rules) share the same header:

- **“Campaigns” logo** leads to the list of campaigns (on very narrow phones only the icon).
- Inside a campaign: the **Prepare/Play** mode (on a tablet between 801 and 1199 px only as an icon, the name is in the
  tooltip) and the **path** Campaign › Adventure › Session, while playing with the picker for the active session. Long
  names are shortened with “…”, the full name is in the tooltip. On a phone the path is a button with the name of the
  current level; it opens a picker sheet with all campaigns, the campaign, the adventures (+ New adventure …) and the
  sessions of the adventure – while playing “Active session (for all devices)” instead.
- **Magnifier** opens the search (also Ctrl+K or ⌘K, see “Search”). On a phone the game master header has no room for
  it; there “Search …” is at the top of the gear menu.
- **Displays** chip (inside a campaign) with two dots for the game table and the player display (green = connected).
  While the “Follow me” displays are held, the chip shows a padlock (on a phone instead of the screen icon); the
  tooltip names the campaign. A tap opens a quick menu (a sheet from the bottom on a phone); the game and the view stay
  open:
  - Game table: connected?, what it shows, black out/show, whole map, map on the game table
  - Player display: connected?, what it shows, empty, “Map from the game table”, map on the player display
  - **“Follow me” displays:** the “Hold displays” switch, “Currently showing: …” or “Held on: …”, “Bring here” while
    they are held on another campaign (the card then moves to the top), and the expandable “Follow me” links with QR
    codes (see “Sign-in and access”)
  - kiosk devices that are online, with “Reload”
  - links “Open game table” and “Open player display”
  - at the bottom “All displays” (Displays page) and “Set up …” (Settings › Displays & devices)
- **Rules code** (“Rules: 1234”) – only while the rules page for players is switched on.
- **Connection dot:** text (“offline”) only appears when something is wrong; on a phone it is a small dot on the gear.
- **Gear:** (with accounts) “Logged in as …” at the top, then Settings, My account, Manual (opens this manual on
  GitHub in a new tab, needs internet access) and Log out; without accounts “Set up login” replaces “My account” and
  “Log out”. The version is at the bottom.

Menus and sheets close with ×, Esc or a tap beside them. While a menu, a sheet or a dialog is open, keys only act
there: Delete and Backspace do not remove the selected token or a travel waypoint, letters do not switch tools, and
Esc only closes the sheet – the selected map tool stays. This also applies in the map builder.

**Confirmations and dialogs** appear in the style of the app, not as browser pop-ups: title at the top, “Cancel” on the
left, the main button on the right and named after the action (“Delete”, “Create”, “Rename”, “Apply” …), dangerous
actions with a red button. Esc cancels, Enter confirms. On a phone they appear as a sheet at the bottom with buttons of
equal width. If “Copy” finds no clipboard, a dialog shows the address selected for copying.

### Search

The **magnifier** in the header or **Ctrl+K** (Mac: ⌘K) opens the search – on the start page, the settings page, in
preparation, play and the map builder. Improvise › “Quick search” opens the same search.

- **Content:** maps, scenes (also by their read-aloud text), sessions, adventures, creatures (name, type, role),
  encounters, lore (title, category, text) and handouts. “Search in: This adventure | Whole campaign” sits above the
  field; a note names further hits in the whole campaign.
- **Settings**, in English and German regardless of the interface language – e.g. “fog”/“Nebel”, “wifi”/“WLAN”,
  “rules version”, “password” (only with accounts). Every hit shows where the setting lives (e.g. “Campaign › Rules &
  combat”). Map settings (grid, fog, light, atmosphere, travel) open for the open map or the one on the game table,
  right at the matching section; “Maps” leads to the list of maps.
- **While playing** every hit has its play actions: open a map, “To the table”, “To the scene”; “Show players” for a
  handout or lore entry; “Stats” for a creature; “Place hidden & fight” for an encounter; “Go to scene” (as a preview
  in the Flow panel) for a scene of the running session and “Play” for a session. Whatever you assign to a scene via “Whole campaign” then also belongs
  to the adventure.
- **In preparation** a hit leads to the matching page, a scene right to its place in the Flow.
- On the **start page and the settings page** the search finds campaigns and settings; campaign settings ask with
  buttons which campaign you mean.
- Use the arrow keys and Enter; Esc or a tap beside it closes. If a setting matches better than content, it comes
  first.

### Sidebar and phone

- The sidebar shows the pages of the current level (see “Levels instead of one long sidebar”). In the map builder
  “Maps” is highlighted and the sidebar is collapsed to icons (the name is in the tooltip). The addresses of the pages
  have not changed, bookmarks keep working.
- **Phone:** the bottom bar has at most five entries with full labels. On the campaign level: Overview · Adventures ·
  Party · Creatures · **More** (Lore, Library, Displays, Rules, Settings). On the adventure level all five pages are
  there (“Creatures” as the short form), in a session all three. The path button at the top takes you to the level
  above. Detail pages (map, lore, creature …) show “‹ Back to the list” above the content.
- The page can be zoomed with two fingers; on the map this still zooms only the map.
- **Tappable explanations (i):** what used to appear only on mouse hover has an (i) – for example the help for multiple
  selection above the map, the size in the “Section” menu and, in the map builder, “Animated”, “Table”, “Multiple”,
  “Change variant after each placement” and “Mirror at random”.

### Start page

- Every **campaign card** has “Open campaign”, the links “Game table” and “Player display” (new tab) and a **“…”** menu
  with “Settings” (the campaign's settings) and “Delete campaign …”. To delete, type the name into the “Campaign name”
  field; the red “Delete” button only becomes active when the name matches.
- The **“Still to set up”** card (without accounts and for admins; game masters do not see it) lists login, language
  model and game table dimensions. Without an account the login appears as a warning (“No login yet: anyone on your
  home network can read and change everything.”, on a phone the explanation is behind “More”). Finished items stay
  ticked off; language model and game table dimensions can be hidden per browser with “Hide”, the login cannot. The
  game table dimensions count as done once they differ from the defaults. When everything is done, the card
  disappears.
- On a phone the campaigns come before the “Create campaign” form; on a wide screen (from 1100 px) “Still to set up”
  and “Approve these devices?” (see “Kiosks from the time without an account”) stand side by side.

### Settings

All settings are on one page with sections. Reach it via gear › Settings, on the start page via the “…” of a campaign,
inside a campaign via the sidebar entry “Settings”, in the combat panel via “Adjust …” and on the Displays page via the
“Set up …” buttons; the search finds individual settings too (see “Search”). The sections are listed on the left; on a
phone they form a list with their contents and scope
that leads into a section (“‹ All settings” goes back). Each section says at the top what it applies to (“Applies to:
this browser only”, “your account …”, “this campaign”, “all campaigns · admins only”).

From inside a campaign – even mid-game – the settings open as a **sheet** over the current view. Closing it with ×,
Esc, a click beside the sheet or the back button returns exactly to where you were. From the start page they are a
page of their own (`/settings.html`); there the header stays at the top while scrolling.

| Section | Applies to | Contents |
| --- | --- | --- |
| **This device** | this browser only | Interface language · Play: layout while playing, compact toolbar (icons only), show the ruler to players by default · Rendering as a display (see “Rendering per device”) · Map builder: change variant after each placement, rotation when placing, mirror at random |
| **My account** (only with login) | your account | “Logged in as … (role)” · change password · “Follow me” links with QR code and “Hold displays” · Log out |
| **Campaign “…”** (only with a campaign chosen) | this campaign | **General:** name, pitch, contents (on the page also “Open campaign”) · **Displays:** language for game table & player display, units, pause screen and message when blacked out, a note on rendering (per device), a link to the game table dimensions · **Rules & combat:** rules version, shown to players (enemy HP, bloodied threshold, show conditions), dice for enemies · **BasaltNotes:** vault and campaign (only with BasaltNotes) · **Backup** · **Danger zone:** “Delete campaign …” |
| **Displays & devices** | all campaigns · admins only | Jump list to game table dimensions · Devices (kiosks and approved displays, with “Enter code”) · Kiosk updates · LED strips (WLED) |
| **Services** | all campaigns · admins only | Language model, image generator, BasaltNotes including the rulebook (see “AI services”); game masters only see what is active |
| **System** | all campaigns · admins only | Users & roles · Rules page for players · Login (without accounts: “Create first account”) · Version and server values |

- **Rights:** game masters see the admin sections with a padlock in the navigation, the note “Only admins change this
  section …” once at the top and only padlocks in the subsections (the explanation is in the tooltip). They can
  operate what game masters are allowed to (see “Roles”). Without accounts these sections say “Without login, anyone
  on your home network can change everything.”
- **Campaign values** apply on all devices and follow changes made on other devices right away – except in the field
  you are typing in.
- **Layout while playing** (map + side panel, map only, panel only, companion) applies to all campaigns on this
  device. The first time you open a campaign after the update, its previous choice is taken over. While playing you
  can also switch it with the “Layout” button below the map or under More in the panel tabs; the play view rebuilds
  at once. The address suffix `?layout=` (e.g. the link “Open the pure DM display (panel only)”) changes the layout of
  this device for all campaigns.
- **Rules version:** 2014 or 2024. Existing and new campaigns use 2014. The choice is the default for new travel
  routes; each map and route can be changed on its own (see “Hex grid and travel”).
- **Version and server values** (admins only, read-only): version and Node, port, data folder, upload and import
  limits, `TRUST_PROXY` (with a warning for a number or `true`), `ALLOWED_HOSTS` (with a note whether the check
  currently applies), `PUBLIC_URL` and whether the kiosk update key is set. No secrets are shown. The values can only be
  changed through the server's environment variables (then restart it).
- Changing the language reloads the page, and the sheet is closed afterwards. Changing services in the sheet of an open
  campaign shows a hint to reload the page – only then does the campaign use the changed services.
- If a section cannot be loaded, a red notice with the server's message and “Reload” appears.

### Displays

The **Displays** page (campaign sidebar) is for operating; setting up happens in Settings:

- **Game table:** connected?, what it shows, map on the table, black out/show again, whole map, zoom (1:1 = 1 square
  per inch), “Center on my view”, “Open game table”.
- **Player display:** connected?, what it shows, empty, text, show map, text for the player display, “Open player
  display”.
- **Follow me** with the “Hold displays” switch (see “Sign-in and access”) and **more DM devices** (“Open the DM view on
  another device”, “Open the pure DM display (panel only)”).
- **Kiosk devices** in short: what they show, “This campaign”, reload, restart browser and device; pending commands
  are shown in plain words (“Pending: Restart device”).
- **LED strips:** the mood at the table.

Addresses are shown in full on a line of their own, with open, copy and QR code below. The “Set up …”, “Pause screen …”
and “Game table dimensions …” buttons lead to the pause screen (Settings › Campaign › Displays), to the game table
dimensions, the device list and LED strips (Settings › Displays & devices) and to the layout of this device (Settings ›
This device).

### Devices (Settings › Displays & devices)

Kiosks and approved browser displays (e.g. a TV with a browser) are in **one “Devices” list**, sorted by name. A kiosk
that is also approved as a display appears only once (a kiosk with older software without a device key appears as a
browser display with “Kiosk ID …”). “Enter code” sits above the list (only with accounts). Without accounts only
kiosks appear – browser displays then show content without approval, and you set their rendering in that browser
under This device. The list updates live as soon as a display connects, shows something else or disconnects. Old
links (`#displays/kiosks`, `#displays/devices`) lead here.

For each device:

- **Head:** name (admins can change it), kind (Kiosk or Browser), “online” or “offline · … ago”.
- **Summary line:** what a browser display is showing right now (game table or player display, campaign, “follows
  <account>”), monitor (game table dimensions or its own) and rendering; below it an info line (for approvals
  “approved … by …”) and warnings about undervoltage, heat and updates. Messages from kiosks (e.g. “Update failed:
  Checksum of rootfs.img does not match – download damaged”) appear in the language of the interface.
- **Shows** (kiosks only): a fixed campaign or “follows <account>”, plus game table, player display or test pattern;
  “This campaign” assigns the open campaign.
- **Operate:** for a kiosk reload, restart browser, restart device and install update (admins only); for a browser
  display “Reload” while it is connected.
- **Sections** (one open at a time):
  - *Monitor:* switch “Game table dimensions (default) / Custom monitor data”. Custom monitor data use the same form as
    the game table dimensions (see “Setting the game table dimensions”), for a kiosk with the HDMI output in addition
    (on its own line, with a note on the Pi Zero). Going back to the default asks first. “Show/End test pattern”
    switches exactly this kiosk (game masters may do this too); on a browser display open the test pattern there with
    `/table.html?calibrate=1`.
  - *Rendering:* Smooth/Economical/Automatic and expert settings (see “Rendering per device”), with “Apply”.
  - *Network and Wi-Fi* (kiosks only): server address, host name, Wi-Fi country and Wi-Fi networks, browser on the
    device, graphics acceleration and frame rate; “Save & send”. Passwords are only transmitted, never shown again.
- **At the very bottom** (admins only, set apart in red): “Revoke approval” (the display has to be paired again; a
  kiosk stays in the list and shows its QR code again) and, for kiosks, “Remove from the list” (if it reports again,
  it reappears).

When an admin changes rendering or monitor data, the display reloads by itself: a kiosk within about 5 s, a browser
display at once (displays still open with an older version only after a manual reload). Game masters see all values in
locked fields and operate “Shows”, reload, restarts and the test pattern.

## Sign-in and access from the internet

Without an account the app is open to everyone on your home network: anyone can read and change everything – all
campaigns, the game table dimensions, kiosk devices with their Wi-Fi and updates. That is why the start page warns in
the “Still to set up” card and offers “Set up login” (on a phone the explanation is behind “More”), and the admin
sections of the settings (Displays & devices, Services, System) say: “Without login, anyone on your home network can
change everything.” In addition, without an account the server only answers under local names (see “Host names without
an account” below). As soon as the **first account** exists, the app is protected:

- **First account:** open `/login.html` (or gear › Set up login, or Settings › System › Login › “Create first
  account”) and enter the **setup code** printed in the server log at start (TrueNAS: app → Logs; alternatively fixed
  via the environment variable `SETUP_CODE`). That way nobody else can take over a freshly reachable server. The first
  account is an admin.
- **User management** under Settings › System › Users & roles: create accounts, role (*Admin* or *DM*, the game
  master), set a password, delete. Everyone changes their own password under gear › My account.
- **Roles – who may do what:**
  - *DM (game master):* prepare and run campaigns, back them up, import and duplicate them. Operate the displays: what
    the game table, the player display and kiosks show (campaign, “follows”, display type, also the test pattern and
    “This campaign”), reload (approved browser displays too), restart browser and device, “Hold displays” for their own
    account, choose the LED mood, show the rules code and QR code, “New code”.
  - *Admin:* additionally accounts, services (AI, BasaltNotes) and the technical setup: approve displays (QR code or
    “Enter code”), rename them and revoke their approval; set up devices (name, monitor data including the HDMI
    output, rendering, and for kiosks server address, host name, Wi-Fi, browser, graphics acceleration, frame rate) and
    remove kiosks from the list; upload, delete and install kiosk updates; game table dimensions; set up and test LED
    strips; switch the rules page for players on and off and set how often its code changes; view the version and
    server values.
  - Game masters see the values. Locked fields are dashed and dimmed, locked buttons carry a padlock with “… admins
    only”. The server checks the same rights itself. Without accounts everything stays open.
- **“Follow me” displays:** on the **Displays** page, under gear › My account and in the Displays quick menu there is a
  link each for the game table and the player display (open, copy, QR code) that always shows the campaign you
  currently have open in the DM view. Open another one and the displays switch along within a second; if none is open they show “Waiting for the DM …”. Kiosk devices can likewise
  be set to “follows <account>” instead of a fixed campaign. Every account has its own links; “Create new links”
  invalidates the old ones (kiosks pick up the new one automatically). Without accounts there is one shared link that
  follows the most recently opened campaign. A new device still has to be approved once via QR code. The assignment
  is stored in `/data/follow.json` (include it in backups).
  - **Hold displays:** the switch in the Displays quick menu (card “Follow me” displays), under My account and on the
    Displays page keeps the “Follow me” displays – including kiosks that follow the account – on the campaign they are
    showing; opening or clicking another campaign then no longer switches them. “Bring here” shows the displays in the
    campaign you have open now, and they stay held. Switching it off in the quick menu of a campaign brings them there
    at once; switched off under My account they change with the next campaign you open. The state applies to the
    account (without accounts to the shared link) on all devices and survives a restart; the Displays chip shows it
    with a padlock. If the held campaign is deleted, the next campaign opened applies again.
- **Displays (game table, player display, kiosk):** a device that is not approved shows a code and a QR code. An admin
  scans it with a phone, signs in, gives it a name and taps “Approve” – done (or enters the code under Settings ›
  Displays & devices › Devices › “Enter code”). If a game master scans the QR code, the page shows the code
  and asks them to get an admin. The display stays signed in until the approval is revoked there (it then switches
  back to the QR code immediately). Displays may only read what they need to show.
- **Kiosk Pi:** every device has its own secret device key. Once approved via QR code, it signs its browser in by itself
  after every restart; settings such as Wi-Fi passwords are only handed to an approved device with a matching key.
  **Important:** first update kiosks to the current kiosk software and *then* create the first account – older kiosk
  software does not know about sign-in and can no longer load updates afterwards. A very old kiosk that was paired via
  QR code without a device key has to be paired once more after the server update.
- **Kiosks from the time without an account:** without an account anyone on the network could register as a kiosk.
  Kiosks that checked in before the first account are therefore not approved automatically. After the account is
  created, the sign-in page asks once: **“Approve these devices?”** – each device with its name, “reported by the
  device: IP, host name”, “sent from <address>” and “last seen”; if the reported and the sending address differ, a
  warning appears. You can “Approve” each device, “Approve all”, “Keep all blocked” (after the first approval “Keep
  the others blocked”) or “Decide later” – then the start page asks admins again until the list is done. In the device
  list such devices say “Checked in before there was an account”, and admins have an “Approve” button there. An entry
  only applies to the device with the device key it had when the account was created; if another device checks in
  under the same ID, it needs the QR code. When a kiosk is approved via QR code or its approval is revoked, it drops off
  the list; after revoking it needs the QR code again. Kiosks that are not approved show their QR code as usual.

Sessions last 30 days (extended with use); passwords and sessions are only stored as hashes (`/data/auth.json`);
repeated failed attempts slow down sign-in and the guest code of the rules page – counted per sender address (behind a
reverse proxy see `TRUST_PROXY` below).

**Uploaded files:** HTML, SVG and XML files (handouts, attachments from BasaltNotes) open in an isolated view without
scripts – text, images and embedded styles work, buttons or animations driven by JavaScript do not. Files such as `.js`,
`.css` or `.wasm` are only downloaded, never opened in the browser. This way an uploaded file cannot run commands on
behalf of whoever views it.

**Running on the internet:** only with an account and behind a reverse proxy with **HTTPS** (e.g. Caddy, Nginx Proxy
Manager, Traefik or a Cloudflare tunnel) – without HTTPS the password and the sign-in cookie travel unencrypted.
WebSockets must be passed through. If the address in the QR code is wrong (the proxy does not pass on the host name),
set `PUBLIC_URL`, e.g. `https://dnd.example.com`. For importing large backups the proxy's upload limit has to fit as
well (e.g. `client_max_body_size` in nginx, see “Backup, import and templates”).

**`TRUST_PROXY` – important behind a reverse proxy:** the server only believes `X-Forwarded-For` and
`X-Forwarded-Proto` from a proxy you have entered. Without an entry only a proxy on the same machine (loopback) counts.
If the proxy runs on another machine or in another container, **enter its address**, e.g. `TRUST_PROXY=192.168.1.20`
(several separated by commas; subnets like `10.0.0.0/24` and `loopback` work too). Without a matching entry:

- All requests through the proxy count as one sender for the failed-attempt limit – failed attempts with one name lock
  that name for everyone coming through the proxy.
- HTTPS is not detected: no secure cookie, QR codes with `http://` (`PUBLIC_URL` helps with that as well).
- The server reports this once in its log: “Ignoring X-Forwarded-For/-Proto headers from <address> … Set
  TRUST_PROXY=<address> …” – the address named there is the proxy's. A proxy that runs as another container on the
  same host (e.g. another TrueNAS app) often arrives as the gateway of this app's Docker network (like `172.16.15.1`),
  not with its own IP – enter the address from the log.

Do not enter a number (like `1`) or `true`: that only counts proxy hops and therefore trusts anyone who reaches the
server port directly – they could fake a different sender address (getting around the limit) and HTTPS. In that case
the server warns at start. An invalid value no longer stops the server: it reports an error and then trusts loopback
only.

**Host names without an account (protection against DNS rebinding):** as long as no account exists, the server only
answers under local names, so that other websites cannot reach the open app through a redirected domain name:

- IP addresses, `localhost` and names without a dot (e.g. `nas`)
- names ending in `.lan`, `.local`, `.home.arpa`, `.internal`, `.localdomain` and `.localhost`
- the host name from `PUBLIC_URL` (also when given without `https://`)
- the entries in **`ALLOWED_HOSTS`**: a comma-separated list, e.g. `ALLOWED_HOSTS=dnd.example.org, *.example.net`.
  `*.domain` covers the domain itself and everything below it, `*` switches the check off. Copied addresses like
  `https://dnd.example.org/` or `dnd.example.org:443` count with their host name; anything that is not a host name is
  ignored and reported at start.

Other names get a short explanation (in the browser a small page in English or German) with the remedies: create an
account (recommended), `ALLOWED_HOSTS` or `PUBLIC_URL`. With an account the check no longer applies. Kiosk agents
(heartbeat, update download) are exempt; the display page of a kiosk that loads the server under a domain name of its
own without an account needs `ALLOWED_HOSTS`, though.

Example Caddy:

```
dnd.example.com {
    reverse_proxy 192.168.1.10:3000
}
```

If Caddy does not run on the same machine as the server, also set `TRUST_PROXY=<address of the Caddy machine>`.

## Language and units

The interface is available in English and German. Each device chooses its language itself (Settings › This device,
also on the sign-in page and on the rules page). Without a choice German applies if the browser lists German before
English, otherwise **English** – also for any other browser language (e.g. French or Spanish). Game table and player
display follow the campaign's **display language** (“Language for game table & player display” under Settings ›
Campaign › Displays). It is fixed per campaign: the displays do not switch when someone with a different language
opens the campaign. A campaign without a display language gets the language of the game master who opens it first,
with matching units. Older campaigns with the former choice “same as the DM” get the language last used entered
permanently on first load, and the units as they were shown so far. The combat log appears in the language of each
view (see “Combat manager”), and so do messages from kiosks. Server messages follow the browser language by the same
rule (other languages: English); tools that send no language get the original texts. The NPC generator, fun facts and
pause sayings exist in English and German. The language packs live in `public/i18n/` (the key is the German text).

Distances (ruler, area effects, light, grid size, stat blocks, conditions) are shown per campaign in **metric**
(1.5 m per square) or **imperial** (5 ft per square) – set under Settings › Campaign › Displays, independent of the
language. Values are
always stored in feet, so switching does not change any data.

## Backup, import and templates

Under **Settings › Campaign › Backup** (inside a campaign via the sidebar entry “Settings”, on the start page via the
campaign's “…”):

- **Download backup** downloads the campaign as **one ZIP file** with all content and files: adventures, sessions,
  maps, images, handouts, portraits and tokens, documents and the map builder scenes. The size is shown beforehand
  (“ZIP, 180 KB · 6 files”), the browser shows the progress. The file name is “<campaign name> YYYY-MM-DD.zip”. The file
  can also be opened with ordinary programs: `uploads/` holds the files, `campaign.json` the data, `scenes/` the map
  builder scenes and `manifest.json` details about the backup. Scaled-down preview images are left out on purpose; the
  server creates them again when needed.
- **Import campaign** (in the settings and on the start page next to “Create campaign”): choose a `.zip` or an older
  `.json` backup. An import **always creates a new campaign** and never overwrites anything; if the name already
  exists, the new one is called “Name (2)”. A progress bar runs while uploading, then “Unpacking and checking …”, and
  at the end a message with “Open”. Old JSON backups bring no files – the message says how many images and documents
  have to be uploaded again. Files of an unknown kind (e.g. `.exe`, `.html`) are skipped and listed; the settings point
  this out before you download. Damaged or manipulated backups are rejected with a message; `campaign.json` may be at
  most 64 MB and contain at most 2 million values. The server checks large files in the background and stays usable
  meanwhile.
- **Duplicate as template …** opens a dialog with a name (suggestion “<name> (template)”) and the switch **“With game
  state”**:
  - *Without game state:* sessions count as unplayed (without live notes, play notes of the scenes and recap), combat
    and revealed fog are reset, game table and player display show nothing, the party is empty. Carried-over scenes
    exist only once – in the session they were last carried into, with the latest planning and without the carry-over
    marks. Adventures, sessions with scenes, maps (with tokens, doors, light), creatures, encounters, lore, handouts,
    notepad and all files come along.
  - *With game state:* a complete copy (“<name> (copy)”).

All game masters and admins may back up, import and duplicate; displays never. At most two imports or copies run at
the same time.

**Deleting a campaign:** under Settings › Campaign › Danger zone or in the “…” menu of the campaign card on the start
page. As a safeguard you type the campaign's name; only then does the red “Delete” button become active. Deleting
applies to all devices and cannot be undone – download a backup first.

**Operation:** the environment variable `MAX_IMPORT_MB` limits uploaded backups (without a value 4096 MB, or
`MAX_UPLOAD_MB` if that is larger); unpacked, a backup may be at most twice that size. Behind a reverse proxy its upload
limit has to fit as well (e.g. `client_max_body_size` in nginx). Uploads may take up to two hours. Working files sit
briefly under `DATA_DIR/tmp` and are removed automatically.

## AI services (optional)

Under **Settings › Services** (admins only) you can enter a language model, an image generator and BasaltNotes; game
masters only see what is active there. Whatever is not active there appears nowhere in the interface. A campaign that
is currently open uses changed services after reloading the page.

- **Language model** – any OpenAI-compatible interface (`/v1/chat/completions`), e.g. an Ollama proxy, Ollama itself or a
  cloud service. Address, model (selectable via “Test connection”) and optionally a key. Adds an **AI** button to the
  notes of sessions and maps, to lore entries and to the background of creatures: write out, read-aloud text, ideas,
  bullet points, flesh out an NPC or your own instruction. The suggestion can be edited before taking it over, then
  replace or append.
- **Image generator** – choose a provider: a **public service** with an OpenAI-compatible interface
  (`/v1/images/generations`, `/v1/images/edits` for "token from image") needs no AI of your own – enter the address (e.g.
  `https://api.openai.com`), key and model; each image costs money there and your descriptions are sent to that service.
  Or your own image app (ComfyUI) via its API (`/api/v1/workflows`, `/api/v1/generate`, `/api/v1/jobs`)
  with a key created there (`ig_…`). Adds **AI image** to creatures (token/portrait, also “token from image” from the
  existing portrait) and **create image with AI** to the handouts. The matching workflow is preselected (token,
  illustration). Maps are no longer made with the image generator but in the map builder (“Build your own map”, which
  can also use the language model). Generation runs in the background; finished
  images end up as a file in the campaign (with workflow and prompt), even if the dialog was closed before.

**Random encounter** (Creatures or Creatures & encounters → “Random encounter”, while playing Improvise › “Random
encounter (AI)”; needs the language model – without AI there is Improvise › “Random encounter (roll)”): choose
location, type (combat, NPCs, obstacle) and difficulty – the AI drafts the scene, read-aloud text, enemies from the SRD (preferably from your own
index), NPCs, tactics, twist and loot. The enemies always fit the party: challenge ratings are derived from the level
and size of the party, then the number is brought to the chosen difficulty following the rules of the Dungeon Master's
Guide (with related enemies if needed, e.g. a hobgoblin to goblins; rather a little easier than too hard). With the
image generator a scene image is created in the background; it is attached to the encounter and the active session.

Addresses and keys are stored in `data/ai.json` on the server; the interface never sees the keys.
A stored key belongs to its address: if you change the address of a service, enter the key again (otherwise it is
dropped). “Test connection” also sends the stored key only to the stored address. This way a key cannot be redirected
to someone else's server.

## Party and BasaltNotes

Under **Party** (preparation) you find the player characters of the campaign: name, player, people, class, level, HP,
AC, passive Perception, portrait (upload, from the handouts or via AI) and background. Level and number count for the
difficulty of encounters and random encounters, HP and AC for combat.

**Party today (absent players):** If someone misses a game night (ill or similar), don't remove them from the party –
just mark them absent for this session with the **“Party today 4/5”** button in the scene bar while playing, in the
header of the session preparation, on “Ready?” and in the wrap-up (one checkbox per player, “Everyone's here” resets).
Absent players don't count for the difficulty of encounters, random encounters and AI suggestions, aren't added to
initiative when combat starts, and their token (token with their name or their token image) is hidden on the game
table and the player display – including any light attached to it; on the game master's map it is shown faded. XP:
total XP ÷ players present, and **everyone** gets that share, absent players too, so the party stays at the same
level. The absence belongs to the session (`absentIds`); the next session starts with everyone again.

**BasaltNotes** (optional, under Settings › Services: address, API token with read access, vault): characters can be
taken over from the BasaltNotes campaign or linked one by one. The background is then shown from the character note
(links open BasaltNotes, editing happens there), images of the note can be used as a portrait. Each campaign chooses
its vault and BasaltNotes campaign under Settings › Campaign › BasaltNotes (without a choice, the default vault from
the services or the campaign with the same name); linked characters remember their vault. The default vault may stay
empty – then every campaign picks its own vault, and a campaign without one says so. If no character in the vault
carries the chosen campaign (e.g. one vault per group with uploaded character sheets and no campaign assignment), the
picker offers the vault's characters without a campaign. Uploaded sheets appear without the file suffix
(“Mira_Charakterbogen_komplett” → “Mira”); the link to the original file opens it through the server.
Character sheets from BasaltNotes (0.33 and later, template with sections such as “Kampfwerte”) also provide **armor
class, hit points (maximum) and passive Perception** – when taking characters over from BasaltNotes and via “Use
details”; values the sheet does not state clearly stay empty. Background, alignment and status of the sheet appear above
the note's text. The token is stored in `data/basalt.json` and never reaches the
interface; images are passed through the server. As with the AI services, the token only applies to the stored
address: after changing the address, enter it again.

### Rules (rulebook from BasaltNotes)

If the game rules (spells, conditions, rules chapters …) are kept as a separate vault in BasaltNotes, enter it under
**Settings › Services › BasaltNotes › Rulebook vault**. Then there is a **Rules** tab – as a page on the campaign level and as a
panel while playing:

- **Search:** full-text search in the rulebook with snippets. A hit opens the rule text right in the tab; references to
  other rules stay in the tab, ↗ opens the note in BasaltNotes.
- **Ask the AI:** only if the AI chat is switched on in BasaltNotes under *Settings → Features*. Ask a question (“How does
  the spell Wall of Fire work and how do I use it?”), BasaltNotes picks the matching entries and the language model
  explains them. Each answer lists its sources for further reading; follow-up questions refer to the previous topic,
  **New** starts a new conversation.

Without a rulebook vault the tab does not appear. The token only needs read access to this vault.

**Rules page for players:** players open `…/regeln` on their phone and enter a four-digit code. They can then search
the rulebook, read rules and ask the AI rules questions – nothing else in the app. The rules page is switched on under
Settings › System › Rules page for players (switch “Rules page open”); the QR code, the address, **New code** and how
often the code changes (daily at 5 am, weekly on Mondays at 5 am, or only manually) are there too. While it is on, the
header shows the code (“Rules: 1234”); a click on it opens the same management. With accounts only admins change the
switch and the rotation; the code, QR code and “New code” are available to every game master. With every new code
everyone has to enter it again, so nobody who has left the table keeps access. Wrong codes are throttled like passwords, and each
guest can ask at most 20 questions per 10 minutes. Signed-in game masters need no code on the page. The time of the
change follows the server's time zone (`TZ`).

## Kiosk device for the game table (Raspberry Pi)

[`kiosk/`](../kiosk/README.en.md) contains a read-only Raspberry Pi image (e.g. Pi Zero 2 W) that starts the game table
directly. Campaign and display type, monitor, rendering, Wi-Fi and server address are set under **Settings › Displays
& devices › Devices** (see “Devices”). What a kiosk shows, “This campaign”, reload and the restarts are also available
in short on the **Displays** page, “Reload” also in the Displays quick menu (with accounts: operating by every game
master, setting up the device by admins only). The kiosk software is English with a German translation: the setup page
on the phone (hotspot) follows the phone's language, the start page and setup instructions on the TV follow the
device's language; without German, English applies. This needs the kiosk image of this version, as do signed updates
(see below).

**Kiosk updates** (Buildroot images with two system slots) are uploaded by an admin under **Settings › Displays &
devices › Kiosk updates** and installed at the device; game masters see the package list and “update available”. Up to three
packages are kept. An older package can be uploaded at any time, e.g. as a way back if a new one runs badly; it is kept,
and the oldest of the others is removed. The server rejects packages the device would reject as well (other board,
duplicate entries, `manifest.json` not first, missing or incomplete system parts).

**Signed updates:** if the kiosk image is built with an update key (see the
[kiosk README](../kiosk/README.en.md#updates-over-the-network-buildroot)), the device only installs packages signed with
that key. It rejects a planted or modified package before writing anything to the card, and the device card names the
reason (e.g. “Update failed: the update package is not signed – this device only installs signed updates”). Older
images without a key still accept unsigned packages; an update to an image built with a key brings the key along, and
from then on the check applies. Every package in the list carries a mark: “✓ signed” (checked by the server),
“signed”, “not signed” or “Invalid signature”. A device is only offered updates it will install; if a newer package is
not offered for that reason, the device card says “Update X is not offered: …” with the reason.

Optionally, with **`KIOSK_UPDATE_PUBKEY`** the server only accepts validly signed packages: the public key as the line
from the `.pub` file (Base64), as PEM text or as the path to the `.pub` file. Unsigned packages uploaded earlier then
count as unconfirmed and are no longer offered to any device, not even to old devices without a key. If the value is
invalid, the server accepts no packages at all and reports this in its log at start.

## Start without Docker

```bash
npm install
npm start
```

Environment variables (also apply to Docker):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | server port |
| `DATA_DIR` | `./data` | data folder |
| `MAX_UPLOAD_MB` | `200` | largest upload |
| `MAX_IMPORT_MB` | `4096` (or `MAX_UPLOAD_MB` if larger) | largest backup to import, see “Backup, import and templates” |
| `SETUP_CODE` | random, printed in the log | fixed setup code for the first account |
| `TRUST_PROXY` | `loopback` | address(es) of the reverse proxy, see “Sign-in and access from the internet” |
| `PUBLIC_URL` | – | public address for QR codes behind a reverse proxy; its host name is also accepted without an account |
| `ALLOWED_HOSTS` | – | further host names without an account (comma-separated, `*.domain`, `*` = all) |
| `KIOSK_UPDATE_PUBKEY` | – | public update key: only accept kiosk updates signed with it (line from the `.pub` file, PEM text or path) |
| `DEMO_CAMPAIGN` | `1` | example campaign on the first start with an empty data folder (`en` = English, `0` = none) |
| `TZ` | system time zone | time zone, e.g. `Europe/Berlin` – sets the time at which the code of the rules page changes |

Behind a reverse proxy set `TRUST_PROXY`; without an account under a domain name of your own, set `ALLOWED_HOSTS` (or
`PUBLIC_URL`). Admins see the current values (without secrets) under Settings › System › Version and server values.

## Setting up devices

| Device / page | Address |
| --- | --- |
| Game master incl. preparation (laptop/tablet) | `/dm.html?c=<campaign>` |
| Game master display only (panel only, e.g. second tablet) | `/dm.html?c=<campaign>&layout=panel` – changes the layout of this device for all campaigns |
| Game table (TV lying flat) | `/table.html?c=<campaign>` – optionally `&name=Table` as a label |
| Player display | `/player.html?c=<campaign>` |
| Game table and player display that follow the game master | “Follow me” links on the Displays page, in the Displays quick menu or under gear › My account |
| Settings | `/settings.html#overview`; sections `#device` (rendering as a display: `#device/display`), `#account`, `#campaign/<campaign>`, `#displays` (device list: `#displays/devices`), `#services`, `#system` |
| Game table dimensions | `/settings.html#displays/table` (also `/settings.html` without a section) – test pattern at `/table.html?calibrate=1` |
| Rules page for players | `/regeln` |

Game table and player display also understand the expert values `?perf=low|high`, `?anim=lean`, `?maxfps=<number>`
(0 = no limit) and `?scale=<factor>` (e.g. `0.75`); they take precedence over all settings (see “Rendering per
device”).

**Old addresses** redirect: `/ai.html` to Settings › Services; `/users.html` to Users & roles (admins), My account (DM)
or Login (without accounts); `dm.html#campaign` opens the campaign settings as a sheet; `dm.html#material/<session>`
opens the session's Flow at its material; `#displays/kiosks` leads to the device list.

Every connected game table reports the area it actually shows; the game master view shows a labelled frame for each,
e.g. “Game table · 47 × 26 squares” (several tables: “Game table 2 · …”, with a label from `&name=`: “Game table:
<name> · …”; on a phone shortened at the bottom edge of the frame). If the frame says “calculated”, no game table is
connected. Move and resize the area with the “Table frame” tool.

**For technicians and scripts:** a kiosk's rendering is stored in `kiosks.json` (`render`), that of an approved display
including its custom monitor data in `auth.json` (`devices[].render`, `devices[].monitor`), that of this browser in the
localStorage key `display:render`, and the “Hold displays” state in `follow.json`. Interfaces: `GET /api/devices/me`
(own setup of a paired display), `PUT /api/devices/<id>/setup` with `{ render, monitor }` and `render` on
`PUT /api/kiosks/<id>` (admins only), `POST /api/devices/<id>/reload` (all game masters), `POST /api/follow/hold` with
`{ held, campaignId? }` (signed-in people or open mode; never displays). For checking, game table and player display set
the attributes `data-perf` and `data-anim` on `<body>`.

The links are also on the start page for each campaign. On the displays choose “Full screen” once (the button appears
when the mouse moves).

### Setting the game table dimensions

The game table dimensions are the default for all tables and displays without custom monitor data. The same form –
screen (resolution, aspect ratio, rotation), physical size (diagonal or width/height of the picture area), grid,
summary and “Fine correction by measuring” – is used for a device's custom monitor data too (see “Devices”; for a
kiosk with the HDMI output in addition).

1. Under **Settings › Displays & devices › Game table dimensions** enter resolution, aspect ratio and diagonal (or
   width/height of the picture area).
2. Use “Open test pattern on the game table” to show the test pattern on the game table and measure the 10-square
   line (target: 25.4 cm). For a kiosk with custom monitor data, “Show test pattern” in the device list switches
   exactly that device.
3. Enter the measured value under “Fine correction by measuring”, choose “Apply correction” and save – the correction
   factor applies at once.

Values that make no sense (also text, empty fields or a wrong rotation) are rejected when saving: the field is marked
red and scrolled into view, and the message appears right below it in the language of the view, e.g. “Diagonal: please
enter 5 to 300 inches.” With accounts only admins change the game table dimensions; game masters see the values in
locked fields (the lock notice is at the top of Displays & devices).

### Keyboard shortcuts in the map view

`V` select · `T` table frame · `F` reveal fog · `H` hide fog · `K` token · `L` light · `A` spell area ·
`D` draw · `E` eraser · `M` measure · `P` ping · `R` travel (travel maps only) · `Del` delete selection (when
travelling: last waypoint; tokens after a confirmation) · `Esc` cancel · `Ctrl+K` or `⌘K` search (on every page with
the header; it overrides the browser's shortcut there)

While a dialog, a menu or the settings or map settings sheet is open, keys go there and not to the map.

## Development

```bash
npm run dev   # server with automatic restart
npm test      # unit tests
```

Structure: `server/` (Express, Socket.IO, JSON persistence per campaign), `shared/` (state operations and calibration,
used by server and browser), `public/` (interface without a build step).

## Image credits

The portraits in `public/portraits/orchidrabbit/` come from “Fantasy Character Portraits vol.1” by
**orchidrabbit (remy ripple)**, <https://orchidrabbit.itch.io/portraitsvol1>, licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The images are unchanged (only renamed).
