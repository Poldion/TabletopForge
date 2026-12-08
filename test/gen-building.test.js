// Generator „building“ (Taverne oder Gebäude): Grundregeln jeder erzeugten Karte – gleiche Eingaben, gleiche Szene;
// jede Art und Größe liefert gültige Räume, Türen (mindestens zwei nach draußen), keine NaN, alles auf der Karte,
// keine überlappenden Möbel und alle Türen zu Fuß erreichbar (Rasterprüfung auf der fertigen Szene); schnell genug;
// Waren am Kai bleiben auf dem Kai. Der Katalog braucht den Browser, deshalb stehen die Zeichengrößen hier als Tabelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generate, transform } from '../public/js/gen/building.js';
import { walkGrid, reach, doorCells, obbHit, newFloor, cornersOf, FLAT, ON_TOP, WALL_THIN } from '../public/js/gen/building-core.js';
import { counterDims, roofDims } from '../public/js/gen/building-dims.js';

// Zeichengrößen der Katalogeinträge (px bei s = 1, Variante 0, wie im Browser gemessen)
const SIZES = {
  altar: [150, 86], amphorae: [90, 76], anchor: [80, 110], anvil: [90, 60], armchair: [66, 66], armorStand: [62, 56],
  arrows: [80, 70], bar: [300, 66], barrel: [58, 58], barrelRack: [120, 96], barricade: [160, 56], baskets: [100, 64],
  bed: [90, 156], bedDouble: [150, 164], bedroll: [60, 124], bench: [216, 28], boardwalk: [80, 212], boat: [70, 150],
  bollard: [96, 56], bones: [78, 120], bookshelf: [150, 42], bridge: [120, 284], brokenCrate: [72, 62],
  bunk: [62, 132], burialSlab: [70, 140], butterChurn: [44, 44], candelabra: [60, 60], candles: [48, 48],
  cardsDice: [60, 44], cart: [120, 190], cauldron: [70, 70], cellarDoors: [100, 86], chains: [110, 84], chair: [40, 40],
  chairTipped: [54, 46], chest: [66, 46], chickens: [80, 56], choppingBlock: [60, 60], clothBolts: [100, 64],
  clothesPile: [62, 48], coalPile: [80, 68], coatPegs: [120, 36], coffin: [66, 146], cookfire: [80, 80],
  counter: [136, 66], cow: [70, 150], crack: [180, 90], crate: [60, 60], crateStack: [120, 110], curtain: [152, 18],
  dais: [210, 140], desk: [140, 76], dummy: [90, 60], dungHeap: [110, 84], fallenLog: [170, 50], fence: [214, 22],
  field: [300, 210], fireplace: [160, 70], firePit: [80, 80], flowers: [120, 100], fountain: [150, 150],
  glyph: [70, 70], gravestone: [64, 134], grindstone: [84, 60], hatch: [120, 120], hay: [84, 60], haystack: [76, 76],
  hearthPit: [100, 100], innSign: [78, 46], kegRack: [140, 56], kitchenTable: [150, 80], ladder: [70, 70],
  lantern: [34, 34], lectern: [54, 46], logPile: [200, 130], logs: [110, 62], longTable: [216, 82], loculi: [140, 36],
  lookout: [150, 152], luggage: [76, 52], magicCircle: [220, 220], mapTable: [160, 110], mossPatch: [120, 90],
  net: [130, 100], noticeBoard: [100, 24], pew: [160, 46], picketLine: [300, 40], pier: [94, 160], pigs: [120, 110],
  pillar: [64, 64], planter: [72, 30], platter: [58, 42], privy: [80, 96], puddle: [130, 100], reeds: [90, 96],
  roofBlock: [210, 210], ropeCoil: [60, 60], rug: [170, 110], rugRound: [250, 250], runner: [210, 100], sack: [52, 46],
  saddleRack: [140, 44], sarcophagus: [84, 170], sarcophagusRoyal: [110, 210], scarecrow: [120, 64], shelf: [150, 38],
  ship: [130, 330], shrine: [70, 84], bell: [110, 110], signpost: [80, 44], sleepingDog: [76, 62], smithTools: [130, 40],
  smithyForge: [150, 140], spill: [70, 52], spinningWheel: [80, 50], spiral: [140, 140], stableHorse: [66, 150],
  stairs: [100, 140], stairsWood: [70, 210], stall: [180, 110], stallDivider: [140, 18], statue: [84, 84],
  stocks: [140, 46], stool: [34, 34], stove: [116, 80], strawFloor: [96, 72], streetLamp: [46, 46],
  tableBig: [130, 130], tableRound: [100, 100], tableSquare: [96, 96], tankards: [48, 34], targetButt: [80, 40],
  tent: [150, 194], tentRound: [170, 170], torch: [54, 54], trapdoor: [92, 92], tree: [198, 198], trough: [130, 50],
  urns: [92, 58], wagon: [110, 210], wagonWheel: [80, 80], wallBanner: [70, 24], wallTorch: [40, 34],
  wardrobe: [120, 56], washstand: [62, 44], weaponRack: [150, 44], web: [140, 140], well: [120, 120],
  wineRack: [150, 44], workbench: [150, 70],
};
// Stücke, deren Größe von der Variante abhängt (wie in den Zeichnungen)
const DAIS = [[3, 2], [4, 2], [5, 3], [4, 3], [6, 3], [7, 3], [8, 4], [3, 3]];
const sizeOf = (o) => {
  if (o.t === 'counter') return counterDims(o.v);
  if (o.t === 'roofBlock') return roofDims(o.v);
  if (o.t === 'runner') return [(3 + (o.v % 12)) * 70, 100];
  if (o.t === 'loculi') return [(2 + (o.v % 4)) * 70, 36];
  if (o.t === 'dais') return DAIS[o.v % DAIS.length].map((q) => q * 70);
  return SIZES[o.t] || [60, 60];
};
const size = (t) => SIZES[t] || [60, 60];
const known = (t) => t in SIZES;
const run = (params, seed = 1, extra = {}) => {
  let n = 0;
  return generate(params, { seed, uid: () => `t${n++}`, size, known, ...extra });
};

const ARCH = ['inn', 'city_tavern', 'dock_tavern', 'seedy', 'smithy', 'chapel', 'guardpost', 'farmhouse'];
// liegen flach, liegen auf Tischen, hängen an der Wand oder stehen bewusst dicht (Tiere in Boxen, Zäune, Dächer)
const NOT_SOLID = new Set([...FLAT, ...ON_TOP, ...WALL_THIN,
  'roofBlock', 'tree', 'fence', 'stallDivider', 'stableHorse', 'cow', 'pigs', 'cellarDoors', 'streetLamp', 'bollard', 'boat', 'signpost']);
const foot = (o) => {
  const [w, h] = sizeOf(o);
  const s = o.s || 1;
  return { x: o.x, y: o.y, hw: (w * s) / 2 - 3, hh: (h * s) / 2 - 3, rot: o.rot || 0 };
};
const floorsOf = (scene) => [[scene, true], ...(scene.uppers || []).map((f) => [f, false]), ...(scene.lowers || []).map((f) => [f, false])];
// je Art und Größe zwei Startwerte mit verschiedenen Einstellungen – einmal erzeugt, von mehreren Prüfungen genutzt
const CASES = [];
for (const archetype of ARCH) {
  for (const s of ['S', 'M', 'L']) {
    for (const seed of [1, 4]) {
      const params = { archetype, size: s, time: seed === 1 ? 'night' : 'day', crowd: seed === 1 ? 'full' : 'some', wealth: seed === 1 ? 0.9 : 0.2 };
      const t0 = performance.now();
      const res = run(params, seed);
      CASES.push({ tag: `${archetype} ${s} ${seed}`, params, seed, ms: performance.now() - t0, ...res });
    }
  }
}

/** Stockwerk aus der fertigen Szene für die Rasterprüfung nachbauen. */
function rebuild(fl) {
  const f = newFloor(0);
  f.rooms = fl.rooms;
  f.walls = fl.walls;
  f.openings = fl.openings;
  f.fp = fl.objects.filter((o) => !NOT_SOLID.has(o.t)).map((o) => ({ ...foot(o), solid: true, obj: o }));
  return f;
}

function walkFindings(scene) {
  const bad = [];
  for (const [fl, outside] of floorsOf(scene)) {
    const doors = fl.openings.filter((q) => q.k !== 'window' && q.k !== 'secret');
    if (doors.length < 2) continue;
    const g = walkGrid(rebuild(fl), scene.cols, scene.rows, { outside });
    const cells = doors.flatMap((q) => doorCells(q)).filter(([i, j]) => i >= 0 && j >= 0 && i < scene.cols && j < scene.rows && (outside || g.owner[j * scene.cols + i] >= 0));
    const start = cells.find(([i, j]) => g.open(i, j));
    if (!start) {
      bad.push('keine freie Tür');
      continue;
    }
    const seen = reach(g, ...start);
    for (const [i, j] of cells) if (!seen.has(`${i},${j}`)) bad.push(`${outside ? 'EG' : 'OG/UG'} Feld ${i},${j}`);
  }
  return bad;
}

test('gleicher Startwert, gleiche Szene; anderer Startwert, andere Szene (jede Art)', () => {
  for (const archetype of ARCH) {
    const a = JSON.stringify(run({ archetype, size: 'M' }, 7).scene);
    const b = JSON.stringify(run({ archetype, size: 'M' }, 7).scene);
    const c = JSON.stringify(run({ archetype, size: 'M' }, 8).scene);
    assert.equal(a, b, archetype);
    assert.notEqual(a, c, archetype);
  }
});

test('kein Zufall außerhalb der Zufallsquelle (kein Math.random, kein Sortieren mit Zufall)', () => {
  const dir = new URL('../public/js/gen/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter((q) => /^building.*\.js$|^assets-building\.js$/.test(q))) {
    const src = fs.readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/Math\.random/.test(src), `${f}: Math.random`);
    assert.ok(!/sort\(\s*\(\)\s*=>/.test(src), `${f}: sort mit Zufall`);
  }
});

test('schnell genug: jede Karte unter 1,5 s', () => {
  const slow = CASES.filter((q) => q.ms > 1500).map((q) => `${q.tag}: ${Math.round(q.ms)} ms`);
  assert.deepEqual(slow, []);
});

test('jede Art und Größe: gültige Szene mit Räumen, Türen, ohne NaN, alles auf der Karte', () => {
  for (const { tag, scene } of CASES) {
    assert.ok(scene.cols >= 12 && scene.cols <= 80 && scene.rows >= 12 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${tag}: Größe`);
    assert.ok(scene.rooms.filter((r) => !r.open).length >= 2, `${tag}: Räume`);
    const json = JSON.stringify(scene);
    assert.ok(!/null|NaN|Infinity/.test(json), `${tag}: ungültige Zahl`);
    const W = scene.cols * 70;
    const H = scene.rows * 70;
    for (const [fl] of floorsOf(scene)) {
      for (const o of fl.objects) {
        assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.v ?? 0), `${tag}: ${o.t} ohne Lage`);
        // die ganze Grundfläche liegt auf der Karte
        for (const [x, y] of cornersOf(foot(o))) assert.ok(x >= -2 && y >= -2 && x <= W + 2 && y <= H + 2, `${tag}: ${o.t} ragt aus der Karte (${o.x}, ${o.y})`);
      }
      for (const r of fl.rooms) assert.ok(r.k === 'circle' || (r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H), `${tag}: Raum außerhalb`);
      for (const q of fl.openings) assert.ok(['door', 'window', 'secret', 'gate', 'gap'].includes(q.k) && (q.a === 0 || q.a === 1.571), `${tag}: Öffnung`);
    }
    // mindestens zwei Türen nach draußen (eine Seite der Tür liegt in keinem geschlossenen Raum)
    const inRoom = (x, y) => scene.rooms.some((r) => !r.open && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
    const ext = scene.openings.filter((q) => q.k === 'door' || q.k === 'gate' || q.k === 'gap').filter((q) => {
      const [dx, dy] = q.a ? [20, 0] : [0, 20];
      return inRoom(q.x - dx, q.y - dy) !== inRoom(q.x + dx, q.y + dy);
    });
    assert.ok(ext.length >= 2, `${tag}: nur ${ext.length} Außentür(en)`);
  }
});

test('keine zwei Möbel überlappen sich (alle Stockwerke)', () => {
  for (const { tag, scene } of CASES) {
    for (const [fl] of floorsOf(scene)) {
      const solid = fl.objects.filter((o) => !NOT_SOLID.has(o.t)).map((o) => ({ o, f: foot(o) }));
      for (let i = 0; i < solid.length; i++) {
        for (let j = i + 1; j < solid.length; j++) {
          const shrink = (q) => ({ ...q, hw: Math.max(1, q.hw - 2), hh: Math.max(1, q.hh - 2) });
          assert.ok(!obbHit(shrink(solid[i].f), shrink(solid[j].f)), `${tag}: ${solid[i].o.t} überlappt ${solid[j].o.t} bei ${solid[i].o.x},${solid[i].o.y}`);
        }
      }
    }
  }
});

test('alle Türen sind zu Fuß erreichbar (ein Feld breite Wege, alle Stockwerke)', () => {
  for (const { tag, scene } of CASES) assert.deepEqual(walkFindings(scene), [], tag);
});

test('jeder geschlossene Raum hat eine Tür, einen Durchgang oder eine Treppe/Leiter (alle Stockwerke)', () => {
  const CONNECT = new Set(['stairsWood', 'stairs', 'ladder', 'trapdoor', 'hatch', 'spiral']);
  for (const { tag, scene } of CASES) {
    for (const [fl, ground] of floorsOf(scene)) {
      const inR = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
      for (const r of fl.rooms.filter((q) => !q.open && q.k === 'rect')) {
        const door = fl.openings.some((q) => q.k !== 'window' && doorCells(q).some(([i, j]) => inR(r, i * 70 + 35, j * 70 + 35)));
        const conn = fl.objects.some((o) => CONNECT.has(o.t) && inR(r, o.x, o.y));
        // offen an einen Nachbarraum angeschlossen (Erker, Chor, Diele): eine gemeinsame Kante ohne Wand
        const open = fl.rooms.some((q) => q !== r && !q.open && fl.walls.every((w) => !(Math.min(w.x1, w.x2) <= Math.max(r.x, q.x) + 1 && Math.max(w.x1, w.x2) >= Math.min(r.x + r.w, q.x + q.w) - 1 && Math.min(w.y1, w.y2) <= Math.max(r.y, q.y) + 1 && Math.max(w.y1, w.y2) >= Math.min(r.y + r.h, q.y + q.h) - 1)) && ((Math.abs(r.x + r.w - q.x) < 1 || Math.abs(q.x + q.w - r.x) < 1) && Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y) >= 70 || (Math.abs(r.y + r.h - q.y) < 1 || Math.abs(q.y + q.h - r.y) < 1) && Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x) >= 70));
        assert.ok(door || conn || open, `${tag} ${ground ? 'EG' : 'OG/UG'}: Raum ${r.x / 70},${r.y / 70} ${r.w / 70}×${r.h / 70} ohne Zugang`);
      }
    }
  }
});

test('Treppen, Leitern und Luken haben ihr Gegenstück im Nachbargeschoss; Räume ohne Planungsdaten', () => {
  const CONNECT = new Set(['stairsWood', 'stairs', 'ladder', 'trapdoor', 'hatch', 'spiral', 'cellarDoors']);
  for (const { tag, scene } of CASES) {
    const fls = [['EG', scene], ...(scene.uppers || []).map((f, i) => [`OG${i + 1}`, f]), ...(scene.lowers || []).map((f, i) => [`UG${i + 1}`, f])];
    const by = Object.fromEntries(fls);
    const neigh = { EG: ['OG1', 'UG1'], OG1: ['EG', 'OG2'], OG2: ['OG1'], UG1: ['EG'] };
    const conns = (fl) => fl.objects.filter((o) => CONNECT.has(o.t)).map((o) => ({ o, f: foot(o) }));
    for (const [n, fl] of fls) {
      for (const r of fl.rooms) for (const k of Object.keys(r)) assert.ok(['id', 'k', 'x', 'y', 'w', 'h', 'cx', 'cy', 'r', 'floor', 'open', 'ruin', 'timber'].includes(k), `${tag} ${n}: Raum mit ${k}`);
      for (const { o, f } of conns(fl)) {
        const hit = (neigh[n] || []).filter((m) => by[m]).some((m) => conns(by[m]).some((c) => obbHit(f, c.f, 20)));
        assert.ok(hit, `${tag} ${n}: ${o.t} bei ${o.x},${o.y} führt ins Nichts`);
      }
    }
  }
});

test('Schankraum: genug Sitzplätze, aber viel freier Boden', () => {
  for (const archetype of ['inn', 'city_tavern', 'dock_tavern', 'seedy']) {
    for (const s of ['M', 'L']) {
      for (const seed of [5, 6]) {
        const { stats } = run({ archetype, size: s }, seed);
        const k = stats.taproomSeats / stats.taproomArea;
        // Untergrenze nur als Plausibilität (Schankraum nicht leer); über viele Startwerte liegt der Median bei 0,15–0,2
        assert.ok(k >= 0.07 && k <= 0.5, `${archetype} ${s} ${seed}: ${k.toFixed(2)} Sitze je Feld`);
      }
    }
  }
});

test('Gasthöfe haben Obergeschoss und Keller, Stall mit Pferden und Hof', () => {
  const { scene } = run({ archetype: 'inn', size: 'L', crowd: 'full' }, 2);
  assert.ok(scene.uppers?.length >= 1 && scene.uppers[0].rooms.length >= 6, 'Gästezimmer');
  assert.ok(scene.lowers?.length === 1 && scene.lowers[0].rooms.length >= 1, 'Keller');
  const types = new Set(scene.objects.map((o) => o.t));
  for (const t of ['counter', 'fireplace', 'stove', 'stableHorse', 'well', 'trough', 'stairsWood', 'trapdoor']) assert.ok(types.has(t), `fehlt: ${t}`);
  assert.ok(scene.uppers[0].objects.some((o) => o.t === 'bed' || o.t === 'bedDouble'), 'Betten oben');
});

test('jede Art hat ihre Kennstücke', () => {
  const need = {
    smithy: ['smithyForge', 'anvil', 'trough', 'smithTools'],
    chapel: ['altar', 'pew', 'gravestone'],
    guardpost: ['weaponRack', 'targetButt', 'bunk'],
    farmhouse: ['cow', 'pigs', 'well', 'hearthPit'],
    dock_tavern: ['counter', 'bollard', 'boat', 'crateStack'],
  };
  for (const [archetype, list] of Object.entries(need)) {
    for (const s of ['S', 'M', 'L']) {
      const { scene } = run({ archetype, size: s }, 3);
      const types = new Set(floorsOf(scene).flatMap(([fl]) => fl.objects.map((o) => o.t)));
      for (const t of list) assert.ok(types.has(t), `${archetype} ${s}: fehlt ${t}`);
    }
  }
});

test('Hafenkneipe: Waren bleiben auf dem Kai, das Lagerhaus ist gefüllt', () => {
  for (const s of ['S', 'M', 'L']) {
    for (const seed of [1, 2, 3, 5]) {
      const { G } = run({ archetype: 'dock_tavern', size: s }, seed, { debug: true });
      const fl = G.ground;
      const quay = fl.rooms.find((r) => fl.info.get(r.id)?.name === 'quay');
      assert.ok(quay, 'Kai');
      const piers = fl.rooms.filter((r) => fl.info.get(r.id)?.name === 'pier');
      const onPier = (o) => piers.some((p) => o.x > p.x && o.x < p.x + p.w && o.y > p.y && o.y < p.y + p.h);
      // im Wasser (Mitte innerhalb eines Wasserstrichs) stehen nur Boote, Schiff, Poller, Laufplanke, Schilf und Stege
      const inWater = (o) => G.scene.water.some((st) => st.pts.some((pt, i) => {
        const q = st.pts[Math.max(0, i - 1)];
        const dx = pt[0] - q[0];
        const dy = pt[1] - q[1];
        const t = Math.max(0, Math.min(1, ((o.x - q[0]) * dx + (o.y - q[1]) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(o.x - q[0] - t * dx, o.y - q[1] - t * dy) < st.r - 6;
      }));
      for (const o of fl.objects) {
        if (['boat', 'ship', 'bollard', 'boardwalk', 'reeds'].includes(o.t) || onPier(o) || !inWater(o)) continue;
        // der Kai liegt über dem Wasserrand: was ganz auf dem Kai steht, ist an Land
        if (o.x > quay.x && o.x < quay.x + quay.w && o.y > quay.y && o.y < quay.y + quay.h) continue;
        assert.fail(`${s} ${seed}: ${o.t} im Wasser bei ${o.x},${o.y}`);
      }
      const wh = fl.rooms.find((r) => fl.info.get(r.id)?.name === 'warehouse');
      // Ladegut bedeckt mindestens 15 % der Bodenfläche (Hauptgang und Quergänge bleiben frei)
      const goods = fl.objects.filter((o) => o.x > wh.x && o.x < wh.x + wh.w && o.y > wh.y && o.y < wh.y + wh.h && !NOT_SOLID.has(o.t));
      const area = goods.reduce((a, o) => a + 4 * foot(o).hw * foot(o).hh, 0);
      assert.ok(area >= (wh.w * wh.h) * 0.15, `${s} ${seed}: Lagerhaus fast leer (${Math.round((100 * area) / wh.w / wh.h)} %)`);
    }
  }
});

test('Spiegeln und Drehen erhalten die Szene (zweimal = unverändert)', () => {
  const { scene } = run({ archetype: 'city_tavern', size: 'L' }, 3);
  // Zahlen gerundet, Schlüssel sortiert (eine entfernte und wieder gesetzte Drehung ändert nur die Reihenfolge)
  const norm = (sc) => JSON.stringify(sc, (k, v) => (typeof v === 'number' ? Math.round(v) || 0 : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  const before = norm(scene);
  for (const [m, t] of [[true, false], [false, true], [true, true]]) {
    const twice = transform(transform(JSON.parse(JSON.stringify(scene)), m, t), m, t);
    assert.equal(norm(twice), before, `spiegeln ${m}, drehen ${t}`);
  }
});
