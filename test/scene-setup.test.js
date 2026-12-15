// Szenen-Einrichtung (scene.setup): Licht als Überlagerung ohne Änderung der Karte, Ops beim Aktivieren einer Szene,
// Spieler-Display (Übersichtskarte mit Ausschnitt, Handout, erstes Handout wie bisher), Probe-Zustand ohne Änderungen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps } from '../shared/ops.js';
import { floorMap } from '../public/js/floors.js';
import { activeSceneOverlay } from '../shared/sessions.js';
import { sceneOverlay, sceneLighting, effectiveLighting, sceneLitMap, activateSceneOps, scenePlayerPatch, previewState, sceneTableView, validRect, TIME_LIGHTING } from '../public/js/scene-setup.js';

function campaign() {
  return {
    maps: {
      m1: { id: 'm1', name: 'Gasthaus', assetId: 'img1', width: 1000, height: 800, lighting: { enabled: false, ambient: 0.15, indoor: true }, uppers: [{ assetId: 'img2', lighting: { enabled: true, ambient: 0.6 } }], fog: { enabled: true, ops: [] } },
      world: { id: 'world', name: 'Weltkarte', assetId: 'img3', width: 4000, height: 3000, kind: 'world' },
    },
    assets: { h1: { id: 'h1', name: 'Brief', kind: 'image' }, pdf: { id: 'pdf', name: 'Regeln', kind: 'pdf' }, h2: { id: 'h2', name: 'Steckbrief', kind: 'image' } },
    sessions: {
      s1: {
        id: 's1',
        mapIds: ['m1'],
        scenes: {
          a: { id: 'a', order: 1, mapId: 'm1', assetIds: ['pdf', 'h1'] },
          b: { id: 'b', order: 2, mapId: 'm1', assetIds: ['h1'], setup: { floor: 1, time: 'night', tableView: { cx: 300, cy: 200, zoom: 0.5 }, player: { mode: 'map', mapId: 'world', rect: { x: 100, y: 100, w: 800, h: 450 } } } },
          c: { id: 'c', order: 3, mapId: null, assetIds: [], setup: { player: { mode: 'image', assetId: 'h2' } } },
        },
      },
    },
    display: { sessionId: 's1', table: { mapId: null, cx: 0, cy: 0, zoom: 1, fit: false, blackout: true, views: {} }, player: { mode: 'blank' } },
  };
}

test('Licht der Szene: Tageszeit als Vorgabe, eigenes Licht hat Vorrang, ohne Angabe die Karte', () => {
  assert.equal(sceneLighting(undefined), null);
  assert.equal(sceneLighting({}), null);
  assert.deepEqual(sceneLighting({ time: 'night' }), TIME_LIGHTING.night);
  assert.deepEqual(sceneLighting({ time: 'day' }), { enabled: false, ambient: 1 });
  assert.deepEqual(sceneLighting({ time: 'night', lighting: { enabled: true, ambient: 0.4 } }), { enabled: true, ambient: 0.4 });
  assert.deepEqual(sceneLighting({ lighting: { enabled: true, ambient: 7 } }), { enabled: true, ambient: 1 }, 'auf 0…1 begrenzt');
  assert.equal(sceneLighting({ time: 'mittags' }), null, 'unbekannte Tageszeit: wie die Karte');
  // übrige Felder (innen/außen) bleiben von der Karte
  assert.deepEqual(effectiveLighting({ enabled: false, ambient: 0.15, indoor: true }, { enabled: true, ambient: 0.2 }), { enabled: true, ambient: 0.2, indoor: true });
  assert.deepEqual(effectiveLighting({ enabled: true }, null), { enabled: true });
});

test('Überlagerung: gilt nur für die Karte der Szene, die Karte selbst bleibt unverändert', () => {
  const st = campaign();
  const raw = st.maps.m1;
  const ov = { sessionId: 's1', sceneId: 'b', mapId: 'm1', lighting: { enabled: true, ambient: 0.2 } };
  const lit = sceneLitMap(floorMap(raw), ov);
  assert.equal(lit.lighting.enabled, true);
  assert.equal(lit.lighting.ambient, 0.2);
  assert.equal(lit.lighting.indoor, true);
  assert.equal(lit.name, 'Gasthaus', 'alles andere wie die Karte');
  assert.equal(raw.lighting.enabled, false, 'Karte unverändert');
  assert.equal(sceneLitMap(floorMap(st.maps.world), ov), st.maps.world, 'andere Karte: ohne Überlagerung');
  assert.equal(sceneLitMap(raw, null), raw);
  // im Obergeschoss gilt die Überlagerung ebenso
  raw.floor = 1;
  assert.equal(sceneLitMap(floorMap(raw), ov).lighting.ambient, 0.2);
  assert.equal(floorMap(raw).lighting.ambient, 0.6, 'Stockwerk selbst unverändert');
  // dieselbe Sicht liest frisch, wenn sich die Überlagerung ändert
  const again = sceneLitMap(floorMap(raw), { ...ov, lighting: { enabled: false, ambient: 1 } });
  assert.equal(again.lighting.enabled, false);
});

test('Aktivieren ohne Einrichtung: wie bisher – Karte auf den Tisch, erstes Bild-Handout aufs Spieler-Display', () => {
  const st = campaign();
  const ops = activateSceneOps(st, 's1', 'a');
  applyOps(st, ops);
  assert.equal(st.sessions.s1.currentSceneId, 'a');
  assert.equal(st.display.table.mapId, 'm1');
  assert.equal(st.display.table.blackout, false);
  assert.equal(st.display.sceneSetup, null, 'kein eigenes Licht');
  assert.deepEqual(st.display.player, { mode: 'image', assetId: 'h1', caption: 'Brief' }, 'PDF wird übersprungen');
  assert.equal(st.maps.m1.floor, undefined, 'Stockwerk unverändert');
});

test('Aktivieren mit Einrichtung: Stockwerk, Licht, Tischausschnitt, Übersichtskarte mit Ausschnitt', () => {
  const st = campaign();
  applyOps(st, activateSceneOps(st, 's1', 'b'));
  assert.equal(st.maps.m1.floor, 1);
  assert.deepEqual(st.display.sceneSetup, { sessionId: 's1', sceneId: 'b', mapId: 'm1', lighting: TIME_LIGHTING.night });
  assert.equal(st.maps.m1.lighting.enabled, false, 'Karte unverändert (nur Überlagerung)');
  assert.equal(st.display.table.mapId, 'm1');
  assert.equal(st.display.table.cx, 300);
  assert.equal(st.display.table.cy, 200);
  assert.equal(st.display.table.zoom, 0.5);
  assert.equal(st.display.table.fit, false);
  assert.deepEqual(st.display.player, { mode: 'map', mapId: 'world', rect: { x: 100, y: 100, w: 800, h: 450 } });
  // danach Szene ohne Licht auf derselben Karte: Überlagerung fällt weg
  applyOps(st, activateSceneOps(st, 's1', 'a'));
  assert.equal(st.display.sceneSetup, null);
  assert.equal(st.maps.m1.floor, 0, 'Szene ohne Stockwerksangabe: zurück ins Erdgeschoss');
});

test('Aktivieren einer Szene ohne Karte: Tisch bleibt, Überlagerung der neuen Szene, Handout aus der Einrichtung', () => {
  const st = campaign();
  applyOps(st, activateSceneOps(st, 's1', 'b'));
  const table = structuredClone(st.display.table);
  const ops = activateSceneOps(st, 's1', 'c');
  assert.ok(!ops.some((o) => o.p[1] === 'table'));
  applyOps(st, ops);
  assert.deepEqual(st.display.table, table);
  assert.equal(st.display.sceneSetup, null, 'Licht der vorigen Szene gilt nicht weiter');
  // LED-Stimmung ohne Karte wird gesetzt
  st.sessions.s1.scenes.c.setup.ledMood = 'cave';
  applyOps(st, activateSceneOps(st, 's1', 'c'));
  assert.deepEqual(st.display.sceneSetup, { sessionId: 's1', sceneId: 'c', mapId: null, lighting: null, ledMood: 'cave' });
  assert.equal(st.display.player.mode, 'image');
  assert.equal(st.display.player.assetId, 'h2');
  assert.deepEqual(activateSceneOps(st, 's1', 'gibtsnicht'), []);
});

test('Spieler-Display: nicht ändern, leer, Szenenkarte, fehlende Karte', () => {
  const st = campaign();
  const sc = (player) => ({ id: 'x', mapId: 'm1', assetIds: ['h1'], setup: { player } });
  assert.equal(scenePlayerPatch(st, sc({ mode: 'keep' })), null);
  assert.deepEqual(scenePlayerPatch(st, sc({ mode: 'blank' })), { mode: 'blank', sceneId: null });
  assert.deepEqual(scenePlayerPatch(st, sc({ mode: 'scene', rect: { x: 0, y: 0, w: 0, h: 5 } })), { mode: 'map', mapId: 'm1', rect: null }, 'unbrauchbarer Ausschnitt = ganze Karte');
  assert.equal(scenePlayerPatch(st, sc({ mode: 'map', mapId: 'weg' })), null);
  assert.equal(scenePlayerPatch(st, sc({ mode: 'image', assetId: 'pdf' })), null);
  assert.equal(validRect({ x: 1, y: 2, w: 3 }), null);
});

test('Tischausschnitt: ganze Karte, Mitte mit Größe, sonst wie zuletzt', () => {
  assert.deepEqual(sceneTableView({ tableView: { fit: true, cx: 5 } }), { fit: true });
  assert.deepEqual(sceneTableView({ tableView: { cx: 1, cy: 2 } }), { cx: 1, cy: 2, zoom: 1, fit: false });
  assert.deepEqual(sceneTableView({ tableView: { cx: 'a' } }), {});
  assert.deepEqual(sceneTableView({}), {});
});

test('Probe-Zustand: zeigt die Einrichtung, ändert aber nichts am Original', () => {
  const st = campaign();
  const before = structuredClone(st);
  const p = previewState(st, 's1', 'b');
  assert.deepEqual(st, before, 'Original unverändert');
  assert.equal(p.maps.m1.floor, 1);
  assert.equal(p.display.sceneSetup.lighting.ambient, TIME_LIGHTING.night.ambient);
  assert.equal(p.display.table.mapId, 'm1');
  assert.equal(p.display.table.zoom, 0.5);
  assert.equal(p.display.player.mapId, 'world');
  // Licht greift auch in der Probe: dort gilt die Szene als aktiv (die Überlagerung braucht Session und aktuelle Szene)
  assert.equal(p.sessions.s1.currentSceneId, 'b');
  assert.equal(p.display.sessionId, 's1');
  assert.equal(activeSceneOverlay(p).lighting.ambient, TIME_LIGHTING.night.ambient);
  assert.equal(sceneLitMap(p.maps.m1, activeSceneOverlay(p)).lighting.ambient, TIME_LIGHTING.night.ambient);
});

test('LED-Stimmung der Szene: in der Überlagerung, auch ohne Karte und ohne eigenes Licht', async () => {
  const map = { id: 'm1', lighting: { enabled: false } };
  assert.equal(sceneOverlay('s1', { id: 'c1', setup: {} }, map), null);
  assert.deepEqual(sceneOverlay('s1', { id: 'c1', setup: { ledMood: 'cave' } }, map), { sessionId: 's1', sceneId: 'c1', mapId: 'm1', lighting: null, ledMood: 'cave' });
  assert.equal(sceneOverlay('s1', { id: 'c2', setup: { ledMood: 'fire' } }, null).ledMood, 'fire');
  // Server: Szene vor Karte, Kampf und Verdunkeln gehen vor
  const { moodFor } = await import('../server/wled.js');
  const d = { mode: 'auto', idleMood: 'read', auto: { maps: true, combat: true, blackout: true } };
  const c = { maps: { m1: { ledMood: 'warm' } }, sessions: { s1: { id: 's1', currentSceneId: 'c1' } }, display: { sessionId: 's1', table: { mapId: 'm1' }, sceneSetup: { sessionId: 's1', sceneId: 'c1', ledMood: 'cave' } } };
  assert.equal(moodFor(d, c), 'cave');
  assert.equal(moodFor(d, { ...c, display: { ...c.display, sceneSetup: null } }), 'warm');
  assert.equal(moodFor(d, { ...c, initiative: { started: true } }), 'combat');
  // Überlagerung einer nicht mehr aktiven Session bzw. Szene gilt nicht
  assert.equal(moodFor(d, { ...c, display: { ...c.display, sessionId: null } }), 'warm');
  assert.equal(moodFor(d, { ...c, sessions: { s1: { id: 's1', currentSceneId: 'c2' } } }), 'warm');
});
