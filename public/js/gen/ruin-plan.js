// Kartenbauer, Generator „ruin“: Baupläne der intakten Anlagen (erst das ganze Gebäude, dann der Verfall).
// Alle Maße in Feldern (5 ft), im eigenen Bild: Eingang unten (Süden), Heiligtum bzw. Hauptbau oben. ruin.js dreht und
// spiegelt den Plan danach und setzt ihn außermittig auf die Karte.
//
// Ein Plan: { W, H, rooms, walls, doors, arcs, towers, columns, courts, spots, ... }
//   rooms:   { x, y, w, h, floor, tag, roof: 'timber'|'vault'|'none', th, bias, timber, walls (false = ohne Mauern) }
//   walls:   freie Mauern { x1, y1, x2, y2, th, bias, tag } (Umfassung, Ringmauer, Antenmauern)
//   doors:   Lücken in Mauern { x, y, w, axis: 'h' (in waagrechter Mauer) | 'v' }
//   arcs:    gebogene Mauern { cx, cy, r, a0, a1, th, bias, tag } (Apsis)
//   towers:  Rundtürme { cx, cy, r, bias }
//   columns: Säulen { x, y } (Kolonnaden, Arkaden)
//   courts:  offene Flächen { x, y, w, h, kind: 'paved'|'garth'|'yard'|'green' }
//   spots:   Ankerpunkte { focal, altar, statue, well, camp, lair, ritual, entrance: [x, y], back } – je [x, y]
// th: Mauerstärke (Index in WALL_TH), bias: Zuschlag auf die Höhe beim Verfall (Giebel, Türme stehen länger).

const half = (v) => Math.round(v * 2) / 2;

function makePlan() {
  const P = { W: 0, H: 0, rooms: [], walls: [], doors: [], arcs: [], towers: [], columns: [], courts: [], spots: {}, fields: [], lane: null, graves: [], stones: [], mounds: [], kind: '' };
  P.room = (x, y, w, h, o = {}) => {
    const r = { x: half(x), y: half(y), w: half(w), h: half(h), floor: 'stone', tag: 'hall', roof: 'timber', th: 1, bias: 0, walls: true, ...o };
    P.rooms.push(r);
    return r;
  };
  P.wall = (x1, y1, x2, y2, o = {}) => P.walls.push({ x1: half(x1), y1: half(y1), x2: half(x2), y2: half(y2), th: 1, bias: 0, ...o });
  P.door = (x, y, w, axis) => P.doors.push({ x, y, w, axis });
  return P;
}

/** Kolonnade: Säulen im Abstand step längs des Rechtecks (Ecken eingeschlossen). */
function colonnade(P, x, y, w, h, step = 2, skip = () => false) {
  const nx = Math.max(1, Math.round(w / step));
  const ny = Math.max(1, Math.round(h / step));
  for (let i = 0; i <= nx; i++) {
    for (const yy of [y, y + h]) {
      const xx = x + (w * i) / nx;
      if (!skip(xx, yy)) P.columns.push({ x: xx, y: yy });
    }
  }
  for (let j = 1; j < ny; j++) {
    for (const xx of [x, x + w]) {
      const yy = y + (h * j) / ny;
      if (!skip(xx, yy)) P.columns.push({ x: xx, y: yy });
    }
  }
}

/**
 * Tempel. Zwei Formen: klassischer Ringhallentempel (Cella mit Vorhalle, Säulen rundum, Hof mit Opferaltar davor,
 * niedrige Umfassung) oder Basilika (Langhaus mit zwei Säulenreihen, Apsis, Vorhalle, Atrium, Glockenturm).
 * Langhaus 2–3× so lang wie breit, Säulenabstand 2 Felder, Vorhof 30–50 % der Fläche.
 */
function temple(G, k) {
  const { R, rnd, int } = G;
  const P = makePlan();
  P.kind = 'temple';
  if (R() < 0.55) {
    // Ringhallentempel; klein: nur Säulenvorhalle (Prostylos)
    const ring = k >= 0.85;
    const cw = Math.max(4, Math.round(5 * k + rnd(-0.4, 0.8)));
    const cl = Math.round(cw * rnd(1.7, 2.1));
    const PW = cw + (ring ? 4 : 2);
    const PL = cl + (ring ? 6 : 3); // Vorhalle 2 Felder vor der Cella
    const court = Math.max(4, Math.round(PL * rnd(0.35, 0.5)));
    const side = Math.max(1.5, Math.round(2 * k));
    const TW = PW + 2 * side;
    const TH = PL + court + 2;
    P.W = TW;
    P.H = TH;
    const px = side;
    const py = 1;
    // Umfassung (Temenos): niedrig, stark beraubt; Tor unten in der Achse, Nebenpforte seitlich
    P.room(0, 0, TW, TH, { floor: null, tag: 'temenos', roof: 'none', th: 0, bias: -0.3, walls: true, enclosure: true });
    P.door(TW / 2, TH, 3, 'h');
    P.door(R() < 0.5 ? 0 : TW, TH - court / 2 - 1, 2, 'v');
    // Stufenbau (Stylobat) als Pflaster, darauf Cella mit Vorhalle (Anten)
    P.room(px, py, PW, PL, { floor: 'stone', tag: 'platform', roof: 'none', walls: false });
    const cx = px + (ring ? 2 : 1);
    const cy = py + (ring ? 2 : 1);
    P.room(cx, cy, cw, cl, { floor: 'stone', tag: 'cella', roof: 'timber', th: 1, bias: 0.05, gable: true });
    P.door(cx + cw / 2, cy + cl, 2, 'h');
    // Antenmauern der Vorhalle
    P.wall(cx, cy + cl, cx, cy + cl + 2, { th: 1, bias: 0.1, tag: 'cella' });
    P.wall(cx + cw, cy + cl, cx + cw, cy + cl + 2, { th: 1, bias: 0.1, tag: 'cella' });
    if (ring) {
      P.columns.push({ x: cx + cw / 3, y: cy + cl + 2 }, { x: cx + (2 * cw) / 3, y: cy + cl + 2 });
      // Ringhalle: Säulen im Abstand 2 rund um den Stylobat
      colonnade(P, px + 0.5, py + 0.5, PW - 1, PL - 1, 2);
    } else for (let i = 0; i < 4; i++) P.columns.push({ x: cx + (cw * i) / 3, y: cy + cl + 2.5 });
    P.courts.push({ x: 1, y: py + PL + 0.5, w: TW - 2, h: court - 1, kind: 'paved' });
    const ay = py + PL + court * 0.45;
    P.spots = { focal: [TW / 2, ay], altar: [cx + cw / 2, cy + 1.6], statue: [TW / 2 + (R() < 0.5 ? -1 : 1) * Math.min(3, TW / 4), ay + 1], well: [TW / 2 + (R() < 0.5 ? -1 : 1) * (TW / 2 - 2.5), ay], entrance: [TW / 2, TH], back: [TW / 2, 0], camp: [cx + cw / 2, cy + cl * 0.55], lair: [cx + 1.5, cy + 1.5], ritual: [TW / 2, ay], tower: [px - 0.5, py + PL - 1], sacrifice: [TW / 2, ay] };
    P.cultAltar = 'altar';
  } else {
    // Basilika
    const nw = Math.max(5, Math.round(6 * k + rnd(-0.5, 0.8)));
    const nl = Math.round(nw * rnd(2, 2.5));
    const ar = nw / 2;
    const narthex = 3;
    const atrium = Math.max(4, Math.round(nl * rnd(0.3, 0.42)));
    const side = 3.5; // Platz für Kapelle und Turm
    const TW = nw + 2 * side;
    const top = ar + 1;
    const TH = top + nl + narthex + atrium + 1;
    P.W = TW;
    P.H = TH;
    const nx = side;
    const ny = top;
    P.room(nx, ny, nw, nl, { floor: 'stone', tag: 'nave', roof: 'timber', th: 1, bias: 0, gable: true });
    // Apsis: Halbkreis oben auf dem Langhaus
    P.circle = { cx: nx + nw / 2, cy: ny, r: ar, floor: 'stone' };
    P.arcs.push({ cx: nx + nw / 2, cy: ny, r: ar, a0: Math.PI, a1: 2 * Math.PI, th: 1, bias: 0.15, tag: 'apse' });
    P.doors.push({ x: nx + nw / 2, y: ny, w: nw - 0.5, axis: 'h' }); // Apsisbogen: offen zum Langhaus
    // zwei Säulenreihen (Seitenschiffe 2 Felder)
    for (let y = ny + 2; y <= ny + nl - 1.5; y += 2) P.columns.push({ x: nx + 2, y }, { x: nx + nw - 2, y });
    // Vorhalle mit drei Türen ins Langhaus
    P.room(nx, ny + nl, nw, narthex, { floor: 'stone', tag: 'narthex', roof: 'timber', th: 1, bias: -0.05 });
    P.door(nx + nw / 2, ny + nl, 2, 'h');
    if (nw >= 7) (P.door(nx + 1.5, ny + nl, 1, 'h'), P.door(nx + nw - 1.5, ny + nl, 1, 'h'));
    P.door(nx + nw / 2, ny + nl + narthex, 2, 'h');
    // Seitenkapelle bzw. Sakristei am Chor, Glockenturm an der Vorhalle (auf der anderen Seite)
    const chap = R() < 0.5 ? -1 : 1;
    const cwid = Math.min(side - 0.5, 3 + int(2));
    const chx = chap < 0 ? nx - cwid : nx + nw;
    P.room(chx, ny + 1, cwid, Math.min(5, Math.round(nl * 0.35)), { floor: 'cobble', tag: 'chapel', roof: 'vault', th: 1, bias: 0.05 });
    P.door(chap < 0 ? nx : nx + nw, ny + 2.5, 1.5, 'v');
    const tx = chap < 0 ? nx + nw : nx - 3;
    P.room(tx, ny + nl - 0.5, 3, 3.5, { floor: 'stone', tag: 'tower', roof: 'vault', th: 2, bias: 0.25 });
    P.door(chap < 0 ? tx : tx + 3, ny + nl + 1.5, 1, 'v');
    // Atrium (Vorhof) mit Umfassung, Brunnen in der Mitte
    const ay = ny + nl + narthex;
    P.room(nx - 1.5, ay, nw + 3, atrium, { floor: null, tag: 'atrium', roof: 'none', th: 0, bias: -0.25, walls: true, enclosure: true });
    P.door(nx + nw / 2, ay + atrium, 2.5, 'h');
    P.courts.push({ x: nx - 1, y: ay + 0.5, w: nw + 2, h: atrium - 1, kind: 'paved' });
    P.spots = { focal: [nx + nw / 2, ay + atrium / 2], altar: [nx + nw / 2, ny + 0.2], statue: [nx + nw / 2 + (R() < 0.5 ? -1.5 : 1.5), ay + atrium / 2], well: [nx + nw / 2, ay + atrium / 2], entrance: [nx + nw / 2, ay + atrium], back: [nx + nw / 2, 0], camp: [nx + nw / 2, ny + nl * 0.6], lair: [chx + cwid / 2, ny + 2.5], ritual: [nx + nw / 2, ny + nl * 0.3], tower: [chap < 0 ? nx - 3 : nx + nw + 3, ny + nl * 0.45] };
    P.cultAltar = 'apse';
  }
  return P;
}

/**
 * Burgturm mit Ringmauer: Bergfried 6×6 bis 10×10 (dicke Mauern, steht am längsten), Ringmauer 20×20 bis 30×30 mit
 * Ecktürmen, Torhaus, 2–4 angelehnte Holzbauten (verschwinden zuerst), Brunnen im Hof.
 */
function keep(G, k) {
  const { R, rnd, int } = G;
  const P = makePlan();
  P.kind = 'keep';
  const CW = Math.round(17 * k + rnd(-1, 2));
  const CH = Math.round(CW * rnd(0.78, 0.95));
  const m = 1.5;
  P.W = CW + 2 * m;
  P.H = CH + 2 * m;
  const x0 = m;
  const y0 = m;
  const round = R() < 0.6;
  // Ringmauer als Raum ohne Boden (nur die Mauern), Tor unten
  P.room(x0, y0, CW, CH, { floor: null, tag: 'curtain', roof: 'none', th: 2, bias: 0.2, walls: true, enclosure: true });
  const gx = half(x0 + CW * rnd(0.4, 0.6));
  P.door(gx, y0 + CH, 2, 'h');
  // Torhaus: zwei Tortürme beiderseits der Durchfahrt
  for (const sg of [-1, 1]) {
    const tx = sg < 0 ? gx - 1 - 2.5 : gx + 1;
    P.room(tx, y0 + CH - 2, 2.5, 3.5, { floor: 'stone', tag: 'gatehouse', roof: 'vault', th: 2, bias: 0.3 });
    P.door(sg < 0 ? tx + 2.5 : tx, y0 + CH - 0.5, 1, 'v');
  }
  // Ecktürme
  for (const [cx, cy] of [[x0, y0], [x0 + CW, y0], [x0, y0 + CH], [x0 + CW, y0 + CH]]) {
    if (round) P.towers.push({ cx, cy, r: 1.8 + (k > 1.1 ? 0.3 : 0), bias: 0.3 });
    else P.room(cx - 1.75, cy - 1.75, 3.5, 3.5, { floor: 'stone', tag: 'tower', roof: 'vault', th: 2, bias: 0.3 });
  }
  if (!round) for (const [cx, cy] of [[x0, y0], [x0 + CW, y0], [x0, y0 + CH], [x0 + CW, y0 + CH]]) P.door(cx + (cx < x0 + 1 ? 1.75 : -1.75), cy, 1, 'v');
  // Bergfried: hinten im Hof, an eine Seite gerückt
  const kw = Math.max(5, Math.round(7 * k + rnd(-0.5, 1)));
  const kh = kw + int(2) - 0.5;
  const left = R() < 0.5;
  const kx = left ? x0 + 2.5 : x0 + CW - 2.5 - kw;
  const ky = y0 + 2.5;
  P.room(kx, ky, kw, kh, { floor: 'stone', tag: 'keep', roof: 'vault', th: 3, bias: 0.5 });
  P.door(kx + kw / 2, ky + kh, 1.5, 'h');
  // Holzbauten an der Ringmauer (Halle, Stall, Küche, Lager)
  const n = Math.max(2, Math.min(4, Math.round(2 + k * 1.3 + rnd(-0.6, 0.6))));
  const slots = [
    { x: left ? x0 + CW - 0.5 : x0 + 0.5, y: y0 + 3, along: 'v', side: left ? -1 : 1 },
    { x: x0 + (left ? kw + 4 : 3), y: y0 + 0.5, along: 'h', side: 1 },
    { x: left ? x0 + 0.5 : x0 + CW - 0.5, y: ky + kh + 1.5, along: 'v', side: left ? 1 : -1 },
    { x: left ? x0 + CW - 0.5 : x0 + 0.5, y: y0 + CH * 0.55, along: 'v', side: left ? -1 : 1 },
  ];
  for (const s of slots.slice(0, n)) {
    const d = 3 + int(2);
    const l = Math.round(rnd(5, Math.min(9, (s.along === 'v' ? CH : CW) * 0.4)));
    const r = s.along === 'v' ? P.room(s.side > 0 ? s.x : s.x - d, s.y, d, l, { floor: 'earth', tag: 'leanto', roof: 'timber', th: 0, timber: true }) : P.room(s.x, s.y, l, d, { floor: 'earth', tag: 'leanto', roof: 'timber', th: 0, timber: true });
    if (s.along === 'v') P.door(s.side > 0 ? r.x + r.w : r.x, r.y + r.h / 2, 1.5, 'v');
    else P.door(r.x + r.w / 2, r.y + r.h, 1.5, 'h');
  }
  const cxk = x0 + CW / 2;
  P.courts.push({ x: x0 + 0.5, y: y0 + 0.5, w: CW - 1, h: CH - 1, kind: 'yard' });
  P.spots = { focal: [left ? kx + kw + (x0 + CW - kx - kw) / 2 : x0 + (kx - x0) / 2, y0 + CH * 0.62], well: [cxk + (left ? 2 : -2), y0 + CH * 0.62], statue: [cxk, y0 + CH * 0.5], altar: [kx + kw / 2, ky + 1.5], entrance: [gx, y0 + CH + m], back: [cxk, 0], camp: [kx + kw / 2, ky + kh / 2], lair: [kx + 1.5, ky + 1.5], ritual: [cxk, y0 + CH * 0.6], tower: [left ? x0 + CW : x0, y0], sacrifice: [kx + kw / 2, ky + kh / 2] };
  P.keepRoom = { x: kx, y: ky, w: kw, h: kh };
  P.round = round;
  return P;
}

/**
 * Verlassenes Dorf: 4–10 Häuser (3×5 bis 5×9) mit dem Giebel zur Hohlgasse, Hofstellen (Crofts) dahinter, die
 * steinerne Kirche hält am längsten, Häuser nur noch als Grundmauern; Dorfanger mit Brunnen.
 */
function village(G, k) {
  const { R, rnd, int, pick } = G;
  const P = makePlan();
  P.kind = 'village';
  const L = Math.round(28 * k + rnd(-1, 2));
  const depth = Math.round(9 * k + rnd(0, 2));
  const laneW = 2;
  P.W = L;
  P.H = 2 * depth + laneW;
  const ly = depth;
  P.lane = { y: ly + laneW / 2, x0: -4, x1: L + 4, w: laneW };
  const nHouses = Math.max(4, Math.min(10, Math.round(4 + (k - 0.7) * 7 + rnd(-0.6, 0.6))));
  // Kirche an einem Ende der Gasse, Anger mit Brunnen in der Mitte
  const churchEnd = R() < 0.5 ? 0 : 1;
  const cw = 5;
  const cl = Math.round(9 * Math.min(1.15, k) + int(2));
  const chancel = 3.5;
  const greenAt = half(L * rnd(0.42, 0.58));
  const top = R() < 0.5; // Seite der Kirche
  const cy = top ? ly - 1 - cw : ly + laneW + 1;
  const cx = churchEnd ? L - cl - chancel - 0.5 : 0.5;
  P.room(cx + (churchEnd ? 0 : chancel), cy, cl, cw, { floor: 'stone', tag: 'church', roof: 'timber', th: 1, bias: 0.35, gable: true });
  P.room(churchEnd ? cx + cl : cx, cy + 0.75, chancel, cw - 1.5, { floor: 'stone', tag: 'chancel', roof: 'timber', th: 1, bias: 0.3 });
  P.door(churchEnd ? cx + cl : cx + chancel, cy + cw / 2, cw - 2, 'v');
  P.door(cx + (churchEnd ? 0 : chancel) + cl * 0.35, top ? cy + cw : cy, 1.5, 'h');
  P.spots.altar = [churchEnd ? cx + cl + chancel - 1 : cx + 1, cy + cw / 2];
  // Friedhof um die Kirche: Grabsteine hinter ihr
  const gy0 = top ? Math.max(0.5, cy - 4) : cy + cw + 0.5;
  for (let i = 0; i < 6 + int(6); i++) P.graves.push([cx + 1 + R() * (cl + chancel - 2), gy0 + R() * 3.2]);
  // Häuser beiderseits der Gasse, Lücken dazwischen; der Anger bleibt frei
  const used = [[cx - 1, cx + cl + chancel + 1, top ? 'top' : 'bot']];
  let placed = 0;
  for (let tries = 0; placed < nHouses && tries < 80; tries++) {
    const side = R() < 0.5 ? 'top' : 'bot';
    const w = 3 + int(3);
    const h = Math.min(depth - 1.5, 5 + int(5));
    const x = half(rnd(0.5, L - w - 0.5));
    if (Math.abs(x + w / 2 - greenAt) < w / 2 + 2.5) continue;
    if (used.some(([a, b, s]) => s === side && x < b + 1.5 && x + w > a - 1.5)) continue;
    used.push([x, x + w, side]);
    const y = side === 'top' ? ly - 0.5 - h : ly + laneW + 0.5;
    const r = P.room(x, y, w, h, { floor: 'earth', tag: 'house', roof: 'timber', th: 0, bias: -0.2 });
    // Tür im Giebel zur Gasse oder in der Traufseite (Querdiele)
    if (R() < 0.6) P.door(x + w / 2, side === 'top' ? y + h : y, 1.5, 'h');
    else P.door(R() < 0.5 ? x : x + w, y + h * 0.55, 1.5, 'v');
    // Querwand zum Stallteil (Langhaus)
    if (h >= 7 && R() < 0.6) {
      const wy = side === 'top' ? y + h * 0.4 : y + h * 0.6;
      P.wall(x, half(wy), x + w, half(wy), { th: 0, bias: -0.35, tag: 'house' });
      P.door(x + w / 2, half(wy), 1.5, 'h');
    }
    r.hearth = [x + w / 2, side === 'top' ? y + h * 0.7 : y + h * 0.3];
    // Hofstelle dahinter, oft bis über den Kartenrand
    const fy0 = side === 'top' ? -6 : y + h + 0.5;
    const fy1 = side === 'top' ? y - 0.5 : P.H + 6;
    if (fy1 - fy0 > 3 && R() < 0.85) P.fields.push({ x0: x - 0.5, x1: x + w + 0.5 + rnd(0, 2), y0: fy0, y1: fy1, crop: pick(['meadow', 'meadow', 'meadow', 'fallow']), border: R() < 0.6 ? 'stone' : 'hedge' });
    placed++;
  }
  P.courts.push({ x: greenAt - 3, y: ly - 2, w: 6, h: laneW + 4, kind: 'green' });
  P.spots.focal = [greenAt, ly + laneW / 2];
  P.spots.well = [greenAt + (R() < 0.5 ? -1 : 1), ly + (R() < 0.5 ? -1 : laneW + 1)];
  P.spots.statue = [greenAt, ly - 1.2];
  P.spots.entrance = [L, ly + laneW / 2];
  P.spots.entrance2 = [0, ly + laneW / 2];
  P.spots.back = [L / 2, 0];
  P.spots.camp = [cx + (churchEnd ? 0 : chancel) + cl / 2, cy + cw / 2];
  P.spots.ritual = [greenAt, ly + laneW / 2];
  P.spots.sacrifice = P.spots.altar;
  P.spots.tower = [churchEnd ? cx - 1.5 : cx + cl + chancel + 1.5, cy + cw / 2];
  P.robbing = 0.75;
  return P;
}

/**
 * Steinkreis: 9–30 Steine auf einem leicht unregelmäßigen Ring, 20–40 % nach außen umgestürzt, Decksteine zerbrochen;
 * Altar oder Grabhügel in der Mitte, ausgetretener Boden im Ring; Steinallee zum Eingang, Außensteine, Hügelgräber.
 */
function stoneCircle(G, k) {
  const { R, rnd, int } = G;
  const P = makePlan();
  P.kind = 'stone_circle';
  const Rr = Math.max(4, 5.8 * k + (k > 1.1 ? 1 : 0) + rnd(-0.4, 0.8));
  const n = Math.max(9, Math.min(30, Math.round((2 * Math.PI * Rr) / rnd(1.5, 2.3))));
  const span = Rr + 2.5;
  P.W = 2 * span;
  P.H = 2 * span;
  const cx = span;
  const cy = span;
  const ex = rnd(0.92, 1.08);
  const a0 = rnd(0, 6.283);
  const trilithon = k > 0.9 && R() < 0.55;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 2 * Math.PI + rnd(-0.08, 0.08);
    const rr = Rr * (1 + rnd(-0.06, 0.06));
    P.stones.push({ x: cx + Math.cos(a) * rr * ex, y: cy + Math.sin(a) * rr / ex, a, ring: true, pair: trilithon && i % 2 === 0 && i < n - 1 });
  }
  // große Kreise: innerer Ring (Hufeisen) aus kleineren Steinen, zum Eingang offen
  if (k > 1.05 || R() < 0.3) {
    const ri = Rr * rnd(0.48, 0.58);
    const m = Math.round((2 * Math.PI * ri) / rnd(1.1, 1.5));
    for (let i = 0; i < m; i++) {
      const a = Math.PI / 2 + 0.7 + (i / (m - 1)) * (2 * Math.PI - 1.4);
      P.stones.push({ x: cx + Math.cos(a) * ri, y: cy + Math.sin(a) * ri, a, inner: true, s: 0.68 });
    }
  }
  // Eingang: Lücke unten; Allee aus kleineren Steinen bis an den Kartenrand
  P.spots.entrance = [cx, P.H];
  P.avenue = { x: cx, y0: cy + Rr + 1, y1: P.H + 8, w: rnd(2.6, 3.4) };
  // Mitte: Altarstein oder Grabhügel
  P.center = R() < 0.5 ? 'altar' : 'barrow';
  P.spots.focal = [cx, cy];
  P.spots.altar = [cx, cy];
  P.spots.ritual = [cx, cy];
  P.spots.sacrifice = [cx, cy];
  P.spots.statue = [cx + Rr * 0.45, cy - Rr * 0.3];
  P.spots.well = [cx - Rr - 3, cy + Rr * 0.5];
  P.spots.camp = [cx + Rr + 3.5, cy + 1];
  P.spots.lair = [cx - Rr * 0.4, cy - Rr * 0.4];
  P.spots.tower = [cx + Rr + 3, cy - Rr * 0.6];
  P.spots.back = [cx, 0];
  P.ringR = Rr;
  P.ringC = [cx, cy];
  // Hügelgräber und Außensteine
  for (let i = 0; i < 1 + int(3); i++) {
    const a = rnd(0, 6.283);
    P.mounds.push({ x: cx + Math.cos(a) * (Rr + 4.5 + rnd(0, 3)), y: cy + Math.sin(a) * (Rr + 4.5 + rnd(0, 3)), r: rnd(2, 2.8) });
  }
  P.heel = [cx + rnd(-1.5, 1.5), cy + Rr + 5 + rnd(0, 2)];
  // kleine Hütte des Steinwächters (Ruine)
  if (R() < 0.6) {
    const hx = half(cx + (R() < 0.5 ? -1 : 1) * (Rr + 3.5)) - 2;
    const hy = half(cy - Rr * 0.3);
    P.room(hx, hy, 4, 5, { floor: 'earth', tag: 'house', roof: 'timber', th: 0, bias: -0.25 });
    P.door(hx + 2, hy + 5, 1.5, 'h');
  }
  return P;
}

/**
 * Kloster: Kreuzgang um einen Garten (Arkaden mit Säulen), Kirche an einer Seite (Giebel stehen hoch), Kapitelsaal im
 * Ostflügel, Refektorium gegenüber der Kirche, Küche, Westflügel (Vorräte), Brunnen im Garten.
 */
function monastery(G, k) {
  const { R, rnd, int } = G;
  const P = makePlan();
  P.kind = 'monastery';
  // kleine Karten: schmalerer Umgang und schmalere Flügel, damit die Anlage nicht über den Rand läuft
  const small = k < 0.8;
  const g = Math.max(4, Math.round(7 * k + rnd(-0.5, 1)));
  const walk = small ? 1.5 : 2;
  const rw = Math.max(small ? 3.5 : 4, Math.round(4.5 * k));
  const cw = Math.max(small ? 4.5 : 5, Math.round(6 * k));
  const C = g + 2 * walk; // Kreuzgang außen
  const west = k > 0.85;
  const x0 = west ? rw : 0.5;
  const y0 = cw;
  const chEast = rw + 2 + int(3);
  P.W = x0 + C + rw + 0.5;
  P.H = y0 + C + rw + 0.5;
  // Kirche oben über die ganze Breite, nach Osten (rechts) mit Chor verlängert
  const churchL = C + rw + (west ? rw : 0);
  P.room(west ? 0 : 0.5, 0, churchL, cw, { floor: 'stone', tag: 'church', roof: 'timber', th: 1, bias: 0.2, gable: true });
  P.room(west ? churchL : churchL + 0.5, 1, Math.min(chEast, 5), cw - 2, { floor: 'stone', tag: 'chancel', roof: 'timber', th: 1, bias: 0.25 });
  P.W = Math.max(P.W, (west ? churchL : churchL + 0.5) + Math.min(chEast, 5) + 0.5);
  P.door(west ? churchL : churchL + 0.5, cw / 2, cw - 3, 'v');
  P.door((west ? 0 : 0.5), cw / 2, 2, 'v'); // Westportal
  P.door(x0 + walk / 2 + 0.5, cw, 1.5, 'h'); // Tür vom Kreuzgang in die Kirche
  // Kreuzgang: Umgang als Raum, Garten offen, Arkaden mit Säulen an der Gartenseite
  P.room(x0, y0, C, C, { floor: null, tag: 'cloister', roof: 'none', th: 1, bias: -0.1 });
  // Umgang: vier Streifen mit Boden und Dach, der Garten bleibt Gras
  for (const [wx, wy, ww, wh] of [[x0, y0, C, walk], [x0, y0 + C - walk, C, walk], [x0, y0 + walk, walk, C - 2 * walk], [x0 + C - walk, y0 + walk, walk, C - 2 * walk]]) P.room(wx, wy, ww, wh, { floor: 'stone', tag: 'walk', roof: 'timber', walls: false });
  colonnade(P, x0 + walk, y0 + walk, g, g, 2, (x, y) => R() < 0.08 && x > 0 && y > 0);
  P.courts.push({ x: x0 + walk, y: y0 + walk, w: g, h: g, kind: 'garth' });
  // Ostflügel: Kapitelsaal und Durchgang
  const ex = x0 + C;
  P.room(ex, y0, rw, Math.round(C * 0.55), { floor: 'stone', tag: 'chapter', roof: 'vault', th: 1, bias: 0.1 });
  P.room(ex, y0 + Math.round(C * 0.55), rw, C - Math.round(C * 0.55), { floor: 'cobble', tag: 'dorter', roof: 'timber', th: 1, bias: -0.05 });
  P.door(ex, y0 + C * 0.3, 2, 'v');
  P.door(ex, y0 + C * 0.8, 1.5, 'v');
  P.door(ex + rw, y0 + C * 0.8, 1.5, 'v');
  // Südflügel: Refektorium, Küche an der Ecke
  const sy = y0 + C;
  const kitW = Math.min(4, rw);
  P.room(x0, sy, C - kitW, rw, { floor: 'cobble', tag: 'refectory', roof: 'timber', th: 1, bias: -0.05 });
  P.room(x0 + C - kitW, sy, kitW + rw, rw, { floor: 'stone', tag: 'kitchen', roof: 'vault', th: 1, bias: 0 });
  P.door(x0 + (C - kitW) / 2, sy, 2, 'h');
  P.door(x0 + C - kitW, sy + rw / 2, 1.5, 'v');
  P.door(x0 + (C - kitW) * 0.3, sy + rw, 1.5, 'h');
  if (west) {
    P.room(0, y0, rw, C, { floor: 'earth', tag: 'cellarer', roof: 'timber', th: 1, bias: -0.15 });
    P.door(rw, y0 + C / 2, 1.5, 'v');
    P.door(0, y0 + C * 0.7, 2, 'v');
  } else P.door(x0, y0 + C / 2, 2, 'v');
  const gx = x0 + walk + g / 2;
  const gy = y0 + walk + g / 2;
  P.spots = { focal: [gx, gy], well: [gx, gy], statue: [gx + 1.2, gy - 1.2], altar: [(west ? churchL : churchL + 0.5) + Math.min(chEast, 5) - 1.2, cw / 2], entrance: [x0 + (C - kitW) * 0.3, P.H], entrance2: [0, y0 + C * 0.7], back: [P.W / 2, 0], camp: [ex + rw / 2, y0 + C * 0.25], lair: [x0 + 1, sy + 1], ritual: [x0 + C * 0.4, cw / 2], tower: [west ? churchL - 1 : churchL - 0.5, cw + 1.5], sacrifice: [(west ? churchL : churchL + 0.5) + 1.5, cw / 2] };
  P.robbing = 0.5;
  return P;
}

export const ARCHETYPES = { temple, keep, village, stone_circle: stoneCircle, monastery };

/** Plan einer Anlage; k = Maßstab (S 0,75 · M 1 · L 1,3). */
export function blueprint(kind, G, k) {
  return (ARCHETYPES[kind] || temple)(G, k);
}
