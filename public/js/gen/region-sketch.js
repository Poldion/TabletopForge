// Regionalkarte nach einer festen Beschreibung (Skizze): aus wenigen Stützpunkten für Küste, Seen, Flüsse, Bodenzonen,
// Wälder, Gebirge, Orte, Straßen und Schmuck entsteht eine fertige Szene im Format des Generators „region“ (gleicher
// Vertrag: scene.region, settle- und place-Daten, regionTerrain liest sie wie jede andere Regionalkarte).
// Linien bekommen natürliche Unregelmäßigkeit (Mittelpunktverschiebung, Glättung), Nebenflüsse und Straßen rasten an
// ihrem Ziel ein, Brücken entstehen dort, wo Straßen breite Flüsse kreuzen, und Bäume werden je Zone gestreut
// (verschneit im Schnee, kahl in der Ödnis, herbstlich in der Heide, dicht im Wald).
import { CELL, newScene, rng, hashStr, inPoly } from '../mb-geom.js';
import { REGION_SCALES, HEX_PX, bannerV } from './region.js';
import { WIDE_RIVER } from './region-terrain.js';
import { Mask, RG_SIZE, clamp, nearOnLine, segCross } from './region-util.js';
import { Labeler } from './region-labels.js';

// Bits im Belegungsraster
const WATER = 1;
const RIVER = 2;
const ROAD = 4;
const PLACE = 8;
const RELIEF = 16;
const WOOD = 32;
const FIELD = 64;
const sz = (t) => RG_SIZE[t] || [40, 40];
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Linienzug unregelmäßig machen: Mittelpunkte quer verschieben, bis die Stücke kürzer als minSeg sind. Die
 * Verschiebung wächst nur bis zu einer Stücklänge von 300 px mit (lange Kanten außerhalb der Karte bleiben ruhig).
 */
function roughen(pts, closed, amp, minSeg, P) {
  const out = [];
  const m = closed ? pts.length : pts.length - 1;
  const split = (a, b, depth) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L <= minSeg || depth > 9) return;
    const k = P.rnd(-1, 1) * amp * Math.min(L, 300);
    const mid = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / L) * k, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / L) * k];
    split(a, mid, depth + 1);
    out.push(mid);
    split(mid, b, depth + 1);
  };
  for (let i = 0; i < m; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    out.push(a);
    split(a, b, 0);
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

/** Ecken abrunden (Chaikin); offene Linien behalten ihre Endpunkte. */
function chaikin(pts, closed, it = 2) {
  let p = pts;
  for (let k = 0; k < it; k++) {
    const q = closed ? [] : [p[0]];
    const m = closed ? p.length : p.length - 1;
    for (let i = 0; i < m; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

const round = (pts) => pts.map((q) => [r1(q[0]), r1(q[1])]);
const lerp2 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

/**
 * Szene aus einer Skizze bauen. Koordinaten der Skizze beziehen sich auf sk.ref = [Breite, Höhe] (z. B. die Pixel
 * einer Vorlage) und werden auf die Karte (sk.cols × sk.rows Felder) gestreckt. Namen sind Text oder { de, en }.
 *
 * sk: { ref, cols, rows, scale, style, seed, title,
 *   sea: [[x, y] …], lakes: [{ pts }], rivers: [{ id, pts, r: [r0, r1], from?: id, join?: id, name? }],
 *   grounds: [{ g, pts }], forests: [{ kind, pts, trees: 'mixed' | 'pine' | 'elf' }],
 *   mountains: [[art ('peak' | 'mtn'), x, y, s, snow]], ranges: [{ pts, kind: 'snow' | 'brown', s: [s0, s1], avoid }], places: [{ id, name, t, x, y, s, v, settle?, place?, culture?,
 *   banner?: [x, y], label?: 's' | 'm' }], roads: [{ pts: [id | [x, y]], main }], fields: [[x, y, w, h, rot]],
 *   deco: [{ t, x, y, s, v }], labels: [{ text, x, y, size, rot, kind? }], furniture: [{ t, x, y, s, v }],
 *   title (Name in der Kartusche), borders: [[[x, y] …]] (Grenzlinien), fog: [[x, y, s, v]] (Nebelschleier),
 *   trees: { open, forest } (Abstände in Kartenpixeln) }
 * o: { seed, uid(), lang }. Liefert { scene, rooms: [] }.
 */
export function buildSketch(sk, o = {}) {
  const seed = (o.seed ?? sk.seed ?? 1) >>> 0;
  const P = rng(seed);
  let nid = 0;
  const uid = o.uid || (() => `sk${(nid++).toString(36)}`);
  const lang = o.lang === 'de' ? 'de' : 'en';
  const txt = (v) => (v && typeof v === 'object' ? v[lang] || v.en || v.de : v) || '';
  const cols = sk.cols;
  const rows = sk.rows;
  const W = cols * CELL;
  const H = rows * CELL;
  const fx = W / sk.ref[0];
  const fy = H / sk.ref[1];
  const T = (q) => [q[0] * fx, q[1] * fy];
  const hexMiles = REGION_SCALES[sk.scale].hexMiles;
  const mask = new Mask(W, H, 10);

  // --- Wasser -----------------------------------------------------------------------------------------------------
  const water = [];
  const seaPolys = [];
  if (sk.sea) {
    const pts = chaikin(roughen(sk.sea.map(T), true, 0.16, 26, P), true, 2);
    seaPolys.push(pts);
    water.push({ k: 'poly', pts: round(pts) });
  }
  const lakePolys = [];
  for (const lk of sk.lakes || []) {
    const pts = chaikin(roughen(lk.pts.map(T), true, 0.15, 22, P), true, 2);
    lakePolys.push(pts);
    water.push({ k: 'poly', pts: round(pts) });
  }
  for (const pts of [...seaPolys, ...lakePolys]) mask.poly(pts, WATER);
  const inWater = (x, y) => seaPolys.some((p) => inPoly(p, x, y)) || lakePolys.some((p) => inPoly(p, x, y));

  // Flüsse: Ziel (join) und Abzweig (from) rasten am fertigen Lauf ein; Breite wächst flussab
  const rivers = new Map();
  const riverList = [];
  for (const rv of sk.rivers || []) {
    const pts = rv.pts.map(T);
    if (rv.from && rivers.has(rv.from)) pts[0] = nearOnLine(rivers.get(rv.from).pts, pts[0]).p;
    if (rv.join && rivers.has(rv.join)) pts[pts.length - 1] = nearOnLine(rivers.get(rv.join).pts, pts[pts.length - 1]).p;
    const line = chaikin(roughen(pts, false, 0.09, 18, P), false, 2);
    const [ra, rb] = rv.r || [3, 5];
    const item = { id: rv.id, pts: line, ra, rb, name: rv.name };
    rivers.set(rv.id, item);
    riverList.push(item);
    // in Stücken mit wachsender Breite (die Anzeige zeichnet jeden Strich mit runden Enden)
    const n = line.length;
    const step = 9;
    for (let i = 0; i < n - 1; i += step) {
      const seg = line.slice(i, Math.min(n, i + step + 1));
      const t = (i + seg.length / 2) / n;
      const r = r1(ra + (rb - ra) * t);
      water.push({ k: 'brush', r, pts: round(seg) });
      mask.line(seg, r * 1.4 + 10, RIVER);
    }
  }

  // --- Bodenzonen und Wälder -------------------------------------------------------------------------------------
  const grounds = [];
  const zones = {};
  for (const g of sk.grounds || []) {
    const pts = chaikin(roughen(g.pts.map(T), true, 0.12, 34, P), true, 2);
    grounds.push({ k: 'poly', g: g.g, pts: round(pts) });
    (zones[g.g] ||= []).push(pts);
  }
  const inZone = (g, x, y) => (zones[g] || []).some((p) => inPoly(p, x, y));
  const fills = [];
  const forestPolys = [];
  for (const f of sk.forests || []) {
    const pts = chaikin(roughen(f.pts.map(T), true, 0.14, 28, P), true, 2);
    const fill = { id: uid(), kind: f.kind || 'rgForest', density: 1, seed: P.int(1e9), shape: { k: 'poly', pts: round(pts) } };
    fills.push(fill);
    forestPolys.push({ pts, fill, trees: f.trees || 'mixed' });
  }

  // --- Objekte ----------------------------------------------------------------------------------------------------
  const objects = [];
  const add = (t, x, y, extra = {}, s = 1, v = 0, rot = 0) => {
    const ob = { id: uid(), t, x: Math.round(x), y: Math.round(y), rot: Math.round(rot), s: r2(s), v, ...extra };
    objects.push(ob);
    return ob;
  };
  const occupy = (t, x, y, s, k = 0.55) => {
    const [w0, h0] = sz(t);
    mask.ellipse(x, y, w0 * k * s, h0 * k * s, PLACE);
  };
  // Gebirge
  sk.mountains?.forEach(([art, x0, y0, s, snow], i) => {
    const [x, y] = T([x0, y0]);
    const t = art === 'peak' ? 'rgPeak' : 'rgMountain';
    const v = art === 'peak' ? i % 6 : (snow ? 6 : 0) + (i % 6);
    add(t, x, y, {}, s, v);
    const [w0, h0] = sz(t);
    mask.ellipse(x, y + h0 * s * 0.1, w0 * s * 0.5, h0 * s * 0.45, RELIEF);
  });
  // Gebirgsketten: Hauptkamm aus sich überlappenden Gipfeln (größer zum einen Ende), dahinter kleinere, höher
  // stehende Gipfel, davor Vorberge – ohne Lücken mit Boden dazwischen
  let vk = 0;
  for (const rg of sk.ranges || []) {
    const pts = rg.pts.map(T);
    const seg = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      seg.push([pts[i - 1], pts[i], total, L]);
      total += L;
    }
    const at = (d) => {
      const q = seg.find((g) => d <= g[2] + g[3]) || seg[seg.length - 1];
      return lerp2(q[0], q[1], Math.min(1, Math.max(0, (d - q[2]) / q[3])));
    };
    const snow = rg.kind === 'snow';
    const avoid = (rg.avoid || []).map(T);
    const put = (t, x, y, s, front) => {
      if (front && avoid.some((q) => Math.hypot(q[0] - x, q[1] - y) < 160 * s)) return;
      const v = t === 'rgPeak' ? vk++ % 6 : (snow ? 6 : 0) + (vk++ % 6);
      add(t, x, y, {}, s, v);
      const [w0, h0] = sz(t);
      mask.ellipse(x, y + h0 * s * 0.1, w0 * s * 0.5, h0 * s * 0.45, RELIEF);
    };
    for (let d = 0; d <= total; ) {
      const f = d / total;
      const s = (rg.s[0] + (rg.s[1] - rg.s[0]) * f) * P.rnd(0.88, 1.12);
      const [x, y] = at(d);
      const main = snow && d === 0 ? 'rgPeak' : 'rgMountain';
      const [w0, h0] = sz(main);
      if (P.R() < 0.45) put('rgMountain', x + P.rnd(0.2, 0.45) * w0 * s, y - h0 * s * 0.22, s * 0.78, false);
      put(main, x, y, s, false);
      if (P.R() < 0.4) put('rgMountain', x + P.rnd(0.25, 0.5) * w0 * s, y + h0 * s * 0.32, s * P.rnd(0.5, 0.6), true);
      d += w0 * s * P.rnd(0.48, 0.58);
    }
  }
  // Orte
  const placeAt = new Map();
  const placed = [];
  for (const q of sk.places || []) {
    const [x, y] = T([q.x, q.y]);
    const name = txt(q.name);
    const extra = {};
    if (q.settle) extra.settle = { ...q.settle, name };
    if (q.place) extra.place = { name, kind: q.place };
    if (q.culture) extra.culture = q.culture;
    const ob = add(q.t, x, y, extra, q.s || 1, q.v || 0);
    occupy(q.t, x, y, q.s || 1);
    placeAt.set(q.id, [x, y]);
    placed.push({ q, ob, name });
  }
  for (const d of sk.deco || []) {
    const [x, y] = T([d.x, d.y]);
    add(d.t, x, y, {}, d.s || 1, d.v || 0);
    occupy(d.t, x, y, d.s || 1, 0.5);
  }

  // --- Straßen und Wege: Endpunkte rasten an Orten oder vorhandenen Straßen ein ----------------------------------------
  const roads = [];
  const paths = [];
  const roadLines = [];
  for (const rd of sk.roads || []) {
    const pts = rd.pts.map((q) => (typeof q === 'string' ? placeAt.get(q) : T(q))).filter(Boolean);
    if (pts.length < 2) continue;
    for (const e of [0, pts.length - 1]) {
      if (typeof rd.pts[e] === 'string') continue;
      let best = null;
      for (const l of roadLines) {
        const nb = nearOnLine(l.pts, pts[e]);
        if (nb.d < 40 * fx && (!best || nb.d < best.d)) best = nb;
      }
      if (best) pts[e] = best.p;
    }
    const line = chaikin(roughen(pts, false, rd.main ? 0.05 : 0.08, 30, P), false, 3);
    roadLines.push({ pts: line, main: !!rd.main });
    (rd.main ? roads : paths).push({ k: 'brush', r: rd.main ? 2.4 : 1.6, pts: round(line) });
    mask.line(line, rd.main ? 13 : 10, ROAD);
  }
  // Grenzen: dezente Linien (zählen nicht als Weg)
  for (const b of sk.borders || []) paths.push({ k: 'brush', r: 1.4, kind: 'border', pts: round(chaikin(roughen(b.map(T), false, 0.06, 40, P), false, 2)) });
  // Brücken: wo eine Straße oder ein Weg einen breiten Fluss kreuzt
  const bridges = [];
  const bbox = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
  const meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  const wide = water.filter((w) => w.k === 'brush' && w.r >= WIDE_RIVER).map((w) => ({ ...w, box: bbox(w.pts) }));
  for (const l of roadLines) {
    const lb = bbox(l.pts);
    for (const s of wide.filter((w) => meets(w.box, lb))) {
      for (let i = 1; i < l.pts.length; i++) {
        const sb = bbox([l.pts[i - 1], l.pts[i]]);
        if (!meets(sb, s.box)) continue;
        for (let k = 1; k < s.pts.length; k++) {
          const c = segCross(l.pts[i - 1], l.pts[i], s.pts[k - 1], s.pts[k]);
          if (!c || bridges.some((b) => Math.hypot(b.x - c.p[0], b.y - c.p[1]) < 60)) continue;
          const a = l.pts[i - 1];
          const b = l.pts[i];
          bridges.push({ x: c.p[0], y: c.p[1], rot: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, s: clamp((s.r * 2.6 + 40) / 30, 1.4, 2.4) });
        }
      }
    }
  }
  for (const b of bridges) add('rgBridge', b.x, b.y, { place: { name: '', kind: 'bridge' } }, b.s, 0, b.rot);

  // --- Äcker: kleine Rechtecke um die Orte ------------------------------------------------------------------------------
  const crops = ['grain', 'mixed', 'plowed', 'young', 'fallow', 'grain'];
  const fields = [];
  for (const [x0, y0, w0, h0, rot] of sk.fields || []) {
    const w = w0 * fx;
    const hh = h0 * fy;
    // Äcker weichen Straßen, Orten und Wasser zur Seite aus (oder entfallen)
    const [ax, ay] = T([x0, y0]);
    const spot = [[0, 0], [w * 0.75, 0], [-w * 0.75, 0], [0, hh * 1.5], [0, -hh * 1.5]].map(([dx, dy]) => [ax + dx, ay + dy]).find(([x, y]) => !mask.any(x, y, w / 2 + 4, hh / 2 + 4, WATER | RIVER | ROAD | PLACE | FIELD));
    if (!spot) continue;
    const [cx, cy] = spot;
    const a = ((rot || 0) * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pts = [[-w / 2, -hh / 2], [w / 2, -hh / 2], [w / 2, hh / 2], [-w / 2, hh / 2]].map(([px, py]) => [Math.round(cx + px * ca - py * sa), Math.round(cy + px * sa + py * ca)]);
    fields.push({ id: uid(), pts, crop: P.pick(crops), border: 'none', seed: P.int(1e9) });
    mask.poly(pts, FIELD);
    mask.line([...pts, pts[0]], 6, FIELD);
  }

  // --- Namen: Spruchbänder an festen Stellen, kleine Orte frei daneben, Landschaftsnamen fest ---------------------------
  const lab = new Labeler(W, H, uid, 60);
  // Kartenschmuck freihalten; der Titel steht in der Kartusche
  for (const f of sk.furniture || []) {
    const [x, y] = T([f.x, f.y]);
    const [w0, h0] = sz(f.t);
    const s = f.s || 1;
    lab.block(x - (w0 * s) / 2, y - (h0 * s) / 2, x + (w0 * s) / 2, y + (h0 * s) / 2);
    mask.ellipse(x, y, (w0 * s) / 2, (h0 * s) / 2, PLACE);
    if (f.t === 'rgCartouche' && sk.title) lab.labels.push({ id: uid(), x: Math.round(x), y: Math.round(y + 4 * s), text: txt(sk.title), size: 'm', kind: 'place' });
  }
  for (const ob of objects) {
    if (ob.t === 'rgTree') continue;
    const [w0, h0] = sz(ob.t);
    lab.block(ob.x - w0 * 0.45 * ob.s, ob.y - h0 * 0.45 * ob.s, ob.x + w0 * 0.45 * ob.s, ob.y + h0 * 0.45 * ob.s);
  }
  const banners = [];
  for (const { q, name } of placed) {
    if (!name || !q.banner) continue;
    const [bx, by] = T(q.banner);
    // Namen auf dem Band in dunklen Großbuchstaben (wie Kapitälchen)
    const l = lab.put(name.toLocaleUpperCase(lang), 'm', 'place', bx, by, 0, [130, 14]);
    if (!l) continue;
    banners.push(l);
    mask.ellipse(bx, by, (name.length * 40 * 0.7 + 300) / 2, 40, PLACE);
  }
  for (const l of sk.labels || []) {
    const [x, y] = T([l.x, l.y]);
    const lb = lab.put(txt(l.text), l.size || 'm', l.kind || 'area', x, y, l.rot || 0);
    if (lb && l.tone === null) delete lb.tone;
  }
  for (const rv of riverList) if (rv.name) lab.river(txt(rv.name), 's', rv.pts, rv.rb);
  for (const { q, ob, name } of placed) {
    if (!name || q.banner || q.label === false) continue;
    lab.point(name, q.label || 's', ob.x, ob.y, sz(ob.t)[0] * 0.5 * ob.s, true);
  }

  // --- Bäume: dicht in den Wäldern, locker im offenen Land; Art nach Zone ----------------------------------------------
  const block = WATER | RIVER | ROAD | PLACE | RELIEF | FIELD | WOOD;
  const PT = rng(hashStr(`trees${seed}`));
  const tree = (x, y, v, fill) => {
    const s = r2(PT.rnd(0.92, 1.18) * (sk.trees?.size || 1));
    add('rgTree', x, y - 20 * s, fill ? { fill } : {}, s, v);
    mask.ellipse(x, y - 4, 9, 7, WOOD);
  };
  const kindAt = (x, y, forest) => {
    if (inZone('snow', x, y)) return PT.R() < 0.75 ? 12 + 2 * PT.int(2) : 13 + 2 * PT.int(2);
    if (inZone('ruin', x, y)) return PT.R() < 0.85 ? 8 + PT.int(4) : PT.int(4);
    if (inZone('leaves', x, y) || inZone('mud', x, y)) return PT.R() < 0.75 ? 5 + PT.int(2) : PT.int(4);
    if (forest === 'pine') return PT.int(4);
    if (forest === 'elf') return PT.R() < 0.45 ? PT.int(4) : PT.pick([4, 7, 4, 7, 6, 5]);
    return PT.R() < 0.55 ? PT.int(4) : PT.pick([4, 7, 4, 7, 5]);
  };
  const grid = (sp, x0, y0, x1, y1, fn) => {
    let row = 0;
    for (let y = y0; y < y1; y += sp * 0.8, row++) for (let x = x0 + (row % 2) * sp * 0.5; x < x1; x += sp) fn(x + PT.rnd(-sp * 0.4, sp * 0.4), y + PT.rnd(-sp * 0.3, sp * 0.3));
  };
  const spF = sk.trees?.forest || 40;
  const spO = sk.trees?.open || 78;
  for (const f of forestPolys) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of f.pts) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
    grid(spF, x0, y0, x1, y1, (x, y) => {
      if (x < 14 || y < 30 || x > W - 14 || y > H - 6 || !inPoly(f.pts, x, y) || PT.R() > 0.88) return;
      if (mask.any(x, y - 6, 12, 9, block) || inWater(x, y)) return;
      tree(x, y, kindAt(x, y, f.trees), f.fill.id);
    });
  }
  grid(spO, 16, 40, W - 16, H - 8, (x, y) => {
    if (PT.R() > (sk.trees?.openShare ?? 0.6) * (inZone('snow', x, y) ? 0.45 : 1) || forestPolys.some((f) => inPoly(f.pts, x, y))) return;
    if (mask.any(x, y - 6, 14, 11, block) || inWater(x, y)) return;
    tree(x, y, kindAt(x, y, null));
  });

  // --- Szene ------------------------------------------------------------------------------------------------------
  const style = sk.style || 'illustrated';
  const scene = newScene(cols, rows, { parchment: 'parchment', illustrated: 'regionArt' }[style] || 'region');
  scene.seed = seed;
  scene.scale = 'region';
  scene.style = style;
  scene.still = true;
  scene.region = { scale: sk.scale, milesAcross: Math.round((W / HEX_PX) * hexMiles * 10) / 10, hexMiles, hexPx: HEX_PX, orient: 'flat' };
  scene.water = water;
  scene.roads = roads;
  scene.paths = paths;
  scene.grounds = grounds;
  scene.fields = fields;
  scene.fills = fills;
  // hintere Symbole zuerst (Fußpunkt weiter oben), dann Spruchbänder und Kartenschmuck
  const base = (ob) => ob.y + (sz(ob.t)[1] * (ob.s || 1)) / 2;
  objects.sort((a, b) => base(a) - base(b) || (a.id < b.id ? -1 : 1));
  // Nebelschleier über allem (die Landschaft schimmert durch), dann Spruchbänder und Kartenschmuck
  for (const [fx0, fy0, fs, fv] of sk.fog || []) {
    const [x, y] = T([fx0, fy0]);
    objects.push({ id: uid(), t: 'rgFog', x: Math.round(x), y: Math.round(y), rot: 0, s: fs || 1, v: fv || 0 });
  }
  for (const l of banners) objects.push({ id: uid(), t: 'rgBanner', x: l.x, y: l.y + 1, rot: 0, s: 1.15, v: bannerV(l.text, 'm', 1.15, 0.72) });
  for (const f of sk.furniture || []) {
    const [x, y] = T([f.x, f.y]);
    objects.push({ id: uid(), t: f.t, x: Math.round(x), y: Math.round(y), rot: 0, s: f.s || 1, v: f.t === 'rgScale' ? ['local', 'county', 'realm', 'continent'].indexOf(sk.scale) : f.v || 0 });
  }
  scene.objects = objects;
  scene.labels = lab.labels;
  return { scene, rooms: [] };
}
