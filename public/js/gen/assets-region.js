// Kartenbauer: Symbole der Regional- und Reisekarte (gen/region.js) in zwei Stilen – Farbe (gedeckte Töne, Tusche-
// konturen wie der übrige Katalog) und Tusche auf Pergament (Sepia, Schraffur, alte Landkarte). Den Stil bestimmt die
// Umgebung der Szene: BIOMES.parchment zeichnet alles in Tusche, sonst farbig. Licht von links oben: die rechte
// Flanke von Bergen, Hügeln und Kronen liegt im Schatten (schraffiert). Berge und Hügel im Profil („Maulwurfshügel“),
// Wälder als Gruppen kleiner Bäume, Orte nach Rang (Großstadt, Stadt, Marktflecken, Dorf, Weiler), Burg, Kloster,
// Turm, Ruine, Höhle, Hort, Schrein, Steinkreis, Mine, Lager, Gasthaus, Schlachtfeld, Brücke, Furt, Pass, Schiff,
// Seeungeheuer, Kompassrose, Maßstab (Meilen und km mit Tagesstrecke) und Kartusche. Dritter Stil „Bemalt“ (BIOMES.
// regionArt): gemalte Symbole aus region-art.js; die dort neu hinzugekommenen Orte (Elfenstadt, Zwergenstadt,
// Orklager) und Schmuckstücke (Einzelbaum, Krater, Wrack, Drache, Spruchband) gibt es in allen drei Stilen.
import { tr } from '../i18n.js';
import { FILL_KINDS } from '../mb-geom.js';
import { RG_SIZE } from './region-util.js';
import { illustratedArt } from './region-art.js';

/** Zwei Farbwelten für Regionalkarten (versteckt: nur erzeugte Karten nutzen sie). base: Wiese als Vorlage. */
export function regionBiomes(base) {
  return {
    region: {
      ...base,
      label: tr('Landkarte (Farbe)'), hidden: true, region: 'colour',
      ground: ['#d9cfa4', '#ddd3a9', '#e2d8b0', '#e6ddb8'],
      land: '#ddd2a6', sea: '#9fbcb5', seaDeep: '#8fb0ab', seaLine: '#5f8784', coast: '#3c2c1a', river: '#7ea8a6', road: '#8c4a2f', track: '#7a5636',
      shadow: '#a7a49e',
    },
    parchment: {
      ...base,
      label: tr('Landkarte (Pergament)'), hidden: true, region: 'parchment',
      ground: ['#e7d6ad', '#ead9b2', '#eedfba', '#f1e3c0'],
      land: '#ead9b2', sea: '#e3d0a6', seaDeep: '#dcc79b', seaLine: '#7a6142', coast: '#3a2816', river: '#dfcca0', road: '#4a3520', track: '#5a432a',
      shadow: '#b9a988',
    },
    regionArt: {
      ...base,
      label: tr('Landkarte (Bemalt)'), hidden: true, region: 'illustrated',
      ground: ['#4a7536', '#517c3a', '#57833e', '#5f8a43'],
      land: '#527d3b', sea: '#7fa9b4', seaDeep: '#2f5566', seaLine: '#e6f2f2', coast: '#e6f2f2', river: '#8ab6c6', road: '#8a5a35', track: '#8a6340',
      shadow: '#7a8a6a',
    },
  };
}

/** Füllbereiche der Regionalkarte: was der Kartenbauer beim Neu-Würfeln streut (px bei 70 px je Feld = Kartenmaß). */
export const REGION_FILLS = {
  rgForest: [['rgWood', 96, [0.9, 1.08], 0.42, 1]],
  rgPinewood: [['rgPines', 92, [0.9, 1.08], 0.42, 1]],
  rgSwampland: [['rgMarsh', 46, [0.9, 1.1], 0.8, 0.35]],
  rgDesert: [['rgDunes', 70, [0.9, 1.1], 1, 0.25]],
  rgTundraland: [['rgTundra', 44, [0.9, 1.1], 1.1, 0.2]],
  rgRange: [['rgMountain', 84, [0.75, 1.2], 0.45, 1]],
  rgHills: [['rgHill', 64, [0.85, 1.1], 0.9, 0.5]],
};
Object.assign(FILL_KINDS, REGION_FILLS);

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, f1, INK, mulberry, smoothPath }). */
export function regionAssets(hlp) {
  const { svgF, f1, mulberry, smoothPath } = hlp;
  const P2 = (x, y) => `${f1(x)} ${f1(y)}`;
  // Stil: Tusche auf Pergament oder Farbe
  const S = (B) => {
    if (B?.region === 'illustrated') {
      return { ink: '#1d1a17', lw: 1.7, thin: 1, paper: '#f2e6c8', lit: '#c9b38a', mid: '#a88f64', shade: '#7d6643', dark: '#5e4a30', snow: '#f5f7f9', snowSh: '#c3ced8', tree: '#6f9a48', treeSh: '#3f6630', conif: '#4f7f40', conifSh: '#2f5a2e', roof: '#b04a32', roofSh: '#7e2e20', wall: '#e6d9bc', water: '#8ab6c6', sand: '#d8b77a', sandSh: '#a88a52', reed: '#4f6a2a', red: '#b03a28', hatch: 0.45, parch: false };
    }
    if (B?.region === 'parchment') {
      return { ink: '#3a2816', lw: 1.5, thin: 0.9, paper: '#f1e4c2', lit: '#efe0bb', mid: '#e2cfa3', shade: '#cdb488', dark: '#b39869', snow: '#f7efdc', snowSh: '#ddd0b4', tree: '#e8d7ae', treeSh: '#c9b183', conif: '#e2cfa4', conifSh: '#c4aa7d', roof: '#d8c29a', roofSh: '#b99f74', wall: '#f0e2c0', water: '#d9c69c', sand: '#ead6a6', sandSh: '#cdb07a', reed: '#5a4428', red: '#6a3b22', hatch: 0.85, parch: true };
    }
    return { ink: '#2f2213', lw: 1.6, thin: 1, paper: '#eee3c4', lit: '#d8c79b', mid: '#c4ad7d', shade: '#9f8559', dark: '#7d6643', snow: '#f5f3ee', snowSh: '#c9d0d4', tree: '#7f9c58', treeSh: '#57723c', conif: '#5f7f4f', conifSh: '#3f5a35', roof: '#a44f39', roofSh: '#7e3a2a', wall: '#e6dcc0', water: '#8db3b0', sand: '#dcbc7c', sandSh: '#b8925a', reed: '#5a6a32', red: '#9c3b28', hatch: 0.55, parch: false };
  };
  const L = (d, c, w, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const F = (d, fill, s, w) => `<path d="${d}" fill="${fill}" stroke="${s.ink}" stroke-width="${f1(w ?? s.lw)}" stroke-linejoin="round"/>`;
  const wrap = (t, body, wob = 1.1) => svgF(RG_SIZE[t][0], RG_SIZE[t][1], body, wob);

  // --- Berge ----------------------------------------------------------------------------------------------------------
  /** Profilberg: Fuß von x0 bis x1 auf Höhe by, Spitze (ax, ay); Schattenflanke rechts schraffiert, Schneekappe. */
  const peak = (s, r, x0, x1, by, ax, ay, snow) => {
    const lc = [x0 + (ax - x0) * 0.45 + r() * 3, ay + (by - ay) * 0.42 + r() * 4];
    const rc = [ax + (x1 - ax) * 0.5 + r() * 3, ay + (by - ay) * 0.4 + r() * 4];
    const outline = `M${P2(x0, by)} Q${P2(lc[0] - 4, lc[1] + 6)} ${P2(ax, ay)} Q${P2(rc[0] + 3, rc[1] + 5)} ${P2(x1, by)}`;
    // Grat: von der Spitze schräg nach unten rechts, trennt Licht und Schatten
    const gx = ax + (x1 - ax) * 0.18 + r() * 4;
    const ridge = `M${P2(ax, ay)} Q${P2(ax + 2, ay + (by - ay) * 0.45)} ${P2(gx, by)}`;
    const shadeP = `M${P2(ax, ay)} Q${P2(ax + 2, ay + (by - ay) * 0.45)} ${P2(gx, by)} L${P2(x1, by)} Q${P2(rc[0] + 3, rc[1] + 5)} ${P2(ax, ay)}Z`;
    let hatch = '';
    const nh = Math.max(4, Math.round((x1 - gx) / 5));
    for (let k = 1; k < nh; k++) {
      const t = k / nh;
      const bx = gx + (x1 - gx) * t;
      const top = [ax + (bx - ax) * 0.35 + 2, ay + (by - ay) * (0.18 + t * 0.55) + r() * 3];
      hatch += `M${P2(top[0], top[1])} L${P2(bx - 2, by - 1.5)}`;
    }
    let snowB = '';
    if (snow) {
      const sy = ay + (by - ay) * (0.3 + r() * 0.08);
      const sl = ax - (ax - x0) * 0.3;
      const sr = ax + (x1 - ax) * 0.32;
      let d = `M${P2(ax, ay)} L${P2(sl, sy - 2)}`;
      const m = 5;
      for (let k = 1; k <= m; k++) d += ` L${P2(sl + ((sr - sl) * k) / m, sy + (k % 2 ? 5 + r() * 4 : -1 + r() * 2))}`;
      d += ' Z';
      snowB = `<path d="${d}" fill="${s.snow}" stroke="none"/>${L(`M${P2(ax + 1, ay + 3)} L${P2(ax + (sr - ax) * 0.7, sy + 2)}`, s.snowSh, 2.2, ' opacity=".9"')}`;
    }
    return `<path d="${outline} Z" fill="${s.lit}"/><path d="${shadeP}" fill="${s.parch ? s.mid : s.shade}"/>${L(hatch, s.ink, s.thin * 0.8, ` opacity="${s.hatch}"`)}${snowB}${L(ridge, s.ink, s.thin * 0.9, ' opacity=".7"')}${L(outline, s.ink, s.lw)}`;
  };
  const mountain = (v, B) => {
    const s = S(B);
    const r = mulberry(v % 6 * 131 + 7);
    const snow = v >= 6;
    const [w, h] = RG_SIZE.rgMountain;
    const by = h - 4;
    let body = '';
    const kind = v % 6;
    // Doppelgipfel bei manchen Formen: kleiner Nebengipfel hinten
    if (kind === 1 || kind === 4) body += peak(s, r, w * 0.42, w - 4, by - 2, w * 0.68, h * 0.34, snow && kind === 4);
    if (kind === 3) body += peak(s, r, 3, w * 0.55, by - 2, w * 0.26, h * 0.4, false);
    body += peak(s, r, 6 + r() * 4, w - 8 - r() * 6, by, w * (0.42 + r() * 0.12), 6 + r() * 10 + (kind === 5 ? 10 : 0), snow);
    body += L(`M${P2(4, by)} L${P2(18, by)} M${P2(w - 22, by)} L${P2(w - 6, by)}`, s.ink, s.thin, ' opacity=".55"');
    return wrap('rgMountain', body);
  };
  const bigPeak = (v, B) => {
    const s = S(B);
    const r = mulberry(v * 77 + 3);
    const [w, h] = RG_SIZE.rgPeak;
    const by = h - 5;
    let body = peak(s, r, w * 0.5, w - 4, by - 4, w * 0.74, h * 0.3, true);
    body += peak(s, r, 4, w - 18, by, w * (0.4 + r() * 0.08), 4, true);
    return wrap('rgPeak', body);
  };
  const volcano = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgVolcano;
    const by = h - 4;
    const out = `M${P2(6, by)} Q${P2(30, 54)} ${P2(42, 34)} L${P2(70, 34)} Q${P2(82, 54)} ${P2(w - 6, by)}`;
    const sh = `M${P2(60, 34)} L${P2(70, 34)} Q${P2(82, 54)} ${P2(w - 6, by)} L${P2(70, by)} Q${P2(66, 60)} ${P2(60, 34)}Z`;
    const smoke = `M${P2(56, 30)} q-8 -6 -2 -12 q8 -6 2 -12 q-6 -6 4 -10`;
    return wrap('rgVolcano', `<path d="${out} Z" fill="${s.lit}"/><path d="${sh}" fill="${s.shade}"/><ellipse cx="56" cy="34" rx="14" ry="3.6" fill="${s.parch ? s.dark : '#6a3a22'}" stroke="${s.ink}" stroke-width="${s.thin}"/>${s.parch ? '' : `<path d="M50 35 q-3 14 -8 22 M60 36 q2 12 6 18" fill="none" stroke="#c4552c" stroke-width="2.4" stroke-linecap="round"/>`}${L(out, s.ink, s.lw)}${L(smoke, s.ink, s.thin * 1.2, ' opacity=".75"')}`);
  };
  const hill = (v, B) => {
    const s = S(B);
    const r = mulberry(v * 53 + 11);
    const [w, h] = RG_SIZE.rgHill;
    const by = h - 4;
    const m = 1 + (v % 3);
    let body = '';
    const xs = m === 1 ? [w * 0.5] : m === 2 ? [w * 0.38, w * 0.64] : [w * 0.28, w * 0.5, w * 0.74];
    // hintere Kuppe zuerst, vordere überdeckt sie
    const order = xs.map((cx, k) => [cx, k]).sort((a, b2) => (a[1] === 1 ? -1 : b2[1] === 1 ? 1 : 0));
    for (const [cx, k] of order) {
      const hw = (m === 1 ? w * 0.44 : m === 2 ? w * 0.33 : w * 0.25) * (0.9 + r() * 0.2);
      const back = m === 3 && k === 1;
      const yb = back ? by - 4 : by;
      const top = yb - (h - 8) * (0.62 + r() * 0.3) * (back ? 1.05 : 0.9);
      const d = `M${P2(cx - hw, yb)} C${P2(cx - hw * 0.55, top)} ${P2(cx + hw * 0.45, top)} ${P2(cx + hw, yb)}`;
      const shadeP = `M${P2(cx + hw * 0.05, top + (yb - top) * 0.1)} C${P2(cx + hw * 0.5, top)} ${P2(cx + hw * 0.8, yb - (yb - top) * 0.4)} ${P2(cx + hw, yb)} L${P2(cx + hw * 0.15, yb)} Q${P2(cx + hw * 0.25, top + (yb - top) * 0.5)} ${P2(cx + hw * 0.05, top + (yb - top) * 0.1)}Z`;
      let hatch = '';
      for (let q = 0; q < 4; q++) {
        const x = cx + hw * (0.3 + q * 0.17);
        hatch += `M${P2(x, yb - (yb - top) * (0.72 - q * 0.14))} l${P2(hw * 0.1, (yb - top) * (0.5 - q * 0.08))}`;
      }
      body += `<path d="${d} Z" fill="${s.lit}"/><path d="${shadeP}" fill="${s.parch ? s.mid : s.mid}" opacity=".8"/>${L(hatch, s.ink, s.thin * 0.8, ` opacity="${s.hatch}"`)}${L(d, s.ink, s.lw)}`;
    }
    body += L(`M${P2(w * 0.08, by + 0.5)} L${P2(w * 0.3, by + 0.5)} M${P2(w * 0.62, by + 0.5)} L${P2(w * 0.92, by + 0.5)}`, s.ink, s.thin, ' opacity=".5"');
    return wrap('rgHill', body);
  };

  // --- Bäume ----------------------------------------------------------------------------------------------------------
  /** Laubbaum von der Seite: Krone mit Buckeln, Stamm, Schatten rechts. */
  const leafTree = (s, r, x, yb, rr) => {
    const cy = yb - rr - 3;
    const n = 7;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283 + 0.3;
      const k = 1 + (r() - 0.5) * 0.22;
      return [x + Math.cos(a) * rr * k, cy + Math.sin(a) * rr * 0.92 * k];
    });
    const crown = smoothPath(pts);
    const shade = `M${P2(x + rr * 0.15, cy - rr * 0.9)} Q${P2(x + rr * 1.15, cy - rr * 0.2)} ${P2(x + rr * 0.35, cy + rr * 0.92)} Q${P2(x + rr * 0.55, cy)} ${P2(x + rr * 0.15, cy - rr * 0.9)}Z`;
    const trunk = L(`M${P2(x, cy + rr * 0.7)} L${P2(x, yb)}`, s.ink, s.lw * 1.05);
    const hatch = s.parch ? L(`M${P2(x + rr * 0.35, cy - rr * 0.4)} l${P2(rr * 0.35, rr * 0.45)} M${P2(x + rr * 0.25, cy + rr * 0.05)} l${P2(rr * 0.4, rr * 0.4)}`, s.ink, s.thin * 0.8, ' opacity=".8"') : '';
    return `${trunk}<path d="${crown}" fill="${s.tree}"/><path d="${shade}" fill="${s.treeSh}" opacity="${s.parch ? 0.5 : 0.85}"/>${hatch}<path d="${crown}" fill="none" stroke="${s.ink}" stroke-width="${f1(s.lw)}"/>`;
  };
  /** Nadelbaum: gestufte Spitze. */
  const pineTree = (s, r, x, yb, hh) => {
    const w2 = hh * 0.36;
    const top = yb - hh;
    let d = `M${P2(x, top)}`;
    const tiers = 3;
    for (let k = 1; k <= tiers; k++) {
      const y = top + (hh - 4) * (k / tiers);
      const ww = w2 * (0.45 + 0.55 * (k / tiers));
      d += ` L${P2(x + ww, y)} L${P2(x + ww * 0.45, y - 1.5)}`;
    }
    d += ` L${P2(x - w2 * 0.45, yb - 5.5)}`;
    for (let k = tiers; k >= 1; k--) {
      const y = top + (hh - 4) * (k / tiers);
      const ww = w2 * (0.45 + 0.55 * (k / tiers));
      d += ` L${P2(x - ww, y)} L${P2(x - ww * 0.45, y - (k > 1 ? (hh - 4) / tiers : 0) + 1.5)}`;
    }
    d += 'Z';
    const shade = `M${P2(x, top)} L${P2(x + w2, yb - 4)} L${P2(x + 1, yb - 4)}Z`;
    return `${L(`M${P2(x, yb - 5)} L${P2(x, yb)}`, s.ink, s.lw)}<path d="${d}" fill="${s.conif}"/><path d="${shade}" fill="${s.conifSh}" opacity="${s.parch ? 0.55 : 0.85}"/><path d="${d}" fill="none" stroke="${s.ink}" stroke-width="${f1(s.lw * 0.95)}" stroke-linejoin="round"/>`;
  };
  /** Gruppe von Bäumen in drei Reihen, hinten kleiner (räumlich gestaffelt). */
  const grove = (t, v, B, pine) => {
    const s = S(B);
    const r = mulberry(v * 97 + (pine ? 5 : 1));
    const [w, h] = RG_SIZE[t];
    const rows = pine ? [[h * 0.5, 5], [h * 0.74, 5], [h - 3, 4]] : [[h * 0.48, 4], [h * 0.73, 5], [h - 3, 4]];
    let body = '';
    rows.forEach(([yb, m], ri) => {
      for (let k = 0; k < m; k++) {
        if (r() < 0.12 && ri !== 1) continue;
        const x = (w / (m + 0.4)) * (k + 0.7) + (ri % 2 ? w / (m + 0.4) / 2 - 6 : 0) + (r() - 0.5) * 8;
        if (x < 10 || x > w - 10) continue;
        const sc = 0.85 + ri * 0.08 + r() * 0.12;
        body += pine ? pineTree(s, r, x, yb + (r() - 0.5) * 3, 26 * sc) : leafTree(s, r, x, yb + (r() - 0.5) * 3, 10.5 * sc);
      }
    });
    return wrap(t, body, 1);
  };
  const deadWood = (v, B) => {
    const s = S(B);
    const r = mulberry(v * 41 + 9);
    const [w, h] = RG_SIZE.rgDeadWood;
    let body = '';
    for (let k = 0; k < 5; k++) {
      const x = 10 + k * 15 + r() * 6;
      const yb = h - 4 - (k % 2) * 10;
      const ht = 26 + r() * 10;
      body += L(`M${P2(x, yb)} L${P2(x + 1, yb - ht)} M${P2(x + 0.5, yb - ht * 0.6)} l${P2(-7, -7)} M${P2(x + 1, yb - ht * 0.75)} l${P2(6, -8)} M${P2(x, yb - ht * 0.4)} l${P2(5, -4)}`, s.ink, s.lw);
    }
    return wrap('rgDeadWood', body);
  };
  const marsh = (v, B) => {
    const s = S(B);
    const r = mulberry(v * 29 + 4);
    const [w, h] = RG_SIZE.rgMarsh;
    let reeds = '';
    const m = 4 + (v % 2);
    for (let k = 0; k < m; k++) {
      const x = w * 0.28 + k * (w * 0.44) / (m - 1) + (r() - 0.5) * 2;
      const ht = 12 + r() * 8;
      reeds += `M${P2(x, h - 9)} Q${P2(x + (r() - 0.5) * 4, h - 9 - ht * 0.6)} ${P2(x + (k - m / 2) * 1.6, h - 9 - ht)}`;
    }
    const water = `M${P2(4, h - 7)} L${P2(w * 0.3, h - 7)} M${P2(w * 0.42, h - 4)} L${P2(w - 5, h - 4)} M${P2(10, h - 2)} L${P2(w * 0.5, h - 2)}`;
    return wrap('rgMarsh', `${L(water, s.parch ? s.ink : '#4f7d82', s.thin, ' opacity=".8"')}${L(reeds, s.parch ? s.ink : s.reed, s.lw * 0.9)}`);
  };
  const dunes = (v, B) => {
    const s = S(B);
    const r = mulberry(v * 61 + 2);
    const [w, h] = RG_SIZE.rgDunes;
    let body = '';
    for (let k = 0; k < 2 + (v % 2); k++) {
      const x0 = 4 + k * 20 + r() * 6;
      const y = h - 4 - k * 6;
      const ww = 30 + r() * 14;
      const d = `M${P2(x0, y)} Q${P2(x0 + ww * 0.45, y - 13)} ${P2(x0 + ww, y)}`;
      const sh = `M${P2(x0 + ww * 0.5, y - 6.5)} Q${P2(x0 + ww * 0.8, y - 5)} ${P2(x0 + ww, y)} Q${P2(x0 + ww * 0.7, y - 2)} ${P2(x0 + ww * 0.5, y - 6.5)}Z`;
      body += `<path d="${sh}" fill="${s.sandSh}" opacity=".8"/>${L(d, s.ink, s.lw * 0.9)}`;
    }
    let dots = '';
    for (let k = 0; k < 8; k++) dots += `<circle cx="${f1(6 + r() * (w - 12))}" cy="${f1(h - 2 - r() * 5)}" r=".9" fill="${s.ink}" opacity=".6"/>`;
    return wrap('rgDunes', body + dots);
  };
  const tundra = (v, B) => {
    const s = S(B);
    const r = mulberry(v * 19 + 6);
    const [w, h] = RG_SIZE.rgTundra;
    let d = '';
    for (let k = 0; k < 3; k++) {
      const x = 8 + k * 14 + r() * 4;
      const y = h - 4 - (k % 2) * 4;
      d += `M${P2(x - 4, y)} l2 -6 M${P2(x, y)} l0 -8 M${P2(x + 4, y)} l-2 -6`;
    }
    return wrap('rgTundra', `${L(d, s.parch ? s.ink : '#5c6a55', s.thin * 1.1)}${L(`M${P2(4, h - 2)} L${P2(w - 6, h - 2)}`, s.parch ? s.ink : '#9fb0b8', s.thin, ' opacity=".6" stroke-dasharray="3 4"')}`);
  };

  // --- Orte -----------------------------------------------------------------------------------------------------------
  /** Haus von der Seite: Wand, Satteldach (Licht links), Giebel nach vorn. */
  const house = (s, x, yb, w, h, roofH, roof = s.roof) => {
    const wall = `M${P2(x, yb)} L${P2(x, yb - h)} L${P2(x + w, yb - h)} L${P2(x + w, yb)}Z`;
    const r1 = `M${P2(x - 1.5, yb - h)} L${P2(x + w * 0.5, yb - h - roofH)} L${P2(x + w + 1.5, yb - h)}Z`;
    const rs = `M${P2(x + w * 0.5, yb - h - roofH)} L${P2(x + w + 1.5, yb - h)} L${P2(x + w * 0.5, yb - h)}Z`;
    return `${F(wall, s.wall, s, s.lw * 0.85)}<path d="${r1}" fill="${roof}"/><path d="${rs}" fill="${s.parch ? s.roofSh : s.roofSh}" opacity=".8"/><path d="${r1}" fill="none" stroke="${s.ink}" stroke-width="${f1(s.lw * 0.85)}" stroke-linejoin="round"/>`;
  };
  /** Turm mit Spitzdach (Kirche, Burg). */
  const tower = (s, x, yb, w, h, roofH, flag = false, roof = s.roof) => {
    let b = house(s, x, yb, w, h, roofH, roof);
    if (flag) b += `${L(`M${P2(x + w / 2, yb - h - roofH)} l0 -9`, s.ink, s.thin)}<path d="M${P2(x + w / 2, yb - h - roofH - 9)} l7 2.2 l-7 2.2Z" fill="${s.red}" stroke="${s.ink}" stroke-width=".7"/>`;
    return b;
  };
  const church = (s, x, yb, sc = 1) => `${house(s, x + 6 * sc, yb, 14 * sc, 8 * sc, 6 * sc)}${tower(s, x, yb, 7 * sc, 14 * sc, 9 * sc)}${L(`M${P2(x + 3.5 * sc, yb - 23 * sc)} l0 -5 M${P2(x + 1.8 * sc, yb - 26 * sc)} l3.4 0`, s.ink, s.thin)}`;
  /** Stadtmauer als Bogen vor den Häusern, mit Türmen. */
  const wallRing = (s, cx, cy, rx, ry, towers) => {
    const front = `M${P2(cx - rx, cy)} A${P2(rx, ry)} 0 0 0 ${P2(cx + rx, cy)}`;
    let t = '';
    for (let k = 0; k < towers; k++) {
      const a = Math.PI - (Math.PI * (k + 0.5)) / towers;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      t += `<rect x="${f1(x - 3.2)}" y="${f1(y - 9)}" width="6.4" height="10" fill="${s.wall}" stroke="${s.ink}" stroke-width="${f1(s.lw * 0.8)}"/>`;
    }
    return `${L(front, s.ink, 4.6)}${L(front, s.parch ? s.mid : '#cbbd9c', 2.4)}${t}`;
  };
  const anchor = (s, x, y) => L(`M${P2(x, y - 6)} l0 10 M${P2(x - 4, y - 3)} l8 0 M${P2(x - 5, y + 1)} q5 6 10 0`, s.ink, s.lw * 0.9) + `<circle cx="${f1(x)}" cy="${f1(y - 7.5)}" r="1.6" fill="none" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>`;
  const castleKeep = (s, x, yb, sc = 1) => `${tower(s, x, yb, 8 * sc, 18 * sc, 7 * sc, true)}<path d="M${P2(x - 1, yb - 18 * sc)} h${f1(10 * sc)}" stroke="${s.ink}" stroke-width="${f1(s.lw)}" stroke-dasharray="2 1.6"/>`;
  const city = (v, B) => {
    const s = S(B);
    const r = mulberry((v >> 2) * 37 + 3);
    const [w, h] = RG_SIZE.rgCity;
    const cy = h - 18;
    let body = `<ellipse cx="${w / 2}" cy="${cy}" rx="${w * 0.44}" ry="13" fill="${s.parch ? s.mid : '#c9b994'}" opacity=".55"/>`;
    // Häuser in drei Reihen, hinten höher (Hanglage), Kathedrale in der Mitte
    const rows = [[cy - 8, 7], [cy - 2, 8], [cy + 5, 7]];
    rows.forEach(([yb, m], ri) => {
      for (let k = 0; k < m; k++) {
        const x = w * 0.1 + (k / m) * w * 0.8 + (ri % 2) * 4 + (r() - 0.5) * 3;
        if (ri === 0 && Math.abs(x - w * 0.47) < 9) continue;
        body += house(s, x, yb, 8 + r() * 3, 6 + r() * 4, 5 + r() * 2, r() < 0.2 ? s.roofSh : s.roof);
      }
      if (ri === 0) body += church(s, w * 0.42, yb - 2, 1.25);
    });
    if (v & 1) body += castleKeep(s, w * 0.76, cy - 6, 1.15);
    body += wallRing(s, w / 2, cy + 2, w * 0.45, 12, 6);
    if (v & 2) body += anchor(s, w / 2, h - 5);
    return wrap('rgCity', body, 0.9);
  };
  const town = (v, B) => {
    const s = S(B);
    const r = mulberry((v >> 2) * 59 + 1);
    const [w, h] = RG_SIZE.rgTown;
    const cy = h - 14;
    let body = `<ellipse cx="${w / 2}" cy="${cy}" rx="${w * 0.42}" ry="9" fill="${s.parch ? s.mid : '#c9b994'}" opacity=".5"/>`;
    for (const [yb, m] of [[cy - 5, 4], [cy + 2, 5]]) {
      for (let k = 0; k < m; k++) {
        const x = w * 0.14 + (k / m) * w * 0.72 + (r() - 0.5) * 3;
        body += house(s, x, yb, 7.5 + r() * 2, 5.5 + r() * 3, 4.5 + r() * 2);
      }
    }
    body += church(s, w * 0.44, cy - 7, 1);
    if (v & 1) body += castleKeep(s, w * 0.72, cy - 4, 0.95);
    body += wallRing(s, w / 2, cy + 1, w * 0.42, 8, 4);
    if (v & 2) body += anchor(s, w / 2, h - 3);
    return wrap('rgTown', body, 0.9);
  };
  const market = (v, B) => {
    const s = S(B);
    const r = mulberry((v >> 2) * 23 + 5);
    const [w, h] = RG_SIZE.rgMarket;
    const yb = h - 8;
    let body = `<ellipse cx="${w / 2}" cy="${yb + 1}" rx="${w * 0.42}" ry="5.5" fill="none" stroke="${s.ink}" stroke-width="${f1(s.thin)}" opacity=".7"/>`;
    body += house(s, 5, yb, 9, 6.5, 5);
    body += church(s, w * 0.38, yb - 1, 0.95);
    body += house(s, w - 15 + r() * 2, yb + 1, 9, 6, 5);
    if (v & 1) body += castleKeep(s, w - 10, yb - 4, 0.75);
    if (v & 2) body += anchor(s, w / 2, h - 1);
    return wrap('rgMarket', body, 0.9);
  };
  const village = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgVillage;
    const yb = h - 4;
    return wrap('rgVillage', `<circle cx="${w / 2}" cy="${yb - 6}" r="${f1(w * 0.44)}" fill="none" stroke="${s.ink}" stroke-width="${f1(s.thin)}" opacity=".6"/>${house(s, 4, yb, 8, 5.5, 4)}${church(s, w * 0.48, yb - 1, 0.8)}`, 0.8);
  };
  const hamlet = (v, B) => {
    const s = S(B);
    const [, h] = RG_SIZE.rgHamlet;
    return wrap('rgHamlet', `${house(s, 3, h - 3, 7, 5, 4)}${house(s, 11, h - 2, 7, 4.5, 4)}`, 0.7);
  };
  const castle = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgCastle;
    const yb = h - 9;
    const mound = `M${P2(3, h - 3)} Q${P2(w / 2, yb - 10)} ${P2(w - 3, h - 3)}`;
    if (v === 3) {
      // Feste: Palisade mit Turm
      let pal = '';
      for (let x = 8; x <= w - 8; x += 3.4) pal += `M${P2(x, yb + 2)} l0 -8`;
      return wrap('rgCastle', `<path d="${mound} Z" fill="${s.lit}"/>${L(mound, s.ink, s.lw)}${tower(s, w / 2 - 5, yb - 2, 10, 16, 6, true)}${L(pal, s.ink, s.lw * 0.9)}`);
    }
    const wallD = `M${P2(10, yb)} L${P2(10, yb - 9)} L${P2(w - 10, yb - 9)} L${P2(w - 10, yb)}Z`;
    let cren = '';
    for (let x = 12; x < w - 11; x += 4) cren += `<rect x="${f1(x)}" y="${f1(yb - 11.5)}" width="2.2" height="2.6" fill="${s.wall}" stroke="${s.ink}" stroke-width=".6"/>`;
    return wrap('rgCastle', `<path d="${mound} Z" fill="${s.lit}"/>${L(mound, s.ink, s.lw)}${F(wallD, s.wall, s)}${cren}${tower(s, 5, yb, 9, 20, 7, true)}${tower(s, w - 14, yb, 9, 20, 7, true)}${v === 1 ? tower(s, w / 2 - 4, yb - 6, 8, 18, 7, false) : ''}<path d="M${P2(w / 2 - 3, yb)} l0 -5 q3 -3 6 0 l0 5Z" fill="${s.ink}"/>`);
  };
  const monastery = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgMonastery;
    const yb = h - 5;
    return wrap('rgMonastery', `${F(`M${P2(w * 0.45, yb)} L${P2(w * 0.45, yb - 7)} L${P2(w - 4, yb - 7)} L${P2(w - 4, yb)}Z`, s.wall, s, s.lw * 0.8)}${L(`M${P2(w * 0.52, yb - 3.5)} L${P2(w - 7, yb - 3.5)}`, s.ink, s.thin, ' stroke-dasharray="1.6 1.6"')}${house(s, 4, yb, 18, 9, 7)}${tower(s, 18, yb, 7, 17, 8)}${L(`M${P2(21.5, yb - 25)} l0 -6 M${P2(19.5, yb - 28.5)} l4 0`, s.ink, s.lw * 0.9)}`);
  };
  const towerSym = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgTower;
    const yb = h - 3;
    const x = w / 2 - 5;
    let body = `${L(`M${P2(3, yb)} L${P2(w - 3, yb)}`, s.ink, s.thin, ' opacity=".6"')}${F(`M${P2(x, yb)} L${P2(x + 0.8, yb - 26)} L${P2(x + 9.2, yb - 26)} L${P2(x + 10, yb)}Z`, s.wall, s)}`;
    if (v === 1) body += `${F(`M${P2(x - 1, yb - 26)} L${P2(x + 5, yb - 40)} L${P2(x + 11, yb - 26)}Z`, s.parch ? s.mid : '#5d4a7a', s)}<path d="M${P2(x + 5, yb - 43)} l1 2 l2 .3 l-1.5 1.4 l.4 2 l-1.9 -1 l-1.9 1 l.4 -2 l-1.5 -1.4 l2 -.3Z" fill="${s.parch ? s.ink : '#e7c64a'}"/>`;
    else if (v === 2) body += `${F(`M${P2(x - 1, yb - 26)} h12 v-4 h-12Z`, s.ink, s)}<circle cx="${f1(x + 5)}" cy="${f1(yb - 33)}" r="3.2" fill="${s.parch ? s.paper : '#f0d36a'}" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>${L(`M${P2(x - 3, yb - 33)} l-6 -2 M${P2(x + 13, yb - 33)} l6 -2 M${P2(x - 3, yb - 30)} l-6 1 M${P2(x + 13, yb - 30)} l6 1`, s.ink, s.thin)}`;
    else {
      let cren = '';
      for (let k = 0; k < 3; k++) cren += `<rect x="${f1(x - 1 + k * 4.4)}" y="${f1(yb - 30)}" width="3" height="4" fill="${s.wall}" stroke="${s.ink}" stroke-width=".8"/>`;
      body += cren + L(`M${P2(x + 5, yb - 18)} l0 3`, s.ink, 1.6);
    }
    return wrap('rgTower', body);
  };
  const ruin = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgRuin;
    const yb = h - 4;
    const stump = `M${P2(6, yb)} L${P2(6, yb - 18)} L${P2(9, yb - 21)} L${P2(12, yb - 16)} L${P2(15, yb - 20)} L${P2(15, yb)}Z`;
    const wallD = `M${P2(15, yb)} L${P2(15, yb - 11)} L${P2(21, yb - 13)} L${P2(25, yb - 8)} L${P2(30, yb - 10)} L${P2(33, yb - 5)} L${P2(36, yb - 6)} L${P2(36, yb)}Z`;
    let rubble = '';
    for (const [x, y] of [[26, yb + 1], [31, yb], [38, yb + 1], [3, yb + 1]]) rubble += `<circle cx="${x}" cy="${y}" r="1.6" fill="${s.mid}" stroke="${s.ink}" stroke-width=".7"/>`;
    return wrap('rgRuin', `${F(wallD, s.parch ? s.mid : '#b8ae96', s)}${F(stump, s.parch ? s.mid : '#c2b89f', s)}${L(`M${P2(9, yb - 10)} l0 -4 M${P2(20, yb - 7)} l3 0`, s.ink, s.thin)}${rubble}`, 1.3);
  };
  const rockBase = (s, w, h) => `M${P2(3, h - 3)} Q${P2(5, h * 0.35)} ${P2(w * 0.4, h * 0.22)} Q${P2(w * 0.8, h * 0.2)} ${P2(w - 3, h - 3)}Z`;
  const cave = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgCave;
    return wrap('rgCave', `${F(rockBase(s, w, h), s.lit, s)}<path d="M${P2(w * 0.32, h - 3)} L${P2(w * 0.32, h * 0.62)} Q${P2(w * 0.5, h * 0.36)} ${P2(w * 0.68, h * 0.62)} L${P2(w * 0.68, h - 3)}Z" fill="${s.parch ? s.ink : '#2a2018'}"/>${L(`M${P2(w * 0.72, h * 0.4)} l6 6 M${P2(w * 0.78, h * 0.32)} l5 5`, s.ink, s.thin, ' opacity=".7"')}`);
  };
  const lair = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgLair;
    if (v === 1) {
      // Drache: Umriss mit Flügel
      const d = `M${P2(4, h - 6)} Q${P2(12, h - 14)} ${P2(18, h - 10)} L${P2(22, h - 22)} L${P2(26, h - 12)} Q${P2(32, h - 14)} ${P2(34, h - 20)} L${P2(39, h - 18)} L${P2(34, h - 14)} Q${P2(30, h - 4)} ${P2(18, h - 5)} Q${P2(10, h - 2)} ${P2(4, h - 6)}Z`;
      return wrap('rgLair', `${F(rockBase(s, w, h * 1.1), s.lit, s, s.thin)}${F(d, s.parch ? s.ink : '#7a2e22', s, s.thin)}`);
    }
    const skull = `<circle cx="${w / 2}" cy="${h * 0.42}" r="8" fill="${s.paper}" stroke="${s.ink}" stroke-width="${f1(s.lw)}"/><rect x="${w / 2 - 4.5}" y="${h * 0.42 + 4}" width="9" height="5" rx="1.5" fill="${s.paper}" stroke="${s.ink}" stroke-width="${f1(s.lw * 0.8)}"/><circle cx="${w / 2 - 3}" cy="${h * 0.4}" r="2.1" fill="${s.ink}"/><circle cx="${w / 2 + 3}" cy="${h * 0.4}" r="2.1" fill="${s.ink}"/>`;
    return wrap('rgLair', `${F(`M${P2(3, h - 2)} Q${P2(w / 2, h - 12)} ${P2(w - 3, h - 2)}Z`, s.lit, s)}${skull}`);
  };
  const shrine = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgShrine;
    const yb = h - 3;
    return wrap('rgShrine', `${F(`M${P2(5, yb)} h${w - 10} v-3 h-${w - 10}Z`, s.wall, s, s.thin)}${L(`M${P2(8, yb - 3)} v-10 M${P2(w - 8, yb - 3)} v-10`, s.ink, s.lw * 1.3)}${F(`M${P2(4, yb - 13)} L${P2(w / 2, yb - 21)} L${P2(w - 4, yb - 13)}Z`, s.roof, s, s.thin * 1.2)}<path d="M${P2(w / 2, yb - 30)} l1.3 3.4 l3.6 .3 l-2.8 2.3 l.9 3.5 l-3 -2 l-3 2 l.9 -3.5 l-2.8 -2.3 l3.6 -.3Z" fill="${s.parch ? s.ink : '#e7c64a'}" stroke="${s.ink}" stroke-width=".5"/>`);
  };
  const stones = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgStones;
    let b = `<ellipse cx="${w / 2}" cy="${h - 8}" rx="${w * 0.42}" ry="6" fill="none" stroke="${s.ink}" stroke-width="${f1(s.thin)}" opacity=".5"/>`;
    const pos = [[0.12, 0.62], [0.3, 0.5], [0.5, 0.46], [0.7, 0.5], [0.88, 0.62], [0.24, 0.9], [0.5, 0.95], [0.76, 0.9]];
    for (const [px, py] of pos) {
      const x = px * w;
      const y = py * h;
      b += F(`M${P2(x - 2.4, y)} L${P2(x - 2, y - 9)} Q${P2(x, y - 11)} ${P2(x + 2, y - 9)} L${P2(x + 2.4, y)}Z`, s.parch ? s.mid : '#b5ad98', s, s.thin);
    }
    return wrap('rgStones', b);
  };
  const mine = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgMine;
    return wrap('rgMine', `${F(rockBase(s, w, h), s.lit, s)}${F(`M${P2(w * 0.3, h - 3)} v-11 h${f1(w * 0.4)} v11Z`, s.parch ? s.ink : '#2a2018', s, s.thin)}${L(`M${P2(w * 0.26, h - 14)} h${f1(w * 0.48)} M${P2(w * 0.3, h - 3)} v-11 M${P2(w * 0.7, h - 3)} v-11`, s.parch ? s.dark : '#8a6a42', 2.6)}${L(`M${P2(w * 0.62, h * 0.18)} l8 8 M${P2(w * 0.86, h * 0.16)} l-8 8`, s.ink, s.lw)}`);
  };
  const camp = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgCamp;
    const tent = (x, yb, tw, th) => `${F(`M${P2(x, yb)} L${P2(x + tw / 2, yb - th)} L${P2(x + tw, yb)}Z`, s.parch ? s.lit : '#c9b48a', s)}<path d="M${P2(x + tw / 2, yb - th)} L${P2(x + tw, yb)} L${P2(x + tw / 2, yb)}Z" fill="${s.shade}" opacity=".7"/>${L(`M${P2(x + tw / 2, yb)} l0 -5`, s.ink, s.thin)}`;
    return wrap('rgCamp', `${tent(3, h - 6, 16, 14)}${tent(20, h - 3, 17, 15)}${L(`M${P2(14, h - 2)} q2 -5 4 0`, s.parch ? s.ink : '#c4552c', s.lw)}`);
  };
  const inn = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgInn;
    return wrap('rgInn', `${house(s, 3, h - 3, 18, 9, 7)}${L(`M${P2(23, h - 3)} v-17 h7`, s.ink, s.lw)}<rect x="${f1(25)}" y="${f1(h - 18)}" width="6" height="5" fill="${s.parch ? s.paper : '#d4a03c'}" stroke="${s.ink}" stroke-width=".8"/>`);
  };
  const battle = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgBattle;
    const sword = (rot) => `<g transform="rotate(${rot} ${w / 2} ${h / 2})">${F(`M${P2(w / 2 - 1.5, 4)} L${P2(w / 2 + 1.5, 4)} L${P2(w / 2 + 1.5, h - 12)} L${P2(w / 2 - 1.5, h - 12)}Z`, s.parch ? s.paper : '#d9d6cc', s, s.thin)}${L(`M${P2(w / 2 - 6, h - 12)} h12`, s.ink, 2.2)}${L(`M${P2(w / 2, h - 12)} v6`, s.parch ? s.ink : '#6a4a2a', 2.4)}</g>`;
    return wrap('rgBattle', sword(-40) + sword(40));
  };

  // --- Wege ---------------------------------------------------------------------------------------------------------
  const bridge = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgBridge;
    const deck = v === 1 ? '#a88a5c' : s.parch ? s.lit : '#cfc4a6';
    return wrap('rgBridge', `${F(`M${P2(6, 5)} L${P2(w - 6, 5)} L${P2(w - 6, h - 5)} L${P2(6, h - 5)}Z`, deck, s, s.thin * 1.1)}${L(`M${P2(2, 2)} L${P2(7, 5)} L${P2(w - 7, 5)} L${P2(w - 2, 2)} M${P2(2, h - 2)} L${P2(7, h - 5)} L${P2(w - 7, h - 5)} L${P2(w - 2, h - 2)}`, s.ink, s.lw)}`, 0.6);
  };
  const ford = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgFord;
    let d = '';
    for (let x = 5; x < w - 3; x += 5) d += `<circle cx="${x}" cy="${h / 2 + ((x / 5) % 2 ? 1.5 : -1.5)}" r="1.7" fill="${s.parch ? s.mid : '#b9b09a'}" stroke="${s.ink}" stroke-width=".7"/>`;
    return wrap('rgFord', d, 0.4);
  };
  const pass = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgPass;
    return wrap('rgPass', L(`M${P2(w * 0.3, 3)} Q${P2(w * 0.42, h / 2)} ${P2(w * 0.3, h - 3)} M${P2(w * 0.7, 3)} Q${P2(w * 0.58, h / 2)} ${P2(w * 0.7, h - 3)}`, s.ink, s.lw * 1.3), 0.4);
  };
  const ship = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgShip;
    const hull = `M${P2(8, h - 20)} L${P2(w - 6, h - 20)} Q${P2(w - 14, h - 6)} ${P2(w * 0.5, h - 6)} Q${P2(18, h - 6)} ${P2(8, h - 20)}Z`;
    const sail = (x, top, sw) => F(`M${P2(x - sw, top)} Q${P2(x, top - 4)} ${P2(x + sw, top)} Q${P2(x + sw + 4, top + 16)} ${P2(x + sw, top + 30)} L${P2(x - sw, top + 30)} Q${P2(x - sw + 4, top + 16)} ${P2(x - sw, top)}Z`, s.paper, s, s.thin * 1.1);
    const waves = L(`M${P2(2, h - 4)} q6 -4 12 0 t12 0 M${P2(w - 30, h - 2)} q6 -4 12 0 t12 0`, s.ink, s.thin, ' opacity=".7"');
    return wrap('rgShip', `${L(`M${P2(w * 0.38, h - 20)} V${f1(8)} M${P2(w * 0.66, h - 20)} V${f1(14)}`, s.ink, s.lw)}${sail(w * 0.38, 12, 13)}${sail(w * 0.66, 18, 10)}${F(hull, s.parch ? s.mid : '#8a6440', s)}${waves}`);
  };
  const seaMonster = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgSeaMonster;
    const col = s.parch ? s.lit : '#6f8f7a';
    const coil = (x, r) => `${F(`M${P2(x - r, h - 14)} A${P2(r, r * 1.1)} 0 0 1 ${P2(x + r, h - 14)} L${P2(x + r - 6, h - 14)} A${P2(r - 6, r * 1.1 - 6)} 0 0 0 ${P2(x - r + 6, h - 14)}Z`, col, s)}`;
    const head = F(`M${P2(w - 34, h - 14)} Q${P2(w - 36, h - 50)} ${P2(w - 20, h - 54)} Q${P2(w - 4, h - 54)} ${P2(w - 6, h - 44)} Q${P2(w - 14, h - 44)} ${P2(w - 22, h - 40)} Q${P2(w - 26, h - 30)} ${P2(w - 24, h - 14)}Z`, col, s);
    const waves = L(`M${P2(4, h - 12)} q8 -5 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0`, s.ink, s.thin, ' opacity=".7"');
    return wrap('rgSeaMonster', `${coil(28, 14)}${coil(62, 16)}${head}<circle cx="${w - 15}" cy="${h - 48}" r="1.8" fill="${s.ink}"/>${waves}`);
  };

  // --- Kartenschmuck -------------------------------------------------------------------------------------------------
  const compass = (v, B) => {
    const s = S(B);
    const [w] = RG_SIZE.rgCompass;
    const c = w / 2;
    const R = c - 26;
    let b = `<circle cx="${c}" cy="${c}" r="${R + 10}" fill="none" stroke="${s.ink}" stroke-width="${f1(s.lw)}"/><circle cx="${c}" cy="${c}" r="${R + 4}" fill="none" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>`;
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * 6.283;
      const l = k % 4 === 0 ? 6 : 3;
      b += `<path d="M${P2(c + Math.cos(a) * (R + 4), c + Math.sin(a) * (R + 4))} L${P2(c + Math.cos(a) * (R + 4 + l), c + Math.sin(a) * (R + 4 + l))}" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>`;
    }
    const ray = (a, len, wid, dark) => {
      const tip = [c + Math.cos(a) * len, c + Math.sin(a) * len];
      const l = [c + Math.cos(a - Math.PI / 2) * wid, c + Math.sin(a - Math.PI / 2) * wid];
      const r = [c + Math.cos(a + Math.PI / 2) * wid, c + Math.sin(a + Math.PI / 2) * wid];
      return `<path d="M${P2(c, c)} L${P2(...l)} L${P2(...tip)}Z" fill="${dark ? s.ink : s.paper}" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/><path d="M${P2(c, c)} L${P2(...r)} L${P2(...tip)}Z" fill="${dark ? s.paper : s.ink}" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>`;
    };
    for (let k = 0; k < 16; k++) if (k % 2) b += ray((k / 16) * 6.283 - Math.PI / 2, R * 0.55, 6, false);
    for (let k = 0; k < 8; k++) if (k % 2) b += ray((k / 8) * 6.283 - Math.PI / 2, R * 0.75, 10, k % 4 === 1);
    for (let k = 0; k < 4; k++) b += ray((k / 4) * 6.283 - Math.PI / 2, k === 0 ? R : R * 0.92, 15, k % 2 === 0);
    b += `<circle cx="${c}" cy="${c}" r="7" fill="${s.parch ? s.paper : '#c9a54a'}" stroke="${s.ink}" stroke-width="${f1(s.lw)}"/>`;
    // Lilie im Norden
    b += `<path d="M${P2(c, 10)} q-7 7 -3 14 q-6 -2 -9 3 q6 0 8 4 h8 q2 -4 8 -4 q-3 -5 -9 -3 q4 -7 -3 -14Z" fill="${s.parch ? s.paper : s.red}" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>`;
    return wrap('rgCompass', b, 0.6);
  };
  // Maßstab: Meilen oben (karierter Balken), km darunter, Klammer für die Tagesstrecke bzw. eine Stunde
  const SCALES = [
    { ppm: 186, miles: [0, 1, 2, 3], km: [0, 1, 2, 3, 4, 5], mark: 3, markText: () => tr('1 Stunde zu Fuß (3 Meilen) · 1 Tag = 24 Meilen') },
    { ppm: 62, miles: [0, 3, 6, 9, 12], km: [0, 5, 10, 15], mark: 12, markText: () => tr('½ Tag zu Fuß (12 Meilen) · 1 Tag = 24 Meilen') },
    { ppm: 31, miles: [0, 6, 12, 18, 24], km: [0, 10, 20, 30], mark: 24, markText: () => tr('1 Tag zu Fuß (24 Meilen)') },
    { ppm: 7.75, miles: [0, 24, 48, 72, 96], km: [0, 50, 100, 150], mark: 24, markText: () => tr('1 Tag zu Fuß (24 Meilen)') },
  ];
  const scaleBar = (v, B) => {
    const s = S(B);
    const q = SCALES[v] || SCALES[2];
    const [w, h] = RG_SIZE.rgScale;
    const x0 = 40;
    const font = `font-family="Georgia, 'Times New Roman', serif" fill="${s.ink}"`;
    let b = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="6" fill="${s.paper}" opacity=".82" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>`;
    const mx = (m) => x0 + m * q.ppm;
    // Meilen
    const ym = 38;
    for (let k = 0; k < q.miles.length - 1; k++) {
      const a = mx(q.miles[k]);
      const e = mx(q.miles[k + 1]);
      b += `<rect x="${f1(a)}" y="${ym}" width="${f1(e - a)}" height="9" fill="${k % 2 ? s.paper : s.ink}" stroke="${s.ink}" stroke-width="1.2"/>`;
    }
    for (const m of q.miles) b += `<text x="${f1(mx(m))}" y="${ym - 5}" font-size="15" text-anchor="middle" ${font}>${m}</text>`;
    b += `<text x="${f1(mx(q.miles[q.miles.length - 1]) + 10)}" y="${ym + 9}" font-size="16" ${font}>${tr('Meilen')}</text>`;
    // km
    const yk = 60;
    // wie überall in der App (Lineal, Reisetempo): 1 Meile = 1,5 km
    const kx = (km) => x0 + (km / 1.5) * q.ppm;
    for (let k = 0; k < q.km.length - 1; k++) {
      const a = kx(q.km[k]);
      const e = kx(q.km[k + 1]);
      b += `<rect x="${f1(a)}" y="${yk}" width="${f1(e - a)}" height="7" fill="${k % 2 ? s.ink : s.paper}" stroke="${s.ink}" stroke-width="1.1"/>`;
    }
    for (const km of q.km) b += `<text x="${f1(kx(km))}" y="${yk + 22}" font-size="14" text-anchor="middle" ${font}>${km}</text>`;
    b += `<text x="${f1(kx(q.km[q.km.length - 1]) + 10)}" y="${yk + 7}" font-size="16" ${font}>km</text>`;
    // Klammer über der Tages- bzw. Stundenstrecke
    const e = mx(q.mark);
    b += `<path d="M${P2(x0, 22)} v-6 H${f1(e)} v6" fill="none" stroke="${s.red}" stroke-width="1.6"/><text x="${f1((x0 + e) / 2)}" y="13" font-size="13" text-anchor="middle" font-style="italic" font-family="Georgia, 'Times New Roman', serif" fill="${s.red}">${q.markText()}</text>`;
    return svgF(w, h, b, 0);
  };
  const cartouche = (v, B) => {
    const s = S(B);
    const [w, h] = RG_SIZE.rgCartouche;
    const scroll = `M${P2(60, 40)} Q${P2(w / 2, 22)} ${P2(w - 60, 40)} L${P2(w - 60, h - 40)} Q${P2(w / 2, h - 58)} ${P2(60, h - 40)}Z`;
    const curlL = `M${P2(60, 40)} q-40 -6 -40 30 q0 26 30 22 q20 -4 10 -22 M${P2(60, h - 40)} q-40 6 -40 -30`;
    const curlR = `M${P2(w - 60, 40)} q40 -6 40 30 q0 26 -30 22 q-20 -4 -10 -22 M${P2(w - 60, h - 40)} q40 6 40 -30`;
    const fill = s.parch ? s.paper : '#efe4c6';
    return svgF(w, h, `<path d="${scroll}" fill="${fill}" stroke="${s.ink}" stroke-width="${f1(s.lw * 1.4)}"/><path d="M${P2(78, 52)} Q${P2(w / 2, 36)} ${P2(w - 78, 52)} L${P2(w - 78, h - 52)} Q${P2(w / 2, h - 68)} ${P2(78, h - 52)}Z" fill="none" stroke="${s.ink}" stroke-width="${f1(s.thin)}" opacity=".7"/>${L(curlL, s.ink, s.lw * 1.4)}${L(curlR, s.ink, s.lw * 1.4)}<path d="M${P2(30, 66)} q-6 20 6 30 M${P2(w - 30, 66)} q6 20 -6 30" fill="none" stroke="${s.ink}" stroke-width="${f1(s.thin)}"/>`, 0.8);
  };

  // Stil „Bemalt“: eigene Zeichnungen, wo es sie gibt; sonst die farbigen mit kräftigerer Palette
  const art = illustratedArt({ svgF, f1, mulberry, smoothPath });
  const ill = (fn, alt) => (v, B) => (B?.region === 'illustrated' ? alt(v, B) : fn(v, B));
  /** Einzelbaum in Farbe und Pergament: v % 16 → 0–3 Nadel, 4–7 Laub, 8–11 tot, 12–15 verschneit. */
  const singleTree = (v, B) => {
    const s = S(B);
    const r = mulberry(v * 31 + 3);
    const [w, hh] = RG_SIZE.rgTree;
    const k = v % 16;
    if (k >= 8 && k < 12) return wrap('rgTree', L(`M${P2(w / 2, hh - 3)} L${P2(w / 2 + 0.5, 8)} M${P2(w / 2, hh * 0.45)} l-7 -7 M${P2(w / 2, hh * 0.35)} l6 -8`, s.ink, s.lw));
    const snow = k >= 12;
    const s2 = snow ? { ...s, conif: s.snow, conifSh: s.snowSh, tree: s.snow, treeSh: s.snowSh } : s;
    return wrap('rgTree', k < 4 || (snow && k % 2) ? pineTree(s2, r, w / 2, hh - 3, hh * 0.85) : leafTree(s2, r, w / 2, hh - 3, w * 0.3));
  };
  /**
   * Schärfer gerastert: Der Renderer rastert ein Symbol einmal in seiner Eigengröße und streckt das Bild dann um s – auf
   * Landkarten stehen Orte und Berge aber 1,5- bis 4-fach vergrößert und würden unscharf. Das SVG bekommt daher eine
   * 2- bis 4-fache Eigengröße (gleiche Zeichnung über viewBox); die Größe für die Anordnung steht in einem Kommentar
   * davor, den der Renderer als Erstes findet.
   */
  const hiRes = (text) => {
    const m = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="([\d.]+)" height="([\d.]+)"/.exec(text);
    if (!m) return text;
    const w = Number(m[1]);
    const hh = Number(m[2]);
    const q = Math.min(4, Math.max(2, Math.round(240 / Math.max(w, hh))));
    return `<!-- width="${m[1]}" height="${m[2]}" -->${text.replace(`width="${m[1]}" height="${m[2]}"`, `width="${f1(w * q)}" height="${f1(hh * q)}"`)}`;
  };
  const item = (label, make, extra = {}) => ({ cat: 'region', label, h: 0, make: (...a) => hiRes(make(...a)), ...extra });
  return {
    rgMountain: item(tr('Berg'), ill(mountain, art.mountain)),
    rgPeak: item(tr('Hoher Gipfel'), ill(bigPeak, art.peak)),
    rgVolcano: item(tr('Vulkan'), volcano),
    rgHill: item(tr('Hügel'), ill(hill, art.hill)),
    rgWood: item(tr('Wald (Laubbäume)'), (v, B) => (B?.region === 'illustrated' ? art.grove('rgWood', v, false, B) : grove('rgWood', v, B, false))),
    rgPines: item(tr('Wald (Nadelbäume)'), (v, B) => (B?.region === 'illustrated' ? art.grove('rgPines', v, true, B) : grove('rgPines', v, B, true))),
    rgDeadWood: item(tr('Toter Wald'), deadWood),
    rgMarsh: item(tr('Sumpf'), marsh),
    rgDunes: item(tr('Dünen'), dunes),
    rgTundra: item(tr('Tundra'), tundra),
    rgCity: item(tr('Großstadt'), ill(city, art.city)),
    rgTown: item(tr('Stadt'), ill(town, art.town)),
    rgMarket: item(tr('Marktflecken'), ill(market, art.market)),
    rgVillage: item(tr('Dorf'), ill(village, art.village)),
    rgHamlet: item(tr('Weiler'), ill(hamlet, art.hamlet)),
    rgCastle: item(tr('Burg'), ill(castle, art.castle)),
    rgMonastery: item(tr('Kloster'), monastery),
    rgTower: item(tr('Turm'), ill(towerSym, art.tower)),
    rgRuin: item(tr('Ruine'), ill(ruin, art.ruin)),
    rgCave: item(tr('Höhle oder Dungeon'), ill(cave, art.cave)),
    rgLair: item(tr('Hort'), ill(lair, art.lair)),
    rgShrine: item(tr('Schrein'), shrine),
    rgStones: item(tr('Steinkreis'), ill(stones, art.stones)),
    rgMine: item(tr('Mine'), mine),
    rgCamp: item(tr('Lager'), ill(camp, art.camp)),
    rgInn: item(tr('Gasthaus'), inn),
    rgBattle: item(tr('Schlachtfeld'), battle),
    rgBridge: item(tr('Brücke'), ill(bridge, art.bridge)),
    rgFord: item(tr('Furt'), ford),
    rgPass: item(tr('Pass'), pass),
    rgShip: item(tr('Schiff'), ill(ship, art.ship)),
    rgSeaMonster: item(tr('Seeungeheuer'), ill(seaMonster, art.serpent)),
    rgCompass: item(tr('Kompassrose'), compass),
    rgScale: item(tr('Maßstab'), scaleBar),
    rgCartouche: item(tr('Kartusche'), cartouche),
    rgTree: item(tr('Einzelner Baum'), ill(singleTree, art.tree), { vary: (v, n) => (v % 16) + 16 * (n % 6) }),
    rgElfCity: item(tr('Elfenstadt'), art.elfCity),
    rgDwarfHold: item(tr('Zwergenstadt'), art.dwarfHold),
    rgOrcCamp: item(tr('Orklager'), art.orcCamp),
    rgCrater: item(tr('Krater'), art.crater),
    rgWreck: item(tr('Schiffswrack'), art.wreck),
    rgDragon: item(tr('Drache'), art.dragon),
    rgBanner: item(tr('Spruchband'), art.banner),
    rgMill: item(tr('Mühle'), art.mill),
    rgElfHome: item(tr('Elfenbau'), art.elfHome),
    rgFog: item(tr('Nebelschleier'), art.fog),
    rgFir: item(tr('Tanne'), art.fir, { vary: (v, n) => (v % 8) + 8 * (n % 6) }),
    rgTreeDead: item(tr('Kahler Baum'), art.treeDead, { vary: (v, n) => (v % 8) + 8 * (n % 6) }),
    rgTreeSnow: item(tr('Verschneiter Baum'), art.treeSnow, { vary: (v, n) => (v % 2) + 2 * (n % 6) }),
    rgCliff: item(tr('Klippe'), art.cliff),
    rgField: item(tr('Feld-Parzelle'), art.field),
  };
}
