// Generator „castle“: gleicher Startwert ergibt dieselbe Burg, Größen in den Grenzen, jeder Raum auf jedem Stockwerk
// erreichbar, Treppen und Löcher mit Gegenstück, Torweg begehbar, Wehrgang mit Treppen, nichts im Mauerwerk, schnell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/gen/castle.js';
import { reach, inMasonry, floorList, walkGrid } from '../public/js/gen/castle-check.js';
import { cleanScene, hasThick, CELL } from '../public/js/mb-geom.js';
import { genParams } from '../public/js/gen/index.js';
import { CATALOG, BIOMES } from '../public/js/mb-assets.js';

// Zeichengröße wie im Kartenbauer (aus dem SVG des Katalogs), damit Prüfungen und Laufzeit der echten Lage entsprechen
const sizes = new Map();
const size = (t) => {
  if (!sizes.has(t)) {
    const d = CATALOG[t];
    if (!d) sizes.set(t, [60, 60]);
    else if (d.size) sizes.set(t, [d.size, d.size]);
    else {
      const m = /width="([\d.]+)" height="([\d.]+)"/.exec(d.make(0, BIOMES.meadow, 0, 0));
      sizes.set(t, m ? [Number(m[1]), Number(m[2])] : [60, 60]);
    }
  }
  return sizes.get(t);
};
const run = (params, seed = 1, lang) => {
  let n = 0;
  return generate(genParams('castle', params), { seed, uid: () => `c${(n++).toString(36)}`, size, known: (t) => !!CATALOG[t], lang }).scene;
};

test('Burg: gleicher Startwert ergibt dieselbe Szene, anderer eine andere', () => {
  for (const plan of ['enclosure', 'keep', 'spur', 'concentric']) {
    const a = JSON.stringify(run({ plan, size: 'M' }, 7));
    assert.equal(a, JSON.stringify(run({ plan, size: 'M' }, 7)), plan);
    assert.notEqual(a, JSON.stringify(run({ plan, size: 'M' }, 8)), plan);
  }
});

test('Burg: jede Anlage, Größe und jeder Zustand ergibt eine gültige, spielbare Karte', () => {
  let slowest = 0;
  for (const plan of ['enclosure', 'keep', 'spur', 'concentric']) {
    for (const size of ['S', 'M', 'L']) {
      for (const state of ['garrisoned', 'besieged', 'abandoned', 'ruined']) {
        for (const seed of [1, 2, 3]) {
          const tag = `${plan}/${size}/${state}/${seed}`;
          const t0 = performance.now();
          const scene = run({ plan, size, state, site: ['plain', 'hill', 'water'][seed % 3], set_pieces: seed === 1 ? ['breach', 'feast', 'escape_tunnel'] : seed === 2 ? ['prison_break', 'siege_engine', 'portcullis_trap'] : ['water_gate', 'stable_fire'] }, seed);
          slowest = Math.max(slowest, performance.now() - t0);
          // Größe: je Seite höchstens 80, zusammen höchstens 3600 Felder; die Szene übersteht cleanScene unverändert
          assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${tag}: ${scene.cols}×${scene.rows}`);
          const clean = cleanScene(scene);
          assert.equal(clean.cols, scene.cols);
          assert.equal(clean.rows, scene.rows);
          assert.ok((scene.uppers || []).length <= 4 && (scene.lowers || []).length <= 3, tag);
          assert.equal((clean.uppers || []).length, (scene.uppers || []).length, `${tag}: leeres Stockwerk dazwischen`);
          // massives Mauerwerk: Ringmauer und Türme
          assert.ok(hasThick(scene.rooms, scene.walls), tag);
          // Erreichbarkeit über alle Stockwerke
          const r = reach(scene);
          assert.deepEqual(r.missing.map((m) => `${m.f}:${m.room.id}`), [], `${tag}: Räume ohne Zugang`);
          assert.deepEqual(r.orphans.map((q) => `${q.f}:${q.o.t}`), [], `${tag}: Treppe ohne Gegenstück`);
          assert.deepEqual(inMasonry(scene).map((q) => `${q.f}:${q.o.t}`), [], `${tag}: Gegenstand im Mauerwerk`);
          // eindeutige Kennungen
          const ids = floorList(scene).flatMap(({ sc }) => ['rooms', 'walls', 'openings', 'objects', 'labels'].flatMap((k) => (sc[k] || []).map((x) => x.id)));
          assert.equal(new Set(ids).size, ids.length, `${tag}: doppelte Kennung`);
        }
      }
    }
  }
  assert.ok(slowest < 1000, `zu langsam: ${Math.round(slowest)} ms`);
});

test('Burg: Torweg begehbar, Fallgitter und Mordlöcher, Wehrgang mit mindestens zwei Treppen, Stockwerke beschriftet', () => {
  for (const [plan, size] of [['enclosure', 'M'], ['keep', 'M'], ['concentric', 'L'], ['enclosure', 'L'], ['enclosure', 'S']]) {
    const scene = run({ plan, size, state: 'garrisoned' }, 4);
    const tag = `${plan}/${size}`;
    // Tor: zwei Torflügel (außen und innen) und eine Wand-Öffnung; die Mitte des Torwegs ist erreichbar
    const gates = scene.openings.filter((o) => o.k === 'gate');
    assert.ok(gates.length >= 2, tag);
    const r = reach(scene);
    const g0 = r.grids.get(0);
    const mid = gates.map((o) => {
      const c = g0.at(o.x, o.y);
      return c >= 0 && g0.ok[c] && r.reached.has(r.key(0, g0.comp[c]));
    });
    assert.ok(mid.every(Boolean), `${tag}: Torweg nicht begehbar`);
    assert.ok(scene.objects.some((o) => o.t === 'portcullisGrid'), tag);
    if (size !== 'S') assert.ok(scene.objects.some((o) => o.t === 'murderHoles') && scene.uppers[0].objects.some((o) => o.t === 'murderHoles' && o.v % 2 === 0) && scene.uppers[0].objects.some((o) => o.t === 'winch'), `${tag}: Windenstube`);
    // Wehrgang: offene Flächen über der Mauer, Treppen vom Hof (Steintreppe auf beiden Stockwerken)
    const up = scene.uppers[0];
    assert.ok(up.rooms.some((q) => q.open), tag);
    assert.ok(up.walls.some((w) => w.kind === 'rail' && w.cren), `${tag}: Zinnenbrüstung`);
    const flights = scene.objects.filter((o) => (o.t === 'stoneFlight' || o.t === 'spiral') && up.objects.some((q) => q.t === o.t && Math.hypot(q.x - o.x, q.y - o.y) < 2));
    assert.ok(flights.length >= 2, `${tag}: ${flights.length} Wege hinauf`);
    assert.ok(scene.objects.some((o) => o.t === 'stoneFlight' && up.objects.some((q) => q.t === 'stoneFlight' && Math.hypot(q.x - o.x, q.y - o.y) < 2)), `${tag}: Treppe vom Hof zum Wehrgang`);
    // Türme: runde oder eckige Räume mit Mauerstärke auf Erdgeschoss und Wehrgangsebene, Dächer mit Zinnen darüber
    assert.ok(scene.rooms.filter((q) => q.thick > 0).length >= 4, tag);
    assert.ok(scene.uppers[1].rooms.some((q) => q.wall === 'rail' && q.cren), `${tag}: Turmdächer`);
    // Beschriftung mit Höhen
    assert.ok(up.labels.some((l) => /ft/.test(l.text)), tag);
    // unten: Verlies oder Keller
    assert.ok((scene.lowers || [])[0]?.rooms.length, tag);
  }
});

test('Burg: Bergfried mit Eingang im ersten Stock, Glanzstücke und deutsche Beschriftung', () => {
  const scene = run({ plan: 'keep', size: 'M', set_pieces: ['escape_tunnel', 'feast', 'breach'] }, 5);
  const keep = scene.rooms.find((q) => q.k === 'rect' && q.thick >= 100 && q.w >= 7 * CELL && q.h >= 7 * CELL);
  assert.ok(keep, 'Bergfried');
  // im Erdgeschoss keine Tür nach draußen, im ersten Stock eine (über die Freitreppe)
  const onEdge = (o, r) => Math.abs(o.x - r.x) < 2 || Math.abs(o.x - r.x - r.w) < 2 || Math.abs(o.y - r.y) < 2 || Math.abs(o.y - r.y - r.h) < 2;
  const inRange = (o, r) => o.x >= r.x - 2 && o.x <= r.x + r.w + 2 && o.y >= r.y - 2 && o.y <= r.y + r.h + 2;
  assert.ok(!scene.openings.some((o) => (o.k === 'door' || o.k === 'gate') && onEdge(o, keep) && inRange(o, keep)), 'Tür im Erdgeschoss');
  assert.ok(scene.uppers[0].openings.some((o) => o.k === 'door' && onEdge(o, keep) && inRange(o, keep)), 'Eingang im ersten Stock');
  assert.ok(scene.uppers.length === 4, 'Dach des Bergfrieds auf dem vierten Stockwerk');
  // Fluchttunnel: Geheimtür und Höhlengang im Untergeschoss
  assert.ok(scene.lowers[0].openings.some((o) => o.k === 'secret') && scene.lowers[0].cave.length, 'Fluchttunnel');
  // Bresche: Durchbruch in einer massiven Mauer
  assert.ok(scene.openings.some((o) => o.k === 'gap' && o.w >= 3 * CELL), 'Bresche');
  // Beschriftung in der Sprache der Oberfläche
  const de = run({ plan: 'keep', size: 'M' }, 5, 'de');
  assert.ok(de.uppers[0].labels.some((l) => /Wehrgang/.test(l.text)));
  assert.ok(run({ plan: 'keep', size: 'M' }, 5).uppers[0].labels.some((l) => /Wall-walk/.test(l.text)));
});

test('Burg: Laufraster sperrt das Mauerwerk und öffnet die Türen', () => {
  const scene = run({ plan: 'enclosure', size: 'S' }, 2);
  const W = scene.cols * CELL;
  const H = scene.rows * CELL;
  const g = walkGrid(scene, W, H, true);
  // Mittelpunkte der Mauerstücke sind nicht begehbar
  for (const w of scene.walls.filter((q) => q.thick > 0)) {
    const c = g.at((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2);
    assert.equal(g.ok[c], 0);
  }
});

test('Burg: kleine Burg mit Saalbau, Küche, Keller und Verlies; Glanzstücke stehen wirklich da', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const scene = run({ plan: 'enclosure', size: 'S', set_pieces: ['siege_engine', 'stable_fire', 'escape_tunnel'] }, seed);
    const labels = floorList(scene).flatMap(({ sc }) => (sc.labels || []).map((l) => l.text)).join('|');
    assert.ok(/Great hall/.test(labels) && /Kitchen/.test(labels), `${seed}: Saal und Küche`);
    assert.ok(/Cellar/.test(labels), `${seed}: Keller`);
    assert.ok(/Prison guard room/.test(labels), `${seed}: Verlies unter einem Turm`);
    assert.ok(scene.lowers[0].openings.some((o) => o.k === 'secret') && scene.lowers[0].cave.length, `${seed}: Fluchttunnel`);
    const all = floorList(scene).flatMap(({ sc }) => sc.objects || []);
    assert.ok(all.some((o) => o.t === 'ballista'), `${seed}: Wurfmaschine`);
    // Feuer im Stall nur zusammen mit der Beschriftung
    assert.equal(all.some((o) => o.t === 'deckFire'), /Fire!/.test(labels), `${seed}: Stallbrand`);
  }
  // Wassertor: Pforte, Treppe und Anleger nicht im Mauerwerk
  for (const plan of ['enclosure', 'concentric']) {
    for (const seed of [1, 2, 3]) {
      const scene = run({ plan, size: 'M', site: 'water', set_pieces: ['water_gate'] }, seed);
      assert.deepEqual(inMasonry(scene).map((q) => `${q.f}:${q.o.t}`), [], `${plan}/${seed}: im Mauerwerk`);
    }
  }
});

test('Burg: Ringmauer nicht immer ein Rechteck – schräge und gebogene Mauern mit Wehrgang, verschiedene Türme', () => {
  let slant = 0;
  let bent = 0;
  let paving = 0;
  const radii = new Set();
  for (const plan of ['enclosure', 'keep', 'spur', 'concentric']) {
    for (const seed of [1, 2, 3, 4]) {
      const scene = run({ plan, size: 'M' }, seed);
      const thick = scene.walls.filter((w) => w.thick > 0);
      if (thick.some((w) => Math.abs(w.x2 - w.x1) > 1 && Math.abs(w.y2 - w.y1) > 1)) slant++;
      if (thick.some((w) => w.bend)) bent++;
      if (scene.uppers[0].objects.some((o) => o.t === 'walkway')) paving++;
      for (const r of scene.rooms) if (r.thick > 0 && r.k === 'circle') radii.add(r.r);
      // jeder Raum erreichbar (auch über das Pflaster der schrägen Wehrgänge)
      assert.deepEqual(reach(scene).missing.map((m) => `${m.f}:${m.room.id}`), [], `${plan}/${seed}`);
    }
  }
  assert.ok(slant >= 4, `schräge Mauern in ${slant} von 16 Burgen`);
  assert.ok(bent >= 1, 'gebogene Mauer');
  assert.ok(paving >= 4, 'Wehrgangpflaster');
  assert.ok(radii.size >= 3, `Turmgrößen: ${[...radii]}`);
});

test('Burg: große Burg mit echten Größen in unter einer Sekunde', () => {
  run({ plan: 'enclosure', size: 'L' }, 1);
  for (const plan of ['enclosure', 'concentric', 'keep']) {
    const t = [1, 2, 3].map((seed) => {
      const t0 = performance.now();
      run({ plan, size: 'L', state: 'garrisoned', set_pieces: ['feast', 'prison_break', 'water_gate'] }, seed);
      return performance.now() - t0;
    }).sort((a, b) => a - b);
    assert.ok(t[1] < 1000, `${plan}: ${Math.round(t[1])} ms`);
  }
});
