// Kartengenerator „dungeon“: gleiche Eckdaten und Startwert → gleiche Szene, jede Art und Größe gültig, alles begehbar
// erreichbar (Türen, Gänge, Durchbrüche), Rundwege nach „Wege“, Gegenstände in Räumen und ohne Überlappung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/gen/dungeon.js';
import { walkable, boxesHit } from '../public/js/gen/dungeon-core.js';

// Zeichengrößen (Breite, Höhe bei s = 1, Variante 0) der Katalogstücke, wie sie der Kartenbauer liefert
const SIZES = {"alchemyTable":[140,76],"altar":[150,86],"amphorae":[90,76],"anvil":[90,60],"armchair":[66,66],"barrel":[58,58],"barrelRack":[120,96],"barricade":[160,56],"basin":[280,210],"baskets":[100,64],"bathtub":[92,92],"bed":[90,156],"bedroll":[60,124],"bench":[216,28],"bier":[76,156],"bonePile":[130,110],"boneWall":[140,40],"bones":[78,120],"bookshelf":[150,42],"brokenDoor":[84,64],"bunk":[62,132],"burialSlab":[70,140],"cage":[94,94],"campfire":[80,80],"candelabra":[60,60],"candles":[48,48],"canopicJars":[80,80],"cauldron":[70,70],"cellBars":[210,22],"chains":[110,84],"chair":[40,40],"channel":[140,70],"chasm":[280,140],"chest":[66,46],"clothBolts":[100,64],"coffin":[66,146],"cookfire":[80,80],"crack":[180,90],"crate":[60,60],"crateStack":[120,110],"crystal":[100,104],"dais":[210,140],"desk":[140,76],"dummy":[90,60],"embalmingTable":[100,180],"fallenStatue":[250,120],"fireplace":[160,70],"floodWater":[210,210],"forge":[140,104],"fountain":[150,150],"glyph":[70,70],"kitchenTable":[150,80],"lantern":[34,34],"lavaChannel":[140,70],"lectern":[54,46],"lever":[56,46],"lightShaft":[210,210],"loculi":[140,36],"logs":[110,62],"longTable":[216,82],"magicCircle":[220,220],"mapTable":[160,110],"mineCart":[76,140],"mineProps":[160,30],"nest":[150,130],"offeringTable":[130,66],"ossuaryPillar":[80,80],"pew":[160,46],"pillar":[64,64],"pillarBroken":[120,84],"plate":[76,76],"portal":[160,50],"portcullis":[90,24],"puddle":[130,100],"rack":[76,150],"rails":[140,70],"ropeCoil":[60,60],"rubble":[110,90],"rubbleHeap":[150,130],"rug":[170,110],"runner":[210,100],"sack":[52,46],"sarcophagus":[84,170],"sarcophagusOpen":[150,190],"sarcophagusRoyal":[110,210],"shaft":[140,210],"shelf":[150,38],"shrine":[70,84],"skulls":[100,86],"spikes":[100,100],"spiral":[140,140],"stairs":[100,140],"stalagmite":[60,60],"statue":[84,84],"steps":[70,70],"stoneBridge":[130,290],"stool":[34,34],"stove":[116,80],"tableSquare":[96,96],"tent":[150,194],"throne":[96,104],"torch":[54,54],"trapdoor":[92,92],"treasure":[110,92],"trough":[130,50],"urns":[92,58],"wallBanner":[70,24],"wallTorch":[40,34],"wardrobe":[120,56],"weaponRack":[150,44],"web":[140,140],"well":[120,120],"workbench":[150,70],"sewerWater":[140,70],"deepPool":[210,210],"plankBridge":[98,50],"sewerGrate":[70,70],"streetGrate":[140,140],"manhole":[70,70],"sluiceGate":[110,64],"weir":[140,210],"silt":[150,100],"pipeMouth":[70,56],"outfall":[210,110],"fightPit":[560,560],"sewerFlood":[210,210],"boat":[70,150],"rock":[90,90]};
const opts = (seed) => {
  let n = 0;
  return { seed, uid: () => `g${(n++).toString(36)}`, size: (t) => SIZES[t] || [60, 60], known: (t) => !!SIZES[t] };
};

const ARCH = ['temple', 'fortress', 'lair', 'vault', 'mine', 'palace'];
/** Flaches (Teppichebene, Boden) oder an der Wand Hängendes – darf unter bzw. über anderem liegen. */
const FLAT = new Set(['bones', 'web', 'crack', 'candles', 'puddle', 'glyph', 'magicCircle', 'rug', 'runner', 'dais', 'steps', 'basin', 'floodWater', 'channel', 'lavaChannel', 'chasm', 'shaft', 'rails', 'burialSlab', 'lightShaft', 'brokenDoor', 'chains', 'spikes', 'plate', 'trapdoor', 'stairs', 'spiral', 'wallTorch', 'wallBanner', 'loculi', 'boneWall', 'mineProps',
  // Kanalisation und Kampfgrube: Rinnen, Becken, Gitter, Stege, Schlamm, Lichtflecken, Rohre an der Wand
  'sewerWater', 'deepPool', 'sewerFlood', 'plankBridge', 'sewerGrate', 'streetGrate', 'manhole', 'weir', 'silt', 'pipeMouth', 'outfall', 'fightPit']);
/** Absichtlich über anderes gesetzt (Brücke über die Spalte, Fallgitter im Gang, Schuttkegel, Säulen im Becken). */
const OVER = new Set(['stoneBridge', 'portcullis', 'rubbleHeap', 'cellBars', 'portal', 'pillar', 'coffin']);

const finite = (...v) => v.every(Number.isFinite);
function checkScene(scene, label) {
  assert.equal(scene.biome, 'dungeon', label);
  assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${label}: Größe ${scene.cols}×${scene.rows}`);
  assert.ok(scene.rooms.length + scene.cave.length > 3, `${label}: Räume`);
  for (const r of scene.rooms) assert.ok(r.k === 'circle' ? finite(r.cx, r.cy, r.r) : finite(r.x, r.y, r.w, r.h) && r.w > 0 && r.h > 0, `${label}: Raum ${JSON.stringify(r)}`);
  for (const w of scene.walls) assert.ok(finite(w.x1, w.y1, w.x2, w.y2), `${label}: Wand`);
  for (const op of scene.openings) assert.ok(['door', 'secret', 'gate', 'gap'].includes(op.k) && finite(op.x, op.y, op.a, op.w), `${label}: Öffnung ${JSON.stringify(op)}`);
  for (const ob of scene.objects) assert.ok(SIZES[ob.t] && finite(ob.x, ob.y, ob.rot, ob.s) && ob.rot >= 0 && ob.rot < 360, `${label}: Gegenstand ${JSON.stringify(ob)}`);
  for (const b of scene.cave) assert.ok(b.pts.every(([x, y]) => finite(x, y)) && finite(b.r), `${label}: Höhle`);
  assert.ok(!JSON.stringify(scene).includes('null'), `${label}: null in der Szene`);
}
/** Liegt ein Punkt in einem Raum oder auf Höhlenboden (mit Spielraum für an der Wand hängende Stücke)? */
function onFloor(scene, x, y, m = 30) {
  if (scene.rooms.some((r) => (r.k === 'circle' ? Math.hypot(x - r.cx, y - r.cy) < r.r + m : x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m))) return true;
  const seg = (px, py, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
  };
  return scene.cave.some((b) => (b.pts.length === 1 ? Math.hypot(x - b.pts[0][0], y - b.pts[0][1]) < b.r + m : b.pts.some((p, i) => i > 0 && seg(x, y, b.pts[i - 1], p) < b.r + m)));
}
function checkReach(scene, label) {
  const r0 = scene.rooms[0];
  const w = r0 ? walkable(scene, r0.k === 'circle' ? r0.cx : r0.x + r0.w / 2, r0.k === 'circle' ? r0.cy : r0.y + r0.h / 2) : walkable(scene, ...scene.cave[0].pts[0]);
  for (const r of scene.rooms) {
    const [x, y] = r.k === 'circle' ? [r.cx, r.cy] : [r.x + r.w / 2, r.y + r.h / 2];
    assert.ok(w.reach(x, y), `${label}: Raum bei ${Math.round(x)},${Math.round(y)} nicht erreichbar`);
  }
  for (const b of scene.cave) assert.ok(b.pts.some(([x, y]) => w.reach(x, y)), `${label}: Höhle bei ${b.pts[0]} nicht erreichbar`);
}
function checkObjects(scene, label, flat = FLAT, over = OVER) {
  for (const ob of scene.objects) assert.ok(onFloor(scene, ob.x, ob.y), `${label}: ${ob.t} bei ${ob.x},${ob.y} liegt im Fels`);
  // Überlappung fester Stücke (leicht verkleinert: Zeichnungen haben einen weichen Rand)
  const boxes = scene.objects.filter((ob) => !flat.has(ob.t) && !over.has(ob.t)).map((ob) => {
    const [w, h] = SIZES[ob.t].map((v) => v * (ob.s || 1));
    return { ob, x: ob.x, y: ob.y, hw: Math.max(2, w / 2 - 8), hh: Math.max(2, h / 2 - 8), rot: ob.rot };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 300) continue;
      assert.ok(!boxesHit(a, b), `${label}: ${a.ob.t} (${a.ob.x},${a.ob.y}) überlappt ${b.ob.t} (${b.ob.x},${b.ob.y})`);
    }
  }
}

test('dungeon: gleicher Startwert ergibt dieselbe Szene, anderer eine andere', () => {
  const p = { archetype: 'temple', size: 'M', set_pieces: ['pillared_hall'] };
  const a = JSON.stringify(generate(p, opts(7)).scene);
  const b = JSON.stringify(generate(p, opts(7)).scene);
  const c = JSON.stringify(generate(p, opts(8)).scene);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('dungeon: jede Art und Größe ergibt eine gültige, ganz begehbare Karte', () => {
  for (const archetype of ARCH) {
    for (const size of ['S', 'M', 'L']) {
      const seed = 3 + size.charCodeAt(0);
      const { scene } = generate({ archetype, size, ruin: 2, inhabitants: 'tribe', water: 'damp' }, opts(seed));
      const label = `${archetype}/${size}`;
      checkScene(scene, label);
      checkReach(scene, label);
      checkObjects(scene, label);
    }
  }
});

test('dungeon: Glanzstücke, Verfall und Wasser bleiben begehbar und ohne Überlappung', () => {
  const sets = [['chasm_bridge', 'cistern', 'statue_gallery'], ['forge', 'portal', 'pit_corridor'], ['collapsed', 'flooded_wing', 'pillared_hall']];
  const marks = { chasm_bridge: 'chasm', cistern: 'basin', statue_gallery: 'statue', forge: 'lavaChannel', portal: 'portal', pit_corridor: 'shaft', collapsed: 'rubbleHeap', flooded_wing: 'floodWater', pillared_hall: 'pillar' };
  sets.forEach((set_pieces, i) => {
    for (const archetype of ['temple', 'fortress', 'palace']) {
      const { scene } = generate({ archetype, size: 'M', ruin: 3, water: i === 1 ? 'stream' : 'flooded', inhabitants: ['undead', 'cult', 'beast'][i], set_pieces }, opts(11 + i));
      const label = `${archetype}/${set_pieces.join('+')}`;
      checkScene(scene, label);
      checkReach(scene, label);
      checkObjects(scene, label);
      for (const sp of set_pieces) assert.ok(scene.objects.some((ob) => ob.t === marks[sp]), `${label}: ${sp} fehlt`);
    }
  });
});

test('dungeon: Rundwege nach „Wege“ – linear ohne, mit Rundwegen mehrere', () => {
  for (const seed of [1, 2, 3]) {
    const loop = generate({ archetype: 'fortress', size: 'M', ruin: 0, connectivity: 'looping' }, opts(seed));
    assert.ok(loop.plan.loops() >= 1, `looping/${seed}: ${loop.plan.loops()} Rundwege`);
    const lin = generate({ archetype: 'temple', size: 'M', ruin: 0, connectivity: 'linear' }, opts(seed));
    const big = generate({ archetype: 'temple', size: 'L', ruin: 0, connectivity: 'looping' }, opts(seed));
    assert.ok(big.plan.loops() >= 2, `L looping/${seed}: ${big.plan.loops()} Rundwege`);
    assert.ok(lin.plan.loops() <= 1, `linear/${seed}: ${lin.plan.loops()} Rundwege`);
    assert.equal(loop.plan.components(), 1);
  }
});

test('dungeon: Räume grenzen aneinander oder liegen eine dicke Wand auseinander, Türen sitzen auf Wänden', () => {
  const { scene } = generate({ archetype: 'palace', size: 'M', ruin: 0 }, opts(5));
  // jede Tür liegt auf einer Raumkante oder Trennwand
  const onEdge = (x, y) => scene.rooms.some((r) => (r.k === 'circle' ? Math.abs(Math.hypot(x - r.cx, y - r.cy) - r.r) < 4 : (Math.abs(x - r.x) < 2 || Math.abs(x - r.x - r.w) < 2) && y >= r.y - 2 && y <= r.y + r.h + 2) || ((Math.abs(y - r.y) < 2 || Math.abs(y - r.y - r.h) < 2) && x >= r.x - 2 && x <= r.x + r.w + 2)) || scene.walls.some((w) => Math.abs((w.x2 - w.x1) * (y - w.y1) - (w.y2 - w.y1) * (x - w.x1)) / Math.hypot(w.x2 - w.x1, w.y2 - w.y1) < 2);
  for (const op of scene.openings) assert.ok(onEdge(op.x, op.y), `Tür bei ${op.x},${op.y} sitzt auf keiner Wand`);
  assert.ok(scene.walls.length > 0, 'Trennwände zwischen aneinandergrenzenden Räumen');
});

/** Wanddurchbrüche am Kartenrand: dort laufen Kanäle aus der Karte (Zugänge). */
const edgeGaps = (scene) => scene.openings.filter((op) => op.k === 'gap' && (op.x <= 1 || op.y <= 1 || op.x >= scene.cols * 70 - 1 || op.y >= scene.rows * 70 - 1));

test('dungeon: Kanalisation – gleicher Startwert ergibt dieselbe Szene, anderer eine andere', () => {
  const p = { archetype: 'sewer', size: 'M', water: 'stream', inhabitants: 'thieves', set_pieces: ['weir'] };
  const a = JSON.stringify(generate(p, opts(21)).scene);
  assert.equal(a, JSON.stringify(generate(p, opts(21)).scene));
  assert.notEqual(a, JSON.stringify(generate(p, opts(22)).scene));
});

test('dungeon: Kanalisation – Netz mit Auslass, Rinnen, Gittern, Schächten und Stegen, ganz begehbar', () => {
  const cases = [['S', 1, 'damp', 'looping'], ['M', 2, 'stream', 'looping'], ['L', 3, 'flooded', 'looping'], ['M', 4, 'dry', 'branching'], ['S', 5, 'damp', 'linear'], ['L', 6, 'stream', 'hub'], ['M', 7, 'damp', 'hub'], ['L', 8, 'dry', 'branching']];
  for (const [size, seed, water, connectivity] of cases) {
    const inhabitants = ['none', 'vermin', 'thieves', 'undead', 'beast', 'cult', 'tribe'][seed % 7];
    const t0 = Date.now();
    const { scene, plan } = generate({ archetype: 'sewer', size, ruin: seed % 4, water, connectivity, inhabitants }, opts(seed));
    const label = `sewer/${size}/${seed}/${water}/${connectivity}`;
    assert.ok(Date.now() - t0 < 1500, `${label}: zu langsam`);
    checkScene(scene, label);
    checkReach(scene, label);
    checkObjects(scene, label);
    const n = (t) => scene.objects.filter((ob) => ob.t === t).length;
    assert.equal(n('outfall'), 1, `${label}: Auslass`);
    assert.ok(n('sewerWater') >= 4, `${label}: Rinnen`);
    assert.ok(n('sewerGrate') >= 2, `${label}: Gitter`);
    assert.ok(n('plankBridge') >= 1, `${label}: Bohlenstege`);
    assert.ok(n('manhole') >= 1, `${label}: Einstiegsschacht`);
    assert.ok(scene.water.length >= 2 && scene.cave.length >= 2, `${label}: Ufer und Fluss am Auslass`);
    // Zugänge: Kanäle am Kartenrand und der Ufersims am Auslass
    assert.ok(edgeGaps(scene).length >= 1, `${label}: kein Kanal am Kartenrand`);
    assert.equal(plan.components(), 1, `${label}: Netz zerfällt`);
    if (connectivity === 'looping' && size !== 'S') assert.ok(plan.loops() >= 1, `${label}: keine Rundwege`);
    // kaum Türen: Gitter und Schütze statt Türen (Türen nur an Versteck, Zisterne, Pumpenraum und alten Räumen)
    assert.ok(scene.openings.filter((op) => op.k === 'door' || op.k === 'gate').length <= 4, `${label}: zu viele Türen`);
    // Breiten: Hauptsammler breiter als die Sammler
    const widths = scene.objects.filter((ob) => ob.t === 'sewerWater').map((ob) => 1 + (Math.floor(ob.v / 15) % 4));
    assert.ok(Math.max(...widths) >= 2 && Math.min(...widths) === 1, `${label}: Breitenhierarchie`);
  }
});

test('dungeon: Kanalisation – Glanzstücke (Schütz, Wehr, Absetzbecken, Versteck, Zisterne, Einsturz …)', () => {
  const sets = [['sluice', 'weir', 'settling_basin'], ['hideout', 'cistern', 'collapsed'], ['outfall', 'flooded_wing', 'pit_corridor'], ['statue_gallery', 'hideout', 'weir'], ['fighting_pit', 'pillared_hall', 'collapsed'], ['chasm_bridge', 'forge', 'portal']];
  const marks = { sluice: (s) => s.objects.some((o) => o.t === 'sluiceGate'), weir: (s) => s.objects.some((o) => o.t === 'weir'), settling_basin: (s) => s.objects.some((o) => o.t === 'deepPool' && o.v >= 140), hideout: (s) => s.rooms.some((r) => r.floor === 'woodDark') && s.objects.some((o) => o.t === 'stairs'), cistern: (s) => s.objects.some((o) => o.t === 'deepPool' && o.v < 140) && s.objects.filter((o) => o.t === 'pillar' || o.t === 'pillarBroken').length >= 4, collapsed: (s) => s.objects.some((o) => o.t === 'rubbleHeap'), fighting_pit: (s) => s.objects.some((o) => o.t === 'fightPit'), pillared_hall: (s) => s.objects.filter((o) => o.t === 'pillar' || o.t === 'pillarBroken').length >= 4, chasm_bridge: (s) => s.objects.some((o) => o.t === 'chasm'), forge: (s) => s.objects.some((o) => o.t === 'lavaChannel'), portal: (s) => s.objects.some((o) => o.t === 'portal'), outfall: (s) => s.objects.some((o) => o.t === 'outfall'), flooded_wing: (s) => s.objects.some((o) => o.t === 'sewerFlood'), pit_corridor: (s) => s.objects.some((o) => o.t === 'shaft'), statue_gallery: (s) => s.objects.some((o) => o.t === 'statue') };
  sets.forEach((set_pieces, i) => {
    for (const size of ['S', 'M', 'L']) {
      // auch im linearen Netz (ohne entbehrlichen Kanal für den Einsturz) und in kleinen Karten
      const connectivity = ['looping', 'linear', 'hub', 'branching', 'linear', 'looping'][i];
      const { scene } = generate({ archetype: 'sewer', size, ruin: 2, connectivity, water: ['damp', 'stream', 'flooded', 'damp', 'dry', 'stream'][i], inhabitants: ['thieves', 'beast', 'cult', 'none', 'tribe', 'undead'][i], set_pieces }, opts(31 + i));
      const label = `sewer/${size}/${set_pieces.join('+')}`;
      checkScene(scene, label);
      checkReach(scene, label);
      checkObjects(scene, label);
      for (const sp of set_pieces) assert.ok(marks[sp](scene), `${label}: ${sp} fehlt`);
    }
  });
});

test('dungeon: Kampfgrube in Versteck, Festung und Herrscherhalle; Diebe als Bewohner', () => {
  for (const [archetype, seed] of [['lair', 41], ['fortress', 42], ['palace', 43]]) {
    const { scene } = generate({ archetype, size: 'M', ruin: 1, inhabitants: 'thieves', set_pieces: ['fighting_pit'] }, opts(seed));
    const label = `${archetype}/fighting_pit`;
    checkScene(scene, label);
    checkReach(scene, label);
    checkObjects(scene, label);
    const pit = scene.objects.find((o) => o.t === 'fightPit');
    assert.ok(pit, `${label}: Kampfgrube fehlt`);
    const n = 8 + (pit.v % 5);
    assert.ok(n >= 8 && n <= 12, `${label}: Grube ${n} Felder`);
    assert.ok(scene.objects.some((o) => o.t === 'bench') && scene.objects.some((o) => o.t === 'cage'), `${label}: Bänke und Käfige`);
  }
  // Kampfgrube nur, wo sie hinpasst: andere Arten laufen ohne sie durch
  const temple = generate({ archetype: 'temple', size: 'S', set_pieces: ['fighting_pit'] }, opts(44)).scene;
  checkScene(temple, 'temple/fighting_pit');
  assert.ok(!temple.objects.some((o) => o.t === 'fightPit'));
  // Diebe im Versteck und in der Schatzkammer
  for (const [archetype, seed] of [['lair', 45], ['vault', 46], ['mine', 47]]) {
    const { scene } = generate({ archetype, size: 'M', ruin: 2, inhabitants: 'thieves' }, opts(seed));
    const label = `${archetype}/thieves`;
    checkScene(scene, label);
    checkReach(scene, label);
    checkObjects(scene, label);
    assert.ok(scene.objects.some((o) => ['lantern', 'sack', 'crate', 'ropeCoil', 'chest'].includes(o.t)), `${label}: keine Spuren der Diebe`);
  }
});

test('dungeon: derselbe Startwert gibt auch auf langsamen Geräten dieselbe Karte (keine Zeitgrenze)', () => {
  const cases = [
    { archetype: 'sewer', size: 'S', ruin: 3, inhabitants: 'undead', connectivity: 'branching', water: 'damp', set_pieces: ['forge', 'pillared_hall', 'chasm_bridge'] },
    { archetype: 'sewer', size: 'M', inhabitants: 'thieves', set_pieces: ['fighting_pit', 'weir'] },
    { archetype: 'temple', size: 'M', ruin: 2, set_pieces: ['pillared_hall', 'cistern'] },
    { archetype: 'lair', size: 'S', inhabitants: 'thieves', set_pieces: ['fighting_pit', 'chasm_bridge'] },
  ];
  for (const [i, p] of cases.entries()) {
    const seed = 890936 + i;
    const fast = JSON.stringify(generate(p, opts(seed)).scene);
    // langsames Gerät: jede Zeitabfrage springt zwei Sekunden weiter
    const realPerf = globalThis.performance;
    const realDate = Date.now;
    let t = 0;
    globalThis.performance = { now: () => (t += 2000) };
    Date.now = () => (t += 2000);
    let slow;
    try {
      slow = JSON.stringify(generate(p, opts(seed)).scene);
    } finally {
      globalThis.performance = realPerf;
      Date.now = realDate;
    }
    assert.equal(slow, fast, `${p.archetype}: Karte hängt von der Uhr ab`);
  }
});

test('dungeon: Kanalisation mit drei Glanzstücken bleibt schnell (feste Versuchszahl, Grundriss zuerst)', () => {
  const p = { archetype: 'sewer', size: 'S', ruin: 3, inhabitants: 'undead', connectivity: 'branching', water: 'damp', set_pieces: ['forge', 'pillared_hall', 'chasm_bridge'] };
  generate(p, opts(1));
  const t0 = performance.now();
  const { scene } = generate(p, opts(890936));
  const dt = performance.now() - t0;
  // großzügige Grenze (Testrechner unter Last); auf einem gewöhnlichen Rechner liegt der Fall bei etwa 50 ms
  assert.ok(dt < 1500, `zu langsam: ${Math.round(dt)} ms`);
  for (const t of ['chasm', 'lavaChannel', 'pillar']) assert.ok(scene.objects.some((o) => o.t === t), `${t} fehlt`);
});
