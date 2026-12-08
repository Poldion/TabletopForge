// Sechseckraster: Feld ↔ Pixel, Abstand, Nachbarn, Einrasten, Ausrichtung per Rechteck – flach und spitz oben,
// mit und ohne Versatz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexGeom, hexToPixel, pixelToHex, hexDistance, hexNeighbors, snapHex, hexSteps, hexCorners, forHexesIn, traceHexGrid, hexFromRect, hexCount, isHex } from '../public/js/hexgrid.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const GRIDS = [
  { type: 'hex', size: 140, orient: 'flat' },
  { type: 'hex', size: 140, orient: 'pointy' },
  { type: 'hex', size: 63.5, orient: 'flat', offsetX: 17, offsetY: -9 },
  { type: 'hex', size: 47, orient: 'pointy', offsetX: -30, offsetY: 12.5 },
];

test('isHex erkennt nur Sechseckraster', () => {
  assert.equal(isHex({ type: 'hex' }), true);
  assert.equal(isHex({ size: 70 }), false);
  assert.equal(isHex(null), false);
});

test('erstes Feld berührt die linke und obere Bildkante', () => {
  const f = hexGeom({ size: 140, orient: 'flat' });
  const c = hexToPixel(f, 0, 0);
  assert.ok(near(c.x, 140 / Math.sqrt(3)) && near(c.y, 70));
  // linke Ecke bei x = 0, obere flache Seite bei y = 0
  const xs = hexCorners(f, c.x, c.y).map((p) => p[0]);
  const ys = hexCorners(f, c.x, c.y).map((p) => p[1]);
  assert.ok(near(Math.min(...xs), 0) && near(Math.min(...ys), 0));
  const p = hexGeom({ size: 140, orient: 'pointy' });
  const cp = hexToPixel(p, 0, 0);
  assert.ok(near(cp.x, 70) && near(cp.y, 140 / Math.sqrt(3)));
  assert.ok(near(Math.min(...hexCorners(p, cp.x, cp.y).map((q) => q[1])), 0));
});

test('Pixel → Feld → Pixel trifft die Feldmitte, in beiden Ausrichtungen und mit Versatz', () => {
  for (const g of GRIDS) {
    const k = hexGeom(g);
    for (let q = -4; q <= 6; q++) {
      for (let r = -5; r <= 5; r++) {
        const c = hexToPixel(k, q, r);
        assert.deepEqual(pixelToHex(k, c.x, c.y), { q, r });
        // Punkte knapp innerhalb des Felds (90 % des Inkreises in alle Richtungen) gehören zum selben Feld
        for (let a = 0; a < 12; a++) {
          const ang = (a * Math.PI) / 6 + 0.1;
          const x = c.x + Math.cos(ang) * k.size * 0.45;
          const y = c.y + Math.sin(ang) * k.size * 0.45;
          assert.deepEqual(pixelToHex(k, x, y), { q, r }, `${g.orient} ${q},${r} Winkel ${a}`);
        }
      }
    }
  }
});

test('Nachbarn liegen genau einen Feldabstand (size) entfernt und haben Abstand 1', () => {
  for (const g of GRIDS) {
    const k = hexGeom(g);
    const c = hexToPixel(k, 2, -1);
    const ns = hexNeighbors(2, -1);
    assert.equal(ns.length, 6);
    for (const n of ns) {
      const p = hexToPixel(k, n.q, n.r);
      assert.ok(near(Math.hypot(p.x - c.x, p.y - c.y), k.size, 1e-9));
      assert.equal(hexDistance({ q: 2, r: -1 }, n), 1);
    }
  }
});

test('Abstand in Feldern', () => {
  assert.equal(hexDistance({ q: 0, r: 0 }, { q: 0, r: 0 }), 0);
  assert.equal(hexDistance({ q: 0, r: 0 }, { q: 3, r: 0 }), 3);
  assert.equal(hexDistance({ q: 0, r: 0 }, { q: 3, r: -3 }), 3);
  assert.equal(hexDistance({ q: 0, r: 0 }, { q: 2, r: 2 }), 4);
  assert.equal(hexDistance({ q: -2, r: 5 }, { q: 1, r: -1 }), 6);
  // gerade Linie quer über die Karte: flach oben 10 Felder senkrecht = 10
  const g = { type: 'hex', size: 100, orient: 'flat' };
  const a = hexToPixel(hexGeom(g), 3, 0);
  const b = hexToPixel(hexGeom(g), 3, 10);
  assert.equal(hexSteps(g, a.x, a.y, b.x, b.y), 10);
  // waagerecht im Zickzack: 8 Spalten weiter sind 8 Felder
  const c = hexToPixel(hexGeom(g), 11, -4);
  assert.equal(hexSteps(g, a.x, a.y, c.x, c.y), 8);
});

test('Einrasten auf die Feldmitte', () => {
  for (const g of GRIDS) {
    const k = hexGeom(g);
    const c = hexToPixel(k, -1, 3);
    const s = snapHex(g, c.x + k.size * 0.3, c.y - k.size * 0.2);
    assert.ok(near(s.x, c.x) && near(s.y, c.y));
  }
});

test('Raster eines Ausschnitts: alle Felder, jede Kante einmal', () => {
  for (const g of GRIDS) {
    const seen = new Set();
    forHexesIn(g, 0, 0, 800, 600, (q, r) => seen.add(`${q},${r}`));
    // jeder Punkt im Ausschnitt liegt in einem aufgezählten Feld
    for (let x = 0; x <= 800; x += 37) for (let y = 0; y <= 600; y += 29) {
      const h = pixelToHex(g, x, y);
      assert.ok(seen.has(`${h.q},${h.r}`), `${g.orient}: ${x},${y}`);
    }
    // Kanten zählen: keine doppelt
    const edges = new Map();
    let from = null;
    const key = (a, b) => [a, b].map((p) => p.map((v) => Math.round(v * 10 + 0.3)).join(':')).sort().join('|');
    traceHexGrid(g, { moveTo: (x, y) => (from = [x, y]), lineTo: (x, y) => (edges.set(key(from, [x, y]), (edges.get(key(from, [x, y])) || 0) + 1), (from = [x, y])) }, 0, 0, 800, 600);
    assert.ok([...edges.values()].every((n) => n === 1), 'Kante doppelt gezeichnet');
    // die sechs Kanten eines Felds mitten im Ausschnitt sind alle dabei
    const k = hexGeom(g);
    const h = pixelToHex(k, 400, 300);
    const c = hexToPixel(k, h.q, h.r);
    const cs = hexCorners(k, c.x, c.y);
    for (let i = 0; i < 6; i++) assert.ok(edges.has(key(cs[i], cs[(i + 1) % 6])), `${g.orient}: Kante ${i} fehlt`);
  }
});

test('Ausrichten per Rechteck um n Felder', () => {
  for (const orient of ['flat', 'pointy']) {
    const truth = { type: 'hex', size: 88, orient, offsetX: 23, offsetY: 41 };
    const k = hexGeom(truth);
    // Rechteck um drei Felder einer Spalte (flach) bzw. Zeile (spitz)
    const c0 = hexToPixel(k, 4, 2);
    const c2 = orient === 'flat' ? hexToPixel(k, 4, 4) : hexToPixel(k, 6, 2);
    const rect = orient === 'flat' ? [c0.x - k.R, c0.y - k.size / 2, c2.x + k.R, c2.y + k.size / 2] : [c0.x - k.size / 2, c0.y - k.R, c2.x + k.size / 2, c2.y + k.R];
    const got = hexFromRect(orient, ...rect, 3);
    assert.ok(near(got.size, 88, 0.01));
    const k2 = hexGeom({ ...got, orient });
    // gleiche Feldmitten wie das wahre Raster
    for (const [x, y] of [[100, 100], [517, 333], [905, 77]]) {
      const a = snapHex(truth, x, y);
      const b = snapHex({ ...got, orient, type: 'hex' }, x, y);
      assert.ok(near(a.x, b.x, 0.05) && near(a.y, b.y, 0.05), `${orient}: ${x},${y}`);
    }
    assert.ok(k2.size > 0);
  }
  assert.equal(hexFromRect('flat', 0, 0, 10, 2, 3), null);
});

test('Feldanzahl eines Bilds', () => {
  const c = hexCount({ size: 140, orient: 'flat' }, 4200, 2800);
  assert.ok(c.cols > 34 && c.cols < 35 && near(c.rows, 20));
  const p = hexCount({ size: 140, orient: 'pointy' }, 4200, 2800);
  assert.ok(near(p.cols, 30) && p.rows > 22 && p.rows < 23);
});
