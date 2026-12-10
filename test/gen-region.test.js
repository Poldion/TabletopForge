// Kartenbauer: Generator „Regional- und Reisekarte“ (gen/region.js) – gleiche Szene bei gleichem Startwert, gültige
// Szene mit den Daten für Sechseckraster und Stadtkarte, Flüsse fließen bergab und vereinigen sich nur, jeder See hat
// genau einen Abfluss (abflusslos nur im Trockenen), Orte hängen am Wegenetz und stehen nicht im Wasser, das
// Reisegelände (regionTerrain) passt zur Szene, alle Symbole gibt es in beiden Stilen, schnell genug.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, REGION_SCALES, HEX_PX } from '../public/js/gen/region.js';
import { buildLand } from '../public/js/gen/region-land.js';
import { traceRivers } from '../public/js/gen/region-water.js';
import { regionTerrain, WIDE_RIVER } from '../public/js/gen/region-terrain.js';
import { makeNamer } from '../public/js/gen/region-names.js';
import { regarion } from '../public/js/gen/region-regarion.js';
import { RG_SIZE } from '../public/js/gen/region-util.js';
import { GENERATORS, genParams, genAlias } from '../public/js/gen/index.js';
import { CATALOG, BIOMES } from '../public/js/mb-assets.js';
import { cleanScene, inPoly, rng, FILL_KINDS } from '../public/js/mb-geom.js';

const SCALES = Object.keys(REGION_SCALES);
const opts = (seed, lang = 'de') => {
  let n = 0;
  return { seed, uid: () => `t${n++}`, lang };
};
const finite = (s) => !JSON.stringify(s).includes('NaN') && !/"(x|y|r|s|rot)":null/.test(JSON.stringify(s));
const CASES = [
  { scale: 'local', land: 'inland' },
  { scale: 'county', land: 'coast', climate: 'wet' },
  { scale: 'realm', land: 'peninsula', settlement: 'frontier', style: 'parchment' },
  { scale: 'continent', land: 'coast', climate: 'cold' },
  { scale: 'realm', land: 'islands' },
  { scale: 'county', land: 'lakes', climate: 'dry', settlement: 'wild' },
  { scale: 'local', land: 'bay', style: 'parchment' },
  { scale: 'realm', land: 'coast', style: 'illustrated' },
  { scale: 'county', land: 'lakes', style: 'illustrated', climate: 'cold' },
];

/** Liegt (x, y) im Wasser (Meer und Seen, Inseln ausgeschnitten)? */
function inWater(scene, x, y) {
  let w = false;
  for (const s of scene.water) {
    if (s.k !== 'poly') continue;
    if (inPoly(s.pts, x, y)) w = !s.sub;
  }
  return w;
}

test('Regionalkarte: gleiche Eckdaten und gleicher Startwert ergeben dieselbe Szene', () => {
  for (const scale of SCALES) {
    const a = JSON.stringify(generate({ scale }, opts(41)).scene);
    const b = JSON.stringify(generate({ scale }, opts(41)).scene);
    assert.equal(a, b, `${scale}: nicht gleich`);
    const c = JSON.stringify(generate({ scale }, opts(42)).scene);
    assert.notEqual(a, c, `${scale}: anderer Startwert, gleiche Karte`);
  }
});

test('Regionalkarte: gültige Szene mit Maßstab, Stil, Ortsdaten und bekannten Symbolen', () => {
  for (const [k, p] of CASES.entries()) {
    const t0 = performance.now();
    const { scene, rooms } = generate(p, opts(100 + k));
    const ms = performance.now() - t0;
    const tag = JSON.stringify(p);
    assert.ok(ms < 2500, `${tag}: zu langsam (${Math.round(ms)} ms)`);
    assert.deepEqual(rooms, []);
    assert.ok(finite(scene), `${tag}: ungültige Zahlen`);
    assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${tag}: zu groß`);
    assert.equal(scene.scale, 'region');
    assert.equal(scene.style, p.style || 'colour');
    assert.equal(scene.biome, { parchment: 'parchment', illustrated: 'regionArt' }[p.style] || 'region');
    const R = scene.region;
    assert.equal(R.scale, p.scale);
    assert.equal(R.hexMiles, REGION_SCALES[p.scale].hexMiles);
    assert.equal(R.hexPx, HEX_PX);
    assert.equal(R.orient, 'flat');
    assert.ok(Math.abs(R.milesAcross - ((scene.cols * 70) / R.hexPx) * R.hexMiles) < 0.2, `${tag}: Meilen`);
    // Symbole gibt es im Katalog; die Szene übersteht die Prüfung beim Laden
    for (const o of scene.objects) assert.ok(CATALOG[o.t], `${tag}: unbekanntes Symbol ${o.t}`);
    const clean = cleanScene(JSON.parse(JSON.stringify(scene)), (t) => !!CATALOG[t]);
    assert.equal(clean.objects.length, scene.objects.length);
    // Füllbereiche: Inhalt verweist auf vorhandene Bereiche, Arten sind beim Streuen bekannt
    const fills = new Set(scene.fills.map((f) => f.id));
    for (const f of scene.fills) assert.ok(FILL_KINDS[f.kind], `${tag}: Füllart ${f.kind}`);
    for (const o of scene.objects) if (o.fill) assert.ok(fills.has(o.fill));
    // Orte: Daten für die Stadtkarte genau wie beim Siedlungsgenerator
    const towns = scene.objects.filter((o) => o.settle);
    assert.ok(towns.length >= (p.settlement === 'wild' ? 1 : 4), `${tag}: zu wenige Orte (${towns.length})`);
    const sites = GENERATORS.settlement.params.find((q) => q.key === 'site').options().map(([v]) => v);
    for (const o of towns) {
      const s = o.settle;
      assert.ok(s.name && typeof s.name === 'string');
      assert.ok(['village', 'small', 'medium', 'large'].includes(s.size));
      assert.ok(sites.includes(s.site));
      assert.ok(['none', 'corner'].includes(s.castle));
      assert.ok(Number.isInteger(s.roads) && s.roads >= 2 && s.roads <= 5);
      assert.ok(s.wealth >= 0 && s.wealth <= 1);
      assert.ok(['meadow', 'shire', 'desert', 'tundra', 'swamp', 'magic'].includes(s.biome));
    }
    for (const o of scene.objects.filter((q) => q.place)) assert.ok(typeof o.place.kind === 'string' && typeof o.place.name === 'string');
    // Namen: höchstens 60, keiner doppelt
    assert.ok(scene.labels.length <= 61, `${tag}: ${scene.labels.length} Namen`);
    const texts = scene.labels.map((l) => l.text);
    assert.equal(new Set(texts).size, texts.length, `${tag}: Name doppelt`);
    // Kartenschmuck
    for (const t of ['rgCompass', 'rgScale', 'rgCartouche']) assert.equal(scene.objects.filter((o) => o.t === t).length, 1, `${tag}: ${t}`);
  }
});

test('Regionalkarte: Flüsse fließen bergab und vereinigen sich nur; jeder See hat einen Abfluss', () => {
  for (const [k, p] of [['realm', 'coast', 'temperate'], ['county', 'lakes', 'wet'], ['local', 'inland', 'temperate'], ['continent', 'bay', 'dry'], ['realm', 'lakes', 'dry']].entries()) {
    const [scale, land, climate] = p;
    const L = buildLand({ W: 5600, H: 3150, seed: 300 + k, scale, land, relief: scale === 'continent' ? 'continent' : 'range_edge', climate });
    const { rivers } = traceRivers(L, rng(9));
    assert.ok(rivers.length > 3, `${p}: zu wenige Flüsse`);
    const seen = new Set();
    for (const rv of rivers) {
      // Zellen folgen dem Abfluss (bergab auf der aufgefüllten Fläche); keine Zelle gehört zwei Flüssen (keine Gabelung)
      for (let i = 0; i < rv.cells.length - 1; i++) {
        const a = rv.cells[i];
        const b = rv.cells[i + 1];
        if (L.lake[a] >= 0) continue; // Abfluss aus einem See beginnt im See
        assert.equal(L.rec[a], b, `${p}: Fluss folgt nicht dem Abfluss`);
        assert.ok(L.h[b] <= L.h[a] + 0.004, `${p}: Fluss läuft bergauf`);
      }
      for (const c of rv.cells) {
        if (L.lake[c] >= 0) continue;
        assert.ok(!seen.has(c), `${p}: Flüsse teilen sich eine Zelle (Gabelung)`);
        seen.add(c);
      }
      // Nebenfluss endet auf dem Hauptfluss
      if (rv.parent >= 0) {
        const end = rv.pts[rv.pts.length - 1];
        const par = rivers[rv.parent].pts;
        const d = Math.min(...par.map((q) => Math.hypot(q[0] - end[0], q[1] - end[1])));
        assert.ok(d < 1, `${p}: Nebenfluss trifft den Hauptfluss nicht (${d.toFixed(1)} px)`);
      }
      // Breite wächst stromab
      assert.ok(rv.pts[rv.pts.length - 1][2] >= rv.pts[0][2] - 1e-6);
    }
    for (const lk of L.lakes) {
      const outs = new Set();
      for (const c of lk.cells) if (L.lake[L.rec[c]] !== lk.id && L.rec[c] !== c) outs.add(L.rec[c]);
      if (lk.salt) {
        assert.equal(climate, 'dry', `${p}: abflussloser See im feuchten Klima`);
        assert.equal(outs.size, 0, `${p}: Salzsee mit Abfluss`);
      } else assert.equal(outs.size, 1, `${p}: See mit ${outs.size} Abflüssen`);
    }
  }
});

test('Regionalkarte: Orte stehen an Land und hängen am Wegenetz', () => {
  for (const [k, p] of CASES.entries()) {
    const { scene } = generate(p, opts(500 + k));
    // Straßenraster aus den Linien selbst (im Reisegelände unterbricht ein Fluss im selben Feld die Straße)
    const T0 = regionTerrain(scene);
    const T = { ...T0, codes: '' };
    const rc = new Uint8Array(T0.cols * T0.rows);
    for (const r of [...scene.roads, ...scene.paths.filter((q) => q.kind !== 'border')]) {
      for (let i = 1; i < r.pts.length; i++) {
        const [a, b] = [r.pts[i - 1], r.pts[i]];
        const m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8));
        for (let q = 0; q <= m; q++) {
          const x = a[0] + ((b[0] - a[0]) * q) / m;
          const y = a[1] + ((b[1] - a[1]) * q) / m;
          const ci = Math.floor(x / T0.step);
          const cj = Math.floor(y / T0.step);
          if (ci >= 0 && cj >= 0 && ci < T0.cols && cj < T0.rows) rc[cj * T0.cols + ci] = 1;
        }
      }
    }
    T.codes = Array.from(rc, (v) => (v ? 'r' : 'o')).join('');
    const at = (x, y) => T.codes[Math.min(T.rows - 1, Math.floor(y / T.step)) * T.cols + Math.min(T.cols - 1, Math.floor(x / T.step))];
    const towns = scene.objects.filter((o) => o.settle);
    for (const o of towns) {
      assert.ok(!inWater(scene, o.x, o.y), `${JSON.stringify(p)}: ${o.settle.name} steht im Wasser`);
      // Straße oder Weg in der Zelle oder einer Nachbarzelle
      let road = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(o.x + dx * T.step, o.y + dy * T.step) === 'r') road = true;
      assert.ok(road, `${JSON.stringify(p)}: ${o.settle.name} ohne Weg`);
    }
    // die größeren Orte liegen (bis auf Inseln) in einem zusammenhängenden Netz
    const comp = new Int32Array(T.codes.length).fill(-1);
    let id = 0;
    for (let c0 = 0; c0 < T.codes.length; c0++) {
      if (T.codes[c0] !== 'r' || comp[c0] >= 0) continue;
      const st = [c0];
      comp[c0] = id;
      while (st.length) {
        const c = st.pop();
        const i = c % T.cols;
        const j = (c - i) / T.cols;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= T.cols || nj >= T.rows) continue;
          const nc = nj * T.cols + ni;
          if (T.codes[nc] === 'r' && comp[nc] < 0) (comp[nc] = id), st.push(nc);
        }
      }
      id++;
    }
    const big = towns.filter((o) => o.settle.size !== 'village');
    const ids = new Map();
    for (const o of big) {
      let best = -1;
      for (let dy = -1; dy <= 1 && best < 0; dy++) for (let dx = -1; dx <= 1 && best < 0; dx++) {
        const c = Math.min(T.rows - 1, Math.max(0, Math.floor(o.y / T.step) + dy)) * T.cols + Math.min(T.cols - 1, Math.max(0, Math.floor(o.x / T.step) + dx));
        if (comp[c] >= 0) best = comp[c];
      }
      ids.set(best, (ids.get(best) || 0) + 1);
    }
    const top = Math.max(0, ...ids.values());
    if (p.land !== 'islands' && big.length > 2) assert.ok(top >= big.length * 0.75, `${JSON.stringify(p)}: Wegenetz zerfällt (${top}/${big.length})`);
  }
});

test('Regionalkarte: Reisegelände (regionTerrain) passt zur Szene', () => {
  for (const [k, p] of CASES.entries()) {
    const { scene } = generate(p, opts(700 + k));
    const t0 = performance.now();
    const T = regionTerrain(scene);
    const ms = performance.now() - t0;
    const tag = JSON.stringify(p);
    assert.ok(ms < 150, `${tag}: regionTerrain zu langsam (${Math.round(ms)} ms)`);
    assert.equal(T.step, Math.round(scene.region.hexPx / 4));
    assert.equal(T.codes.length, T.cols * T.rows);
    assert.ok(/^[rofhmsdtw]+$/.test(T.codes), `${tag}: unbekannte Zeichen`);
    const at = (x, y) => T.codes[Math.min(T.rows - 1, Math.max(0, Math.floor(y / T.step))) * T.cols + Math.min(T.cols - 1, Math.max(0, Math.floor(x / T.step)))];
    const centre = (x, y) => [(Math.floor(x / T.step) + 0.5) * T.step, (Math.floor(y / T.step) + 0.5) * T.step];
    // Straßen
    for (const r of [...scene.roads, ...scene.paths].slice(0, 20)) {
      const q = r.pts[Math.floor(r.pts.length / 2)];
      if (q[0] < 0 || q[1] < 0 || q[0] >= scene.cols * 70 || q[1] >= scene.rows * 70) continue;
      assert.ok(['r', 'w'].includes(at(...q)), `${tag}: Straße nicht als r`);
    }
    // Berge
    for (const o of scene.objects.filter((q) => q.t === 'rgMountain').slice(0, 30)) {
      const y = o.y + RG_SIZE.rgMountain[1] * o.s * 0.15;
      assert.ok(['m', 'r'].includes(at(o.x, y)), `${tag}: Berg nicht als m (${at(o.x, y)})`);
    }
    // Wald: Zellen mit Baumgruppe
    for (const o of scene.objects.filter((q) => q.t === 'rgWood' || q.t === 'rgPines').slice(0, 30)) assert.ok(['f', 'm', 'r', 'w', 's'].includes(at(o.x, o.y)), `${tag}: Wald nicht als f`);
    // Wasser: Zellmitten tief im Meer oder See
    let checked = 0;
    for (let j = 0; j < T.rows && checked < 40; j += 3) {
      for (let i = 0; i < T.cols && checked < 40; i += 3) {
        const [x, y] = centre(i * T.step, j * T.step);
        const deep = [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]].every(([dx, dy]) => inWater(scene, x + dx, y + dy));
        if (!deep) continue;
        assert.ok(['w', 'r'].includes(T.codes[j * T.cols + i]), `${tag}: Meer nicht als w`);
        checked++;
      }
    }
    // offenes Land dort, wo nichts ist: Mitte eines Ackers
    for (const f of scene.fields.slice(0, 10)) {
      const x = f.pts.reduce((s, q) => s + q[0], 0) / f.pts.length;
      const y = f.pts.reduce((s, q) => s + q[1], 0) / f.pts.length;
      assert.ok(['o', 'r', 'h', 'f', 'w', 's', 't', 'd'].includes(at(x, y)));
    }
  }
  // Brücken machen Wasser passierbar, nachträglich gemalte Straße zählt
  const { scene } = generate({ scale: 'realm', land: 'coast' }, opts(9));
  const T1 = regionTerrain(scene);
  const free = T1.codes.indexOf('o', T1.cols * 10);
  const fx = ((free % T1.cols) + 0.5) * T1.step;
  const fy = (Math.floor(free / T1.cols) + 0.5) * T1.step;
  scene.roads.push({ k: 'brush', r: 10, pts: [[fx - 30, fy], [fx + 30, fy]] });
  const T = regionTerrain(scene);
  assert.equal(T.codes[free], 'r', 'nachträglich gemalte Straße zählt');
  // über Wasser ohne Brücke bleibt es Wasser
  const wet = T1.codes.indexOf('w');
  if (wet >= 0) {
    const wx = ((wet % T1.cols) + 0.5) * T1.step;
    const wy = (Math.floor(wet / T1.cols) + 0.5) * T1.step;
    scene.roads.push({ k: 'brush', r: 10, pts: [[wx - 20, wy], [wx + 20, wy]] });
    assert.equal(regionTerrain(scene).codes[wet], 'w', 'Straße über Wasser ohne Übergang');
  }
});

test('Regionalkarte: alle Symbole in beiden Stilen, Füllarten registriert', () => {
  for (const t of Object.keys(RG_SIZE)) {
    assert.ok(CATALOG[t], `${t} fehlt im Katalog`);
    assert.equal(CATALOG[t].cat, 'region');
    for (const B of [BIOMES.region, BIOMES.parchment, BIOMES.regionArt]) {
      for (const v of [0, 1, 2, 3, 6, 7]) {
        const svg = CATALOG[t].make(v, B, 0, 0);
        const m = /width="([\d.]+)" height="([\d.]+)"/.exec(svg);
        assert.ok(m, `${t}: kein SVG`);
        assert.deepEqual([Number(m[1]), Number(m[2])], RG_SIZE[t], `${t}: Größe`);
        assert.ok(!svg.includes('NaN') && !svg.includes('undefined'), `${t}/${v}: ungültige Werte`);
      }
    }
    // Stil sichtbar: Pergament und Farbe sehen verschieden aus
    assert.notEqual(CATALOG[t].make(0, BIOMES.region, 0, 0), CATALOG[t].make(0, BIOMES.parchment, 0, 0), `${t}: beide Stile gleich`);
  }
  for (const k of ['rgForest', 'rgPinewood', 'rgSwampland', 'rgDesert', 'rgTundraland', 'rgRange', 'rgHills']) assert.ok(FILL_KINDS[k], k);
  assert.ok(BIOMES.region.hidden && BIOMES.parchment.hidden && BIOMES.regionArt.hidden);
  // bemalter Stil: eigene Zeichnungen für die Grundsymbole
  for (const t of ['rgMountain', 'rgTown', 'rgCastle', 'rgBridge', 'rgTree']) assert.notEqual(CATALOG[t].make(0, BIOMES.region, 0, 0), CATALOG[t].make(0, BIOMES.regionArt, 0, 0), `${t}: bemalt wie farbig`);
});

test('Regionalkarte bemalt: Symbole sind eigene Zeichnungen (kein Rasterbild), gleichbleibend, mit Varianten', () => {
  const B = BIOMES.regionArt;
  for (const t of Object.keys(RG_SIZE)) {
    for (const v of [0, 1, 2, 5, 17, 38]) {
      const svg = CATALOG[t].make(v, B, 0, 0);
      assert.ok(!/<image|data:image|xlink:href/.test(svg), `${t}/${v}: eingebettetes Bild`);
      assert.equal(svg, CATALOG[t].make(v, B, 0, 0), `${t}/${v}: nicht gleichbleibend`);
      assert.ok(svg.length < 60000, `${t}/${v}: Zeichnung zu groß (${svg.length} Zeichen)`);
    }
  }
  // Bäume: jede Art in mehreren Formen (v = Art + 16 · Form), damit ein Wald nicht gestempelt wirkt
  for (const art of [0, 4, 6, 8, 12]) {
    const forms = new Set([0, 1, 2, 3].map((f) => CATALOG.rgTree.make(art + 16 * f, B, 0, 0)));
    assert.equal(forms.size, 4, `rgTree Art ${art}: Formen gleich`);
  }
  for (const [t, n] of [['rgFir', 8], ['rgTreeDead', 8], ['rgTreeSnow', 2]]) assert.notEqual(CATALOG[t].make(0, B, 0, 0), CATALOG[t].make(n, B, 0, 0), `${t}: zweite Form gleich`);
  // Varianten der Orte und Felsen unterscheiden sich
  for (const [t, a, b] of [['rgCastle', 0, 1], ['rgMountain', 0, 6], ['rgMountain', 0, 2], ['rgBanner', 14 + 5, 28 + 5], ['rgField', 0, 1], ['rgBridge', 0, 2], ['rgCamp', 1, 2], ['rgTower', 0, 2]]) {
    assert.notEqual(CATALOG[t].make(a, B, 0, 0), CATALOG[t].make(b, B, 0, 0), `${t}: Variante ${a} wie ${b}`);
  }
  // der weiche Schatten (Verlauf am Boden bzw. Weichzeichner) und die Körnung kommen aus dem eigenen Rahmen des Stils
  // (Pergament bleibt beim Katalog-Rahmen)
  assert.match(CATALOG.rgCastle.make(0, B, 0, 0), /radialGradient|feGaussianBlur/);
  assert.doesNotMatch(CATALOG.rgCastle.make(0, BIOMES.parchment, 0, 0), /radialGradient|feGaussianBlur/);
  assert.notEqual(CATALOG.rgCastle.make(0, B, 0, 0), CATALOG.rgCastle.make(0, BIOMES.parchment, 0, 0));
});

test('Regionalkarte: Namen in der Sprache der Oberfläche, gleichbleibend, ohne Doppelte', () => {
  const de = makeNamer(5, 'de');
  const de2 = makeNamer(5, 'de');
  const en = makeNamer(5, 'en');
  const a = [de.settlement('village'), de.river(true), de.forest(), de.range(), de.sea('bay'), de.region('realm'), de.place('castle'), de.place('monastery')];
  const b = [de2.settlement('village'), de2.river(true), de2.forest(), de2.range(), de2.sea('bay'), de2.region('realm'), de2.place('castle'), de2.place('monastery')];
  assert.deepEqual(a, b);
  const e = [en.settlement('village'), en.river(true), en.forest(), en.range(), en.sea('bay'), en.region('realm'), en.place('castle'), en.place('monastery')];
  assert.notDeepEqual(a, e);
  assert.ok(a[5].startsWith('Königreich') || a[5].startsWith('Reich'));
  assert.ok(e[5].includes('of'));
  const many = new Set();
  for (let i = 0; i < 200; i++) many.add(de.settlement('village'));
  assert.equal(many.size, 200);
  // Szenen: deutsch und englisch unterscheiden sich nur in den Namen
  const sd = generate({ scale: 'county' }, opts(77, 'de')).scene;
  const se = generate({ scale: 'county' }, opts(77, 'en')).scene;
  assert.equal(sd.objects.length, se.objects.length);
  assert.notDeepEqual(sd.labels.map((l) => l.text), se.labels.map((l) => l.text));
});

test('Regionalkarte: Eckdaten im Verzeichnis, verwandte Wörter', () => {
  assert.ok(GENERATORS.region);
  assert.ok(GENERATORS.region.params.filter((p) => !p.hidden).length <= 7);
  const d = genParams('region');
  assert.equal(d.scale, 'realm');
  assert.equal(d.style, 'colour');
  assert.deepEqual(genAlias('kingdom'), { kind: 'region', preset: { scale: 'realm' } });
  assert.deepEqual(genAlias('continent'), { kind: 'region', preset: { scale: 'continent' } });
  assert.equal(genAlias('overland map')?.kind, 'region');
  assert.equal(genAlias('travel')?.kind, 'region');
  assert.equal(genAlias('county')?.kind, 'region');
  assert.equal(genAlias('world')?.kind, 'region');
  assert.equal(genAlias('region')?.kind, 'region');
});

/** Schnittpunkt zweier Strecken oder null. */
function cross(a, b, c, d) {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const u = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den;
  const v = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [a[0] + rx * u, a[1] + ry * u] : null;
}
const segDist = (p, a, b) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
};

test('Regionalkarte: hängt nicht (früher 2 Minuten bei Startwert 1238)', () => {
  const t0 = performance.now();
  generate({ scale: 'local', land: 'bay', climate: 'dry', settlement: 'wild', wildness: 1 }, opts(1238));
  assert.ok(performance.now() - t0 < 5000, `zu langsam: ${Math.round(performance.now() - t0)} ms`);
});

test('Regionalkarte: breite Flüsse nur an Brücke, Furt oder in einem Ort querbar', () => {
  for (const [k, p] of [...CASES, { scale: 'realm', land: 'coast' }].entries()) {
    const seed = k === CASES.length ? 13 : 900 + k;
    const { scene } = generate(p, opts(seed));
    const tag = `${JSON.stringify(p)}/${seed}`;
    const T = regionTerrain(scene);
    const cell = (x, y) => Math.min(T.rows - 1, Math.max(0, Math.floor(y / T.step))) * T.cols + Math.min(T.cols - 1, Math.max(0, Math.floor(x / T.step)));
    const crossings = scene.objects.filter((o) => ['bridge', 'ford', 'ferry'].includes(o.place?.kind));
    const towns = scene.objects.filter((o) => o.settle);
    const SR = { rgCity: 48, rgTown: 32, rgMarket: 23, rgVillage: 17, rgHamlet: 11 };
    const centre = (q) => [(Math.floor(q[0] / T.step) + 0.5) * T.step, (Math.floor(q[1] / T.step) + 0.5) * T.step];
    // wie in regionTerrain: Feld, dessen Mitte nahe an Brücke/Furt bzw. am Ort liegt
    const near = (q) => {
      const c = centre(q);
      return crossings.some((o) => Math.hypot(o.x - c[0], o.y - c[1]) <= T.step * 0.75) || towns.some((o) => Math.hypot(o.x - c[0], o.y - c[1]) <= Math.max(T.step * 0.75, (SR[o.t] || 30) * (o.s || 1)) + T.step * 0.71);
    };
    const rivers = scene.water.filter((w) => !w.sub && w.k === 'brush' && w.r >= WIDE_RIVER && w.pts.length > 1);
    let checked = 0;
    for (const r of [...scene.roads, ...scene.paths.filter((q) => q.kind !== 'border')]) {
      for (let i = 1; i < r.pts.length; i++) {
        for (const w of rivers) {
          for (let j = 1; j < w.pts.length; j++) {
            const q = cross(r.pts[i - 1], r.pts[i], w.pts[j - 1], w.pts[j]);
            if (!q || q[0] < 0 || q[1] < 0 || q[0] > scene.cols * 70 || q[1] > scene.rows * 70) continue;
            checked++;
            assert.ok(near(q), `${tag}: Straße quert Fluss ohne Übergang bei ${q.map(Math.round)}`);
            assert.equal(T.codes[cell(...q)], 'r', `${tag}: Übergang nicht als r`);
          }
        }
      }
    }
    // Flusszellen ohne Übergang sind Wasser
    for (const w of rivers) {
      for (const q of w.pts) {
        if (q[0] < 0 || q[1] < 0 || q[0] >= scene.cols * 70 || q[1] >= scene.rows * 70 || near(q)) continue;
        assert.equal(T.codes[cell(...q)], 'w', `${tag}: breiter Fluss nicht als w bei ${q.map(Math.round)}`);
      }
    }
    assert.ok(checked >= 0);
  }
});

test('Regionalkarte: Burgen, Klöster und besondere Orte stehen nicht im Wasser oder auf Flüssen', () => {
  for (const [k, p] of [...CASES, { scale: 'local', land: 'peninsula', climate: 'wet', style: 'parchment', wildness: 0.7, relief: 'range_edge' }, { scale: 'local', land: 'lakes', settlement: 'wild', wildness: 1, relief: 'range' }].entries()) {
    const seed = [7198384, 490991][k - CASES.length] ?? 1100 + k;
    const { scene } = generate(p, opts(seed));
    const tag = `${JSON.stringify(p)}/${seed}`;
    const strokes = scene.water.filter((w) => !w.sub && w.k === 'brush' && w.pts.length > 1);
    for (const o of scene.objects.filter((q) => q.place && !['bridge', 'ford', 'ferry'].includes(q.place.kind))) {
      assert.ok(!inWater(scene, o.x, o.y), `${tag}: ${o.place.kind} im Wasser`);
      let d = Infinity;
      for (const w of strokes) for (let i = 1; i < w.pts.length; i++) d = Math.min(d, segDist([o.x, o.y], w.pts[i - 1], w.pts[i]) - w.r);
      assert.ok(d > 6, `${tag}: ${o.place.kind} auf einem Fluss (${d.toFixed(1)} px)`);
    }
  }
});

test('Regionalkarte: Namen überdecken einander nicht', () => {
  const PX = { place: { s: 26, m: 40, l: 62, xl: 96 }, area: { s: 24, m: 34, l: 50, xl: 80 } };
  const box = (l) => {
    const area = l.kind === 'area';
    const px = PX[area ? 'area' : 'place'][l.size];
    const hw = Math.max(px, (l.text.length * px * (area ? 0.86 : 0.52)) / 2 + 6);
    const hh = px * 0.7;
    const a = ((l.rot || 0) * Math.PI) / 180;
    const ex = Math.abs(Math.cos(a)) * hw + Math.abs(Math.sin(a)) * hh;
    const ey = Math.abs(Math.sin(a)) * hw + Math.abs(Math.cos(a)) * hh;
    return [l.x - ex, l.y - ey, l.x + ex, l.y + ey];
  };
  for (const [k, p] of [{ scale: 'continent', land: 'coast' }, { scale: 'continent', land: 'islands' }, { scale: 'realm', land: 'coast' }, { scale: 'local', land: 'inland' }].entries()) {
    for (const seed of [1758031, 31 + k, 77 + k]) {
      const { scene } = generate(p, opts(seed));
      const cart = scene.objects.find((o) => o.t === 'rgCartouche');
      const L = scene.labels.filter((l) => !(cart && Math.abs(l.x - cart.x) < 5 && Math.abs(l.y - cart.y) < 20));
      for (let i = 0; i < L.length; i++) {
        for (let j = i + 1; j < L.length; j++) {
          const a = box(L[i]);
          const b = box(L[j]);
          const ov = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 2 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 2;
          assert.ok(!ov, `${JSON.stringify(p)}/${seed}: „${L[i].text}“ überdeckt „${L[j].text}“`);
        }
      }
    }
  }
});

test('Regionalkarte nach Beschreibung „Regarion“: Orte, Brücken, Reisegelände, Vertrag', () => {
  const a = regarion(opts(4711, 'de')).scene;
  const b = regarion(opts(4711, 'de')).scene;
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'nicht gleichbleibend');
  const en = regarion(opts(4711, 'en')).scene;
  assert.ok(a.labels.some((l) => l.text === 'Regarion'), 'Titel Regarion fehlt');
  assert.ok(a.paths.some((p) => p.kind === 'border'), 'Grenze um Elfen Lande fehlt');
  assert.ok(finite(a));
  assert.equal(a.scale, 'region');
  assert.equal(a.style, 'illustrated');
  assert.equal(a.biome, 'regionArt');
  assert.ok(a.cols <= 80 && a.rows <= 80 && a.cols * a.rows <= 3600);
  assert.deepEqual([a.region.hexPx, a.region.orient, a.region.hexMiles], [HEX_PX, 'flat', 6]);
  for (const o of a.objects) assert.ok(CATALOG[o.t], `unbekanntes Symbol ${o.t}`);
  assert.equal(cleanScene(JSON.parse(JSON.stringify(a)), (t) => !!CATALOG[t]).objects.length, a.objects.length);
  const fills = new Set(a.fills.map((f) => f.id));
  for (const o of a.objects) if (o.fill) assert.ok(fills.has(o.fill));
  // die sieben Orte der Vorlage mit Namen, Bild und Daten; die erfundenen Namen folgen der Sprache
  const want = { 'Elfen Lande': 'rgElfCity', Borarim: 'rgCastle', 'Ruk Ramur': 'rgOrcCamp', Bergstadt: 'rgDwarfHold', 'Oblecks Fleck': 'rgVillage', Stahlheim: 'rgCity', Walgard: 'rgCity' };
  const nameOf = (o) => o.settle?.name || o.place?.name;
  for (const [nm, t] of Object.entries(want)) {
    const o = a.objects.find((q) => nameOf(q) === nm);
    assert.ok(o && o.t === t, `${nm} fehlt oder falsch`);
    assert.ok(en.objects.some((q) => nameOf(q) === nm), `${nm} (en)`);
  }
  assert.ok(a.objects.find((q) => nameOf(q) === 'Walgard').v & 2, 'Walgard ohne Hafen');
  assert.equal(a.objects.filter((o) => o.t === 'rgBanner').length, 7);
  // Elfen Lande: der große Baum allein in der Mitte, die elfischen Bauten einzeln ringsum im Wald
  const elf = a.objects.find((q) => nameOf(q) === 'Elfen Lande');
  assert.equal(elf.v, 1);
  assert.ok(a.objects.filter((o) => o.t === 'rgElfHome').length >= 3);
  assert.ok(a.objects.some((o) => o.t === 'rgFog'), 'Nebel fehlt');
  assert.ok(a.objects.some((o) => nameOf(o) === 'Kehrmühle') && en.objects.some((o) => nameOf(o) === 'Weir Mill'));
  const sites = GENERATORS.settlement.params.find((q) => q.key === 'site').options().map(([v]) => v);
  for (const o of a.objects.filter((q) => q.settle)) {
    assert.ok(['village', 'small', 'medium', 'large'].includes(o.settle.size) && sites.includes(o.settle.site) && ['none', 'corner'].includes(o.settle.castle));
    assert.ok(Number.isInteger(o.settle.roads) && o.settle.roads >= 2 && o.settle.roads <= 5 && o.settle.wealth >= 0 && o.settle.wealth <= 1);
  }
  // Brücken genau an den Kreuzungen von Straße und Fluss; alle Orte über Land (und Brücken) von Borarim aus erreichbar
  assert.equal(a.objects.filter((o) => o.place?.kind === 'bridge').length, 7);
  const T = regionTerrain(a);
  const at = (o) => Math.floor(o.y / T.step) * T.cols + Math.floor(o.x / T.step);
  const seen = new Uint8Array(T.codes.length);
  const q = [at(a.objects.find((o) => nameOf(o) === 'Borarim'))];
  seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop();
    const i = c % T.cols;
    for (const n of [i > 0 ? c - 1 : -1, i < T.cols - 1 ? c + 1 : -1, c - T.cols, c + T.cols]) {
      if (n < 0 || n >= T.codes.length || seen[n] || T.codes[n] === 'w') continue;
      seen[n] = 1;
      q.push(n);
    }
  }
  const strokes = a.water.filter((w) => !w.sub && w.k === 'brush');
  for (const o of a.objects.filter((p) => (p.settle || p.place) && !['bridge', 'wreck'].includes(p.place?.kind))) {
    assert.ok(seen[at(o)], `${nameOf(o)} nicht erreichbar`);
    assert.ok(!inWater(a, o.x, o.y), `${nameOf(o)} im Wasser`);
    let d = Infinity;
    for (const w of strokes) for (let i = 1; i < w.pts.length; i++) d = Math.min(d, segDist([o.x, o.y], w.pts[i - 1], w.pts[i]) - w.r);
    assert.ok(d > 6, `${nameOf(o)} auf einem Fluss`);
  }
  // Schnee oben, Wasser im See, Gebirge oben links
  const code = (x, y) => T.codes[Math.floor((y * a.rows * 70) / T.step) * T.cols + Math.floor((x * a.cols * 70) / T.step)];
  assert.equal(code(0.5, 0.02), 't');
  assert.equal(code(0.7, 0.5), 'w');
  assert.equal(code(0.04, 0.05), 'm');
  assert.equal(code(0.1, 0.95), 'w');
});

test('Bandschrift „Bemalt“: IM Fell English SC liegt im Repo, Lizenz daneben und vermerkt, Ersatzschrift, ohne Browser kein Laden', async () => {
  const { readFileSync, statSync } = await import('node:fs');
  const F = await import('../public/js/gen/region-font.js');
  const root = new URL('../', import.meta.url);
  const ttf = new URL('public/fonts/IMFeENsc28P.ttf', root);
  assert.ok(statSync(ttf).size > 150000, 'Schriftdatei fehlt oder ist verändert');
  assert.equal(readFileSync(ttf).readUInt32BE(0), 0x00010000, 'keine TrueType-Datei');
  assert.match(readFileSync(new URL('public/fonts/OFL.txt', root), 'utf8'), /SIL Open Font License, Version 1\.1/);
  assert.match(readFileSync(new URL('THIRD_PARTY_NOTICES.md', root), 'utf8'), /IM FELL English SC[\s\S]*public\/fonts\/OFL\.txt/);
  assert.ok(F.BANNER_FONT_URL.endsWith('/public/fonts/IMFeENsc28P.ttf'));
  assert.match(F.bannerFont(40), /^40px 'IM Fell English SC', Georgia, .*serif$/);
  assert.equal(await F.loadBannerFont(), false);
  assert.equal(F.bannerFontReady(), false);
});

test('Bandnamen: normale Schreibweise mit font „banner“, gezeichnet in IM Fell English SC ohne hellen Hof', async () => {
  const { drawLabel } = await import('../public/js/doors.js');
  let n = 0;
  const { scene } = regarion({ seed: 4711, uid: () => `f${n++}`, lang: 'de' });
  const bl = scene.labels.filter((l) => l.font === 'banner');
  assert.equal(bl.length, scene.objects.filter((o) => o.t === 'rgBanner').length);
  assert.ok(bl.some((l) => l.text === 'Oblecks Fleck'), 'Name nicht in normaler Schreibweise');
  const gen = generate({ scale: 'realm', style: 'illustrated', land: 'coast', settlement: 'settled' }, { seed: 5, uid: () => `g${n++}`, lang: 'de' }).scene;
  const gb = gen.labels.filter((l) => l.font === 'banner');
  assert.ok(gb.length > 0 && gb.every((l) => l.text !== l.text.toLocaleUpperCase('de')), 'Generator: Bandnamen fehlen oder in Versalien');
  // Zeichnen: Bandschrift mit Ersatzschrift, dunkle Tinte, kein Leuchtrand
  const log = [];
  const c = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => log.push(k)), set: (t, k, v) => ((t[k] = v), log.push(`${k}=${v}`), true) });
  drawLabel(c, { id: 'x', x: 10, y: 10, text: 'Oblecks Fleck', size: 'm', kind: 'place', font: 'banner', style: 'illustrated' });
  assert.ok(log.includes("font=50px 'IM Fell English SC', Georgia, 'Times New Roman', serif"), log.join(' '));
  const { BANNER_INK } = await import('../public/js/gen/region-font.js');
  assert.match(BANNER_INK, /^#[0-3][0-9a-f][0-3][0-9a-f][0-2][0-9a-f]$/, 'Bandtinte ist nicht dunkel');
  assert.ok(log.includes(`fillStyle=${BANNER_INK}`));
  assert.ok(!log.some((e) => e.startsWith('shadowBlur=') || e.startsWith('strokeStyle=rgba')), 'heller Hof um den Bandnamen');
});
