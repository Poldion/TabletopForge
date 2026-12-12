// Abläufe B (Umbau Runde 3, Etappe 6 Teil 1): „Beenden“ mit Häkchen, Zufallsbegegnung ohne KI nach Gelände und Stufe,
// Name erzeugter Karten, Zeilenumbruch der Text-Handouts, Rückweg aus dem Kartenbauer, „+ Neu …“ in den Szenen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyOps } from '../shared/ops.js';
import { endSessionOps, endOptions, readEndPrefs, saveEndPrefs, END_DEFAULTS, laterSession } from '../public/js/session-end.js';
import { rollEncounter, terrainsOf, terrainFromText, TERRAINS } from '../public/js/random-encounter.js';
import { targetBand } from '../public/js/encounter.js';
import { genMapName } from '../public/js/improvise.js';
import { wrapText, NEW, NEW_LABELS } from '../public/js/scene-new.js';
import { setBuilderReturn, builderReturn } from '../public/js/mb-templates.js';
import en from '../public/i18n/en.js';

// Zufallsquelle mit festem Ablauf (Tests wiederholbar)
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// --- Beenden ----------------------------------------------------------------------------------------------------------

function campaign() {
  return {
    adventures: { a1: { id: 'a1', name: 'A', order: 1 } },
    sessions: {
      s1: { id: 's1', adventureId: 'a1', name: 'Session 1', status: 'active', order: 1, mapIds: [], assetIds: [], scenes: { x1: { id: 'x1', order: 1, title: 'Tor', status: 'done' }, x2: { id: 'x2', order: 2, title: 'Keller', status: 'open', playNotes: 'Falle gefunden', mapId: 'm1' } } },
      s2: { id: 's2', adventureId: 'a1', name: 'Session 2', status: 'planned', order: 2, mapIds: [], assetIds: [], scenes: {} },
    },
    maps: { m1: { id: 'm1', name: 'Keller' } },
    display: { sessionId: 's1', table: { mapId: 'm1', blackout: false }, player: { mode: 'image', assetId: 'h1' } },
    initiative: { started: true, round: 3, activeId: 'e1', entries: { e1: { id: 'e1', name: 'Wolf', init: 12, conditions: {}, death: { s: 0, f: 0 }, recharge: {}, perDay: {} } }, prompts: {}, log: [] },
  };
}

test('Beenden: alle Häkchen – weiterschieben, Anzeigen pausieren, Kampf beenden, nächste Session aktiv', () => {
  const st = campaign();
  const r = endSessionOps(st, 's1', { carry: true, pause: true, combat: true, next: true }, { newId: () => 'new', now: 1000 });
  applyOps(st, r.ops);
  assert.equal(r.target, 's2');
  assert.equal(r.next, 's2');
  assert.equal(st.sessions.s1.status, 'done');
  assert.equal(st.sessions.s1.endedAt, 1000);
  // Runde 1: Notizen des Abends bleiben, nur die Planung wandert
  assert.equal(st.sessions.s1.scenes.x2.playNotes, 'Falle gefunden');
  assert.equal(st.sessions.s1.scenes.x2.carriedTo, 's2');
  assert.equal(st.sessions.s2.scenes.x2.title, 'Keller');
  assert.equal('playNotes' in st.sessions.s2.scenes.x2, false);
  assert.ok(st.sessions.s2.mapIds.includes('m1'));
  assert.equal(st.display.table.blackout, true);
  assert.equal(st.display.player.mode, 'blank');
  assert.equal(st.initiative.started, false);
  assert.equal(Object.keys(st.initiative.entries).length, 1, 'Teilnehmer bleiben (wie „Kampf beenden“ im Kampf-Panel)');
  assert.equal(st.display.sessionId, 's2');
  assert.equal(st.sessions.s2.status, 'active', 'wie die Auswahl der aktiven Session: geplant → läuft');
});

test('Beenden ohne Häkchen: nichts wandert, Anzeigen und Kampf bleiben, keine Session aktiv (wie Runde 1)', () => {
  const st = campaign();
  const r = endSessionOps(st, 's1', { carry: false, pause: false, combat: false, next: false }, { now: 5 });
  applyOps(st, r.ops);
  assert.equal(r.next, null);
  assert.equal(st.display.sessionId, null, 'gespielte Session ist danach nicht mehr aktiv');
  assert.equal(st.sessions.s1.status, 'done');
  assert.equal(st.sessions.s1.scenes.x2.carriedTo, undefined);
  assert.deepEqual(st.sessions.s2.scenes, {});
  assert.equal(st.display.table.blackout, false);
  assert.equal(st.display.player.mode, 'image');
  assert.equal(st.initiative.started, true);
  assert.equal(st.sessions.s2.status, 'planned');
});

test('Beenden: ohne geplante Session legt das Weiterschieben eine an – sie kann gleich aktiv werden', () => {
  const st = campaign();
  delete st.sessions.s2;
  assert.equal(endOptions(st, 's1').next, null);
  const r = endSessionOps(st, 's1', { carry: true, next: true }, { newId: () => 'neu', now: 7 });
  applyOps(st, r.ops);
  assert.equal(r.target, 'neu');
  assert.equal(r.next, 'neu');
  assert.equal(st.display.sessionId, 'neu');
  assert.equal(st.sessions.neu.status, 'active');
  assert.ok(st.sessions.neu.scenes.x2);
  // ohne Weiterschieben gibt es keine nächste Session
  const st2 = campaign();
  delete st2.sessions.s2;
  const r2 = endSessionOps(st2, 's1', { carry: false, next: true });
  applyOps(st2, r2.ops);
  assert.equal(r2.next, null);
  assert.equal(st2.display.sessionId, null);
});

test('Beenden: Angebot im Dialog und gemerkte Wahl je Gerät', () => {
  const st = campaign();
  const o = endOptions(st, 's1');
  assert.equal(o.open, 1);
  assert.equal(o.combat, true);
  assert.equal(o.round, 3);
  assert.equal(o.displays, true);
  assert.equal(o.next.id, 's2');
  assert.equal(laterSession(st, 's2'), null);
  // Speicher wie localStorage
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  assert.deepEqual(readEndPrefs(storage), END_DEFAULTS, 'ohne gemerkte Wahl: Vorbelegung');
  assert.deepEqual(END_DEFAULTS, { carry: true, pause: true, combat: true, next: false });
  saveEndPrefs({ carry: false, pause: true, combat: false, next: true }, storage);
  assert.deepEqual(readEndPrefs(storage), { carry: false, pause: true, combat: false, next: true });
  mem.set('tf:end-session', '{kaputt');
  assert.deepEqual(readEndPrefs(storage), END_DEFAULTS);
  mem.set('tf:end-session', JSON.stringify({ carry: 'ja', next: true }));
  assert.deepEqual(readEndPrefs(storage), { ...END_DEFAULTS, next: true });
  // ohne Speicher (privater Modus): keine Ausnahme
  assert.deepEqual(readEndPrefs({ getItem: () => { throw new Error('verboten'); } }), END_DEFAULTS);
  assert.doesNotThrow(() => saveEndPrefs({ carry: true }, { setItem: () => { throw new Error('voll'); } }));
});

test('„Beenden“ fragt nicht mehr mit Browser-Fenstern', () => {
  const src = fs.readFileSync('public/js/play-scenes.js', 'utf8');
  const end = src.slice(src.indexOf('export async function endSession'), src.indexOf('// --- Szenenleiste'));
  assert.ok(end.includes('askEndSession'));
  assert.doesNotMatch(end, /\bconfirm\(/);
});

// --- Zufallsbegegnung ohne KI -----------------------------------------------------------------------------------------

const C = (id, name, cr, type = '', kind = 'monster') => ({ id, name, cr, type, kind });
const bestiary = [
  C('wolf', 'Wolf', '1/4', 'Beast'),
  C('bear', 'Schwarzbär', '1/2', 'Beast'),
  C('spider', 'Giant Spider', '1', 'Beast'),
  C('gob', 'Goblin', '1/4', 'Humanoid (goblinoid)'),
  C('skel', 'Skelett', '1/4', 'Undead'),
  C('zomb', 'Zombie', '1/4', 'Undead'),
  C('croc', 'Crocodile', '1/2', 'Beast'),
  C('blob', 'Glitzerling', '1/2', 'Monstrosity'), // kein festes Gelände
  C('npc', 'Hilde', '', 'Humanoid', 'npc'),
  C('dragon', 'Adult Red Dragon', '17', 'Dragon'),
];

test('Gelände: Stichworte an Name, deutschem Namen und Typ – kurze Wörter nur als ganzes Wort', () => {
  assert.ok(terrainsOf(C('', 'Wolf', '1/4', 'Beast')).has('forest'));
  assert.ok(terrainsOf(C('', 'Steppenwolf', '1/4')).has('grassland'), 'auch mitten im Wort');
  assert.ok(terrainsOf(C('', 'Skeleton', '1/4', 'Undead')).has('crypt'));
  assert.ok(terrainsOf(C('', 'Gray Ooze', '1/2', 'Ooze')).has('underground'));
  assert.ok(terrainsOf(C('', 'Orc', '1/2', 'Humanoid (orc)')).has('hills'));
  assert.ok(terrainsOf(C('', 'Orks', '1/2')).has('hills'), 'Mehrzahl');
  assert.ok(!terrainsOf(C('', 'Sorcerer', '3', 'Humanoid')).has('hills'), '„orc“ nicht in „Sorcerer“');
  assert.ok(!terrainsOf(C('', 'Keulenträger', '1')).has('forest'), '„Eule“ nicht in „Keule“');
  assert.ok(!terrainsOf(C('', 'Eisengolem', '16', 'Construct')).has('arctic'), '„Eis“ nicht in „Eisengolem“');
  assert.equal(terrainsOf(C('', 'Glitzerling', '1/2', 'Monstrosity')).size, 0);
  assert.ok(terrainsOf(C('', 'Schwarzbär', '1/2', 'Beast')).has('forest'), '„~bär“ auch am Wortende');
  assert.ok(terrainsOf(C('', 'Riesenhai', '5', 'Beast')).has('coast'));
  // deutscher Name aus der Namensliste: „Crocodile“ ist auch „Krokodil“
  assert.ok(terrainsOf(C('', 'Crocodile', '1/2', 'Beast')).has('swamp'));
  assert.equal(Object.keys(TERRAINS)[0], 'any');
});

test('Gelände aus dem Kartennamen erraten', () => {
  assert.equal(terrainFromText('Waldlichtung'), 'forest');
  assert.equal(terrainFromText('Forest clearing'), 'forest');
  assert.equal(terrainFromText('Gruft unter der Kapelle'), 'crypt');
  assert.equal(terrainFromText('Hafenkneipe'), 'coast');
  assert.equal(terrainFromText('Dorfplatz'), 'urban');
  assert.equal(terrainFromText('Reisekarte'), 'any', '„eis“ nicht in „Reise“');
  assert.equal(terrainFromText('Herberge zum Hirsch'), 'any', '„Berg“ nicht in „Herberge“');
  assert.equal(terrainFromText('Bergpass'), 'mountain');
  assert.equal(terrainFromText('Dorfplatz von Nebelmoor'), 'urban', 'das vordere Stichwort zählt');
  assert.equal(terrainFromText('Nebelmoor'), 'swamp');
  assert.equal(terrainFromText('Waldlichtung am Sumpf'), 'forest');
  assert.equal(terrainFromText(''), 'any');
  assert.equal(terrainFromText(undefined), 'any');
});

test('Zufallsbegegnung würfeln: Herausforderungsgrade und Schwierigkeit wie bei der KI-Zufallsbegegnung', () => {
  const levels = [1, 1, 1, 1];
  for (let seed = 1; seed < 40; seed++) {
    const r = rollEncounter(bestiary, { levels, target: 'medium', terrain: 'any', rand: seeded(seed) });
    assert.equal(r.fit, 'any');
    assert.ok(r.items.length >= 1 && r.items.length <= 4);
    for (const it of r.items) {
      assert.notEqual(it.creatureId, 'npc', 'NSCs nie als Gegner');
      assert.notEqual(it.creatureId, 'dragon', 'zu stark für Stufe 1');
      assert.ok(it.count >= 1);
    }
    const [lo, hi] = targetBand(levels, 'medium');
    if (r.fits) assert.ok(r.result.adjusted >= lo && r.result.adjusted < hi, `${seed}: ${r.result.adjusted}`);
    assert.equal(r.result.difficulty.key, r.fits ? 'medium' : r.result.difficulty.key);
  }
  // fast immer trifft es die Spanne
  const hits = Array.from({ length: 30 }, (_, i) => rollEncounter(bestiary, { levels, target: 'medium', rand: seeded(i + 1) }).fits).filter(Boolean).length;
  assert.ok(hits >= 27, `nur ${hits} von 30 getroffen`);
});

test('Zufallsbegegnung würfeln: Gelände bevorzugt, sonst ohne festes Gelände, sonst alle – mit Angabe', () => {
  const levels = [2, 2, 2, 2];
  for (let seed = 1; seed < 20; seed++) {
    const crypt = rollEncounter(bestiary, { levels, terrain: 'crypt', rand: seeded(seed) });
    assert.equal(crypt.fit, 'terrain');
    assert.ok(crypt.items.every((it) => ['skel', 'zomb'].includes(it.creatureId)), JSON.stringify(crypt.items));
  }
  // Wüste: keine passende Kreatur → die ohne festes Gelände
  const desert = rollEncounter(bestiary, { levels, terrain: 'desert', rand: seeded(3) });
  assert.equal(desert.fit, 'neutral');
  assert.ok(desert.items.every((it) => it.creatureId === 'blob'));
  // ohne neutrale Kreatur: alle mit passender Stufe, mit Hinweis
  const noBlob = bestiary.filter((c) => c.id !== 'blob');
  const d2 = rollEncounter(noBlob, { levels, terrain: 'desert', rand: seeded(3) });
  assert.equal(d2.fit, 'other');
  assert.ok(d2.items.length);
  assert.equal(d2.counts.pool, d2.counts.inRange);
});

test('Zufallsbegegnung würfeln: klare Meldung, wenn keine Kreatur passt – auch als Objekt der Kampagne', () => {
  const none = rollEncounter({}, { levels: [3, 3, 3], terrain: 'forest' });
  assert.equal(none.fit, 'none');
  assert.deepEqual(none.items, []);
  assert.equal(none.counts.withCr, 0);
  // nur ein Drache: zu stark für Stufe 1
  const strong = rollEncounter({ d: C('d', 'Adult Red Dragon', '17', 'Dragon'), n: C('n', 'Hilde', '', 'Humanoid', 'npc') }, { levels: [1, 1, 1, 1], terrain: 'any' });
  assert.equal(strong.fit, 'none');
  assert.equal(strong.counts.withCr, 1);
  assert.equal(strong.counts.inRange, 0);
  assert.ok(strong.range[1] < 17);
  // ohne Gruppe: Stufe 1, vier Charaktere
  const solo = rollEncounter(bestiary, { levels: [], rand: seeded(5) });
  assert.ok(solo.items.length);
});

// --- Karte erzeugen, Text-Handout, Rückweg aus dem Kartenbauer, „+ Neu …“ ------------------------------------------------

test('Name einer erzeugten Karte: eigener Name, sonst die gewählte Art, sonst der Generator', () => {
  assert.equal(genMapName('outdoor', { archetype: 'clearing' }), 'Waldlichtung');
  assert.equal(genMapName('tower', { type: 'wizard' }), 'Zauberturm');
  assert.equal(genMapName('settlement', { size: 'village', name: '' }), 'Dorf');
  assert.equal(genMapName('settlement', { name: '  Nebelfurt ' }), 'Nebelfurt');
  assert.equal(genMapName('region', {}), 'Reisekarte');
  assert.equal(genMapName('cave', { pattern: 'branchwork' }), 'Höhle', 'lange Beschreibung → Name des Generators');
  assert.equal(genMapName('cave', { pattern: 'underdark' }), 'Unterreich', 'Klammer fällt weg');
  assert.equal(genMapName('castle', { plan: 'keep' }), 'Burg');
  assert.equal(genMapName('gibtsnicht', {}), 'Neue Karte');
});

test('Text-Handout: Zeilenumbruch mit Absätzen, lange Wörter werden getrennt', () => {
  const m = (s) => s.length * 10; // 10 px je Zeichen
  assert.deepEqual(wrapText('Der Brief bittet um Hilfe', 120, m), ['Der Brief', 'bittet um', 'Hilfe']);
  assert.deepEqual(wrapText('Der Bürgermeister', 120, m), ['Der', 'Bürgermeiste', 'r']);
  assert.deepEqual(wrapText('eins zwei\n\ndrei', 200, m), ['eins zwei', '', 'drei']);
  assert.deepEqual(wrapText('a\n\n\n', 100, m), ['a']);
  assert.ok(wrapText('x'.repeat(50), 100, m).every((l) => m(l) <= 100));
  assert.deepEqual(wrapText('', 100, m), []);
  assert.deepEqual(wrapText(null, 100, m), []);
});

test('Rückweg aus dem Kartenbauer und Optionen „+ Neu …“', () => {
  assert.equal(builderReturn('m-x'), null);
  setBuilderReturn('m-x', { route: 'session/s1', label: 'Zurück zur Session' });
  assert.deepEqual(builderReturn('m-x'), { route: 'session/s1', label: 'Zurück zur Session' });
  setBuilderReturn('m-y', null);
  assert.equal(builderReturn('m-y'), null);
  assert.equal(NEW, '__new');
  assert.deepEqual(Object.keys(NEW_LABELS).sort(), ['creature', 'encounter', 'handout', 'lore', 'map']);
  for (const k of Object.keys(NEW_LABELS)) assert.ok(NEW_LABELS[k]() in en, `englisch: ${NEW_LABELS[k]()}`);
  // Kartenbauer: der Rückweg ersetzt „‹ Karten“, ohne Anzeige wird gleich übernommen
  const mb = fs.readFileSync('public/js/mb-editor.js', 'utf8');
  assert.match(mb, /builderReturn\(mapId\)/);
  assert.match(mb, /if \(opts\.auto\) return opts\.auto\(await bake\(\)\)/);
  // Szenen-Auswahlen in der Vorbereitung bieten alle fünf Arten an
  const sv = fs.readFileSync('public/js/session-views.js', 'utf8');
  for (const k of ['map']) assert.match(sv, new RegExp(`newOption\\('${k}'\\)`));
  // Begegnungen: Liste mit „+ Begegnung …“ (mehrere je Szene) wie Handouts, NSCs und Lore
  for (const k of ['encounter', 'handout', 'creature', 'lore']) assert.match(sv, new RegExp(`'${k}'\\);`));
});
