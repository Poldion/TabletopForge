// MCP-Schnittstelle (Model Context Protocol, Transport „Streamable HTTP“) für Sprachmodelle: Karten des Kartenbauers
// lesen und bauen, ohne die Oberfläche zu bedienen. Schlanke eigene Umsetzung von JSON-RPC 2.0 (initialize, ping,
// tools/list, tools/call, resources/list, resources/read) – ohne SDK: das offizielle Paket brächte einen ganzen
// Abhängigkeitsbaum (zod, Server-Rahmen, SSE) für vier Methoden, die hier als reines JSON gebraucht werden.
// Antworten immer als application/json (kein SSE-Strom, keine Sitzungen: jede Anfrage steht für sich).
//
// Anmeldung nur per API-Schlüssel (Authorization: Bearer …, angelegt unter Einstellungen › Mein Konto). Cookies zählen
// hier nicht – weder Sitzungen von Personen noch gekoppelte Anzeigen. Ohne Konten (offener Betrieb) ist /mcp aus.
// Recht: Karten lesen und bauen in allen Kampagnen (wie eine Spielleitung) – keine Karten löschen, keine Konten,
// Einstellungen, Packs oder Sicherungen. Falsche Schlüssel bremst dieselbe Sperre wie falsche Passwörter.
// Texte an das Sprachmodell (Beschreibungen, Fehler) sind Englisch.
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import * as auth from './auth.js';
import * as store from './store.js';
import { activePacks } from './packs.js';
import { catalogWith, searchCatalog, planView, applyOps, emptyScene, normalizeScene, storeyOf, generatorList, PlanError, CELL, THEME_KEYS, OP_NAMES, TERRAIN_KINDS, MAX_OPS } from './mcp-plan.js';
import { BIOMES, FLOORS, GROUND_KINDS, CROPS, FIELD_BORDERS, FILL_KINDS, WALL_KINDS, OPENING_KINDS, LABEL_SIZES, TIMES } from '../shared/gen-result.js';
import { GUIDE } from './mcp-guide.js';

export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'tabletop-forge-maps', title: 'Tabletop Forge map builder' };
const RATE = { windowMs: 60_000, max: 240 }; // Aufrufe je Schlüssel und Minute

class ToolError extends Error {}
const toolFail = (msg) => {
  throw new ToolError(msg);
};

const isSceneId = (id) => /^[a-z0-9]{6,32}$/i.test(id);

/**
 * /mcp einbauen. deps: { version, sceneFile(cid, mapId), broadcast(cid, ops), notifyScene(cid, mapId) }.
 * Muss nach installAuth stehen (Herkunftsprüfung: fremde Webseiten dürfen nicht hierher schicken).
 */
export function installMcp(app, deps) {
  const calls = new Map(); // Schlüssel-ID → [Zeitpunkte]
  const limited = (keyId) => {
    const now = Date.now();
    const list = (calls.get(keyId) || []).filter((t) => now - t < RATE.windowMs);
    list.push(now);
    calls.set(keyId, list);
    if (calls.size > 1000) for (const [k, v] of calls) if (!v.some((t) => now - t < RATE.windowMs)) calls.delete(k);
    return list.length > RATE.max;
  };
  const rpcError = (res, status, code, message, headers = {}) => res.status(status).set(headers).json({ jsonrpc: '2.0', id: null, error: { code, message } });

  app.post('/mcp', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!auth.active()) return rpcError(res, 403, -32001, 'The MCP interface needs accounts: set up login in Tabletop Forge (Settings › System › Login), then create an API key under Settings › My account.');
    const key = `mcp|${req.ip}`;
    const wait = auth.loginBlocked(key);
    if (wait) return rpcError(res, 429, -32001, `Too many wrong API keys – try again in ${wait} s.`, { 'Retry-After': String(wait) });
    const m = /^Bearer\s+(\S+)\s*$/i.exec(String(req.get('authorization') || ''));
    const who = m ? auth.resolveApiKey(m[1]) : null;
    if (!who) {
      if (m) auth.loginFailed(key);
      return rpcError(res, 401, -32001, m ? 'Invalid API key.' : 'Missing API key: send "Authorization: Bearer <key>" (create a key under Settings › My account).', { 'WWW-Authenticate': 'Bearer realm="tabletop-forge"' });
    }
    auth.loginOk(key);
    if (limited(who.keyId)) return rpcError(res, 429, -32001, 'Too many requests with this API key – slow down (at most 240 per minute).', { 'Retry-After': '30' });
    const pv = req.get('mcp-protocol-version');
    if (pv && !PROTOCOL_VERSIONS.includes(pv)) return rpcError(res, 400, -32600, `Unsupported MCP-Protocol-Version ${pv}. Supported: ${PROTOCOL_VERSIONS.join(', ')}.`);

    const body = req.body;
    const batch = Array.isArray(body);
    const msgs = batch ? body : [body];
    if (!msgs.length || !req.is('application/json')) return rpcError(res, 400, -32600, 'Expected a JSON-RPC 2.0 message (Content-Type: application/json).');
    if (msgs.length > 20) return rpcError(res, 400, -32600, 'At most 20 messages per batch.');
    const out = [];
    for (const [i, msg] of msgs.entries()) {
      // jede weitere Nachricht eines Stapels zählt für die Bremse mit
      if (i && limited(who.keyId)) {
        out.push({ jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32000, message: 'Too many requests with this API key – slow down.' } });
        continue;
      }
      const r = await handle(msg, who, deps);
      if (r) out.push(r);
    }
    if (!out.length) return res.status(202).end();
    res.json(batch ? out : out[0]);
  });
  // Kein Server-Ereignisstrom und keine Sitzungen (alles läuft über POST)
  app.all('/mcp', (req, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Method not allowed: use POST (this server sends no event stream).' } }));
  // Kaputtes JSON: Fehler nach JSON-RPC statt der allgemeinen Meldung
  // eslint-disable-next-line no-unused-vars
  app.use('/mcp', (err, req, res, next) => rpcError(res, err?.type === 'entity.parse.failed' ? 400 : Number(err?.status) || 400, err?.type === 'entity.parse.failed' ? -32700 : -32600, err?.type === 'entity.parse.failed' ? 'Parse error: the body is not valid JSON.' : 'Invalid request.'));
}

/** Eine JSON-RPC-Nachricht beantworten (null bei Benachrichtigungen und Antworten des Clients). */
async function handle(msg, who, deps) {
  const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
  const err = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0') return err(null, -32600, 'Invalid request: expected a JSON-RPC 2.0 object.');
  const hasId = 'id' in msg && msg.id !== null && (typeof msg.id === 'string' || typeof msg.id === 'number');
  if (typeof msg.method !== 'string') return hasId ? err(msg.id, -32600, 'Invalid request: "method" is missing.') : null;
  if (!hasId) return null; // Benachrichtigung (z. B. notifications/initialized)
  const id = msg.id;
  const params = msg.params && typeof msg.params === 'object' ? msg.params : {};
  try {
    switch (msg.method) {
      case 'initialize': {
        const want = params.protocolVersion;
        return ok(id, {
          protocolVersion: PROTOCOL_VERSIONS.includes(want) ? want : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: { ...SERVER_INFO, version: deps.version },
          instructions: INSTRUCTIONS,
        });
      }
      case 'ping':
        return ok(id, {});
      case 'tools/list':
        return ok(id, { tools: TOOLS.map(({ run, ...t }) => t) });
      case 'tools/call': {
        const tool = TOOLS.find((t) => t.name === params.name);
        if (!tool) return err(id, -32602, `Unknown tool ${JSON.stringify(params.name)}. Tools: ${TOOLS.map((t) => t.name).join(', ')}.`);
        const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
        try {
          return ok(id, await tool.run(args, { who, deps }));
        } catch (e) {
          if (e instanceof ToolError || e instanceof PlanError) return ok(id, { content: [{ type: 'text', text: e.message }], isError: true });
          console.error(`MCP tool ${tool.name} failed:`, e?.message || e);
          return ok(id, { content: [{ type: 'text', text: `Internal error in ${tool.name}: ${e?.message || e}` }], isError: true });
        }
      }
      case 'resources/list':
        return ok(id, { resources: [{ uri: GUIDE_URI, name: 'guide', title: 'How to build good maps', description: 'Workflow, coordinates, rules of thumb and an example for building maps with this server.', mimeType: 'text/markdown' }] });
      case 'resources/read':
        if (params.uri !== GUIDE_URI) return err(id, -32602, `Unknown resource ${JSON.stringify(params.uri)}.`);
        return ok(id, { contents: [{ uri: GUIDE_URI, mimeType: 'text/markdown', text: GUIDE }] });
      case 'resources/templates/list':
        return ok(id, { resourceTemplates: [] });
      case 'prompts/list':
        return ok(id, { prompts: [] });
      default:
        return err(id, -32601, `Method not found: ${msg.method}`);
    }
  } catch (e) {
    console.error('MCP request failed:', e?.message || e);
    return err(id, -32603, 'Internal error.');
  }
}

const GUIDE_URI = 'tabletop-forge://guide';
const INSTRUCTIONS = `Tabletop Forge map builder. You edit the *plan* of a map (rooms, walls, doors, furniture, terrain); coordinates are in squares (1 square = 5 ft). Workflow: list_campaigns → list_maps → create_map (or use an existing built map) → edit_plan (rooms → inner_walls → doors/windows → furnish/place → terrain/labels) → preview to check → tell the user to open the map in the map builder and press "Apply map" (only the browser renders the final map image). Call guide once for rules of thumb and an example. Use catalog to find piece ids – never guess them. Maps cannot be deleted through this interface.`;

const text = (v) => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v) }] });

// --- Kampagnen und Karten finden ------------------------------------------------------------------------------------------

function findCampaign(ref) {
  if (typeof ref !== 'string' || !ref.trim()) toolFail('"campaign" is required (campaign id or exact name – see list_campaigns).');
  const st = store.getCampaign(ref.trim());
  if (st) return st;
  const all = store.listCampaigns().filter((c) => String(c.name).toLowerCase() === ref.trim().toLowerCase());
  if (all.length === 1) return store.getCampaign(all[0].id);
  if (all.length > 1) toolFail(`Several campaigns are called "${ref}" – use the id: ${all.map((c) => c.id).join(', ')}.`);
  toolFail(`Campaign "${ref}" not found. Use list_campaigns.`);
}

function findMap(st, ref) {
  if (typeof ref !== 'string' || !ref.trim()) toolFail('"map" is required (map id or exact name – see list_maps).');
  if (Object.hasOwn(st.maps, ref)) return st.maps[ref];
  const all = Object.values(st.maps).filter((m) => String(m.name).toLowerCase() === ref.trim().toLowerCase());
  if (all.length === 1) return all[0];
  if (all.length > 1) toolFail(`Several maps are called "${ref}" – use the id: ${all.map((m) => m.id).join(', ')}.`);
  toolFail(`Map "${ref}" not found in campaign "${st.name}". Use list_maps.`);
}

function findAdventure(st, ref) {
  if (ref === undefined || ref === null || ref === '') return null;
  if (st.adventures && Object.hasOwn(st.adventures, String(ref))) return st.adventures[ref];
  const all = Object.values(st.adventures || {}).filter((a) => String(a.name).toLowerCase() === String(ref).trim().toLowerCase());
  if (all.length === 1) return all[0];
  toolFail(`Adventure "${ref}" not found. Adventures: ${Object.values(st.adventures || {}).map((a) => `${a.name} (${a.id})`).join(', ') || 'none'}.`);
}

function readScene(deps, st, map) {
  const file = isSceneId(map.id) ? deps.sceneFile(st.id, map.id) : null;
  if (!file || !fs.existsSync(file)) return null;
  try {
    return normalizeScene(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    toolFail(`The plan of map "${map.name}" could not be read.`);
  }
}

/** Bauplan einer Karte, die im Kartenbauer entsteht; ohne Plan (neu angelegt, nie geöffnet) eine leere Szene. */
function planOf(deps, st, map) {
  if (!isSceneId(map.id)) toolFail(`Map "${map.name}" has an invalid id.`);
  if (!map.built) toolFail(`Map "${map.name}" is an uploaded image, not a map-builder map – it has no plan to edit. Create a new map with create_map.`);
  return readScene(deps, st, map) || normalizeScene(emptyScene(30, 20));
}

function writeScene(deps, st, map, scene) {
  if (!isSceneId(map.id)) toolFail(`Map "${map.name}" has an invalid id.`);
  scene.unbaked = true; // der Kartenbauer weiß so, dass das Kartenbild neu übernommen werden muss
  const file = deps.sceneFile(st.id, map.id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  store.writeAtomic(file, JSON.stringify(scene));
  deps.notifyScene(st.id, map.id);
}

const catalog = () => catalogWith(activePacks());
const APPLY_HINT = 'The plan is saved. The map image is not updated yet: the user opens this map in the map builder (Tabletop Forge › Maps › the map › Map builder) and presses “Apply map”.';
const sizeOf = (deps, st, m) => {
  const sc = m.built ? readScene(deps, st, m) : null;
  if (sc) return { cols: sc.cols, rows: sc.rows, has_plan: true, image_current: !!m.assetId && !sc.unbaked };
  const g = m.grid?.size || CELL;
  return { cols: m.width ? Math.round(m.width / g) : null, rows: m.height ? Math.round(m.height / g) : null, has_plan: false };
};

// --- Werkzeuge --------------------------------------------------------------------------------------------------------------

const CAMPAIGN = { type: 'string', description: 'Campaign id or exact name (see list_campaigns).' };
const MAP = { type: 'string', description: 'Map id or exact name (see list_maps).' };
const FLOOR = { type: 'integer', minimum: -3, maximum: 4, description: 'Storey: 0 = ground floor (default), 1…4 = upper floors, -1…-3 = basements.' };
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const OPS_DOC = `Operations (all coordinates in squares; x grows to the east/right, y to the south/down; origin = top-left corner of the map; fractions allowed, e.g. 3.5 = middle of the 4th square):
- set_map {cols?, rows?, biome?, time?, scale?, still?} – map size 6–80 squares each (cols×rows ≤ 3600), biome ${BIOMES.join('|')}, time ${TIMES.join('|')}|none, scale battle|overview.
- add_floor {which: upper|basement} → {floor}.
- add_room {x, y, w, h, surface?, open?, ruin?, timber?, rail?, wall_thickness?, material?, theme?|items?, id?} – rectangle (top-left corner + size). Or {shape: "circle", cx, cy, r}. surface ${FLOORS.join('|')}. Rooms have walls on their edges automatically (open: true = no walls, e.g. porch). Rooms that touch merge into one building – add inner_walls afterwards. theme/items furnish the room at the end of the call (after doors exist).
- update_room {id, x?, y?, w?, h?, cx?, cy?, r?, surface?, open?, ruin?, timber?, rail?, theme?|items?, move_contents?} – moving a room moves its contents, doors and labels too (move_contents: false to keep them).
- furnish_room {id, theme} with theme ${THEME_KEYS.join('|')} or "" to clear; or {id, items: [{piece, count?, at?: wall|corner|center|floor, seats?, seat_count?}], name?} for a custom room. Places matching furniture against walls, in corners and in the middle, keeps doors free. Replaces earlier furnishing of that room. Runs at the end of the call.
- inner_walls {kind?: wood|stone} – walls on every shared edge of touching closed rectangular rooms on this floor.
- add_wall {x1, y1, x2, y2, kind?, thickness?, material?} or {points: [[x,y],…], kind?} – free-standing wall(s); kind ${WALL_KINDS.join('|')}.
- add_opening {kind?, room, side: north|east|south|west, at?, width?, locked?} – door/window on a room wall; at = distance in squares from the west end (north/south side) or north end (east/west side) to the opening's centre, default: middle. Or {kind?, x, y, orientation: horizontal|vertical | angle} exactly on a wall line or room edge. kind ${OPENING_KINDS.join('|')} (door default; gate = 2 squares wide; gap = opening without a door). A door between two rooms sits on their shared edge.
- place {piece, x, y, rot?, scale?, variant?, flip?, open?, id?} – x, y = centre. rot in degrees clockwise; at rot 0 the piece's back (top edge in the picture) faces north. Or {piece, room, against: north|east|south|west, at?} puts it with its back against that wall of the room (rot is added on top). Or {piece, room, at_center: true}.
- move {id, x?, y?, dx?, dy?, rot?, turn?, scale?, variant?, flip?, open?, width?, locked?, text?} – objects, labels, doors (x/y or dx/dy); rooms, walls, fill areas and fields only with dx/dy.
- remove {id, keep_furniture?} – removes one element of any kind (a room takes its furnishing with it unless keep_furniture: true).
- add_terrain {kind: ${TERRAIN_KINDS.join('|')}, points: [[x,y],…], width?, ground?, level?, erase?} – brush stroke along the points (one point = round patch). width in squares (water default 1.7, road 0.8, path 0.5). ground: ${GROUND_KINDS.join('|')} (kind ground). level 1–3 (kind high = raised plateau). cave = cave floor (biome dungeon/cave or basements). Returns a ref like "water#0".
- remove_terrain {ref} – e.g. "water#0" (from get_plan; indexes shift after a removal).
- add_fill {kind: ${FILL_KINDS.join('|')}, shape?: rect|ellipse|polygon, x, y, w, h | cx, cy, rx, ry | points, density?} – area the map builder fills with trees/rocks/houses… when the map is opened in the browser.
- add_field {points, crop?: ${CROPS.join('|')}, border?: ${FIELD_BORDERS.join('|')}} – farmland polygon (ground floor).
- add_label {text, x, y, size?: ${LABEL_SIZES.join('|')}, kind?: place|area, tone?: ink} – text on the map (centre at x, y).
Every op may carry "floor" to override the call's floor. Ids you give with "id" can be used by later ops of the same call.`;

const TOOLS = [
  {
    name: 'list_campaigns',
    title: 'List campaigns',
    description: 'Lists the campaigns (id, name, number of maps). Start here.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: RO,
    run: () => text({ campaigns: store.listCampaigns().map((c) => ({ id: c.id, name: c.name, description: c.description ? String(c.description).slice(0, 200) : undefined, maps: c.maps })) }),
  },
  {
    name: 'list_maps',
    title: 'List maps',
    description: 'Lists the maps of a campaign: id, name, kind, size in squares, whether it is a map-builder map with a plan (only those can be edited), whether its map image is up to date, and its adventures.',
    inputSchema: { type: 'object', properties: { campaign: CAMPAIGN, adventure: { type: 'string', description: 'Optional: only maps of this adventure (id or name).' } }, required: ['campaign'], additionalProperties: false },
    annotations: RO,
    run: (a, { deps }) => {
      const st = findCampaign(a.campaign);
      const adv = findAdventure(st, a.adventure);
      const advName = (id) => st.adventures?.[id]?.name || id;
      const maps = Object.values(st.maps)
        .filter((m) => !adv || m.adventureIds?.includes(adv.id))
        .map((m) => ({ id: m.id, name: m.name, kind: m.kind, built: !!m.built, ...sizeOf(deps, st, m), image: !!m.assetId, adventures: (m.adventureIds || []).map(advName) }));
      return text({ campaign: { id: st.id, name: st.name }, adventures: Object.values(st.adventures || {}).map((x) => ({ id: x.id, name: x.name })), maps });
    },
  },
  {
    name: 'catalog',
    title: 'Search the piece catalogue',
    description: `Finds pieces (furniture, goods, dungeon dressing, buildings, nature, ships …) for "place" and "items". Returns id, English and German name, footprint in squares [w, h] at scale 1 (w along the piece's back edge), category, light source yes/no, layer (floor = rug-like, above = roofs/tree crowns), wall_mounted. Includes pieces of switched-on asset packs ("pack:<pack>/<piece>"). Without query and category it also lists the categories. Room themes for furnish_room: ${THEME_KEYS.join(', ')}.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search words (English or German), e.g. "table", "bed", "torch", "barrel".' },
        category: { type: 'string', description: 'Only this category id, e.g. furniture, goods, dungeon, building, fortress, outdoor, nature, ship, region.' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
        offset: { type: 'integer', minimum: 0, default: 0 },
      },
      additionalProperties: false,
    },
    annotations: RO,
    run: async (a) => text(searchCatalog(await catalog(), a)),
  },
  {
    name: 'create_map',
    title: 'Create a map',
    description: 'Creates a new map-builder map with an empty plan in a campaign (like "Build map yourself" in the app). Returns its id. Then build it with edit_plan or generate.',
    inputSchema: {
      type: 'object',
      properties: {
        campaign: CAMPAIGN,
        name: { type: 'string', maxLength: 120, description: 'Name of the map, e.g. "The Prancing Pony".' },
        cols: { type: 'integer', minimum: 6, maximum: 80, default: 30, description: 'Width in squares.' },
        rows: { type: 'integer', minimum: 6, maximum: 80, default: 20, description: 'Height in squares (cols × rows ≤ 3600).' },
        biome: { type: 'string', enum: BIOMES, default: 'meadow', description: 'Ground outside rooms. dungeon/cave = solid rock except rooms and cave floor; town = paved.' },
        time: { type: 'string', enum: TIMES, description: 'Lighting when the map is applied.' },
        scale: { type: 'string', enum: ['battle', 'overview'], default: 'battle', description: 'overview = small trees and houses (town overviews).' },
        adventure: { type: 'string', description: 'Optional adventure (id or name) the map belongs to.' },
      },
      required: ['campaign', 'name'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: (a, { deps }) => {
      const st = findCampaign(a.campaign);
      const adv = findAdventure(st, a.adventure);
      const name = String(a.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 120);
      if (!name) toolFail('"name" is required.');
      const cols = a.cols === undefined ? 30 : Number(a.cols);
      const rows = a.rows === undefined ? 20 : Number(a.rows);
      if (![cols, rows].every((v) => Number.isInteger(v) && v >= 6 && v <= 80) || cols * rows > 3600) toolFail('cols and rows must be whole numbers 6–80 with cols × rows ≤ 3600.');
      if (a.biome !== undefined && !BIOMES.includes(a.biome)) toolFail(`biome must be one of ${BIOMES.join(', ')}.`);
      if (a.time !== undefined && !TIMES.includes(a.time)) toolFail(`time must be one of ${TIMES.join(', ')}.`);
      if (a.scale !== undefined && !['battle', 'overview'].includes(a.scale)) toolFail('scale must be battle or overview.');
      // Karte wie newMap() in public/js/components.js, dazu built (Kartenbauer) – das Kartenbild entsteht beim Übernehmen
      const id = store.newId();
      const map = {
        id,
        name,
        kind: 'battle',
        assetId: null,
        createdAt: Date.now(),
        grid: { size: CELL, offsetX: 0, offsetY: 0, feet: 5, show: true, color: '#000000', opacity: 0.35 },
        fog: { enabled: false, ops: [] },
        lighting: { enabled: false, ambient: 0.15 },
        tokens: {},
        lights: {},
        aoes: {},
        drawings: {},
        notes: '',
        built: true,
        ...(adv ? { adventureIds: [adv.id] } : {}),
      };
      deps.broadcast(st.id, [{ t: 'set', p: ['maps', id], v: map }]);
      const scene = emptyScene(cols, rows, a.biome || 'meadow');
      if (a.time) scene.time = a.time;
      if (a.scale === 'overview') scene.scale = 'overview';
      writeScene(deps, st, map, scene);
      return text({ map: { id, name, cols, rows, biome: scene.biome, adventure: adv?.name || null }, next: 'Build the plan with edit_plan (or generate), check it with preview.' });
    },
  },
  {
    name: 'get_plan',
    title: 'Read a map plan',
    description: 'Returns the plan of one floor in squares: rooms (shape, position, surface, theme), walls, doors/windows, objects (piece id, centre, rotation …), labels; on the ground floor also terrain strokes, fill areas and fields. Element ids are stable and used by edit_plan. Big maps: use detail "summary" or region/limit.',
    inputSchema: {
      type: 'object',
      properties: {
        campaign: CAMPAIGN,
        map: MAP,
        floor: FLOOR,
        detail: { type: 'string', enum: ['full', 'summary'], default: 'full', description: 'summary = rooms plus object counts per piece.' },
        region: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } }, description: 'Only objects whose centre lies in this rectangle (squares).' },
        limit: { type: 'integer', minimum: 1, maximum: 6000, default: 400, description: 'Maximum number of objects listed.' },
      },
      required: ['campaign', 'map'],
      additionalProperties: false,
    },
    annotations: RO,
    run: async (a, { deps }) => {
      const st = findCampaign(a.campaign);
      const map = findMap(st, a.map);
      const scene = planOf(deps, st, map);
      return text(planView(scene, map, await catalog(), { floor: a.floor ?? 0, region: a.region, limit: a.limit, detail: a.detail }));
    },
  },
  {
    name: 'edit_plan',
    title: 'Edit a map plan',
    description: `Applies a list of operations to the plan of a map-builder map – atomically: if one operation fails, nothing is saved and the error names the operation. Returns the ids of new elements and warnings (e.g. overlapping furniture). Set preview: true to get the schematic picture right away.\n\n${OPS_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        campaign: CAMPAIGN,
        map: MAP,
        floor: FLOOR,
        operations: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_OPS,
          description: 'Operations, applied in order. See the tool description for the fields of each op.',
          items: {
            type: 'object',
            properties: {
              op: { type: 'string', enum: OP_NAMES },
              id: { type: 'string', description: 'Element id (to change/remove), or your own id for a new element.' },
              floor: FLOOR,
              x: { type: 'number' },
              y: { type: 'number' },
              w: { type: 'number' },
              h: { type: 'number' },
              cx: { type: 'number' },
              cy: { type: 'number' },
              r: { type: 'number' },
              rx: { type: 'number' },
              ry: { type: 'number' },
              x1: { type: 'number' },
              y1: { type: 'number' },
              x2: { type: 'number' },
              y2: { type: 'number' },
              dx: { type: 'number' },
              dy: { type: 'number' },
              points: { type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } },
              shape: { type: 'string', enum: ['rect', 'circle', 'ellipse', 'polygon'] },
              surface: { type: 'string', enum: FLOORS },
              theme: { type: 'string', description: `Room theme: ${THEME_KEYS.join(', ')} ("" clears).` },
              items: { type: 'array', items: { type: 'object', properties: { piece: { type: 'string' }, count: { type: 'integer' }, at: { type: 'string', enum: ['wall', 'corner', 'center', 'floor'] }, seats: { type: 'string' }, seat_count: { type: 'integer' } }, required: ['piece'] } },
              piece: { type: 'string', description: 'Catalogue id from the catalog tool.' },
              room: { type: 'string', description: 'Room id (for add_opening, place against a wall, furnish_room).' },
              side: { type: 'string', enum: ['north', 'east', 'south', 'west'] },
              against: { type: 'string', enum: ['north', 'east', 'south', 'west'] },
              at: { type: 'number', description: 'Position along a room wall in squares.' },
              at_center: { type: 'boolean' },
              kind: { type: 'string', description: 'Kind of wall, opening, terrain, fill or label – see the op.' },
              orientation: { type: 'string', enum: ['horizontal', 'vertical'] },
              angle: { type: 'number' },
              width: { type: 'number' },
              rot: { type: 'number' },
              turn: { type: 'number' },
              scale: { type: 'number' },
              variant: { type: 'integer' },
              flip: { type: 'boolean' },
              open: { type: 'boolean' },
              locked: { type: 'boolean' },
              ruin: { type: 'boolean' },
              timber: { type: 'boolean' },
              rail: { type: 'boolean' },
              thickness: { type: 'number' },
              wall_thickness: { type: 'number' },
              material: { type: 'string', enum: ['stone', 'wood'] },
              text: { type: 'string' },
              size: { type: 'string', enum: LABEL_SIZES },
              tone: { type: 'string', enum: ['ink', 'light'] },
              ground: { type: 'string', enum: GROUND_KINDS },
              level: { type: 'integer', minimum: 1, maximum: 3 },
              erase: { type: 'boolean' },
              ref: { type: 'string' },
              density: { type: 'number' },
              crop: { type: 'string', enum: CROPS },
              border: { type: 'string', enum: FIELD_BORDERS },
              which: { type: 'string', enum: ['upper', 'basement'] },
              cols: { type: 'integer' },
              rows: { type: 'integer' },
              biome: { type: 'string', enum: BIOMES },
              time: { type: 'string', enum: [...TIMES, 'none'] },
              still: { type: 'boolean' },
              seed: { type: 'integer' },
              keep_furniture: { type: 'boolean' },
              move_contents: { type: 'boolean' },
              name: { type: 'string' },
            },
            required: ['op'],
          },
        },
        preview: { type: 'boolean', default: false, description: 'Also return the schematic preview of the edited floor.' },
      },
      required: ['campaign', 'map', 'operations'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: async (a, { deps }) => {
      const st = findCampaign(a.campaign);
      const map = findMap(st, a.map);
      const cat = await catalog();
      const floor = a.floor ?? 0;
      const scene = planOf(deps, st, map);
      storeyOf(scene, floor);
      const { scene: next, results, warnings } = applyOps(scene, a.operations, cat, { floor });
      writeScene(deps, st, map, next);
      const f = storeyOf(next, floor);
      const res = { ok: true, results, ...(warnings.length ? { warnings } : {}), floor_now: { rooms: f.rooms.length, walls: f.walls.length, openings: f.openings.length, objects: f.objects.length }, note: APPLY_HINT };
      if (!a.preview) return text(res);
      return withPreview(res, next, floor, cat, map);
    },
  },
  {
    name: 'preview',
    title: 'Schematic preview',
    description: 'Renders a schematic PNG of one floor of the plan: grid with square coordinates on the edges, rooms filled by surface (R1, R2 … = rooms, see legend), thick walls, doors (brown), windows (blue), secret doors (purple), objects as rotated rectangles at their real footprint with numbers per piece type (legend in the text; dark edge = back of the piece, yellow outline = light source), water, roads, paths, fill areas (dashed) and labels. This is not the final map image – that is rendered in the browser. Optionally also returns the last applied map image.',
    inputSchema: {
      type: 'object',
      properties: {
        campaign: CAMPAIGN,
        map: MAP,
        floor: FLOOR,
        scale: { type: 'integer', minimum: 8, maximum: 60, default: 28, description: 'Pixels per square (the image is capped at 2000 px).' },
        include_map_image: { type: 'boolean', default: false, description: 'Also return the applied map image (if the map has one; it may be outdated).' },
      },
      required: ['campaign', 'map'],
      additionalProperties: false,
    },
    annotations: RO,
    run: async (a, { deps }) => {
      const st = findCampaign(a.campaign);
      const map = findMap(st, a.map);
      const scene = planOf(deps, st, map);
      const cat = await catalog();
      storeyOf(scene, a.floor ?? 0);
      const r = await withPreview({ map: { id: map.id, name: map.name } }, scene, a.floor ?? 0, cat, map, a.scale);
      if (a.include_map_image) {
        const asset = map.assetId && st.assets?.[map.assetId];
        if (!asset) r.content.push({ type: 'text', text: 'The map has no applied map image yet.' });
        else {
          try {
            const { default: sharp } = await import('sharp');
            const buf = await sharp(path.join(store.uploadsDir(st.id), path.basename(asset.file))).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
            r.content.push({ type: 'text', text: scene.unbaked ? 'Applied map image (OUTDATED – the plan changed since):' : 'Applied map image:' }, { type: 'image', data: buf.toString('base64'), mimeType: 'image/jpeg' });
          } catch {
            r.content.push({ type: 'text', text: 'The applied map image could not be read.' });
          }
        }
      }
      return r;
    },
  },
  {
    name: 'list_generators',
    title: 'List map generators',
    description: 'Lists the built-in map generators (tavern/building, dungeon, crypt, cave, ruin, outdoor encounter, town quarter, ship, castle, tower, settlement, region) with their parameters and allowed values. Use with generate.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: RO,
    run: async () => text({ generators: await generatorList() }),
  },
  {
    name: 'generate',
    title: 'Generate a map',
    description: 'Builds a complete plan with a built-in generator (see list_generators) and stores it as the plan of the map (the map size comes from the generator). Rooms with a theme are furnished right away; fill areas (forests, houses …) are filled when the map is opened in the map builder. Replacing a plan that already has content needs replace: true. Afterwards you can refine the result with edit_plan.',
    inputSchema: {
      type: 'object',
      properties: {
        campaign: CAMPAIGN,
        map: MAP,
        kind: { type: 'string', description: 'Generator kind from list_generators, e.g. building, dungeon, crypt, cave, ruin, outdoor, quarter, ship, castle, tower, settlement, region.' },
        params: { type: 'object', description: 'Generator parameters (keys and values from list_generators); missing ones use the defaults.' },
        seed: { type: 'integer', minimum: 0, description: 'Random seed (same seed and params = same map).' },
        replace: { type: 'boolean', default: false, description: 'Must be true to replace a plan that already has content.' },
        preview: { type: 'boolean', default: false, description: 'Also return the schematic preview.' },
      },
      required: ['campaign', 'map', 'kind'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    run: async (a, { deps }) => {
      const st = findCampaign(a.campaign);
      const map = findMap(st, a.map);
      const old = planOf(deps, st, map);
      const filled = ['rooms', 'walls', 'objects', 'water', 'roads', 'paths', 'fills', 'cave', 'labels'].some((k) => old[k]?.length) || old.uppers?.length || old.lowers?.length;
      if (filled && a.replace !== true) toolFail(`Map "${map.name}" already has a plan with content. Pass replace: true to overwrite it, or create a new map with create_map.`);
      const cat = await catalog();
      const seed = Number.isInteger(a.seed) && a.seed >= 0 ? a.seed % 1e9 : Math.floor(Math.random() * 1e9);
      const lang = st.display?.lang === 'de' ? 'de' : 'en';
      const gen = await generateInWorker({ kind: String(a.kind || ''), params: a.params && typeof a.params === 'object' ? a.params : {}, seed, packs: activePacks(), lang });
      const { scene, params, furnished } = gen;
      // Während des Rechnens im Kartenbauer gebaut? Dann ebenfalls nur mit replace ersetzen
      const now = planOf(deps, st, map);
      if (!filled && a.replace !== true && ['rooms', 'walls', 'objects', 'water', 'roads', 'paths', 'fills', 'cave', 'labels'].some((k) => now[k]?.length)) toolFail(`Map "${map.name}" got content while generating. Pass replace: true to overwrite it.`);
      writeScene(deps, st, map, scene);
      const res = { ok: true, kind: a.kind, seed, params, size: { cols: scene.cols, rows: scene.rows }, floors: { uppers: scene.uppers?.length || 0, basements: scene.lowers?.length || 0 }, rooms: scene.rooms.length, objects: scene.objects.length, furnished_objects: furnished, ...(scene._populate ? { note_fill: 'Fill areas (trees, rocks, houses …) are filled when the map is opened in the map builder.' } : {}), note: APPLY_HINT };
      if (!a.preview) return text(res);
      return withPreview(res, scene, 0, cat, map);
    },
  },
  {
    name: 'guide',
    title: 'How to build good maps',
    description: 'Short manual: workflow, coordinate system, sizes, rules of thumb for good battle maps and a complete example (a tavern). Read it once before building.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: RO,
    run: () => text(GUIDE),
  },
];

// Generatoren im eigenen Thread (große Karten brauchen Sekunden), höchstens zwei gleichzeitig, nach 60 s abgebrochen
let generating = 0;
async function generateInWorker(data) {
  if (generating >= 2) toolFail('Two maps are being generated right now – try again in a moment.');
  generating++;
  try {
    const r = await new Promise((resolve, reject) => {
      const w = new Worker(new URL('./mcp-gen-worker.js', import.meta.url), { workerData: data, resourceLimits: { maxOldGenerationSizeMb: 512 } });
      const timer = setTimeout(() => {
        w.terminate();
        reject(new ToolError('The generator took longer than 60 s and was stopped – try smaller parameters.'));
      }, 60_000);
      w.once('message', (m) => (clearTimeout(timer), resolve(m)));
      w.once('error', (e) => (clearTimeout(timer), reject(e)));
      w.once('exit', (code) => (clearTimeout(timer), reject(new ToolError(`The generator stopped unexpectedly (${code}).`))));
    });
    if (!r.ok) toolFail(r.plan ? r.message : `The generator failed: ${r.message}`);
    return r;
  } finally {
    generating--;
  }
}

/** Antwort mit Vorschaubild und Legende. */
async function withPreview(res, scene, floor, cat, map, scale) {
  const { previewPng } = await import('./mcp-preview.js');
  const f = Number(floor) || 0;
  const p = await previewPng(scene, f, cat, { scale, title: `${map.name}${f ? ` – floor ${f}` : ''}` });
  return {
    content: [
      { type: 'text', text: JSON.stringify(res) },
      { type: 'image', data: p.png.toString('base64'), mimeType: 'image/png' },
      { type: 'text', text: `Preview ${p.width}×${p.height} px, ${p.pxPerSquare} px per square; map origin (0, 0) at pixel (${p.origin[0]}, ${p.origin[1]}). Rooms: ${p.legend.rooms.join('; ') || 'none'}. Pieces: ${p.legend.pieces.join('; ') || 'none'}.` },
    ],
  };
}
