// Nachbesserung Szenen (Teil A+B): Überlagerung nur für die aktive Session und Szene, Session-Ende leert sie, von Hand
// umgestelltes Kartenlicht gewinnt, weitergeschobene Szenen (gleiche ID) sind nicht „aktiv“, Aktivieren nicht doppelt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps } from '../shared/ops.js';
import { activeSceneOverlay, isActiveScene, carryOverOps } from '../shared/sessions.js';
import { dropSceneLightOps, oneAtATime, sceneLitMap } from '../public/js/scene-setup.js';
import { endSessionOps } from '../public/js/session-end.js';

const ov = { sessionId: 's1', sceneId: 'a', mapId: 'm1', lighting: { enabled: true, ambient: 0.2 }, ledMood: 'cave' };
function campaign() {
  return {
    maps: { m1: { id: 'm1', lighting: { enabled: false, ambient: 1 } } },
    sessions: { s1: { id: 's1', adventureId: 'x', order: 1, status: 'active', currentSceneId: 'a', scenes: { a: { id: 'a', order: 1, status: 'open' } } } },
    display: { sessionId: 's1', sceneSetup: structuredClone(ov), table: {}, player: {} },
    initiative: {},
  };
}

test('Überlagerung gilt nur für die aktive Session und deren aktuelle Szene', () => {
  const st = campaign();
  assert.deepEqual(activeSceneOverlay(st), ov);
  assert.equal(activeSceneOverlay({ ...st, display: { ...st.display, sessionId: null } }), null, 'nach Session-Ende');
  st.sessions.s1.currentSceneId = 'b';
  assert.equal(activeSceneOverlay(st), null, 'andere Szene aktuell');
  // Anzeigen (ohne Sessions im Zustand): nur die Session zählt
  assert.deepEqual(activeSceneOverlay({ display: st.display }), ov);
  assert.equal(activeSceneOverlay({ display: { ...st.display, sessionId: 's2' } }), null);
  assert.equal(sceneLitMap(st.maps.m1, activeSceneOverlay(st)), st.maps.m1, 'Karte ohne Szenenlicht');
});

test('Session beenden leert die Überlagerung', () => {
  const st = campaign();
  const r = endSessionOps(st, 's1', { carry: false, pause: false, combat: false, next: false }, { now: 5 });
  applyOps(st, r.ops);
  assert.equal(st.display.sceneSetup, null);
  assert.equal(st.display.sessionId, null);
});

test('Von Hand umgestelltes Kartenlicht gewinnt: Szenenlicht fällt weg, LED-Stimmung bleibt', () => {
  const st = campaign();
  assert.deepEqual(dropSceneLightOps(st, 'andere'), []);
  applyOps(st, dropSceneLightOps(st, 'm1'));
  assert.equal(st.display.sceneSetup.lighting, null);
  assert.equal(st.display.sceneSetup.ledMood, 'cave');
  assert.deepEqual(dropSceneLightOps(st, 'm1'), [], 'schon ohne Licht');
});

test('Weitergeschobene Szene (gleiche ID, andere Session) ist nicht die aktive', () => {
  const st = campaign();
  st.adventures = {};
  st.display.sceneSetup = null; // sonst gälte die laufende Szene als gespielt und bliebe hier (UX-Runde B1)
  applyOps(st, carryOverOps(st, 's1', () => 's2', 1).ops.filter((o) => !(o.p[0] === 'display')));
  assert.ok(st.sessions.s2.scenes.a, 'Fortsetzung mit gleicher ID');
  assert.equal(isActiveScene(st, 's1', 'a'), true);
  assert.equal(isActiveScene(st, 's2', 'a'), false, 'Bearbeiten in der nächsten Session ändert den Tisch nicht');
  assert.equal(isActiveScene(st, null, 'a'), false);
});

test('Aktivieren nicht doppelt: solange ein Aufruf läuft, zählen weitere nicht', async () => {
  let calls = 0;
  let release;
  const f = oneAtATime(async () => {
    calls++;
    await new Promise((r) => (release = r));
    return true;
  });
  const first = f();
  assert.equal(await f(), false, 'zweiter Tipp während der Rückfrage');
  release();
  assert.equal(await first, true);
  assert.equal(calls, 1);
  // danach wieder möglich, auch nach einem Fehler
  const g = oneAtATime(async () => {
    throw new Error('x');
  });
  await assert.rejects(g());
  await assert.rejects(g());
});
