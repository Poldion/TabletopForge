// Karteneinstellungen (public/js/map-settings.js): ein Baustein für Vorbereitung und Spiel. Geprüft werden die Werte
// ohne Oberfläche – Reise-Vorgaben samt Regelversion der Kampagne, „Belebt“, Ops für fehlende Unterobjekte – und die
// Beschriftung bemalter Reisekarten (doors.js: Naturorte kursiv).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps } from '../shared/ops.js';
import { travelOptsOf, travelOps, isAlive, needsBake, patchOp, valueAt, isTravelMap, mapSummary } from '../public/js/map-settings.js';
import { natureLabel, drawLabel } from '../public/js/doors.js';

// Reisekarte: Sechsecke zu 120 px, 6 Meilen je Feld, ohne Gelände (Etappen sind gerade Linien)
const travelMap = (extra = {}) => ({ id: 'r', width: 2400, height: 1600, grid: { type: 'hex', size: 120, orient: 'flat', unit: 'mi', per: 6 }, ...extra });

test('Reise-Vorgaben: Route vor Vorgabe der Karte vor Regelversion der Kampagne', () => {
  assert.deepEqual(travelOptsOf(travelMap(), {}), { pace: 'normal', rule: '2014', roads: true }, 'ohne alles: Normal, 2014, Straßen folgen');
  assert.equal(travelOptsOf(travelMap(), { rulesVersion: '2024' }).rule, '2024', 'Kampagne auf 2024');
  assert.equal(travelOptsOf(travelMap(), { rulesVersion: 'quatsch' }).rule, '2014', 'unbekannte Regelversion: 2014');
  const own = travelMap({ travelDefaults: { pace: 'slow', rule: '2014', roads: false } });
  assert.deepEqual(travelOptsOf(own, { rulesVersion: '2024' }), { pace: 'slow', rule: '2014', roads: false }, 'eigene Wahl der Karte zählt');
  const route = travelMap({ travelDefaults: { pace: 'slow' }, travel: { wps: [[0, 0]], pace: 'fast', rule: '2024', roads: true } });
  assert.deepEqual(travelOptsOf(route, {}), { pace: 'fast', rule: '2024', roads: true }, 'eine Route bringt ihre eigenen Werte mit');
  assert.equal(isTravelMap(travelMap()), true);
  assert.equal(isTravelMap({ grid: { size: 70 } }), false);
});

test('Reise ändern: Vorgabe der Karte, Route wird neu berechnet, ohne Wegpunkte fällt sie weg', () => {
  const st = { rulesVersion: '2024', maps: { r: travelMap() } };
  // ohne Route: nur die Vorgabe
  let ops = travelOps(st.maps.r, 'r', st, { pace: 'fast' });
  assert.deepEqual(ops, [{ t: 'set', p: ['maps', 'r', 'travelDefaults'], v: { pace: 'fast' } }]);
  applyOps(st, ops);
  // Route anlegen: übernimmt Vorgabe der Karte und Regelversion der Kampagne
  applyOps(st, travelOps(st.maps.r, 'r', st, { wps: [[60, 60], [660, 60]] }));
  const t = st.maps.r.travel;
  assert.equal(t.pace, 'fast');
  assert.equal(t.rule, '2024');
  assert.ok(t.total.mi > 20 && t.total.days > 0);
  // langsamer: Route neu berechnet (mehr Tage), Vorgabe der Karte mit
  const days = t.total.days;
  applyOps(st, travelOps(st.maps.r, 'r', st, { pace: 'slow' }));
  assert.equal(st.maps.r.travel.pace, 'slow');
  assert.ok(st.maps.r.travel.total.days > days);
  assert.deepEqual(st.maps.r.travelDefaults, { pace: 'slow' });
  // nichts geändert: keine Ops
  assert.deepEqual(travelOps(st.maps.r, 'r', st, { pace: 'slow' }), []);
  // Wegpunkte weg: Route fällt weg, Vorgaben bleiben
  applyOps(st, travelOps(st.maps.r, 'r', st, { wps: [] }));
  assert.equal(st.maps.r.travel, undefined);
  assert.deepEqual(st.maps.r.travelDefaults, { pace: 'slow' });
  assert.deepEqual(travelOps(null, 'x', st, { pace: 'fast' }), []);
});

test('„Belebt“: Schalter an der Karte, ältere Karten nach ihren Bewegungsdaten', () => {
  assert.equal(isAlive({ built: true, anim: { trees: [] } }), true, 'alt: mit Bewegungsdaten belebt');
  assert.equal(isAlive({ built: true, anim: null }), false, 'alt: unbewegt übernommen');
  assert.equal(isAlive({ built: true, anim: { trees: [] }, still: true }), false, 'Schalter aus gilt sofort');
  assert.equal(isAlive({ built: true, anim: null, still: false }), true);
  assert.equal(needsBake({ built: true, anim: null, still: false }), true, 'an, aber noch nicht berechnet');
  assert.equal(needsBake({ built: true, anim: {}, still: false }), false);
  assert.equal(needsBake({ anim: null, still: false }), false, 'nur gebaute Karten');
});

test('Ops: fehlendes Unterobjekt (z.B. Nebel eines Stockwerks) wird angelegt statt ins Leere gemischt', () => {
  const st = { maps: { m: { fog: { enabled: false, ops: [{ m: 'reveal', s: 'all' }] }, uppers: [{}] } } };
  const p = ['maps', 'm', 'uppers', 0, 'fog'];
  const op = patchOp(p, valueAt(st, p), { enabled: true }, { enabled: false, ops: [] });
  assert.deepEqual(op, { t: 'set', p, v: { enabled: true, ops: [] } });
  applyOps(st, [op]);
  assert.deepEqual(st.maps.m.uppers[0].fog, { enabled: true, ops: [] });
  // vorhanden: nur die Felder mischen (Erkundungsstand bleibt)
  const op2 = patchOp(['maps', 'm', 'fog'], st.maps.m.fog, { style: 'black' });
  assert.equal(op2.t, 'merge');
  applyOps(st, [op2]);
  assert.deepEqual(st.maps.m.fog, { enabled: false, ops: [{ m: 'reveal', s: 'all' }], style: 'black' });
  assert.equal(valueAt(st, ['maps', 'x', 'fog']), undefined);
});

test('Kurzfassung im Panel Karte', () => {
  assert.equal(mapSummary({ fog: { enabled: true }, lighting: { enabled: true, ambient: 0.2 }, grid: { show: true } }), 'Nebel an · Nacht · Raster an');
  assert.equal(mapSummary({ lighting: { enabled: false }, grid: { show: false } }), 'Nebel aus · Tageslicht · Raster aus');
  assert.equal(mapSummary({ lighting: { enabled: true, ambient: 0.35 } }), 'Nebel aus · Licht 35 % · Raster an');
  assert.equal(mapSummary(null), '');
});

test('Bemalte Reisekarten: Naturorte erkennen (kursiv), Reiche und Orte nicht', () => {
  const area = (text) => ({ text, kind: 'area' });
  for (const t of ['Graue See', 'Schlangensee', 'Gelbe Heide', 'Frostzinnen', 'Die Grauen Berge', 'Dunkelwald', 'Grey Sea', 'Serpent Lake', 'Yellow Heath', 'The Iron Mountains', 'Lake Thal', 'Bay of Dor'])
    assert.equal(natureLabel(area(t)), true, t);
  for (const t of ['Königreich Eldor', 'Herzogtum Rieden', 'Ödmark', 'Grafschaft Moorbach', 'Kingdom of Thal', 'The Thal March', 'Nebelgrenze'])
    assert.equal(natureLabel(area(t)), false, t);
  // Orte: Flussnamen stehen schräg am Fluss, Ortsnamen waagrecht (auch auf -bach)
  assert.equal(natureLabel({ text: 'Nebelbach', kind: 'place', rot: -24 }), true);
  assert.equal(natureLabel({ text: 'Eichbach', kind: 'place', rot: 0 }), false);
  assert.equal(natureLabel({ text: 'Birkenau', kind: 'place' }), false);
  // ausdrücklich gesetzt (nat) geht vor
  assert.equal(natureLabel({ text: 'Birkenau', kind: 'place', nat: true }), true);
  assert.equal(natureLabel({ text: 'Graue See', kind: 'area', nat: false }), false);
});

/** Leinwand, die nur mitschreibt, womit gezeichnet wird. */
function recorder() {
  const calls = [];
  const c = { calls, letterSpacing: '0px' };
  for (const f of ['save', 'restore', 'translate', 'rotate', 'setLineDash', 'strokeRect']) c[f] = () => {};
  c.strokeText = (t) => calls.push({ op: 'stroke', t, font: c.font, style: c.strokeStyle, width: c.lineWidth, blur: c.shadowBlur || 0 });
  c.fillText = (t) => calls.push({ op: 'fill', t, font: c.font, style: c.fillStyle });
  return c;
}

test('Bemalte Reisekarten: dunkle Schrift, schmaler Pergament-Hof, Naturorte kursiv; andere Stile unverändert', () => {
  const village = { text: 'Birkenau', kind: 'place', size: 's', x: 0, y: 0 };
  const river = { text: 'Nebelbach', kind: 'place', size: 's', rot: -20, x: 0, y: 0 };
  const heath = { text: 'Gelbe Heide', kind: 'area', size: 'm', tone: 'ink', x: 0, y: 0 };
  // Stil am Namen (übernommene Karte) oder vom Kartenbauer übergeben
  let c = recorder();
  drawLabel(c, { ...village, style: 'illustrated' });
  assert.deepEqual(c.calls.map((x) => x.op), ['stroke', 'fill']);
  assert.equal(c.calls[0].style, 'rgba(232,220,192,.5)');
  assert.equal(c.calls[0].width, 4, 'Hof höchstens 2 px (halber Strich)');
  assert.equal(c.calls[0].blur, 0, 'kein weicher Leuchtrand');
  assert.equal(c.calls[1].style, '#3b2a1a');
  assert.ok(!c.calls[1].font.includes('italic'));
  c = recorder();
  drawLabel(c, river, { style: 'illustrated' });
  assert.ok(c.calls[1].font.startsWith('italic '), 'Fluss kursiv');
  c = recorder();
  drawLabel(c, heath, { style: 'illustrated' });
  assert.ok(c.calls[1].font.startsWith('italic small-caps'), 'Heide kursiv in Kapitälchen');
  assert.equal(c.calls[1].style, '#3b2a1a');
  // helle Namen auf dem Wasser bleiben hell, werden aber kursiv
  c = recorder();
  drawLabel(c, { text: 'Schlangensee', kind: 'area', size: 'm', x: 0, y: 0 }, { style: 'illustrated' });
  assert.equal(c.calls[1].style, 'rgba(243,234,210,.9)');
  assert.ok(c.calls[1].font.startsWith('italic '));
  // andere Stile und Kampfkarten: wie bisher
  for (const style of [null, 'colour', 'parchment']) {
    c = recorder();
    drawLabel(c, river, { style });
    assert.equal(c.calls[1].style, '#2a1e10');
    assert.ok(!c.calls[1].font.includes('italic'));
    assert.equal(c.calls[0].blur, 3);
  }
});
