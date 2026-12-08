// Generator „quarter“ (town.js: Stadtviertel oder Dorfanger als Kampfkarte): gleiche Eingaben, gleiche Szene; jede Art
// und Größe liefert eine gültige Szene ohne NaN, alles auf der Karte (Öffnungen auch auf schrägen Mauern, Winkel
// −π/2 … π/2); jeder geschlossene Raum hat einen Zugang; beide Felder jeder Tür sind frei und zu Fuß erreichbar, ebenso
// die Straßenausgänge; mehrere deutlich verschiedene Wege zwischen den Ausgängen; jedes Haus ohne Inneres hat ein
// Dach; Dachebene mit begehbaren Dächern, Wegen hinauf (Leitern lehnen oben an einem Dach) und einer Dachroute quer
// über die Karte (über die Dächer selbst, Sprünge und Bretter); begehbare Häuser mit Tür zur Straße und zum Hof;
// nichts überlappt, nichts steht im Wasser; jedes Viertel und Glanzstück hat seine Kennstücke. Der Katalog braucht
// den Browser, deshalb stehen die Zeichengrößen hier als Tabelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generate, townParams, QUARTERS, SET_PIECES } from '../public/js/gen/town.js';
import { walkGrid, reach, doorCells, obbHit, newFloor, cornersOf, FLAT, ON_TOP, WALL_THIN } from '../public/js/gen/building-core.js';
import { counterDims } from '../public/js/gen/building-dims.js';
import { townRoofDims, shadeDims, plankDims, scaffoldDims, lineDims, crowdDims } from '../public/js/gen/town-dims.js';
import { groundGrid, exits, openingCells, roofPoly } from '../public/js/gen/town-walk.js';
import { polyDist, inConvex } from '../public/js/gen/town-geom.js';
import { genAlias, genParams } from '../public/js/gen/index.js';

// Zeichengrößen der Katalogeinträge (px bei s = 1, Variante 0, wie im Browser gemessen)
const SIZES = {
  altar: [150, 86], amphorae: [90, 76], anchor: [80, 110], anvil: [90, 60], armchair: [66, 66], barrel: [58, 58], barrelRack: [120, 96], baskets: [100, 64], bed: [90, 156], bedDouble: [150, 164], bedroll: [60, 124], bench: [216, 28], bollard: [96, 56], boat: [70, 150], bookshelf: [150, 42], brokenCrate: [72, 62], bunk: [62, 132], candelabra: [60, 60], candles: [48, 48], cart: [120, 190], cauldron: [70, 70], cellarDoors: [100, 86], chair: [40, 40], chest: [66, 46], chickens: [80, 56], clothBolts: [100, 64], clothesPile: [62, 48], coalPile: [80, 68], coatPegs: [120, 36], counter: [136, 66], cow: [70, 150], crate: [60, 60], crateStack: [120, 110], desk: [140, 76], dungHeap: [110, 84], fallenLog: [170, 50], fence: [214, 22], fireplace: [160, 70], firePit: [80, 80], fountain: [150, 150], gatehouse: [210, 120], grindstone: [84, 60], gravestone: [64, 134], hay: [84, 60], haystack: [76, 76], hearthPit: [100, 100], horse: [70, 168], kitchenTable: [150, 80], ladder: [70, 70], lantern: [34, 34], logPile: [200, 130], logs: [110, 62], longTable: [216, 82], net: [130, 100], noticeBoard: [100, 24], pigs: [120, 110], pillar: [64, 64], planter: [72, 30], platter: [58, 42], privy: [80, 96], puddle: [130, 100], reeds: [90, 96], rubble: [110, 90], rug: [170, 110], ropeCoil: [60, 60], sack: [52, 46], shelf: [150, 38], ship: [130, 330], shrine: [70, 84], smithTools: [130, 40], smithyForge: [150, 140], spinningWheel: [80, 50], spill: [70, 52], stairs: [100, 140], stairsWood: [70, 210], stall: [180, 110], stallDivider: [140, 18], statue: [84, 84], stocks: [140, 46], stool: [34, 34], stove: [116, 80], strawFloor: [96, 72], streetLamp: [46, 46], tableRound: [100, 100], tableSquare: [96, 96], tree: [198, 198], trough: [130, 50], urns: [92, 58], wagon: [110, 210], wallBanner: [70, 24], wallStairs: [150, 36], wardrobe: [120, 56], washstand: [62, 44], weaponRack: [150, 44], well: [120, 120], workbench: [150, 70], innSign: [78, 46], bush: [90, 90], sleepingDog: [76, 62], tankards: [48, 34], cardsDice: [60, 44],
  // eigene Stücke des Stadtviertels
  stallTable: [140, 70], stallboard: [140, 36], marketCross: [140, 140], pump: [80, 80], handcart: [70, 134], tradeSign: [78, 46], wallLadder: [56, 70], quayCrane: [210, 210], vats: [140, 140], chimney: [44, 44], houseDoor: [70, 30], townRoof: [210, 210], roofShade: [70, 70], plank: [36, 140], scaffold: [140, 70], laundryLine: [140, 40], crowdKnot: [140, 140],
};
const sizeOf = (o) => {
  if (o.t === 'counter') return counterDims(o.v);
  if (o.t === 'townRoof') return townRoofDims(o.v);
  if (o.t === 'roofShade') return shadeDims(o.v);
  if (o.t === 'plank') return plankDims(o.v);
  if (o.t === 'scaffold') return scaffoldDims(o.v);
  if (o.t === 'laundryLine') return lineDims(o.v);
  if (o.t === 'crowdKnot') return crowdDims(o.v);
  return SIZES[o.t] || [60, 60];
};
const size = (t) => SIZES[t] || [60, 60];
const known = (t) => t in SIZES;
const run = (params, seed = 1, extra = {}) => {
  let n = 0;
  return generate(params, { seed, uid: () => `t${n++}`, size, known, ...extra });
};

// liegen flach, hängen, liegen auf etwas oder gehören zum Haus darunter (Schornstein, Tür), sind keine Hindernisse
const NOT_SOLID = new Set([...FLAT, ...ON_TOP, ...WALL_THIN, 'roofShade', 'chimney', 'houseDoor', 'crowdKnot', 'laundryLine', 'tradeSign', 'innSign', 'plank', 'fence', 'stallDivider', 'cow', 'pigs', 'cellarDoors', 'streetLamp', 'bollard', 'boat', 'gatehouse', 'wallStairs', 'tree', 'lantern']);
const foot = (o) => {
  const [w, h] = sizeOf(o);
  const s = o.s || 1;
  return { x: o.x, y: o.y, hw: (w * s) / 2 - 3, hh: (h * s) / 2 - 3, rot: o.rot || 0 };
};
/** Haben zwei Räume eine gemeinsame Kante (mindestens ein Feld) ohne Trennwand darauf? */
const sharedOpen = (fl, a, b) => {
  const touchX = Math.abs(a.x + a.w - b.x) < 1 || Math.abs(b.x + b.w - a.x) < 1;
  const touchY = Math.abs(a.y + a.h - b.y) < 1 || Math.abs(b.y + b.h - a.y) < 1;
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  if (!((touchX && oy >= 70) || (touchY && ox >= 70))) return false;
  const x = touchX ? (Math.abs(a.x + a.w - b.x) < 1 ? b.x : a.x) : null;
  const y = touchY ? (Math.abs(a.y + a.h - b.y) < 1 ? b.y : a.y) : null;
  // eine Wand auf der gemeinsamen Kante (nicht irgendwo sonst auf derselben Linie)
  const [lo, hi] = x != null ? [Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h)] : [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w)];
  const over = (p, q) => Math.min(Math.max(p, q), hi) - Math.max(Math.min(p, q), lo) > 1;
  return !fl.walls.some((w) => (x != null ? Math.abs(w.x1 - x) < 1 && Math.abs(w.x2 - x) < 1 && over(w.y1, w.y2) : Math.abs(w.y1 - y) < 1 && Math.abs(w.y2 - y) < 1 && over(w.x1, w.x2)));
};
const floorsOf = (scene) => [[scene, true], ...(scene.uppers || []).map((f) => [f, false])];

// je Viertel und Größe zwei Startwerte mit verschiedenen Einstellungen und Glanzstücken – einmal erzeugt
const SETS = [[], ['church_square', 'burnt_plot', 'scaffold'], ['city_wall', 'river', 'town_hall']];
const CASES = [];
// einmal vorab (Übersetzen der Module zählt nicht zur Zeit einer Karte)
run({ quarter: 'market', size: 'S' }, 99);
for (const quarter of QUARTERS) {
  for (const s of ['S', 'M', 'L']) {
    for (const seed of [1, 2, 3]) {
      const params = { quarter, size: s, time: seed === 1 ? 'night' : 'day', crowd: ['full', 'some', 'empty'][seed - 1], wealth: [0.8, 0.2, 0.5][seed - 1], set_pieces: SETS[seed - 1] };
      const t0 = performance.now();
      const res = run(params, seed, { debug: true });
      CASES.push({ tag: `${quarter} ${s} ${seed}`, params, seed, ms: performance.now() - t0, ...res });
    }
  }
}

test('gleicher Startwert, gleiche Szene; anderer Startwert, andere Szene (jedes Viertel)', () => {
  for (const quarter of QUARTERS) {
    const a = JSON.stringify(run({ quarter, size: 'M' }, 7).scene);
    const b = JSON.stringify(run({ quarter, size: 'M' }, 7).scene);
    const c = JSON.stringify(run({ quarter, size: 'M' }, 8).scene);
    assert.equal(a, b, quarter);
    assert.notEqual(a, c, quarter);
  }
});

test('kein Zufall außerhalb der Zufallsquelle (kein Math.random, kein Sortieren mit Zufall)', () => {
  const dir = new URL('../public/js/gen/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter((q) => /^town.*\.js$|^assets-town\.js$|^building-house\.js$/.test(q))) {
    const src = fs.readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/Math\.random/.test(src), `${f}: Math.random`);
    assert.ok(!/sort\(\s*\(\)\s*=>/.test(src), `${f}: sort mit Zufall`);
  }
});

test('schnell genug: jede Karte unter 1 s', () => {
  const slow = CASES.filter((q) => q.ms > 1000).map((q) => `${q.tag}: ${Math.round(q.ms)} ms`);
  assert.deepEqual(slow, []);
});

test('gültige Szene: Größe, keine ungültigen Zahlen, alles auf der Karte, Dachebene vorhanden', () => {
  for (const { tag, params, seed } of CASES) {
    const { scene } = run(params, seed);
    assert.ok(scene.cols >= 20 && scene.cols <= 80 && scene.rows >= 16 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${tag}: Größe`);
    const json = JSON.stringify(scene);
    assert.ok(!/null|NaN|Infinity/.test(json), `${tag}: ungültige Zahl`);
    assert.equal(scene.uppers?.length, 1, `${tag}: Dachebene`);
    const W = scene.cols * 70;
    const H = scene.rows * 70;
    for (const [fl] of floorsOf(scene)) {
      for (const o of fl.objects) {
        assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.v ?? 0), `${tag}: ${o.t} ohne Lage`);
        for (const [x, y] of cornersOf(foot(o))) assert.ok(x >= -4 && y >= -4 && x <= W + 4 && y <= H + 4, `${tag}: ${o.t} ragt aus der Karte (${o.x}, ${o.y})`);
      }
      for (const r of fl.rooms) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, `${tag}: Raum außerhalb`);
      for (const q of fl.openings) assert.ok(['door', 'window', 'secret', 'gate', 'gap'].includes(q.k) && Number.isFinite(q.a) && q.a >= -1.571 && q.a <= 1.571, `${tag}: Öffnung ${q.k} a=${q.a}`);
      for (const r of fl.rooms) for (const k of Object.keys(r)) assert.ok(['id', 'k', 'x', 'y', 'w', 'h', 'cx', 'cy', 'r', 'floor', 'open', 'ruin', 'timber'].includes(k), `${tag}: Raum mit ${k}`);
    }
  }
});

test('Dächer sperren im Erdgeschoss und sind auf der Dachebene begehbar', () => {
  for (const { tag, scene } of CASES) {
    const g = scene.objects.filter((o) => o.t === 'townRoof');
    const u = scene.uppers[0].objects.filter((o) => o.t === 'townRoof');
    assert.ok(g.length >= 5, `${tag}: nur ${g.length} Dächer`);
    assert.ok(g.every((o) => !o.open), `${tag}: offenes Dach im Erdgeschoss`);
    assert.ok(u.length === g.length && u.every((o) => o.open === true), `${tag}: Dachebene`);
    // was tiefer liegt, ist auf der Dachebene abgedunkelt
    assert.ok(scene.uppers[0].objects.some((o) => o.t === 'roofShade'), `${tag}: keine Abdunklung`);
  }
});

test('jeder geschlossene Raum hat eine Tür, einen Durchgang oder eine Treppe/Leiter (beide Ebenen)', () => {
  const CONNECT = new Set(['stairsWood', 'stairs', 'ladder', 'trapdoor', 'hatch', 'spiral']);
  for (const { tag, scene } of CASES) {
    for (const [fl, ground] of floorsOf(scene)) {
      const inR = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
      for (const r of fl.rooms.filter((q) => !q.open)) {
        const door = fl.openings.some((q) => q.k !== 'window' && openingCells(q).some(([i, j]) => inR(r, i * 70 + 35, j * 70 + 35)));
        const conn = fl.objects.some((o) => CONNECT.has(o.t) && inR(r, o.x, o.y));
        // offen an einen Nachbarraum angeschlossen (Diele und Stall): gemeinsame Kante ohne Trennwand
        const open = fl.rooms.some((q) => q !== r && !q.open && sharedOpen(fl, r, q));
        assert.ok(door || conn || open, `${tag} ${ground ? 'EG' : 'Dach'}: Raum ${r.x / 70},${r.y / 70} ${r.w / 70}×${r.h / 70} ohne Zugang`);
      }
    }
  }
});

test('beide Felder jeder Tür sind frei und zu Fuß erreichbar, ebenso die Straßenausgänge; mehrere Ausgänge an verschiedenen Rändern', () => {
  for (const { tag, G } of CASES) {
    const g = groundGrid(G);
    const ex = exits(G).filter(([i, j]) => g.open(i, j));
    assert.ok(ex.length >= 3, `${tag}: nur ${ex.length} Ausgänge`);
    const sides = new Set(ex.map(([i, j]) => (i === 0 ? 'W' : i === G.cols - 1 ? 'E' : j === 0 ? 'N' : 'S')));
    assert.ok(sides.size >= 2, `${tag}: Ausgänge nur an ${[...sides]}`);
    const seen = reach(g, ...ex[0]);
    for (const [i, j] of ex) assert.ok(seen.has(`${i},${j}`), `${tag}: Ausgang ${i},${j} nicht erreichbar`);
    for (const q of G.ground.openings) {
      if (q.k === 'window' || q.k === 'secret') continue;
      const cells = openingCells(q).filter(([i, j]) => i >= 0 && j >= 0 && i < G.cols && j < G.rows);
      for (const [i, j] of cells) assert.ok(g.open(i, j) && seen.has(`${i},${j}`), `${tag}: ${q.k} bei ${(q.x / 70).toFixed(2)},${(q.y / 70).toFixed(2)}: Feld ${i},${j} ${g.open(i, j) ? 'nicht erreichbar' : 'verstellt'}`);
    }
  }
});

test('mindestens drei deutlich verschiedene Wege von West nach Ost: drei durchgehende Straßen, jede für sich begehbar', () => {
  for (const { tag, G } of CASES) {
    const g = groundGrid(G);
    const ex = exits(G).filter(([i, j]) => g.open(i, j));
    assert.ok(ex.some(([i]) => i === 0) && ex.some(([i]) => i === G.cols - 1), `${tag}: keine Ausgänge im Westen und Osten`);
    // jede Längsstraße (Hintergasse, Hauptstraße, Südgasse bzw. Kai, im Dorf Straßen und Feldwege) nur in ihrem Band
    // (ein Feld Spiel für den Bogen um ein Hindernis) von Rand zu Rand
    let n = 0;
    for (const st of G.streets.filter((q) => q.dir === 'h' && q.band.size === G.cols)) {
      const inBand = (i, j) => { const b = st.band.get(i); return !!b && j >= b[0] - 1 && j < b[1] + 1; };
      const gg = { ...g, open: (i, j) => g.open(i, j) && inBand(i, j) };
      const [a0, a1] = st.band.get(0);
      const seen = new Set();
      for (let j = a0; j < a1; j++) if (gg.open(0, j)) for (const k of reach(gg, 0, j)) seen.add(k);
      const [b0, b1] = st.band.get(G.cols - 1);
      let ok = false;
      for (let j = b0; j < b1; j++) if (seen.has(`${G.cols - 1},${j}`)) ok = true;
      if (ok) n++;
    }
    assert.ok(n >= 3, `${tag}: nur ${n} durchgehende Straßen von West nach Ost`);
  }
});

test('Dachebene: Wege hinauf (mit Gegenstück oben, Leitern lehnen an einem Dach), Dachroute quer über die Karte (M, L)', () => {
  for (const { tag, G, params, scene } of CASES) {
    const up = G.up.objects;
    const ways = G.upAt.filter((w) => up.some((o) => o.t === w.obj.t && Math.abs(o.x - w.obj.x) < 2 && Math.abs(o.y - w.obj.y) < 2));
    const need = params.size === 'S' ? 2 : 3;
    assert.ok(ways.length >= need, `${tag}: nur ${ways.length} Wege aufs Dach`);
    // Dächer der Dachebene als Vielecke (Felder)
    const roofs = scene.uppers[0].objects.filter((o) => o.t === 'townRoof').map((o, k) => ({ id: `r${k}`, poly: roofPoly(o).map(([x, y]) => [x / 70, y / 70]) }));
    const upRooms = G.up.rooms.filter((r) => !r.open);
    // jede Leiter lehnt oben an einem Dach (oberes Ende 15 px über die Traufe) bzw. an einem Obergeschoss
    for (const o of up.filter((q) => q.t === 'wallLadder')) {
      const a = ((o.rot || 0) * Math.PI) / 180;
      const x = (o.x + Math.sin(a) * 50) / 70;
      const y = (o.y - Math.cos(a) * 50) / 70;
      const ok = roofs.some((r) => inConvex(r.poly, x, y)) || upRooms.some((r) => x * 70 > r.x && x * 70 < r.x + r.w && y * 70 > r.y && y * 70 < r.y + r.h);
      assert.ok(ok, `${tag}: Leiter bei ${o.x},${o.y} lehnt an keinem Dach`);
    }
    // auf dem Dorfanger lohnen kaum Dächer (Strohdächer, Höfe mit Abstand): dort keine Dachroute verlangt
    if (params.size === 'S' || params.quarter === 'village_green') continue;
    // Graph über die Dächer selbst: berühren sich, liegen höchstens zwei Felder auseinander (Sprung), oder ein Brett
    // bzw. eine Leine liegt mit beiden Enden auf ihnen; Obergeschosse begehbarer Häuser zählen wie Dächer
    const nodes = [...roofs, ...upRooms.map((r, k) => ({ id: `u${k}`, poly: [[r.x / 70, r.y / 70], [(r.x + r.w) / 70, r.y / 70], [(r.x + r.w) / 70, (r.y + r.h) / 70], [r.x / 70, (r.y + r.h) / 70]] }))];
    const adj = new Map(nodes.map((b) => [b.id, []]));
    for (const a of nodes) for (const b of nodes) if (a !== b && polyDist(a.poly, b.poly) <= 2.05) adj.get(a.id).push(b.id);
    for (const p of up.filter((o) => o.t === 'plank' || o.t === 'laundryLine')) {
      const [w, h] = sizeOf(p);
      const L = p.t === 'plank' ? h : w;
      const a = ((p.rot || 0) * Math.PI) / 180;
      const [ux, uy] = p.t === 'plank' ? [-Math.sin(a), Math.cos(a)] : [Math.cos(a), Math.sin(a)];
      const ends = [-1, 1].map((sg) => [(p.x + ux * sg * (L / 2 - 15)) / 70, (p.y + uy * sg * (L / 2 - 15)) / 70]);
      const [na, nb] = ends.map(([x, y]) => nodes.find((r) => inConvex(r.poly, x, y)));
      assert.ok(na && nb, `${tag}: ${p.t} bei ${p.x},${p.y} endet nicht auf zwei Dächern`);
      adj.get(na.id).push(nb.id);
      adj.get(nb.id).push(na.id);
    }
    const xs = (b) => b.poly.map((q) => q[0]);
    const start = nodes.filter((b) => Math.min(...xs(b)) <= 3).map((b) => b.id);
    const goal = new Set(nodes.filter((b) => Math.max(...xs(b)) >= G.cols - 3).map((b) => b.id));
    const seen = new Set(start);
    const q = [...start];
    let ok = false;
    while (q.length && !ok) {
      const c = q.shift();
      if (goal.has(c)) ok = true;
      for (const n of adj.get(c) || []) if (!seen.has(n)) (seen.add(n), q.push(n));
    }
    assert.ok(ok, `${tag}: keine Dachroute von West nach Ost`);
  }
});

test('begehbare Häuser: 1–4 je Karte, Tür zur Straße und zum Hof, Treppe oder Leiter nach oben', () => {
  for (const { tag, G } of CASES) {
    const ent = G.houses.filter((h) => h.plan);
    assert.ok(ent.length >= 1 && ent.length <= 4, `${tag}: ${ent.length} begehbare Häuser`);
    // jedes andere Haus zeigt sein Dach
    for (const h of G.houses) if (!h.plan && !h.gone) assert.ok(h.roof || h.roofs?.length, `${tag}: Haus ${h.id} ohne Dach`);
    for (const h of ent) {
      const { front, back, stairs } = h.plan;
      assert.ok(front && back && front !== back, `${tag}: ${h.enter} ohne zwei Türen`);
      assert.ok(stairs, `${tag}: ${h.enter} ohne Treppe`);
      // die Haustür liegt an der Straße (ein Feld davor ist öffentlich); das Rathaus öffnet sich mit seiner Laube
      if (h.plan.arcade) continue;
      const cells = openingCells(front);
      const pub = cells.some(([i, j]) => [1, 2, 4, 5].includes(G.grid.kind[j * G.cols + i]));
      assert.ok(pub, `${tag}: ${h.enter} Haustür nicht an der Straße`);
    }
  }
});

test('Treppen und Leitern der Häuser haben ihr Gegenstück auf der Dachebene', () => {
  const CONNECT = new Set(['stairsWood', 'ladder']);
  for (const { tag, scene } of CASES) {
    const conns = (fl) => fl.objects.filter((o) => CONNECT.has(o.t)).map((o) => ({ o, f: foot(o) }));
    const a = conns(scene);
    const b = conns(scene.uppers[0]);
    for (const { o, f } of a) assert.ok(b.some((c) => obbHit(f, c.f, 20)), `${tag}: ${o.t} bei ${o.x},${o.y} führt ins Nichts`);
    for (const { o, f } of b) assert.ok(a.some((c) => obbHit(f, c.f, 20)), `${tag}: oben ${o.t} bei ${o.x},${o.y} ohne Gegenstück`);
  }
});

test('keine zwei festen Stücke überlappen sich (beide Ebenen), nichts steht im Wasser', () => {
  const WET = new Set(['boat', 'ship', 'bollard', 'roofShade', 'net', 'stairs']);
  for (const { tag, G } of CASES) {
    for (const fl of [G.ground, G.up]) {
      const solid = fl.objects.filter((o) => !NOT_SOLID.has(o.t) && !o.open).map((o) => ({ o, f: foot(o) }));
      for (let i = 0; i < solid.length; i++) {
        for (let j = i + 1; j < solid.length; j++) {
          const shrink = (q) => ({ ...q, hw: Math.max(1, q.hw - 3), hh: Math.max(1, q.hh - 3) });
          assert.ok(!obbHit(shrink(solid[i].f), shrink(solid[j].f)), `${tag}: ${solid[i].o.t} überlappt ${solid[j].o.t} bei ${solid[i].o.x},${solid[i].o.y}`);
        }
      }
    }
    const deck = (x, y) => G.ground.rooms.some((r) => r.open && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
    for (const o of G.ground.objects) {
      if (WET.has(o.t)) continue;
      const i = Math.floor(o.x / 70);
      const j = Math.floor(o.y / 70);
      assert.ok(G.grid.kind[j * G.cols + i] !== 3 || deck(o.x, o.y), `${tag}: ${o.t} im Wasser bei ${o.x},${o.y}`);
    }
  }
});

test('jedes Viertel und Glanzstück hat seine Kennstücke', () => {
  const need = {
    market: [['stall', 'stallTable'], ['marketCross', 'well']],
    craftsmen: [['logs', 'logPile', 'vats', 'grindstone']],
    rich: [['fountain', 'statue'], ['bench', 'planter']],
    slum: [['puddle'], ['pump']],
    harbour: [['quayCrane'], ['bollard'], ['boat']],
    village_green: [['well'], ['tree'], ['fence']],
  };
  const sets = { church_square: [['gravestone']], scaffold: [['scaffold']], burnt_plot: [['rubble', 'fallenLog']], city_wall: [['gatehouse', 'wallStairs']], river: [['boat']] };
  for (const { tag, scene, params } of CASES) {
    const types = new Set(floorsOf(scene).flatMap(([fl]) => fl.objects.map((o) => o.t)));
    for (const any of need[params.quarter]) assert.ok(any.some((t) => types.has(t)), `${tag}: fehlt ${any.join('/')}`);
    // was zum Viertel nicht passt, lässt der Generator weg (keine Stadtmauer im Dorf)
    for (const sp of townParams(params).set_pieces) {
      if (!sets[sp]) continue;
      // nicht jedes Glanzstück passt in jede Karte (Kirche braucht Platz), aber die meisten
      if (sp === 'church_square' && !CASES.find((c) => c.tag === tag).G.church) continue;
      for (const any of sets[sp]) assert.ok(any.some((t) => types.has(t)), `${tag} ${sp}: fehlt ${any.join('/')}`);
    }
    if (townParams(params).set_pieces.includes('city_wall')) assert.ok(scene.walls.some((w) => w.kind === 'rampart'), `${tag}: Stadtmauer`);
  }
});

test('Verzeichnis: Eckdaten des Stadtviertels und verwandte Wörter', () => {
  assert.deepEqual(genAlias('market'), { kind: 'quarter', preset: { quarter: 'market' } });
  assert.deepEqual(genAlias('Harbor'), { kind: 'quarter', preset: { quarter: 'harbour' } });
  assert.equal(genAlias('street').kind, 'quarter');
  assert.equal(genAlias('alley').kind, 'quarter');
  const p = genParams('quarter', { quarter: 'SLUM', set_pieces: ['river', 'nope'], size: 'L' });
  assert.equal(p.quarter, 'slum');
  assert.deepEqual(p.set_pieces, ['river']);
  assert.ok(SET_PIECES.every((s) => typeof s === 'string'));
  // ein Plan nur mit unbekannten Werten läuft trotzdem
  assert.ok(run({ quarter: 'mars', size: 'XXL', crowd: 7 }, 3).scene.objects.length > 20);
});

void walkGrid;
void newFloor;
void doorCells;
