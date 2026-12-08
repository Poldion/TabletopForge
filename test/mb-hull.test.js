// Kartenbauer: Schiffsrumpf (Raum k: 'hull') und Brüstung (Wandart rail) – Umriss aus Bug, Mittelstücken und Heck,
// Breitenverlauf, Kanten (Reling, Bordwand), Öffnungen, Räume zum Aufdecken, Lage von Teilen beim Umbauen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hullGeom, hullDims, hullAnchor, hullPlace, hullOutRot, hullPieces, hullCovered, inRoom, roomAt, roomBox, roomMid, roomRoofed, buildingOutline, wallSegments, roomZones, nearestWall, polyArea, SHIP_TYPES, HULL_BOWS, HULL_STERNS } from '../public/js/mb-geom.js';

const close = (a, b, eps = 0.6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const ship = (extra = {}) => ({ id: 'h', k: 'hull', x: 2100, y: 700, rot: 90, beam: 350, n: 4, bow: 'galleon', stern: 'galleon', wall: 'rail', ...extra });

test('Rumpf aus Abschnitten: Länge = Bug + 2 Felder je Mittelstück + Heck, Bug und Heck wachsen mit der Breite', () => {
  const d = hullDims(ship());
  assert.equal(d.bowLen, Math.round((1.1 * 350) / 35) * 35);
  assert.equal(d.sternLen, 350);
  assert.equal(d.midLen, 4 * 140);
  assert.equal(d.L, d.bowLen + d.midLen + d.sternLen);
  // länger nur durch Mittelstücke: Bug und Heck bleiben gleich
  const d2 = hullDims(ship({ n: 9 }));
  assert.equal(d2.bowLen, d.bowLen);
  assert.equal(d2.L - d.L, 5 * 140);
  // breiter: Bug und Heck wachsen mit
  assert.ok(hullDims(ship({ beam: 455 })).bowLen > d.bowLen);
  // jede Schiffsart und Größe passt auf die Karte (höchstens 40 Felder lang)
  for (const [k, t] of Object.entries(SHIP_TYPES)) {
    assert.ok(HULL_BOWS[t.bow] && HULL_STERNS[t.stern], k);
    for (const [B, n] of Object.values(t.sizes)) assert.ok(hullDims({ beam: B, n, bow: t.bow, stern: t.stern }).L <= 40 * 70, k);
  }
});

test('Breitenverlauf: spitzer Bug, größte Breite in der Mitte, flacher Spiegel; nichts schwingt über die Breite hinaus', () => {
  const g = hullGeom(ship({ taper: false }));
  close(g.hb(0), 0);
  close(g.hb(g.bowLen + 70), 175, 1);
  close(g.hb(g.L), 0.6 * 175, 1);
  let max = 0;
  for (let u = 0; u <= g.L; u += 5) max = Math.max(max, g.hb(u));
  assert.ok(max <= 175.01, `max ${max}`);
  // Bug wird stetig breiter, Heck stetig schmaler
  for (let u = 5; u <= g.bowLen; u += 5) assert.ok(g.hb(u) >= g.hb(u - 5) - 1e-6);
  for (let u = g.L - g.sternLen + 5; u <= g.L; u += 5) assert.ok(g.hb(u) <= g.hb(u - 5) + 1e-6);
  // Mittelstücke ab drei laufen leicht ein, Lastkahn und Galeere sind parallel
  const t = hullGeom(ship({ n: 5 }));
  assert.ok(t.hb(t.bowLen) < 175 && t.hb(t.bowLen) > 0.96 * 175);
  const p = hullGeom(ship({ n: 5, taper: false }));
  close(p.hb(p.bowLen), 175, 0.01);
});

test('Lage und Drehung: Vorsteven bei x/y, Bug in Richtung rot, Steuerbord rechts; Umriss liegt im Rahmen', () => {
  const g = hullGeom(ship());
  assert.deepEqual(g.stem, [2100, 700]);
  close(g.sternPt[0], 2100 - g.L);
  close(g.sternPt[1], 700);
  // rot 90: Bug nach rechts, Steuerbord nach unten
  const [, ys] = g.world(500, 100);
  assert.ok(ys > 700);
  const [u, v] = g.local(...g.world(321, -45));
  close(u, 321);
  close(v, -45);
  const [bx, by, bw, bh] = roomBox(ship());
  close(bw, g.L, 1);
  close(bh, 350, 1);
  assert.ok(g.poly.every(([x, y]) => x >= bx - 0.1 && x <= bx + bw + 0.1 && y >= by - 0.1 && y <= by + bh + 0.1));
  // Fläche des Umrisses: zwischen Rechteck und Raute
  const A = Math.abs(polyArea(g.poly));
  assert.ok(A < g.L * 350 && A > 0.6 * g.L * 350);
  // in Raum, Raummitte, oberster Raum
  assert.ok(inRoom(ship(), ...roomMid(ship())));
  assert.ok(!inRoom(ship(), 2150, 700));
  assert.ok(inRoom(ship(), 2110, 700, -20)); // vergrößert: knapp vor dem Bug
  assert.equal(roomAt([ship()], 1500, 700)?.id, 'h');
});

test('Kanten: Reling rundum, unter den Aufbauten (encl) Bordwand; Teilstück (Achterdeck) und eingerücktes Deck', () => {
  const g = hullGeom(ship());
  assert.equal(g.edges.length, 1);
  assert.equal(g.edges[0].kind, 'rail');
  assert.ok(g.edges[0].closed);
  const e = hullGeom(ship({ encl: [0, 280] }));
  assert.deepEqual(e.edges.map((q) => q.kind).sort(), ['hull', 'rail']);
  const hullEdge = e.edges.find((q) => q.kind === 'hull');
  // die Bordwand läuft um das Heck: ihre Enden liegen 280 px vor dem Heck
  for (const p of [hullEdge.pts[0], hullEdge.pts.at(-1)]) close(e.local(...p)[0], e.L - 280, 1);
  assert.ok(hullCovered(ship({ encl: [0, 280] }), ...e.world(e.L - 100, 0)));
  assert.ok(!hullCovered(ship({ encl: [0, 280] }), ...e.mid));
  // Achterdeck: nur die letzten len px, mit Einzug
  const a = hullGeom(ship({ part: 'aft', len: 420, inset: 35 }));
  close(a.ua, a.L - 420, 0.5);
  close(a.h(a.L - 200), a.hb(a.L - 200) - 35);
  // Laderaum: eingerückt, das spitze Ende rückt nach innen
  const h = hullGeom(ship({ wall: 'hull', inset: 70 }));
  assert.ok(h.ua > 30);
  assert.equal(h.edges[0].kind, 'hull');
  assert.ok(hullCovered(ship({ wall: 'hull' }), ...h.mid));
});

test('Licht: Bordwand sperrt (außer an Pforten), Reling nicht; Räume zum Aufdecken folgen beiden', () => {
  const r = ship({ encl: [0, 280] });
  const g = hullGeom(r);
  const light = wallSegments([r], [], []);
  const all = wallSegments([r], [], [], [], [], { rails: true });
  assert.ok(light.length > 0 && all.length > light.length);
  // nur die Bordwand achtern sperrt das Licht
  assert.ok(light.every(([x1, y1, x2, y2]) => g.local((x1 + x2) / 2, (y1 + y2) / 2)[0] > g.L - 290));
  // Schott vor der Kajüte: zwei Räume (Deck und Kajüte), das Wasser drumherum ist keiner
  const u = g.L - 280;
  const [x1, y1] = g.world(u, -g.h(u));
  const [x2, y2] = g.world(u, g.h(u));
  const zones = roomZones([r], [{ x1, y1, x2, y2, kind: 'wood' }], [], 2800, 1400);
  assert.equal(zones.length, 2);
  // Unterdeck ringsum Bordwand: ein geschlossener Raum, dicht fürs Licht
  const below = ship({ wall: 'hull' });
  assert.ok(wallSegments([below], [], []).length > 20);
  assert.equal(roomZones([below], [], [], 2800, 1400).length, 1);
  // Stückpforte (Fenster) in der Bordwand eines Unterdecks: lässt Licht durch, Tür ebenso
  const low = ship({ wall: 'hull' });
  const gl = hullGeom(low);
  const [px, py] = gl.world(700, gl.h(700));
  const port = { k: 'window', x: px, y: py, a: 0, w: 42 };
  const pieces = hullPieces(low, gl.edges[0], [port], true);
  // geschlossener Zug, an der Pforte geöffnet (zwei Stücke, die sich am Anfang des Zugs treffen)
  assert.equal(pieces.length, 2);
  const ends = [pieces[0].at(-1), pieces[1][0]];
  for (const p of ends) close(Math.hypot(p[0] - px, p[1] - py), 21, 1.5);
  close(Math.hypot(pieces[0][0][0] - pieces[1].at(-1)[0], pieces[0][0][1] - pieces[1].at(-1)[1]), 0, 0.5);
  assert.equal(hullPieces(low, gl.edges[0], [port], false).length, 1); // fürs Bild bleibt die Wand (Pforte drauf)
  close(hullPieces(low, gl.edges[0], [port], false)[0].length, gl.edges[0].pts.length, 0.1);
  // Wrack: Lücken in der Reling, bei gleicher Lage immer dieselben
  const w1 = hullPieces({ ...r, ruin: true, id: 'w' }, hullGeom(r).edges[0]);
  const w2 = hullPieces({ ...r, ruin: true, id: 'w' }, hullGeom(r).edges[0]);
  assert.ok(w1.length > 2);
  assert.deepEqual(w1, w2);
  // Türen und Pforten finden ihre Kante (nearestWall über die Umrissstücke des Rumpfs)
  const near = nearestWall(buildingOutline([low]), [], px + 3, py + 4);
  assert.ok(near.d < 6);
});

test('Brüstung: als Raumkante (Balkon am Haus) und als freie Wand – hält Licht nicht auf, begrenzt aber Räume', () => {
  const house = { id: 'a', k: 'rect', x: 140, y: 140, w: 280, h: 210 };
  const balcony = { id: 'b', k: 'rect', x: 420, y: 140, w: 140, h: 210, wall: 'rail' };
  const o = buildingOutline([house, balcony]);
  const rails = o.segs.filter((s) => s.rail);
  // Brüstung an drei Seiten, an der Hauswand keine
  assert.equal(rails.length, 3);
  assert.ok(!rails.some((s) => s.x1 === 420 && s.x2 === 420));
  assert.ok(o.segs.some((s) => !s.rail && s.x1 === 420 && s.x2 === 420));
  const light = wallSegments([house, balcony], [], []);
  assert.ok(!light.some(([x1, , x2]) => x1 > 425 && x2 > 425));
  const zones = roomZones([house, balcony], [], [], 1000, 700);
  assert.equal(zones.length, 2);
  assert.ok(!roomRoofed(balcony, 480, 200) && roomRoofed(house, 200, 200));
  // freistehende Brüstung: kein Licht-Hindernis, mit opts.rails dabei
  const free = [{ id: 'w', x1: 0, y1: 500, x2: 400, y2: 500, kind: 'rail' }];
  assert.equal(wallSegments([], free, []).length, 0);
  assert.equal(wallSegments([], free, [], [], [], { rails: true }).length, 1);
  // runde Plattform mit Brüstung: ein Bogen, als Brüstung gekennzeichnet
  const top = buildingOutline([{ id: 'c', k: 'circle', cx: 700, cy: 300, r: 105, wall: 'rail' }]);
  assert.equal(top.arcs.length, 1);
  assert.ok(top.arcs[0].rail);
});

test('Umbauen: Teile wandern mit Abschnitt und Kante, nach außen gedrehte Teile behalten ihre Richtung', () => {
  const r = ship();
  const g0 = hullGeom(r);
  // Kanone an der Steuerbordreling in der hinteren Hälfte der Mitte, Mast auf der Mittellinie, Ruder hinter dem Heck
  const pts = { gun: g0.world(g0.bowLen + 420, g0.h(g0.bowLen + 420) - 46), mast: g0.world(g0.bowLen + 140, 0), rudder: g0.world(g0.L + 54, 0), bow: g0.world(g0.bowLen * 0.5, 20) };
  const A = Object.fromEntries(Object.entries(pts).map(([k, p]) => [k, hullAnchor(g0, ...p)]));
  const g1 = hullGeom(ship({ n: 7, beam: 455 }));
  const gun = g1.local(...hullPlace(g1, A.gun));
  // hintere Hälfte der Mitte: gleicher Abstand zum Ende der Mittelstücke, gleicher Abstand zur Reling
  close(g1.bowLen + g1.midLen - gun[0], g0.bowLen + g0.midLen - (g0.bowLen + 420), 1);
  close(g1.h(gun[0]) - gun[1], 46, 1);
  const mast = g1.local(...hullPlace(g1, A.mast));
  close(mast[0], g1.bowLen + 140, 1);
  close(mast[1], 0, 0.5);
  close(g1.local(...hullPlace(g1, A.rudder))[0], g1.L + 54, 1);
  close(g1.local(...hullPlace(g1, A.bow))[0] / g1.bowLen, 0.5, 0.01);
  // nach außen: Steuerbord bei Kurs 90° zeigt nach unten (180°), Backbord nach oben
  assert.equal(hullOutRot(g0, g0.bowLen + 300, 1), 180);
  assert.equal(hullOutRot(g0, g0.bowLen + 300, -1), 0);
  // am Bug zeigt die Normale schräg nach vorn
  const bowRot = hullOutRot(g0, g0.bowLen * 0.3, 1);
  assert.ok(bowRot > 90 && bowRot < 180);
});
