// Kartenbauer: Höhlengenerator (gen/cave.js) – gleiche Höhle bei gleichem Startwert, alle Muster und Größen gültig,
// Höhlenboden zusammenhängend (aus den Pinselstrichen nachgerechnet), Bodenanteil, keine ungültigen Zahlen,
// Gegenstände auf dem Boden und ohne Überlappung großer Stücke, Wasser, Glanzstücke und Bewohner vorhanden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/gen/cave.js';
import { cleanScene } from '../public/js/mb-geom.js';
import { CATALOG, BIOMES } from '../public/js/mb-assets.js';

// Ersatz für o.size(): Zeichengröße aus dem SVG des Katalogs (wie sprite() im Browser), frei skalierte Formen nach size
const sizes = new Map();
const size = (t) => {
  if (!sizes.has(t)) {
    const d = CATALOG[t];
    if (!d) sizes.set(t, [60, 60]);
    else if (d.size) sizes.set(t, [d.size, d.size]);
    else {
      const m = /width="([\d.]+)" height="([\d.]+)"/.exec(d.make(0, BIOMES.cave, 0, 0));
      sizes.set(t, m ? [Number(m[1]), Number(m[2])] : [60, 60]);
    }
  }
  return sizes.get(t);
};
const opts = (seed) => {
  let n = 0;
  return { seed, uid: () => `c${n++}`, size, known: (t) => !!CATALOG[t] };
};
const run = (params, seed = 1) => generate(params, opts(seed)).scene;

/** Pinselstriche auf ein Raster (Viertelfeld) malen – unabhängig vom Generator nachgerechnet. */
function raster(scene, list) {
  const g = 17.5;
  const nx = Math.ceil((scene.cols * 70) / g);
  const ny = Math.ceil((scene.rows * 70) / g);
  const a = new Uint8Array(nx * ny);
  const seg = (x, y, p, q) => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / L)) : 0;
    return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t);
  };
  for (const s of list) {
    const xs = s.pts.map((p) => p[0]);
    const ys = s.pts.map((p) => p[1]);
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - s.r) / g));
    const i1 = Math.min(nx - 1, Math.floor((Math.max(...xs) + s.r) / g));
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - s.r) / g));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(...ys) + s.r) / g));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * g;
        const y = (j + 0.5) * g;
        let d = Infinity;
        if (s.pts.length === 1) d = Math.hypot(x - s.pts[0][0], y - s.pts[0][1]);
        for (let k = 1; k < s.pts.length; k++) d = Math.min(d, seg(x, y, s.pts[k - 1], s.pts[k]));
        if (d <= s.r) a[j * nx + i] = s.sub ? 0 : 1;
      }
    }
  }
  return { a, nx, ny, g, at: (x, y) => a[Math.floor(y / g) * nx + Math.floor(x / g)] || 0 };
}
/** Größtes zusammenhängendes Stück und Gesamtzahl der belegten Zellen. */
function parts(r) {
  const seen = new Uint8Array(r.a.length);
  let total = 0;
  let big = 0;
  for (let p0 = 0; p0 < r.a.length; p0++) {
    if (!r.a[p0]) continue;
    total++;
    if (seen[p0]) continue;
    let n = 0;
    const st = [p0];
    seen[p0] = 1;
    while (st.length) {
      const p = st.pop();
      n++;
      const i = p % r.nx;
      for (const q of [i > 0 ? p - 1 : -1, i < r.nx - 1 ? p + 1 : -1, p - r.nx, p + r.nx]) {
        if (q >= 0 && q < r.a.length && r.a[q] && !seen[q]) (seen[q] = 1), st.push(q);
      }
    }
    big = Math.max(big, n);
  }
  return { total, big };
}
const NATURE = new Set(['crystal', 'crystalCluster', 'stalagmite', 'caveStalagmites', 'caveColumn', 'rock', 'rubble', 'boulders', 'breakdownSlabs', 'tree', 'bush', 'leafPile', 'deadwood', 'fallenLog', 'fern']);
const inRoom = (scene, x, y) => scene.rooms.some((rm) => x >= rm.x && y >= rm.y && x <= rm.x + rm.w && y <= rm.y + rm.h);

/** Gemeinsame Prüfungen für jede erzeugte Höhle. */
function check(scene, label) {
  assert.equal(scene.biome, 'cave', label);
  assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${label}: Kartengröße`);
  const json = JSON.stringify(scene);
  assert.ok(!/NaN|null|Infinity/.test(json), `${label}: ungültige Zahlen`);
  // Boden: Höhlenstriche samt Löschstrichen, dazu Räume (ausgebaute Halle)
  const floor = raster(scene, [...scene.cave, ...scene.rooms.flatMap((rm) => {
    const out = [];
    for (let y = rm.y + 18; y < rm.y + rm.h; y += 28) out.push({ r: 18, pts: [[rm.x + 18, y], [rm.x + rm.w - 18, y]] });
    return out;
  })]);
  const { total, big } = parts(floor);
  assert.ok(total > 0 && big >= total - 8, `${label}: Boden nicht zusammenhängend (${big}/${total})`);
  const frac = total / floor.a.length;
  assert.ok(frac > 0.2 && frac < 0.6, `${label}: Bodenanteil ${frac.toFixed(2)}`);
  // Eingang: der Boden reicht irgendwo an den Kartenrand
  let edge = false;
  for (let i = 0; i < floor.nx && !edge; i++) edge = !!(floor.a[i] || floor.a[(floor.ny - 1) * floor.nx + i]);
  for (let j = 0; j < floor.ny && !edge; j++) edge = !!(floor.a[j * floor.nx] || floor.a[j * floor.nx + floor.nx - 1]);
  assert.ok(edge, `${label}: kein Eingang am Kartenrand`);
  // Gegenstände: im Katalog, auf dem Boden, große Stücke ohne Überlappung
  for (const o of scene.objects) {
    assert.ok(CATALOG[o.t], `${label}: unbekannter Gegenstand ${o.t}`);
    assert.ok(o.id && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.s), `${label}: Gegenstand ${o.t}`);
    assert.ok(floor.at(o.x, o.y) || inRoom(scene, o.x, o.y), `${label}: ${o.t} bei ${o.x},${o.y} steht im Fels`);
  }
  const bigs = scene.objects.filter((o) => CATALOG[o.t].layer !== 'rug' && !['naturalBridge', 'pebbles', 'leafPile'].includes(o.t)).map((o) => {
    const [w, h] = size(o.t);
    return { o, r: (Math.min(w, h) * (o.s || 1) * (o.t === 'tree' ? 0.6 : 1)) / 2 };
  }).filter((q) => q.r > 32);
  for (let i = 0; i < bigs.length; i++) {
    for (let j = i + 1; j < bigs.length; j++) {
      const d = Math.hypot(bigs[i].o.x - bigs[j].o.x, bigs[i].o.y - bigs[j].o.y);
      // Naturformen dürfen sich in Gruppen leicht berühren, Einrichtung nicht
      const k = NATURE.has(bigs[i].o.t) && NATURE.has(bigs[j].o.t) ? 0.4 : 0.55;
      assert.ok(d > (bigs[i].r + bigs[j].r) * k, `${label}: ${bigs[i].o.t} und ${bigs[j].o.t} überlappen`);
    }
  }
  // Wasser und Terrassen liegen auf dem Höhlenboden; Terrassen haben Stufe 1–2 und Rampen (Wege)
  for (const w of scene.water) for (const [x, y] of w.pts) if (x > 0 && y > 0 && x < scene.cols * 70 && y < scene.rows * 70) assert.ok(floor.at(x, y) || raster(scene, scene.cave).at(x, y), `${label}: Wasser im Fels`);
  for (const h of scene.high) assert.ok(h.lvl === 1 || h.lvl === 2, `${label}: Stufe`);
  if (scene.high.length) assert.ok(scene.paths.length > 0, `${label}: Terrassen ohne Rampe`);
  // übersteht das Laden
  const clean = cleanScene(JSON.parse(json), (t) => !!CATALOG[t]);
  assert.equal(clean.objects.length, scene.objects.length, `${label}: Gegenstände gehen beim Laden verloren`);
  return { floor, total };
}

// --- Unterreich -------------------------------------------------------------------------------------------------------
/** Linienzug-Abstand. */
const segD = (x, y, p, q) => {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / L)) : 0;
  return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t);
};
/**
 * Unabhängige Begehbarkeit des Unterreichs aus der Szene: Boden aus den Höhlenstrichen, Stufe aus den Hochflächen,
 * Wasser sperrt, Stufen wechseln nur auf Wegen (Rampen), Leitern und Brücken; Räume über ihre Türen. Liefert den Anteil
 * der erreichten Felder auf Stufe 1–2 (Felstürme ohne Aufgang zählen nicht).
 */
function underdarkReach(scene) {
  const floor = raster(scene, scene.cave);
  const { nx, ny, g } = floor;
  const N = nx * ny;
  const lvl = new Uint8Array(N);
  for (const k of [1, 2, 3]) {
    const r = raster(scene, scene.high.filter((h) => h.lvl === k));
    for (let p = 0; p < N; p++) if (r.a[p]) lvl[p] = k;
  }
  const wet = raster(scene, scene.water);
  const ways = raster(scene, scene.paths.map((s) => ({ ...s, r: s.r + 6 })));
  const walk = new Int8Array(N).fill(-1);
  const trans = new Uint8Array(N);
  for (let p = 0; p < N; p++) if (floor.a[p] && !wet.a[p] && lvl[p] >= 1) walk[p] = lvl[p];
  for (let p = 0; p < N; p++) if (ways.a[p]) trans[p] = 1;
  const cell = (fn) => {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) fn(j * nx + i, (i + 0.5) * g, (j + 0.5) * g);
  };
  // Brücken über den Abgrund (Stufe 1), Leitern (Stufenwechsel)
  for (const o of scene.objects) {
    const a = (o.rot * Math.PI) / 180;
    if (o.t === 'ropeBridge' || o.t === 'naturalBridge' || o.t === 'ropeLadder') {
      const len = o.t === 'ropeBridge' ? (4 + (o.v % 9)) * 70 * o.s : o.t === 'naturalBridge' ? 230 * o.s : 162;
      const [ux, uy] = o.t === 'ropeBridge' ? [Math.cos(a), Math.sin(a)] : [-Math.sin(a), Math.cos(a)];
      const p1 = [o.x - (ux * len) / 2, o.y - (uy * len) / 2];
      const p2 = [o.x + (ux * len) / 2, o.y + (uy * len) / 2];
      cell((p, x, y) => {
        if (segD(x, y, p1, p2) > 30) return;
        if (o.t === 'ropeLadder') trans[p] = 1;
        else if (walk[p] < 0 || lvl[p] === 0) walk[p] = 1;
      });
    }
  }
  // Räume: innen begehbar (Stufe der Tür), Mauern sperren außer an Türen
  const inRoom = (x, y, m) => scene.rooms.some((rm) => x > rm.x + m && y > rm.y + m && x < rm.x + rm.w - m && y < rm.y + rm.h - m);
  cell((p, x, y) => {
    if (inRoom(x, y, 20)) walk[p] = 2;
    else if (inRoom(x, y, -8)) walk[p] = -1;
  });
  for (const w of scene.walls) cell((p, x, y) => {
    if (segD(x, y, [w.x1, w.y1], [w.x2, w.y2]) < 12) walk[p] = -1;
  });
  for (const op of scene.openings) {
    if (op.k === 'window') continue;
    cell((p, x, y) => {
      if (Math.hypot(x - op.x, y - op.y) < 34) (walk[p] = Math.max(walk[p], 2)), (trans[p] = 1);
    });
  }
  // Breitensuche ab dem größten Stück
  const seen = new Uint8Array(N);
  let best = null;
  for (let s0 = 0; s0 < N; s0++) {
    if (walk[s0] < 1 || walk[s0] > 2 || seen[s0]) continue;
    const comp = [];
    const st = [s0];
    seen[s0] = 1;
    while (st.length) {
      const p = st.pop();
      comp.push(p);
      const i = p % nx;
      for (const q of [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx]) {
        if (q < 0 || q >= N || seen[q] || walk[q] < 0) continue;
        if (walk[q] !== walk[p] && !trans[p] && !trans[q]) continue;
        seen[q] = 1;
        st.push(q);
      }
    }
    if (!best || comp.length > best.length) best = comp;
  }
  const inBest = new Uint8Array(N);
  for (const p of best || []) inBest[p] = 1;
  let tot = 0;
  let got = 0;
  for (let p = 0; p < N; p++) {
    if (walk[p] < 1 || walk[p] > 2) continue;
    tot++;
    if (inBest[p]) got++;
  }
  return tot ? got / tot : 0;
}

/** Prüfungen einer Unterreich-Karte. */
function checkUnderdark(scene, label) {
  assert.equal(scene.biome, 'cave', label);
  assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${label}: Kartengröße`);
  const json = JSON.stringify(scene);
  assert.ok(!/NaN|null|Infinity/.test(json), `${label}: ungültige Zahlen`);
  const floor = raster(scene, scene.cave);
  const { total, big } = parts(floor);
  assert.ok(total > 0 && big >= total - 8, `${label}: Boden nicht zusammenhängend (${big}/${total})`);
  // riesige Halle: Boden auf gut der Hälfte bis drei Vierteln der Karte (Felsinseln zählen als Boden mit Stufe)
  const frac = total / floor.a.length;
  assert.ok(frac > 0.55 && frac < 0.85, `${label}: Bodenanteil ${frac.toFixed(2)}`);
  // die Leere läuft an mindestens zwei Kartenrändern hinaus
  const side = (fn, n) => {
    let k = 0;
    for (let i = 0; i < n; i++) k += fn(i) ? 1 : 0;
    return k >= n * 0.15;
  };
  const edges = [side((i) => floor.a[i], floor.nx), side((i) => floor.a[(floor.ny - 1) * floor.nx + i], floor.nx), side((j) => floor.a[j * floor.nx], floor.ny), side((j) => floor.a[j * floor.nx + floor.nx - 1], floor.ny)].filter(Boolean).length;
  assert.ok(edges >= 2, `${label}: nur ${edges} offene Ränder`);
  // Höhenstufen mit Rampen
  const lv = new Set(scene.high.map((h) => h.lvl));
  assert.ok(lv.has(1) && lv.has(2), `${label}: Stufen ${[...lv]}`);
  for (const h of scene.high) assert.ok(h.lvl >= 1 && h.lvl <= 3, `${label}: Stufe ${h.lvl}`);
  assert.ok(scene.paths.length >= 2, `${label}: zu wenig Rampen (${scene.paths.length})`);
  // Abgrund mit Brücken, Pilze, Licht
  const n = (ts) => scene.objects.filter((o) => ts.includes(o.t)).length;
  assert.ok(n(['voidShade']) >= 4, `${label}: kein Abgrund`);
  assert.ok(n(['ropeBridge', 'naturalBridge']) >= 2, `${label}: zu wenig Brücken`);
  assert.ok(n(['giantMushroom', 'giantMushroomGlow']) >= 3, `${label}: kein Pilzhain`);
  assert.ok(scene.objects.filter((o) => CATALOG[o.t]?.light).length >= 3, `${label}: zu wenig Licht`);
  // Gegenstände im Katalog, auf dem Boden oder in Räumen
  for (const o of scene.objects) {
    assert.ok(CATALOG[o.t], `${label}: unbekannter Gegenstand ${o.t}`);
    assert.ok(o.id && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.s), `${label}: Gegenstand ${o.t}`);
    assert.ok(o.x >= 0 && o.y >= 0 && o.x <= scene.cols * 70 && o.y <= scene.rows * 70, `${label}: ${o.t} außerhalb`);
    assert.ok(floor.at(o.x, o.y) || inRoom(scene, o.x, o.y) || ['rockFacade', 'pulleyLift'].includes(o.t), `${label}: ${o.t} bei ${o.x},${o.y} steht im Fels`);
  }
  // große Stücke überlappen nicht (Riesenpilze nur mit dem Stiel)
  const bigs = scene.objects.filter((o) => CATALOG[o.t].layer !== 'rug' && !['naturalBridge', 'ropeBridge', 'pebbles', 'leafPile', 'rockFacade', 'rollingStone', 'pulleyLift'].includes(o.t)).map((o) => {
    const [w, h] = size(o.t);
    return { o, r: o.t.startsWith('giantMushroom') ? 30 * o.s : (Math.min(w, h) * (o.s || 1)) / 2 };
  }).filter((q) => q.r > 28);
  for (let i = 0; i < bigs.length; i++) {
    for (let j = i + 1; j < bigs.length; j++) {
      const d = Math.hypot(bigs[i].o.x - bigs[j].o.x, bigs[i].o.y - bigs[j].o.y);
      const k = NATURE.has(bigs[i].o.t) || NATURE.has(bigs[j].o.t) || bigs[i].o.t.startsWith('giant') || bigs[j].o.t.startsWith('giant') ? 0.4 : 0.55;
      assert.ok(d > (bigs[i].r + bigs[j].r) * k, `${label}: ${bigs[i].o.t} und ${bigs[j].o.t} überlappen`);
    }
  }
  const reach = underdarkReach(scene);
  assert.ok(reach >= 0.93, `${label}: nur ${(reach * 100).toFixed(1)} % des Bodens erreichbar`);
  const clean = cleanScene(JSON.parse(json), (t) => !!CATALOG[t]);
  assert.equal(clean.objects.length, scene.objects.length, `${label}: Gegenstände gehen beim Laden verloren`);
}

test('Unterreich: gleicher Startwert ergibt dieselbe Karte, anderer eine andere', () => {
  const p = { pattern: 'underdark', size: 'M', water: 'lake', inhabitants: 'underfolk', set_pieces: ['spore_field'] };
  assert.equal(JSON.stringify(run(p, 7)), JSON.stringify(run(p, 7)));
  assert.notEqual(JSON.stringify(run(p, 7)), JSON.stringify(run(p, 8)));
});

test('Unterreich: jede Größe ergibt eine riesige, begehbare Halle mit Abgrund, Stufen, Pilzen und Licht', () => {
  for (const [size, seed] of [['S', 2], ['S', 5], ['M', 3], ['M', 9], ['L', 4], ['L', 6]]) {
    const scene = run({ pattern: 'underdark', size, water: 'pools', inhabitants: 'none', set_pieces: [] }, seed);
    checkUnderdark(scene, `underdark/${size}/${seed}`);
    assert.ok(scene.water.length > 0, `${size}: keine Tümpel`);
  }
});

test('Unterreich: Felsensiedlung mit Rollstein-Tor, Wachsimsen, Aufzug und Pilzbeeten', () => {
  for (const [size, seed, inhabitants, set_pieces] of [['M', 11, 'underfolk', []], ['L', 12, 'underfolk', ['worked_hall']], ['S', 13, 'none', ['rock_town']], ['M', 14, 'beasts', ['rock_town', 'chasm']]]) {
    const scene = run({ pattern: 'underdark', size, water: 'lake', inhabitants, set_pieces }, seed);
    const label = `Siedlung ${size}/${inhabitants}/${set_pieces.join('+')}`;
    checkUnderdark(scene, label);
    assert.ok(scene.rooms.length >= 2, `${label}: zu wenig Räume (${scene.rooms.length})`);
    assert.ok(scene.openings.some((op) => op.k === 'door') && scene.openings.some((op) => op.k === 'gap'), `${label}: Türen und Tor`);
    const has = (t) => scene.objects.some((o) => o.t === t);
    for (const t of ['rollingStone', 'ropeLadder', 'stairs']) assert.ok(has(t), `${label}: ${t} fehlt`);
    assert.ok(new Set(scene.high.map((h) => h.lvl)).has(3), `${label}: keine Wachsimse (Stufe 3)`);
    if (inhabitants === 'underfolk') for (const t of ['pulleyLift', 'fungusBeds']) assert.ok(has(t), `${label}: ${t} fehlt`);
    if (set_pieces.includes('chasm')) assert.ok(scene.objects.filter((o) => o.t === 'ropeBridge' || o.t === 'naturalBridge').length >= 3, `${label}: großer Abgrund mit drei Brücken`);
  }
});

test('Unterreich: Wasser, Glanzstücke und Bewohner', () => {
  const cases = [
    [{ water: 'lake', set_pieces: ['glow_lake', 'fungus_forest'], inhabitants: 'goblins' }, (s) => s.objects.some((o) => o.t === 'glowWater') && s.objects.some((o) => o.t === 'cookfire')],
    [{ water: 'stream', set_pieces: ['spore_field', 'waterfall'], inhabitants: 'cult' }, (s) => s.objects.some((o) => o.t === 'sporeCloud') && s.objects.some((o) => o.t === 'caveFall') && s.objects.some((o) => o.t === 'voidShade' && o.v % 2 === 1)],
    [{ water: 'dry', set_pieces: ['crystal_grotto', 'sinkhole', 'stalagmite_forest'], inhabitants: 'beasts' }, (s) => s.water.length === 0 && s.objects.some((o) => o.t === 'sinkholeLight') && s.objects.some((o) => o.t === 'caveNest')],
    [{ water: 'pools', set_pieces: ['natural_bridge', 'chasm'], inhabitants: 'bandits' }, (s) => s.objects.some((o) => o.t === 'campfire') && s.objects.some((o) => o.t === 'caveRift')],
  ];
  cases.forEach(([p, sig], i) => {
    const scene = run({ pattern: 'underdark', size: 'M', ...p }, 30 + i);
    const label = `${p.water}/${p.set_pieces.join('+')}/${p.inhabitants}`;
    checkUnderdark(scene, label);
    assert.ok(sig(scene), `${label}: Kennzeichen fehlen`);
  });
  // Unterreichvolk in einer gewöhnlichen Höhle: Lager mit Leuchtkristall
  const other = run({ pattern: 'great_cavern', size: 'M', water: 'pools', inhabitants: 'underfolk', set_pieces: [] }, 41);
  check(other, 'great_cavern/underfolk');
  assert.ok(other.objects.some((o) => o.t === 'crystalCluster'), 'Unterreichvolk: Leuchtkristall');
});

test('Höhle: gleiche Karte auf langsamem wie auf schnellem Gerät (feste Zahl von Versuchen, keine Zeitgrenze)', () => {
  // Startwerte, die früher von der Rechengeschwindigkeit abhingen (Unterreich und alte Muster)
  const cases = [
    [{ pattern: 'underdark', size: 'L', water: 'pools', inhabitants: 'underfolk', set_pieces: ['waterfall'] }, 590984],
    [{ pattern: 'underdark', size: 'M', water: 'lake', inhabitants: 'goblins', set_pieces: [] }, 558134],
    [{ pattern: 'underdark', size: 'S', water: 'stream', inhabitants: 'goblins', set_pieces: [] }, 452997],
    [{ pattern: 'great_cavern', size: 'L', water: 'pools', inhabitants: 'beasts', set_pieces: [] }, 351710],
    [{ pattern: 'branchwork', size: 'L', water: 'pools', inhabitants: 'none', set_pieces: [] }, 468475],
    [{ pattern: 'sea_grotto', size: 'L', water: 'dry', inhabitants: 'underfolk', set_pieces: [] }, 600205],
    [{ pattern: 'lava_tube', size: 'M', water: 'stream', inhabitants: 'cult', set_pieces: [] }, 385833],
  ];
  const realPerf = globalThis.performance;
  const realNow = Date.now;
  for (const [p, seed] of cases) {
    const fast = JSON.stringify(run(p, seed));
    // langsames Gerät: jede Zeitabfrage springt zwei Sekunden weiter
    let t = 0;
    let slow;
    try {
      globalThis.performance = { now: () => (t += 2000) };
      Date.now = () => (t += 2000);
      slow = JSON.stringify(run(p, seed));
    } finally {
      globalThis.performance = realPerf;
      Date.now = realNow;
    }
    assert.equal(slow, fast, `${p.pattern}/${p.size}/${seed}: Karte hängt von der Rechenzeit ab`);
  }
});

test('Höhle: gleicher Startwert ergibt dieselbe Karte, anderer eine andere', () => {
  const p = { pattern: 'branchwork', size: 'M', water: 'stream', inhabitants: 'goblins', set_pieces: ['natural_bridge'] };
  assert.equal(JSON.stringify(run(p, 7)), JSON.stringify(run(p, 7)));
  assert.notEqual(JSON.stringify(run(p, 7)), JSON.stringify(run(p, 8)));
});

test('Höhle: jedes Muster in jeder Größe ergibt eine gültige, zusammenhängende Karte', () => {
  for (const pattern of ['branchwork', 'maze', 'great_cavern', 'lava_tube', 'sea_grotto', 'breakdown']) {
    for (const [size, seed] of [['S', 2], ['M', 3], ['L', 4]]) {
      if (size === 'L' && !['branchwork', 'lava_tube', 'great_cavern'].includes(pattern)) continue;
      const scene = run({ pattern, size, water: 'pools', inhabitants: 'beasts', set_pieces: [] }, seed);
      check(scene, `${pattern}/${size}`);
      assert.ok(scene.objects.length >= 15, `${pattern}/${size}: zu karg (${scene.objects.length})`);
      if (size !== 'S') assert.ok(scene.objects.some((o) => CATALOG[o.t].light), `${pattern}/${size}: keine Lichtquelle`);
    }
  }
});

test('Höhle: Wasser nach Einstellung – trocken, Tümpel, Bach, See (höchstens ein Viertel des Bodens)', () => {
  const dry = run({ pattern: 'branchwork', size: 'M', water: 'dry', inhabitants: 'none', set_pieces: [] }, 5);
  check(dry, 'trocken');
  assert.equal(dry.water.length, 0, 'trocken: kein Wasser');
  for (const [water, seed] of [['pools', 5], ['stream', 6], ['lake', 7], ['lake', 9]]) {
    const scene = run({ pattern: 'great_cavern', size: 'M', water, inhabitants: 'none', set_pieces: [] }, seed);
    const { total } = check(scene, water);
    assert.ok(scene.water.length > 0, `${water}: kein Wasser`);
    const wet = parts(raster(scene, scene.water)).total;
    assert.ok(wet < total * 0.25, `${water}: zu viel Wasser (${(wet / total).toFixed(2)})`);
  }
  // Meeresgrotte: das Meer läuft über den Kartenrand
  const sea = run({ pattern: 'sea_grotto', size: 'M', water: 'dry', inhabitants: 'bandits', set_pieces: [] }, 4);
  check(sea, 'Meeresgrotte');
  assert.ok(sea.water.some((w) => w.pts.some(([x, y]) => x < 0 || y < 0 || x > sea.cols * 70 || y > sea.rows * 70)), 'Meer reicht nicht an den Rand');
});

test('Höhle: Glanzstücke und Bewohner sind auf der Karte', () => {
  const sig = {
    natural_bridge: (s) => s.objects.some((o) => o.t === 'naturalBridge') && s.objects.some((o) => o.t === 'caveRift'),
    crystal_grotto: (s) => s.objects.filter((o) => o.t === 'crystalCluster' || o.t === 'crystal').length >= 4,
    fungus_forest: (s) => s.objects.filter((o) => o.t === 'tree').length >= 3,
    stalagmite_forest: (s) => s.objects.filter((o) => o.t === 'stalagmite' || o.t === 'caveStalagmites').length >= 12,
    waterfall: (s) => s.objects.some((o) => o.t === 'caveFall'),
    sinkhole: (s) => s.objects.some((o) => o.t === 'sinkholeLight'),
    worked_hall: (s) => s.rooms.length === 1 && s.openings.length >= 1 && s.objects.some((o) => o.t === 'pillar' || o.t === 'pillarBroken'),
  };
  const groups = [['natural_bridge', 'crystal_grotto', 'waterfall'], ['fungus_forest', 'stalagmite_forest', 'sinkhole'], ['worked_hall', 'natural_bridge', 'sinkhole']];
  const inh = { goblins: (s) => s.objects.some((o) => o.t === 'cookfire'), bandits: (s) => s.objects.some((o) => o.t === 'campfire'), cult: (s) => s.objects.some((o) => o.t === 'magicCircle' || o.t === 'altar'), beasts: (s) => s.objects.some((o) => o.t === 'caveNest' || o.t === 'skulls') };
  let k = 0;
  for (const pattern of ['branchwork', 'great_cavern', 'maze', 'lava_tube', 'sea_grotto', 'breakdown']) {
    const set = groups[k % groups.length];
    const who = Object.keys(inh)[k % 4];
    const scene = run({ pattern, size: 'M', water: 'stream', inhabitants: who, set_pieces: set }, 20 + k);
    check(scene, `${pattern} ${set.join('+')}`);
    for (const p of set) assert.ok(sig[p](scene), `${pattern}: Glanzstück ${p} fehlt`);
    assert.ok(inh[who](scene), `${pattern}: Bewohner ${who} fehlen`);
    k++;
  }
});
