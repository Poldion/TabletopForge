// Nachbesserungen nach der Prüfung von Runde 2: Tasten über der Karte, alte Protokollzeilen, Schadensarten im Satz,
// Stockwerkbilder keine Handouts, Einzahl/Mehrzahl im Englischen, Weiterleitungsseiten englisch zuerst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../public/i18n/en.js';
import { legacyTranslator } from '../public/js/i18n.js';
import * as C from '../public/js/combat.js';
import { keyForOverlay, KEY_OVERLAYS } from '../public/js/topbar.js';
import { mapImageIds } from '../public/js/components.js';
import { NAV_LEVELS } from '../public/js/nav-model.js';

const fill = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => p[k] ?? m) : s);
const toEn = (k, p) => fill(en[k] ?? k, p);
const legacy = legacyTranslator(en);
const digits = (s) => (String(s).match(/\d+/g) || []).join(',');

test('Alte Protokollzeilen: genaues Muster gewinnt, Werte werden mit übersetzt, keine Zahl geht verloren', () => {
  const cases = {
    '— Runde 4 —': '— Round 4 —',
    'Mira: Vergiftet (2 Runden, RW KO SG 13 am Zugende)': 'Mira: Poisoned (2 rounds, CON save DC 13 at end of turn)',
    'Mira: Vergiftet (1 Runde)': 'Mira: Poisoned (1 round)',
    'Tarn: Liegend': 'Tarn: Prone',
    'Wolf erleidet 7 Feuer-Schaden → 4/11 TP': 'Wolf takes 7 Fire damage → 4/11 HP',
    'Troll erleidet 10 Feuer-Schaden (resistent, statt 20) → 74/84 TP': 'Troll takes 10 Fire damage (resistant, instead of 20) → 74/84 HP',
    'Mira – Vergiftet: KO-Rettungswurf SG 13 (Ende des Zuges)': 'Mira – Poisoned: CON saving throw DC 13 (end of turn)',
    '⚔ Kampf beginnt – Runde 1': '⚔ Combat begins – round 1',
    'Kampf beendet': 'Combat ended',
  };
  for (const [de, want] of Object.entries(cases)) assert.equal(legacy(de), want, de);
  // Früher: „{rounds} Runde{x}“ (angeklebter Platzhalter) schnitt die Zeilen ab – „— round(s)“, „Mira: Vergiftet (2 round(s)“
  for (const de of Object.keys(cases)) assert.equal(digits(legacy(de)), digits(de), `Zahlen bleiben: ${de}`);
  assert.ok(!Object.keys(cases).some((de) => legacy(de).includes('round(s)')));
});

test('Alte Protokollzeilen: Unbekanntes bleibt, wie es ist; ohne Sprachpaket (deutsch) unverändert', () => {
  assert.equal(legacy('Notiz der Spielleitung'), 'Notiz der Spielleitung');
  assert.equal(legacy(''), '');
  assert.equal(legacyTranslator(null)('— Runde 4 —'), '— Runde 4 —');
  // über logText: Einträge ohne Meldung (m) gehen durch den strengen Übersetzer
  assert.equal(C.logText({ round: 4, text: '— Runde 4 —' }, toEn, legacy), '— Round 4 —');
  assert.equal(C.logText({ round: 1, text: 'Mira: Vergiftet (2 Runden, RW {x} SG 13 am Zugende)' }, toEn, legacy), 'Mira: Poisoned (2 rounds, {x} save DC 13 at end of turn)');
});

test('Schadensarten mitten im Satz klein (englisch), allein und im Deutschen groß', () => {
  const m = C.msg('{name} erleidet {amount} {type}-Schaden', { name: 'Kael', amount: 9, type: { dmg: 'slashing' } });
  // unter Node sind die Namen deutsch („Hieb“) – die Kleinschreibung gilt dem eingesetzten Namen
  assert.equal(C.msgText(m, toEn, true), `Kael takes 9 ${C.msgText({ dmg: 'slashing' }).toLowerCase()} damage`);
  assert.equal(C.msgText(m, toEn, false), `Kael takes 9 ${C.msgText({ dmg: 'slashing' })} damage`);
  assert.equal(C.msgText({ dmg: 'fire' }, toEn, true), C.msgText({ dmg: 'fire' }), 'allein (Chip, Auswahl) unverändert');
  assert.equal(C.msgText(C.msg('{name}: {cond} endet', { name: 'Goblin', cond: { cond: 'frightened' } }), toEn), `Goblin: ${C.msgText({ cond: 'frightened' })} ended`);
});

test('Tasten über der Karte: offenes Blatt, Menü oder Dialog fängt sie ab – auch bei Fokus außerhalb', () => {
  const target = (inside) => ({ closest: (sel) => (inside && sel === KEY_OVERLAYS ? {} : null) });
  const saved = globalThis.document;
  try {
    globalThis.document = { querySelector: () => null };
    assert.equal(keyForOverlay({ target: target(false) }), false, 'nichts offen: Karte bekommt die Taste');
    assert.equal(keyForOverlay({ target: target(true) }), true, 'Fokus im Blatt');
    globalThis.document = { querySelector: (sel) => (sel === KEY_OVERLAYS ? {} : null) };
    assert.equal(keyForOverlay({ target: target(false) }), true, 'Menü „Anzeigen“ offen, Fokus auf dem Chip');
  } finally {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  }
  for (const s of ['dialog[open]', '.settings-sheet', '.tf-pop']) assert.ok(KEY_OVERLAYS.includes(s));
  // Kartenbauer und Karte prüfen beide
  for (const f of ['public/js/dm-map.js', 'public/js/mb-editor.js']) assert.match(fs.readFileSync(f, 'utf8'), /keyForOverlay\(e\)/, f);
  // Esc im Blatt endet dort (sonst setzt die Karte danach ihr Werkzeug zurück)
  assert.match(fs.readFileSync('public/js/settings-ui.js', 'utf8'), /e\.stopPropagation\(\);\s*close\(\);/);
});

test('Bilder einer Karte – auch Stockwerke – sind keine Handouts', () => {
  const st = { maps: { m: { assetId: 'a0', uppers: [{ assetId: 'a1' }, {}], lowers: [{ assetId: 'a2' }] }, n: { assetId: 'b0' }, x: {} } };
  assert.deepEqual([...mapImageIds(st)].sort(), ['a0', 'a1', 'a2', 'b0']);
  assert.equal(mapImageIds({}).size, 0);
});

test('Englisch: Abenteuerliste „Adventures“, Zähltexte mit Einzahl und Mehrzahl', () => {
  const adv = NAV_LEVELS.campaign.find(([r]) => r === 'adventures');
  assert.equal(en[adv[2]].trim(), 'Adventures');
  assert.equal(en.Abenteuer, 'Adventure', 'Einzahl bleibt für die Ebene');
  assert.equal(toEn('1 Abenteuer'), '1 adventure');
  assert.equal(toEn('{n} Abenteuer', { n: 3 }), '3 adventures');
  assert.equal(toEn('{n} Lore-Einträge', { n: 2 }), '2 lore entries');
  assert.equal(toEn('Tisch­ausschnitt'), 'Table frame');
  assert.notEqual(en['Anzeige für Spieler'], 'Player display', 'nicht wie das Gerät Spieler-Display');
});

test('Weiterleitungsseiten (ai.html, users.html): englisch zuerst, Deutsch nach Sprache der Oberfläche', () => {
  for (const f of ['public/ai.html', 'public/users.html']) {
    const src = fs.readFileSync(f, 'utf8');
    assert.match(src, /<html lang="en">/, f);
    assert.match(src, /<title>Redirecting …<\/title>/, f);
    assert.match(src, /dnd:lang/, f);
    assert.match(src, /Weiterleitung …/, f);
  }
});
