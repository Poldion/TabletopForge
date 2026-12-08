// Kartengenerator „crypt“: gleiche Eckdaten und Startwert → gleiche Szene, jede Art und Größe gültig, alles erreichbar
// (Türen, Galerien, Durchgänge, Räubertunnel), Glanzstücke vorhanden, Gegenstände in Räumen und ohne Überlappung.
// Die Prüfhelfer entsprechen denen in gen-dungeon.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/gen/crypt.js';
import { walkable, boxesHit } from '../public/js/gen/dungeon-core.js';

// Zeichengrößen (Breite, Höhe bei s = 1, Variante 0) der Katalogstücke, wie sie der Kartenbauer liefert
const SIZES = {"alchemyTable":[140,76],"altar":[150,86],"amphorae":[90,76],"anvil":[90,60],"armchair":[66,66],"barrel":[58,58],"barrelRack":[120,96],"barricade":[160,56],"basin":[280,210],"baskets":[100,64],"bathtub":[92,92],"bed":[90,156],"bedroll":[60,124],"bench":[216,28],"bier":[76,156],"bonePile":[130,110],"boneWall":[140,40],"bones":[78,120],"bookshelf":[150,42],"brokenDoor":[84,64],"bunk":[62,132],"burialSlab":[70,140],"cage":[94,94],"campfire":[80,80],"candelabra":[60,60],"candles":[48,48],"canopicJars":[80,80],"cauldron":[70,70],"cellBars":[210,22],"chains":[110,84],"chair":[40,40],"channel":[140,70],"chasm":[280,140],"chest":[66,46],"clothBolts":[100,64],"coffin":[66,146],"cookfire":[80,80],"crack":[180,90],"crate":[60,60],"crateStack":[120,110],"crystal":[100,104],"dais":[210,140],"desk":[140,76],"dummy":[90,60],"embalmingTable":[100,180],"fallenStatue":[250,120],"fireplace":[160,70],"floodWater":[210,210],"forge":[140,104],"fountain":[150,150],"glyph":[70,70],"kitchenTable":[150,80],"lantern":[34,34],"lavaChannel":[140,70],"lectern":[54,46],"lever":[56,46],"lightShaft":[210,210],"loculi":[140,36],"logs":[110,62],"longTable":[216,82],"magicCircle":[220,220],"mapTable":[160,110],"mineCart":[76,140],"mineProps":[160,30],"nest":[150,130],"offeringTable":[130,66],"ossuaryPillar":[80,80],"pew":[160,46],"pillar":[64,64],"pillarBroken":[120,84],"plate":[76,76],"portal":[160,50],"portcullis":[90,24],"puddle":[130,100],"rack":[76,150],"rails":[140,70],"ropeCoil":[60,60],"rubble":[110,90],"rubbleHeap":[150,130],"rug":[170,110],"runner":[210,100],"sack":[52,46],"sarcophagus":[84,170],"sarcophagusOpen":[150,190],"sarcophagusRoyal":[110,210],"shaft":[140,210],"shelf":[150,38],"shrine":[70,84],"skulls":[100,86],"spikes":[100,100],"spiral":[140,140],"stairs":[100,140],"stalagmite":[60,60],"statue":[84,84],"steps":[70,70],"stoneBridge":[130,290],"stool":[34,34],"stove":[116,80],"tableSquare":[96,96],"tent":[150,194],"throne":[96,104],"torch":[54,54],"trapdoor":[92,92],"treasure":[110,92],"trough":[130,50],"urns":[92,58],"wallBanner":[70,24],"wallTorch":[40,34],"wardrobe":[120,56],"weaponRack":[150,44],"web":[140,140],"well":[120,120],"workbench":[150,70]};
const opts = (seed) => {
  let n = 0;
  return { seed, uid: () => `g${(n++).toString(36)}`, size: (t) => SIZES[t] || [60, 60], known: (t) => !!SIZES[t] };
};

const ARCH = ['hall_crypt', 'axial_tomb', 'catacomb', 'radial_tomb', 'mausoleum', 'ossuary'];
/** Flaches (Teppichebene, Boden) oder an der Wand Hängendes – darf unter bzw. über anderem liegen. */
const FLAT = new Set(['bones', 'web', 'crack', 'candles', 'puddle', 'glyph', 'magicCircle', 'rug', 'runner', 'dais', 'steps', 'basin', 'floodWater', 'channel', 'lavaChannel', 'chasm', 'shaft', 'rails', 'burialSlab', 'lightShaft', 'brokenDoor', 'chains', 'spikes', 'plate', 'trapdoor', 'stairs', 'spiral', 'wallTorch', 'wallBanner', 'loculi', 'boneWall', 'mineProps']);
/** Absichtlich über anderes gesetzt (Brücke über die Spalte, Fallgitter im Gang, Schuttkegel, Säulen im Becken). */
const OVER = new Set(['stoneBridge', 'portcullis', 'rubbleHeap', 'cellBars', 'portal', 'pillar', 'coffin', 'dais']);

const finite = (...v) => v.every(Number.isFinite);
function checkScene(scene, label) {
  assert.equal(scene.biome, 'dungeon', label);
  assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${label}: Größe ${scene.cols}×${scene.rows}`);
  assert.ok(scene.rooms.length + scene.cave.length > 3, `${label}: Räume`);
  for (const r of scene.rooms) assert.ok(r.k === 'circle' ? finite(r.cx, r.cy, r.r) : finite(r.x, r.y, r.w, r.h) && r.w > 0 && r.h > 0, `${label}: Raum ${JSON.stringify(r)}`);
  for (const w of scene.walls) assert.ok(finite(w.x1, w.y1, w.x2, w.y2), `${label}: Wand`);
  for (const op of scene.openings) assert.ok(['door', 'secret', 'gate', 'gap'].includes(op.k) && finite(op.x, op.y, op.a, op.w), `${label}: Öffnung ${JSON.stringify(op)}`);
  for (const ob of scene.objects) assert.ok(SIZES[ob.t] && finite(ob.x, ob.y, ob.rot, ob.s), `${label}: Gegenstand ${JSON.stringify(ob)}`);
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


test('crypt: gleicher Startwert ergibt dieselbe Szene, anderer eine andere', () => {
  const p = { archetype: 'catacomb', size: 'M', set_pieces: ['light_shaft'] };
  const a = JSON.stringify(generate(p, opts(4)).scene);
  assert.equal(a, JSON.stringify(generate(p, opts(4)).scene));
  assert.notEqual(a, JSON.stringify(generate(p, opts(5)).scene));
});

test('crypt: jede Art und Größe ergibt eine gültige, ganz begehbare Gruft', () => {
  for (const archetype of ARCH) {
    for (const size of ['S', 'M', 'L']) {
      const { scene, plan } = generate({ archetype, size, ruin: 1, inhabitants: 'undead' }, opts(2 + size.charCodeAt(0)));
      const label = `${archetype}/${size}`;
      checkScene(scene, label);
      checkReach(scene, label);
      checkObjects(scene, label);
      assert.equal(plan.components(), 1, `${label}: zusammenhängend`);
    }
  }
});

test('crypt: Glanzstücke, Grabräuber und Verfall', () => {
  const marks = { well_shaft: 'shaft', false_tomb: 'sarcophagusRoyal', bone_gallery: 'boneWall', flooded: 'floodWater', light_shaft: 'lightShaft', embalming: 'embalmingTable' };
  const sets = [['well_shaft', 'false_tomb', 'embalming'], ['bone_gallery', 'flooded', 'light_shaft']];
  sets.forEach((set_pieces, i) => {
    for (const archetype of ['axial_tomb', 'catacomb', 'mausoleum']) {
      const { scene } = generate({ archetype, size: 'M', ruin: 2 + i, inhabitants: i ? 'robbers' : 'cult', set_pieces }, opts(21 + i));
      const label = `${archetype}/${set_pieces.join('+')}`;
      checkScene(scene, label);
      checkReach(scene, label);
      checkObjects(scene, label);
      for (const sp of set_pieces) assert.ok(scene.objects.some((ob) => ob.t === marks[sp]), `${label}: ${sp} fehlt`);
      if (set_pieces.includes('false_tomb')) assert.ok(scene.openings.some((op) => op.k === 'secret'), `${label}: Geheimtür zum echten Grab`);
    }
  });
});

test('crypt: Katakombe mit Grabnischen an den Galerien, Hallenkrypta mit Säulenraster, Rundgrab mit Zellen', () => {
  const cat = generate({ archetype: 'catacomb', size: 'M', ruin: 0 }, opts(3)).scene;
  assert.ok(cat.objects.filter((ob) => ob.t === 'loculi').length >= 10, 'Grabnischen');
  const hall = generate({ archetype: 'hall_crypt', size: 'M', ruin: 0 }, opts(3)).scene;
  assert.ok(hall.objects.filter((ob) => ob.t === 'pillar').length >= 6, 'Säulenraster');
  const rad = generate({ archetype: 'radial_tomb', size: 'M', ruin: 0 }, opts(3));
  assert.ok(rad.scene.rooms.some((r) => r.k === 'circle'), 'Rotunde');
  assert.ok(rad.plan.rooms().filter((r) => r.purpose === 'cell').length >= 4, 'Zellen ringsum');
});
