// Reisewerkzeug: Messen in Feldern/Meilen, Tempo, Gelände nach den Regeln 2014 und 2024, Straßen, Wasser, Brücken,
// Wegsuche und Tagesmarken – mit kleinen, von Hand gebauten Karten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, speedOf, planRoute, findPath, travelContext, terrainCode, fmtDays, fmtMiles, rulerText, rulerLines, PACE, milesPerPx } from '../public/js/travel.js';
import { hexGeom, hexToPixel } from '../public/js/hexgrid.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
// 6-Meilen-Felder zu 120 px: 0,05 Meilen je Pixel, 20 px je Meile
const HEX = { type: 'hex', size: 120, orient: 'flat', unit: 'mi', per: 6 };

/** Gelände aus Zeilen (ein Zeichen je Zelle). */
const terrain = (rows, step = 20) => ({ step, cols: rows[0].length, rows: rows.length, codes: rows.join('') });

test('Lineal auf Sechseckkarten: Felder, Meilen, Reisezeit', () => {
  const k = hexGeom(HEX);
  const a = hexToPixel(k, 0, 0);
  const b = hexToPixel(k, 4, 0);
  const m = measure(HEX, a.x, a.y, b.x, b.y);
  assert.equal(m.cells, 4);
  assert.ok(near(m.mi, 24)); // (4,0) liegt genau 4 Feldabstände entfernt
  assert.equal(rulerText(m, () => 'x'), '36 km (24 mi) · 1 Tag · ≈ 4 Felder');
  // waagrecht über flache Sechsecke: Luftlinie in Meilen, die Felderzahl (Zickzack) nur als Zusatz
  const c = hexToPixel(k, 8, -4);
  const w = measure(HEX, a.x, a.y, c.x, c.y);
  assert.equal(w.cells, 8);
  assert.ok(near(w.mi, (Math.hypot(c.x - a.x, c.y - a.y) / 120) * 6));
  assert.ok(w.mi < 42);
  // dieselbe Strecke als Reiseroute: gleiche Meilen wie das Lineal
  assert.ok(near(planRoute({ grid: HEX }, HEX, [[a.x, a.y], [c.x, c.y]], {}).total.mi, w.mi));
  assert.deepEqual(rulerLines(w, () => 'x'), ['62 km (42 mi)', '1,7 Tage · ≈ 8 Felder']);
  // Kampfkarte mit Sechsecken in Fuß
  const ft = measure({ type: 'hex', size: 70, feet: 5 }, 35, 35, 35 + 70 * 3, 35);
  assert.equal(ft.mi, null);
  assert.ok(ft.cells >= 2 && ft.ft === ft.cells * 5);
});

test('Quadratraster wie bisher: 5e-Diagonalregel in Fuß', () => {
  const g = { size: 70, sizeX: 70, sizeY: 70, feet: 5 };
  assert.deepEqual(measure(g, 0, 0, 210, 140), { cells: 3, ft: 15, mi: null });
  assert.deepEqual(measure(g, 0, 0, 0, 0), { cells: 0, ft: 0, mi: null });
  // Quadrate in Meilen: Luftlinie
  const mi = measure({ size: 100, sizeX: 100, sizeY: 100, unit: 'mi', per: 1 }, 0, 0, 300, 400);
  assert.ok(near(mi.mi, 5));
});

test('Reisezeit und Entfernungen als Text', () => {
  assert.equal(fmtDays(0.5), '4 Std.');
  assert.equal(fmtDays(1), '1 Tag');
  assert.equal(fmtDays(2.25), '2,3 Tage');
  assert.equal(fmtDays(Infinity), 'unpassierbar');
  assert.equal(fmtMiles(24), '36 km (24 mi)');
  assert.ok(near(milesPerPx(HEX), 0.05));
});

test('Tempo je Gelände: Regeln 2014 (schwieriges Gelände halbiert, Straße normal)', () => {
  assert.equal(speedOf('o', 'normal'), 24);
  assert.equal(speedOf('o', 'fast'), 30);
  assert.equal(speedOf('o', 'slow'), 18);
  for (const c of 'fhmst') assert.equal(speedOf(c, 'normal'), 12, c);
  assert.equal(speedOf('d', 'normal'), 24);
  assert.equal(speedOf('r', 'normal'), 24);
  assert.equal(speedOf('w', 'normal'), 0);
});

test('Tempo je Gelände: Regeln 2024 (Höchsttempo, Straße eine Stufe schneller)', () => {
  assert.equal(speedOf('o', 'fast', '2024'), 30);
  assert.equal(speedOf('f', 'fast', '2024'), 24);
  assert.equal(speedOf('f', 'normal', '2024'), 24);
  assert.equal(speedOf('m', 'normal', '2024'), 18);
  assert.equal(speedOf('s', 'fast', '2024'), 18);
  // Straße durch den Wald: schnell erlaubt; durchs Gebirge: normal
  assert.equal(speedOf('r', 'fast', '2024', 'f'), 30);
  assert.equal(speedOf('r', 'fast', '2024', 'm'), 24);
  assert.equal(speedOf('r', 'slow', '2024', 'o'), 18);
});

test('Route ohne Gelände: gerade Strecke, 24 Meilen am Tag, Tagesmarken', () => {
  const map = { grid: HEX };
  // 60 Meilen = 1200 px nach rechts
  const r = planRoute(map, HEX, [[0, 0], [1200, 0]], { pace: 'normal' });
  assert.ok(near(r.total.mi, 60));
  assert.ok(near(r.total.days, 2.5));
  assert.equal(r.total.cells, 10);
  assert.deepEqual(r.marks.map((m) => m[2]), [1, 2]);
  // Tag 1 endet nach 24 Meilen = 480 px
  assert.ok(near(r.marks[0][0], 480, 1) && near(r.marks[1][0], 960, 1));
  const fast = planRoute(map, HEX, [[0, 0], [1200, 0]], { pace: 'fast' });
  assert.ok(near(fast.total.days, 2));
  const slow = planRoute(map, HEX, [[0, 0], [600, 0], [600, 600]], { pace: 'slow' });
  assert.equal(slow.legs.length, 2);
  assert.ok(near(slow.total.mi, 60) && near(slow.total.days, 60 / 18));
});

test('Gelände bremst: Wald halbiert (2014), Straße hebt es auf', () => {
  // 10 Zellen à 20 px = 10 Meilen; Mitte Wald
  const map = { grid: HEX, terrain: terrain(['oooffffooo', 'rrrrrrrrrr']) };
  const r = planRoute(map, HEX, [[0, 10], [200, 10]], { pace: 'normal' });
  assert.ok(near(r.total.mi, 10));
  assert.ok(near(r.legs[0].by.f, 4) && near(r.legs[0].by.o, 6));
  assert.ok(near(r.total.days, 6 / 24 + 4 / 12));
  const road = planRoute(map, HEX, [[0, 30], [200, 30]], { pace: 'normal' });
  assert.ok(near(road.total.days, 10 / 24));
  assert.ok(near(road.legs[0].by.r, 10));
  // 2024: normales Tempo im Wald ohne Abzug, schnelles nur auf der Straße (Wald + Straße = schnell)
  const r24 = planRoute(map, HEX, [[0, 10], [200, 10]], { pace: 'fast', rule: '2024' });
  assert.ok(near(r24.total.days, 6 / 30 + 4 / 24));
  const road24 = planRoute(map, HEX, [[0, 30], [200, 30]], { pace: 'fast', rule: '2024' });
  assert.ok(near(road24.total.days, 10 / 30));
});

test('Gelände unter der Straße (2024): Straße durchs Gebirge erlaubt nur normales Tempo', () => {
  const map = { grid: HEX, terrain: terrain(['mmmmmmmmmm', 'rrrrrrrrrr', 'mmmmmmmmmm']) };
  const ctx = travelContext(map, HEX, { pace: 'fast', rule: '2024' });
  assert.equal(ctx.base(50, 30), 'm');
  const r = planRoute(map, HEX, [[0, 30], [200, 30]], { pace: 'fast', rule: '2024' });
  assert.ok(near(r.total.days, 10 / 24));
});

test('Wasser ist unpassierbar – außer über Straße (Brücke) oder an einer Furt', () => {
  const rows = ['ooooowoooo', 'ooooowoooo', 'oooooroooo', 'ooooowoooo'];
  const map = { grid: HEX, terrain: terrain(rows) };
  const blocked = planRoute(map, HEX, [[10, 10], [190, 10]], {});
  assert.equal(blocked.legs[0].blocked, true);
  assert.equal(blocked.total.days, Infinity);
  // über die Brücke (Straßenzelle im Fluss)
  const bridge = planRoute(map, HEX, [[10, 50], [190, 50]], {});
  assert.equal(bridge.legs[0].blocked, false);
  // Furt als Ort der Karte macht das Wasser daneben passierbar
  const ford = { ...map, places: { f1: { id: 'f1', x: 110, y: 10, name: 'Furt', place: { name: 'Furt', kind: 'ford' } } } };
  assert.equal(planRoute(ford, HEX, [[10, 10], [190, 10]], {}).legs[0].blocked, false);
  // Wegsuche findet die Brücke von selbst
  const routed = planRoute(map, HEX, [[10, 10], [190, 10]], { roads: true });
  assert.equal(routed.legs[0].blocked, false);
  assert.equal(routed.legs[0].routed, true);
  assert.ok(routed.legs[0].by.r > 0);
  assert.ok(routed.path.every(([x, y]) => terrainCode(map.terrain, x, y) !== 'w'));
  // ganz abgeschnitten: kein Weg, gerade Linie bleibt unpassierbar
  const cut = { grid: HEX, terrain: terrain(['ooooowoooo', 'ooooowoooo']) };
  assert.equal(findPath(travelContext(cut, HEX), [10, 10], [190, 10]), null);
  assert.equal(planRoute(cut, HEX, [[10, 10], [190, 10]], { roads: true }).legs[0].blocked, true);
});

test('Wegsuche folgt der Straße, wenn sie schneller ist', () => {
  // Wald mit einer Straße außen herum: über die Straße (2014: 24 mi/Tag) schneller als quer durch den Wald (12)
  const rows = [
    'rrrrrrrrrrrr',
    'rffffffffffr',
    'rffffffffffr',
    'rffffffffffr',
    'rffffffffffr',
  ];
  const map = { grid: HEX, terrain: terrain(rows) };
  const straight = planRoute(map, HEX, [[10, 90], [230, 90]], {});
  const routed = planRoute(map, HEX, [[10, 90], [230, 90]], { roads: true });
  assert.ok(routed.total.days < straight.total.days, `${routed.total.days} < ${straight.total.days}`);
  assert.ok(routed.legs[0].by.r > routed.total.mi * 0.6);
  assert.ok(routed.path.length >= 4);
});

test('Tagesmarken laufen über mehrere Etappen weiter und stoppen nach einer unpassierbaren', () => {
  const map = { grid: HEX };
  const r = planRoute(map, HEX, [[0, 0], [400, 0], [800, 0], [1300, 0]], { pace: 'normal' });
  assert.deepEqual(r.marks.map((m) => m[2]), [1, 2]);
  assert.ok(near(r.total.mi, 65));
  const wet = { grid: HEX, terrain: terrain(['oooooooooowooooooooo'], 40) };
  const b = planRoute(wet, HEX, [[0, 20], [700, 20], [790, 20]], {});
  assert.equal(b.legs[0].blocked, true);
  assert.equal(b.marks.length, 0);
  assert.equal(PACE.normal, 24);
});

test('Wegpunkt im Wasser (Hafen): Ufer zählt als Land; Wegpunkt an Land: Fluss daneben bleibt gesperrt', () => {
  // Meer links (3 Spalten), dahinter Land
  const map = { grid: HEX, terrain: terrain(['wwwooooooooo', 'wwwooooooooo', 'wwwooooooooo']) };
  const harbour = planRoute(map, HEX, [[50, 30], [130, 30]], {});
  assert.equal(harbour.legs[0].blocked, false);
  const routed = planRoute(map, HEX, [[50, 30], [130, 30]], { roads: true });
  assert.equal(routed.legs[0].blocked, false);
  // an Land knapp neben dem Fluss: über den Fluss ohne Brücke bleibt unpassierbar
  const river = { grid: HEX, terrain: terrain(['oooooowooooo', 'oooooowooooo']) };
  assert.equal(planRoute(river, HEX, [[115, 10], [150, 10]], {}).legs[0].blocked, true);
});

test('Wegsuche ohne Treppen: schräg über offenes Land nicht länger als die Luftlinie', () => {
  const rows = Array.from({ length: 60 }, () => 'o'.repeat(80));
  rows[59] = 'r'.repeat(80); // eine Straße weit weg
  const map = { grid: HEX, terrain: terrain(rows) };
  const a = [15, 15];
  const b = [1500, 630]; // etwa 22,5°
  const straight = planRoute(map, HEX, [a, b], {});
  const routed = planRoute(map, HEX, [a, b], { roads: true });
  assert.ok(routed.total.mi <= straight.total.mi * 1.01, `${routed.total.mi} vs ${straight.total.mi}`);
  // um einen Wald herum wird dagegen nicht abgekürzt
  const forest = Array.from({ length: 20 }, (_, j) => (j >= 4 && j <= 15 ? 'oooooffffffffffooooo' : 'o'.repeat(20)));
  const fm = { grid: HEX, terrain: terrain(forest) };
  const around = planRoute(fm, HEX, [[10, 190], [390, 190]], { roads: true });
  const through = planRoute(fm, HEX, [[10, 190], [390, 190]], {});
  assert.ok(around.total.days < through.total.days);
  assert.ok(!(around.legs[0].by.f > 1), JSON.stringify(around.legs[0].by));
});

test('Großes Gelände (grob abgesucht): schmale Brücke wird gefunden', () => {
  const cols = 700;
  const rowsN = 620;
  const rows = [];
  for (let j = 0; j < rowsN; j++) rows.push('o'.repeat(349) + (j === 300 ? 'r' : 'w') + 'o'.repeat(cols - 350));
  const map = { grid: { type: 'hex', size: 120, unit: 'mi', per: 6 }, terrain: terrain(rows, 4) };
  const r = planRoute(map, map.grid, [[100, 100], [2600, 100]], { roads: true });
  assert.equal(r.legs[0].blocked, false);
  assert.ok(r.legs[0].by.r > 0);
});

test('Tagesmarke an einer Etappengrenze nur einmal', () => {
  const map = { grid: HEX };
  const r = planRoute(map, HEX, [[0, 0], [480, 0], [960, 0], [1200, 0]], {});
  assert.deepEqual(r.marks.map((m) => m[2]), [1, 2]);
});

test('Straßen folgen: bei gleicher Reisezeit die Straße bis etwa 15 % Umweg, darüber gerade übers Feld', () => {
  // offenes Land; Straße als flacher Bogen nach unten (Umweg je nach Tiefe)
  const lane = (depth) => {
    const rows = Array.from({ length: 30 }, () => 'o'.repeat(100).split(''));
    for (let i = 0; i < 100; i++) {
      const j = 2 + Math.round(depth * Math.sin((Math.PI * i) / 99));
      rows[j][i] = 'r';
    }
    return { grid: HEX, terrain: terrain(rows.map((r) => r.join(''))) };
  };
  const a = [10, 50];
  const b = [1990, 50];
  const near10 = lane(6); // Umweg wenige Prozent
  const r1 = planRoute(near10, HEX, [a, b], { roads: true });
  assert.ok(r1.legs[0].by.r > r1.total.mi * 0.8, JSON.stringify(r1.legs[0].by));
  // Zeit wie berechnet: auf offenem Land gleich schnell, der Umweg kostet also Zeit
  const straight = planRoute(near10, HEX, [a, b], {});
  assert.ok(r1.total.days >= straight.total.days - 1e-9);
  const far = lane(26); // Umweg weit über 15 %
  const r2 = planRoute(far, HEX, [a, b], { roads: true });
  assert.ok(!(r2.legs[0].by.r > r2.total.mi * 0.3), JSON.stringify(r2.legs[0].by));
});
