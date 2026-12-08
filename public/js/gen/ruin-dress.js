// Kartenbauer, Generator „ruin“: Ausstattung – Umgebung (Zufahrt, Waldrand mit Strauchgürtel, Hügel, Bruchstücke über
// den Kartenrand), Höfe und Gassen, Dachbalken, Einbrüche, Glanzstücke, Spuren der Bewohner und der Bewuchs nach
// Schatten, Waldrand und Wegnutzung. 'pre' läuft vor den Mauern (Wege, Wald, Löcher im Boden), 'post' danach.
import { CELL } from '../mb-geom.js';
import { wallV, ringSpec } from './ruin-code.js';
import { clamp, noiseField, lineDist, meanderPath, smoothLine, poisson } from './ruin-util.js';

export function dress(site, stage) {
  if (stage === 'pre') {
    margins(site);
    approach(site);
    fragments(site);
    holes(site);
  } else {
    grounds(site);
    archetypeExtras(site);
    collapses(site);
    beams(site);
    setPieces(site);
    trail(site);
    inhabitants(site);
    outliers(site);
    vegetation(site);
    forest(site);
    rocksAndKnoll(site);
  }
}

const SIDES = ['n', 'e', 's', 'w'];
/** Nächste Kartenseite zu einem Punkt (Felder). */
function sideOf(site, x, y) {
  const d = { n: y, s: site.rows - y, w: x, e: site.cols - x };
  return Object.entries(d).sort((a, b) => a[1] - b[1])[0][0];
}
/** Freier Rand zwischen Anlage und Kartenseite (Felder). */
function freeMargin(site, side) {
  const b = site.box;
  return side === 'n' ? b.y : side === 's' ? site.rows - b.y - b.h : side === 'w' ? b.x : site.cols - b.x - b.w;
}
const inBox = (site, x, y, m = 0) => x > site.box.x - m && x < site.box.x + site.box.w + m && y > site.box.y - m && y < site.box.y + site.box.h + m;

// --- vor den Mauern ---------------------------------------------------------------------------------------------------

/** Waldränder: 1–2 Kartenseiten (nicht die der Zufahrt), Tiefe mit Rauschen; daraus das Bewuchsfeld. */
function margins(site) {
  const { G, cols, rows, decay, biome } = site;
  const { R, rnd } = G;
  const ent = site.spots.entrance || site.center;
  site.roadSide = sideOf(site, ent[0], ent[1]);
  const opts = SIDES.filter((s) => s !== site.roadSide).map((s) => [s, freeMargin(site, s) + R() * 2]).sort((a, b) => b[1] - a[1]);
  const nF = site.kind === 'stone_circle' ? 1 + (R() < 0.4 ? 1 : 0) : R() < 0.55 ? 2 : 1;
  site.forest = opts.slice(0, nF).map(([side]) => {
    const free = freeMargin(site, side);
    const depth = clamp(Math.min(free - 1.2, rnd(2.5, 5.5)), 1.2, 6);
    const nz = noiseField(G.int(1e9), 4 * CELL);
    return { side, depth, nz };
  });
  // Tiefe des Waldes an einer Stelle der Seite (Felder vom Rand)
  site.forestDepth = (f, x, y) => f.depth + (f.nz(x * CELL, y * CELL) - 0.5) * 3;
  site.forestDist = (x, y) => {
    let d = 99;
    for (const f of site.forest) {
      const e = f.side === 'n' ? y : f.side === 's' ? rows - y : f.side === 'w' ? x : cols - x;
      d = Math.min(d, e - site.forestDepth(f, x, y));
    }
    return d; // < 0: im Wald
  };
  const age = clamp(0.35 + decay * 0.8, 0, 1.15);
  const nz = noiseField(G.int(1e9), 3 * CELL);
  site.pathUse = (x, y) => {
    let u = 0;
    for (const p of site.paths) if (lineDist(p.pts, x, y) < p.r + 25) u = Math.max(u, p.use ?? 1);
    return u;
  };
  // Bewuchs: Umgebung × Alter × (Grund + Waldrand + Schatten − Wegnutzung) – px-Koordinaten
  site.ogAt = (x, y) => {
    const fd = site.forestDist(x / CELL, y / CELL);
    const edge = clamp(1 - fd / 6, 0, 1);
    const shade = site.occ ? (site.occ.gap(x, y, 60, ['wall', 'low']) < 55 ? 0.22 : 0) : 0;
    return site.bf * age * clamp(0.28 + 0.5 * edge + 0.55 * (nz(x, y) - 0.5) + shade - 0.8 * site.pathUse(x, y), 0, 1.3);
  };
  void biome;
}

/** Zufahrt: alter Weg vom Eingang zum Kartenrand (mit Resten alter Pflasterung), dazu ein Pfad von einer anderen Seite. */
function approach(site) {
  const { G, scene, W, H } = site;
  const { R, rnd } = G;
  const toPx = (p) => [p[0] * CELL, p[1] * CELL];
  if (site.lane) {
    // Dorf: die Hohlgasse läuft über die ganze Karte
    const a = toPx(site.lane.a);
    const b = toPx(site.lane.b);
    const pts = smoothLine(meanderPath(R, a, b, { amp: 0.5 * CELL }), 2).map(([x, y]) => [clamp(x, -60, W + 60), clamp(y, -60, H + 60)]);
    scene.dirt.push({ k: 'brush', r: 62, pts });
    scene.paths.push({ k: 'brush', r: 34, pts });
    site.paths.push({ pts, r: 34, use: 0.8 });
    site.roadPts = pts;
  } else if (site.avenue) {
    const a = toPx(site.avenue.a);
    const b = toPx(site.avenue.b);
    const pts = smoothLine(meanderPath(R, a, b, { amp: 0.4 * CELL }), 2);
    scene.paths.push({ k: 'brush', r: 22, pts });
    site.paths.push({ pts, r: 22, use: 0.6 });
    site.roadPts = pts;
  } else {
    const e = site.spots.entrance;
    const side = site.roadSide;
    const sh = rnd(2, 6) * (R() < 0.5 ? -1 : 1);
    const end = side === 'n' ? [e[0] + sh, -1] : side === 's' ? [e[0] + sh, site.rows + 1] : side === 'w' ? [-1, e[1] + sh] : [site.cols + 1, e[1] + sh];
    const a = toPx(e);
    const b = toPx([clamp(end[0], -1, site.cols + 1), clamp(end[1], -1, site.rows + 1)]);
    const pts = smoothLine(meanderPath(R, a, b, { amp: 1.1 * CELL, avoid: (x, y) => (inBox(site, x / CELL, y / CELL, -0.5) ? 1 : 0) }), 2);
    scene.paths.push({ k: 'brush', r: 26, pts });
    site.paths.push({ pts, r: 26, use: 0.7 });
    site.roadPts = pts;
    // Reste der alten Pflasterung auf den ersten Feldern
    site.roadPaving = pts.filter((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < rnd(4, 8) * CELL);
  }
}

/** Bruchstücke, die über den Kartenrand laufen: Umfassungsmauer bzw. Nebengebäude am Rand. */
function fragments(site) {
  const { G, cols, rows } = site;
  const { R, rnd } = G;
  site.extraWalls = [];
  if (site.kind === 'stone_circle' || site.kind === 'village') return;
  const b = site.box;
  const sides = SIDES.filter((s) => s !== site.roadSide).map((s) => [s, freeMargin(site, s)]).filter(([, m]) => m > 3).sort((a, c) => c[1] - a[1]);
  if (!sides.length) return;
  const [side, m] = sides[0];
  const h = (v) => Math.round(v * 2) / 2;
  const roadNear = (x, y) => (site.roadPts || []).some((p) => Math.hypot(p[0] / CELL - x, p[1] / CELL - y) < 2.2);
  if (R() < 0.6) {
    // Mauerzug vom Gebäude weg bis über den Rand (Garten- oder Bezirksmauer)
    const t = rnd(0.2, 0.8);
    const gap = h(rnd(1, Math.min(2.5, m - 2)));
    let x1;
    let y1;
    let x2;
    let y2;
    if (side === 'n' || side === 's') {
      x1 = x2 = h(b.x + b.w * t);
      y1 = side === 'n' ? b.y - gap : b.y + b.h + gap;
      y2 = side === 'n' ? -1 : rows + 1;
    } else {
      y1 = y2 = h(b.y + b.h * t);
      x1 = side === 'w' ? b.x - gap : b.x + b.w + gap;
      x2 = side === 'w' ? -1 : cols + 1;
    }
    const pts = Array.from({ length: 12 }, (_, i) => [x1 + ((x2 - x1) * i) / 11, y1 + ((y2 - y1) * i) / 11]);
    if (!pts.some(([x, y]) => roadNear(x, y))) {
      site.extraWalls.push({ x1, y1, x2, y2, th: 0, bias: -0.15, tag: 'fragment' });
      // Querstück am Ende: ein Winkel der alten Einfriedung
      if (R() < 0.5) {
        const L = h(rnd(2, 4));
        const dx = side === 'n' || side === 's' ? (R() < 0.5 ? -L : L) : 0;
        const dy = side === 'w' || side === 'e' ? (R() < 0.5 ? -L : L) : 0;
        const ex = side === 'n' || side === 's' ? x1 : h((x1 + x2) / 2);
        const ey = side === 'w' || side === 'e' ? y1 : h((y1 + y2) / 2);
        const qx = side === 'n' || side === 's' ? x1 : ex;
        const qy = side === 'n' || side === 's' ? h(y1 + (y2 - y1) * 0.5) : ey;
        if (qx > 1 && qy > 1 && qx < cols - 1 && qy < rows - 1) site.extraWalls.push({ x1: qx, y1: qy, x2: qx + dx, y2: qy + dy, th: 0, bias: -0.2, tag: 'fragment' });
      }
    }
  } else {
    // Nebengebäude, halb über den Kartenrand
    const w = h(rnd(3, 5));
    const d = h(rnd(4, 6));
    let x;
    let y;
    if (side === 'n' || side === 's') {
      x = h(rnd(1, cols - w - 1));
      y = side === 'n' ? -h(d * 0.4) : rows - h(d * 0.6);
    } else {
      y = h(rnd(1, rows - w - 1));
      x = side === 'w' ? -h(d * 0.4) : cols - h(d * 0.6);
    }
    const ww = side === 'n' || side === 's' ? w : d;
    const hh = side === 'n' || side === 's' ? d : w;
    const overlaps = inBox(site, x + ww / 2, y + hh / 2, ww / 2 + 1.5) || inBox(site, x, y, 1) || inBox(site, x + ww, y + hh, 1);
    const roadHit = Array.from({ length: 9 }, (_, i) => [x + (ww * (i % 3)) / 2, y + (hh * Math.floor(i / 3)) / 2]).some(([px, py]) => roadNear(px, py));
    if (!overlaps && !roadHit) site.rooms.push({ x, y, w: ww, h: hh, floor: R() < 0.5 ? 'earth' : 'cobble', tag: 'outbuilding', roof: 'timber', th: 0, bias: -0.1, walls: true });
  }
}

/** Löcher im Boden (vor dem Verlegen der Böden): Einbruch in die Gruft (Glanzstück) und gewöhnlicher Kellereinbruch. */
function holes(site) {
  const { G, decay, params } = site;
  const { R, rnd } = G;
  site.floorHoles = [];
  const main = site.rooms.filter((r) => r.floor && r.walls !== false && r.tag !== 'outbuilding' && r.w >= 4 && r.h >= 4).sort((a, b) => b.w * b.h - a.w * a.h);
  const sp = params.set_pieces || [];
  if (sp.includes('sinkhole_crypt') && main.length) {
    const r = main[0];
    const x = r.x + r.w * rnd(0.35, 0.65);
    const y = r.y + r.h * rnd(0.3, 0.6);
    site.sinkhole = [x, y];
    site.floorHoles.push([x, y, 1.7]);
  }
  if (decay > 0.35 && main.length && R() < 0.85) {
    const r = main[Math.min(main.length - 1, 1 + G.int(Math.max(1, main.length - 1)))] || main[0];
    const x = r.x + 1.7 + R() * Math.max(0.1, r.w - 3.4);
    const y = r.y + 1.7 + R() * Math.max(0.1, r.h - 3.4);
    if (!site.sinkhole || Math.hypot(x - site.sinkhole[0], y - site.sinkhole[1]) > 4) {
      site.collapse = [x, y, r];
      site.floorHoles.push([x, y, 1.1]);
    }
  }
}

// --- nach den Mauern --------------------------------------------------------------------------------------------------

/** Höfe, Gärten, Anger, Hof der Burg; Gassen und Hofstellen des Dorfs. */
function grounds(site) {
  const { G, scene } = site;
  const { R, rnd } = G;
  for (const c of site.courts) {
    const x0 = c.x * CELL;
    const y0 = c.y * CELL;
    const w = c.w * CELL;
    const h = c.h * CELL;
    if (c.kind === 'paved') {
      // altes Pflaster: Flecken in einem Raster, das dem Hof folgt; mit dem Verfall weniger
      const keepP = clamp(1.05 - site.decay * 0.75, 0.3, 0.9);
      const step = 2.6 * CELL;
      for (let yy = y0 + step / 2; yy < y0 + h; yy += step) {
        for (let xx = x0 + step / 2; xx < x0 + w; xx += step) {
          if (R() > keepP) continue;
          site.put('rug', 'rnPaving', xx + rnd(-12, 12), yy + rnd(-12, 12), { v: G.int(2) + 3 * G.int(500), rot: G.int(2) * 180 });
        }
      }
    } else if (c.kind === 'yard') {
      for (let i = 0; i < 4; i++) scene.grounds.push({ k: 'brush', g: 'gravel', r: Math.round(rnd(50, 90)), pts: [[Math.round(x0 + w * rnd(0.15, 0.85)), Math.round(y0 + h * rnd(0.15, 0.85))]] });
      const e = site.spots.entrance;
      if (e && site.keepRoom) {
        const k = site.keepRoom;
        const pts = smoothLine([[e[0] * CELL, e[1] * CELL], [(e[0] * 0.5 + (k.x + k.w / 2) * 0.5) * CELL + rnd(-40, 40), (e[1] * 0.5 + (k.y + k.h / 2) * 0.5) * CELL + rnd(-40, 40)], [(k.x + k.w / 2) * CELL, (k.y + k.h + 0.4) * CELL]], 2);
        scene.dirt.push({ k: 'brush', r: 40, pts });
        site.paths.push({ pts, r: 30, use: 0.4 });
      }
    } else if (c.kind === 'garth') {
      // Kreuzweg durch den Garten
      const cx = x0 + w / 2;
      const cy = y0 + h / 2;
      if (R() < 0.7) {
        scene.paths.push({ k: 'brush', r: 13, pts: [[Math.round(x0 + 8), Math.round(cy)], [Math.round(x0 + w - 8), Math.round(cy)]] });
        scene.paths.push({ k: 'brush', r: 13, pts: [[Math.round(cx), Math.round(y0 + 8)], [Math.round(cx), Math.round(y0 + h - 8)]] });
        site.paths.push({ pts: [[x0, cy], [x0 + w, cy]], r: 13, use: 0.3 }, { pts: [[cx, y0], [cx, y0 + h]], r: 13, use: 0.3 });
      }
    }
  }
  // Hofstellen des Dorfs: Gärten und Weiden hinter den Häusern mit Steinmauer oder Hecke
  for (const f of site.fields) {
    const x0 = clamp(f.x, -1, site.cols + 1) * CELL;
    const y0 = clamp(f.y, -1, site.rows + 1) * CELL;
    const x1 = clamp(f.x + f.w, -1, site.cols + 1) * CELL;
    const y1 = clamp(f.y + f.h, -1, site.rows + 1) * CELL;
    if (x1 - x0 < 140 || y1 - y0 < 140) continue;
    const j = () => rnd(-10, 10);
    scene.fields.push({ id: site.uid(), pts: [[x0 + j(), y0 + j()], [x1 + j(), y0 + j()], [x1 + j(), y1 + j()], [x0 + j(), y1 + j()]].map((p) => p.map(Math.round)), crop: f.crop, border: f.border, seed: G.int(1e9) });
    site.occ.add((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, 0, 'field', 'field');
  }
}

/** Steinkreis, Friedhof, Burghof: was nur zu einer Art gehört. */
function archetypeExtras(site) {
  const { G, scene, occ, decay } = site;
  const { R, rnd, int } = G;
  if (site.ring) {
    const [cx, cy] = site.ring.c;
    const Rr = site.ring.r;
    // ausgetretener Boden im Ring (um den Grabhügel herum, nicht darauf)
    const barrow = site.plan.center === 'barrow' && !(site.params.set_pieces || []).includes('altar_offerings');
    if (barrow) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + rnd(-0.3, 0.3);
      scene.dirt.push({ k: 'brush', r: Math.round(rnd(35, 60)), pts: [[Math.round((cx + Math.cos(a) * Rr * 0.62) * CELL), Math.round((cy + Math.sin(a) * Rr * 0.62) * CELL)]] });
    }
    else {
      scene.grounds.push({ k: 'brush', g: 'gravel', r: Math.round(Rr * CELL * 0.55), pts: [[Math.round(cx * CELL), Math.round(cy * CELL)]] });
      scene.dirt.push({ k: 'brush', r: Math.round(Rr * CELL * 0.4), pts: [[Math.round(cx * CELL + rnd(-20, 20)), Math.round(cy * CELL + rnd(-20, 20))]] });
    }
    const pFall = rnd(0.2, 0.4) + (decay - 0.6) * 0.15;
    const pGone = 0.04 + decay * 0.08;
    const lintels = [];
    site.stones.forEach((s, i) => {
      const x = s.x * CELL;
      const y = s.y * CELL;
      const q = R();
      if (q < pGone) {
        site.put('rug', 'pebbles', x, y, { rot: int(360) });
        return;
      }
      const sc = s.s || 1;
      if (q < pGone + pFall) {
        // nach außen umgestürzt: der Fuß liegt an der alten Stelle
        const len = (112 + int(3) * 16) * sc;
        const px = x + Math.cos(s.a) * (len / 2 - 14);
        const py = y + Math.sin(s.a) * (len / 2 - 14);
        const rot = Math.round((s.a * 180) / Math.PI + rnd(-12, 12));
        site.put('low', 'rnMonolithFallen', px, py, { rot, v: Math.round(len / sc - 112) / 16 + 3 * int(500), s: sc });
        occ.add(px, py, len, 44 * sc, rot, 'low', 'stone');
        return;
      }
      site.put('tall', 'rnMonolith', x, y, { rot: Math.round((s.a * 180) / Math.PI + 90 + rnd(-15, 15)), s: sc });
      occ.add(x, y, 60 * sc, 42 * sc, (s.a * 180) / Math.PI + 90, 'wall', 'stone');
      s.standing = true;
      if (s.pair) lintels.push(i);
    });
    // Decksteine: auf zwei stehenden Nachbarn liegt er noch, sonst zerbrochen im Ring
    for (const i of lintels) {
      const a = site.stones[i];
      const b = site.stones[(i + 1) % site.stones.length];
      const mx = ((a.x + b.x) / 2) * CELL;
      const my = ((a.y + b.y) / 2) * CELL;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (b.standing && R() < 0.45) site.put('tall', 'rnLintelTop', mx, my, { rot: Math.round((ang * 180) / Math.PI), v: 0 });
      else {
        const px = mx - Math.cos(a.a) * rnd(60, 110);
        const py = my - Math.sin(a.a) * rnd(60, 110);
        site.put('low', 'rnLintel', px, py, { rot: Math.round((ang * 180) / Math.PI + rnd(-30, 30)), v: 1 + 2 * int(50) });
        occ.add(px, py, 140, 40, (ang * 180) / Math.PI, 'low', 'lintel');
      }
    }
    // Allee: kleinere Steine paarweise bis an den Rand
    if (site.avenue) {
      const [ax, ay] = site.avenue.a;
      const [bx, by] = site.avenue.b;
      const L = Math.hypot(bx - ax, by - ay);
      const ux = (bx - ax) / L;
      const uy = (by - ay) / L;
      for (let t = 1; t < L; t += rnd(2, 2.6)) {
        for (const s of [-1, 1]) {
          if (R() < 0.25) continue;
          const x = (ax + ux * t - uy * s * site.avenue.w / 2) * CELL + rnd(-8, 8);
          const y = (ay + uy * t + ux * s * site.avenue.w / 2) * CELL + rnd(-8, 8);
          if (x < 20 || y < 20 || x > site.W - 20 || y > site.H - 20) continue;
          if (R() < 0.3) site.put('low', 'rnMonolithFallen', x, y, { rot: Math.round((Math.atan2(-ux * s, uy * s) * 180) / Math.PI), s: 0.7 });
          else (site.put('tall', 'rnMonolith', x, y, { s: 0.72, rot: int(360) }), occ.add(x, y, 40, 30, 0, 'wall', 'stone'));
        }
      }
    }
    if (site.heel) {
      const [x, y] = site.heel;
      site.put('tall', 'rnMonolith', x * CELL, y * CELL, { s: 1.15, rot: int(360) });
      occ.add(x * CELL, y * CELL, 62, 46, 0, 'wall', 'stone');
    }
    // Mitte: Altarstein oder Grabhügel mit Eingang
    if (barrow) {
      const r = rnd(1.7, 2.1) * CELL;
      scene.high.push({ k: 'brush', r: Math.round(r), lvl: 1, pts: [[Math.round(cx * CELL), Math.round(cy * CELL)]] });
      // Eingang in den Hügel: steinerne Treppe hinab, zum Eingang des Kreises hin
      const a = Math.atan2(site.spots.entrance[1] - cy, site.spots.entrance[0] - cx);
      const x = cx * CELL + Math.cos(a) * r * 0.25;
      const y = cy * CELL + Math.sin(a) * r * 0.25;
      site.put('rug', 'stairsDown', x, y, { rot: Math.round((a * 180) / Math.PI) + 90 });
      occ.add(cx * CELL, cy * CELL, r * 2, r * 2, 0, 'mound', 'barrow');
      site.barrow = true;
    } else if (!(site.params.set_pieces || []).includes('altar_offerings')) {
      site.put('low', 'rnAltarBroken', cx * CELL, cy * CELL, { rot: int(360) });
      occ.add(cx * CELL, cy * CELL, 150, 90, 0, 'low', 'altar');
    }
    for (const m of site.mounds) {
      if (m.x < 1 || m.y < 1 || m.x > site.cols - 1 || m.y > site.rows - 1) continue;
      if (Math.hypot(m.x - cx, m.y - cy) < Rr + 2.5) continue;
      if (occ.hit(m.x * CELL, m.y * CELL, (m.r + 0.8) * CELL, ['wall', 'low', 'stub', 'rubble', 'prop']) || site.rooms.some((r) => m.x + m.r + 1 > r.x && m.x - m.r - 1 < r.x + r.w && m.y + m.r + 1 > r.y && m.y - m.r - 1 < r.y + r.h)) continue;
      if ((site.roadPts || []).some((p) => Math.hypot(p[0] - m.x * CELL, p[1] - m.y * CELL) < (m.r + 0.8) * CELL)) continue;
      scene.high.push({ k: 'brush', r: Math.round(m.r * CELL), lvl: 1, pts: [[Math.round(m.x * CELL), Math.round(m.y * CELL)]] });
      occ.add(m.x * CELL, m.y * CELL, m.r * 2 * CELL, m.r * 2 * CELL, 0, 'mound', 'mound');
    }
  }
  // Friedhof der Dorfkirche
  for (const [gx, gy] of site.graves) {
    const x = gx * CELL;
    const y = gy * CELL;
    if (occ.hit(x, y, 30)) continue;
    site.put('low', 'gravestone', x, y, { rot: Math.round(rnd(-8, 8) + (R() < decay * 0.4 ? rnd(30, 80) : 0)) });
    occ.add(x, y, 40, 30, 0, 'low', 'grave');
  }
  // Dorf: Feuerstellen in den Häusern (Asche, Steine)
  for (const r of site.plan.rooms) {
    if (!r.hearth) continue;
    const [x, y] = site.T(r.hearth[0], r.hearth[1]);
    scene.grounds.push({ k: 'brush', g: 'ash', r: 26, pts: [[Math.round(x * CELL), Math.round(y * CELL)]] });
    site.put('rug', 'pebbles', x * CELL, y * CELL, { rot: int(360) });
  }
  // Burg: Treppe zum Hocheingang des Bergfrieds, Wendeltreppe in einer Ecke
  if (site.keepRoom) {
    const k = site.keepRoom;
    const door = site.doors.find((d) => Math.abs(d.x - (k.x + k.w / 2)) < 0.6 && (Math.abs(d.y - k.y) < 0.1 || Math.abs(d.y - (k.y + k.h)) < 0.1)) || site.doors.find((d) => (Math.abs(d.x - k.x) < 0.1 || Math.abs(d.x - (k.x + k.w)) < 0.1) && d.y > k.y && d.y < k.y + k.h);
    if (door) {
      const out = door.axis === 'h' ? [0, door.y > k.y + k.h / 2 ? 1 : -1] : [door.x > k.x + k.w / 2 ? 1 : -1, 0];
      const x = door.x * CELL + out[0] * 115;
      const y = door.y * CELL + out[1] * 115;
      site.put('rug', 'stairs', x, y, { rot: out[1] > 0 ? 0 : out[1] < 0 ? 180 : out[0] > 0 ? 270 : 90 });
      occ.add(x, y, 100, 140, out[1] ? 0 : 90, 'stairs', 'stairs');
    }
    const cx = R() < 0.5 ? k.x + 1.3 : k.x + k.w - 1.3;
    const cy = R() < 0.5 ? k.y + 1.3 : k.y + k.h - 1.3;
    site.put('rug', 'spiral', cx * CELL, cy * CELL, { rot: int(4) * 90 });
    occ.add(cx * CELL, cy * CELL, 120, 120, 0, 'stairs', 'spiral');
  }
}

/** Dachbalken: Holzdächer sind zuerst gefallen – verkohlte oder morsche Balken liegen innen (nicht über Mauern). */
function beams(site) {
  const { G, decay, occ } = site;
  const { R, rnd, int } = G;
  if (decay <= 0.2) return;
  for (const r of site.rooms) {
    if (r.roof !== 'timber' || !r.floor || r.tag === 'walk') continue;
    const n = clamp(Math.round((r.w * r.h) / rnd(22, 34) + rnd(-0.4, 0.4)), 0, 3);
    const across = r.w < r.h ? 0 : 90; // quer zur Längsachse
    const span = across ? r.h : r.w;
    for (let i = 0; i < n; i++) {
      const lenI = clamp(Math.floor((span * CELL - 50) / 60) - 1, 0, 2) - (R() < 0.4 ? 1 : 0);
      if (lenI < 0) continue;
      const len = [120, 160, 210][lenI];
      for (let k = 0; k < 8; k++) {
        const x = (r.x + 0.8 + R() * Math.max(0.1, r.w - 1.6)) * CELL;
        const y = (r.y + 0.8 + R() * Math.max(0.1, r.h - 1.6)) * CELL;
        const rot = Math.round(across + rnd(-24, 24) + (R() < 0.5 ? 180 : 0));
        const ux = Math.cos((rot * Math.PI) / 180) * (len / 2 - 6);
        const uy = Math.sin((rot * Math.PI) / 180) * (len / 2 - 6);
        if ([[x, y], [x + ux, y + uy], [x - ux, y - uy]].some(([px, py]) => px < 20 || py < 20 || px > site.W - 20 || py > site.H - 20 || occ.hit(px, py, 16, ['wall', 'low', 'stub', 'hole', 'debris', 'stairs']))) continue;
        const burnt = r.tag === 'leanto' ? int(2) : R() < 0.5 ? int(3) : 2;
        site.put('low', 'rnBeam', x, y, { rot, v: lenI + 3 * burnt + 9 * int(2) + 18 * int(50) });
        occ.add(x, y, len, 24, rot, 'debris', 'beam');
        break;
      }
    }
    if (r.tag === 'leanto') site.scene.grounds.push({ k: 'brush', g: 'ash', r: Math.round(Math.min(r.w, r.h) * CELL * 0.22), pts: [[Math.round((r.x + r.w * 0.45) * CELL), Math.round((r.y + r.h * 0.45) * CELL)]] });
  }
}

/** Einbrüche über Keller und Gruft. */
function collapses(site) {
  const { G, biome, occ, scene } = site;
  const { R, int } = G;
  if (site.sinkhole) {
    const [x, y] = site.sinkhole;
    site.put('rug', 'rnSinkhole', x * CELL, y * CELL, { rot: int(4) * 90 + Math.round(G.rnd(-15, 15)) });
    occ.add(x * CELL, y * CELL, 210, 170, 0, 'hole', 'sinkhole');
    site.hazard = [x, y];
  }
  if (site.collapse) {
    const [x, y, r] = site.collapse;
    if (biome === 'swamp') {
      // tief gelegen: der eingebrochene Keller ist voll Wasser
      scene.water.push({ k: 'brush', r: 52, pts: [[Math.round(x * CELL - 20), Math.round(y * CELL)], [Math.round(x * CELL + 20), Math.round(y * CELL + 10)]] });
      occ.add(x * CELL, y * CELL, 140, 120, 0, 'water', 'pool');
    } else if (R() < 0.55) {
      // Treppe in den Keller: zur nächsten Wand hin ausgerichtet
      const dx = x - (r.x + r.w / 2);
      const dy = y - (r.y + r.h / 2);
      const rot = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 270 : 90) : dy > 0 ? 0 : 180;
      site.put('rug', 'stairsDown', x * CELL, y * CELL, { rot });
      occ.add(x * CELL, y * CELL, 160, 196, rot, 'hole', 'stairs');
    } else {
      site.put('rug', 'pit', x * CELL, y * CELL, { rot: int(360) });
      occ.add(x * CELL, y * CELL, 120, 120, 0, 'hole', 'pit');
    }
  }
}

/**
 * Zweiter Zugang: Trampelpfad von einer anderen Kartenseite zu einer Bresche oder Tür der Anlage (nicht zum
 * Haupteingang) – so gibt es mindestens zwei Wege hinein. Auf der alten Zufahrt liegen Reste der Pflasterung.
 */
function trail(site) {
  const { G, scene } = site;
  const { R, rnd } = G;
  const toPx = (p) => [p[0] * CELL, p[1] * CELL];
  let last = null;
  for (const p of site.roadPaving || []) {
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 2.6 * CELL) continue;
    last = p;
    if (R() < 0.35) continue;
    site.put('rug', 'rnPaving', p[0] + rnd(-12, 12), p[1] + rnd(-12, 12), { v: 3 * G.int(500), rot: G.int(4) * 90 });
  }
  const e = site.spots.entrance || site.center;
  const other = SIDES.filter((s) => s !== site.roadSide && !site.forest.some((f) => f.side === s && f.depth > 3.5));
  const side2 = other.length ? other[G.int(other.length)] : SIDES.find((s) => s !== site.roadSide);
  // Ziel: Bresche (Stumpf oder verschwundene Mauer) oder Tür, möglichst zur gewählten Seite hin und weg vom Haupteingang
  const edgeD = (x, y) => (side2 === 'n' ? y : side2 === 's' ? site.rows - y : side2 === 'w' ? x : site.cols - x);
  const cands = [];
  for (const w of site.wallRuns) {
    if (w.cls < 2 || w.pier || w.tower || w.arc) continue;
    const x = (w.x1 + w.x2) / 2 / CELL;
    const y = (w.y1 + w.y2) / 2 / CELL;
    cands.push([x, y]);
  }
  for (const d of site.doors) cands.push([d.x, d.y]);
  if (site.spots.entrance2) cands.push(site.spots.entrance2);
  const good = cands.filter(([x, y]) => Math.hypot(x - e[0], y - e[1]) > 5 && x > 0.5 && y > 0.5 && x < site.cols - 0.5 && y < site.rows - 0.5);
  if (!good.length) return;
  good.sort((a, b) => edgeD(...a) - edgeD(...b));
  const tgt = good[Math.min(good.length - 1, G.int(2))];
  const from = side2 === 'n' ? [tgt[0] + rnd(-4, 4), -1] : side2 === 's' ? [tgt[0] + rnd(-4, 4), site.rows + 1] : side2 === 'w' ? [-1, tgt[1] + rnd(-4, 4)] : [site.cols + 1, tgt[1] + rnd(-4, 4)];
  const pts = smoothLine(meanderPath(R, toPx(from), toPx(tgt), { amp: 0.8 * CELL }), 2);
  scene.paths.push({ k: 'brush', r: 13, pts });
  site.paths.push({ pts, r: 13, use: 0.5 });
  site.trail = { side: side2, pts, tgt };
}

/** Freie Stelle nahe p (Felder) für etwas mit Halbmesser r (px); null, wenn nichts passt. */
function freeNear(site, p, r, kinds = ['wall', 'low', 'stub', 'hole', 'water', 'prop', 'mound', 'stairs'], maxD = 5.2) {
  const { G, occ, W, H } = site;
  for (let k = 0; k < 40; k++) {
    const d = k === 0 ? 0 : Math.min(maxD, 0.4 + k * 0.12) * CELL;
    const a = G.rnd(0, 6.283);
    const x = p[0] * CELL + Math.cos(a) * d;
    const y = p[1] * CELL + Math.sin(a) * d;
    if (x < r || y < r || x > W - r || y > H - r) continue;
    if (!occ.hit(x, y, r, kinds)) return [x, y];
  }
  return null;
}

/** Glanzstücke (höchstens drei): umgestürzte Statue, Gruft-Einbruch (schon gesetzt), umgestürzter Turm, Opferaltar, Brunnen, Lagerfeuer. */
function setPieces(site) {
  const { G, occ, scene } = site;
  const { R, rnd, int } = G;
  const sp = site.params.set_pieces || [];
  const S = site.spots;
  // Ohne Glanzstücke: wenigstens ein Blickpunkt (Altar im Heiligtum, Statue im Hof)
  if (!sp.includes('altar_offerings') && S.altar && site.kind !== 'stone_circle' && site.kind !== 'keep') {
    const p = freeNear(site, S.altar, 50, undefined, 2.2);
    if (p) (site.put('low', 'rnAltarBroken', p[0], p[1], { rot: Math.round(rnd(-10, 10)) + int(2) * 180 }), occ.add(p[0], p[1], 150, 90, 0, 'prop', 'altar'));
  }
  // Tempel: Opferaltar im Vorhof
  if (site.kind === 'temple' && S.sacrifice && !sp.includes('altar_offerings') && R() < 0.7) {
    const p = freeNear(site, S.sacrifice, 55, undefined, 2.5);
    if (p && Math.hypot(p[0] / CELL - S.altar[0], p[1] / CELL - S.altar[1]) > 3) (site.put('low', 'rnAltarBroken', p[0], p[1], { rot: int(4) * 90 }), occ.add(p[0], p[1], 150, 90, 0, 'prop', 'altar'));
  }
  if (sp.includes('toppled_statue') && S.statue) {
    const p = freeNear(site, S.statue, 80);
    if (p) {
      const rot = int(4) * 90 + Math.round(rnd(-20, 20));
      site.put('low', 'fallenStatue', p[0], p[1], { rot });
      occ.add(p[0], p[1], 230, 100, rot, 'prop', 'statue');
      site.focal2 = p;
    }
  } else if (!sp.length && S.statue && site.kind !== 'stone_circle' && R() < 0.5) {
    const p = freeNear(site, S.statue, 50);
    if (p) (site.put('tall', 'statue', p[0], p[1], { rot: int(4) * 90 }), occ.add(p[0], p[1], 84, 84, 0, 'wall', 'statue'));
  }
  if (sp.includes('altar_offerings') && S.altar) {
    const p = freeNear(site, S.altar, 60);
    if (p) {
      site.put('low', 'rnOfferings', p[0], p[1], { rot: int(2) * 180 });
      occ.add(p[0], p[1], 140, 92, 0, 'prop', 'altar');
      for (let i = 0; i < 3; i++) site.put('rug', 'flowers', p[0] + rnd(-90, 90), p[1] + rnd(-80, 80), { rot: int(360) });
      site.put('low', 'candles', p[0] + rnd(-70, 70), p[1] + (R() < 0.5 ? -65 : 65));
    }
  }
  if (sp.includes('well') && S.well) {
    const p = freeNear(site, S.well, 66);
    if (p) (site.put('low', 'rnWellRuin', p[0], p[1], { rot: int(360) }), occ.add(p[0], p[1], 120, 120, 0, 'prop', 'well'));
  }
  if (sp.includes('campfire')) {
    const base = S.focal2 || S.camp || S.focal;
    const p = freeNear(site, base, 90);
    if (p) campfire(site, p, 2);
  }
  if (sp.includes('fallen_tower') && S.tower) fallenTower(site);
  void scene;
}

/** Lagerfeuer mit Sitzstämmen und Schlafrollen. */
function campfire(site, p, beds = 2) {
  const { G, occ, scene } = site;
  const { rnd, int } = G;
  site.fire = p;
  site.put('low', 'campfire', p[0], p[1]);
  occ.add(p[0], p[1], 80, 80, 0, 'prop', 'fire');
  scene.grounds.push({ k: 'brush', g: 'ash', r: 40, pts: [[Math.round(p[0]), Math.round(p[1])]] });
  const a0 = rnd(0, 6.283);
  for (let i = 0; i < 2 + beds; i++) {
    const a = a0 + (i / (2 + beds)) * 6.283 + rnd(-0.2, 0.2);
    const d = rnd(95, 120);
    const x = p[0] + Math.cos(a) * d;
    const y = p[1] + Math.sin(a) * d;
    if (occ.hit(x, y, 26, ['wall', 'low', 'hole', 'water'])) continue;
    if (i < 2) site.put('low', i ? 'stump' : 'fallenLog', x, y, { rot: Math.round((a * 180) / Math.PI) + 90, s: i ? 0.8 : 0.6 });
    else site.put('low', 'bedroll', x + Math.cos(a) * 30, y + Math.sin(a) * 30, { rot: Math.round((a * 180) / Math.PI) - 90, v: int(3) });
    occ.add(x, y, 60, 50, 0, 'prop', 'seat');
  }
}

/** Umgestürzter Turm: Stumpf mit Bresche, die Trommeln des Schafts liegen in einer Reihe (Rampe auf die Mauer). */
function fallenTower(site) {
  const { G, occ } = site;
  const { R, rnd, int } = G;
  const S = site.spots;
  // Ein Rundturm der Anlage fällt, sonst ein Glockenturm neben dem Bau – der erste, für den sich eine Fallrichtung findet
  const cands = site.objs.tall.filter((q) => q.t === 'rnTowerRing').map((q) => ({ base: [q.x, q.y], r: ringSpec(q.v).r, obj: q }));
  const free = freeNear(site, S.tower, 120, ['wall', 'low', 'stub', 'hole', 'water', 'prop', 'stairs']);
  if (free) cands.push({ base: free, r: 105, obj: null });
  // Fallrichtung: der Schaft liegt als Rampe bis an eine Mauer heran (gern zur Anlage hin), sonst ins Freie; er
  // kreuzt keine stehende Mauer und kein Loch
  const c = [site.center[0] * CELL, site.center[1] * CELL];
  let best = null;
  let base;
  let r;
  let ringObj;
  for (const cand of cands) {
    const toC = Math.atan2(c[1] - cand.base[1], c[0] - cand.base[0]);
    for (let i = 0; i < 16; i++) {
      const ang = toC + (i / 16) * 2 * Math.PI + rnd(-0.1, 0.1);
      let len = 0;
      let wallHit = false;
      for (let d = cand.r + 70; d < cand.r + 680; d += 20) {
        const x = cand.base[0] + Math.cos(ang) * d;
        const y = cand.base[1] + Math.sin(ang) * d;
        if (x < 50 || y < 50 || x > site.W - 50 || y > site.H - 50) break;
        if (occ.hit(x, y, 48, ['wall'])) {
          wallHit = true;
          break;
        }
        if (occ.hit(x, y, 45, ['hole', 'stairs', 'water', 'prop', 'ritual'])) break;
        len = d - cand.r - 20;
      }
      const n = Math.floor(len / 150);
      const sc = Math.min(n, 4) + (wallHit && n >= 2 ? 1.5 : 0) - Math.abs(Math.atan2(Math.sin(ang - toC), Math.cos(ang - toC))) * 0.3;
      if (n >= 2 && (!best || sc > best.sc)) best = { ang, n, sc };
    }
    if (best) {
      ({ base, r, obj: ringObj } = cand);
      break;
    }
  }
  if (!best) return;
  const a = best.ang;
  const rot = Math.round((a * 180) / Math.PI);
  if (ringObj) {
    ringObj.v = (ringObj.v % 17) + 17 * (3 + 4 * int(200));
    ringObj.rot = rot;
  } else {
    site.put('tall', 'rnTowerRing', base[0], base[1], { v: 2 + 17 * (3 + 4 * int(200)), rot });
    occ.add(base[0], base[1], 2 * r, 2 * r, 0, 'wall', 'tower');
  }
  let d = r + 20;
  for (let i = 0; i < Math.min(best.n, 3); i++) {
    const len = [110, 140, 170][int(3)];
    if (d + len + 15 > r + 20 + best.n * 150 + 30) break;
    d += len / 2 + 15;
    const x = base[0] + Math.cos(a) * d + rnd(-10, 10);
    const y = base[1] + Math.sin(a) * d + rnd(-10, 10);
    const rr = rot + Math.round(rnd(-10, 10));
    site.put('low', 'rnTowerFallen', x, y, { rot: rr, v: [110, 140, 170].indexOf(len) + 4 * int(3) + 12 * int(50) });
    occ.add(x, y, len, 130, rr, 'low', 'towerFallen');
    const side = R() < 0.5 ? -1 : 1;
    site.put('rubble', 'rnRubble', x + Math.cos(a + 1.57) * rnd(70, 100) * side, y + Math.sin(a + 1.57) * rnd(70, 100) * side, { v: int(2) + 3 * int(300), rot: rot + (side > 0 ? 0 : 180) });
    d += len / 2;
  }
  site.hazard = site.hazard || [base[0] / CELL, base[1] / CELL];
}

/** Spuren der Bewohner: Banditen (Lager, Barrikaden, Ausguck), Tiere (Lager, Knochen, Wechsel), Kult (Ritualkreis). */
function inhabitants(site) {
  const { G, occ, scene, params } = site;
  const { R, rnd, int } = G;
  const who = params.inhabitants || 'none';
  if (who === 'none') return;
  const S = site.spots;
  const pathTo = (p, r = 15, use = 1) => {
    const e = site.spots.entrance;
    if (!e) return;
    const pts = smoothLine(meanderPath(R, [e[0] * CELL, e[1] * CELL], p, { amp: 0.3 * CELL }), 2);
    scene.paths.push({ k: 'brush', r, pts });
    site.paths.push({ pts, r, use });
  };
  if (who === 'bandits') {
    const p = site.fire || freeNear(site, S.camp || S.focal, 100);
    if (!p) return;
    if (!site.fire) campfire(site, p, 3);
    pathTo(p, 15, 1);
    // Vorräte an der nächsten Wand, Zelt, Waffenständer
    for (const t of ['crate', 'barrel', 'sack', 'crate', 'barrel']) {
      const q = freeNear(site, [p[0] / CELL + rnd(-2.5, 2.5), p[1] / CELL + rnd(-2.5, 2.5)], 32);
      if (q) (site.put('low', t, q[0], q[1], { rot: int(360) }), occ.add(q[0], q[1], 60, 60, 0, 'prop', t));
    }
    const tq = freeNear(site, [p[0] / CELL + rnd(-3, 3), p[1] / CELL + rnd(-3, 3)], 95);
    if (tq) (site.put('low', 'tent', tq[0], tq[1], { rot: int(4) * 90 }), occ.add(tq[0], tq[1], 150, 190, 0, 'prop', 'tent'));
    const wq = freeNear(site, [p[0] / CELL + rnd(-2, 2), p[1] / CELL + rnd(-2, 2)], 70);
    if (wq) (site.put('low', 'weaponRack', wq[0], wq[1], { rot: int(4) * 90 }), occ.add(wq[0], wq[1], 150, 44, 0, 'prop', 'rack'));
    // Barrikaden in Breschen (Stümpfe und verschwundene Mauern an der Außenseite) – zur Zufahrt hin
    const e = S.entrance;
    const breaches = site.wallRuns.filter((w) => (w.cls === 2 || w.cls === 3) && !w.timber && Math.hypot(w.x2 - w.x1, w.y2 - w.y1) >= 100 && Math.hypot(w.x2 - w.x1, w.y2 - w.y1) <= 280)
      .sort((a, b) => Math.hypot((a.x1 + a.x2) / 2 - e[0] * CELL, (a.y1 + a.y2) / 2 - e[1] * CELL) - Math.hypot((b.x1 + b.x2) / 2 - e[0] * CELL, (b.y1 + b.y2) / 2 - e[1] * CELL));
    for (const w of breaches.slice(0, 2)) {
      const x = (w.x1 + w.x2) / 2;
      const y = (w.y1 + w.y2) / 2;
      const rot = Math.round((Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI);
      site.put('low', 'rnBarricade', x, y, { rot: rot + (R() < 0.5 ? 0 : 180) });
      occ.add(x, y, 150, 60, rot, 'low', 'barricade');
    }
    // Ausguck auf der höchsten langen Mauer
    const tall = site.wallRuns.filter((w) => w.cls === 0 && !w.pier && !w.tower && !w.arc && Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 180).sort((a, b) => b.raw - a.raw)[0];
    if (tall) {
      const x = (tall.x1 + tall.x2) / 2;
      const y = (tall.y1 + tall.y2) / 2;
      const rot = Math.round((Math.atan2(tall.y2 - tall.y1, tall.x2 - tall.x1) * 180) / Math.PI);
      const inner = [Math.sin((rot * Math.PI) / 180), -Math.cos((rot * Math.PI) / 180)];
      const toC = (site.center[0] * CELL - x) * inner[0] + (site.center[1] * CELL - y) * inner[1] > 0 ? 1 : -1;
      // Plattform auf der Krone, Leiter zur Innenseite
      site.put('tall', 'rnLookout', x + inner[0] * toC * 40, y + inner[1] * toC * 40, { rot: Math.round((Math.atan2(inner[1] * toC, inner[0] * toC) * 180) / Math.PI) - 90 });
    }
    // Wachen-Banner am Eingang
    const bq = freeNear(site, [e[0] + rnd(-1, 1), e[1] + rnd(-1, 1)], 30);
    if (bq && R() < 0.6) site.put('low', 'banner', bq[0], bq[1], { rot: int(360) });
  } else if (who === 'beasts') {
    // Lager im geschütztesten Winkel, Knochen verstreut, ein Wechsel (Pfad) hinaus
    const p = freeNear(site, S.lair || S.camp || S.focal, 70);
    if (!p) return;
    site.put('rug', 'rnNest', p[0], p[1], { rot: int(360) });
    occ.add(p[0], p[1], 130, 100, 0, 'prop', 'nest');
    for (let i = 0; i < 5 + int(4); i++) {
      const q = freeNear(site, [p[0] / CELL + rnd(-3.5, 3.5), p[1] / CELL + rnd(-3.5, 3.5)], 30);
      if (q) site.put('rug', R() < 0.3 ? 'skulls' : 'bones', q[0], q[1], { rot: int(360), s: R() < 0.5 ? 0.8 : 1 });
    }
    for (let i = 0; i < 2; i++) {
      const q = freeNear(site, [p[0] / CELL + rnd(-2, 2), p[1] / CELL + rnd(-2, 2)], 40);
      if (q) site.put('rug', i || site.biome === 'desert' || site.biome === 'tundra' ? 'pebbles' : 'leafPile', q[0], q[1], { rot: int(360), s: 0.75 });
    }
    const tr = site.trail;
    if (tr) {
      const pts = smoothLine(meanderPath(R, [tr.tgt[0] * CELL, tr.tgt[1] * CELL], p, { amp: 0.4 * CELL }), 2);
      scene.paths.push({ k: 'brush', r: 11, pts });
      site.paths.push({ pts, r: 11, use: 0.7 });
    }
  } else if (who === 'cult') {
    const c = S.ritual || S.focal;
    const p = freeNear(site, c, 115);
    if (!p) return;
    site.put('rug', 'magicCircle', p[0], p[1], { rot: int(360), v: int(4) });
    occ.add(p[0], p[1], 220, 220, 0, 'ritual', 'circle');
    scene.grounds.push({ k: 'brush', g: 'ash', r: 70, pts: [[Math.round(p[0]), Math.round(p[1])]] });
    // Feuerschalen im Viereck, Kerzen, Schädel, Banner
    const a0 = rnd(0, 1.57);
    for (let i = 0; i < 4; i++) {
      const a = a0 + (i * Math.PI) / 2;
      const x = p[0] + Math.cos(a) * 150;
      const y = p[1] + Math.sin(a) * 150;
      if (occ.hit(x, y, 26, ['wall', 'low', 'hole', 'water'])) continue;
      site.put('low', 'torch', x, y);
      occ.add(x, y, 54, 54, 0, 'prop', 'torch');
    }
    for (let i = 0; i < 5; i++) {
      const a = rnd(0, 6.283);
      site.put('low', 'candles', p[0] + Math.cos(a) * rnd(60, 100), p[1] + Math.sin(a) * rnd(60, 100), { rot: int(360) });
    }
    for (let i = 0; i < 2; i++) {
      const q = freeNear(site, [p[0] / CELL + rnd(-3, 3), p[1] / CELL + rnd(-3, 3)], 30);
      if (q) site.put('rug', 'skulls', q[0], q[1], { rot: int(360), s: 0.8 });
    }
    for (let i = 0; i < 2; i++) {
      const q = freeNear(site, [p[0] / CELL + rnd(-3, 3), p[1] / CELL + rnd(-3, 3)], 26);
      if (q) site.put('low', 'banner', q[0], q[1], { rot: int(360) });
    }
    const gq = freeNear(site, [p[0] / CELL + rnd(-4, 4), p[1] / CELL + rnd(-4, 4)], 60);
    if (gq) site.put('rug', 'glyph', gq[0], gq[1], { rot: int(360) });
    pathTo(p, 14, 1);
    for (let i = 0; i < 2; i++) {
      const q = freeNear(site, [p[0] / CELL + rnd(-4, 4), p[1] / CELL + rnd(-4, 4)], 40);
      if (q) site.put('low', 'bedroll', q[0], q[1], { rot: int(360), v: int(3) });
    }
  }
}

/**
 * Verstreute Reste rund um die Anlage (Nebengebäude, Säulen, Schutt, einzelne Steine): füllen die Umgebung mit
 * Deckung und Geschichte, dichter nahe der Anlage, nie im Wald oder auf Wegen.
 */
function outliers(site) {
  const { G, occ, W, H, kind } = site;
  const { R, rnd, int } = G;
  const n = Math.round(((site.cols * site.rows) / 260) * rnd(0.7, 1.3));
  const b = site.box;
  const boxDist = (x, y) => Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h));
  let made = 0;
  for (let t = 0; t < 120 && made < n; t++) {
    const x = rnd(1.5, site.cols - 1.5);
    const y = rnd(1.5, site.rows - 1.5);
    const d = boxDist(x, y);
    if (d < 1.2 || d > 9 || R() > 1.2 - d / 9) continue;
    if (site.forestDist(x, y) < 1 || site.pathUse(x * CELL, y * CELL) > 0.2) continue;
    if (occ.hit(x * CELL, y * CELL, 1.6 * CELL, ['wall', 'low', 'stub', 'hole', 'water', 'prop', 'stairs', 'ritual', 'field', 'mound', 'tree'])) continue;
    const px = x * CELL;
    const py = y * CELL;
    const q = R();
    if (kind === 'stone_circle') {
      if (q < 0.45) {
        site.put('tall', 'rnMonolith', px, py, { rot: int(360), s: Math.round(rnd(0.75, 1.05) * 100) / 100 });
        occ.add(px, py, 56, 42, 0, 'wall', 'stone');
        if (R() < 0.4) (site.put('tall', 'rnMonolith', px + rnd(60, 90), py + rnd(-30, 30), { rot: int(360), s: 0.8 }), occ.add(px + 75, py, 50, 40, 0, 'wall', 'stone'));
      } else if (q < 0.75) {
        site.put('low', 'rnMonolithFallen', px, py, { rot: int(360), v: int(1500) });
        occ.add(px, py, 120, 46, 0, 'low', 'stone');
      } else {
        site.put('veg', 'boulders', px, py, { rot: int(360), s: 0.6 });
        occ.add(px, py, 90, 70, 0, 'veg', 'cairn');
      }
    } else if (q < 0.4) {
      // Mauerwinkel eines verschwundenen Nebenbaus
      const th = kind === 'village' ? 0 : 1;
      const l1 = rnd(1.5, 3) * CELL;
      const l2 = rnd(1, 2.2) * CELL;
      const sx = R() < 0.5 ? 1 : -1;
      const sy = R() < 0.5 ? 1 : -1;
      const tp = R() < 0.5 ? 'rnWallLow' : 'rnWallStub';
      if (px + Math.min(0, sx) * l1 < 30 || px + Math.max(0, sx) * l1 > W - 30 || py + Math.min(0, sy) * l2 < 30 || py + Math.max(0, sy) * l2 > H - 30) continue;
      site.put('wallLow', tp, px + (sx * l1) / 2, py, { rot: 0, v: wallV({ len: l1, ends: sx > 0 ? 2 : 1, th, ivy: int(2), seed: int(64) }) });
      site.put('wallLow', R() < 0.5 ? 'rnWallStub' : tp, px, py + (sy * l2) / 2, { rot: 90, v: wallV({ len: l2, ends: sy > 0 ? 2 : 1, th, seed: int(64) }) });
      occ.add(px + (sx * l1) / 2, py, l1, 38, 0, 'low', 'outlier');
      occ.add(px, py + (sy * l2) / 2, 38, l2, 0, 'low', 'outlier');
      if (R() < 0.6) site.put('rubble', 'rnRubble', px + sx * rnd(40, 90), py + sy * rnd(50, 90), { v: int(2) + 3 * int(300), rot: int(4) * 90 });
    } else if (q < 0.65 && (kind === 'temple' || kind === 'monastery')) {
      // Säulenstumpf mit Trommeln
      site.put('low', 'rnColumnStump', px, py, { rot: int(4) * 90 });
      occ.add(px, py, 56, 56, 0, 'low', 'column');
      const a = rnd(0, 6.283);
      for (let i = 0; i < 1 + int(3); i++) {
        const dd = 80 + i * 70 + rnd(0, 15);
        site.put('low', 'rnDrum', px + Math.cos(a) * dd, py + Math.sin(a) * dd, { rot: Math.round((a * 180) / Math.PI + rnd(-20, 20)), v: int(300) });
      }
    } else {
      // Schuttkegel mit Unkraut
      site.put('rubble', 'rnRubble', px, py, { v: 1 + int(2) + 3 * int(300), rot: int(360) });
      occ.add(px, py, 140, 90, 0, 'rubble', 'outlier');
      for (let i = 0; i < 2; i++) site.put('veg', 'rnWeeds', px + rnd(-70, 70), py + rnd(-60, 60), { rot: int(360) });
    }
    made++;
  }
  void W;
  void H;
}

// --- Bewuchs ------------------------------------------------------------------------------------------------------------

/** Pflanzen nach dem Bewuchsfeld: Bäume nur im aufgebrochenen Boden, Büsche in Gruppen, Unkraut an Mauerfüßen. */
function vegetation(site) {
  const { G, occ, biome, decay, scene, W, H } = site;
  const { R, rnd, int } = G;
  const og = site.ogAt;
  const blocked = (x, y, r, kinds = ['wall', 'low', 'hole', 'water', 'prop', 'stairs', 'ritual', 'field', 'mound', 'veg', 'tree']) => x < 10 || y < 10 || x > W - 10 || y > H - 10 || occ.hit(x, y, r, kinds) || site.pathUse(x, y) > 0.5;
  // Bäume durch den aufgebrochenen Boden (0–3), auch in Höfen und Gärten
  const nT = clamp(Math.round(decay * 3.2 * site.bf * rnd(0.4, 1.1)), 0, 3);
  const cand = [...site.lost.map(([x, y]) => [x * CELL, y * CELL]), ...site.courts.flatMap((c) => Array.from({ length: 6 }, () => [(c.x + R() * c.w) * CELL, (c.y + R() * c.h) * CELL]))];
  // mischen (Fisher-Yates mit der Zufallsquelle – sort() mit Zufallsvergleich hängt von der JS-Engine ab)
  for (let i = cand.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [cand[i], cand[j]] = [cand[j], cand[i]];
  }
  let trees = 0;
  for (const [x, y] of cand) {
    if (trees >= nT) break;
    if (blocked(x, y, 45, ['wall', 'hole', 'water', 'prop', 'stairs', 'ritual', 'tree'])) continue;
    if (occ.gap(x, y, 90, ['wall']) < 60) continue;
    site.put('top', 'tree', x, y, { s: Math.round(rnd(0.7, 1.1) * 100) / 100 });
    occ.add(x, y, 34, 34, 0, 'tree', 'tree');
    site.put('rug', 'roots', x + rnd(-20, 20), y + rnd(-20, 20), { rot: int(360), s: 0.9 });
    trees++;
  }
  // Unkraut und Gras an Mauerfüßen
  for (const w of site.wallRuns) {
    if (w.cls > 2 || w.pier || w.tower) continue;
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const nx = -(w.uy || 0);
    const ny = w.ux || 0;
    for (let t = rnd(20, 60); t < L; t += rnd(55, 95)) {
      const s = R() < 0.5 ? 1 : -1;
      const x = w.x1 + (w.x2 - w.x1) * (t / L) + nx * s * (w.thPx / 2 + rnd(6, 18));
      const y = w.y1 + (w.y2 - w.y1) * (t / L) + ny * s * (w.thPx / 2 + rnd(6, 18));
      if (R() > og(x, y) * 1.1) continue;
      if (x < 10 || y < 10 || x > W - 10 || y > H - 10 || site.pathUse(x, y) > 0.5) continue;
      site.put('veg', 'rnWeeds', x, y, { rot: int(360), s: Math.round(rnd(0.8, 1.25) * 100) / 100 });
    }
  }
  // Moos in schattigen Ecken der Böden
  for (const [cx, cy] of site.lost.concat(site.lost.length ? [] : [])) {
    const x = cx * CELL + rnd(-20, 20);
    const y = cy * CELL + rnd(-20, 20);
    if (biome !== 'desert' && biome !== 'tundra' && R() < og(x, y) * 0.45 && !blocked(x, y, 20, ['wall', 'hole', 'water'])) site.put('rug', 'mossPatch', x, y, { rot: int(360), s: Math.round(rnd(0.7, 1.2) * 100) / 100 });
  }
  // Buschgruppen (groß-mittel-klein) an den Stellen mit dem meisten Bewuchs
  const grid = [];
  for (let y = 0.5; y < site.rows; y += 1) for (let x = 0.5; x < site.cols; x += 1) grid.push([x * CELL + rnd(-25, 25), y * CELL + rnd(-25, 25)]);
  const wts = grid.map(([x, y]) => (site.forestDist(x / CELL, y / CELL) < 0.3 ? 0 : og(x, y) ** 2.2));
  const nClusters = Math.round(((site.cols * site.rows) / 55) * clamp(site.bf, 0.3, 1.2) * (0.6 + decay * 0.6));
  const seeds = [];
  for (let k = 0; k < nClusters * 6 && seeds.length < nClusters; k++) {
    const i = int(grid.length);
    if (R() > wts[i]) continue;
    const [x, y] = grid[i];
    if (seeds.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 3 * CELL)) continue;
    if (blocked(x, y, 40)) continue;
    seeds.push([x, y]);
  }
  const dry = biome === 'desert';
  const snow = biome === 'tundra';
  for (const [x, y] of seeds) {
    const big = dry ? 'rock' : 'bush';
    site.put('veg', big, x, y, { s: Math.round(rnd(0.85, 1.25) * 100) / 100, rot: dry ? int(360) : 0 });
    occ.add(x, y, 60, 60, 0, 'veg', 'bush');
    for (let i = 0; i < 1 + int(3); i++) {
      const a = rnd(0, 6.283);
      const d = rnd(45, 85);
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      if (blocked(px, py, 22)) continue;
      const t = dry ? (R() < 0.5 ? 'rock' : 'rnWeeds') : snow ? (R() < 0.5 ? 'bush' : 'rock') : R() < 0.65 ? 'bush' : R() < 0.5 ? 'fern' : 'thornBush';
      site.put('veg', t, px, py, { s: Math.round((t === 'bush' ? rnd(0.45, 0.75) : t === 'rock' ? rnd(0.35, 0.6) : rnd(0.8, 1.1)) * 100) / 100, rot: t === 'bush' ? 0 : int(360) });
      occ.add(px, py, 36, 36, 0, 'veg', 'bush');
    }
    for (let i = 0; i < 2; i++) {
      const px = x + rnd(-90, 90);
      const py = y + rnd(-90, 90);
      if (!blocked(px, py, 15)) site.put('veg', 'rnWeeds', px, py, { rot: int(360) });
    }
    if ((biome === 'meadow' || biome === 'shire') && R() < 0.5) site.put('rug', 'flowers', x + rnd(-80, 80), y + rnd(-80, 80), { rot: int(360) });
  }
  // Wiese: kleine Gruppen aus Unkraut, Blumen, Steinchen und einzelnen Steinen – in Haufen, nicht gleichmäßig
  const nzM = noiseField(G.int(1e9), 4 * CELL);
  const nM = Math.round((site.cols * site.rows) / 22);
  for (let k = 0; k < nM; k++) {
    const x = rnd(0.5, site.cols - 0.5) * CELL;
    const y = rnd(0.5, site.rows - 0.5) * CELL;
    if (nzM(x, y) < 0.5 || site.forestDist(x / CELL, y / CELL) < 0 || blocked(x, y, 30)) continue;
    const pick = R();
    const t = pick < 0.4 ? 'rnWeeds' : pick < 0.6 ? (dry || snow ? 'pebbles' : 'flowers') : pick < 0.8 ? 'pebbles' : 'rock';
    site.put(t === 'flowers' || t === 'pebbles' ? 'rug' : 'veg', t, x, y, { rot: int(360), s: t === 'rock' ? Math.round(rnd(0.3, 0.55) * 100) / 100 : 1 });
  }
  // Umgebung als Haut: Schneewehen, Sumpfpfützen und Schilf, Pilzkreis und Kristalle
  if (snow) {
    for (const w of site.wallRuns) {
      if (w.cls > 1 || R() < 0.5) continue;
      const mx = (w.x1 + w.x2) / 2;
      const my = (w.y1 + w.y2) / 2;
      scene.grounds.push({ k: 'brush', g: 'snow', r: Math.round(rnd(40, 70)), pts: [[Math.round(mx + rnd(-30, 30)), Math.round(my + rnd(10, 40))]] });
    }
  }
  if (biome === 'swamp') {
    for (let i = 0, made = 0; i < 40 && made < 3 + int(3); i++) {
      const p = grid[int(grid.length)];
      const r = rnd(50, 110);
      if (blocked(p[0], p[1], r + 40) || occ.gap(p[0], p[1], 3 * CELL, ['wall', 'low', 'stub', 'rubble', 'prop']) < r + 50 || site.rooms.some((rm) => rm.floor && p[0] / CELL > rm.x - 1 && p[0] / CELL < rm.x + rm.w + 1 && p[1] / CELL > rm.y - 1 && p[1] / CELL < rm.y + rm.h + 1) || site.forestDist(p[0] / CELL, p[1] / CELL) < 0) continue;
      scene.water.push({ k: 'brush', r: Math.round(r), pts: [[Math.round(p[0]), Math.round(p[1])], [Math.round(p[0] + rnd(-60, 60)), Math.round(p[1] + rnd(-40, 40))]] });
      occ.add(p[0], p[1], r * 2 + 40, r * 2, 0, 'water', 'pool');
      for (let k = 0; k < 3; k++) {
        const a = rnd(0, 6.283);
        site.put('veg', 'reeds', p[0] + Math.cos(a) * (r + 20), p[1] + Math.sin(a) * (r + 10), { rot: int(360) });
      }
      scene.grounds.push({ k: 'brush', g: 'mud', r: Math.round(r + 50), pts: [[Math.round(p[0]), Math.round(p[1])]] });
      made++;
    }
    for (const [cx, cy] of site.lost) if (R() < 0.12) site.put('rug', 'puddle', cx * CELL, cy * CELL, { rot: int(360), s: 0.7 });
  }
  if (biome === 'magic') {
    const p = freeNear(site, [site.center[0] + rnd(-6, 6), site.center[1] + rnd(-5, 5)], 70);
    if (p) site.put('rug', 'fairyRing', p[0], p[1], { rot: int(360) });
    for (let i = 0; i < 2; i++) {
      const q = freeNear(site, [site.center[0] + rnd(-5, 5), site.center[1] + rnd(-4, 4)], 40);
      if (q) site.put('low', 'crystal', q[0], q[1], { rot: int(360), s: 0.8 });
    }
  }
}

/** Waldrand: große Bäume locker (Poisson), Strauchgürtel und junge Bäume an der Grenze, Waldboden darunter. */
function forest(site) {
  const { G, occ, biome, scene, W, H } = site;
  const { R, rnd, int } = G;
  const dry = biome === 'desert';
  const blocked = (x, y, r) => occ.hit(x, y, r, ['wall', 'low', 'stub', 'hole', 'water', 'prop', 'stairs', 'ritual', 'field', 'mound', 'tree']) || site.pathUse(x, y) > 0.3 || inBox(site, x / CELL, y / CELL, -0.3);
  const gap = dry ? 3.4 * CELL : 1.55 * CELL;
  const pts = poisson(R, -0.5 * CELL, -0.5 * CELL, W + CELL, H + CELL, gap, (x, y) => site.forestDist(x / CELL, y / CELL) < -0.2 && !blocked(x, y, 40), 600);
  for (const [x, y] of pts) {
    const cx = clamp(x, 4, W - 4);
    const cy = clamp(y, 4, H - 4);
    const dead = (biome === 'swamp' && R() < 0.15) || (biome === 'tundra' && R() < 0.05);
    site.put('top', dead ? 'deadTree' : 'tree', cx, cy, { s: Math.round(rnd(0.85, 1.35) * 100) / 100 });
    occ.add(cx, cy, 34, 34, 0, 'tree', 'tree');
  }
  // Waldboden
  for (const f of site.forest) {
    const along = f.side === 'n' || f.side === 's';
    const n = Math.ceil((along ? W : H) / 180);
    const line = Array.from({ length: n + 1 }, (_, i) => {
      const t = (i / n) * (along ? W : H);
      const d = Math.max(0.6, site.forestDepth(f, along ? t / CELL : 0, along ? 0 : t / CELL) - 0.6) * CELL;
      return f.side === 'n' ? [t, d * 0.5] : f.side === 's' ? [t, H - d * 0.5] : f.side === 'w' ? [d * 0.5, t] : [W - d * 0.5, t];
    });
    if (!dry) scene.grounds.push({ k: 'brush', g: biome === 'tundra' ? 'snow' : 'forest', r: Math.round(Math.max(60, f.depth * CELL * 0.55)), pts: line.map((p) => p.map(Math.round)) });
  }
  // Strauchgürtel (1–3 Felder) an der Waldgrenze, mit Lücken
  const grid = [];
  for (let y = 0.25; y < site.rows; y += 0.7) for (let x = 0.25; x < site.cols; x += 0.7) grid.push([x, y]);
  const gapN = noiseField(G.int(1e9), 3 * CELL);
  for (const [gx, gy] of grid) {
    const fd = site.forestDist(gx, gy);
    if (fd < -0.4 || fd > 2.2) continue;
    if (gapN(gx * CELL, gy * CELL) < 0.42) continue;
    if (R() > (dry ? 0.12 : 0.55) * (1 - fd / 2.6)) continue;
    const x = gx * CELL + rnd(-20, 20);
    const y = gy * CELL + rnd(-20, 20);
    if (x < 6 || y < 6 || x > W - 6 || y > H - 6 || blocked(x, y, 30) || occ.hit(x, y, 30, ['veg'])) continue;
    const sap = !dry && R() < 0.12;
    const t = sap ? 'tree' : dry ? (R() < 0.6 ? 'rock' : 'rnWeeds') : biome === 'swamp' && R() < 0.3 ? 'reeds' : R() < 0.8 ? 'bush' : R() < 0.5 ? 'fern' : 'thornBush';
    site.put(sap ? 'top' : 'veg', t, x, y, { s: Math.round((sap ? rnd(0.45, 0.65) : t === 'bush' ? rnd(0.6, 1.1) : t === 'rock' ? rnd(0.4, 0.8) : rnd(0.8, 1.2)) * 100) / 100, rot: t === 'bush' || t === 'tree' ? 0 : int(360) });
    occ.add(x, y, 40, 40, 0, sap ? 'tree' : 'veg', 'belt');
  }
  // Wurzeln, Totholz und Laub am Waldrand
  for (let i = 0; i < Math.round(site.cols / 6); i++) {
    const [gx, gy] = grid[int(grid.length)];
    if (Math.abs(site.forestDist(gx, gy)) > 1.5) continue;
    const x = gx * CELL;
    const y = gy * CELL;
    if (blocked(x, y, 50)) continue;
    const t = dry ? 'boulders' : ['fallenLog', 'deadwood', 'stump', biome === 'tundra' ? 'deadwood' : 'leafPile'][int(4)];
    site.put('low', t, x, y, { rot: int(360), s: t === 'boulders' ? 0.7 : 1 });
    occ.add(x, y, 80, 50, 0, 'low', t);
  }
  // Ein einzelner mächtiger Baum im Offenen (Wegmarke), wenn Platz ist
  if (!dry && R() < 0.7) {
    for (let k = 0; k < 30; k++) {
      const x = rnd(2, site.cols - 2) * CELL;
      const y = rnd(2, site.rows - 2) * CELL;
      if (site.forestDist(x / CELL, y / CELL) < 2.5 || inBox(site, x / CELL, y / CELL, 1.5) || blocked(x, y, 120)) continue;
      site.put('top', 'tree', x, y, { s: Math.round(rnd(1.45, 1.75) * 100) / 100 });
      occ.add(x, y, 44, 44, 0, 'tree', 'landmark');
      site.put('rug', 'roots', x, y, { s: 1.3, rot: int(360) });
      break;
    }
  }
}

/** Felsgruppen (1 groß, 2–4 klein) und ein Hügel mit Felskante als Höhenstufe, oft über den Kartenrand. */
function rocksAndKnoll(site) {
  const { G, occ, scene, W, H, biome } = site;
  const { R, rnd, int } = G;
  const blocked = (x, y, r) => x < r || y < r || x > W - r || y > H - r || occ.hit(x, y, r, ['wall', 'low', 'stub', 'hole', 'water', 'prop', 'stairs', 'ritual', 'field', 'mound', 'tree', 'veg']) || site.pathUse(x, y) > 0.3 || inBox(site, x / CELL, y / CELL, 0.3);
  // Hügel: an einer Ecke, nicht auf der Anlage oder dem Weg
  if (R() < 0.75 && site.kind !== 'stone_circle') {
    for (let k = 0; k < 25; k++) {
      const cx = (R() < 0.5 ? rnd(-1, 4) : site.cols - rnd(-1, 4)) * CELL;
      const cy = (R() < 0.5 ? rnd(-1, 4) : site.rows - rnd(-1, 4)) * CELL;
      const r = rnd(2.2, 3.6) * CELL;
      const p2 = [cx + rnd(-1.5, 1.5) * CELL, cy + rnd(-1.5, 1.5) * CELL];
      const box = site.box;
      const hitsBox = [[cx, cy], p2].some(([x, y]) => x + r > (box.x - 1) * CELL && x - r < (box.x + box.w + 1) * CELL && y + r > (box.y - 1) * CELL && y - r < (box.y + box.h + 1) * CELL);
      if (hitsBox) continue;
      if ((site.roadPts || []).some((p) => lineDist([[cx, cy], p2], p[0], p[1]) < r + 40)) continue;
      if (occ.hit(cx, cy, r, ['wall', 'low', 'field'])) continue;
      scene.high.push({ k: 'brush', r: Math.round(r), lvl: 1, pts: [[Math.round(cx), Math.round(cy)], p2.map(Math.round)] });
      occ.add((cx + p2[0]) / 2, (cy + p2[1]) / 2, r * 1.6, r * 1.6, 0, 'mound', 'knoll');
      site.knoll = { c: [cx, cy], r };
      // Felsen an der Kante
      for (let i = 0; i < 3 + int(3); i++) {
        const a = rnd(0, 6.283);
        const x = cx + Math.cos(a) * r * rnd(0.85, 1.05);
        const y = cy + Math.sin(a) * r * rnd(0.85, 1.05);
        if (x < 20 || y < 20 || x > W - 20 || y > H - 20) continue;
        site.put('veg', 'rock', x, y, { s: Math.round(rnd(0.45, 0.9) * 100) / 100, rot: int(360) });
      }
      break;
    }
  }
  const nGroups = 2 + int(2) + (biome === 'desert' ? 2 : 0);
  for (let g = 0; g < nGroups; g++) {
    for (let k = 0; k < 20; k++) {
      const x = rnd(1.5, site.cols - 1.5) * CELL;
      const y = rnd(1.5, site.rows - 1.5) * CELL;
      if (blocked(x, y, 80) || site.forestDist(x / CELL, y / CELL) < -0.5) continue;
      if (R() < 0.5) site.put('veg', 'boulders', x, y, { rot: int(360), s: Math.round(rnd(0.7, 1) * 100) / 100 });
      else site.put('veg', 'rock', x, y, { s: Math.round(rnd(1.05, 1.4) * 100) / 100, rot: int(360) });
      occ.add(x, y, 110, 90, 0, 'veg', 'rocks');
      for (let i = 0; i < 2 + int(3); i++) {
        const px = x + rnd(-110, 110);
        const py = y + rnd(-90, 90);
        if (!blocked(px, py, 20)) site.put('veg', 'rock', px, py, { s: Math.round(rnd(0.35, 0.65) * 100) / 100, rot: int(360) });
      }
      break;
    }
  }
}

/** Deckung nachrüsten, wo ein großes Stück Freifläche weiter als drei Felder von jeder Deckung entfernt ist. */
export function addCover(site, spots) {
  const { G, occ, biome } = site;
  const { R, rnd, int } = G;
  let added = 0;
  for (const [cx, cy] of spots) {
    const x = cx * CELL + rnd(-20, 20);
    const y = cy * CELL + rnd(-20, 20);
    if (occ.hit(x, y, 60, ['wall', 'low', 'hole', 'water', 'prop', 'stairs', 'ritual', 'field', 'veg', 'tree']) || site.pathUse(x, y) > 0.5) continue;
    const ruinNear = occ.gap(x, y, 6 * CELL, ['wall', 'low', 'stub']) < 5 * CELL;
    if (ruinNear && R() < 0.6) {
      // ein verstreutes Mauerstück oder eine Säulentrommel
      const len = rnd(1.5, 3) * CELL;
      const rot = int(4) * 90;
      const fits = rot % 180 ? y - len / 2 > 20 && y + len / 2 < site.H - 20 : x - len / 2 > 20 && x + len / 2 < site.W - 20;
      if (R() < 0.5 && fits) site.put('wallLow', 'rnWallLow', x, y, { rot, v: wallV({ len, ends: 3, th: 1, ivy: int(2), seed: int(64) }) });
      else site.put('low', 'rnDrum', x, y, { rot: int(360), v: int(300) });
      occ.add(x, y, 120, 50, 0, 'low', 'cover');
    } else if (biome === 'desert' || R() < 0.45) {
      site.put('veg', 'boulders', x, y, { rot: int(360), s: Math.round(rnd(0.6, 0.85) * 100) / 100 });
      occ.add(x, y, 100, 80, 0, 'veg', 'cover');
    } else {
      site.put('veg', 'bush', x, y, { s: Math.round(rnd(0.9, 1.2) * 100) / 100 });
      site.put('veg', 'bush', x + rnd(-70, 70), y + rnd(-70, 70), { s: Math.round(rnd(0.5, 0.7) * 100) / 100 });
      occ.add(x, y, 90, 90, 0, 'veg', 'cover');
    }
    added++;
  }
  return added;
}
