// Kartenbauer: gebogene Mauern – Bogen aus der Pfeilhöhe, glatter Anschluss, Ringe, Tore und Wände fürs Licht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallArc, bendFor, wallEndDir, wallPoints, wallDist, wallSegments, ringOutsides, ringAround, nearestWall, moatStrokes } from '../public/js/mb-geom.js';

const close = (a, b, eps = 0.5) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));

test('Gerade Wand hat keinen Bogen', () => {
  assert.equal(wallArc({ x1: 0, y1: 0, x2: 100, y2: 0 }), null);
  assert.equal(wallArc({ x1: 0, y1: 0, x2: 100, y2: 0, bend: 0.4 }), null);
});

test('Pfeilhöhe: der Scheitel liegt um bend neben der Mitte, beide Enden auf dem Bogen', () => {
  for (const bend of [30, -30, 100, -100]) {
    const w = { x1: 0, y1: 0, x2: 200, y2: 0, bend };
    const a = wallArc(w);
    const m = (a.a0 + a.a1) / 2;
    close(a.cx + Math.cos(m) * a.r, 100);
    close(a.cy + Math.sin(m) * a.r, bend);
    close(Math.hypot(w.x1 - a.cx, w.y1 - a.cy), a.r);
    close(Math.hypot(w.x2 - a.cx, w.y2 - a.cy), a.r);
    close(wallDist(w, 100, bend), 0);
    const pts = wallPoints(w, 20);
    assert.deepEqual(pts[0], [0, 0]);
    assert.deepEqual(pts.at(-1), [200, 0]);
  }
});

test('Höchstens ein Halbkreis', () => {
  const a = wallArc({ x1: 0, y1: 0, x2: 200, y2: 0, bend: 500 });
  close(a.r, 100);
  close(a.a1 - a.a0, Math.PI, 0.01);
});

test('Glatter Anschluss: bendFor läuft in der gewünschten Richtung los, wallEndDir liefert die Richtung am Ende', () => {
  const p = [0, 0];
  const q = [200, 50];
  for (const dir of [0.6, -0.4, 1.2]) {
    const w = { x1: p[0], y1: p[1], x2: q[0], y2: q[1], bend: bendFor(p, q, dir) };
    const pts = wallPoints(w, 1);
    const n = pts.length - 1;
    close(Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]), dir, 0.02);
    close(ang(Math.atan2(pts[n][1] - pts[n - 1][1], pts[n][0] - pts[n - 1][0]) - wallEndDir(w)), 0, 0.02);
    // am Anfang zeigt die Richtung von der Wand weg
    close(ang(wallEndDir(w, true) - dir - Math.PI), 0, 0.02);
  }
});

test('Rundmauer: Bögen nach außen auf einem gemeinsamen Kreis, geschlossener Ring mit Außenseite und Graben', () => {
  const n = 6;
  const R = 300;
  const pts = Array.from({ length: n }, (_, i) => [500 + Math.cos((2 * Math.PI * i) / n) * R, 500 + Math.sin((2 * Math.PI * i) / n) * R]);
  const bend = -R * (1 - Math.cos(Math.PI / n));
  const walls = pts.map((p, i) => ({ x1: p[0], y1: p[1], x2: pts[(i + 1) % n][0], y2: pts[(i + 1) % n][1], bend, kind: 'rampart' }));
  for (const w of walls) {
    const a = wallArc(w);
    close(a.cx, 500);
    close(a.cy, 500);
    close(a.r, R);
  }
  const outs = ringOutsides(walls);
  assert.equal(outs.size, n);
  // Graben folgt dem Bogen: alle Punkte etwa im gleichen Abstand vom Mittelpunkt
  const moat = ringAround(walls, walls[0], 100);
  assert.ok(moat.length > 3 * n);
  for (const [x, y] of moat) assert.ok(Math.abs(Math.hypot(x - 500, y - 500) - 400) < 12, `${x},${y}`);
});

test('Tor öffnet den Bogen, Licht und Sicht folgen der Krümmung', () => {
  const w = { x1: 0, y1: 0, x2: 400, y2: 0, bend: 80 };
  const a = wallArc(w);
  const m = (a.a0 + a.a1) / 2;
  const gate = { k: 'gate', x: a.cx + Math.cos(m) * a.r, y: a.cy + Math.sin(m) * a.r, a: 0, w: 100 };
  const near = nearestWall({ segs: [], arcs: [] }, [w], gate.x, gate.y + 3);
  close(near.d, 3);
  const segs = wallSegments([], [w], [gate]);
  assert.ok(segs.length > 6);
  // kein Stück durch die Toröffnung, alle Stücke auf dem Bogen
  for (const [x1, y1, x2, y2] of segs) {
    for (const [x, y] of [[x1, y1], [x2, y2], [(x1 + x2) / 2, (y1 + y2) / 2]]) assert.ok(Math.abs(Math.hypot(x - a.cx, y - a.cy) - a.r) < 3);
    assert.ok(Math.hypot((x1 + x2) / 2 - gate.x, (y1 + y2) / 2 - gate.y) > 40);
  }
});

test('Graben aus mehreren unregelmäßigen Strichen, mit Abstand zu Mauer und Türmen', () => {
  const n = 8;
  const R = 420;
  const pts = Array.from({ length: n }, (_, i) => [600 + Math.cos((2 * Math.PI * i) / n) * R, 600 + Math.sin((2 * Math.PI * i) / n) * R]);
  const bend = -R * (1 - Math.cos(Math.PI / n));
  const walls = pts.map((p, i) => ({ x1: p[0], y1: p[1], x2: pts[(i + 1) % n][0], y2: pts[(i + 1) % n][1], bend, kind: 'rampart' }));
  const strokes = moatStrokes(ringAround(walls, walls[0], 124), 44, 7);
  assert.ok(strokes.length > 3);
  const dists = [];
  for (const s of strokes) for (const [x, y] of s.pts) dists.push(Math.hypot(x - 600, y - 600) - s.r);
  // innerer Rand (Mittellinie minus Pinsel) bleibt außerhalb der Türme (Halbmesser 38)
  assert.ok(Math.min(...dists) > R + 38, String(Math.min(...dists)));
  // und die Breite schwankt
  assert.ok(new Set(strokes.map((s) => s.r)).size > 2);
});

test('blockWalls: gesperrte Gegenstände (Dächer) werden im Spiel zum Wandumriss, open und andere bleiben frei', async () => {
  const { blockWalls } = await import('../public/js/mb-geom.js');
  const size = () => ({ w: 280, h: 210 });
  const blocks = (t) => t === 'roofBlock';
  const w = blockWalls([{ id: 'a', t: 'roofBlock', x: 500, y: 400, rot: 0 }, { id: 'b', t: 'roofBlock', x: 0, y: 0, open: true }, { id: 'c', t: 'barrel', x: 9, y: 9 }], size, blocks);
  assert.equal(w.length, 4);
  // Rechteck genau auf dem Umriss (aneinanderstoßende Dächer ohne Spalt)
  const xs = w.flatMap(([x1, , x2]) => [x1, x2]);
  const ys = w.flatMap(([, y1, , y2]) => [y1, y2]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [360, 640, 295, 505]);
  // gedreht: Ecken bleiben im gleichen Abstand zur Mitte, geschlossener Zug
  const r = blockWalls([{ id: 'a', t: 'roofBlock', x: 0, y: 0, rot: 30 }], size, blocks);
  for (const [x1, y1] of r) assert.ok(Math.abs(Math.hypot(x1, y1) - Math.hypot(140, 105)) < 0.2);
  for (let k = 0; k < 4; k++) assert.deepEqual(r[k].slice(2), r[(k + 1) % 4].slice(0, 2));
});
