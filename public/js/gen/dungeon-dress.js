// Kartengeneratoren „dungeon“ und „crypt“: gemeinsame Einrichtungsbausteine – Blickpunkt mit Podest an der Wand
// gegenüber dem Eingang, Säulenreihen, Reihen von Bänken und Tischen, Fackeln, Ecken, Streuung, Läufer.
// ctx: { plan, d (Dresser), R, sizeOf(t, v), p (Eckdaten), dir }
import { C, DIRS, clamp, ownSize, vFor, vLen } from './dungeon-core.js';

/** Größtes Rechteck eines Bereichs in Pixeln. */
export const mainRect = (reg) => {
  if (reg.circle && (!reg.rects.length || Math.PI * reg.circle.r ** 2 > Math.max(...reg.rects.map((r) => r.w * r.h)))) {
    const c = reg.circle;
    return { x: (c.cx - c.r) * C, y: (c.cy - c.r) * C, w: 2 * c.r * C, h: 2 * c.r * C, round: true };
  }
  const r = [...reg.rects].sort((a, b) => b.w * b.h - a.w * a.h)[0];
  return { x: r.x * C, y: r.y * C, w: r.w * C, h: r.h * C };
};

/** Türen eines Bereichs (Verbindungen mit Lage). */
export const doorsOf = (ctx, reg) => ctx.plan.links.filter((l) => (l.a === reg.id || l.b === reg.id) && l.at);

/** Wandseite gegenüber dem Haupteingang des Raums (k = 0 oben … 3 links). */
export function farSide(ctx, reg) {
  const ds = doorsOf(ctx, reg);
  const r = mainRect(reg);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const main = ds.find((l) => l === reg.inLink) || ds[0];
  if (!main) return r.w >= r.h ? 0 : 3;
  const vx = main.at.x - cx;
  const vy = main.at.y - cy;
  // Seite, in die der Vektor vom Eingang weg zeigt
  if (Math.abs(vx) / r.w > Math.abs(vy) / r.h) return vx > 0 ? 3 : 1;
  return vy > 0 ? 0 : 2;
}

/**
 * Punkt an der Wand k in der Mitte, um off nach innen gerückt. Nimmt das längste zusammenhängende Stück echter Wand
 * auf dieser Seite (ohne Türen und Nachbarräume); len = dessen Länge.
 */
export function wallMid(ctx, reg, k, off) {
  const r = mainRect(reg);
  if (reg.circle && r.round) {
    const c = reg.circle;
    const [dx, dy] = DIRS[k];
    return { x: c.cx * C + dx * (c.r * C - off), y: c.cy * C + dy * (c.r * C - off), rot: [0, 90, 180, 270][k], nx: -dx, ny: -dy, len: c.r * C };
  }
  const inRects = (q) => !reg.circle || reg.rects.some((rr) => q.cell[0] >= rr.x && q.cell[0] < rr.x + rr.w && q.cell[1] >= rr.y && q.cell[1] < rr.y + rr.h);
  const sp = ctx.d.wallSpots(reg).filter((q) => q.k === k && inRects(q));
  if (!sp.length) return null;
  // nach Wandlinie gruppieren, dann zusammenhängende Läufe
  const runs = [];
  const byLine = new Map();
  for (const q of sp) {
    const key = k % 2 ? q.x : q.y;
    if (!byLine.has(key)) byLine.set(key, []);
    byLine.get(key).push(q);
  }
  for (const list of byLine.values()) {
    list.sort((a, b) => (k % 2 ? a.y - b.y : a.x - b.x));
    let cur = [list[0]];
    for (let i = 1; i < list.length; i++) {
      const gap = k % 2 ? list[i].y - list[i - 1].y : list[i].x - list[i - 1].x;
      if (gap > C + 1) (runs.push(cur), (cur = []));
      cur.push(list[i]);
    }
    runs.push(cur);
  }
  // Türen auf der Wand zerteilen die Läufe nicht (sie liegen an Nachbarn) – Türvorplätze prüft put selbst
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  runs.sort((a, b) => b.length - a.length || Math.hypot((a[0].x + a[a.length - 1].x) / 2 - cx, (a[0].y + a[a.length - 1].y) / 2 - cy) - Math.hypot((b[0].x + b[b.length - 1].x) / 2 - cx, (b[0].y + b[b.length - 1].y) / 2 - cy));
  const run = runs[0];
  const a = run[0];
  const z = run[run.length - 1];
  const mx = (a.x + z.x) / 2;
  const my = (a.y + z.y) / 2;
  return { x: mx + a.nx * off, y: my + a.ny * off, rot: a.rot, nx: a.nx, ny: a.ny, len: run.length * C };
}

/**
 * Blickpunkt eines Raums: Podest an der Wand gegenüber dem Eingang, darauf t (Altar, Thron …), daneben Feuerschalen.
 * Liefert { x, y, rot, nx, ny } des Stücks oder null.
 */
export function focal(ctx, reg, t, { dais = true, flank = 'torch', extra = null } = {}) {
  const { d } = ctx;
  const k = farSide(ctx, reg);
  const r = mainRect(reg);
  const [tw, th] = ctx.sizeOf(t, 0);
  // Rundraum oder Apsis auf der Seite k: so weit hinein, dass das Stück ganz im Kreis steht
  const apse = reg.circle && !r.round && (reg.circle.cx * C - (r.x + r.w / 2)) * DIRS[k][0] + (reg.circle.cy * C - (r.y + r.h / 2)) * DIRS[k][1] > C;
  if (r.round || apse) {
    const c = reg.circle;
    const R0 = c.r * C - 12;
    const [dx, dy] = DIRS[k];
    const back = Math.sqrt(Math.max(0, R0 * R0 - (tw / 2 + 10) ** 2)) - th / 2;
    const base = Math.atan2(dy, dx);
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const a = base + da;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const x = c.cx * C + ux * back;
      const y = c.cy * C + uy * back;
      const ob = d.put(reg, t, x, y, (a * 180) / Math.PI + 90, { margin: 0 });
      if (!ob) continue;
      if (flank) for (const sgn of [-1, 1]) d.put(reg, flank, x - uy * sgn * (tw / 2 + 40) - ux * 50, y + ux * sgn * (tw / 2 + 40) - uy * 50, 0, { margin: 0 });
      return { x, y, rot: ob.rot, nx: -ux, ny: -uy, k };
    }
    return null;
  }
  // liegt in der Mitte der Wand eine Tür (Durchgang zum Chor), gibt es dort keinen Blickpunkt
  let mid0 = wallMid(ctx, reg, k, 0);
  if (!mid0) return null;
  // Tür in der Wandmitte: das Stück rückt zur Seite, wenn Platz ist
  const clash = (m) => doorsOf(ctx, reg).some((l) => Math.hypot(l.at.x - m.x, l.at.y - m.y) < Math.max(200, tw / 2 + 110));
  if (clash(mid0)) {
    const tx = -mid0.ny;
    const ty = mid0.nx;
    const alt = [-1, 1, -2, 2, -3, 3].map((u) => ({ ...mid0, x: mid0.x + tx * u * C, y: mid0.y + ty * u * C })).find((m) => !clash(m) && d.inReg(reg, m.x + mid0.nx * 40 + tx * (tw / 2), m.y + mid0.ny * 40 + ty * (tw / 2), 4) && d.inReg(reg, m.x + mid0.nx * 40 - tx * (tw / 2), m.y + mid0.ny * 40 - ty * (tw / 2), 4));
    if (!alt) return null;
    const sh = { dx: alt.x - mid0.x, dy: alt.y - mid0.y };
    mid0 = { ...alt, len: Math.min(mid0.len, tw + 140), sh };
  }
  const span = (k % 2 ? r.h : r.w) / C;
  const deep = (k % 2 ? r.w : r.h) / C;
  let dv = null;
  let off = 7;
  if (dais && deep >= 4 && span >= 4) {
    dv = vFor('dais', Math.min(span - 2, mid0.len / C - 1, 7), deep >= 9 ? 3 : 2);
    const [, dh] = ownSize('dais', dv);
    const at = shifted(wallMid(ctx, reg, k, 7 + dh / 2), mid0.sh);
    if (at && d.put(reg, 'dais', at.x, at.y, at.rot, { v: dv, rug: true, margin: 2 })) off = 7 + 14;
    else dv = null;
  }
  const at = shifted(wallMid(ctx, reg, k, off + th / 2), mid0.sh);
  if (!at) return null;
  const ob = d.put(reg, t, at.x, at.y, at.rot, { margin: 4 });
  if (!ob) return null;
  if (extra) for (const [et, along, back] of extra) d.put(reg, et, at.x - at.ny * along + at.nx * back, at.y + at.nx * along + at.ny * back, at.rot, { margin: et === 'wallBanner' ? -18 : 4 });
  if (flank) {
    const [dw, dhh] = dv != null ? ownSize('dais', dv) : [tw + 40, 70];
    const side = dw / 2 + 34;
    const fwd = dv != null ? dhh - 40 : 30;
    for (const sgn of [-1, 1]) d.put(reg, flank, at.x - at.ny * side * sgn + at.nx * fwd, at.y + at.nx * side * sgn + at.ny * fwd, 0, { margin: 6 });
  }
  return { ...at, k };
}

export const shifted = (m, sh) => (m && sh ? { ...m, x: m.x + sh.dx, y: m.y + sh.dy } : m);

/** Säulenreihen längs der langen Seite (Abstand zur Wand inset Felder, Schritt step Felder). */
export function pillarRows(ctx, reg, { inset = 2, step = 3, t = 'pillar', skipEnd = 2, broken = 0 } = {}) {
  const { d, R } = ctx;
  const r = mainRect(reg);
  const long = r.w >= r.h;
  const L = (long ? r.w : r.h) / C;
  const W = (long ? r.h : r.w) / C;
  if (W < 2 * inset + 2 || L < 6) return [];
  const out = [];
  const n = Math.floor((L - 2 - skipEnd) / step) + 1;
  const start = (L - (n - 1) * step) / 2;
  for (const row of [inset - 0.5, W - inset + 0.5]) {
    for (let i = 0; i < n; i++) {
      const u = start + i * step;
      const x = long ? r.x + u * C : r.x + row * C;
      const y = long ? r.y + row * C : r.y + u * C;
      const tt = R.R() < broken ? 'pillarBroken' : t;
      const ob = d.put(reg, tt, x, y, tt === 'pillarBroken' ? R.rnd(0, 360) : 0, { margin: 2 });
      if (ob) out.push(ob);
    }
  }
  return out;
}

/** Reihen eines Stücks (Bänke, Pritschen, Tische) im Mittelfeld. */
export function rows(ctx, reg, t, { rot = null, gapX = 40, gapY = 40, margin = 80, max = 20, with: comp = null } = {}) {
  const { d } = ctx;
  const r = mainRect(reg);
  const [w0, h0] = ctx.sizeOf(t, 0);
  const rr = rot ?? (r.w >= r.h ? 90 : 0);
  const [w, h] = rr % 180 ? [h0, w0] : [w0, h0];
  const cols = Math.max(1, Math.floor((r.w - 2 * margin + gapX) / (w + gapX)));
  const rws = Math.max(1, Math.floor((r.h - 2 * margin + gapY) / (h + gapY)));
  const out = [];
  const x0 = r.x + r.w / 2 - ((cols - 1) * (w + gapX)) / 2;
  const y0 = r.y + r.h / 2 - ((rws - 1) * (h + gapY)) / 2;
  for (let j = 0; j < rws; j++) {
    for (let i = 0; i < cols; i++) {
      if (out.length >= max) break;
      const x = x0 + i * (w + gapX);
      const y = y0 + j * (h + gapY);
      const ob = d.put(reg, t, x, y, rr, { margin: 6 });
      if (!ob) continue;
      out.push(ob);
      if (comp) {
        const [ct, side] = comp;
        const [, chh] = ctx.sizeOf(ct, 0);
        for (const s of side === 2 ? [-1, 1] : [1]) {
          const off = (rr % 180 ? w0 : h0) / 2 + chh / 2 + 6;
          d.put(reg, ct, rr % 180 ? x + s * off : x, rr % 180 ? y : y + s * off, rr, { margin: 6 });
        }
      }
    }
  }
  return out;
}

/** Wandfackeln gleichmäßig, eine je etwa per Feldern Wandlänge. */
export function wallTorches(ctx, reg, per = 9, max = 6) {
  const spots = ctx.d.wallSpots(reg);
  const n = clamp(Math.round(spots.length / per), 1, max);
  return ctx.d.alongWalls(reg, 'wallTorch', n, { depth: 30, gap: -10 });
}

/** Ein paar Stücke in Ecken (Gruppen). */
export function cornerFill(ctx, reg, list, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = ctx.R.pick(list);
    const ob = ctx.d.inCorner(reg, t);
    if (ob) out.push(ob);
  }
  return out;
}

/** Streuung kleiner Dinge (Knochen, Schutt, Spinnweben). */
export function strew(ctx, reg, t, n, opts = {}) {
  const flat = ['puddle', 'glyph', 'plate', 'burialSlab'].includes(t);
  const square = ['burialSlab', 'coffin', 'plate', 'trapdoor'].includes(t);
  return ctx.d.scatter(reg, t, n, { rug: ['bones', 'web', 'crack', 'candles', 'brokenDoor'].includes(t), flat, s: t === 'puddle' ? 0.7 : undefined, margin: 6, ...(square ? { rot: ctx.R.int(4) * 90 + ctx.R.rnd(-6, 6) } : {}), ...opts });
}

/** Läufer vom Eingang zum Blickpunkt (Thronsaal, Schiff). */
export function runner(ctx, reg, shrink = 4) {
  const r = mainRect(reg);
  if (r.round) return null;
  const k = farSide(ctx, reg);
  const vert = k % 2 === 0;
  const L = (vert ? r.h : r.w) / C;
  const n = clamp(Math.round(L - shrink), 3, 14);
  const [dx, dy] = DIRS[k];
  const cx = r.x + r.w / 2 - dx * C * 0.4;
  const cy = r.y + r.h / 2 - dy * C * 0.4;
  return ctx.d.put(reg, 'runner', cx, cy, vert ? 90 : 0, { v: vLen('runner', n) + 12 * ctx.R.int(3), rug: true, margin: 4, free: true });
}
