// Kartenbauer, Generator „tower“: Einrichtung der Stockwerke nach ihrem Zweck (Regelwerk Abschnitt 5.2). Jede Etage
// hat ihr eigenes Programm: Möbel mit dem Rücken an die Rundwand oder an gerade Wände, die Mitte bleibt als
// Kampffläche weitgehend frei, Türen, Treppen und Luken bleiben zugänglich.
import { C, HC, shuffle, onRing } from './castle-core.js';

/** Stellen an der Wand eines Raums (Rund- oder Rechteckraum) für einen Gegenstand der Tiefe d: [[x, y, rot] …], gemischt. */
export function wallSpots(P, room, d, step = 15, w = 0) {
  const out = [];
  if (room.k === 'circle') {
    for (let th = 0; th < 360; th += step) out.push(onRing(room, th + P.rnd(-3, 3), d, 5, w));
  } else {
    const m = d / 2 + 5;
    for (let x = room.x + HC; x <= room.x + room.w - HC; x += HC) {
      out.push([x, room.y + m, 0], [x, room.y + room.h - m, 180]);
    }
    for (let y = room.y + HC; y <= room.y + room.h - HC; y += HC) {
      out.push([room.x + m, y, 270], [room.x + room.w - m, y, 90]);
    }
  }
  return shuffle(P, out);
}

/** Stellen in der Raummitte (Ringe um die Mitte). */
export function midSpots(P, room, maxR) {
  const [cx, cy] = room.k === 'circle' ? [room.cx, room.cy] : [room.x + room.w / 2, room.y + room.h / 2];
  const out = [[cx, cy, 0], [cx, cy, 90]];
  for (let r = 35; r <= maxR; r += 35) for (let th = 0; th < 360; th += 30) out.push([cx + Math.cos((th * Math.PI) / 180) * r, cy + Math.sin((th * Math.PI) / 180) * r, P.pick([0, 90, th + 90])]);
  return [out[0], out[1], ...shuffle(P, out.slice(2))];
}

/**
 * Eine Etage einrichten. T: { K, P, fl, room, kind, state, lit, lang }. kind: Programm (entrance, store, library …).
 * Liefert die Beschriftung (Name) der Etage.
 */
export function furnish(T) {
  const { K, P, fl, room, kind, state } = T;
  const wall = (t, n = 1, opt = {}) => {
    let k = 0;
    const [w, h] = K.size(t, opt.v ?? 0);
    for (let i = 0; i < n; i++) if (K.tryPut(fl, t, wallSpots(P, room, h * (opt.s ?? 1), 15, w * (opt.s ?? 1)), { in: room, m: 4, ...opt })) k++;
    return k;
  };
  const mid = (t, n = 1, opt = {}) => {
    let k = 0;
    for (let i = 0; i < n; i++) if (K.tryPut(fl, t, midSpots(P, room, (room.r || Math.min(room.w, room.h) / 2) - 50), { in: room, m: 8, ...opt })) k++;
    return k;
  };
  const any = (t, n = 1, opt = {}) => {
    let k = 0;
    for (let i = 0; i < n; i++) if (K.scatter(fl, t, room, opt)) k++;
    return k;
  };
  const torches = (n = 2) => {
    if (!T.lit) return;
    for (let i = 0; i < n; i++) K.tryPut(fl, 'wallTorch', wallSpots(P, room, 30), { in: room, m: 2, s: 1 });
  };
  const abandoned = state === 'abandoned' || state === 'ruined';
  const name = {
    vault: [K.t('Vault', 'Gewölbe'), () => (wall('barrelRack'), wall('crateStack'), any('barrel', 2), any('sack', 2), wall('chest'), T.lit && wall('wallTorch'))],
    cistern: [K.t('Cistern', 'Zisterne'), () => (mid('well', 1, { s: 0.9 }) || mid('well', 1, { s: 0.7 }), any('barrel'), wall('crate'))],
    entrance: [K.t('Entrance hall', 'Eingangshalle'), () => (wall('statue', 1, { s: 0.9 }), wall('chest'), wall('coatPegs'), mid('rug', 1, { flat: true }), torches(2))],
    store: [K.t('Store', 'Vorratsraum'), () => (wall('barrelRack'), wall('crateStack'), any('barrel', 3), any('sack', 3), any('crate', 2), wall('logs'))],
    guard: [K.t('Guard room', 'Wachstube'), () => (wall('fireplace'), wall('bunk', 2), wall('weaponRack'), mid('tableSquare') && any('stool', 3), wall('chest'), torches(1))],
    watch: [K.t('Watch room', 'Wachzimmer'), () => (mid('mapTable'), wall('bed'), wall('chest'), wall('armorStand'), any('chair', 2), torches(1))],
    library: [K.t('Library', 'Bibliothek'), () => (wall('bookshelf', 5), mid('tableBig') && any('chair', 2), wall('lectern'), any('candelabra'), mid('rug', 1, { flat: true }))],
    laboratory: [K.t('Laboratory', 'Laboratorium'), () => (wall('alchemyTable', 2), mid('cauldron'), wall('shelf', 2), wall('crystal'), any('barrel'), state !== 'intact' && any('spill', 1, { flat: true }))],
    quarters: [K.t('Living quarters', 'Wohnräume'), () => (wall('bedDouble'), wall('wardrobe'), wall('desk') && any('chair'), wall('washstand'), wall('bathtub'), mid('rug', 1, { flat: true }), wall('chest'), any('candelabra'))],
    summoning: [K.t('Summoning chamber', 'Beschwörungsraum'), () => (mid('magicCircle', 1, { flat: true }), wall('candelabra', 3), any('glyph', 2, { flat: true }), wall('chains', 1, { flat: true }), wall('lectern'))],
    observatory: [K.t('Observatory', 'Sternwarte'), () => (mid('orrery'), wall('telescope'), wall('chair'), wall('chest'))],
    fuel: [K.t('Entrance and oil store', 'Eingang und Öllager'), () => (wall('barrelRack', 2), any('barrel', 4), wall('vats'), any('crate'))],
    workshop: [K.t('Workshop', 'Werkstatt'), () => (wall('workbench'), wall('smithTools'), wall('crateStack'), any('crate', 2), wall('ropeCoil'))],
    kitchen: [K.t('Kitchen and living room', 'Küche und Stube'), () => (wall('stove'), wall('shelf'), mid('kitchenTable') && any('stool', 3), wall('barrel'), wall('cauldron'))],
    bedroom: [K.t('Bedroom', 'Schlafkammer'), () => (wall('bed', 2), wall('chest', 2), wall('wardrobe'), wall('washstand'))],
    service: [K.t('Service room', 'Dienstraum'), () => (wall('desk') && any('chair'), wall('shelf'), any('lantern', 3), wall('chest'))],
    porch: [K.t('Porch', 'Turmhalle'), () => (wall('bench', 2), wall('noticeBoard'), mid('rug', 1, { flat: true }), torches(1))],
    ringing: [K.t('Ringing chamber', 'Läutstube'), () => (wall('bench', 2), any('bellRopes', 1))],
    clock: [K.t('Clock chamber', 'Uhrenstube'), () => (mid('clockwork'), wall('chest'), wall('workbench'))],
    belfry: [K.t('Bell chamber', 'Glockenstube'), () => mid('bellFrame', 1, { v: 1 + P.int(2) })],
    millstore: [K.t('Cart store', 'Wagenraum'), () => (any('sack', 5), wall('crateStack'), any('barrel', 2), wall('handcart'))],
    meal: [K.t('Meal floor', 'Mehlboden'), () => (any('sack', 6), wall('grainBin'), wall('workbench'))],
    stones: [K.t('Stone floor', 'Steinboden'), () => (mid('millstones'), any('sack', 3), wall('grindstone'))],
    bins: [K.t('Bin floor', 'Kornboden'), () => (wall('grainBin', 3), any('sack', 3))],
    cap: [K.t('Dust floor under the cap', 'Staubboden unter der Haube'), () => (mid('millGear'), any('sack', 1))],
    lair: [K.t('Lair', 'Hort'), () => (any('bonePile', 2), any('treasure'), any('bedroll', 2), any('boneScatter', 1, { flat: true }))],
    cells: [K.t('Guard post', 'Wachstube'), () => (mid('tableSquare') && any('stool', 2), wall('weaponRack'), wall('chest'), T.lit && wall('wallTorch'))],
  }[kind] || [kind, () => {}];
  name[1]();
  if (abandoned) {
    any('web', 1 + P.int(2), { flat: true });
    if (P.R() < 0.6) any('brokenCrate');
    if (P.R() < 0.4) any('chairTipped');
  }
  if (state === 'inhabited') {
    any('bones', 1, { flat: true });
    if (P.R() < 0.5) any('bonePile');
  }
  return name[0];
}

/** Programme je Turmart (unten nach oben, ohne Dach) für n Etagen oberhalb des Kellers. */
export function programme(type, n) {
  const pick = (list) => {
    if (n <= list.length) {
      // Eingang/unterste Etage bleibt, dann gleichmäßig verteilt bis zur obersten
      if (n === 1) return [list[0]];
      return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
    }
    return [...list, ...Array.from({ length: n - list.length }, () => list.at(-1))];
  };
  return {
    wizard: pick(['entrance', 'library', 'laboratory', 'quarters', 'summoning']),
    watch: pick(['store', 'guard', 'watch', 'quarters']),
    lighthouse: pick(['fuel', 'workshop', 'kitchen', 'bedroom', 'service']),
    bell: pick(['porch', 'ringing', 'clock', 'belfry']),
    mill: pick(['millstore', 'meal', 'stones', 'bins', 'cap']),
  }[type];
}

export { C };
