// Kartenbauer: Generator „Begegnung im Freien“ (gen/outdoor.js) – gültige, gleichbleibende Szenen für alle Arten und
// Größen, verbundene Ausgänge am Rand, Deckung in Reichweite, genug freie Fläche, keine ungültigen Zahlen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/gen/outdoor.js';
import { CELL, cleanScene } from '../public/js/mb-geom.js';

// Zeichengrößen (px bei s = 1) der verwendeten Katalogteile – Ersatz für o.size im Browser
const SIZES = {
  tree: [200, 200], bush: [90, 90], rock: [90, 90], boulders: [160, 130], stump: [64, 64], fallenLog: [170, 50], deadTree: [200, 200], reeds: [90, 96],
  lilypads: [124, 108], puddle: [130, 100], flowers: [120, 100], fern: [64, 64], thornBush: [120, 100], mossPatch: [120, 90], pebbles: [80, 60],
  leafPile: [100, 80], deadwood: [130, 92], roots: [160, 160], steppingStones: [200, 68], bridge: [120, 284], stoneBridge: [130, 290], tent: [150, 194],
  bedroll: [60, 124], campfire: [80, 80], cookfire: [80, 80], logs: [110, 62], crate: [60, 60], barrel: [58, 58], sack: [52, 46], crateStack: [120, 110],
  wagon: [110, 210], cart: [120, 190], barricade: [160, 56], shrine: [70, 84], runestone: [64, 78], menhir: [64, 64], ruinWall: [170, 80],
  ruinCorner: [170, 150], ruinArch: [230, 104], fallenStatue: [250, 120], pillarBroken: [120, 84], rubble: [110, 90], signpost: [80, 44], lantern: [34, 34],
  torch: [54, 54], banner: [100, 44], weaponRack: [150, 44], trough: [130, 50], statue: [84, 84], chest: [66, 46], fairyRing: [120, 120], pit: [130, 130],
  // neue Teile (gen/assets-outdoor.js)
  fallenTree: [460, 170], reedBed: [190, 140], undergrowth: [170, 140], tallGrass: [90, 80], scree: [220, 170], sinkhole: [150, 130], mushrooms: [80, 70],
  fordShallows: [240, 200], waterfall: [150, 260], wisps: [120, 100], logPile: [200, 130], tentRound: [170, 170], leanTo: [160, 130], horse: [70, 168],
  picketLine: [300, 40], wagonWreck: [260, 170], wagonWheel: [80, 80], boardwalk: [80, 212], cairn: [84, 84], offerings: [110, 80], logBarricade: [240, 92],
  firePit: [80, 80], arrows: [80, 70], lookout: [150, 152],
};
const NEW = new Set(['fallenTree', 'reedBed', 'undergrowth', 'tallGrass', 'scree', 'sinkhole', 'mushrooms', 'fordShallows', 'waterfall', 'wisps', 'logPile', 'tentRound', 'leanTo', 'horse', 'picketLine', 'wagonWreck', 'wagonWheel', 'boardwalk', 'cairn', 'offerings', 'logBarricade', 'firePit', 'arrows', 'lookout']);
const opts = (seed, known = (t) => !!SIZES[t]) => {
  let n = 0;
  return { seed, uid: () => `t${n++}`, size: (t) => SIZES[t] || [60, 60], known };
};
const ARCHS = ['clearing', 'road_ambush', 'river_crossing', 'camp', 'swamp', 'mountain_pass'];
const finite = (s) => !/"(x|y|r|s|rot|cx|cy)":(null|NaN)/.test(JSON.stringify(s)) && !JSON.stringify(s).includes('NaN');
const COVER = new Set(['tree', 'deadTree', 'rock', 'boulders', 'stump', 'fallenLog', 'fallenTree', 'bush', 'thornBush', 'undergrowth', 'reedBed', 'reeds', 'tent', 'tentRound', 'leanTo', 'wagon', 'cart', 'wagonWreck', 'crate', 'barrel', 'crateStack', 'logPile', 'logs', 'ruinWall', 'ruinCorner', 'ruinArch', 'pillarBroken', 'cairn', 'shrine', 'statue', 'runestone', 'menhir', 'logBarricade', 'barricade', 'lookout', 'horse', 'chest', 'scree', 'sinkhole', 'waterfall']);

/** Grobe, unabhängige Prüfung: Anteil der Felder mit einem deckenden Gegenstand oder einer Felskante in ≤ 3.5 Feldern. */
function coverShare(scene) {
  const hard = scene.objects.filter((o) => COVER.has(o.t) && (o.t !== 'rock' || o.s >= 0.45));
  const edges = [];
  for (const h of scene.high) if (!h.sub) for (const p of h.pts) edges.push(p);
  let near = 0;
  let all = 0;
  for (let j = 0; j < scene.rows; j += 2) {
    for (let i = 0; i < scene.cols; i += 2) {
      const x = (i + 0.5) * CELL;
      const y = (j + 0.5) * CELL;
      all++;
      if (hard.some((o) => Math.hypot(o.x - x, o.y - y) <= 3.5 * CELL) || scene.high.some((h) => !h.sub && h.pts.some((p) => Math.abs(Math.hypot(p[0] - x, p[1] - y) - h.r) < 2 * CELL))) near++;
    }
  }
  return near / all;
}

test('Begegnung im Freien: jede Art in jeder Größe ergibt eine gültige Karte', () => {
  for (const archetype of ARCHS) {
    for (const size of ['S', 'M', 'L']) {
      if (size === 'L' && !['clearing', 'river_crossing'].includes(archetype)) continue;
      const seed = 11 + ARCHS.indexOf(archetype) * 7 + size.charCodeAt(0);
      const { scene, report } = generate({ archetype, size, biome: 'meadow', time: 'day', set_pieces: [] }, opts(seed));
      const tag = `${archetype}/${size}`;
      assert.ok(finite(scene), `${tag}: ungültige Zahlen`);
      const [lo, hi] = { S: [20, 26], M: [28, 36], L: [38, 46] }[size];
      assert.ok(Math.max(scene.cols, scene.rows) >= lo && Math.max(scene.cols, scene.rows) <= hi, `${tag}: Kartengröße ${scene.cols}×${scene.rows}`);
      assert.ok(scene.cols * scene.rows <= 3600);
      // alle Gegenstände in der Karte, mit Größe und Drehung
      for (const o of scene.objects) {
        assert.ok(o.x >= 0 && o.y >= 0 && o.x <= scene.cols * CELL && o.y <= scene.rows * CELL, `${tag}: ${o.t} außerhalb (${o.x}, ${o.y})`);
        assert.ok(o.s > 0 && o.s < 4 && o.rot >= 0 && o.rot < 360, `${tag}: ${o.t} Größe/Drehung`);
        assert.ok(SIZES[o.t], `${tag}: unbekannter Gegenstand ${o.t}`);
      }
      assert.ok(scene.objects.length > 40, `${tag}: zu leer (${scene.objects.length})`);
      // Wege, Ausgänge, Zusammenhang (vom Generator geprüft, hier nur die Ergebnisse)
      assert.ok(scene.paths.length >= 1, `${tag}: kein Weg`);
      assert.ok(report.exits >= 2, `${tag}: nur ${report.exits} Ausgänge`);
      assert.ok(report.wayOk >= Math.min(2, report.wayEnds), `${tag}: Wegenden nicht verbunden (${report.wayOk}/${report.wayEnds})`);
      assert.ok(report.cover >= 0.85, `${tag}: Deckung ${report.cover.toFixed(2)}`);
      assert.ok(report.open >= report.oLo - 0.03 && report.open <= report.oHi + 0.03, `${tag}: freie Fläche ${report.open.toFixed(2)}`);
      // unabhängige grobe Prüfung der Deckung
      assert.ok(coverShare(scene) >= 0.8, `${tag}: grobe Deckung ${coverShare(scene).toFixed(2)}`);
      // übersteht das Prüfen beim Laden
      assert.equal(cleanScene(JSON.parse(JSON.stringify(scene))).objects.length, scene.objects.length);
    }
  }
});

test('Begegnung im Freien: gleicher Startwert ergibt dieselbe Karte, anderer eine andere', () => {
  for (const archetype of ['river_crossing', 'camp']) {
    const p = { archetype, size: 'S', biome: 'shire', time: 'evening', set_pieces: ['shrine'] };
    const a = generate(p, opts(42)).scene;
    const b = generate(p, opts(42)).scene;
    const c = generate(p, opts(43)).scene;
    assert.equal(JSON.stringify(a), JSON.stringify(b), `${archetype}: nicht gleichbleibend`);
    assert.notEqual(JSON.stringify(a), JSON.stringify(c), `${archetype}: Startwert wirkt nicht`);
  }
});

test('Begegnung im Freien: Arten haben ihre Kennzeichen', () => {
  const has = (s, t) => s.objects.some((o) => o.t === t);
  const camp = generate({ archetype: 'camp', size: 'M', time: 'night' }, opts(5)).scene;
  assert.ok(camp.objects.filter((o) => ['tent', 'tentRound', 'leanTo'].includes(o.t)).length >= 2, 'Lager: Zelte');
  assert.ok(has(camp, 'campfire') && camp.dirt.length >= 1, 'Lager: Feuer und Boden');
  const river = generate({ archetype: 'river_crossing', size: 'M' }, opts(6)).scene;
  assert.ok(river.water.length >= 5 && has(river, 'bridge') && has(river, 'fordShallows'), 'Fluss: Wasser, Brücke, Furt');
  const rs = new Set(river.water.map((w) => Math.round(w.r)));
  assert.ok(rs.size >= 3, 'Fluss: wechselnde Breite');
  const swamp = generate({ archetype: 'swamp', size: 'M', biome: 'swamp', time: 'night' }, opts(7)).scene;
  assert.ok(has(swamp, 'boardwalk') && swamp.water.length > 10, 'Sumpf: Bohlenweg und Wasser');
  const pass = generate({ archetype: 'mountain_pass', size: 'M' }, opts(8)).scene;
  assert.ok(new Set(pass.high.map((h) => h.lvl)).size >= 2, 'Pass: mehrere Höhenstufen');
  const amb = generate({ archetype: 'road_ambush', size: 'M' }, opts(9)).scene;
  assert.ok(amb.paths.some((p) => p.r >= 50) && amb.high.length > 0, 'Hinterhalt: Straße und Höhenzug');
  assert.ok(has(amb, 'fallenTree') || has(amb, 'wagonWreck'), 'Hinterhalt: Sperre auf der Straße');
});

test('Begegnung im Freien: Umgebungen, Tageszeiten und Glanzstücke laufen durch', () => {
  const biomes = ['meadow', 'shire', 'desert', 'tundra', 'swamp', 'magic'];
  const sets = [['landmark_tree', 'ruin_fragment'], ['shrine', 'barricade'], ['waterfall', 'wagon_wreck'], ['waterfall'], ['wagon_wreck', 'shrine', 'landmark_tree'], ['barricade']];
  biomes.forEach((biome, i) => {
    const archetype = ARCHS[(i * 5) % ARCHS.length];
    const time = ['day', 'evening', 'night'][i % 3];
    const { scene, report } = generate({ archetype, size: 'S', biome, time, set_pieces: sets[i] }, opts(100 + i));
    assert.ok(finite(scene), `${biome}: ungültige Zahlen`);
    assert.equal(scene.biome, biome);
    assert.ok(report.exits >= 2, `${biome}/${archetype}: Ausgänge`);
  });
  // Wasserfall braucht eine Felsstufe: entsteht auch auf flacher Karte
  const wf = generate({ archetype: 'clearing', size: 'S', set_pieces: ['waterfall'] }, opts(77)).scene;
  assert.ok(wf.objects.some((o) => o.t === 'waterfall') && wf.high.length > 0, 'Wasserfall mit Felsstufe');
  const wr = generate({ archetype: 'road_ambush', size: 'S', set_pieces: ['wagon_wreck', 'barricade'] }, opts(78)).scene;
  assert.ok(wr.objects.some((o) => o.t === 'wagonWreck') && wr.objects.some((o) => o.t === 'logBarricade'), 'Wagenwrack und Barrikade');
  // Abends brennt Licht im Lager
  const eve = generate({ archetype: 'camp', size: 'S', time: 'evening' }, opts(79)).scene;
  assert.ok(eve.objects.some((o) => ['campfire', 'torch', 'lantern'].includes(o.t)));
});

test('Begegnung im Freien: ohne die neuen Katalogteile wird Ersatz genommen', () => {
  const known = (t) => !!SIZES[t] && !NEW.has(t);
  for (const archetype of ARCHS) {
    const { scene, report } = generate({ archetype, size: 'S', set_pieces: ['wagon_wreck', 'barricade', 'waterfall'] }, opts(200, known));
    assert.ok(scene.objects.every((o) => known(o.t)), `${archetype}: unbekannter Gegenstand ${scene.objects.find((o) => !known(o.t))?.t}`);
    assert.ok(report.exits >= 2, `${archetype}: Ausgänge`);
  }
});

// --- Friedhof, Heerlager, Belagerungslager, Arena (gen/outdoor-graveyard.js, outdoor-camps.js, outdoor-arena.js) ---------
// Zeichengrößen hier aus dem Katalog selbst (wie sprite() im Browser) – die Arten nutzen viele Stücke.
import { CATALOG, BIOMES } from '../public/js/mb-assets.js';
const catSizes = new Map();
const catSize = (t) => {
  if (!catSizes.has(t)) {
    const d = CATALOG[t];
    if (!d) catSizes.set(t, [60, 60]);
    else if (d.size) catSizes.set(t, [d.size, d.size]);
    else {
      const m = /width="([\d.]+)" height="([\d.]+)"/.exec(d.make(0, BIOMES.meadow, 0, 0));
      catSizes.set(t, m ? [Number(m[1]), Number(m[2])] : [60, 60]);
    }
  }
  return catSizes.get(t);
};
const catOpts = (seed, known = (t) => !!CATALOG[t]) => {
  let n = 0;
  return { seed, uid: () => `w${n++}`, size: catSize, known };
};
const WORKS = ['graveyard', 'army_camp', 'siege_camp', 'arena'];
const count = (s, ...ts) => s.objects.filter((o) => ts.includes(o.t)).length;

/** Gemeinsame Prüfungen: gültige Zahlen, Größe, Gegenstände im Katalog und in der Karte, Ausgänge, Deckung, Räume erreichbar. */
function checkWorks(scene, report, tag) {
  assert.ok(finite(scene), `${tag}: ungültige Zahlen`);
  assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${tag}: Größe ${scene.cols}×${scene.rows}`);
  for (const o of scene.objects) {
    assert.ok(CATALOG[o.t], `${tag}: unbekannter Gegenstand ${o.t}`);
    assert.ok(o.x >= 0 && o.y >= 0 && o.x <= scene.cols * CELL && o.y <= scene.rows * CELL, `${tag}: ${o.t} außerhalb`);
    assert.ok(o.s > 0 && o.s < 4 && o.rot >= 0 && o.rot < 360, `${tag}: ${o.t} Größe/Drehung`);
  }
  for (const r of scene.rooms) assert.ok(r.w > 0 && r.h > 0 && r.x % 35 === 0 && r.y % 35 === 0, `${tag}: Raum nicht auf halben Feldern`);
  for (const op of scene.openings) assert.ok(['door', 'gate', 'gap', 'window', 'secret'].includes(op.k) && op.a >= -1.58 && op.a <= 1.58, `${tag}: Öffnung ${JSON.stringify(op)}`);
  assert.ok(report.exits >= 2, `${tag}: nur ${report.exits} Ausgänge`);
  assert.ok(report.wayOk >= Math.min(2, report.wayEnds), `${tag}: Wegenden nicht verbunden`);
  assert.ok(report.cover >= 0.85, `${tag}: Deckung ${report.cover.toFixed(2)}`);
  assert.ok(report.open >= report.oLo - 0.03 && report.open <= report.oHi + 0.03, `${tag}: freie Fläche ${report.open.toFixed(2)}`);
  assert.equal(report.roomsOk, report.roomsN, `${tag}: ${report.roomsN - report.roomsOk} Räume nicht erreichbar`);
  assert.equal(cleanScene(JSON.parse(JSON.stringify(scene)), (t) => !!CATALOG[t]).objects.length, scene.objects.length, `${tag}: Gegenstände gehen beim Laden verloren`);
}

test('Friedhof, Lager, Arena: jede Art in jeder Größe ergibt eine gültige, spielbare Karte', () => {
  for (const archetype of WORKS) {
    for (const size of ['S', 'M', 'L']) {
      const seed = 31 + WORKS.indexOf(archetype) * 5 + size.charCodeAt(0);
      const t0 = Date.now();
      const { scene, report } = generate({ archetype, size, biome: 'meadow', time: 'day', set_pieces: [] }, catOpts(seed));
      const tag = `${archetype}/${size}`;
      checkWorks(scene, report, tag);
      assert.ok(Date.now() - t0 < 2500, `${tag}: zu langsam (${Date.now() - t0} ms)`);
      assert.ok(scene.objects.length > 60, `${tag}: zu leer (${scene.objects.length})`);
      // Höhenstufen auf jeder Karte (Kirchhof, Graben und Wall, Ränge)
      if (archetype !== 'graveyard') assert.ok(scene.high.length > 0, `${tag}: keine Höhenstufen`);
    }
  }
});

test('Friedhof, Lager, Arena: gleicher Startwert ergibt dieselbe Karte, anderer eine andere', () => {
  for (const archetype of WORKS) {
    const p = { archetype, size: 'S', biome: 'shire', time: 'evening', set_pieces: [] };
    const a = JSON.stringify(generate(p, catOpts(42)).scene);
    assert.equal(a, JSON.stringify(generate(p, catOpts(42)).scene), `${archetype}: nicht gleichbleibend`);
    assert.notEqual(a, JSON.stringify(generate(p, catOpts(43)).scene), `${archetype}: Startwert wirkt nicht`);
  }
});

test('Friedhof: Kirche mit Türen, Gräber Ost–West in Reihen, Mauer mit Tor, Glanzstücke', () => {
  for (const [size, seed] of [['S', 1], ['M', 2], ['L', 3]]) {
    const { scene, report } = generate({ archetype: 'graveyard', size, time: 'night', set_pieces: ['mausoleum', 'open_graves', 'ossuary'] }, catOpts(seed));
    const tag = `Friedhof/${size}`;
    checkWorks(scene, report, tag);
    const graves = scene.objects.filter((o) => ['graveMound', 'gravestone', 'tableTomb', 'mortsafe'].includes(o.t));
    assert.ok(graves.length >= [15, 40, 60][['S', 'M', 'L'].indexOf(size)], `${tag}: nur ${graves.length} Gräber`);
    // Ost–West: Längsachse waagerecht (Drehung 270° ± Abweichung der Reihe), Kopf im Westen
    for (const g of graves) assert.ok(Math.abs(((g.rot - 270 + 540) % 360) - 180) <= 16, `${tag}: Grab nicht Ost–West (${g.rot}°)`);
    assert.ok(scene.rooms.length >= 3 && scene.openings.some((o) => o.k === 'gate' || o.k === 'door'), `${tag}: Kirche ohne Räume oder Türen`);
    assert.ok(scene.openings.some((o) => o.k === 'window'), `${tag}: Kirche ohne Fenster`);
    assert.ok(count(scene, 'altar') === 1 && count(scene, 'pew') >= 4, `${tag}: Kirche ohne Altar und Bänke`);
    assert.ok(count(scene, 'lychgate') === 1 && count(scene, 'lowWall') >= 12, `${tag}: Tor oder Mauer fehlt`);
    assert.ok(count(scene, 'stairsDown') === 1, `${tag}: Gruftabgang fehlt`);
    assert.ok(count(scene, 'openGrave') >= 2 && count(scene, 'gravediggerHut') === 1, `${tag}: offene Gräber oder Hütte fehlen`);
    if (size !== 'S') assert.ok(count(scene, 'yew') >= 1, `${tag}: keine Eibe`);
    assert.ok(count(scene, 'lantern') >= 2, `${tag}: nachts kein Licht`);
    if (size === 'L') assert.ok(count(scene, 'mausoleum') >= 2, `${tag}: keine Grüfte an den Alleen`);
  }
});

test('Heerlager: Graben, Wall mit Palisade und Tor, Zeltreihen, Feldherrenzelt; Belagerungslager: Mauer, Front, Maschinen', () => {
  for (const [size, seed] of [['S', 4], ['M', 5], ['L', 6]]) {
    const { scene, report } = generate({ archetype: 'army_camp', size, set_pieces: ['watchtower', 'stake_field', 'command_tent'] }, catOpts(seed));
    const tag = `Heerlager/${size}`;
    checkWorks(scene, report, tag);
    const lv = new Set(scene.high.map((h) => h.lvl));
    assert.ok(lv.has(1) && lv.has(2), `${tag}: Graben (Stufe 1 ringsum) und Wall (Stufe 2) fehlen`);
    assert.ok(scene.walls.filter((q) => q.kind === 'palisade').length >= 6 && scene.openings.some((o) => o.k === 'gate'), `${tag}: Palisade mit Tor fehlt`);
    assert.ok(count(scene, 'tentSquare') >= (size === 'S' ? 6 : 12), `${tag}: nur ${count(scene, 'tentSquare')} Zelte`);
    assert.ok(count(scene, 'lookout') >= 2, `${tag}: Tortürme fehlen`);
    assert.ok(count(scene, 'chevalDeFrise') >= 3, `${tag}: Pfahlfeld fehlt`);
    if (size !== 'S') assert.ok(count(scene, 'commandTent') === 1 && count(scene, 'standards') === 1, `${tag}: Feldherrenzelt fehlt`);
  }
  for (const [size, seed] of [['S', 7], ['M', 8], ['L', 9]]) {
    const { scene, report } = generate({ archetype: 'siege_camp', size, time: 'evening', set_pieces: ['siege_engines', 'horse_lines'] }, catOpts(seed));
    const tag = `Belagerung/${size}`;
    checkWorks(scene, report, tag);
    if (size !== 'S') assert.ok(scene.walls.filter((q) => q.kind === 'rampart').length >= 2 && scene.openings.some((o) => o.k === 'gate'), `${tag}: belagerte Mauer mit Tor fehlt`);
    assert.ok(count(scene, 'chevalDeFrise') >= 4 && count(scene, 'mantlet') >= 3, `${tag}: Front fehlt`);
    assert.ok(count(scene, 'ballista', 'trebuchet') >= 1, `${tag}: keine Maschine`);
    assert.ok(count(scene, 'pavilion') >= 2 && count(scene, 'commandTent') === 1, `${tag}: Haufen oder Feldherrnzelt fehlen`);
    assert.ok(count(scene, 'horse') >= 4 && count(scene, 'wagon', 'cart') >= 3, `${tag}: Pferde oder Wagenpark fehlen`);
    if (size === 'L') assert.ok(count(scene, 'trebuchet') >= 1, `${tag}: kein Tribok`);
  }
});

test('Arena: Sandboden, Ränge auf Stufe 2 und 3, Tore mit Gängen und Zellen, Hindernisse symmetrisch; Kampfgrube im Hof', () => {
  for (const [size, seed] of [['M', 10], ['L', 11]]) {
    const { scene, report } = generate({ archetype: 'arena', size, biome: 'desert', time: 'night', set_pieces: ['hypogeum', 'beast_cages', 'water_channel'] }, catOpts(seed));
    const tag = `Arena/${size}`;
    checkWorks(scene, report, tag);
    const lv = new Set(scene.high.map((h) => h.lvl));
    assert.ok(lv.has(1) && lv.has(2) && lv.has(3), `${tag}: Ränge (Stufe 2, 3) fehlen`);
    assert.ok(count(scene, 'seatRows') >= 40, `${tag}: nur ${count(scene, 'seatRows')} Sitzstufen`);
    assert.ok(scene.rooms.length >= 8 && scene.openings.filter((o) => o.k === 'gate').length >= 4, `${tag}: Torbauten fehlen`);
    assert.ok(count(scene, 'portcullis') === 2 && count(scene, 'imperialBox') === 1, `${tag}: Fallgitter oder Ehrenloge fehlen`);
    assert.ok(count(scene, 'beastCage') >= 2 && count(scene, 'liftTrapdoor') >= 2, `${tag}: Käfige oder Falltüren fehlen`);
    assert.ok(scene.lowers?.length === 1 && scene.lowers[0].rooms.length >= 4, `${tag}: Untergeschoss fehlt`);
    assert.ok(scene.water.length >= 1 && count(scene, 'bridge') >= 2, `${tag}: Wassergraben mit Brücken fehlt`);
    // Hindernisse auf dem Sand spiegelbildlich zur kleinen Achse
    // (niedrige Mauern auf dem Sand sind länger als die Stücke der Brüstung)
    const floorObs = scene.objects.filter((o) => ['rnColumn', 'pillar', 'pit', 'rnColumnStump', 'liftTrapdoor'].includes(o.t) || (o.t === 'lowWall' && o.s >= 1.4));
    const xs = floorObs.map((o) => o.x);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    for (const o of floorObs) assert.ok(floorObs.some((q) => q.t === o.t && Math.abs(q.x - (2 * mid - o.x)) < 4 && Math.abs(q.y - o.y) < 4), `${tag}: ${o.t} ohne Gegenstück`);
  }
  const { scene, report } = generate({ archetype: 'arena', size: 'S', time: 'evening' }, catOpts(12));
  checkWorks(scene, report, 'Kampfgrube');
  assert.ok(count(scene, 'fence') >= 8 && count(scene, 'bench') >= 6, 'Kampfgrube: Geländer und Bänke fehlen');
  assert.ok(scene.walls.filter((q) => q.kind === 'palisade').length >= 8 && scene.openings.some((o) => o.k === 'gate'), 'Kampfgrube: Hof ohne Palisade und Tor');
  assert.ok(count(scene, 'tableSquare') === 1 && count(scene, 'beastCage') >= 1, 'Kampfgrube: Wetttisch oder Käfig fehlt');
});

test('Friedhof, Lager, Arena: ohne die neuen Katalogteile wird Ersatz genommen', () => {
  const mine = new Set(['graveMound', 'tableTomb', 'openGrave', 'mortsafe', 'mausoleum', 'lychgate', 'yew', 'charnelHouse', 'watchHouse', 'gravediggerHut', 'calvary', 'stile', 'lowWall', 'tentSquare', 'pavilion', 'commandTent', 'standards', 'trebuchet', 'mantlet', 'chevalDeFrise', 'stakePit', 'ammoPile', 'latrine', 'seatRows', 'imperialBox', 'beastCage', 'liftTrapdoor']);
  const known = (t) => !!CATALOG[t] && !mine.has(t);
  for (const archetype of WORKS) {
    const { scene, report } = generate({ archetype, size: 'M', set_pieces: [] }, catOpts(300, known));
    assert.ok(scene.objects.every((o) => known(o.t)), `${archetype}: unbekannter Gegenstand ${scene.objects.find((o) => !known(o.t))?.t}`);
    assert.ok(report.exits >= 2, `${archetype}: Ausgänge`);
  }
});

test('Gleicher Startwert ergibt auf jedem Gerät dieselbe Karte (keine Zeitgrenze, auch bei langsamer Uhr)', () => {
  const realPerf = globalThis.performance;
  const realNow = Date.now;
  const cases = [['graveyard', 'M', ['mausoleum']], ['army_camp', 'S', ['barricade']], ['siege_camp', 'M', []], ['arena', 'L', ['hypogeum']], ['clearing', 'M', []], ['camp', 'S', ['barricade']]];
  for (const [archetype, size, set_pieces] of cases) {
    const p = { archetype, size, biome: 'meadow', time: 'day', set_pieces };
    const fast = JSON.stringify(generate(p, catOpts(77)).scene);
    // langsames Gerät: jede Zeitabfrage springt zwei Sekunden weiter
    let t = 0;
    globalThis.performance = { now: () => (t += 2000) };
    Date.now = () => (t += 2000);
    let slow;
    try {
      slow = JSON.stringify(generate(p, catOpts(77)).scene);
    } finally {
      globalThis.performance = realPerf;
      Date.now = realNow;
    }
    assert.equal(slow, fast, `${archetype}/${size}: Karte hängt von der Rechengeschwindigkeit ab`);
  }
});

test('Barrikade in gebauten Anlagen: nie auf dem Damm vor dem Tor, man kommt immer herum', () => {
  for (const archetype of ['army_camp', 'siege_camp', 'graveyard', 'arena']) {
    for (const size of ['S', 'M']) {
      for (const seed of [22, 23, 24]) {
        const { scene, report } = generate({ archetype, size, set_pieces: ['barricade'] }, catOpts(seed));
        assert.ok(report.ok, `${archetype}/${size}/${seed}: Prüfung nicht bestanden ${JSON.stringify(report)}`);
        assert.ok(count(scene, 'logBarricade') >= 1, `${archetype}/${size}/${seed}: keine Barrikade`);
      }
    }
  }
});

test('Stockwerke: Gruft unter dem Friedhof, Glockenstube im Turm, Hypogäum passt zu den Falltüren', () => {
  const g = generate({ archetype: 'graveyard', size: 'M', set_pieces: ['mausoleum'] }, catOpts(5)).scene;
  assert.equal(g.lowers?.length, 1, 'Friedhof: keine Gruft');
  assert.ok(g.lowers[0].rooms.length === 1 && g.lowers[0].objects.some((o) => o.t === 'stairs'), 'Gruft ohne Treppe');
  const st = g.lowers[0].objects.find((o) => o.t === 'stairs');
  assert.ok(g.objects.some((o) => o.t === 'stairsDown' && Math.hypot(o.x - st.x, o.y - st.y) < 2), 'Treppe unten liegt nicht unter dem Abgang');
  assert.ok(g.lowers[0].objects.filter((o) => o.t === 'coffin' || o.t === 'bier').length >= 2, 'Gruft ohne Särge');
  assert.equal(g.uppers?.length, 1, 'Turm ohne Glockenstube');
  for (const [size, seed] of [['M', 689775], ['L', 12], ['M', 3]]) {
    const s = generate({ archetype: 'arena', size, set_pieces: ['hypogeum'] }, catOpts(seed)).scene;
    const L = s.lowers[0];
    const inR = (x, y, r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
    const touch = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h && (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 || Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0);
    const seen = new Set([0]);
    for (let k = 0; k < L.rooms.length; k++) for (let i = 0; i < L.rooms.length; i++) for (const j of [...seen]) if (touch(L.rooms[i], L.rooms[j])) seen.add(i);
    assert.equal(seen.size, L.rooms.length, `Hypogäum ${size}/${seed}: Räume nicht verbunden`);
    for (const t of s.objects.filter((o) => o.t === 'liftTrapdoor')) assert.ok(L.rooms.some((r) => r.w === 140 && r.h === 140 && inR(t.x, t.y, r)), `Hypogäum ${size}/${seed}: Falltür ohne Aufzugskammer`);
    for (const st2 of L.objects.filter((o) => o.t === 'stairs')) assert.ok(s.objects.some((o) => o.t === 'trapdoor' && Math.hypot(o.x - st2.x, o.y - st2.y) < 4), `Hypogäum ${size}/${seed}: Treppe ohne Gegenstück oben`);
  }
});

test('Belagerungslager: die Lagerstraße führt am Feldherrnzelt vorbei', () => {
  const segD2 = (px, py, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L)) : 0;
    return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
  };
  for (const [size, seed] of [['S', 665265], ['M', 286406], ['S', 61733], ['S', 45245], ['M', 623949], ['L', 3]]) {
    const s = generate({ archetype: 'siege_camp', size }, catOpts(seed)).scene;
    const ct = s.objects.find((o) => o.t === 'commandTent');
    const road = s.paths.find((p) => p.r === 46);
    const d = Math.min(...road.pts.slice(1).map((q, k) => segD2(ct.x, ct.y, road.pts[k], q)));
    assert.ok(d >= road.r + 100, `${size}/${seed}: Feldherrnzelt auf der Straße (${Math.round(d)} px)`);
  }
});
