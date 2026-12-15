// Einrichtung einer Szene (scene.setup): was beim Aktivieren im Spiel automatisch geladen wird – Stockwerk der
// Szenenkarte, Tageszeit bzw. Licht, Tischausschnitt und was das Spieler-Display zeigt. Alles optional; ohne Angabe
// bleibt es wie bisher.
//   setup = { floor?: Zahl, time?: 'day'|'dusk'|'night', lighting?: { enabled, ambient },
//             tableView?: { cx, cy, zoom, fit }, player?: { mode: 'auto'|'keep'|'blank'|'scene'|'map'|'image', mapId?, rect?, assetId? } }
// Licht und Tageszeit verändern die Karte nicht: Beim Aktivieren landet die Überlagerung in display.sceneSetup
// ({ sessionId, sceneId, mapId, lighting }), und die Anzeigen legen sie beim Zeichnen über die Karte (sceneLitMap) –
// dieselbe Karte kann so in einer Szene am Tag, in der nächsten bei Nacht liegen. Der Nebel bleibt gemeinsam je Karte.
// Ohne DOM, damit es sich ohne Browser testen lässt.
import { tableViewPatch } from './table-view.js';
import { hasFloors, upperCount, lowerCount, shownFloor } from './floors.js';
import { sceneEncounterIds, sceneEncounterFloor, playedDoneOps } from '../../shared/sessions.js';

export const TIMES = ['day', 'dusk', 'night'];
// Grundhelligkeit je Tageszeit – dieselben Werte wie beim Übernehmen im Kartenbauer (Abend 0,5, Nacht 0,2, Tag hell)
export const TIME_LIGHTING = { day: { enabled: false, ambient: 1 }, dusk: { enabled: true, ambient: 0.5 }, night: { enabled: true, ambient: 0.2 } };
export const PLAYER_MODES = ['auto', 'keep', 'blank', 'scene', 'map', 'image'];

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Rechteck in Kartenkoordinaten ({ x, y, w, h }) oder null, wenn unbrauchbar. */
export function validRect(r) {
  if (!r || typeof r !== 'object' || ![r.x, r.y, r.w, r.h].every(num) || r.w < 1 || r.h < 1) return null;
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}

/** Licht, das die Szene über ihre Karte legt ({ enabled, ambient }), oder null (Karte wie eingestellt). */
export function sceneLighting(setup) {
  const l = setup?.lighting;
  if (l && typeof l === 'object') return { enabled: !!l.enabled, ambient: num(l.ambient) ? clamp01(l.ambient) : 0.15 };
  const t = TIME_LIGHTING[setup?.time];
  return t ? { ...t } : null;
}

/** Wirksame Beleuchtung: die der Karte, von der Szene überlagert (übrige Felder wie „indoor“ bleiben von der Karte). */
export function effectiveLighting(mapLighting, override) {
  return override ? { ...(mapLighting || {}), ...override } : mapLighting;
}

const lit = new WeakMap();
/**
 * Die Karte mit dem Licht der aktiven Szene (overlay = activeSceneOverlay(st)), wenn es für diese Karte gilt – sonst
 * die Karte selbst. map ist die gezeigte Karte (floorMap). Die Sicht liest bei jedem Zugriff frisch.
 * Ersetzt wird nur die Grundbeleuchtung (enabled, ambient). Lichtquellen der Karte (Fackeln, Lampen) wirken weiter,
 * solange die Szene Dunkelheit hat (Abend, Nacht, eigene Helligkeit). Bei „Tag“ gibt es keine Dunkelheit – eine neue
 * Fackel ist dann nicht zu sehen; das ist gewollt. Stellt die Spielleitung das Licht der Karte ausdrücklich um
 * (Karteneinstellungen), gilt ab da wieder das der Karte (dropSceneLightOps).
 */
export function sceneLitMap(map, overlay) {
  if (!map || !overlay?.lighting || overlay.mapId !== map.id) return map;
  let e = lit.get(map);
  if (!e) {
    e = { ov: null };
    e.proxy = new Proxy(map, { get: (t, k) => (k === 'lighting' ? effectiveLighting(t.lighting, e.ov) : t[k]) });
    lit.set(map, e);
  }
  e.ov = overlay.lighting;
  return e.proxy;
}

/**
 * Ops: Licht der Szene für diese Karte fallen lassen (LED-Stimmung bleibt) – wenn die Spielleitung das Licht der Karte
 * von Hand umstellt, gilt das, nicht mehr die Vorgabe der Szene.
 */
export function dropSceneLightOps(st, mapId) {
  const ov = st?.display?.sceneSetup;
  if (!ov?.lighting || ov.mapId !== mapId) return [];
  return [{ t: 'set', p: ['display', 'sceneSetup', 'lighting'], v: null }];
}

/** Stockwerk, das die Szene vorgibt (auf die vorhandenen begrenzt), oder null. */
export function sceneFloor(map, setup) {
  if (!map || !hasFloors(map) || !num(setup?.floor)) return null;
  return Math.max(-lowerCount(map), Math.min(upperCount(map), Math.trunc(setup.floor)));
}

/**
 * Stockwerk, auf dem eine Begegnung der Szene stattfindet – nur bei Karten mit mehreren Stockwerken, sonst null.
 * Ohne eigene Angabe (scene.encounterFloors) das Stockwerk der Einrichtung, sonst das Erdgeschoss.
 */
export function encounterFloor(map, sc, encId) {
  if (!map || !hasFloors(map)) return null;
  const own = sceneEncounterFloor(sc, encId);
  const f = own ?? sceneFloor(map, sc?.setup) ?? 0;
  return Math.max(-lowerCount(map), Math.min(upperCount(map), f));
}

/**
 * Begegnungen der Szene für das Panel im Spiel: [{ id, floor, here }] – here: auf dem gezeigten Stockwerk (bzw. die
 * Karte hat keine Stockwerke). Die des gezeigten Stockwerks zuerst, sonst in der geplanten Reihenfolge.
 */
export function sceneEncounters(st, sc) {
  const map = st.maps?.[sc?.mapId];
  const shown = map && hasFloors(map) ? shownFloor(map) : null;
  const list = sceneEncounterIds(sc)
    .filter((id) => st.encounters?.[id])
    .map((id) => {
      const floor = encounterFloor(map, sc, id);
      return { id, floor, here: floor === null || floor === shown };
    });
  return [...list.filter((x) => x.here), ...list.filter((x) => !x.here)];
}

/** Tischausschnitt der Szene als Werte für display.table ({} = wie zuletzt auf dem Tisch). */
export function sceneTableView(setup) {
  const v = setup?.tableView;
  if (!v || typeof v !== 'object') return {};
  if (v.fit) return { fit: true };
  if (!num(v.cx) || !num(v.cy)) return {};
  return { cx: v.cx, cy: v.cy, zoom: num(v.zoom) && v.zoom > 0 ? v.zoom : 1, fit: false };
}

const isImage = (a) => !!a && (!a.kind || a.kind === 'image');

/**
 * Was das Spieler-Display beim Aktivieren zeigt – Werte für display.player oder null (bleibt, wie es ist).
 * Ohne Vorgabe ('auto') wie bisher: das erste Handout der Szene; ohne Handout bei einer Reise-/Weltkarte diese.
 */
export function scenePlayerPatch(st, sc) {
  const p = sc?.setup?.player || {};
  switch (p.mode) {
    case 'keep':
      return null;
    case 'blank':
      return { mode: 'blank', sceneId: null };
    case 'scene':
    case 'map': {
      const id = p.mode === 'scene' ? sc.mapId : p.mapId;
      return st.maps?.[id] ? { mode: 'map', mapId: id, rect: validRect(p.rect) } : null;
    }
    case 'image': {
      const a = st.assets?.[p.assetId];
      return isImage(a) ? { mode: 'image', assetId: a.id, caption: a.name || '' } : null;
    }
    default: {
      const first = (sc?.assetIds || []).map((id) => st.assets?.[id]).find(isImage);
      if (first) return { mode: 'image', assetId: first.id, caption: first.name || '' };
      // Reise-/Weltkarte als Szenenkarte: ohne Handout sehen die Spieler sie auch auf dem Spieler-Display
      const m = st.maps?.[sc?.mapId];
      return m && (m.places || m.travel || m.terrain) ? { mode: 'map', mapId: m.id, rect: null } : null;
    }
  }
}

/**
 * Überlagerung für display.sceneSetup (oder null): eigenes Licht (nur mit Karte) und LED-Stimmung der Szene. Die
 * Stimmung gilt auch ohne Karte; der Server liest sie für die LED-Streifen (server/wled.js moodFor).
 */
export function sceneOverlay(sessionId, sc, map) {
  const lighting = map ? sceneLighting(sc?.setup) : null;
  const ledMood = typeof sc?.setup?.ledMood === 'string' && sc.setup.ledMood ? sc.setup.ledMood : null;
  if (!lighting && !ledMood) return null;
  return { sessionId, sceneId: sc.id, mapId: map?.id || null, lighting: lighting || null, ...(ledMood ? { ledMood } : {}) };
}

/**
 * Ops, um eine Szene im Spiel zu aktivieren: aktuelle Szene setzen, Karte (mit Stockwerk und Tischausschnitt) auf den
 * Tisch, Licht und LED-Stimmung der Szene als Überlagerung, Spieler-Display. Eine Karte ohne Kartenbild kommt nicht auf
 * den Tisch (bliebe schwarz). Szenen ohne Karte lassen den Tisch, wie er ist; die Überlagerung gehört immer zur Szene.
 */
export function activateSceneOps(st, sessionId, sceneId, { now = Date.now() } = {}) {
  const s = st.sessions?.[sessionId];
  const sc = s?.scenes?.[sceneId];
  if (!sc) return [];
  const setup = sc.setup || {};
  // Vorher begonnene Szenen gelten als gespielt; die neue ist ab jetzt begonnen
  const ops = [...playedDoneOps(st, sessionId, sceneId), { t: 'set', p: ['sessions', sessionId, 'currentSceneId'], v: sceneId }];
  if (!sc.playedAt) ops.push({ t: 'set', p: ['sessions', sessionId, 'scenes', sceneId, 'playedAt'], v: now });
  const map = st.maps?.[sc.mapId];
  if (map) {
    // Ohne Angabe der Szene ins Erdgeschoss – sonst bliebe das Stockwerk einer vorigen Szene stehen
    const f = hasFloors(map) ? (sceneFloor(map, setup) ?? 0) : null;
    if (f !== null && f !== shownFloor(map)) ops.push({ t: 'set', p: ['maps', map.id, 'floor'], v: f });
    if (map.assetId) ops.push({ t: 'merge', p: ['display', 'table'], v: tableViewPatch(st, map.id, { blackout: false, ...sceneTableView(setup) }) });
  }
  // Überlagerung immer neu: Licht und LED-Stimmung dieser Szene, sonst keine (auch ohne Karte – das Licht der vorigen
  // Szene gilt dann nicht weiter, die LED-Stimmung der Szene schon)
  ops.push({ t: 'set', p: ['display', 'sceneSetup'], v: sceneOverlay(sessionId, sc, map || null) });
  const pl = scenePlayerPatch(st, sc);
  if (pl) ops.push({ t: 'merge', p: ['display', 'player'], v: pl });
  return ops;
}

/**
 * Zustand, wie er nach dem Aktivieren aussähe – für die Probe-Ansicht in der Vorbereitung. Verändert st nicht; die
 * betroffenen Teile (Karte, display) sind Kopien.
 */
export function previewState(st, sessionId, sceneId) {
  const sc = st.sessions?.[sessionId]?.scenes?.[sceneId];
  if (!sc) return st;
  const map = st.maps?.[sc.mapId];
  const maps = { ...st.maps };
  const f = map && hasFloors(map) ? (sceneFloor(map, sc.setup) ?? 0) : null;
  if (map && f !== null) maps[map.id] = { ...map, floor: f };
  // Die Überlagerung gilt nur für die aktive Session und deren aktuelle Szene (activeSceneOverlay) – in der Probe also
  // so tun, als liefe diese Szene; sonst bliebe die Karte in der Probe hell
  const display = { ...st.display, sessionId, table: { ...st.display?.table }, player: { ...st.display?.player } };
  display.sceneSetup = sceneOverlay(sessionId, sc, map || null);
  const sessions = { ...st.sessions, [sessionId]: { ...st.sessions[sessionId], currentSceneId: sceneId } };
  if (map) {
    display.table = { ...display.table, mapId: map.id, blackout: false, ...savedOrScene(st, map, sc.setup) };
  }
  const pl = scenePlayerPatch(st, sc);
  if (pl) display.player = { ...display.player, ...pl };
  return { ...st, maps, display, sessions };
}

// Tischausschnitt für die Probe: der der Szene, sonst der zuletzt gemerkte der Karte
function savedOrScene(st, map, setup) {
  const t = tableViewPatch(st, map.id, sceneTableView(setup));
  return { cx: t.cx ?? st.display.table.cx, cy: t.cy ?? st.display.table.cy, zoom: t.zoom ?? st.display.table.zoom ?? 1, fit: t.fit ?? !!st.display.table.fit };
}

/**
 * Async-Funktion, die nicht doppelt laufen darf (z.B. Szene aktivieren: doppeltes Tippen öffnete sonst zwei
 * Rückfragen). Solange ein Aufruf läuft, liefern weitere sofort busyValue.
 */
export function oneAtATime(fn, busyValue = false) {
  let running = false;
  return async (...args) => {
    if (running) return busyValue;
    running = true;
    try {
      return await fn(...args);
    } finally {
      running = false;
    }
  };
}
