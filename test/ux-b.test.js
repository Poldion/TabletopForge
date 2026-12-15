// UX-Runde (Pakete A/B): gespielte Szenen gelten beim Weitergehen als erledigt, „Beenden“ trennt gespielt/offen,
// Weiterschieben nur für nie begonnene Szenen, Reisekarte als Vorgabe fürs Spieler-Display.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps } from '../shared/ops.js';
import fs from 'node:fs';
import { wasPlayed, playedDoneOps, carryOverOps, sceneCounts, sceneStatusOps } from '../shared/sessions.js';
import { fightNeedsBegin, fightMapChoice } from '../public/js/scene-combat.js';
import { activateSceneOps, scenePlayerPatch } from '../public/js/scene-setup.js';
import { endSessionOps, endOptions } from '../public/js/session-end.js';

function campaign() {
  const sc = (id, order, extra = {}) => ({ id, order, title: id, status: 'open', ...extra });
  return {
    adventures: { a1: { id: 'a1', name: 'A', order: 1 } },
    sessions: {
      s1: { id: 's1', adventureId: 'a1', name: 'S1', status: 'active', order: 1, mapIds: [], assetIds: [], scenes: { a: sc('a', 1), b: sc('b', 2), c: sc('c', 3), d: sc('d', 4) } },
    },
    maps: {},
    assets: {},
    display: { sessionId: 's1', table: {}, player: {} },
    initiative: {},
  };
}

test('Aktivieren: neue Szene gilt als begonnen, vorher begonnene als erledigt – nie begonnene bleiben offen', () => {
  const st = campaign();
  applyOps(st, activateSceneOps(st, 's1', 'a', { now: 10 }));
  assert.equal(st.sessions.s1.scenes.a.playedAt, 10);
  assert.equal(st.sessions.s1.scenes.a.status, 'open', 'läuft noch');
  // b nur angesehen (Vorschau ändert nichts), dann c begonnen: a erledigt, b offen
  applyOps(st, activateSceneOps(st, 's1', 'c', { now: 20 }));
  assert.equal(st.sessions.s1.scenes.a.status, 'done');
  assert.equal(st.sessions.s1.scenes.b.status, 'open');
  assert.equal(st.sessions.s1.scenes.b.playedAt, undefined);
  assert.equal(st.sessions.s1.scenes.c.playedAt, 20);
  // Zurück zu a: c wird erledigt, a behält seine erste Marke
  applyOps(st, activateSceneOps(st, 's1', 'a', { now: 30 }));
  assert.equal(st.sessions.s1.scenes.c.status, 'done');
  assert.equal(st.sessions.s1.scenes.a.playedAt, 10);
});

test('Flucht-Szene: behält die Flucht-Marke, gilt aber als gespielt', () => {
  const st = campaign();
  applyOps(st, activateSceneOps(st, 's1', 'a', { now: 1 }));
  st.sessions.s1.scenes.a.fledEncounterIds = ['e1'];
  applyOps(st, activateSceneOps(st, 's1', 'b', { now: 2 }));
  assert.equal(st.sessions.s1.scenes.a.status, 'done');
  assert.deepEqual(st.sessions.s1.scenes.a.fledEncounterIds, ['e1']);
});

test('Ältere Daten ohne Marke: die Szene mit der gültigen Überlagerung war auf dem Tisch', () => {
  const st = campaign();
  st.sessions.s1.currentSceneId = 'b';
  st.display.sceneSetup = { sessionId: 's1', sceneId: 'b', lighting: null, ledMood: 'cave' };
  assert.equal(wasPlayed(st, 's1', st.sessions.s1.scenes.b), true);
  assert.equal(wasPlayed(st, 's1', st.sessions.s1.scenes.a), false);
  assert.deepEqual(playedDoneOps(st, 's1').map((o) => o.p[3]), ['b']);
  assert.deepEqual(playedDoneOps(st, 's1', 'b'), [], 'die gerade begonnene nicht');
});

test('Beenden: gespielt und offen getrennt, begonnene werden erledigt, nur nie begonnene wandern weiter', () => {
  const st = campaign();
  st.sessions.s1.scenes.a.status = 'done';
  applyOps(st, activateSceneOps(st, 's1', 'b', { now: 5 })); // b läuft beim Beenden
  const o = endOptions(st, 's1');
  assert.equal(o.played, 2);
  assert.equal(o.open, 2);
  const r = endSessionOps(st, 's1', { carry: true }, { newId: () => 's2', now: 9 });
  applyOps(st, r.ops);
  assert.equal(st.sessions.s1.scenes.b.status, 'done', 'laufende Szene gilt als gespielt');
  assert.equal(st.sessions.s1.scenes.b.carriedTo, undefined);
  assert.deepEqual(Object.keys(st.sessions.s2.scenes).sort(), ['c', 'd']);
  assert.equal(st.sessions.s2.scenes.c.playedAt, undefined);
});

test('Weiterschieben (auch aus Vorbereitung/Nachbereitung): begonnene Szenen bleiben und gelten als erledigt', () => {
  const st = campaign();
  st.sessions.s1.scenes.b.playedAt = 3;
  assert.deepEqual(sceneCounts(st, 's1'), { played: 1, open: 3 });
  const r = carryOverOps(st, 's1', () => 's2', 1);
  applyOps(st, r.ops);
  assert.deepEqual(Object.keys(st.sessions.s2.scenes).sort(), ['a', 'c', 'd']);
  assert.equal(st.sessions.s1.scenes.b.status, 'done', 'begonnene Szene erledigt (EP in der Nachbereitung)');
  assert.equal(st.sessions.s1.scenes.b.carriedTo, undefined);
  assert.equal(st.sessions.s1.status, 'done');
  // nur begonnene, keine wirklich offenen: nichts weiterzuschieben
  const st2 = campaign();
  for (const x of Object.values(st2.sessions.s1.scenes)) x.playedAt = 1;
  assert.deepEqual(sceneCounts(st2, 's1'), { played: 4, open: 0 });
  assert.equal(carryOverOps(st2, 's1', () => 's2', 1), null);
});

test('„Erledigt“ zurücknehmen entfernt die Marke „begonnen“ – die Szene bleibt dann offen', () => {
  const st = campaign();
  applyOps(st, activateSceneOps(st, 's1', 'a', { now: 1 }));
  applyOps(st, activateSceneOps(st, 's1', 'b', { now: 2 }));
  assert.equal(st.sessions.s1.scenes.a.status, 'done');
  applyOps(st, sceneStatusOps('s1', st.sessions.s1.scenes.a, false));
  assert.equal(st.sessions.s1.scenes.a.status, 'open');
  assert.equal('playedAt' in st.sessions.s1.scenes.a, false);
  applyOps(st, activateSceneOps(st, 's1', 'c', { now: 3 }));
  assert.equal(st.sessions.s1.scenes.a.status, 'open', 'nicht still wieder erledigt');
  assert.equal(st.sessions.s1.scenes.b.status, 'done');
  assert.deepEqual(sceneStatusOps('s1', { id: 'x' }, true), [{ t: 'set', p: ['sessions', 's1', 'scenes', 'x', 'status'], v: 'done' }]);
});

test('Kampf aus dem Panel: nie begonnene Szene wird erst begonnen; ohne nutzbare Karte Rückfrage statt alter Tischkarte', () => {
  const m = { id: 'm1', assetId: 'a' };
  assert.equal(fightNeedsBegin({ played: false, sceneMap: m, tableMapId: 'm1' }), true, 'Karte liegt schon, aber nie begonnen');
  assert.equal(fightNeedsBegin({ played: false, sceneMap: null }), true, 'ohne Karte, nie begonnen');
  assert.equal(fightNeedsBegin({ played: false, onlyCombat: true }), true);
  assert.equal(fightNeedsBegin({ preview: true, played: true, sceneMap: m, tableMapId: 'm1' }), true);
  assert.equal(fightNeedsBegin({ played: true, sceneMap: m, tableMapId: 'm1' }), false);
  assert.equal(fightNeedsBegin({ played: true, sceneMap: m, tableMapId: 'm2' }), true);
  assert.equal(fightNeedsBegin({ played: true, sceneMap: { id: 'm3' }, tableMapId: 'm2' }), false, 'Karte ohne Bild kommt nicht auf den Tisch');
  const st = { maps: { m1: m, raw: { id: 'raw' }, own: { id: 'own' } } };
  assert.equal(fightMapChoice(st, { mapId: 'm1' }, {}), null);
  assert.equal(fightMapChoice(st, { mapId: 'raw' }, {}), 'ask', 'Szenenkarte ohne Kartenbild');
  assert.equal(fightMapChoice(st, { mapId: null }, {}), 'ask');
  assert.equal(fightMapChoice(st, { mapId: null }, { mapId: 'own' }), null, 'eigene Karte der Begegnung');
  assert.equal(fightMapChoice(st, { mapId: null }, {}, { onlyCombat: true }), null);
});

test('Neue Stegreif-Szene beendet die Vorschau; eine Vorschau endet, wenn die laufende Szene wechselt', () => {
  const src = fs.readFileSync('public/js/play-scenes.js', 'utf8');
  const insert = src.slice(src.indexOf('function insertScene('), src.indexOf('// Sammlung zu den Feldern einer Szene'));
  assert.match(insert, /previewId = null/);
  assert.match(src, /if \(previewId && cur !== previewBase\) previewId = null/);
});

test('Ältere Daten ohne Marke: laufende Szene ohne Einrichtung zählt, wenn ihre Karte auf dem Tisch liegt', () => {
  const st = campaign();
  st.sessions.s1.currentSceneId = 'b';
  st.sessions.s1.scenes.b.mapId = 'm1';
  st.display.table.mapId = 'm1';
  assert.equal(wasPlayed(st, 's1', st.sessions.s1.scenes.b), true);
  st.display.sessionId = null;
  assert.equal(wasPlayed(st, 's1', st.sessions.s1.scenes.b), false, 'nur in der aktiven Session');
  st.display.sessionId = 's1';
  st.sessions.s1.scenes.a.playedAt = 1;
  assert.equal(wasPlayed(st, 's1', st.sessions.s1.scenes.b), false, 'neue Daten: nur die Marke zählt');
});

test('Spieler-Display ohne Vorgabe: Handout zuerst, sonst eine Reise-/Weltkarte als Szenenkarte', () => {
  const st = { maps: { w: { id: 'w', places: {} }, k: { id: 'k' } }, assets: { h: { id: 'h', name: 'Brief', kind: 'image' } } };
  assert.deepEqual(scenePlayerPatch(st, { mapId: 'w' }), { mode: 'map', mapId: 'w', rect: null });
  assert.equal(scenePlayerPatch(st, { mapId: 'k' }), null, 'Kampfkarte: wie bisher nichts');
  assert.equal(scenePlayerPatch(st, { mapId: 'w', assetIds: ['h'] }).assetId, 'h');
});
