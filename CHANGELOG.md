# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [0.71.0] – 2026-12-19

### Added

- **MCP interface for maps.** Language models and other tools can build maps through `/mcp` (Model Context Protocol,
  Streamable HTTP) without using the interface: list campaigns and maps, search the piece catalogue (including asset
  packs), create maps, read and edit the map builder plan (rooms, walls, doors, pieces, furnishing, paths, water,
  labels, floors – atomic, with precise errors), get a schematic preview image and run the built-in generators. The
  finished map image is still baked in the map builder (“Apply map”). See `docs/mcp.md`.
- **API keys.** Settings › My account creates named API keys (shown once, revocable) for the MCP interface. A key only
  opens `/mcp`, works for all campaigns of the account and cannot delete maps or campaigns or reach accounts,
  settings, packs or backups. Wrong keys are rate-limited; without accounts the interface is off.

## [0.70.0] – 2026-12-18

### Added

- **Asset packs.** Install map builder pieces as ZIP packs (pack.json + SVG/PNG/WebP) under Settings › Asset packs –
  independent of app releases, for all campaigns, each pack can be switched on or off, updated or removed. Pieces
  describe their name (English/German), category, tags, size (optionally freely scalable), variants, layer, shadow
  height, sight blocking, wall mounting, light and animation (sway, glow, spin, bob, smoke or an own animated
  WebP/PNG). Packs are validated with precise error messages; SVGs are sanitised. Missing packs show placeholders in
  the map builder; baked maps stay unchanged.
- **Own pieces.** “Own piece …” in the map builder catalogue uploads a single image as a piece.
- **Generator packs.** Packs can add new map types to “Generate map …”. Generator code can only be installed by
  admins and runs in a locked-down web worker (no network, no page or login access, time limit); its result is
  validated before it reaches the map builder.
- **Guide and example.** `docs/asset-packs.md` describes the pack format and generator API in full; an example pack
  “Smelting town” with a “Smiths' quarter” generator is in `examples/packs/huettenstadt/`.

### Security

- Pack uploads are limited (size, entries, 100 packs / 1 GB in total); packs installed by an admin or containing
  generators can only be changed by admins.

## [0.69.2] – 2026-12-18

### Added

- New map builder pieces for smelting towns: blast furnace (with glowing light), casting bed (cold or glowing – only
  the glowing one gives light), slag heap, toll barrier and a wanted-poster board.

## [0.69.1] – 2026-12-16

### Fixed

- **Language model requests no longer run into the time limit with reasoning models.** Tabletop Forge now sends
  `reasoning_effort: "none"` by default (adjustable under Settings › Services › Language model: off, low, medium,
  high or not sent). If a server rejects the parameter, the request is repeated once without it.
- Long prompts (e.g. the AI map plan) were cut to 20,000 characters per message, so the rules and final instructions
  never reached the model; the limit is now 60,000.

## [0.69.0] – 2026-12-15

### Added

- **Who's playing tonight.** A player can be marked absent for a single session (“Group today 3/4” in the play bar,
  the session preparation, “Ready?” and the wrap-up) without removing them from the campaign. Absent players don't
  count for encounter difficulty, rolling, AI suggestions or combat; their tokens are hidden on the table and the
  player display (faded for the game master). XP: everyone, including absent players, gets the share of a present
  player so the group stays on the same level. The next session starts with everyone present again.

## [0.68.0] – 2026-12-15

### Added

- **Rotate before placing with the mouse wheel.** In the map builder, Shift + mouse wheel rotates the piece at the cursor
  (and a selected piece) by 15° per notch; R still works.
- **Encounters straight from the scene.** “New encounter” and “Roll …” in the scene editor create the encounter and
  assign it to the scene (with its floor); monsters can be picked from the SRD database and are imported on the fly.

### Changed

- **Preview vs. begin.** Clicking a scene tab during play only previews it – the table stays as it is, no flight
  prompt. A banner offers “Begin scene” and “Back to running scene”; “Done & next” begins the next scene directly.
- **Played scenes are marked done.** Beginning another scene marks the previously begun one as done; ending a session
  shows played and open scenes separately and only carries over scenes that were never begun. A fight also begins its
  scene.
- **Encounters without a map** ask which map to use (or combat without tokens); a running encounter offers “To combat”
  instead of placing enemies twice. “Ready?” warns about encounters without a map.
- The map builder keeps the scroll position of the object list when placing, switching tools, undoing or selecting.
- Phones in landscape get the phone layout with “More”; map tools on phones are a horizontal bar with an overflow.
- Smaller polish: numbered enemies stay distinguishable in the initiative list, turn toasts replace each other,
  “Preview” shows the scene's time of day, the scene map is offered for the player display, the status “On the table”
  is a badge, “Improvise” appears in one place.

### Fixed

- Changes made during a short connection loss were silently lost; they are now kept and sent after reconnecting.
- The failed-login list could grow without limit with very long user names; it is now bounded.
- The LED mood followed whichever campaign was edited last instead of the one on the table.
- Settings files for BasaltNotes, AI and LED strips are now written atomically.
- “null” appeared as text in new encounters; the monster import took the preselected entry instead of the search hit.

## [0.67.1] – 2026-12-12

### Fixed

- The time of day and light of a scene now also apply on the play table and the player display, not only in the game
  master's view.

## [0.67.0] – 2026-12-12

### Added

- **Scene setup.** Every scene can now be set up completely while preparing: floor, time of day or brightness, LED
  mood, table view and what the player display shows – an overview map such as the world map with a chosen section
  and fog of war, a handout, a blank screen or no change. Light and time of day apply to that scene only; the same map
  can be day in one scene and night in another. Fog of war stays shared per map.
- **Preview.** “Preview” in the scene setup shows the table and the player display of a scene without touching the
  running game.
- **Player display section.** The player display can show a section of a map with fog of war, e.g. to show the party
  where they are on the world map.
- **Several encounters per scene, one per floor.** When the game master switches the floor, a prepared encounter for
  that floor is offered (never started automatically).

### Changed

- **Activating a scene loads everything.** “Begin scene” and every scene change during play put the map and floor on
  the table and apply light, LED mood and the player display.
- **Changing scenes during a fight** asks first; confirming ends the fight as a flight (logged as such, enemies stay on
  the map with their hit points). Encounters the party fled from give no XP in the wrap-up.
- **Only the scene's maps during play.** The map strip shows the maps of the active scene; other maps are reached via an
  improvised scene, also from the search.
- The panel tabs during play are now Flow · Combat · Creatures · Map; Notes moved to “More”.

## [0.66.0] – 2026-12-12

### Changed

- **Starting a scene shows its handout.** “Begin scene” now puts the scene's first handout on the player display right
  away, in addition to putting the map on the table. Scenes without a map but with a handout also get the “Begin scene”
  button.

## [0.65.1] – 2026-12-11

### Fixed

- Map builder: picking an object in the catalogue no longer scrolls the list back to the top. The list stays where it
  is, and “Recently used” is updated right away.

## [0.65.0] – 2026-12-10

### Changed

- **Illustrated travel maps are drawn in finer detail.** Every symbol now has the same dark outline, light from the
  upper left and two or three tones: angular mountains with ridges and hatched flanks, the castle and towns in an
  oblique view, a dwarven gate cut into the rock, elven buildings, craters, ruins, arched bridges, banners as parchment
  scrolls with a torn end. Meadow, wasteland, heath and snow are painted with soft transitions; rivers and lakes are
  grey-blue with light bank lines, the sea has a light shelf along the shore and the mist in the north drifts out over
  the land. The “Regarion” template benefits from the new drawings.

### Added

- New symbols for illustrated travel maps in the map builder's “Map” catalogue: fir, bare tree and shrub, snowy tree,
  cliff, field plot, high peak, and more variants of trees, mountains, castles, towns, camps, wrecks and bridges. Trees
  can be placed one by one instead of as filled forests, so an existing painted map can be rebuilt piece by piece and
  kept as a blueprint (“Save blueprint” / “Load blueprint”).
- Names on travel maps can have an exact size (used by banners of different sizes).

## [0.64.3] – 2026-12-09

### Added

- **Character sheets from BasaltNotes 0.33+:** taking characters over from BasaltNotes (and “Use details”) now also
  fills armor class, hit points (maximum) and passive Perception from the sheet's combat values, whatever table form
  the sheet uses; unclear values stay empty. Background, alignment and status of the sheet are shown above the note.
  Campaigns linked as `[[Campaign]]` (the new campaign property) work as before.

## [0.64.2] – 2026-12-09

### Added

- **BasaltNotes without a default vault:** the default vault under Settings › Services may stay empty (“no default”).
  Every campaign then picks its own vault under Settings › Campaign › BasaltNotes; a campaign without one says so
  instead of showing an error.

### Fixed

- **BasaltNotes characters from uploaded character sheets** (e.g. PDF) that are not assigned to a campaign: if no
  character in the vault carries the campaign, the character picker offers the vault's characters without a campaign
  (useful with one vault per group). Uploaded sheets are named without their file suffix
  (“Mira_Charakterbogen_komplett” → “Mira”), and links to attachments in a note – such as the original PDF – now open
  through the server instead of leading nowhere.
- Kiosk image build: the Armbian kernel is pinned to 6.18.64 (newer 6.18 releases already contain some of the pinned
  Armbian patches and stopped the build), locally built kernel packages are accepted, Python caches no longer end up
  in the image, and building on a Linux machine instead of WSL is documented.

## [0.64.1] – 2026-12-09

### Changed

- **“Play” is the main button of a session** (gold); “Ready?” stays next to it for the check before the evening.
- All server log messages are in English, including the start message and the setup code for the first account.
- The TrueNAS template (`deploy/truenas/docker-compose.yml`) is in English, follows `latest` and explains that a
  reverse proxy running as another app usually arrives as the gateway of the app's Docker network (e.g.
  `172.16.15.1`) – that is the address for `TRUST_PROXY`. The manual says the same.

### Fixed

- The game master view no longer shows an empty page while it connects: after a moment it says “Connecting to the
  server …”, after 10 seconds it offers “Reload”. If the WebSocket connection hangs instead of failing (e.g. because
  of security software or a proxy on the computer), the page reconnects over HTTP after 4 seconds instead of waiting
  up to 20 seconds.

## [0.64.0] – 2026-12-08

> **Before you update**
>
> - **Behind a reverse proxy: set `TRUST_PROXY`.** The server now only trusts `X-Forwarded-For`/`-Proto` from a proxy
>   you name; without a value only a proxy on the same machine (loopback) counts. If your proxy runs on another machine
>   or in another container, set `TRUST_PROXY=<address of the proxy>` (e.g. `TRUST_PROXY=192.168.1.20`) – not a number
>   such as `1` or `true`. Otherwise everyone coming through the proxy shares one failed-attempt limit, HTTPS is not
>   detected (no secure cookie, `http://` in QR codes unless `PUBLIC_URL` is set), and the log says “Ignoring
>   X-Forwarded-For/-Proto headers from …”.
> - **Open mode under your own domain name: set `ALLOWED_HOSTS`.** Without an account the server now only answers
>   under local host names (IP addresses, names without a dot, `.lan`, `.local` …) and the host of `PUBLIC_URL`; other
>   names get a short page explaining the remedies.
> - **With accounts, technical settings are admin-only.** Game masters keep operating displays and kiosks during play
>   but can no longer change devices, the game table dimensions, kiosk updates or LED strips.
> - **Kiosks:** signed updates, the English setup pages and the new start image need the new kiosk image (install the
>   new update package; devices whose image has no update slots have to be flashed). If you create the first account
>   after updating, approve the kiosks that checked in before – the sign-in page asks.
> - **English is the fallback language:** browsers that list neither German nor English now get English.

### Security

- **Technical settings are admin-only.** With accounts, only admins approve, rename and revoke displays, set up devices
  (name, monitor data, rendering, server address, host name, Wi-Fi, browser, graphics, frame rate), remove kiosks,
  upload, delete and install kiosk updates, change the game table dimensions, set up and test LED strips, and switch
  the rules page for players on or off. Game masters keep operating everything during play: what displays and kiosks
  show (including the test pattern), reload, restart browser and device, LED mood, rules code and “New code”. The
  server enforces this; the interface shows locked controls with “… admins only”, and a game master who scans a
  display's QR code is asked to get an admin. A paired display can only read its own setup.
- **Open mode only answers to local host names** (protection against DNS rebinding): IP addresses, `localhost`, names
  without a dot, `.lan`, `.local`, `.home.arpa`, `.internal`, `.localdomain`, the host of `PUBLIC_URL` and the new
  variable `ALLOWED_HOSTS` (comma-separated, `*.domain` for a domain and everything below it, `*` turns the check off;
  copied URLs work). With an account the check does not apply; kiosk agents (heartbeat, update download) are exempt.
- **`TRUST_PROXY` defaults to loopback** instead of all private networks, so nobody on the network can get around the
  login and guest code limits with a made-up `X-Forwarded-For`. The server logs once when it ignores forwarding
  headers, warns at start when `TRUST_PROXY` is a number or `true`, and no longer crashes on an invalid value.
- **Kiosks seen before the first account need explicit approval** instead of being approved silently. The sign-in page
  asks once “Approve these devices?” (name, reported and real sender address, last seen) with “Approve all”, “Keep all
  blocked” and “Decide later”; the start page asks admins again until the list is done. An entry is bound to the device
  key the kiosk had at that time.
- **Signed kiosk updates.** Kiosk images built with an update key only install update packages signed with that key
  (Ed25519) and reject anything else before writing to the card. `kiosk/update-key.sh` creates the key pair; the
  Buildroot build signs automatically and warns loudly without a key. With the optional server variable
  `KIOSK_UPDATE_PUBKEY` the server also only accepts signed packages. Images without a key keep accepting unsigned
  packages; one update to a signed image brings the key along. **Keep the private key safe:** devices with a signed
  image can only be updated with the same key.
- The server rejects kiosk update packages the kiosk would reject (duplicate entries, `manifest.json` not first,
  missing or incomplete system parts) and reads tar headers the same way the device does.
- Backup import checks archives strictly (path traversal, links, encryption, overlapping entries, sizes, checksums,
  file types, JSON depth and number of values) and leaves no traces when it rejects one.

### Added

- **All settings in one place:** a Settings page with the sections **This device**, **My account**, **Campaign**,
  **Displays & devices**, **Services** and **System**; each says what it applies to (this browser, your account, this
  campaign, all campaigns · admins only). Inside a campaign – even while playing – it opens as a sheet over the current
  view and closes back to exactly where you were. *System* shows read-only version and server values (port, data
  folder, limits, `TRUST_PROXY`, `ALLOWED_HOSTS`, `PUBLIC_URL`, whether the kiosk update key is set) from the new
  admin-only route `GET /api/system/info`.
- **One device list** under Settings › Displays & devices › Devices: kiosks and approved browser displays together, a
  kiosk that is also an approved display only once. Each device shows name, kind, online state, what it is showing
  (live for browser displays), monitor, rendering and warnings (undervoltage, heat, update); kiosks have “Shows”,
  reload, restarts and “Install update”, browser displays “Reload”. Sections *Monitor*, *Rendering* and *Network and
  Wi-Fi* (kiosks), “Revoke approval” and “Remove from the list” at the bottom. “Enter code” sits above the list. The
  list updates live.
- **Custom monitor data for every display:** the game table dimensions and a device's own monitor data use the same
  form (screen, physical size, grid, summary and fine correction by measuring; HDMI output for kiosks). Approved
  browser displays (e.g. a TV with a browser) can now have their own monitor data too.
- **Rendering per device:** smooth/economical/automatic is set for this browser (Settings › This device › “Rendering
  as a display”) or for kiosks and approved displays in the device list (admins; “Apply” reloads the display once).
  **Expert settings** add animation and light effects (full/lean), maximum frame rate (30/60/no limit) and drawing
  resolution (100/75/50 %); `?perf`, `?anim`, `?maxfps` and `?scale` keep working and take precedence, now on the
  player display too. Displays reload by themselves after a change (kiosks within about 5 s, browser displays at once).
- **Search everywhere:** a magnifier in the header and Ctrl+K/⌘K on every page with the header find content (maps,
  scenes including read-aloud text, sessions, adventures, creatures, encounters, lore, handouts) and over 40 settings in
  English and German, each with its location (“wifi” → Displays & devices › Devices, “fog” → map settings). While
  playing, hits keep their play actions (To the table, To the scene, Show players, Place hidden & fight; new: “Go to
  scene”, “Play”); in preparation a hit opens the right page or scene. “Search in: This adventure | Whole campaign”.
  On phones in a campaign, “Search …” is in the gear menu.
- **Hold displays:** a switch in the Displays quick menu, under My account and on the Displays page keeps the “Follow
  me” displays (and kiosks following the account) on their current campaign while you open or click others; “Bring
  here” moves them to the campaign you have open. The state applies per account on all devices and survives restarts;
  the Displays chip shows a padlock. New route `POST /api/follow/hold`, socket event `follow-state`.
- **“+ New …” in every scene picker** of the Flow (map, encounter, handout, NPC/creature, lore) with a small dialog;
  the new item belongs to the scene and the session's adventure. Maps can be uploaded or built in the map builder,
  which then offers “‹ Back to the session”; NPCs can be rolled or made with AI; text handouts are saved as a
  parchment image. While playing, “+ New for this scene …” in the Flow panel does the same.
- **Improvise › Generate map:** the map builder's generator dialog creates a map without leaving play; it becomes a new
  improvised scene and lands on the game table, with a progress dialog.
- **Improvise › Random encounter (roll):** without AI and without internet – terrain, difficulty and the campaign's
  party pick opponents from your own monsters, with the same challenge ratings and numbers as the AI version and clear
  messages when nothing fits. The AI version is now called “Random encounter (AI)”.
- **Rules version per campaign** (2014 or 2024, Settings › Campaign › Rules & combat; existing and new campaigns start
  with 2014). It is the default for travel routes.
- **Map settings:** grid, fog, light, atmosphere and travel of a map in one panel, the same in preparation (Edit map)
  and in play (“Map settings” in the Map panel and a gear in the Reveal/Hide, Room and Travel tool bars). New there: fog
  style and soft edge, “Doors reveal”, “dark indoors only”, the map's LED mood, numbered light sources with their own
  switch and “Animated”. Travel pace, rules and “Follow roads” can be set per map before there is a route.
- **One header on every page:** “Campaigns” logo, path, magnifier, a **Displays** chip with dots for game table and
  player display, rules code, connection dot and a gear menu (Settings, My account, Manual, Log out or “Set up login”,
  version). The **Displays quick menu** operates game table, player display, “Follow me” displays and online kiosks
  without leaving the game.
- **Start page:** “Still to set up” card (login, language model, game table dimensions) and a “…” menu on each
  campaign card with “Settings” and “Delete campaign …”.
- **Session:** a gear in the head of the Flow (name, date, status, adventure, “Delete session …”), a **Play** button
  and the **session material** below the scenes (what the scenes use, a “Without a scene” tray, session notes). Without
  an active session, play offers the next planned session; a finished session's carried-over scene offers “Continue
  there”.
- **Phone:** a pull-up panel sheet while playing (folded, half, almost full), tabs Flow · Combat · Creatures · Notes ·
  More, a bottom bar with at most five labelled entries, a path button with a picker sheet, “‹ Back to the list” on
  detail pages and two-finger zoom of the page. A “Layout” button below the map; tappable (i) explanations instead of
  hover-only hints.
- **Campaign backup as one ZIP file** with all content and files (Settings › Campaign › Backup), **Import campaign**
  (ZIP or older JSON, always as a new campaign, with progress; new variable `MAX_IMPORT_MB`, default 4096 MB; uploads
  may take up to two hours) and **Duplicate as template …** with or without game state.
- Map bar: the open map is always shown, with “To the scene” and “To the session”; a map picker and a pencil for the
  scene's map in the Flow panel; pick lists grouped into “In this adventure” and “From the campaign”.
- “First steps” of a new campaign also list connecting displays, game table dimensions and services; the start page
  and technical pages say clearly when the app runs without login.
- Kiosk update packages show whether they are signed; a device is only offered packages it will install and says why
  a newer one is not offered.
- The bundled typeface **IM Fell English SC** (SIL Open Font License) for the banners of illustrated travel maps,
  served by your own server.

### Changed

- **“End” asks with a dialog** instead of two browser prompts: move open scenes to the next session, pause the displays
  (game table blacked out with the pause screen, player display cleared), end combat, make the next session active.
  The first three are ticked by default and each device remembers the choice – so **game table and player display now
  pause after ending** unless you untick it. Carrying scenes over keeps the played session's scenes and notes for the
  wrap-up; the ended session becomes inactive unless you make the next one active.
- **Confirmations are app dialogs** instead of browser pop-ups everywhere (delete, clear, hide all, carry scenes over,
  apply map image, restart device, revoke approval …). All dialogs look the same: title, “Cancel” on the left, the main
  button on the right and named after the action, dangerous actions in red; Esc cancels, Enter confirms, and on phones
  they appear as a sheet at the bottom.
- **Rendering moved from the campaign to the device.** Settings › Campaign › Displays no longer has “Game table
  rendering”; a value set there stays as the default for displays without their own setting and is shown as a note.
  The player display now also follows the device's rendering (before: always economical).
- **“Screens” is now “Displays”** and only operates the displays (what they show, black out, zoom, addresses and QR
  codes, “Follow me” with “Hold displays”, kiosks in short with readable pending commands, LED mood); setting up is in
  Settings, reached via “Set up …”, “Pause screen …” and “Game table dimensions …”.
- **Settings › Displays & devices:** game table dimensions · Devices · Kiosk updates · LED strips. The lists “Kiosk
  devices” and “Approved displays” are merged into Devices; old links `#displays/kiosks` and `#displays/devices` lead
  there. Settings › Campaign › Displays has its own “Game table dimensions” link.
- **Languages:** English is the fallback for the interface and for server messages when the browser lists neither
  German nor English (tools without a language keep getting the original texts). The **kiosk software is English with a
  German translation** (setup page on the phone, start page and setup instructions on the TV, status messages, start
  image “Preparing the table …”), and kiosk update messages appear in the language of the viewer.
- **Display language is fixed per campaign**; the choice “same as the DM” is gone. Existing campaigns keep the
  language and units they showed last.
- **Layout while playing applies per device** to all campaigns (`?layout=` too).
- **Combat:** display options moved to Settings › Campaign › Rules & combat (summary line with “Adjust …” in the combat
  panel); the log and prompts appear in each viewer's language, with translated conditions and damage types; “Roll for
  enemies” writes every roll to the log.
- **Map builder:** leaving only asks to apply after real changes; a map without a map image gets its own question,
  “Ready?” reports it, and “Start scene” offers the map builder instead of a black table. The name entered for a new map
  is the default for “Map name” when generating. Built maps get the matching map type when applied.
- **Illustrated travel maps reworked:** warmer colours, trees and mountains redrawn (flame-shaped conifers, egg-shaped
  broadleaf trees, mountains as large massifs), fields as small plots, ragged lake shores, houses of equal size, names
  in dark brown with a narrow parchment halo and banners above or below their place. The **“Regarion”** template is
  redrawn in this style. Maps applied earlier show the new look after applying them again in the map builder.
- **Navigation:** sidebar per level (Campaign · Adventure · Session); the session page “Material” is part of the Flow;
  consistent terms in German and English (Game table, Player display, Encounter, Creatures, Lore, Improvise, Displays,
  “Table frame”); the header adapts to tablets and phones; phone play keeps the map large while the sheet is pulled up.
- The scene bar scrolls to the current scene; the table frame reads “Game table · 47 × 26 squares …”; picking an
  Improvise entry closes the menu; an improvised scene takes the map that is on the game table; a new campaign opens
  its overview.
- Deleting a campaign uses an app dialog where the name has to be typed; the game table dimensions reject invalid
  values right at the field; locked fields look the same everywhere; role names are translated.
- An older kiosk update package can be uploaded as a way back.

### Removed

- The separate TV calibration page, the services page (`/ai.html`), the users & devices page (`/users.html`) and the
  campaign's own settings page – their content is in Settings; the old addresses redirect there.
- The session page “Material” (now part of the Flow), “Account” at the bottom of the sidebar (now gear › My account)
  and the campaign setting “Game table rendering” (now per device).

### Fixed

- Saving the game table dimensions failed after “Apply correction” (browser check of the decimal places).
- A change to a kiosk's display in the first 5 seconds after its page loaded was lost.
- A custom frame rate (`?maxfps`) was reset when switching between smooth and economical.
- Opening an existing map in the map builder and leaving again asked to apply; confirming could replace an uploaded
  image with an empty scene.
- The map builder asked the server for a blueprint of a new map and got a 404 (now 204).
- Uploading an older kiosk update package crashed the server; `TRUST_PROXY=1` did not work and an invalid value
  stopped the server.
- After “End” with carrying scenes over, the wrap-up of the played session lost its scenes and notes.
- The current adventure could not be opened from the list of adventures.
- Keys reached the map or the map builder behind an open settings sheet, menu or dialog (Delete removed tokens or
  waypoints, letters switched tools).
- Floor images of built maps were offered as handouts; display and “Follow me” addresses were truncated.
- English interface: difficulty names, kiosk update messages, page titles, LED moods, kiosk texts, role names, server
  messages, singular and plural in counts, the default token name (“Enemy”), the Markdown hint for map notes, quotation
  marks, “Camp” vs. “Storeroom” (the German room theme is now “Lagerraum”), and “null” in the token window of maps
  without floors.
- Phone layout: 320 px width, clipped bottom bar labels, the map builder's floor bar, the table frame label under the
  map buttons; touch targets in settings, menus, sheets, the Improvise menu and the generator dialog are at least 40 px
  high.

## [0.63.0] – 2026-12-08

### Security

This release closes several vulnerabilities found in a security review. **Updating is recommended**, especially if
other people can reach the server in your network.

- Paths written in a different case (e.g. `/Api/users`) bypassed the sign-in check; they could read accounts and
  campaigns and create an account.
- On a fresh server, the first admin account could be created without the setup code.
- A malformed cookie crashed the server without signing in.
- Admin-only pages and interfaces could be reached by game masters with a trailing `/`, which exposed the keys of AI
  services and BasaltNotes.
- Uploaded HTML and SVG files and BasaltNotes attachments could run scripts; campaign data could inject markup into
  the interface (stored XSS).
- Displays received the full campaign state including secrets meant for the game master only, and could crash the
  server with oversized data.
- In open mode (no accounts), other websites could read and change campaigns over the WebSocket connection.
- Also fixed: an open redirect after signing in, pairing requests that could block the pairing of real displays,
  password hashing that blocked the server while it ran, stack traces in error responses, and dependencies with known
  vulnerabilities (image processing updated).
- Kiosk software (takes effect with the next kiosk image): server responses can no longer inject shell commands, and
  the setup hotspot uses a random password instead of one derived from the device ID.

### Added

- **Generate maps.** “Generate map …” (select tool, or “Generate map” for a new map) builds a complete, freely
  editable map from a few settings, following the rules of real places and good battle maps: town or village, town
  quarter, castle, tower, tavern or building, ship, dungeon (also sewers), crypt or catacomb, cave (also the
  Underdark), ruin, outdoor encounter (also graveyard, army camp, siege camp and arena) and regional or travel map.
  Generating again gives another variant; the same seed gives the same map on every device. Dark, evening and night
  maps get suitable lighting when applied. With a language model, “Design map with AI …” picks the kind of map and its
  settings and lets the generators do the rest.
- **Travel maps.** Four scales from local area to continent, styles colour, parchment ink and **illustrated** (painted
  trees, mountain ranges, places as picture symbols, names on banners), rivers that flow downhill, mountain ranges
  with passes, settlements by rank linked by roads, invented names, compass rose, scale bar and cartouche. New
  templates “Coastal realm” and “Regarion” (an illustrated continent).
- **Hex grid and travel.** Maps can use a hex grid (flat side or point up); tokens snap to the cells. On travel maps
  the ruler shows miles, km and travel time, and the **Travel** tool (key R) plans routes with pace, 2014 or 2024
  rules and “Follow roads”, with day markers on the map. Clicking a settlement offers “Generate town map” and later
  “Open town map”.
- **“Follow me” displays.** A link each for the game table and the player display that always shows the campaign you
  currently have open; kiosk devices can follow an account instead of a fixed campaign.
- **Map builder:** curved and round walls that look hand-built, irregular moats, wall thickness for massive masonry,
  railings (stop movement, leave sight clear), ship hulls built from bow, midship sections and stern with decks as
  floors, a castle kit whose towers, gates and buildings snap onto walls, fields of curved strips with hedges, walls
  or fences, and roofs that block light and sight in play.
- **Animated water on the table** in ink style with waves and foam rings around rocks; animations follow a budget
  per kind, so large maps stay smooth on small kiosk devices.
- New templates: dockside tavern, market square, hilltop castle, wizard tower, boarding fight, cult temple and forest
  camp. Castle, tower and the travel maps are built when loaded, so their names follow the interface language.

### Changed

- Uploaded HTML, SVG and XML files open in an isolated view without scripts; `.js`, `.css` and `.wasm` files are only
  downloaded.
- A stored key of an AI service or BasaltNotes belongs to its address: after changing the address, enter the key
  again.
- A very old kiosk that was paired via QR code without a device key has to be paired once more.

### Fixed

- The map type “Travel/world map” was not translated.
- Light leaked through the joints of curved walls; water at the map edge showed a bright band.

## [0.62.0] – 2026-11-28

### Added

- **Rules page for players.** Players open `/regeln` on their phone, enter a four-digit code the game master hands
  out, and can then search the rulebook, read rules and ask the AI rules questions – nothing else in the app. The code
  is shown in the game master's header bar (“Rules: 1234”); a click opens the QR code, the address, “New code”, how
  often the code changes (daily at 5 am, weekly on Mondays at 5 am, or only manually) and an on/off switch. Every new
  code logs all guests out, so nobody keeps access after leaving the table. Wrong codes are throttled like passwords,
  and each guest can ask at most 20 questions per 10 minutes. Needs the rulebook vault in BasaltNotes.

## [0.61.0] – 2026-11-26

### Added

- **Ground zones in the map builder.** The new terrain brush “Ground” lays forest floor, gravel, ruined paving
  (broken slabs with gaps and rubble), mud, leaves, ash or snow over the map; each blends into its surroundings with a
  ragged, soft edge. “Gloomy” darkens and desaturates everything inside, trees and objects included – for cursed or
  eerie parts of a map.
- **Swamp.** New environment with murky water and olive ground, and a fill area “Swamp” with gnarled and dead trees,
  reeds, puddles and lily pads on the water.
- **Things for outdoor maps:** ruined wall, ruined wall corner, ruined archway, stairs down, toppled statue, roots,
  deadwood, leaf pile, moss and pebbles; fill areas “Ruin”, “Deadwood” and “Graves”.
- **The AI builds outdoor battle maps.** Drafts can contain ground zones and the new fill areas; the instructions
  explain zones with soft transitions, a point of interest, cover every few squares and open ground. Fill areas bring
  their ground along (a ruin lies on gravel and old paving, a swamp on mud), tree borders get dark forest floor, and
  paths swing gently instead of running ruler-straight. A gloomy zone the model places on empty ground moves over the
  eerie point of interest (ruin, graves, stairs down), ruined rooms hold no intact furniture (only stone pieces,
  rubble and moss), and large stretches of open ground without any cover get small groups of bushes, rocks or deadwood.
  Ground zones fade out over several squares, with pebbles, leaves and moss scattered into the transition.

### Removed

- **Maps from the image generator.** The button “Generate map with AI” on the maps page and the option “Generate battle
  map” in the random encounter are gone: the pictures did not work as maps (no grid alignment, no walls, unusable
  layouts). Maps are made in the map builder, which can also draft them with the language model. Scene pictures,
  tokens and handouts still come from the image generator.

### Changed

- **Building with AI places furniture more sensibly.** The language model now only chooses what stands in a room and
  how many pieces; where each piece goes follows fixed rules per item: shelves, beds, bars and fireplaces against a
  wall, barrels, sacks and crates in the corners, rugs on the floor. Stools and chairs listed on their own move to a
  table, and tables without seats get the usual ones. Several equal pieces in the middle of a room (tables, pews,
  crates) stand in rows with aisles and share one orientation; a single piece goes to the middle or onto the rug. The
  number of pieces is capped by the room size. Objects the model places inside a room become part of that room's
  furnishing, beds or shelves out in the open are dropped, and loose objects keep some distance from outer walls.
  Outdoor things (wells, carts) are no longer offered for rooms. Wall pieces spread over all walls instead of
  crowding one, tall ones (shelves, wardrobes, fireplaces) keep windows free, and the widest go first so a bar still
  finds its wall. A theme named together with a few extra pieces keeps the theme and adds the pieces.
- **AI map drafts are tidied before they are built.** Overlapping rooms are trimmed, gaps of one square between rooms
  are closed so they share a wall, rivers run on to the map edge instead of ending as ponds, bridges snap across the
  water with a path leading over them, paths end at a door, another path, an object or the map edge (a path that hits
  an outer wall gets a door there), four or more standing stones form a circle, and map edges without vegetation get
  a loose border of trees (rocks in the desert). Rivers meander in wide, smooth bends instead of running almost
  straight; bends never get tighter than the river is wide, and paths ending at the water stop at the bank. A forest the model spreads over the whole map becomes a ring
  around a clearing, bridges without water nearby are dropped, nothing blocks the space in front of an outer door,
  and objects placed in the solid rock of a dungeon move into the nearest room.
- **The bar leaves room for the innkeeper.** It stands one square away from the wall, on the side towards the
  kitchen where possible, with nothing placed behind it and its bar stools in a row in front. Tables no longer go on
  top of a staircase, trapdoor or glyph – only onto rugs.

## [0.60.1] – 2026-11-23

### Fixed

- Heat protection for kiosk devices: once triggered, it never released on a device that is already warm when idle –
  the animated map stayed paused for good. The animation only accounts for a few degrees (Orange Pi Zero 2W in a
  case: 78–79 °C with the map at rest, 82–83 °C animated at 30 frames per second), so the thresholds now sit closer
  together: pause from 87 °C, release at 82 °C (before: 85 and 75 °C). The warning in the kiosk administration names
  the temperature at which the map resumes.

## [0.60.0] – 2026-11-23

### Added

- **Heat protection for kiosk devices.** Some single-board computers (Orange Pi Zero 2W) do not throttle on their own
  and only switch off hard at 100 °C. The heat comes mostly from the graphics chip drawing the animated map, so the
  protection starts there: from 85 °C (two readings in a row) the table display pauses the animation of the map
  until the device has cooled down by 10 degrees. As a last resort the device also limits its processor clock from
  90 °C (kiosk image of this version). The kiosk administration shows the temperature and when the protection is
  active; the reported temperature is now that of the warmest sensor.
- **Frame rate limit for kiosk devices** (Kiosk devices → Settings → Frame rate; kiosk image of this version). As long
  as something moves, the browser recomposes the whole picture 60 times per second – on a single-board computer that
  is what keeps the graphics chip busy and hot. The Orange Pi now shows at most 30 frames per second unless set to
  60: half the work for the graphics chip, and the animated map keeps running instead of pausing when hot (Orange Pi
  Zero 2W, table view at 720p: 80–81 instead of 83–84 °C).

## [0.59.0] – 2026-11-23

### Added

- **Storeys** in the map builder: build up to four upper floors (tower room, gallery, attic) and up to three
  basements (cellar, crypt, tunnels in the rock) on one map. During play the map shows the ground floor uncovered;
  the game master picks a storey from a switch when the party takes the stairs. On an upper floor, what lies below
  shows through darkened. Each storey has its own doors, lights, names, fog and lighting, and tokens belong to a
  storey – they are only visible there and can be moved up or down in the inspector.
- **Building with AI** (with a language model configured): furnish a room from a description in your own words, or
  have a whole map drafted – rooms with doors and windows, furnishing, water, paths, trees and place names. The model
  delivers a plan; the map builder builds it by its own rules.
- **Placement options** for objects: keep one variant or change it with every placement, pick a variant from a strip
  of previews, rotate each new piece slightly, in 90° steps or freely, and mirror it at random.

### Changed

- **Much smoother table display on kiosk devices.** On single-board computers every full-screen layer the browser
  stacks over the map costs time in each frame. The table display now keeps the map image out of the layer stack,
  puts tokens, darkness and fog on a single layer that disappears when empty, and uses a lean version of the animated
  map. Measured on an Orange Pi Zero 2W with tokens, fog and lighting: 7 → 27 frames per second at 1080p, 16 → 57
  at 720p.
- **Kiosk image (Orange Pi):** the configured display mode now takes effect under the kiosk compositor – before, the
  screen always ran at its preferred mode (1080p). Needs the kiosk image of this version.
- Animated maps: the trees now bend in gusts of wind that travel across the map.
- Daylight through windows scatters in the room: with “dark indoors only” a room with windows is lit softly from
  the windows instead of showing a sharp cone of light (apply the map once more for existing maps).
- Trees in built maps cast a longer shadow.

## [0.58.0] – 2026-11-22

### Added

- **Furnish rooms with one click** in the map builder: choose a theme (taproom, kitchen, bedchamber, storeroom, smithy,
  library, chapel, guard room, crypt, prison cell) and the room is furnished – wall pieces with their backs to the
  wall, tables with stools, doors kept clear. Re-roll or dissolve at any time.
- **Names on the map:** a text tool for places and quarters. Names are drawn during play instead of being baked into
  the image, so the game master can show or hide each one for the players.
- **Selecting several items** in the map builder: frame or Shift+click, move together, duplicate, copy and paste –
  also into another map.
- **Gates:** a two-square opening with two leaves; in a castle wall it gets two gate towers. Opens and closes during
  play like a door. A closed wall ring can be given a moat with one click.
- **Universal VTT import:** `.dd2vtt`, `.uvtt` and `.df2vtt` files can be uploaded as maps – the image is extracted,
  and grid, walls, doors and lights come along. Doors can be opened and closed, rooms revealed with the Room tool.
- **Timber walls** for rooms in the map builder (log cabin, barn, hut): beams and corner posts instead of masonry.
- **Daylight through windows:** with “dark indoors only”, light falls into rooms through windows that face the
  outdoors (maps from the map builder; apply the map once more to get it on existing maps).
- **Ramps:** where a path or street crosses the edge of raised ground, the rock edge is left out and the way runs up.
- **Marking yards:** the Room tool has a “Yard” mode – a clicked area counts as under open sky and stays bright with
  “dark indoors only”. Handy for imported maps.
- Names on the map come in a fourth, very large size for overview maps.

### Changed

- House quarters now line streets and paths first (fronts facing the street); the rows behind run in the same
  direction as their street, and they keep clear of placed buildings. Gaps are filled more densely, and small trees
  and bushes grow in the yards where no house fits. Erased stretches of a street no longer attract houses.
- Closed castle wall rings carry battlements on the outside only, with a parapet towards the yard.
- Tall buildings cast their shadow onto the roofs of lower neighbours.
- A secret door stays recognisable as a fine seam once it has been opened (can be switched off per door).
- Calmer paved ground in the town environment. Cast shadows are now neutral instead of slightly violet.
- Pasting a copied group keeps all of it inside the map; in a group, doors and windows move only together with
  their wall.

## [0.57.0] – 2026-11-20

### Added

- **Map builder** (Maps → “Build your own map”): put together maps in a hand-drawn style without an image file.
  Paint terrain with a brush (water with a sandy rim, paths, dirt, rock plateaus in up to three levels), draw rooms as
  rectangles or circles – overlapping and adjoining rooms merge into one building with a stone wall around the combined
  outline –, set the floor of each room with one click, add interior walls, doors and windows, and place objects from a
  searchable catalogue of about 150 pieces (furniture, supplies, dungeon, buildings, outdoors, nature, ship & harbour).
  Arrow keys nudge the selection, F mirrors, Alt+click picks an object as the template, a “Recently used” row speeds up
  furnishing; moving a room takes its doors, windows, interior walls and furniture along. A table frame shows what fits
  on the game table at once, and “Extend …” adds squares on any side of the map.
- **Fill areas:** drag out a circle or rectangle and it fills itself with trees, bushes, rocks or a mix – only on free
  ground. Every piece can be moved individually afterwards; re-roll or change the density at any time.
- **Eight environments** for built maps: meadow, desert (palms), tundra (conifers), magic forest, shire, town, dungeon
  and cave. Ground, rock, water and trees change with the environment.
- **Dungeons, caves and ruins:** in the dungeon and cave environments the map is solid rock – draw rooms and corridors,
  or paint natural caverns with the cave brush (rock rim, wall shadow, rock islands). Rooms can be marked as ruins:
  crumbling walls with gaps and rubble, overgrown floors. A dungeon catalogue adds pillars, sarcophagi, traps, treasure,
  crystals, a magic circle and more.
- **Overview maps** for villages, towns and castles: an overview scale places trees small, and a buildings catalogue adds
  roofed houses (the bright side of the roof follows the light when rotated), church, windmill, towers, keep, gatehouse,
  bridge, fields and a ship. A castle wall tool draws walls with battlements and towers. Maps can be up to 80 squares
  wide or high.
- **Cities and fortresses:** a “Houses” fill area fills a dragged-out area with rows of small town houses (seven roof
  colours, several roof shapes, fronts facing the lane), a “Street” terrain brush paints paved streets and squares,
  long wall runs are set point by point, and a palisade joins the castle wall (now broader, with larger corner
  towers). New buildings: town house, row of houses, courtyard house, town hall, great hall, warehouse, market hall,
  stable, square tower, large round tower, bastion, drawbridge. Templates “Riverside city” (80 × 45 squares) and
  “Hilltop fortress” (60 × 40). Paths, dirt and streets are now drawn on raised ground as well. Shadows follow the
  height of buildings. Large maps load and redraw much faster; as a side effect trees, bushes and rocks of existing
  built maps may get a slightly different shape the next time the map is applied.
- **Walls stop light:** on built maps light ends at walls and falls through doors and windows. Fireplaces, campfires,
  braziers, lanterns, wall torches, candles and street lamps become light sources of the map.
- **Doors open and close during play:** on built maps the game master clicks a door to open or close it on all
  displays; a closed door blocks light. Doors can be locked. **Secret doors** look like wall on the table until the
  game master opens them.
- **Reveal fog room by room:** built maps know their rooms – the new fog tool “Room” reveals a whole room with one
  click (Shift or the toggle in its bar hides it again). Opening a door reveals the rooms on both sides.
- **Templates and scene files:** start a built map from a template (lakeside tavern, crypt, cave, overgrown ruin,
  riverside village, riverside city, hilltop fortress) and save or load a scene as a file.
- **Lighting moods:** day, dusk, night and underground with one click; “dark indoors only” keeps the outdoors bright
  and darkens only rooms and caves of a built map. Dungeons and caves start with lighting switched on.
- **Animated maps** on powerful displays: swaying trees, waves and glitter on the water, drifting cloud shadows and
  the occasional bird. Weak devices show the same map without motion; can be switched off per map.

### Fixed

- Keyboard shortcuts of the map view (Delete, tool keys) only act while the map is visible.

## [0.56.0] – 2026-11-16

### Added

- **Spell effects:** the spell tool now plays a short animation in the chosen colour on the game table, the player
  display and other game master devices – a fireball wave with flash, shock ring and sparks; a cone that fans out with
  ripples; a cube that flares up; a line as a flying projectile (fire arrow) or a flashing beam (lightning bolt).
  Red looks like fire, blue like water or ice. Six preset colours plus a free colour choice.
- *Mark area* keeps the previous behaviour (area stays on the map with the affected squares highlighted, e.g. wall of
  fire); a marked area can play its effect again from its info box.

## [0.55.0] – 2026-11-16

### Added

- Break screen with an entrance and an exit: a die drops onto the still visible map and a shock wave turns the table
  black from the point of impact; when the break ends, the die sinks into the table and a wave uncovers the map from the
  inside out. Only transforms and opacity (plus a half-resolution canvas for the exit wave), so weak devices keep up.

### Changed

- Soft fog edge: from fully transparent to fully opaque over 1½ grid cells (was about half a cell).

### Fixed

- Game table and player display now follow the game master's language when the campaign has no display language of its
  own ("same as the game master"); before, they fell back to the browser language of the device – English on the kiosk.

## [0.54.0] – 2026-11-16

### Added

- Kiosk for the **Orange Pi Zero 2W** (Allwinner H618, Mali-G31): lean Buildroot image with updates over the network
  (system slots A/B, trial start via U-Boot), built with `build-buildroot.ps1 opizero2w`. The browser (WPE WebKit/cog)
  runs in the Wayland kiosk cage; on the 1 GB board about 700 MB stay free for maps and effects. An Armbian-based
  image (`build.ps1 orangepi`) is available for trying things out.
- Game table **rendering** under Screens → Game table: *Smooth* (60 frames/s, the fog follows the brush while
  revealing and fades out softly) or *Economical* for weak devices. *Automatic* (default) picks it per kiosk device
  from its hardware (Pi Zero 2 W/Pi 3 economical, Orange Pi and Pi 4/5 smooth); other browsers run smooth.
  `?perf=low|high` in the address overrides it for a single browser.
- Kiosk devices report their board and system (Buildroot, Raspberry Pi OS, Armbian); the device list shows it and
  update packages are only offered to – and accepted for – the board they were built for.

### Changed

- Revealing fog redraws only the fog layer and, on capable devices, only the area of the new brush strokes.
- Kiosk: if display output and graphics chip are separate devices (Orange Pi, Pi 4/5), cog runs inside cage
  instead of directly on the screen; the mouse pointer is hidden.

### Fixed

- `kiosk/build.ps1` lost its path separators and could not run.

## [0.53.0] – 2026-10-30

### Added

- Image generator: besides your own image app, any public service with an OpenAI-compatible image API can now be
  connected (address, key, model), so no self-hosted AI is needed. Tokens, battle maps, location maps and illustrations
  work out of the box; "token from image" needs a service with image editing.

## [0.52.1] – 2026-10-29

### Added

- English versions of the manual (`docs/manual.md`) and the kiosk guide (`kiosk/README.en.md`); the English README
  links to them, every manual has a language switch at the top.

## [0.52.0] – 2026-10-28

### Added

- Optional **Rules** tab: set a rulebook vault in BasaltNotes under Services. Full-text search with snippets and the
  rule text right in the tab; if BasaltNotes' AI chat is switched on, ask questions about the rules and get an
  explanation with sources. Available as a campaign page and as a panel while playing.

## [0.51.1] – 2026-10-28

### Added

Initial public release.

- Campaigns organised into adventures and sessions, with a library for maps and images
- Session preparation with scenes, read-aloud text, a "Ready?" check, script-guided play with improvisation tools and
  a wrap-up with recap
- Digital game table on a TV lying flat with an exactly calibrated 1″ grid, fog of war, light, spell areas and ruler
- Player display for handouts, maps, lore and read-aloud text
- Creature index with 5e stat blocks, Open5e import, NPC generator, encounter planner and combat manager
- Optional AI services (OpenAI-compatible language model, ImageGen), BasaltNotes integration and WLED lighting
- Read-only Raspberry Pi kiosk image for the game table
- Accounts with admin and GM roles, displays paired by QR code
- English and German interface, metric or imperial units per campaign
- Example campaign on first start

## 0.1.0 – 0.51.0

Development before the public release.

[0.53.0]: https://github.com/Poldion/TabletopForge/releases/tag/v0.53.0
[0.52.0]: https://github.com/Poldion/TabletopForge/releases/tag/v0.52.0
[0.51.1]: https://github.com/Poldion/TabletopForge/releases/tag/v0.51.1
