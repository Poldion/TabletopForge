// Mehrere Begegnungen je Szene mit Stockwerk (encounterId → encounterIds beim Lesen), Kampf gehört zur Szene,
// Flucht beim Szenenwechsel (Tracker leer, Protokoll „Flucht“, Gegner bleiben mit TP auf der Karte).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps } from '../shared/ops.js';
import { sceneEncounterIds, sceneEncounterFloor, sceneEncountersOps, carryOverOps } from '../shared/sessions.js';
import { encounterFloor, sceneEncounters } from '../public/js/scene-setup.js';
import { sessionMaterial } from '../public/js/session-material.js';
import { combatState, combatOnSwitch, fleeOps, clearCombatOps, combatSceneOps } from '../public/js/scene-combat.js';
import * as C from '../public/js/combat.js';

function campaign() {
  return {
    maps: {
      // Erdgeschoss mit Keller
      haus: { id: 'haus', name: 'Haus', assetId: 'img', lowers: [{ assetId: 'keller' }], tokens: { g1: { id: 'g1', name: 'Goblin 1', hp: 7, maxHp: 7, f: -1 } } },
      flach: { id: 'flach', name: 'Wiese', assetId: 'img2' },
    },
    encounters: { eg: { id: 'eg', name: 'Wachen' }, kel: { id: 'kel', name: 'Ratten' }, alt: { id: 'alt', name: 'Alt' } },
    sessions: {
      s1: {
        id: 's1',
        scenes: {
          alt: { id: 'alt', order: 1, mapId: 'flach', encounterId: 'alt' },
          neu: { id: 'neu', order: 2, mapId: 'haus', encounterIds: ['eg', 'kel'], encounterFloors: { kel: -1 } },
          leer: { id: 'leer', order: 3, mapId: null, status: 'open' },
        },
      },
    },
    display: { sessionId: 's1' },
    initiative: C.emptyCombat(),
  };
}

test('Begegnungen lesen: altes encounterId gilt als Liste, neue Liste hat Vorrang', () => {
  const st = campaign();
  assert.deepEqual(sceneEncounterIds(st.sessions.s1.scenes.alt), ['alt']);
  assert.deepEqual(sceneEncounterIds(st.sessions.s1.scenes.neu), ['eg', 'kel']);
  assert.deepEqual(sceneEncounterIds(st.sessions.s1.scenes.leer), []);
  assert.deepEqual(sceneEncounterIds({ encounterId: 'x', encounterIds: [] }), [], 'leere neue Liste gewinnt');
  assert.deepEqual(sceneEncounterIds(null), []);
  assert.equal(sceneEncounterFloor(st.sessions.s1.scenes.neu, 'kel'), -1);
  assert.equal(sceneEncounterFloor(st.sessions.s1.scenes.neu, 'eg'), null);
});

test('Begegnungen schreiben: Liste ohne Doppelte, Stockwerke nur der Liste, altes Feld geleert', () => {
  const st = campaign();
  const sc = st.sessions.s1.scenes.alt;
  applyOps(st, sceneEncountersOps('s1', sc, ['alt', 'eg', 'alt'], { eg: -1, weg: 2 }));
  const after = st.sessions.s1.scenes.alt;
  assert.deepEqual(after.encounterIds, ['alt', 'eg']);
  assert.deepEqual(after.encounterFloors, { eg: -1 });
  assert.equal(after.encounterId, null);
  assert.deepEqual(sceneEncounterIds(after), ['alt', 'eg']);
});

test('Stockwerk je Begegnung: eigene Angabe, sonst Einrichtung, sonst Erdgeschoss; ohne Stockwerke null', () => {
  const st = campaign();
  const sc = st.sessions.s1.scenes.neu;
  assert.equal(encounterFloor(st.maps.haus, sc, 'kel'), -1);
  assert.equal(encounterFloor(st.maps.haus, sc, 'eg'), 0);
  assert.equal(encounterFloor(st.maps.haus, { ...sc, setup: { floor: -1 } }, 'eg'), -1);
  assert.equal(encounterFloor(st.maps.haus, { encounterFloors: { x: -5 } }, 'x'), -1, 'auf vorhandene Stockwerke begrenzt');
  assert.equal(encounterFloor(st.maps.flach, sc, 'kel'), null);
});

test('Panel im Spiel: Begegnungen des gezeigten Stockwerks zuerst', () => {
  const st = campaign();
  const sc = st.sessions.s1.scenes.neu;
  assert.deepEqual(sceneEncounters(st, sc), [{ id: 'eg', floor: 0, here: true }, { id: 'kel', floor: -1, here: false }]);
  st.maps.haus.floor = -1;
  assert.deepEqual(sceneEncounters(st, sc), [{ id: 'kel', floor: -1, here: true }, { id: 'eg', floor: 0, here: false }]);
  // Karte ohne Stockwerke: alle „hier“; gelöschte Begegnungen fallen weg
  assert.deepEqual(sceneEncounters(st, st.sessions.s1.scenes.alt), [{ id: 'alt', floor: null, here: true }]);
  assert.deepEqual(sceneEncounters(st, { mapId: 'flach', encounterIds: ['weg'] }), []);
});

test('Material der Session: Begegnungen aus alter und neuer Form', () => {
  const st = campaign();
  const m = sessionMaterial(st, st.sessions.s1);
  assert.deepEqual(m.fromScenes.encounters, [{ id: 'alt', scenes: [1] }, { id: 'eg', scenes: [2] }, { id: 'kel', scenes: [2] }]);
});

/** Kampf in Szene „neu“ mit dem Goblin im Keller (Token mit TP) und einem Charakter. */
function fight(st, { started = true } = {}) {
  const tx = C.begin(st, { now: 1 });
  C.addCombatant(tx, { name: 'Goblin 1', kind: 'enemy', tokenId: 'g1', hp: 7, maxHp: 7 });
  C.addCombatant(tx, { name: 'Ayla', kind: 'pc', hp: 20, maxHp: 20 });
  applyOps(st, tx.ops);
  applyOps(st, combatSceneOps(st, { sessionId: 's1', sceneId: 'neu', encounterId: 'kel' }));
  if (started) {
    for (const e of C.entries(st)) st.initiative.entries[e.id].init = 10;
    const t2 = C.begin(st, { now: 2 });
    C.nextTurn(t2);
    applyOps(st, t2.ops);
  }
  return st;
}

test('Kampf gehört zur Szene: Zuordnung beim Start, weitere Begegnung derselben Szene kommt dazu', () => {
  const st = fight(campaign(), { started: false });
  assert.equal(st.initiative.sceneId, 'neu');
  assert.equal(st.initiative.sessionId, 's1');
  assert.deepEqual(st.initiative.encounterIds, ['kel']);
  applyOps(st, combatSceneOps(st, { sessionId: 's1', sceneId: 'neu', encounterId: 'eg' }));
  assert.deepEqual(st.initiative.encounterIds, ['kel', 'eg']);
  // andere Szene: der Kampf bleibt bei seiner
  assert.deepEqual(combatSceneOps(st, { sessionId: 's1', sceneId: 'alt', encounterId: 'alt' }), []);
  assert.deepEqual(combatSceneOps(st, { sessionId: 's1', sceneId: 'gibtsnicht' }), []);
});

test('Wechsel: ohne Kampf nichts, in die Szene des Kampfs nichts, sonst Rückfrage; beendeter Kampf wird geleert', () => {
  const st = campaign();
  assert.equal(combatState(st), 'none');
  assert.equal(combatOnSwitch(st, 'alt'), null);
  fight(st, { started: false });
  assert.equal(combatState(st), 'running', 'vorbereitet (Teilnehmer, noch nicht begonnen) zählt als laufend');
  assert.equal(combatOnSwitch(st, 'alt'), 'ask');
  assert.equal(combatOnSwitch(st, 'neu'), null, 'zurück in die Szene des Kampfs');
  const st2 = fight(campaign());
  assert.equal(st2.initiative.started, true);
  assert.equal(combatOnSwitch(st2, 'leer'), 'ask');
  // normal beendet: still leeren, Protokoll bleibt
  const tx = C.begin(st2);
  C.endCombat(tx);
  applyOps(st2, tx.ops);
  assert.equal(combatState(st2), 'ended');
  assert.equal(combatOnSwitch(st2, 'leer'), 'clear');
  const log = st2.initiative.log.length;
  applyOps(st2, clearCombatOps(st2));
  assert.deepEqual(st2.initiative.entries, {});
  assert.equal(st2.initiative.log.length, log);
  assert.equal(combatState(st2), 'none');
  // Kampf ohne Szene (von Hand im Tracker): bei jedem Wechsel fragen
  const st3 = campaign();
  const t3 = C.begin(st3);
  C.addCombatant(t3, { name: 'Ork', kind: 'enemy' });
  applyOps(st3, t3.ops);
  assert.equal(combatOnSwitch(st3, 'neu'), 'ask');
});

test('Flucht: Tracker leer, Protokoll „Flucht“, Gegner bleiben mit TP auf der Karte, Szene merkt sich die Flucht', () => {
  const st = fight(campaign());
  // Goblin verwundet
  const tx = C.begin(st);
  C.setHp(tx, Object.values(st.initiative.entries).find((e) => e.tokenId === 'g1').id, 3);
  applyOps(st, tx.ops);
  assert.equal(st.maps.haus.tokens.g1.hp, 3);
  applyOps(st, fleeOps(st, { now: 5 }));
  assert.deepEqual(st.initiative.entries, {});
  assert.equal(st.initiative.started, false);
  assert.equal(st.initiative.activeId, null);
  assert.equal(st.initiative.sceneId, undefined, 'nichts aus der alten Szene');
  assert.equal(st.initiative.log.at(-1).m.k, 'Flucht – Kampf beendet');
  assert.equal(C.logText(st.initiative.log.at(-1), (k) => k), 'Flucht – Kampf beendet');
  assert.ok(st.initiative.log.some((l) => l.m?.k === '⚔ Kampf beginnt – Runde 1'), 'älteres Protokoll bleibt');
  assert.equal(st.maps.haus.tokens.g1.hp, 3, 'Gegner bleibt mit seinen TP stehen');
  assert.equal(st.maps.haus.tokens.g1.f, -1);
  assert.deepEqual(st.sessions.s1.scenes.neu.fledEncounterIds, ['kel']);
  assert.equal(combatOnSwitch(st, 'alt'), null);
});

test('Weiterschieben: die Flucht gehört zum damaligen Abend', () => {
  const st = campaign();
  st.adventures = {};
  st.sessions.s1.adventureId = 'a';
  st.sessions.s1.scenes.neu.fledEncounterIds = ['kel'];
  const r = carryOverOps(st, 's1', () => 's2', 1);
  applyOps(st, r.ops);
  assert.deepEqual(st.sessions.s2.scenes.neu.encounterIds, ['eg', 'kel']);
  assert.equal(st.sessions.s2.scenes.neu.fledEncounterIds, undefined);
  assert.deepEqual(st.sessions.s1.scenes.neu.fledEncounterIds, ['kel']);
});

// --- Nachbesserung nach der Prüfung --------------------------------------------------------------------------------

test('Gewonnene Begegnung zählt bei späterer Flucht nicht: nach „Kampf beenden“ beginnt ein neuer Kampf', () => {
  const st = campaign();
  // E1 (Wachen) in Szene „neu“ gekämpft und gewonnen
  const t1 = C.begin(st);
  C.addCombatant(t1, { name: 'Wache', kind: 'enemy' });
  applyOps(st, [...t1.ops, ...combatSceneOps(st, { sessionId: 's1', sceneId: 'neu', encounterId: 'eg' })]);
  const t2 = C.begin(st);
  C.endCombat(t2);
  applyOps(st, t2.ops);
  // E2 (Ratten) in derselben Szene: neuer Kampf nur mit E2
  const ops = combatSceneOps(st, { sessionId: 's1', sceneId: 'neu', encounterId: 'kel' });
  const t3 = C.begin(st);
  C.addCombatant(t3, { name: 'Ratte', kind: 'enemy' });
  applyOps(st, [...t3.ops, ...ops]);
  assert.deepEqual(st.initiative.encounterIds, ['kel']);
  applyOps(st, fleeOps(st));
  assert.deepEqual(st.sessions.s1.scenes.neu.fledEncounterIds, ['kel'], 'nur die laufende Begegnung');
});

test('Stegreif-Szene während eines Kampfs: neue Begegnung dort wird nicht der alten Szene zugeschlagen', () => {
  const st = fight(campaign(), { started: true }); // läuft in „neu“ mit „kel“
  // Stegreif-Szene „leer“ ist aktuell, dort startet „eg“ – der laufende Kampf bleibt bei „neu“
  assert.deepEqual(combatSceneOps(st, { sessionId: 's1', sceneId: 'leer', encounterId: 'eg' }), []);
  applyOps(st, fleeOps(st));
  assert.deepEqual(st.sessions.s1.scenes.neu.fledEncounterIds, ['kel']);
  assert.equal(st.sessions.s1.scenes.leer.fledEncounterIds, undefined);
  // danach (Tracker leer) gehört ein Kampf in „leer“ dorthin
  applyOps(st, combatSceneOps(st, { sessionId: 's1', sceneId: 'leer', encounterId: 'eg' }));
  assert.equal(st.initiative.sceneId, 'leer');
  assert.deepEqual(st.initiative.encounterIds, ['eg']);
});
