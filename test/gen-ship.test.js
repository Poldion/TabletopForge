// Generator „ship“ (Schiff): gleiche Eingaben, gleiche Szene; gültige Szene in den Größengrenzen, alles auf der Karte;
// jedes Deck erreichbar (Leiter unten und Luke oben an derselben Stelle, Leiter zur offenen Brüstung eines Aufbaus,
// Mastkorb über die Wanten); jeder geschlossene Raum hat eine Tür; beim Entern Übergänge zwischen den Schiffen;
// schnell genug. Der Katalog braucht den Browser, deshalb stehen die Zeichengrößen hier als Tabelle (Schiffsteile aus
// ship-dims.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/gen/ship.js';
import { genParams, genAlias } from '../public/js/gen/index.js';
import { shipSize } from '../public/js/gen/ship-dims.js';
import { hullGeom, inPoly, polyDist, wallSegments, zonesFromSegments, edgeNearest } from '../public/js/mb-geom.js';

const SIZES = {
  barrel: [58, 58], crate: [60, 60], sack: [52, 46], ropeCoil: [60, 60], crateStack: [120, 110], barrelRack: [120, 96], chest: [66, 46],
  net: [130, 100], bollard: [96, 56], boat: [70, 150], bench: [216, 28], bunk: [62, 132], mapTable: [160, 110], tableSquare: [96, 96],
  chair: [40, 40], stool: [34, 34], rug: [170, 110], bed: [90, 156], desk: [140, 76], bookshelf: [150, 42], lantern: [34, 34],
  cannon: [60, 116], ballista: [150, 150], stove: [116, 80], treasure: [110, 92], bones: [78, 120], bedroll: [60, 124], chains: [110, 84],
  puddle: [130, 100], rock: [90, 90], campfire: [80, 80], wisps: [120, 100], web: [140, 140], tree: [198, 198],
};
const sizeOf = (o) => shipSize(o.t, o.v) || SIZES[o.t] || [60, 60];
const run = (params, seed = 1) => {
  let n = 0;
  return generate(genParams('ship', params), { seed, uid: () => `s${n++}`, size: (t) => SIZES[t] || [60, 60], known: () => true });
};
const TYPES = ['galleon', 'caravel', 'cog', 'carrack', 'longship', 'galley', 'barge', 'boat', 'airship'];
const SETTINGS = ['sea', 'boarding', 'pier', 'anchor', 'wreck_reef', 'wreck_beach'];
/** Stockwerke der Szene: [Nummer, Inhalt]. */
const floors = (s) => [[0, s], ...(s.uppers || []).map((u, i) => [i + 1, u]), ...(s.lowers || []).map((u, i) => [-1 - i, u])];
const floorOf = (s, f) => floors(s).find(([k]) => k === f)?.[1];
const openHatch = (o) => o.t === 'cargoHatch' && (o.v === 3 || o.v === 4);
/** Oberes Ende einer Schiffsleiter (Bildoberseite = das höhere Ende). */
const ladderTop = (o) => {
  const a = ((o.rot || 0) * Math.PI) / 180;
  return [o.x + Math.sin(a) * 70, o.y - Math.cos(a) * 70];
};

/** Prüft eine erzeugte Szene; liefert die Liste der Fehler. */
function check(s, label) {
  const errs = [];
  const W = s.cols * 70;
  const H = s.rows * 70;
  if (!(s.cols >= 6 && s.cols <= 80 && s.rows >= 6 && s.rows <= 80 && s.cols * s.rows <= 3600)) errs.push(`Größe ${s.cols}×${s.rows}`);
  if (JSON.stringify(s).includes('NaN') || JSON.stringify(s).includes('null')) errs.push('NaN/null');
  for (const [f, F] of floors(s)) {
    for (const o of [...F.objects, ...F.openings]) if (!(o.x >= 0 && o.y >= 0 && o.x <= W && o.y <= H)) errs.push(`außerhalb ${f} ${o.t || o.k} ${o.x},${o.y}`);
    for (const r of F.rooms) {
      if (r.k !== 'hull') continue;
      const [bx, by, bw, bh] = hullGeom(r).box;
      if (bx < 0 || by < 0 || bx + bw > W || by + bh > H) errs.push(`Rumpf außerhalb ${f}`);
      if (!(hullGeom(r).poly.length > 3)) errs.push(`leeres Deck ${f}`);
    }
  }
  // Erreichbarkeit der Stockwerke
  for (const [f, F] of floors(s)) {
    if (!f) continue;
    if (f > 0) {
      const below = floorOf(s, f - 1);
      for (const r of F.rooms) {
        if (r.k === 'hull') {
          const g = hullGeom(r);
          const gaps = F.openings.filter((o) => o.k === 'gap' && polyDist(g.poly, o.x, o.y) < 10);
          const ok = gaps.some((o) => below.objects.some((l) => l.t === 'shipLadder' && Math.hypot(ladderTop(l)[0] - o.x, ladderTop(l)[1] - o.y) < 60));
          if (!ok) errs.push(`Deck ${f} ohne Leiter`);
        } else if (r.k === 'circle') {
          // Mastkorb: über die Wanten eines tieferen Decks
          const ok = floors(s).some(([k, G]) => k < f && k >= 0 && G.objects.some((o) => o.t === 'shrouds' && Math.hypot(o.x - r.cx, o.y - r.cy) < 8 * 70));
          if (!ok) errs.push(`Mastkorb ${f} ohne Wanten`);
        }
      }
    } else {
      const above = floorOf(s, f + 1);
      for (const r of F.rooms) {
        if (r.k !== 'hull') continue;
        const ladders = F.objects.filter((o) => o.t === 'shipLadder' && inPoly(hullGeom(r).poly, o.x, o.y));
        // Niedergang (Leiter unter einer offenen Luke) – beim Wrack zählt auch ein Bruch in der Bordwand
        const breach = r.ruin && F.openings.some((o) => o.k === 'gap' && polyDist(hullGeom(r).poly, o.x, o.y) < 10);
        const ok = breach || ladders.some((l) => above.objects.some((h) => openHatch(h) && Math.hypot(h.x - l.x, h.y - l.y) < 50));
        if (!ok) errs.push(`Unterdeck ${f} ohne Niedergang`);
      }
    }
  }
  // jede offene Luke hat unten ihre Leiter (außer im untersten Deck: Abwurfluke)
  for (const [f, F] of floors(s)) {
    const below = f <= 0 && floorOf(s, f - 1);
    if (below) for (const h of F.objects.filter(openHatch)) if (!below.objects.some((l) => l.t === 'shipLadder' && Math.hypot(h.x - l.x, h.y - l.y) < 50)) errs.push(`Luke ${f} ohne Leiter`);
  }
  // jeder geschlossene Raum (Wände, die Licht sperren, Türen zu) hat eine Tür, Lücke oder einen Niedergang
  for (const [f, F] of floors(s)) {
    const segs = wallSegments(F.rooms.map((r) => ({ ...r, ruin: false })), F.walls, []);
    const zones = zonesFromSegments(segs, W, H, 10);
    const inZ = (z, x, y) => {
      const p = [];
      for (let i = 0; i < z.pts.length; i += 2) p.push([z.pts[i], z.pts[i + 1]]);
      return inPoly(p, x, y);
    };
    for (const z of zones) {
      const door = F.openings.some((o) => o.k !== 'window' && inZ(z, o.x, o.y));
      const ladder = F.objects.some((o) => (o.t === 'shipLadder' || openHatch(o)) && inZ(z, o.x, o.y));
      if (!door && !ladder) errs.push(`Raum ohne Tür auf ${f}`);
    }
  }
  return errs.map((e) => `${label}: ${e}`);
}

test('gleiche Eingaben ergeben dieselbe Szene, andere Startwerte eine andere', () => {
  for (const type of TYPES) {
    const p = { type, setting: 'sea', decks: 'all', role: 'navy' };
    assert.equal(JSON.stringify(run(p, 5).scene), JSON.stringify(run(p, 5).scene), type);
    assert.notEqual(JSON.stringify(run(p, 5).scene), JSON.stringify(run(p, 6).scene), type);
  }
});

test('jede Art, Lage und Größe: gültige Szene, alles auf der Karte, Decks erreichbar, Räume mit Tür, schnell', () => {
  const errs = [];
  let worst = 0;
  for (const type of TYPES) {
    for (const setting of SETTINGS) {
      for (const size of ['S', 'M', 'L']) {
        for (const [decks, role, time, seed] of [['all', 'navy', 'night', 3], ['below', 'merchant', 'day', 8], ['deck', 'smuggler', 'evening', 11]]) {
          const t0 = performance.now();
          const { scene } = run({ type, setting, size, decks, role, time }, seed);
          worst = Math.max(worst, performance.now() - t0);
          errs.push(...check(scene, `${type}/${setting}/${size}/${decks}`));
        }
      }
    }
  }
  assert.deepEqual(errs.slice(0, 30), []);
  assert.ok(worst < 600, `langsamster Lauf ${Math.round(worst)} ms`);
});

test('Glanzstücke und Rollen: alle Kombinationen gültig; Schatzkammer und Arrestzelle verschlossen', () => {
  const errs = [];
  const all = ['kraken', 'fire', 'broken_mast', 'storm', 'brig', 'treasure', 'ghost_ship', 'rigging_fight', 'cargo_spill', 'battle_damage'];
  for (let i = 0; i < all.length; i += 2) {
    for (const type of ['galleon', 'caravel', 'cog', 'longship', 'airship']) {
      for (const role of ['merchant', 'navy', 'pirate', 'noble', 'smuggler']) {
        const pieces = [all[i], all[(i + 1) % all.length], all[(i + 5) % all.length]];
        const { scene } = run({ type, role, decks: 'all', set_pieces: pieces }, i + 1);
        errs.push(...check(scene, `${type}/${role}/${pieces}`));
      }
    }
  }
  assert.deepEqual(errs.slice(0, 20), []);
  const { scene } = run({ type: 'galleon', decks: 'all', set_pieces: ['brig', 'treasure'] }, 4);
  const locked = (scene.lowers || []).flatMap((l) => l.openings).filter((o) => o.locked);
  assert.ok(locked.length >= 2);
  // Schmuggler: Geheimtür im Laderaum
  const sm = run({ type: 'galleon', role: 'smuggler', decks: 'all' }, 2).scene;
  assert.ok(sm.lowers.some((l) => l.openings.some((o) => o.k === 'secret')));
});

test('Entern: zwei Schiffe parallel, wenig Abstand, Übergänge mit offener Reling an beiden Schiffen', () => {
  for (const type of ['galleon', 'caravel', 'cog', 'carrack', 'galley', 'longship', 'airship', 'barge']) {
    for (const seed of [1, 2]) {
      const { scene, report } = run({ type, setting: 'boarding', size: 'M' }, seed);
      const hulls = scene.rooms.filter((r) => r.k === 'hull' && !r.part);
      assert.equal(hulls.length, 2, type);
      const [ga, gb] = hulls.map(hullGeom);
      // parallel und nah beieinander
      assert.equal(hulls[0].rot, hulls[1].rot);
      const gap = Math.abs(ga.mid[1] - gb.mid[1]) - ga.B / 2 - gb.B / 2;
      assert.ok(gap >= 30 && gap <= 75, `${type}: Abstand ${gap}`);
      assert.ok(report.crossings >= 3, `${type}: ${report.crossings} Übergänge`);
      // jede Planke reicht auf beide Decks, an beiden Enden ist die Reling offen – nie unter Back oder Achterdeck
      const planks = scene.objects.filter((o) => o.t === 'gangplank');
      assert.ok(planks.length >= 1, type);
      for (const r of hulls) for (const o of scene.openings.filter((q) => q.k === 'gap')) for (const e of hullGeom(r).edges) assert.ok(e.kind !== 'hull' || edgeNearest(e, o.x, o.y).d > 8, `${type}: Lücke in der Bordwand`);
      for (const p of planks) {
        const half = sizeOf(p)[1] / 2;
        const ends = [[p.x, p.y - half], [p.x, p.y + half]];
        const onA = ends.some(([x, y]) => inPoly(ga.poly, x, y));
        const onB = ends.some(([x, y]) => inPoly(gb.poly, x, y));
        assert.ok(onA && onB, `${type}: Planke reicht nicht auf beide Decks`);
        const gaps = scene.openings.filter((o) => o.k === 'gap' && Math.abs(o.x - p.x) < 40);
        assert.ok(gaps.length >= 2, `${type}: Reling an der Planke geschlossen`);
      }
    }
  }
});

test('jedes Schiff hat sein Steuer (Kolderstock, Rad, Pinne, Seitenruder)', () => {
  const HELM = { galleon: ['whipstaff', 'shipWheel'], carrack: ['whipstaff', 'shipWheel'], cog: ['tiller'], caravel: ['tiller'], galley: ['tiller'], airship: ['shipWheel'], longship: ['steeringOar'], barge: ['steeringOar'] };
  const miss = [];
  for (const [type, helm] of Object.entries(HELM)) {
    for (const size of type === 'galleon' ? ['S', 'M', 'L', 'XL'] : ['S', 'M', 'L']) {
      for (const role of ['merchant', 'navy', 'pirate', 'noble', 'smuggler']) {
        for (const seed of [1, 2]) {
          const { scene } = run({ type, size, role, decks: 'all' }, seed);
          const all = floors(scene).flatMap(([, F]) => F.objects);
          if (!all.some((o) => helm.includes(o.t))) miss.push(`${type}/${size}/${role}/${seed}`);
        }
      }
    }
  }
  assert.deepEqual(miss, []);
});

test('Entern mit dem Ruderboot: wenigstens ein Übergang zum größeren Schiff', () => {
  for (const size of ['S', 'M', 'L']) for (const seed of [1, 2, 3]) assert.ok(run({ type: 'boat', setting: 'boarding', size }, seed).report.crossings >= 1, `${size}/${seed}`);
});

test('Lagen: Steg mit Laufplanke und Lagerhaus, Ankerplatz an Land, Wrack schräg mit Löchern, Luftschiff am Himmel', () => {
  const pier = run({ type: 'caravel', setting: 'pier' }, 3);
  assert.ok(pier.scene.rooms.some((r) => r.k === 'rect' && r.open));
  assert.ok(pier.scene.objects.some((o) => o.t === 'gangplank'));
  assert.equal(pier.rooms.length, 1);
  assert.equal(pier.rooms[0].theme, 'storage');
  const anchor = run({ type: 'cog', setting: 'anchor' }, 3).scene;
  assert.ok(anchor.water.some((w) => w.sub));
  assert.ok(anchor.fills.length >= 1);
  const wreck = run({ type: 'galleon', setting: 'wreck_reef', decks: 'below' }, 3).scene;
  const hull = wreck.rooms.find((r) => r.k === 'hull');
  assert.ok(hull.ruin && hull.rot % 90 !== 0);
  assert.ok(wreck.objects.some((o) => o.t === 'fallenMast'));
  assert.ok(!wreck.objects.some((o) => o.t === 'shipMast'));
  const beach = run({ type: 'carrack', setting: 'wreck_beach' }, 3).scene;
  assert.equal(beach.biome, 'desert');
  assert.ok(beach.objects.some((o) => o.t === 'hullRibs'));
  const sky = run({ type: 'airship' }, 3).scene;
  assert.equal(sky.biome, 'sky');
  assert.equal(sky.water.length, 0);
  assert.ok(sky.objects.some((o) => o.t === 'arcaneCore'));
  // Flusskahn: auf dem Fluss mit Treidelpfad
  const barge = run({ type: 'barge' }, 3).scene;
  assert.ok(barge.paths.length >= 1);
  // Tageszeit wird gemerkt (der Kartenbauer setzt danach die Beleuchtung)
  assert.equal(run({ type: 'cog', time: 'night' }, 1).scene.time, 'night');
});

test('Wörter für Schiffe führen zum Generator „ship“', () => {
  for (const w of ['ship', 'boat', 'vessel', 'galleon', 'Pirate ship', 'airship', 'skyship', 'longship', 'drakkar', 'keelboat', 'warship', 'shipwreck']) {
    const a = genAlias(w);
    assert.equal(a?.kind, 'ship', w);
    const p = genParams('ship', a.preset);
    for (const [k, v] of Object.entries(a.preset)) assert.equal(p[k], v, `${w}: ${k}`);
  }
  assert.equal(genAlias('warship').preset.role, 'navy');
  assert.equal(genAlias('keelboat').preset.type, 'barge');
});
