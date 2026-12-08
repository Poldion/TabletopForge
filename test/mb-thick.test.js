// Kartenbauer: massive Mauern (thick) – Bänder um Räume und auf freistehenden Mauern, Gehrung an Ecken, Laibungen an
// Türen, Licht und Sicht an beiden Seiten, kein Raum im Mauerwerk, Abstand zur Wand, dünne Wände unverändert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildingOutline, wallSegments, roomZones, massPolys, inMass, nearestWall, openingDepth, roomThick, wallThick, hasThick, wallDist, inPoly, arcPieces, endTowerR } from '../public/js/mb-geom.js';
import { sealDoor, wallsWithDoors } from '../public/js/doors.js';
import { visibilityPolygon } from '../public/js/visibility.js';

const close = (a, b, eps = 0.6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const hasSeg = (segs, x1, y1, x2, y2, eps = 1) => segs.some((s) => (Math.abs(s[0] - x1) < eps && Math.abs(s[1] - y1) < eps && Math.abs(s[2] - x2) < eps && Math.abs(s[3] - y2) < eps) || (Math.abs(s[0] - x2) < eps && Math.abs(s[1] - y2) < eps && Math.abs(s[2] - x1) < eps && Math.abs(s[3] - y1) < eps));

test('Dünne Wände: unverändert (Umriss, Lichtstrecken, Räume)', () => {
  const rooms = [{ id: 'a', k: 'rect', x: 280, y: 280, w: 420, h: 280 }];
  assert.deepEqual(wallSegments(rooms, [], []), [[280, 280, 700, 280], [280, 560, 700, 560], [280, 280, 280, 560], [700, 280, 700, 560]]);
  const o = buildingOutline(rooms);
  assert.ok(o.segs.every((s) => s.thick === undefined && s.out === undefined));
  assert.equal(massPolys(rooms, [{ x1: 0, y1: 0, x2: 100, y2: 0, kind: 'stone' }]).length, 0);
  assert.equal(hasThick(rooms, []), false);
  // Stärke gilt nur für gemauerte Räume und für Stein- und Burgmauern
  assert.equal(roomThick({ k: 'rect', thick: 70 }), 70);
  for (const r of [{ thick: 70, open: true }, { thick: 70, wall: 'rail' }, { thick: 70, timber: true }, { thick: 70, k: 'hull' }]) assert.equal(roomThick(r), 0);
  assert.equal(wallThick({ kind: 'stone', thick: 105 }), 105);
  assert.equal(wallThick({ kind: 'rampart', thick: 105 }), 105);
  for (const k of ['wood', 'palisade', 'rail', undefined]) assert.equal(wallThick({ kind: k, thick: 105 }), 0);
});

test('Raum mit massiver Mauer: Band nach außen, Ecken auf Gehrung, Licht an beiden Seiten', () => {
  const T = 70;
  const rooms = [{ id: 'a', k: 'rect', x: 280, y: 280, w: 420, h: 280, thick: T }];
  const o = buildingOutline(rooms);
  assert.equal(o.segs.length, 4);
  for (const s of o.segs) assert.equal(s.thick, T);
  const top = o.segs.find((s) => s.y1 === 280 && s.y2 === 280);
  assert.deepEqual(top.out, [0, -1]);
  const polys = massPolys(rooms, []);
  assert.equal(polys.length, 4);
  // die äußere Ecke ist gemauert, die Raumfläche frei
  assert.ok(inMass(polys, 280 - T / 2, 280 - T / 2));
  assert.ok(inMass(polys, 280 - T + 2, 280 - T + 2));
  assert.ok(!inMass(polys, 300, 300));
  assert.ok(!inMass(polys, 280 - T - 3, 400));
  const segs = wallSegments(rooms, [], []);
  // Innenseite am Raumrand, Außenseite um T versetzt
  assert.ok(segs.some((s) => s[1] === 280 && s[3] === 280));
  assert.ok(segs.some((s) => Math.abs(s[1] - (280 - T)) < 0.5 && Math.abs(s[3] - (280 - T)) < 0.5));
});

test('Tür durch die massive Mauer: Band geschnitten, Laibungen, die Tür verschließt den Durchgang', () => {
  const T = 105;
  const rooms = [{ id: 'a', k: 'rect', x: 280, y: 280, w: 420, h: 280, thick: T }];
  const door = { id: 'd', k: 'door', x: 490, y: 280, a: 0, w: 70 };
  const segs = wallSegments(rooms, [], [door]);
  // Laibungen von der Innen- zur Außenseite an beiden Türkanten
  assert.ok(hasSeg(segs, 455, 280, 455, 280 - T));
  assert.ok(hasSeg(segs, 525, 280, 525, 280 - T));
  // kein Wandstück quer durch den Durchgang
  assert.ok(!segs.some((s) => s[1] === 280 && s[3] === 280 && Math.min(s[0], s[2]) < 490 && Math.max(s[0], s[2]) > 490));
  // die Tür sitzt an der Innenseite; ihre Sperrstrecke trifft die Laibungen
  const seg = sealDoor({ x: door.x, y: door.y, a: 0, w: 70 }, segs);
  close(seg[0], 455);
  close(seg[2], 525);
  const d = openingDepth(buildingOutline(rooms), [], door);
  assert.deepEqual([d.lo, d.hi], [-T, 0]);
  // für die Zeichnung wird nur an Türen, Toren und Durchgängen geschnitten, fürs Licht auch an Fenstern
  const win = { id: 'w', k: 'window', x: 280, y: 420, a: Math.PI / 2, w: 40 };
  assert.equal(massPolys(rooms, [], [win]).length, 4);
  assert.equal(massPolys(rooms, [], [win], { windows: true }).length, 5);
});

test('Freistehende massive Mauer: Band mittig, Gehrung am Knick, Tor mit geteilter Laibung', () => {
  const T = 140;
  const walls = [{ id: 'w1', x1: 100, y1: 300, x2: 800, y2: 300, kind: 'stone', thick: T }, { id: 'w2', x1: 800, y1: 300, x2: 800, y2: 900, kind: 'stone', thick: T }];
  const polys = massPolys([], walls, []);
  assert.equal(polys.length, 2);
  assert.ok(inMass(polys, 800 + T / 2 - 3, 300 - T / 2 + 3)); // äußere Ecke voll
  assert.ok(!inMass(polys, 800 - T / 2 - 5, 300 + T / 2 + 5)); // innen frei
  const gate = { id: 'g', k: 'gate', x: 400, y: 300, a: 0, w: 140 };
  const segs = wallSegments([], walls, [gate]);
  // keine Mittellinie, beide Seiten, Laibungen bis zur Mittellinie geteilt (dort sitzt das Tor)
  assert.ok(!segs.some((s) => s[1] === 300 && s[3] === 300));
  assert.ok(segs.some((s) => s[1] === 300 - T / 2 && s[3] === 300 - T / 2));
  assert.ok(hasSeg(segs, 330, 300 - T / 2, 330, 300) || hasSeg(segs, 330, 300, 330, 300 - T / 2));
  const seg = sealDoor({ x: 400, y: 300, a: 0, w: 140 }, segs);
  assert.deepEqual(seg, [330, 300, 470, 300]);
  // Abstand zur Wand zählt bis zum Band
  assert.equal(wallDist(walls[0], 400, 300 + T / 2 - 1), 0);
  close(wallDist(walls[0], 400, 300 + T / 2 + 20), 20);
  close(nearestWall({ segs: [], arcs: [] }, walls, 400, 330).y, 300);
});

test('Gebogene massive Mauer und runder Turm: Band folgt dem Bogen', () => {
  const T = 70;
  const tower = [{ id: 't', k: 'circle', cx: 700, cy: 700, r: 140, thick: T }];
  const o = buildingOutline(tower);
  assert.equal(o.arcs[0].thick, T);
  const polys = massPolys(tower, []);
  assert.ok(inMass(polys, 700 + 175, 700));
  assert.ok(!inMass(polys, 700 + 100, 700));
  assert.ok(!inMass(polys, 700 + 215, 700));
  const segs = wallSegments(tower, [], []);
  for (const [x, y] of segs.flatMap((s) => [[s[0], s[1]], [s[2], s[3]]])) {
    const d = Math.hypot(x - 700, y - 700);
    assert.ok(Math.abs(d - 140) < 1 || Math.abs(d - 210) < 1, `Punkt in ${d} px`);
  }
  const bent = { id: 'b', x1: 0, y1: 500, x2: 600, y2: 500, kind: 'stone', thick: 100, bend: 120 };
  const bp = massPolys([], [bent]);
  assert.equal(bp.length, 1);
  assert.ok(bp[0].pts.length > 10);
  // Scheitel des Bogens liegt mitten im Band
  assert.ok(inPoly(bp[0].pts, 300, 500 + 120));
  assert.equal(wallDist(bent, 300, 500 + 120 + 45), 0);
});

test('Räume zum Aufdecken: im Mauerwerk liegt kein Raum, jeder Raum deckt seine Hälfte der Mauer mit auf', () => {
  const T = 140;
  // geschlossener Ring aus massiven Mauern: genau ein Hof, kein Raum im Inneren der Mauern
  const ring = [[200, 200, 1000, 200], [1000, 200, 1000, 900], [1000, 900, 200, 900], [200, 900, 200, 200]].map(([x1, y1, x2, y2], i) => ({ id: `w${i}`, x1, y1, x2, y2, kind: 'stone', thick: T }));
  const zones = roomZones([], ring, [], 1400, 1200);
  assert.equal(zones.length, 1);
  // Raum mit dicker Mauer neben einem Raum: zwei Räume, die Mauer zwischen ihnen geteilt
  const rooms = [{ id: 'a', k: 'rect', x: 280, y: 280, w: 420, h: 420, thick: T }, { id: 'b', k: 'rect', x: 980, y: 280, w: 280, h: 420 }];
  const z = roomZones(rooms, [], [], 1500, 1000);
  assert.equal(z.length, 2);
  const inZone = (zz, x, y) => {
    let inside = false;
    const p = zz.in;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    return inside;
  };
  const za = z.find((q) => inZone(q, 450, 450));
  assert.ok(za);
  assert.ok(inZone(za, 280 - 30, 450)); // innere Hälfte der Westmauer
  assert.ok(!inZone(za, 280 - T + 10, 450)); // äußere Hälfte gehört nach draußen
});

test('Verfallene massive Mauer hat Lücken; Fenster lassen Licht durch', () => {
  const rooms = [{ id: 'a', k: 'rect', x: 280, y: 280, w: 840, h: 560, thick: 70, ruin: true }];
  const polys = massPolys(rooms, []);
  assert.ok(polys.length > 4);
  assert.equal(massPolys(rooms, [], [], { ruin: false }).length, 4);
  const win = { id: 'w', k: 'window', x: 700, y: 280, a: 0, w: 40 };
  const segs = wallSegments([{ ...rooms[0], ruin: false }], [], [win]);
  assert.ok(!segs.some((s) => Math.abs(s[1] - 210) < 1 && Math.abs(s[3] - 210) < 1 && Math.min(s[0], s[2]) < 700 && Math.max(s[0], s[2]) > 700));
});

test('Öffnung auf der Fuge zweier Bögen schneidet beide (auch den Anfang des Bogens)', () => {
  const c = { cx: 0, cy: 0, r: 140, a0: 0, a1: Math.PI / 2 };
  // Tür (70 breit = 0,25 rad je Seite) knapp vor dem Anfang und knapp hinter dem Ende des Bogens
  const at = (t) => ({ k: 'door', x: Math.cos(t) * 140, y: Math.sin(t) * 140, w: 70 });
  const [p] = arcPieces(c, [at(-0.1)]);
  close(p.a0, 0.15, 0.01);
  close(p.a1, Math.PI / 2, 0.01);
  const [q] = arcPieces(c, [at(Math.PI / 2 + 0.1)]);
  close(q.a0, 0, 0.01);
  close(q.a1, Math.PI / 2 - 0.15, 0.01);
});

// Lichtpunkt sieht nichts jenseits von lim (Abstand zur Mitte cx, cy)?
const sealed = (walls, x, y, cx, cy, lim) => {
  const poly = visibilityPolygon(x, y, 5000, walls);
  return !poly.some(([px, py]) => Math.hypot(px - cx, py - cy) > lim);
};

test('Licht: Bogen an gerader Wand und gebogene Mauern schließen dicht (auch fast längs des Bogens)', () => {
  // dünne Mauern: gerade – gebogen (nach innen) – gerade; Licht fast in Verlängerung des Bogenendes
  const walls = [
    { id: 'a', x1: 945, y1: 1015, x2: 1995, y2: 980, kind: 'rampart' },
    { id: 'b', x1: 1995, y1: 980, x2: 2030, y2: 2030, kind: 'rampart' },
    { id: 'c', x1: 2030, y1: 2030, x2: 1015, y2: 2030, kind: 'rampart', bend: 207 },
    { id: 'd', x1: 1015, y1: 2030, x2: 945, y2: 1015, kind: 'rampart' },
  ];
  const segs = wallSegments([], walls, []);
  assert.ok(sealed(segs, 1425.2021504938602, 1455.761569261551, 1500, 1500, 1500));
  // Rechteck dünn an Rundraum dünn: Lichtpunkte im Rechteck sehen nicht hinaus
  const rooms = [{ id: 'r', k: 'rect', x: 0, y: 0, w: 420, h: 280 }, { id: 't', k: 'circle', cx: 420, cy: 140, r: 105 }];
  const s2 = wallSegments(rooms, [], []);
  for (let i = 1; i < 12; i++) for (let j = 1; j < 6; j++) assert.ok(sealed(s2, (420 * i) / 12 + 0.37, (280 * j) / 6 + 0.21, 260, 140, 420), `Licht bei ${i},${j}`);
});

test('Tor in runder massiver Mauer: Laibungen parallel, das geschlossene Tor verschließt den Durchgang', () => {
  const rooms = [{ id: 't', k: 'circle', cx: 630, cy: 700, r: 140, thick: 70 }];
  const gate = { id: 'g', k: 'gate', x: 770, y: 700, a: Math.PI / 2, w: 140 };
  const segs = wallSegments(rooms, [], [gate]);
  // Laibungen laufen quer zur Mauer parallel zur Torachse (waagrecht), nicht keilförmig
  assert.ok(segs.some((q) => Math.abs(q[1] - 630) < 0.6 && Math.abs(q[3] - 630) < 0.6 && Math.abs(q[2] - q[0]) > 60), 'obere Laibung waagrecht');
  const all = [...segs, sealDoor(gate, segs)];
  for (const [x, y] of [[540, 655], [540, 702], [587, 655], [600, 760]]) assert.ok(sealed(all, x, y, 630, 700, 230), `Licht bei ${x},${y}`);
});

test('Geheimtür in massiver Mauer: zu sperrt sie an beiden Mauerseiten, der Gang bleibt verborgen', () => {
  const rooms = [{ id: 'a', k: 'rect', x: 280, y: 280, w: 420, h: 280, thick: 105 }];
  const o = { id: 's', k: 'secret', x: 490, y: 280, a: 0, w: 70 };
  const segs = wallSegments(rooms, [], [o]);
  const dep = openingDepth(buildingOutline(rooms), [], o);
  const d = { ...o, open: false, secret: true, seg: sealDoor(o, segs), segs: [sealDoor(o, segs, undefined, dep.lo), sealDoor(o, segs, undefined, dep.hi)] };
  const walls = wallsWithDoors({ walls: segs, doors: { s: d } });
  // von draußen endet die Sicht an der Außenseite der Mauer (y = 175), nicht erst an der Türlinie (y = 280)
  const poly = visibilityPolygon(490, 30, 2000, walls);
  const deep = Math.max(...poly.filter(([x]) => x > 465 && x < 515).map(([, y]) => y));
  close(deep, 175, 1);
  // offen: der Durchgang ist frei
  assert.equal(wallsWithDoors({ walls: segs, doors: { s: { ...d, open: true } } }).length, segs.length);
});

test('Turm auf dem Stoß massiver Burgmauern deckt die Gehrungsecke', () => {
  const walls = [{ x1: 0, y1: 0, x2: 700, y2: 0, kind: 'rampart', thick: 140 }, { x1: 700, y1: 0, x2: 700, y2: 700, kind: 'rampart', thick: 140 }];
  const R = endTowerR(walls, 700, 0);
  const mp = massPolys([], walls, []);
  // äußerste Ecke des Mauerwerks am Stoß
  const far = Math.max(...mp.flatMap((q) => q.pts).filter(([x, y]) => Math.hypot(x - 700, y) < 150).map(([x, y]) => Math.hypot(x - 700, y)));
  assert.ok(R > far, `Turm ${R} deckt Ecke ${far}`);
  assert.equal(endTowerR([{ x1: 0, y1: 0, x2: 700, y2: 0, kind: 'rampart' }], 700, 0), 38, 'dünne Mauer: Turm wie bisher');
});
