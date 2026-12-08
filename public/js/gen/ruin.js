// Kartenbauer, Generator „ruin“: verfallene Bauwerke im Freien als Kampfkarte (5-ft-Felder, 70 px).
//
// Regeln aus der Recherche (Regelwerk Ruinen/Gebäude/Freiland, §1, §2, §4, §5A, §6), kurz:
// - Erst der intakte Bauplan (ruin-plan.js: Tempel, Burgturm mit Ringmauer, Dorf, Steinkreis, Kloster), zufällig
//   gedreht/gespiegelt und außermittig gesetzt; dann der Verfall.
// - Verfall in der echten Reihenfolge: Dächer zuerst (verkohlte Balken liegen innen), dann Mauerkronen, Bewuchs als
//   Ratsche. Mauerhöhe je halbes Feld: h = (1 − Verfall) + 0,4·Ecknähe − Steinraub·Erreichbarkeit + Rauschen (λ 3–6
//   Felder) + Zuschlag (Giebel, Türme). Klassen stehend / zerbrochen / Stumpf / verschwunden mit Zielanteilen je
//   Verfall (bei 0,6 etwa 20/30/30/20 % der Mauerlänge). Ecken, Giebel und Mauerknoten stehen hoch (Pfeiler), lange
//   Fluchten sinken auf Grundmauern, die jeden Raum noch zeigen.
// - Schutt nur neben verlorener Mauerhöhe, auf beiden Seiten, überwiegend außen, Reichweite 1 + 2·Δh Felder.
// - Umgestürzte Säulen als Trommelreihe vom Stumpf aus, alle in eine gemeinsame Richtung (±30°).
// - Bodenplatten fehlen anteilig zum Verfall; 1–2 Einbrüche über Kellern/Grüften; Bäume nur, wo der Boden aufgebrochen
//   ist; Bewuchs nach Schatten, Waldrand und Wegnutzung (nicht gleichmäßig gestreut); Efeu auf der Schattenseite.
// - Spielbarkeit: 2–3 Zonen, Deckung in Reichweite, mindestens zwei Zugänge, Höhenstufe, ein Gefahren-Glanzstück.
// Ausstattung, Umgebung und Prüfung: ruin-dress.js, ruin-check.js.
import { CELL, newScene, rng } from '../mb-geom.js';
import { blueprint } from './ruin-plan.js';
import { wallV, ringV, WALL_TH } from './ruin-code.js';
import { Occ, clamp, lerp, noiseField } from './ruin-util.js';
import { dress, addCover } from './ruin-dress.js';
import { checkSite, coverGaps } from './ruin-check.js';

/** Kartengröße in Feldern und Maßstab des Bauplans je Größe. */
const DIMS = { S: [24, 17, 0.75], M: [32, 23, 1], L: [42, 30, 1.3] };

/** Zielanteile der Mauerklassen [stehend, zerbrochen, Stumpf, verschwunden] je Verfall (0,2 · 0,6 · 1). */
const SHARES = [[0.2, [0.55, 0.28, 0.12, 0.05]], [0.6, [0.2, 0.3, 0.3, 0.2]], [1, [0.05, 0.17, 0.38, 0.4]]];
export function classShares(decay) {
  const d = clamp(decay, 0.2, 1);
  const i = d <= 0.6 ? 0 : 1;
  const [d0, a] = SHARES[i];
  const [d1, b] = SHARES[i + 1];
  const t = (d - d0) / (d1 - d0);
  return a.map((v, k) => lerp(v, b[k], t));
}
export const CLASSES = ['standing', 'broken', 'stub', 'gone'];

/**
 * Wirkliche Ausdehnung eines Bauplans in Feldern: Räume, freie Mauern, Bögen, Rundtürme, Säulen und Apsis – einige
 * Teile (Ecktürme, Anbauten) ragen über die angegebene Größe W × H hinaus.
 */
export function planBounds(P) {
  let x0 = 0;
  let y0 = 0;
  let x1 = P.W;
  let y1 = P.H;
  const add = (x, y) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const r of P.rooms) (add(r.x, r.y), add(r.x + r.w, r.y + r.h));
  for (const w of P.walls) (add(w.x1, w.y1), add(w.x2, w.y2));
  for (const a of [...P.arcs, ...P.towers, ...(P.circle ? [P.circle] : [])]) (add(a.cx - a.r, a.cy - a.r), add(a.cx + a.r, a.cy + a.r));
  for (const c of P.columns) add(c.x, c.y);
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

export function generate(params, o) {
  const base = (o.seed >>> 0) || 1;
  let best = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const site = build(params, o, (base + attempt * 7919) >>> 0);
    const score = site.check.score;
    if (!best || score > best.check.score) best = site;
    if (site.check.ok) break;
  }
  return { scene: best.scene, rooms: [] };
}

/** Eine Ruine bauen (ein Versuch). Liefert die Baustelle samt Prüfergebnis. */
export function build(params, o, seed) {
  const G = rng(seed);
  const { R, rnd, int } = G;
  const size = DIMS[params.size] ? params.size : 'M';
  const [c0, r0, k] = DIMS[size];
  let cols = c0 + int(3) - 1;
  let rows = r0 + int(3) - 1;
  const biome = params.biome || 'meadow';
  const decay = clamp(Number(params.decay ?? 0.6), 0.2, 1);
  // Bauplan: wird so lange verkleinert, bis er mit Rand auf die Karte passt (Umgebung, Wald und Zufahrt brauchen Platz).
  // Gemessen wird die wirkliche Ausdehnung aller Bauteile, nicht nur die angegebene Größe des Plans.
  const kind = params.archetype || 'temple';
  const wide = kind === 'village';
  const mL = wide ? 2 : { S: 5, M: 7, L: 9 }[size];
  const mS = wide ? 2 : { S: 4, M: 5, L: 7 }[size];
  let plan;
  let bd;
  for (let i = 0, kk = k; i < 12; i++, kk *= 0.92) {
    plan = blueprint(kind, G, kk);
    bd = planBounds(plan);
    if (Math.max(bd.w, bd.h) <= cols - mL && Math.min(bd.w, bd.h) <= rows - mS) break;
  }
  // Passt der kleinste Plan immer noch nicht (z. B. Kloster auf „Klein“), wird die Karte größer statt der Plan beschnitten
  if (Math.max(bd.w, bd.h) > cols - mL || Math.min(bd.w, bd.h) > rows - mS) {
    cols = Math.min(80, Math.max(cols, Math.ceil(Math.max(bd.w, bd.h) + mL)));
    rows = Math.min(80, Math.max(rows, Math.ceil(Math.min(bd.w, bd.h) + mS)));
    while (cols * rows > 3600) cols > rows ? cols-- : rows--;
  }
  plan.bounds = bd;
  const scene = newScene(cols, rows, biome);
  scene.seed = seed % 1000000007;
  const W = cols * CELL;
  const H = rows * CELL;
  const site = {
    params, o, G, scene, W, H, cols, rows, decay, plan, biome, kind: plan.kind,
    occ: new Occ(W, H),
    objs: { rug: [], rubble: [], low: [], wallLow: [], props: [], veg: [], tall: [], top: [] },
    rooms: [], // Bauplan-Räume in Kartenfeldern
    lost: [], // Bodenfelder ohne Platten [x, y] (Feldmitte, Kartenfelder)
    wallRuns: [],
    lines: [],
    paths: [],
    bf: { meadow: 1, shire: 1.05, swamp: 1.2, magic: 1.15, tundra: 0.5, desert: 0.35 }[biome] ?? 1,
    robbing: plan.robbing ?? rnd(0.25, 0.6),
  };
  site.uid = () => o.uid();
  site.put = (bucket, t, x, y, extra = {}) => {
    const ob = { id: o.uid(), t, x: Math.round(x), y: Math.round(y), rot: 0, s: 1, v: int(1e6), ...extra };
    if (!Number.isFinite(ob.x) || !Number.isFinite(ob.y)) return null;
    site.objs[bucket].push(ob);
    return ob;
  };
  place(site);
  dress(site, 'pre');
  // Löcher im Boden vorab belegen: dort steht keine Säule und liegt kein Balken
  for (const [hx, hy, hr] of site.floorHoles || []) site.occ.add(hx * CELL, hy * CELL, Math.max(hr * 1.7, 2.9) * CELL, Math.max(hr * 1.7, 2.9) * CELL, 0, 'hole', 'reserved');
  walls(site);
  floors(site);
  columns(site);
  dress(site, 'post');
  // Prüfen; wo Deckung fehlt, nachrüsten und noch einmal prüfen
  site.check = checkSite(site);
  if (site.check.coverShare < 0.9) {
    addCover(site, coverGaps(site.check, 3.5).slice(0, 14));
    site.check = checkSite(site);
  }
  // Gegenstände in Zeichenreihenfolge: flach, Schutt, Niedriges, niedrige Mauern, Kram, Pflanzen, Hohes, Bäume
  const b = site.objs;
  scene.objects = [...b.rug, ...b.rubble, ...b.low, ...b.wallLow, ...b.props, ...b.veg, ...b.tall, ...b.top]
    .filter((q) => q.x >= 0 && q.y >= 0 && q.x <= W && q.y <= H);
  clipToMap(scene, W, H);
  return site;
}

/** Böden und Lichtmauern auf die Karte beschneiden (was über den Rand läuft, endet dort). */
function clipToMap(scene, W, H) {
  scene.rooms = scene.rooms.flatMap((r) => {
    if (r.k === 'circle') return r.cx - r.r >= 0 && r.cy - r.r >= 0 && r.cx + r.r <= W && r.cy + r.r <= H ? [r] : [];
    const x0 = Math.max(0, r.x);
    const y0 = Math.max(0, r.y);
    const x1 = Math.min(W, r.x + r.w);
    const y1 = Math.min(H, r.y + r.h);
    return x1 - x0 >= 20 && y1 - y0 >= 20 ? [{ ...r, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }] : [];
  });
  // Strecke auf das Rechteck beschneiden (Liang-Barsky)
  scene.walls = scene.walls.flatMap((w) => {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    let t0 = 0;
    let t1 = 1;
    for (const [p, q] of [[-dx, w.x1], [dx, W - w.x1], [-dy, w.y1], [dy, H - w.y1]]) {
      if (p === 0) {
        if (q < 0) return [];
      } else {
        const t = q / p;
        if (p < 0) t0 = Math.max(t0, t);
        else t1 = Math.min(t1, t);
      }
    }
    if (t1 - t0 <= 0 || Math.hypot(dx, dy) * (t1 - t0) < 20) return [];
    return [{ ...w, x1: Math.round(w.x1 + dx * t0), y1: Math.round(w.y1 + dy * t0), x2: Math.round(w.x1 + dx * t1), y2: Math.round(w.y1 + dy * t1) }];
  });
}

// --- Bauplan auf die Karte setzen ------------------------------------------------------------------------------------

/** Drehen (Vierteldrehungen), spiegeln und verschieben; danach liegt alles in Kartenfeldern vor. */
function place(site) {
  const { plan, G, cols, rows } = site;
  const { R, int } = G;
  const m = 1.5;
  const fits = [];
  const bd = plan.bounds || planBounds(plan);
  for (let q = 0; q < 4; q++) {
    const w = q % 2 ? bd.h : bd.w;
    const h = q % 2 ? bd.w : bd.h;
    const slackX = cols - 2 * m - w;
    const slackY = rows - 2 * m - h;
    fits.push({ q, w, h, over: Math.max(0, -slackX) + Math.max(0, -slackY), slackX, slackY });
  }
  const minOver = Math.min(...fits.map((f) => f.over));
  const cand = fits.filter((f) => f.over <= minOver + 0.01);
  const f = cand[int(cand.length)];
  const mirror = R() < 0.5;
  // außermittig: auf ein Drittel der freien Breite, nicht genau in die Mitte
  const pick = (slack) => {
    if (slack <= 0) return m + slack / 2;
    const t = [0.2, 0.35, 0.65, 0.8][int(4)];
    return m + Math.round(slack * t * 2) / 2;
  };
  const ox = Math.round(pick(f.slackX) * 2) / 2;
  const oy = Math.round(pick(f.slackY) * 2) / 2;
  const PW = bd.w;
  const PH = bd.h;
  const T = (x, y) => {
    x -= bd.x0;
    y -= bd.y0;
    if (mirror) x = PW - x;
    const [a, b] = f.q === 0 ? [x, y] : f.q === 1 ? [PH - y, x] : f.q === 2 ? [PW - x, PH - y] : [y, PW - x];
    return [a + ox, b + oy];
  };
  const TR = (r) => {
    const [ax, ay] = T(r.x, r.y);
    const [bx, by] = T(r.x + r.w, r.y + r.h);
    return { ...r, x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
  };
  const swap = f.q % 2 === 1;
  site.T = T;
  site.box = { x: ox, y: oy, w: f.w, h: f.h };
  site.rooms = plan.rooms.map(TR);
  site.pwalls = plan.walls.map((w) => {
    const [x1, y1] = T(w.x1, w.y1);
    const [x2, y2] = T(w.x2, w.y2);
    return { ...w, x1, y1, x2, y2 };
  });
  site.doors = plan.doors.map((d) => {
    const [x, y] = T(d.x, d.y);
    return { ...d, x, y, axis: swap ? (d.axis === 'h' ? 'v' : 'h') : d.axis };
  });
  site.arcs = plan.arcs.map((a) => {
    const pts = [];
    const n = Math.max(3, Math.round(((a.a1 - a.a0) * a.r) / 0.9));
    for (let i = 0; i <= n; i++) {
      const t = a.a0 + ((a.a1 - a.a0) * i) / n;
      pts.push(T(a.cx + Math.cos(t) * a.r, a.cy + Math.sin(t) * a.r));
    }
    return { ...a, pts };
  });
  site.towers = plan.towers.map((t) => {
    const [cx, cy] = T(t.cx, t.cy);
    return { ...t, cx, cy };
  });
  site.columnsAt = plan.columns.map((c) => T(c.x, c.y));
  site.courts = plan.courts.map(TR);
  site.spots = {};
  for (const [key, p] of Object.entries(plan.spots)) site.spots[key] = T(p[0], p[1]);
  if (plan.circle) {
    const [cx, cy] = T(plan.circle.cx, plan.circle.cy);
    site.circle = { ...plan.circle, cx, cy };
  }
  site.fields = plan.fields.map((fd) => {
    const r = TR({ x: fd.x0, y: fd.y0, w: fd.x1 - fd.x0, h: fd.y1 - fd.y0 });
    return { ...fd, ...r };
  });
  site.graves = plan.graves.map((p) => T(p[0], p[1]));
  site.stones = plan.stones.map((s) => {
    const [x, y] = T(s.x, s.y);
    const [cx, cy] = T(plan.ringC[0], plan.ringC[1]);
    return { ...s, x, y, a: Math.atan2(y - cy, x - cx) };
  });
  site.mounds = plan.mounds.map((mo) => {
    const [x, y] = T(mo.x, mo.y);
    return { ...mo, x, y };
  });
  if (plan.lane) {
    const a = T(plan.lane.x0, plan.lane.y);
    const b = T(plan.lane.x1, plan.lane.y);
    site.lane = { a, b, w: plan.lane.w };
  }
  if (plan.avenue) site.avenue = { a: T(plan.avenue.x, plan.avenue.y0), b: T(plan.avenue.x, plan.avenue.y1), w: plan.avenue.w };
  if (plan.heel) site.heel = T(plan.heel[0], plan.heel[1]);
  if (plan.ringC) site.ring = { c: T(plan.ringC[0], plan.ringC[1]), r: plan.ringR };
  if (plan.keepRoom) site.keepRoom = TR(plan.keepRoom);
  site.center = site.spots.focal || [site.box.x + site.box.w / 2, site.box.y + site.box.h / 2];
}

// --- Mauern: Raster, Verfall, Mauerstücke ------------------------------------------------------------------------------

const near = (a, b) => Math.abs(a - b) < 0.01;

/**
 * Mauerraster aus halben Feldern: jede Raumkante und freie Mauer zerfällt in Stücke von 0,5 Feldern (gemeinsame Wände
 * zweier Räume nur einmal). Türen nehmen Stücke heraus; in Rundtürmen fällt die Mauer weg.
 */
function lattice(site) {
  const pieces = new Map();
  const put = (o, x2, y2, a) => {
    const key = `${o}|${x2}|${y2}`;
    const p = pieces.get(key);
    if (p) {
      p.th = Math.max(p.th, a.th);
      p.bias = Math.max(p.bias, a.bias);
      p.timber = p.timber && a.timber;
      if (!p.enclosure || a.enclosure === false) p.tag = p.tag || a.tag;
      p.enclosure = p.enclosure && a.enclosure;
    } else pieces.set(key, { key, o, x2, y2, th: a.th, bias: a.bias, timber: !!a.timber, tag: a.tag, enclosure: !!a.enclosure });
  };
  const seg = (x1, y1, x2, y2, a) => {
    if (near(y1, y2)) {
      const lo = Math.min(x1, x2);
      const hi = Math.max(x1, x2);
      for (let x = lo; x < hi - 0.01; x += 0.5) put('h', Math.round(x * 2), Math.round(y1 * 2), a);
    } else if (near(x1, x2)) {
      const lo = Math.min(y1, y2);
      const hi = Math.max(y1, y2);
      for (let y = lo; y < hi - 0.01; y += 0.5) put('v', Math.round(x1 * 2), Math.round(y * 2), a);
    }
  };
  for (const r of site.rooms) {
    if (r.walls === false) continue;
    const a = { th: r.th, bias: r.bias, timber: r.timber, tag: r.tag, enclosure: r.enclosure };
    // Giebel: die Schmalseiten langer Säle stehen länger
    const g = r.gable ? 0.25 : 0;
    const shortH = r.w < r.h; // waagrechte Seiten sind die Schmalseiten
    seg(r.x, r.y, r.x + r.w, r.y, { ...a, bias: a.bias + (shortH ? g : 0) });
    seg(r.x, r.y + r.h, r.x + r.w, r.y + r.h, { ...a, bias: a.bias + (shortH ? g : 0) });
    seg(r.x, r.y, r.x, r.y + r.h, { ...a, bias: a.bias + (shortH ? 0 : g) });
    seg(r.x + r.w, r.y, r.x + r.w, r.y + r.h, { ...a, bias: a.bias + (shortH ? 0 : g) });
  }
  for (const w of site.pwalls) seg(w.x1, w.y1, w.x2, w.y2, w);
  for (const ex of site.extraWalls || []) seg(ex.x1, ex.y1, ex.x2, ex.y2, ex);
  const mid = (p) => (p.o === 'h' ? [p.x2 / 2 + 0.25, p.y2 / 2] : [p.x2 / 2, p.y2 / 2 + 0.25]);
  for (const [key, p] of pieces) {
    const [mx, my] = mid(p);
    p.mx = mx;
    p.my = my;
    // Türen
    if (site.doors.some((d) => (d.axis === p.o) && (p.o === 'h' ? near(my, d.y) && Math.abs(mx - d.x) < d.w / 2 : near(mx, d.x) && Math.abs(my - d.y) < d.w / 2))) pieces.delete(key);
    // im Rundturm
    else if (site.towers.some((t) => Math.hypot(mx - t.cx, my - t.cy) < t.r - 0.3)) pieces.delete(key);
    // außerhalb der Karte
    else if (mx < 0 || my < 0 || mx > site.cols || my > site.rows) pieces.delete(key);
  }
  return pieces;
}

/** Knoten und gerade Fluchten zwischen Ecken, Knoten und Enden. */
function wallGraph(pieces) {
  const nodes = new Map();
  const nd = (x2, y2) => {
    const k = `${x2}|${y2}`;
    if (!nodes.has(k)) nodes.set(k, { x2, y2, dirs: {} });
    return nodes.get(k);
  };
  for (const p of pieces.values()) {
    if (p.o === 'h') (nd(p.x2, p.y2).dirs.E = p, nd(p.x2 + 1, p.y2).dirs.W = p);
    else (nd(p.x2, p.y2).dirs.S = p, nd(p.x2, p.y2 + 1).dirs.N = p);
  }
  for (const n of nodes.values()) {
    const d = Object.keys(n.dirs);
    n.type = d.length === 1 ? 'end' : d.length >= 3 ? 'junction' : (d.includes('E') && d.includes('W')) || (d.includes('N') && d.includes('S')) ? 'straight' : 'corner';
  }
  const step = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
  const seen = new Set();
  const lines = [];
  for (const n of nodes.values()) {
    if (n.type === 'straight') continue;
    for (const [dir, first] of Object.entries(n.dirs)) {
      if (seen.has(first.key)) continue;
      const list = [];
      let cur = n;
      let p = first;
      for (;;) {
        list.push(p);
        seen.add(p.key);
        const nx = cur.x2 + step[dir][0];
        const ny = cur.y2 + step[dir][1];
        cur = nodes.get(`${nx}|${ny}`);
        if (!cur || cur.type !== 'straight') break;
        p = cur.dirs[dir];
        if (!p || seen.has(p.key)) break;
      }
      const o = first.o;
      lines.push({ o, a: n, b: cur, dir, pieces: list, x1: n.x2 / 2, y1: n.y2 / 2, x2: cur.x2 / 2, y2: cur.y2 / 2 });
    }
  }
  return { nodes, lines };
}

/** Rohe Mauerhöhe je Stück nach der Formel (ohne Klassengrenzen). */
function rawHeights(site, list, corners) {
  const { decay, G } = site;
  const lam = (3 + G.R() * 3) * CELL;
  const nz = noiseField(G.int(1e9), lam);
  const fine = noiseField(G.int(1e9), 1.2 * CELL);
  const road = site.roadPts || [];
  for (const p of list) {
    let dC = 99;
    for (const [cx, cy] of corners) dC = Math.min(dC, Math.hypot(p.mx - cx, p.my - cy));
    const cp = clamp(1 - dC / 2.2, 0, 1);
    // Erreichbarkeit: nahe der Zufahrt und am Kartenrand holen sich Leute die Steine
    let dR = 20;
    for (const [rx, ry] of road) dR = Math.min(dR, Math.hypot(p.mx - rx / CELL, p.my - ry / CELL));
    const acc = clamp(1 - dR / 9, 0, 1);
    const n = (nz(p.mx * CELL, p.my * CELL) - 0.5) * 0.75 + (fine(p.mx * CELL, p.my * CELL) - 0.5) * 0.2;
    p.raw = 1 - decay + 0.4 * cp - site.robbing * acc * 0.6 + n + (p.bias || 0);
    p.cp = cp;
    p.acc = acc;
  }
}

/** Klassengrenzen so legen, dass die Anteile (nach Länge) den Zielwerten folgen. */
function classify(list, shares) {
  const sorted = list.filter((p) => !p.timber).sort((a, b) => b.raw - a.raw);
  const total = sorted.reduce((s, p) => s + (p.len || 0.5), 0) || 1;
  const cum = [shares[0], shares[0] + shares[1], shares[0] + shares[1] + shares[2]];
  let acc = 0;
  for (const p of sorted) {
    const t = (acc + (p.len || 0.5) / 2) / total;
    p.cls = t < cum[0] ? 0 : t < cum[1] ? 1 : t < cum[2] ? 2 : 3;
    acc += p.len || 0.5;
  }
  for (const p of list) if (p.timber) p.cls = 3;
}

/** Zu kurze Abschnitte (unter einem Feld) einer Flucht dem passenderen Nachbarn zuschlagen. */
function smoothRuns(seq) {
  for (let pass = 0; pass < 3; pass++) {
    const runs = toRuns(seq);
    let changed = false;
    runs.forEach((r, i) => {
      if (r.n >= 2 || runs.length < 2) return;
      const prev = runs[i - 1];
      const next = runs[i + 1];
      const pickN = !prev ? next : !next ? prev : Math.abs(prev.cls - r.cls) <= Math.abs(next.cls - r.cls) ? prev : next;
      for (let k = r.i0; k < r.i0 + r.n; k++) seq[k].cls = pickN.cls;
      changed = true;
    });
    if (!changed) break;
  }
}
function toRuns(seq) {
  const runs = [];
  seq.forEach((p, i) => {
    const last = runs[runs.length - 1];
    if (last && last.cls === p.cls) last.n++;
    else runs.push({ cls: p.cls, i0: i, n: 1 });
  });
  return runs;
}

/** Bewuchsstärke an einer Stelle (für Efeu) – grob, die genaue Verteilung macht ruin-dress.js. */
const ivyAt = (site, x, y) => {
  const og = site.ogAt ? site.ogAt(x, y) : 0.5;
  return og > 0.72 ? 2 : og > 0.42 ? 1 : 0;
};

function walls(site) {
  const { G, decay, scene, occ } = site;
  const { R, rnd, int } = G;
  const pieces = lattice(site);
  const { nodes, lines } = wallGraph(pieces);
  site.lines = lines;
  // Eckpunkte: Ecken und Knoten des Rasters, Rundtürme, Enden der Apsis
  const corners = [];
  for (const n of nodes.values()) if (n.type === 'corner' || n.type === 'junction') corners.push([n.x2 / 2, n.y2 / 2]);
  for (const t of site.towers) corners.push([t.cx, t.cy]);
  for (const a of site.arcs) corners.push(a.pts[0], a.pts[a.pts.length - 1]);
  // Apsis und andere Bögen: Sehnen als eigene Stücke
  const chords = [];
  for (const a of site.arcs) {
    for (let i = 1; i < a.pts.length; i++) {
      const [x1, y1] = a.pts[i - 1];
      const [x2, y2] = a.pts[i];
      chords.push({ arc: a, i, x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2, len: Math.hypot(x2 - x1, y2 - y1), th: a.th, bias: a.bias });
    }
  }
  const all = [...pieces.values(), ...chords];
  for (const p of pieces.values()) p.len = 0.5;
  rawHeights(site, all, corners);
  const towers = site.towers.map((t) => ({ ...t, mx: t.cx, my: t.cy, len: 2 * Math.PI * t.r, th: 2 }));
  rawHeights(site, towers, []);
  for (const t of towers) t.raw += 0.15 + (t.bias || 0);
  classify([...all, ...towers], classShares(decay));
  for (const ln of lines) smoothRuns(ln.pieces);
  site.pieces = pieces;
  site.chords = chords;
  // innen/außen: liegt die Seite in einem Raum mit Boden?
  const inside = (x, y) => site.rooms.some((r) => r.floor && !r.enclosure && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  const wallObj = (cls, cx, cy, lenPx, rot, th, ends, ivy) => {
    const t = ['rnWall', 'rnWallLow', 'rnWallStub', 'rnFooting'][cls];
    const v = wallV({ len: lenPx, ends, th, ivy: cls < 2 ? ivy : 0, seed: int(64) });
    const bucket = cls === 0 ? 'tall' : cls === 3 ? 'rug' : 'wallLow';
    const ob = site.put(bucket, t, cx, cy, { rot, v });
    const thPx = WALL_TH[th];
    if (cls < 3) occ.add(cx, cy, lenPx, thPx, rot, ['wall', 'low', 'stub'][cls], 'wall');
    return ob;
  };
  const lightWall = (x1, y1, x2, y2) => {
    if (Math.hypot(x2 - x1, y2 - y1) < 20) return;
    scene.walls.push({ id: site.uid(), x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), kind: 'stone' });
  };
  // Gerade Fluchten → Abschnitte gleicher Klasse → Mauerstücke
  for (const ln of lines) {
    const runs = toRuns(ln.pieces);
    const ux = ln.o === 'h' ? 1 : 0;
    const uy = ln.o === 'v' ? 1 : 0;
    // Laufrichtung der Flucht (dir) kann nach links/oben zeigen
    const sgn = ln.dir === 'W' || ln.dir === 'N' ? -1 : 1;
    const L = ln.pieces.length * 0.5;
    runs.forEach((r, i) => {
      const s0 = r.i0 * 0.5;
      const s1 = (r.i0 + r.n) * 0.5;
      const th = Math.max(...ln.pieces.slice(r.i0, r.i0 + r.n).map((p) => p.th));
      const thPx = WALL_TH[th];
      const prev = runs[i - 1];
      const next = runs[i + 1];
      const atA = i === 0;
      const atB = i === runs.length - 1;
      const joinA = atA && ln.a.type !== 'end';
      const joinB = atB && ln.b.type !== 'end';
      const e0 = joinA ? thPx / 2 : atA ? 0 : 5;
      const e1 = joinB ? thPx / 2 : atB ? 0 : 5;
      const raggedA = !atA && prev.cls > r.cls;
      const raggedB = !atB && next.cls > r.cls;
      const a0 = s0 * CELL - e0;
      const a1 = s1 * CELL + e1;
      const len = a1 - a0;
      const mid = (a0 + a1) / 2;
      const cx = ln.x1 * CELL + ux * sgn * mid;
      const cy = ln.y1 * CELL + uy * sgn * mid;
      // Mauerstück: im eigenen Bild läuft es von links nach rechts; welches Ende links liegt, hängt von der Drehung ab
      const flip = R() < 0.5;
      const rot = ln.o === 'h' ? (flip ? 180 : 0) : flip ? 270 : 90;
      const fwd = (ln.o === 'h' ? sgn : sgn) * (flip ? -1 : 1) > 0; // Flucht-Anfang liegt im Bild links
      const endsBits = (fwd ? (raggedA ? 1 : 0) | (raggedB ? 2 : 0) : (raggedB ? 1 : 0) | (raggedA ? 2 : 0));
      if (r.cls === 3 && R() < 0.3) return; // keine Spur mehr
      const ivy = ivyAt(site, cx, cy);
      wallObj(r.cls, cx, cy, len, rot, th, endsBits, ivy);
      const run = { cls: r.cls, x1: ln.x1 * CELL + ux * sgn * a0, y1: ln.y1 * CELL + uy * sgn * a0, x2: ln.x1 * CELL + ux * sgn * a1, y2: ln.y1 * CELL + uy * sgn * a1, th, thPx, ln, s0, s1, raw: r.n ? ln.pieces.slice(r.i0, r.i0 + r.n).reduce((s, p) => s + p.raw, 0) / r.n : 0, timber: ln.pieces[r.i0].timber, o: ln.o, ux: ux * sgn, uy: uy * sgn, enclosure: ln.pieces[r.i0].enclosure, tag: ln.pieces[r.i0].tag };
      site.wallRuns.push(run);
      if (r.cls === 0) {
        // Licht und Sicht: stehende Mauern sperren; an freien und ausgebrochenen Enden etwas kürzer (Endpfosten)
        const t0 = joinA ? -thPx / 2 + 1 : raggedA ? 42 : 14;
        const t1 = joinB ? -thPx / 2 + 1 : raggedB ? 42 : 14;
        const b0 = a0 + e0 + t0;
        const b1 = a1 - e1 - t1;
        if (b1 - b0 > 20) lightWall(ln.x1 * CELL + ux * sgn * b0, ln.y1 * CELL + uy * sgn * b0, ln.x1 * CELL + ux * sgn * b1, ln.y1 * CELL + uy * sgn * b1);
      }
      void L;
    });
  }
  // Bogenmauern (Apsis): Sehne für Sehne
  const byArc = new Map();
  for (const c of chords) {
    if (!byArc.has(c.arc)) byArc.set(c.arc, []);
    byArc.get(c.arc).push(c);
  }
  for (const list of byArc.values()) {
    smoothRuns(list);
    list.forEach((c, i) => {
      if (c.mx < 0 || c.my < 0 || c.mx > site.cols || c.my > site.rows) return;
      const prev = list[i - 1];
      const next = list[i + 1];
      const len = c.len * CELL + 12;
      const rot = (Math.atan2(c.y2 - c.y1, c.x2 - c.x1) * 180) / Math.PI;
      const ends = (prev && prev.cls > c.cls ? 1 : 0) | (next && next.cls > c.cls ? 2 : 0);
      if (c.cls === 3 && R() < 0.3) return;
      wallObj(c.cls, c.mx * CELL, c.my * CELL, len, rot, c.th, ends, ivyAt(site, c.mx * CELL, c.my * CELL));
      site.wallRuns.push({ cls: c.cls, x1: c.x1 * CELL, y1: c.y1 * CELL, x2: c.x2 * CELL, y2: c.y2 * CELL, th: c.th, thPx: WALL_TH[c.th], raw: c.raw, arc: true, o: 'a', ux: (c.x2 - c.x1) / c.len, uy: (c.y2 - c.y1) / c.len });
      if (c.cls === 0) lightWall(c.x1 * CELL, c.y1 * CELL, c.x2 * CELL, c.y2 * CELL);
    });
  }
  // Pfeiler an Ecken und Knoten: wo eine anliegende Mauer noch steht (bei zerbrochenen öfter als nicht). Nur bei
  // schlanken Mauern (dicke Turm- und Ringmauern sind selbst massig genug) und nie dicht nebeneinander.
  const piers = [];
  const nodeList = [...nodes.values()].filter((n) => n.type === 'corner' || n.type === 'junction').sort((a, b) => (a.type === 'corner' ? 0 : 1) - (b.type === 'corner' ? 0 : 1));
  for (const n of nodeList) {
    const adj = Object.values(n.dirs);
    const best = Math.min(...adj.map((p) => p.cls));
    const th = Math.max(...adj.map((p) => p.th));
    if (adj.every((p) => p.timber)) continue;
    const x = (n.x2 / 2) * CELL;
    const y = (n.y2 / 2) * CELL;
    if (piers.some(([px, py]) => Math.hypot(px - x, py - y) < 1.6 * CELL)) continue;
    if (th >= 2 && (n.type !== 'corner' || R() < 0.5)) continue;
    if (best === 0 || (best === 1 && R() < 0.45)) {
      site.put('tall', 'rnPier', x, y, { v: wallV({ len: 35, th, ivy: ivyAt(site, x, y) ? 1 : 0, seed: int(64) }), rot: [0, 90, 180, 270][int(4)] });
      occ.add(x, y, WALL_TH[th] + 14, WALL_TH[th] + 14, 0, 'wall', 'pier');
      site.wallRuns.push({ cls: 0, pier: true, x1: x, y1: y, x2: x, y2: y, th, thPx: WALL_TH[th], raw: 1 });
      piers.push([x, y]);
    } else if (best === 2 && R() < 0.4) site.put('rubble', 'rnRubble', x, y, { v: int(60) * 3, rot: [0, 90, 180, 270][int(4)] });
  }
  // Rundtürme: Ring mit Bresche (je mehr Verfall, desto breiter), sonst nur noch Stümpfe im Kreis
  for (const t of towers) {
    const x = t.cx * CELL;
    const y = t.cy * CELL;
    const r = t.r * CELL;
    const out = Math.atan2(y - site.center[1] * CELL, x - site.center[0] * CELL) + rnd(-0.6, 0.6);
    if (t.cls <= 1) {
      const gap = t.cls === 0 ? (R() < 0.5 ? 0 : 1) : 2 + int(2);
      site.put('tall', 'rnTowerRing', x, y, { v: ringV({ r, gap, seed: int(200) }), rot: Math.round((out * 180) / Math.PI) });
      const g = [0, 0.5, 0.9, 1.4][gap];
      const Th = Math.max(34, Math.min(64, r * 0.34));
      const rr = r - Th / 2;
      for (let i = 0; i < 14; i++) {
        const a0 = out + g / 2 + ((2 * Math.PI - g) * i) / 14;
        const a1 = out + g / 2 + ((2 * Math.PI - g) * (i + 1)) / 14;
        occ.add(x + Math.cos((a0 + a1) / 2) * rr, y + Math.sin((a0 + a1) / 2) * rr, rr * (a1 - a0) + 6, Th, ((a0 + a1) / 2) * (180 / Math.PI) + 90, t.cls === 0 ? 'wall' : 'low', 'tower');
        if (t.cls === 0) lightWall(x + Math.cos(a0) * rr, y + Math.sin(a0) * rr, x + Math.cos(a1) * rr, y + Math.sin(a1) * rr);
      }
      // Schutt vor der Bresche
      if (gap) for (let i = 0; i < 1 + int(2); i++) site.put('rubble', 'rnRubble', x + Math.cos(out) * (r + rnd(10, 50)), y + Math.sin(out) * (r + rnd(10, 50)), { v: (1 + int(2)) + 3 * int(60), rot: Math.round((out * 180) / Math.PI) - 90 });
      site.wallRuns.push({ cls: t.cls, tower: true, x1: x, y1: y, x2: x, y2: y, thPx: Th, raw: t.raw, r });
    } else {
      const n = 10;
      for (let i = 0; i < n; i++) {
        if (t.cls === 3 && R() < 0.5) continue;
        const a = (i / n) * 2 * Math.PI;
        const len = 2 * Math.PI * r / n + 8;
        site.put(t.cls === 2 ? 'wallLow' : 'rug', t.cls === 2 ? 'rnWallStub' : 'rnFooting', x + Math.cos(a) * (r - 22), y + Math.sin(a) * (r - 22), { v: wallV({ len, th: 2, seed: int(64) }), rot: Math.round((a * 180) / Math.PI) + 90 });
      }
      site.wallRuns.push({ cls: t.cls, tower: true, x1: x, y1: y, x2: x, y2: y, thPx: 44, raw: t.raw, r });
    }
  }
  // Holzbauten: Wände verbrannt – verkohlte Schwellbalken längs der Wände
  for (const run of site.wallRuns) {
    if (!run.timber) continue;
    const L = Math.hypot(run.x2 - run.x1, run.y2 - run.y1);
    if (L < 60 || R() < 0.35) continue;
    const t = rnd(0.2, 0.8);
    const rot = (Math.atan2(run.y2 - run.y1, run.x2 - run.x1) * 180) / Math.PI + rnd(-6, 6);
    site.put('low', 'rnBeam', run.x1 + (run.x2 - run.x1) * t, run.y1 + (run.y2 - run.y1) * t, { v: int(3) + 3 * 2 * int(40) + (L > 180 ? 2 : 0), rot: Math.round(rot) });
  }
  doorLintels(site);
  rubble(site, inside);
}

/** Vor breiten Türöffnungen in stehenden Mauern liegt der heruntergefallene, zerbrochene Sturz. */
function doorLintels(site) {
  const { G, pieces } = site;
  for (const d of site.doors) {
    if (d.w < 2 || d.w > 3.2) continue;
    // beide Laibungen müssen noch stehen
    const side = (s) => {
      const k = d.axis === 'h' ? `h|${Math.round((d.x + s * (d.w / 2 + 0.01)) * 2 - (s < 0 ? 1 : 0))}|${Math.round(d.y * 2)}` : `v|${Math.round(d.x * 2)}|${Math.round((d.y + s * (d.w / 2 + 0.01)) * 2 - (s < 0 ? 1 : 0))}`;
      return pieces.get(k);
    };
    const a = side(-1);
    const b = side(1);
    if (!a || !b || a.cls > 1 || b.cls > 1 || G.R() < 0.35) continue;
    const off = (G.R() < 0.5 ? -1 : 1) * G.rnd(0.5, 0.9) * CELL;
    const x = d.x * CELL + (d.axis === 'v' ? off : G.rnd(-12, 12));
    const y = d.y * CELL + (d.axis === 'h' ? off : G.rnd(-12, 12));
    site.put('low', 'rnLintel', x, y, { v: 1 + 2 * G.int(50), rot: (d.axis === 'h' ? 0 : 90) + Math.round(G.rnd(-14, 14)) });
    site.occ.add(x, y, 140, 40, d.axis === 'h' ? 0 : 90, 'low', 'lintel');
  }
}

/**
 * Schutt: neben jeder verlorenen Mauerhöhe, auf beiden Seiten, überwiegend außen; Reichweite 1 + 2·Δh Felder.
 * Wo Steine geraubt wurden (nahe der Zufahrt), liegt weniger.
 */
function rubble(site, inside) {
  const { G, occ } = site;
  const { R, rnd, int } = G;
  const nzR = noiseField(G.int(1e9), 2.6 * CELL);
  for (const run of site.wallRuns) {
    if (run.pier || run.tower || run.timber) continue;
    if (run.cls === 0) continue;
    const L = Math.hypot(run.x2 - run.x1, run.y2 - run.y1);
    const dh = run.cls === 1 ? rnd(0.35, 0.6) : run.cls === 2 ? rnd(0.65, 0.85) : rnd(0.85, 1);
    // bei sehr altem Verfall ist viel Schutt überwachsen oder fortgeschafft
    const keep = (1 - site.robbing * (run.cls === 3 ? 0.7 : 0.35)) * (run.enclosure ? 0.55 : 1) * (1.2 - 0.55 * site.decay);
    const n = Math.floor(L / (rnd(1.8, 2.9) * CELL) + R());
    const nx = -run.uy;
    const ny = run.ux;
    for (let i = 0; i < n; i++) {
      if (R() > keep) continue;
      const t = (i + 0.5) / n + rnd(-0.12, 0.12);
      const px = run.x1 + (run.x2 - run.x1) * t;
      const py = run.y1 + (run.y2 - run.y1) * t;
      // in Haufen statt gleichmäßig: wo das Rauschen niedrig ist, liegt nichts
      if (nzR(px, py) < 0.36 + R() * 0.22) continue;
      // Außenseite: wo kein Raum ist; bei 70 % fällt der Schutt nach außen
      const sa = inside((px + nx * 40) / CELL, (py + ny * 40) / CELL);
      const sb = inside((px - nx * 40) / CELL, (py - ny * 40) / CELL);
      let s = sa && !sb ? -1 : sb && !sa ? 1 : R() < 0.5 ? 1 : -1;
      if (R() < 0.3) s = -s;
      const size = dh > 0.75 ? (R() < 0.6 ? 2 : 1) : dh > 0.45 ? (R() < 0.6 ? 1 : 0) : 0;
      const depth = [70, 100, 136][size];
      const reach = (1 + 2 * dh) * CELL;
      const off = run.thPx / 2 + depth * 0.36 + rnd(0, Math.max(0, reach - depth)) * 0.35;
      const x = px + nx * s * off;
      const y = py + ny * s * off;
      if (occ.hit(x, y, depth * 0.3, ['wall'])) continue;
      // nicht Haufen auf Haufen
      if (occ.hit(x, y, depth * 0.45, ['rubble'])) continue;
      const rot = Math.round((Math.atan2(ny * s, nx * s) * 180) / Math.PI) - 90;
      site.put('rubble', 'rnRubble', x, y, { v: size + 3 * int(400), rot });
      occ.add(x, y, [100, 150, 210][size] * 0.8, depth * 0.8, rot, 'rubble', 'rubble');
      // ein paar lose Steine weiter draußen
      if (R() < 0.5) site.put('rubble', 'pebbles', x + nx * s * rnd(30, 70) + rnd(-30, 30), y + ny * s * rnd(30, 70) + rnd(-30, 30), { rot: int(360) });
    }
  }
}

// --- Böden ------------------------------------------------------------------------------------------------------------

/**
 * Böden: je Raum Felder mit Platten; ein Anteil Verfall × U(0,6–1) fehlt (zusammenhängend nach Rauschen). Die
 * erhaltenen Felder werden zu Rechtecken zusammengefasst (offene Ruinenräume: ausgebrochener Rand, Gras darüber), die
 * sich etwas überlappen, damit keine Nähte entstehen.
 */
function floors(site) {
  const { G, decay, scene } = site;
  const { rnd } = G;
  const nz = noiseField(G.int(1e9), 2.4 * CELL);
  const add = (x, y, w, h, floor) => {
    scene.rooms.push({ id: site.uid(), k: 'rect', x: Math.round(x * CELL), y: Math.round(y * CELL), w: Math.round(w * CELL), h: Math.round(h * CELL), floor, open: true, ruin: true });
  };
  const holes = site.floorHoles || [];
  for (const r of site.rooms) {
    if (!r.floor) continue;
    const nx = Math.max(1, Math.ceil(r.w - 0.01));
    const ny = Math.max(1, Math.ceil(r.h - 0.01));
    const cw = r.w / nx;
    const ch = r.h / ny;
    const frac = clamp(decay * rnd(0.6, 1) * (r.tag === 'leanto' ? 1.2 : r.tag === 'platform' ? 0.8 : 1), 0, 0.85);
    const cells = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const x = r.x + (i + 0.5) * cw;
        const y = r.y + (j + 0.5) * ch;
        // nahe den Wänden bleibt eher etwas liegen (Schutt deckt es), in der Mitte bricht mehr weg
        const edge = Math.min(i, j, nx - 1 - i, ny - 1 - j) === 0 ? 0.12 : 0;
        cells.push({ i, j, x, y, s: nz(x * CELL, y * CELL) + G.R() * 0.18 + edge, out: x < 0 || y < 0 || x > site.cols || y > site.rows });
      }
    }
    const sorted = [...cells].sort((a, b) => a.s - b.s);
    const nLost = Math.round(frac * cells.length);
    sorted.forEach((c, k) => (c.lost = k < nLost || c.out));
    for (const c of cells) if (holes.some(([hx, hy, hr]) => Math.hypot(c.x - hx, c.y - hy) < hr)) c.lost = true;
    for (const c of cells) if (c.lost && !c.out) site.lost.push([c.x, c.y, r]);
    // erhaltene Felder zu Rechtecken zusammenfassen
    const keep = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !cells[j * nx + i].lost;
    const used = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (!keep(i, j) || used[j * nx + i]) continue;
        let w = 1;
        while (keep(i + w, j) && !used[j * nx + i + w]) w++;
        let h = 1;
        while (h + j < ny && Array.from({ length: w }, (_, q) => keep(i + q, j + h) && !used[(j + h) * nx + i + q]).every(Boolean)) h++;
        for (let jj = j; jj < j + h; jj++) for (let ii = i; ii < i + w; ii++) used[jj * nx + ii] = 1;
        // überlappen, wo Nachbarfelder auch Platten haben
        const lx = i > 0 && Array.from({ length: h }, (_, q) => keep(i - 1, j + q)).some(Boolean) ? 0.5 : 0;
        const rx = Array.from({ length: h }, (_, q) => keep(i + w, j + q)).some(Boolean) ? 0.5 : 0;
        const ty = j > 0 && Array.from({ length: w }, (_, q) => keep(i + q, j - 1)).some(Boolean) ? 0.5 : 0;
        const by = Array.from({ length: w }, (_, q) => keep(i + q, j + h)).some(Boolean) ? 0.5 : 0;
        add(r.x + i * cw - lx, r.y + j * ch - ty, w * cw + lx + rx, h * ch + ty + by, r.floor);
      }
    }
  }
  // Apsis: halbrunder Boden – als runder offener Ruinenraum (die Hälfte liegt unter dem Langhaus)
  if (site.circle) scene.rooms.push({ id: site.uid(), k: 'circle', cx: Math.round(site.circle.cx * CELL), cy: Math.round(site.circle.cy * CELL), r: Math.round(site.circle.r * CELL), floor: site.circle.floor, open: true, ruin: true });
}

// --- Säulen -------------------------------------------------------------------------------------------------------------

/**
 * Säulen: ein Teil steht noch, 30–60 % sind umgestürzt (Trommelreihe vom Stumpf aus, gemeinsame Fallrichtung ±30°),
 * der Rest nur noch als Stumpf.
 */
function columns(site) {
  const { G, decay, occ } = site;
  const { R, rnd, int } = G;
  const fall = rnd(0, 2 * Math.PI);
  const pFall = clamp(0.25 + 0.3 * decay + rnd(-0.05, 0.05), 0.3, 0.55);
  const pStand = clamp(1.05 - decay * 1.05, 0.08, 0.8);
  for (const [cx, cy] of site.columnsAt) {
    const x = cx * CELL;
    const y = cy * CELL;
    if (occ.hit(x, y, 22, ['wall', 'hole'])) continue;
    const q = R();
    if (q < pStand * (1 - pFall)) {
      site.put('tall', 'rnColumn', x, y, { rot: [0, 90, 180, 270][int(4)] });
      occ.add(x, y, 50, 50, 0, 'wall', 'column');
      continue;
    }
    site.put('low', 'rnColumnStump', x, y, { rot: [0, 90, 180, 270][int(4)] });
    occ.add(x, y, 56, 56, 0, 'low', 'column');
    if (q > 1 - pFall) {
      // Trommeln in Fallrichtung (gemeinsam ±30°); stößt die Reihe an eine Mauer, fällt sie andersherum.
      // Die Trommeln rollen etwas auseinander, manche fehlen (verschleppt)
      let a = fall + rnd(-0.5, 0.5);
      const fits = (ang) => [1, 2].every((i) => !occ.hit(x + Math.cos(ang) * i * 66, y + Math.sin(ang) * i * 66, 16, ['wall']) && !occ.hit(x + Math.cos(ang) * i * 66, y + Math.sin(ang) * i * 66, 10, ['low']));
      if (!fits(a)) a += Math.PI;
      if (!fits(a)) continue;
      const n = 2 + int(3);
      let d = 46;
      for (let i = 0; i < n; i++) {
        const len = [56, 64, 74][int(3)];
        d += len / 2 + rnd(2, 14) + (R() < 0.2 ? rnd(20, 50) : 0);
        const side = rnd(-9, 9) * (1 + i * 0.4);
        const px = x + Math.cos(a) * d - Math.sin(a) * side;
        const py = y + Math.sin(a) * d + Math.cos(a) * side;
        if (occ.hit(px, py, 18, ['wall', 'hole', 'stub']) || occ.hit(px, py, 18, ['low']) || px < 20 || py < 20 || px > site.W - 20 || py > site.H - 20) break;
        const rot = Math.round((a * 180) / Math.PI + rnd(-18, 18) * (1 + i * 0.3));
        if (R() > 0.15 * i) {
          site.put('low', 'rnDrum', px, py, { v: [56, 64, 74].indexOf(len) + 3 * int(100), rot });
          occ.add(px, py, len, 40, rot, 'low', 'drum');
        }
        d += len / 2;
      }
      if (R() < 0.35) {
        const px = x + Math.cos(a) * (d + 40);
        const py = y + Math.sin(a) * (d + 40);
        if (!occ.hit(px, py, 30, ['wall'])) site.put('low', 'rnCapital', px, py, { rot: int(360) });
      }
    }
  }
}
