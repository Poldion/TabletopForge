// Kampfprotokoll in der Sprache der Ansicht: combat.js speichert Meldungen als Schlüssel + Werte (m), nicht als fertigen
// deutschen Satz. Ältere Einträge (nur Text) werden weiter angezeigt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps } from '../shared/ops.js';
import { setRandom } from '../public/js/rules5e.js';
import * as C from '../public/js/combat.js';
import en from '../public/i18n/en.js';

// Übersetzer wie i18n.t mit dem englischen Sprachpaket (unter Node ist die Oberfläche deutsch)
const fill = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => p[k] ?? m) : s);
const toEn = (k, p) => fill(en[k] ?? k, p);

const troll = { id: 'troll', kind: 'monster', name: 'Troll', hp: 84, ac: '15', abilities: { dex: 13, con: 20 }, saves: '', resistances: 'fire', immunities: '', conditionImmunities: '' };

function world() {
  return { initiative: C.emptyCombat(), creatures: { troll }, maps: {} };
}
function run(st, fn) {
  const tx = C.begin(st, { now: 1000 });
  const r = fn(tx);
  applyOps(st, tx.ops);
  return { tx, r };
}
const lastLog = (st) => st.initiative.log.at(-1);

test('Protokoll: Meldung mit Schlüssel und Werten, Text bleibt für ältere Oberflächen', () => {
  setRandom(() => 0.5);
  const st = world();
  let id;
  run(st, (tx) => (id = C.addCombatant(tx, { creatureId: 'troll', kind: 'enemy', init: 12 })));
  run(st, (tx) => C.damage(tx, id, 20, 'fire'));
  const e = lastLog(st);
  assert.equal(e.m.j.length, 3, 'Schaden, Hinweis, TP');
  assert.equal(e.text, 'Troll erleidet 10 Feuer-Schaden (resistent, statt 20) → 74/84 TP');
  assert.equal(C.logText(e), e.text, 'deutsche Ansicht wie bisher');
  // die Schadensart kommt aus rules5e.js in der Sprache der Oberfläche (unter Node deutsch, im Browser „Fire“)
  assert.equal(C.logText(e, toEn), 'Troll takes 10 Feuer damage (resistant, instead of 20) → 74/84 HP');
  // gespeichert ist nichts Übersetztes: Schadensart und Hinweis als Verweis bzw. Schlüssel
  assert.deepEqual(e.m.j[0], { k: '{name} erleidet {amount} {type}-Schaden', v: { name: 'Troll', amount: 10, type: { dmg: 'fire' } } });
  assert.ok(JSON.stringify(e.m).includes('"k":"resistent"'));
});

test('Protokoll: Zustände, Runden und Rettungswürfe in der Sprache der Ansicht', () => {
  setRandom(() => 0.5);
  const st = world();
  let id;
  run(st, (tx) => (id = C.addCombatant(tx, { creatureId: 'troll', kind: 'enemy', init: 12 })));
  run(st, (tx) => C.addCondition(tx, id, 'poisoned', { rounds: 2, save: { ability: 'con', dc: 13 } }));
  const e = lastLog(st);
  assert.deepEqual(e.m.v.cond, { cond: 'poisoned' }, 'Zustand als Schlüssel, nicht als Name');
  assert.equal(C.logText(e), 'Troll: Vergiftet (2 Runden, RW KO SG 13 am Zugende)');
  // Zustands- und Attributnamen kommen aus rules5e.js in der Sprache der Oberfläche (unter Node deutsch)
  assert.equal(C.logText(e, toEn), 'Troll: Vergiftet (2 rounds, KO save DC 13 at end of turn)');
  run(st, (tx) => C.startCombat(tx));
  const texts = st.initiative.log.map((l) => C.logText(l, toEn));
  assert.ok(texts.includes('⚔ Combat begins – round 1'));
  assert.ok(texts.includes("▶ Troll's turn"));
  run(st, (tx) => C.removeCondition(tx, id, 'poisoned'));
  assert.equal(C.logText(lastLog(st), toEn), 'Troll: Vergiftet removed');
  run(st, (tx) => C.endCombat(tx));
  assert.equal(C.logText(lastLog(st), toEn), 'Combat ended');
});

test('Abfragen (Todesrettungswurf, Konzentration) tragen die Meldung ebenfalls', () => {
  setRandom(() => 0.5);
  const st = world();
  let pc;
  run(st, (tx) => (pc = C.addCombatant(tx, { name: 'Mira', kind: 'pc', hp: 10, maxHp: 20, init: 15 })));
  run(st, (tx) => C.setConcentration(tx, pc, 'Segnen'));
  run(st, (tx) => C.damage(tx, pc, 4));
  const p = Object.values(st.initiative.prompts)[0];
  assert.equal(p.type, 'concentration');
  assert.equal(C.logText(p), 'Mira: Konzentration auf „Segnen“ halten – KO-Rettungswurf SG 10');
  assert.equal(C.logText(p, toEn), 'Mira: maintain concentration on “Segnen” – CON save DC 10');
  run(st, (tx) => C.resolvePrompt(tx, p.id, 'fail'));
  assert.equal(C.logText(lastLog(st), toEn), 'Mira: concentration on “Segnen” ends (Failed save DC 10)');
  // bei 0 TP: bewusstlos, Abfrage Todesrettungswurf beim nächsten Zug
  run(st, (tx) => C.damage(tx, pc, 6));
  assert.equal(C.logText(lastLog(st), toEn), 'Mira goes down – unconscious, death saves from the next turn');
  run(st, (tx) => C.deathSave(tx, pc, 1));
  assert.equal(C.logText(lastLog(st), toEn), 'Mira: Death save 1 – two failures (2/3)');
});

test('Ältere Protokollzeilen (nur Text) werden weiter angezeigt', () => {
  const old = { at: 1, round: 2, text: 'Troll erleidet 20 Feuer-Schaden → 64/84 TP' };
  assert.equal(C.logText(old), old.text);
  assert.equal(C.logText({ round: 1 }), '');
  // eigene Texte der Oberfläche (fertiger Satz) gehen weiterhin ins Protokoll
  const st = world();
  run(st, (tx) => C.log(tx, 'Notiz der Spielleitung'));
  assert.deepEqual(lastLog(st), { at: 1000, round: 1, text: 'Notiz der Spielleitung' });
});

test('Meldungen: Aufzählung, Namen aus den Regeln, unbekannte Werte', () => {
  assert.equal(C.msgText(C.msgList(['a', '', null, C.msg('immun')], ', ')), 'a, immun');
  assert.equal(C.msgText({ cond: 'blinded' }), 'Blind');
  assert.equal(C.msgText({ dmg: 'cold' }), 'Kälte');
  assert.equal(C.msgText({ cond: 'unbekannt' }), 'unbekannt');
  assert.equal(C.msgText(C.msg('{name} wurde stabilisiert', { name: 'Ada' }), toEn), 'Ada has been stabilized');
  assert.equal(C.msgText(null), '');
  assert.equal(C.msgText(7), '7');
});
