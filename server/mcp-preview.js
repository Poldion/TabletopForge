// MCP-Schnittstelle: schematische Vorschau eines Bauplans als PNG (für Sprachmodelle, die „sehen“ wollen, was sie
// gebaut haben). Kein echtes Kartenbild – das backt der Browser –, sondern eine klare Skizze: Raster mit
// Koordinaten, Räume nach Bodenart gefüllt, dicke Wände, Türen und Fenster, Gegenstände als gedrehte Rechtecke mit
// Nummern je Teilart (Legende im Text), Wasser, Wege, Füllbereiche und Beschriftungen. Erst als SVG, dann mit sharp
// gerastert. Schrift als eigene Strichschrift (Pfade): Server-Abbilder (Alpine) haben oft keine Schriftarten.
import sharp from 'sharp';
import { CELL } from './mcp-plan.js';
import { roomBox, hullGeom } from '../public/js/mb-geom.js';

// --- Strichschrift (Raster 4 × 6, Grundlinie unten) --------------------------------------------------------------------------
const GLYPHS = {
  A: '0,6 0,2 2,0 4,2 4,6;0,4 4,4', B: '0,0 0,6 3,6 4,5 4,4 3,3 0,3;0,0 3,0 4,1 4,2 3,3', C: '4,0 1,0 0,1 0,5 1,6 4,6', D: '0,0 0,6 2,6 4,4 4,2 2,0 0,0',
  E: '4,0 0,0 0,6 4,6;0,3 3,3', F: '4,0 0,0 0,6;0,3 3,3', G: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 2,3', H: '0,0 0,6;4,0 4,6;0,3 4,3',
  I: '1,0 3,0;2,0 2,6;1,6 3,6', J: '4,0 4,5 3,6 1,6 0,5', K: '0,0 0,6;4,0 0,4;1,3 4,6', L: '0,0 0,6 4,6', M: '0,6 0,0 2,3 4,0 4,6',
  N: '0,6 0,0 4,6 4,0', O: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0', P: '0,6 0,0 3,0 4,1 4,2 3,3 0,3', Q: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0;2,4 4,6',
  R: '0,6 0,0 3,0 4,1 4,2 3,3 0,3;2,3 4,6', S: '4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5', T: '0,0 4,0;2,0 2,6', U: '0,0 0,5 1,6 3,6 4,5 4,0',
  V: '0,0 2,6 4,0', W: '0,0 1,6 2,3 3,6 4,0', X: '0,0 4,6;4,0 0,6', Y: '0,0 2,3 4,0;2,3 2,6', Z: '0,0 4,0 0,6 4,6',
  0: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0', 1: '1,1 2,0 2,6;1,6 3,6', 2: '0,1 1,0 3,0 4,1 4,2 0,6 4,6', 3: '0,0 4,0 2,2 3,2 4,3 4,5 3,6 1,6 0,5',
  4: '3,6 3,0 0,4 4,4', 5: '4,0 0,0 0,3 3,3 4,4 4,5 3,6 0,6', 6: '3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,4 3,3 0,3', 7: '0,0 4,0 1,6',
  8: '1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3 1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3', 9: '4,3 1,3 0,2 0,1 1,0 3,0 4,1 4,5 3,6 1,6',
  '.': '2,5.6 2,6', ',': '2,5 1.5,7', '-': '1,3 3,3', ':': '2,1.6 2,2;2,4.6 2,5', '/': '0,6 4,0', '(': '3,0 2,1 2,5 3,6', ')': '1,0 2,1 2,5 1,6',
  '#': '1,0 1,6;3,0 3,6;0,2 4,2;0,4 4,4', '+': '2,1 2,5;0,3 4,3', "'": '2,0 2,1.5', '?': '0,1 1,0 3,0 4,1 4,2 2,3 2,4;2,5.6 2,6', '!': '2,0 2,4;2,5.6 2,6',
  '&': '4,6 1,2 1,1 2,0 3,1 3,2 0,4 0,5 1,6 2,6 4,4', '×': '0,1 4,5;4,1 0,5',
};
const plainChars = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'SS')
    .toUpperCase();

/** Breite eines Texts in px bei Schrifthöhe h. */
const textWidth = (s, h) => plainChars(s).length * (h / 6) * 5 - (h / 6);

/** Text als Pfad: x, y = linke obere Ecke (anchor 'middle': Mitte). */
function textPath(s, x, y, h, anchor = 'start') {
  const u = h / 6;
  const str = plainChars(s);
  let x0 = anchor === 'middle' ? x - textWidth(str, h) / 2 : x;
  let d = '';
  for (const ch of str) {
    const g = GLYPHS[ch];
    if (g)
      for (const line of g.split(';')) {
        const pts = line.split(' ').map((p) => p.split(',').map(Number));
        d += pts.map(([px, py], i) => `${i ? 'L' : 'M'}${(x0 + px * u).toFixed(1)} ${(y + py * u).toFixed(1)}`).join('');
      }
    x0 += 5 * u;
  }
  return d;
}
/** Text mit hellem Rand (lesbar auf jedem Grund). */
function text(s, x, y, h, { anchor = 'start', color = '#1d1a16', halo = '#ffffff' } = {}) {
  const d = textPath(s, x, y, h, anchor);
  if (!d) return '';
  const w = Math.max(1, h / 7);
  return `<path d="${d}" fill="none" stroke="${halo}" stroke-width="${(w * 3).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// --- Farben ----------------------------------------------------------------------------------------------------------------
const SURFACE = { wood: '#b48a5a', woodDark: '#7d5a3a', woodLight: '#d2b48a', stone: '#a7a39a', cobble: '#8f8b80', earth: '#9b7f5c' };
const GROUND = { forest: '#3f6b35', gravel: '#9a968a', ruin: '#8a8577', mud: '#5d4b36', leaves: '#8a6a32', ash: '#5a5753', snow: '#f2f5f8', gloom: '#3b3946' };
const CATEGORY = { furniture: '#c9a46c', goods: '#a77d4f', dungeon: '#8b8f99', building: '#9c4a3e', fortress: '#6d7280', outdoor: '#8c9a4e', nature: '#3e8a45', ship: '#4f78a8', region: '#8a6fb0' };
const WALL = { wood: ['#5b3d22', 0.12], stone: ['#2f2d2a', 0.16], rampart: ['#2a2826', 0.34], palisade: ['#6b4a2a', 0.18], rail: ['#6b4a2a', 0.06] };
const SOLID_BIOMES = new Set(['dungeon', 'cave']);
const esc = (s) => String(s).replace(/[<>&"]/g, '');

/**
 * Vorschau erzeugen. root: Szene, floor: Stockwerk (0, 1…, −1…), cat: Katalog (mcp-plan.js catalogWith), opts.scale:
 * Pixel je Feld (8–60). Liefert { png, legend, width, height, pxPerSquare }.
 */
export async function previewPng(root, floor, cat, { scale = 28, title = '' } = {}) {
  const cols = root.cols;
  const rows = root.rows;
  let k = Math.max(8, Math.min(60, Math.round(Number(scale) || 28)));
  // höchstens 2000 px Kantenlänge (MCP-Antworten bleiben handlich)
  k = Math.min(k, Math.floor(2000 / Math.max(cols, rows)));
  const M = Math.max(22, Math.round(k * 0.9)); // Rand für die Koordinaten
  const W = cols * k + M + 6;
  const H = rows * k + M + 6 + (title ? M : 0);
  const top = M + (title ? M : 0);
  const P = (v) => ((v / CELL) * k).toFixed(1); // Kartenpixel → Bildpixel
  const st = floor === 0 ? root : floor > 0 ? root.uppers[floor - 1] : root.lowers[-floor - 1];
  const B = cat.biomes[root.biome] || cat.biomes.meadow;
  const solidBg = floor < 0 || SOLID_BIOMES.has(root.biome);
  const bg = floor > 0 ? '#d9d4c7' : solidBg ? '#3d3a35' : B?.ground?.[1] || '#6aae44';
  const out = [];
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#f4f1ea"/>`);
  if (title) out.push(text(title, M, Math.round(M * 0.25), Math.round(M * 0.5), { halo: '#f4f1ea' }));
  out.push(`<g transform="translate(${M} ${top})">`);
  out.push(`<rect x="0" y="0" width="${cols * k}" height="${rows * k}" fill="${bg}"/>`);

  const stroke = (s, color, extra = '') => {
    const w = ((2 * s.r) / CELL) * k;
    if (s.pts.length === 1) return `<circle cx="${P(s.pts[0][0])}" cy="${P(s.pts[0][1])}" r="${(w / 2).toFixed(1)}" fill="${color}" ${extra}/>`;
    return `<path d="${s.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${P(x)} ${P(y)}`).join('')}" fill="none" stroke="${color}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  };
  if (floor === 0) {
    for (const s of root.high || []) out.push(stroke(s, s.sub ? bg : '#c8c79a', 'opacity=".8"'));
    for (const s of root.grounds || []) out.push(stroke(s, s.sub ? bg : GROUND[s.g] || '#777', 'opacity=".75"'));
    for (const f of root.fields || []) out.push(`<path d="${f.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${P(x)} ${P(y)}`).join('')}Z" fill="#d8c26a" stroke="#8a7a3a" stroke-width="1" opacity=".75"/>`);
    for (const s of root.dirt || []) out.push(stroke(s, s.sub ? bg : '#9a7650', 'opacity=".8"'));
    for (const s of root.water || []) out.push(stroke(s, s.sub ? bg : '#3f86b8'));
    for (const s of root.roads || []) out.push(stroke(s, s.sub ? bg : '#cfc3a0'));
    for (const s of root.paths || []) out.push(stroke(s, s.sub ? bg : '#c9a867'));
  }
  if (solidBg) for (const s of st.cave || []) out.push(stroke(s, s.sub ? bg : '#8d806a'));
  // Obergeschoss: Grundriss des Erdgeschosses blass darunter
  if (floor > 0) for (const r of root.rooms) out.push(roomShape(r, P, 'fill="none" stroke="#9b958a" stroke-width="1.5" stroke-dasharray="4 3"'));
  // Füllbereiche: gestrichelter Umriss mit Art
  if (floor === 0)
    for (const f of root.fills || []) {
      const s = f.shape;
      const attrs = 'fill="#2e6b2e" fill-opacity=".12" stroke="#1e4d1e" stroke-width="1.5" stroke-dasharray="6 4"';
      if (s.k === 'rect') out.push(`<rect x="${P(s.x)}" y="${P(s.y)}" width="${P(s.w)}" height="${P(s.h)}" ${attrs}/>`);
      else if (s.k === 'ellipse') out.push(`<ellipse cx="${P(s.cx)}" cy="${P(s.cy)}" rx="${P(s.rx)}" ry="${P(s.ry)}" ${attrs}/>`);
      else out.push(`<path d="${s.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${P(x)} ${P(y)}`).join('')}Z" ${attrs}/>`);
    }
  // Räume
  const roomNo = new Map();
  st.rooms.forEach((r, i) => roomNo.set(r.id, i + 1));
  for (const r of st.rooms) out.push(roomShape(r, P, `fill="${SURFACE[r.floor] || SURFACE.wood}" ${r.ruin ? 'fill-opacity=".7"' : ''}`));
  // Raster über Boden und Gelände
  let grid = '';
  for (let i = 0; i <= cols; i++) grid += `M${i * k} 0V${rows * k}`;
  for (let j = 0; j <= rows; j++) grid += `M0 ${j * k}H${cols * k}`;
  out.push(`<path d="${grid}" stroke="#000" stroke-opacity=".16" stroke-width="1"/>`);
  let grid5 = '';
  for (let i = 0; i <= cols; i += 5) grid5 += `M${i * k} 0V${rows * k}`;
  for (let j = 0; j <= rows; j += 5) grid5 += `M0 ${j * k}H${cols * k}`;
  out.push(`<path d="${grid5}" stroke="#000" stroke-opacity=".32" stroke-width="1.3"/>`);
  // Raumwände
  for (const r of st.rooms) {
    if (r.open) out.push(roomShape(r, P, 'fill="none" stroke="#3b2f22" stroke-width="1.2" stroke-dasharray="3 3"'));
    else {
      const t = r.wall === 'rail' ? 0.06 : r.thick ? Math.max(0.12, r.thick / CELL) : r.timber || r.mat === 'wood' ? 0.12 : 0.15;
      out.push(roomShape(r, P, `fill="none" stroke="${r.timber || r.wall === 'rail' ? '#5b3d22' : '#24221f'}" stroke-width="${Math.max(2, t * k).toFixed(1)}" ${r.ruin ? 'stroke-dasharray="8 4"' : ''} stroke-linejoin="round"`));
    }
  }
  // Freie Wände
  for (const w of st.walls) {
    const [color, t0] = WALL[w.kind] || WALL.wood;
    const t = w.thick ? Math.max(t0, w.thick / CELL) : t0;
    out.push(`<path d="M${P(w.x1)} ${P(w.y1)}L${P(w.x2)} ${P(w.y2)}" stroke="${color}" stroke-width="${Math.max(2, t * k).toFixed(1)}" stroke-linecap="round"/>`);
  }
  // Türen und Fenster: Lücke in der Wand, darin das Zeichen
  for (const o of st.openings) {
    const L = ((o.w || 70) / CELL) * k;
    const deg = ((o.a || 0) * 180) / Math.PI;
    const th = Math.max(4, 0.22 * k);
    const g = [`<g transform="translate(${P(o.x)} ${P(o.y)}) rotate(${deg.toFixed(1)})">`, `<rect x="${(-L / 2).toFixed(1)}" y="${(-th / 2 - 1).toFixed(1)}" width="${L.toFixed(1)}" height="${(th + 2).toFixed(1)}" fill="#f4f1ea"/>`];
    if (o.k === 'door') g.push(`<rect x="${(-L / 2 + 2).toFixed(1)}" y="${(-th * 0.32).toFixed(1)}" width="${(L - 4).toFixed(1)}" height="${(th * 0.64).toFixed(1)}" fill="#9a6230" stroke="#3b2414" stroke-width="1"/>`);
    else if (o.k === 'gate') g.push(`<rect x="${(-L / 2 + 2).toFixed(1)}" y="${(-th / 3).toFixed(1)}" width="${(L - 4).toFixed(1)}" height="${((th * 2) / 3).toFixed(1)}" fill="#6d4a28" stroke="#2a1a0c" stroke-width="1.5"/><path d="M0 ${(-th / 3).toFixed(1)}V${(th / 3).toFixed(1)}" stroke="#2a1a0c" stroke-width="1.5"/>`);
    else if (o.k === 'window') g.push(`<rect x="${(-L / 2 + 2).toFixed(1)}" y="${(-th / 5).toFixed(1)}" width="${(L - 4).toFixed(1)}" height="${((th * 2) / 5).toFixed(1)}" fill="#9fd3f0" stroke="#2c5a78" stroke-width="1"/>`);
    else if (o.k === 'secret') g.push(`<rect x="${(-L / 2 + 2).toFixed(1)}" y="${(-th / 4).toFixed(1)}" width="${(L - 4).toFixed(1)}" height="${(th / 2).toFixed(1)}" fill="#b18fd0" stroke="#4b2a6b" stroke-width="1" stroke-dasharray="3 2"/>`);
    if (o.locked) g.push(`<circle cx="0" cy="0" r="${Math.max(2, th / 4).toFixed(1)}" fill="#c0392b"/>`);
    g.push('</g>');
    out.push(g.join(''));
  }
  // Gegenstände: Teppiche zuerst, dann der Rest, Kronen zuletzt; Nummer je Teilart
  const numbers = new Map(); // Teil → Nummer
  const counts = new Map();
  const order = { rug: 0, normal: 1, top: 2 };
  const objs = [...st.objects].sort((a, b) => (order[cat.pieces.get(a.t)?.layer] ?? 1) - (order[cat.pieces.get(b.t)?.layer] ?? 1));
  const marks = [];
  for (const o of objs) {
    const p = cat.pieces.get(o.t);
    const s = o.s || 1;
    const [pw, ph] = p ? [p.w, p.h] : [60, 60];
    const w = ((pw * s) / CELL) * k;
    const h = ((ph * s) / CELL) * k;
    // gestreute Bäume, Büsche und Felsen (Füllbereiche, Natur): nur als Kreis
    if (o.fill || p?.scalable) {
      const color = p?.cat === 'nature' ? (o.t === 'rock' ? '#8a8a84' : '#2f7a36') : CATEGORY[p?.cat] || '#777';
      out.push(`<circle cx="${P(o.x)}" cy="${P(o.y)}" r="${(Math.min(w, h) / 2.4).toFixed(1)}" fill="${color}" fill-opacity="${p?.layer === 'top' ? 0.55 : 0.8}" stroke="#123" stroke-opacity=".4"/>`);
      continue;
    }
    if (!numbers.has(o.t)) numbers.set(o.t, numbers.size + 1);
    counts.set(o.t, (counts.get(o.t) || 0) + 1);
    const color = p ? CATEGORY[p.cat] || '#d07fa8' : '#ff00aa';
    const op = p?.layer === 'rug' ? 0.45 : p?.layer === 'top' ? 0.5 : 0.92;
    const tr = `translate(${P(o.x)} ${P(o.y)}) rotate(${o.rot || 0})${o.flip ? ' scale(-1 1)' : ''}`;
    out.push(
      `<g transform="${tr}"><rect x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3, w / 6).toFixed(1)}" fill="${color}" fill-opacity="${op}" stroke="${p?.light ? '#f0b400' : '#2a2117'}" stroke-width="${p?.light ? 2.2 : 1}" ${p ? '' : 'stroke-dasharray="3 2"'}/>` +
        // Rückseite (im Bild oben = hinten, zur Wand): dunkle Kante
        (p?.layer === 'normal' && h > 6 ? `<path d="M${(-w / 2 + 1).toFixed(1)} ${(-h / 2 + 1).toFixed(1)}H${(w / 2 - 1).toFixed(1)}" stroke="#1d1712" stroke-width="${Math.max(1.5, k / 14).toFixed(1)}"/>` : '') +
        '</g>',
    );
    marks.push([o, numbers.get(o.t), Math.min(w, h)]);
  }
  for (const [o, n, size] of marks) {
    const fh = Math.max(7, Math.min(k * 0.42, size * 0.7 + 4));
    out.push(text(String(n), Number(P(o.x)), Number(P(o.y)) - fh / 2, fh, { anchor: 'middle' }));
  }
  // Raumnummern (R1 …) in der linken oberen Ecke
  for (const r of st.rooms) {
    const [x, y] = roomBox(r);
    const fh = Math.max(8, k * 0.38);
    out.push(text(`R${roomNo.get(r.id)}`, Number(P(x)) + 4, Number(P(y)) + 4, fh, { color: '#7a1010' }));
  }
  // Beschriftungen
  for (const l of st.labels || []) {
    const fh = { s: 0.35, m: 0.5, l: 0.7, xl: 1 }[l.size || 'm'] * k;
    out.push(text(l.text, Number(P(l.x)), Number(P(l.y)) - fh / 2, fh, { anchor: 'middle', color: l.tone === 'ink' ? '#2a1e10' : '#102030' }));
  }
  // Füllbereich-Art
  if (floor === 0)
    for (const f of root.fills || []) {
      const s = f.shape;
      const [cx, cy] = s.k === 'rect' ? [s.x + s.w / 2, s.y + s.h / 2] : s.k === 'ellipse' ? [s.cx, s.cy] : [s.pts.reduce((a, p) => a + p[0], 0) / s.pts.length, s.pts.reduce((a, p) => a + p[1], 0) / s.pts.length];
      out.push(text(f.kind, Number(P(cx)), Number(P(cy)) - k * 0.2, k * 0.4, { anchor: 'middle', color: '#1e4d1e' }));
    }
  out.push('</g>');
  // Koordinaten am Rand (Felder; alle 5, bei kleinen Karten jedes 2.)
  const step = cols <= 16 && rows <= 16 ? 2 : 5;
  const fh = Math.max(8, Math.min(14, M * 0.5));
  for (let i = 0; i <= cols; i += step) out.push(text(String(i), M + i * k, top - fh - 4, fh, { anchor: 'middle', halo: '#f4f1ea' }));
  for (let j = 0; j <= rows; j += step) out.push(text(String(j), M - 4 - textWidth(String(j), fh), top + j * k - fh / 2, fh, { halo: '#f4f1ea' }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join('')}</svg>`;
  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer();
  const legend = {
    rooms: st.rooms.map((r) => `R${roomNo.get(r.id)} = ${r.id}${r.theme ? ` (${r.theme === 'custom' ? r.themeName || 'custom' : r.theme})` : ''}`),
    pieces: [...numbers.entries()].map(([t, n]) => `${n} = ${t} (${esc(cat.pieces.get(t)?.en || 'unknown piece')}) ×${counts.get(t)}`),
  };
  return { png, legend, width: W, height: H, pxPerSquare: k, origin: [M, top] };
}

function roomShape(r, P, attrs) {
  if (r.k === 'circle') return `<circle cx="${P(r.cx)}" cy="${P(r.cy)}" r="${P(r.r)}" ${attrs}/>`;
  if (r.k === 'hull') return `<path d="${hullGeom(r).poly.map(([x, y], i) => `${i ? 'L' : 'M'}${P(x)} ${P(y)}`).join('')}Z" ${attrs}/>`;
  const [x, y, w, h] = roomBox(r);
  return `<rect x="${P(x)}" y="${P(y)}" width="${P(w)}" height="${P(h)}" ${attrs}/>`;
}
