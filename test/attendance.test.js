// Abwesende Spieler je Session (sessions.<sid>.absentIds): wer zählt, welche Figuren ausgeblendet werden, EP für alle
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absentIds, isAbsent, presentMembers, absentMembers, setAbsentOps, tokenOfMember, absentTokenIds, xpShare, carryOverOps } from '../shared/sessions.js';
import { evaluate } from '../public/js/encounter.js';
import { applyOps } from '../shared/ops.js';

const campaign = (absent = []) => ({
  party: {
    members: [
      { id: 'p1', name: 'Arwen', level: 5, tokenAssetId: 'img1' },
      { id: 'p2', name: 'Borin', level: 5 },
      { id: 'p3', name: 'Cora', level: 5 },
      { id: 'p4', name: 'Dax', level: 5 },
    ],
  },
  sessions: {
    s1: { id: 's1', adventureId: 'a1', order: 1, status: 'active', absentIds: absent, scenes: { c1: { id: 'c1', title: 'Offen', status: 'open', order: 1 } } },
    s2: { id: 's2', adventureId: 'a1', order: 2, status: 'planned', scenes: {} },
  },
  display: { sessionId: 's1' },
});

test('presentMembers: ohne Abmeldung die ganze Gruppe, sonst ohne die Fehlenden', () => {
  assert.equal(presentMembers(campaign()).length, 4);
  const st = campaign(['p2', 'weg']); // unbekannte IDs (gelöschtes Mitglied) zählen nicht
  assert.deepEqual(presentMembers(st).map((m) => m.id), ['p1', 'p3', 'p4']);
  assert.deepEqual([...absentIds(st)], ['p2']);
  assert.deepEqual(absentMembers(st).map((m) => m.name), ['Borin']);
  assert.ok(isAbsent(st, 'p2'));
  assert.ok(!isAbsent(st, 'p2', 's2'), 'andere Session: alle dabei');
  assert.equal(presentMembers(st, 's2').length, 4);
  // ohne aktive Session und ohne Angabe: die ganze Gruppe
  assert.equal(presentMembers({ ...st, display: { sessionId: null } }).length, 4);
  assert.deepEqual(presentMembers({}), []);
});

test('setAbsentOps: abmelden, wieder dazu – leere Liste verschwindet', () => {
  const st = campaign();
  applyOps(st, setAbsentOps(st, 's1', 'p3', true));
  assert.deepEqual(st.sessions.s1.absentIds, ['p3']);
  applyOps(st, setAbsentOps(st, 's1', 'p1', true));
  assert.deepEqual(st.sessions.s1.absentIds.sort(), ['p1', 'p3']);
  applyOps(st, setAbsentOps(st, 's1', 'p3', false));
  applyOps(st, setAbsentOps(st, 's1', 'p1', false));
  assert.equal(st.sessions.s1.absentIds, undefined);
  assert.deepEqual(setAbsentOps(st, 'fehlt', 'p1', true), []);
});

test('Schwierigkeit: mit einem Fehlenden rechnet die Begegnung mit drei statt vier Charakteren', () => {
  const foes = [{ cr: '3', count: 3 }]; // 3 × 700 EP × 2 = 4200 angepasste EP
  const all = evaluate(foes, presentMembers(campaign()).map((m) => m.level));
  const three = evaluate(foes, presentMembers(campaign(['p4'])).map((m) => m.level));
  assert.deepEqual(all.thresholds, [1000, 2000, 3000, 4400]);
  assert.deepEqual(three.thresholds, [750, 1500, 2250, 3300]);
  assert.equal(all.difficulty.key, 'hard');
  assert.equal(three.difficulty.key, 'deadly');
});

test('Figuren: Token gehört über memberId, Token-Bild oder Namen zum Mitglied (Gegner nie über den Namen)', () => {
  const st = campaign(['p1', 'p2']);
  const map = {
    tokens: {
      t1: { id: 't1', name: 'Zufall', kind: 'pc', assetId: 'img1' }, // Bild von Arwen
      t2: { id: 't2', name: ' borin ', kind: 'pc' }, // Name, Groß-/Kleinschreibung egal
      t3: { id: 't3', name: 'Borin', kind: 'enemy' }, // Gegner gleichen Namens bleibt
      t4: { id: 't4', name: 'Cora', kind: 'pc' }, // anwesend
      t5: { id: 't5', name: 'Wer anders', memberId: 'p2' },
      t6: { id: 't6', name: 'Arwen', memberId: 'p3' }, // memberId geht vor dem Namen
    },
  };
  assert.deepEqual([...absentTokenIds(st, map)].sort(), ['t1', 't2', 't5']);
  assert.equal(absentTokenIds(campaign(), map).size, 0);
  assert.ok(!tokenOfMember(map.tokens.t4, absentMembers(st)));
});

test('EP: Anteil = Gesamt ÷ Anwesende, und den bekommen alle (auch die Fehlenden)', () => {
  assert.deepEqual(xpShare(campaign(), 's1', 1200), { each: 300, present: 4, all: 4, absent: 0 });
  assert.deepEqual(xpShare(campaign(['p4']), 's1', 1200), { each: 400, present: 3, all: 4, absent: 1 });
  assert.deepEqual(xpShare(campaign(['p1', 'p2', 'p3', 'p4']), 's1', 1200).each, 0);
});

test('Weiterschieben: die nächste Session übernimmt die Abwesenden nicht', () => {
  const st = campaign(['p2']);
  const r = carryOverOps(st, 's1', () => 'neu');
  applyOps(st, r.ops);
  assert.equal(r.target, 's2');
  assert.equal(st.sessions.s2.absentIds, undefined);
  assert.equal(st.display.sessionId, 's2');
  assert.equal(presentMembers(st).length, 4, 'in der nächsten Session wieder alle dabei');
});
