// Regionalkarte, Stil „Bemalt“: gemalte Symbole mit weichen Farbverläufen, Licht- und Schattenseite, kräftigen dunklen
// Konturen und kleinem Schlagschatten – Bäume einzeln (Nadel, Laub, kahl, verschneit), plastische Gebirge mit Grat,
// Schnee und Felsstruktur, Orte als farbige Bilder (Häuser mit Giebel, Fachwerk und Dächern in verschiedenen Rottönen,
// Burg mit vielen spitzen Türmen, Hafen mit Kai und Segelschiff), Elfenstadt mit großem Baum und Türmen, Zwergenstadt
// mit Toren im Fels, Orklager mit Zelten und Palisade, Leuchtturm, Krater, Wrack, Drache, Seeschlange und Spruchband.
// Alle Zeichnungen sind eigene SVG-Zeichnungen im Stil des Katalogs (svgF aus mb-assets.js).
import { RG_SIZE } from './region-util.js';

/** h: { svgF, f1, mulberry, smoothPath } – liefert die Zeichenfunktionen (v, B) → SVG-Text. */
export function illustratedArt(h) {
  const { svgF, f1, mulberry, smoothPath } = h;
  const P2 = (x, y) => `${f1(x)} ${f1(y)}`;
  const INKD = '#1d1a17';
  // Pergament: dieselben Zeichnungen, in Sepia umgefärbt (die neuen Orte und Schmuckstücke gibt es so in allen Stilen)
  let mode = 'illustrated';
  const SEPIA = '<filter id="sp" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.34 0.6 0.12 0 0.08  0.29 0.53 0.1 0 0.05  0.21 0.4 0.08 0 0.01  0 0 0 1 0"/></filter>';
  // Alle Linien leicht unregelmäßig wie von Hand (feine Verschiebung), Pergament in Sepia
  const wrap = (t, body, wob = 0.9, size = RG_SIZE[t]) => {
    const hand = t === 'rgFog' || body.includes('feDisplacementMap') ? body : wobble(body, (t.length * 7) % 31, Math.min(1, Math.max(size[0], size[1]) / 60), 0.2);
    return svgF(size[0], size[1], mode === 'parchment' ? `${SEPIA}<g filter="url(#sp)">${hand}</g>` : hand, wob);
  };
  const L = (d, c, w, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const F = (d, fill, w = 1.8, c = INKD) => `<path d="${d}" fill="${fill}" stroke="${c}" stroke-width="${f1(w)}" stroke-linejoin="round"/>`;
  /** Farbverlauf (oben bzw. links hell) – eindeutige Kennung je Zeichnung. */
  let gid = 0;
  const grad = (a, b, dir = 'v') => {
    const id = `g${gid++}`;
    const [x2, y2] = dir === 'v' ? [0, 1] : [1, 0];
    return { id, def: `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`, url: `url(#${id})` };
  };
  const clipId = () => `k${gid++}`;
  const shadow = (cx, cy, rx, ry, a = 0.28) => `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="#10140c" opacity="${a}"/>`;
  /** Farbe heller (k > 1) oder dunkler (k < 1). */
  const tone = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('')}`;
  };
  const poly = (pts, close = true) => pts.map((p, i) => `${i ? 'L' : 'M'}${P2(p[0], p[1])}`).join(' ') + (close ? 'Z' : '');
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  /** Punkte zwischen a und b (ohne Enden) mit seitlichem Zittern – Felskanten, Risse, zerrissene Ränder. */
  const jag = (a, b, n, amp, r) => {
    const out = [];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const k = (r() - 0.5) * 2 * amp;
      out.push([a[0] + (b[0] - a[0]) * t + nx * k, a[1] + (b[1] - a[1]) * t + ny * k]);
    }
    return out;
  };

  // --- Bäume ----------------------------------------------------------------------------------------------------------
  const TINK = '#24301d';
  const CON = [
    { lit: '#a9bb8c', mid: '#71905b', dark: '#3f5838' },
    { lit: '#9cb282', mid: '#668452', dark: '#384f31' },
    { lit: '#92aa79', mid: '#58744b', dark: '#2f472b' },
  ];
  const LEAF = [
    { lit: '#b7af5c', mid: '#817f36', dark: '#4c4d20' },
    { lit: '#a8b870', mid: '#6e8743', dark: '#40562a' },
    { lit: '#cf9e52', mid: '#9c6c2d', dark: '#603e1a' },
    { lit: '#c0a958', mid: '#8c7932', dark: '#55481c' },
  ];
  /** Nadelbaum wie gemalt: buschige, leicht schiefe Tropfenform mit gewellten Seiten, Licht links, Schatten rechts. */
  const conifer = (r, x, yb, hh, pal = CON[0]) => {
    const top = yb - hh;
    const lean = (r() - 0.5) * hh * 0.07;
    const wl = hh * (0.25 + r() * 0.05);
    const wr = hh * (0.25 + r() * 0.05);
    const foot = yb - hh * 0.07;
    const prof = (t) => Math.pow(Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62), 1.1);
    const side = (sg, ww) => {
      const pts = [];
      for (let k = 1; k <= 5; k++) {
        const t = k / 5;
        pts.push([x + lean * (1 - t) + sg * ww * prof(t) * (1 + (r() - 0.5) * 0.12), top + hh * 0.93 * t]);
      }
      return pts;
    };
    const L1 = side(-1, wl);
    const R1 = side(1, wr);
    const ax = x + lean;
    // Bögen zwischen den Seitenpunkten nach außen gewölbt (buschig)
    const bumps = (pts, sg) => pts.map((q, i) => {
      const p = i ? pts[i - 1] : [ax, top];
      const m = lerp(p, q, 0.5);
      return ` Q${P2(m[0] + sg * hh * 0.05, m[1])} ${P2(q[0], q[1])}`;
    }).join('');
    const d = `M${P2(ax, top)}${bumps(L1, -1)} Q${P2(x, foot + hh * 0.05)} ${P2(R1[4][0], R1[4][1])}${bumps(R1.slice().reverse().concat([[ax, top]]).slice(1), 1)}Z`;
    const id = clipId();
    return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>${shadow(x + wr * 0.9, yb - 1, (wl + wr) * 0.7, hh * 0.08, 0.28)}${L(`M${P2(x, foot - 1)} L${P2(x, yb)}`, '#5a4028', 2)}<path d="${d}" fill="${pal.mid}"/><g clip-path="url(#${id})"><path d="M${P2(ax + 0.5, top)} Q${P2(ax + wr * 0.25, top + hh * 0.5)} ${P2(x + wr * 0.1, yb)} L${P2(x + wr * 2, yb)} L${P2(ax + wr * 2, top)}Z" fill="${pal.dark}" opacity=".78"/><path d="M${P2(ax - wl * 0.2, top + hh * 0.28)} q${f1(-wl * 0.35)} ${f1(hh * 0.2)} ${f1(-wl * 0.5)} ${f1(hh * 0.45)}" stroke="${pal.lit}" stroke-width="${f1(hh * 0.08)}" fill="none" stroke-linecap="round" opacity=".7"/></g><path d="${d}" fill="none" stroke="#3c3d26" stroke-width="1.15" stroke-linejoin="round"/>`;
  };
  /** Laubbaum: Krone als Wolkenform aus ungleichen Bögen, Schatten unten rechts, Licht oben links. */
  const roundTree = (r, x, yb, rr, pal) => {
    const cy = yb - rr - 5;
    const n = 7 + Math.floor(r() * 3);
    const pts = [];
    let a0 = r() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.35;
      const k = 0.82 + r() * 0.22;
      pts.push([x + Math.cos(a) * rr * k, cy + Math.sin(a) * rr * 0.9 * k]);
    }
    let d = `M${P2(pts[0][0], pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      const m = lerp(p, q, 0.5);
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const ox = m[0] - x;
      const oy = m[1] - cy;
      const ol = Math.hypot(ox, oy) || 1;
      const b = len * (0.3 + r() * 0.25);
      d += ` Q${P2(m[0] + (ox / ol) * b, m[1] + (oy / ol) * b)} ${P2(q[0], q[1])}`;
    }
    d += 'Z';
    const id = clipId();
    return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>${shadow(x + rr * 0.6, yb - 1, rr * 1.1, rr * 0.22, 0.28)}${L(`M${P2(x, cy + rr * 0.4)} L${P2(x + 0.5, yb)}`, '#5a4028', 2.4)}<path d="${d}" fill="${pal.mid}"/><g clip-path="url(#${id})"><ellipse cx="${f1(x + rr * 0.5)}" cy="${f1(cy + rr * 0.7)}" rx="${f1(rr * 1.05)}" ry="${f1(rr * 0.8)}" fill="${pal.dark}" opacity=".78"/><ellipse cx="${f1(x - rr * 0.35)}" cy="${f1(cy - rr * 0.35)}" rx="${f1(rr * 0.45)}" ry="${f1(rr * 0.35)}" fill="${pal.lit}" opacity=".8"/></g><path d="${d}" fill="none" stroke="#3e3c24" stroke-width="1.1" stroke-linejoin="round"/>`;
  };
  /** Kahler Baum: Stamm mit verzweigten Ästen. */
  const deadTree = (r, x, yb, hh) => {
    let d = '';
    const br = (x0, y0, a, len, depth) => {
      const x1 = x0 + Math.cos(a) * len;
      const y1 = y0 + Math.sin(a) * len;
      d += `M${P2(x0, y0)} L${P2(x1, y1)}`;
      if (depth > 0) {
        br(x1, y1, a - 0.45 - r() * 0.3, len * 0.62, depth - 1);
        br(x1, y1, a + 0.4 + r() * 0.3, len * 0.56, depth - 1);
      }
    };
    const ty = yb - hh * 0.45;
    br(x, ty, -Math.PI / 2 - 0.08, hh * 0.3, 2);
    br(x, ty + hh * 0.08, -Math.PI / 2 - 0.95, hh * 0.22, 1);
    br(x, ty + hh * 0.13, -Math.PI / 2 + 0.9, hh * 0.2, 1);
    const trunk = `M${P2(x - 2.4, yb)} L${P2(x - 1.1, ty)} L${P2(x + 1.1, ty)} L${P2(x + 2.4, yb)}Z`;
    return `${shadow(x + 5, yb - 1, 7, 2, 0.25)}${L(d, '#2a1f16', 2.6)}${L(d, '#7a6248', 1.1)}<path d="${trunk}" fill="#6a5440" stroke="#2a1f16" stroke-width="1.1" stroke-linejoin="round"/>`;
  };
  /** Verschneite Tanne: drei weiße Etagen mit blaugrauem Schatten und dunklem Grün darunter. */
  const snowFir = (r, x, yb, hh) => {
    const w = hh * 0.44;
    let body = shadow(x + w * 0.5, yb - 1, w * 0.8, hh * 0.08, 0.25) + L(`M${P2(x, yb - hh * 0.08)} L${P2(x, yb)}`, '#4a3322', 2);
    for (let k = 0; k < 3; k++) {
      const tb = yb - hh * (0.06 + k * 0.26);
      const tw = w * (1 - k * 0.24);
      const tt = tb - hh * (0.42 - k * 0.04);
      const tier = `M${P2(x, tt)} L${P2(x + tw * 0.62, tb - 2)} Q${P2(x + tw * 0.35, tb + 2)} ${P2(x + tw * 0.15, tb - 1)} Q${P2(x, tb + 2.5)} ${P2(x - tw * 0.15, tb - 1)} Q${P2(x - tw * 0.35, tb + 2)} ${P2(x - tw * 0.62, tb - 2)}Z`;
      body += L(`M${P2(x - tw * 0.5, tb - 0.5)} Q${P2(x, tb + 3.5)} ${P2(x + tw * 0.5, tb - 0.5)}`, '#3f5a3a', 2.2);
      body += `<path d="${tier}" fill="#edf2f5" stroke="#2b3a44" stroke-width="1.2" stroke-linejoin="round"/>`;
      body += `<path d="M${P2(x + 0.8, tt + 3)} L${P2(x + tw * 0.58, tb - 2.4)} Q${P2(x + tw * 0.35, tb + 1)} ${P2(x + tw * 0.15, tb - 1.4)}Z" fill="#b9c7d2" opacity=".9"/>`;
    }
    void r;
    return body;
  };
  /** Einzelbaum: v % 16 → 0–3 Nadel, 4–7 Laub (auch herbstlich), 8–11 kahl, 12–15 verschneit. */
  const tree = (v) => {
    const r = mulberry(v * 31 + 3);
    const [w, hh] = RG_SIZE.rgTree;
    const k = v % 16;
    let body;
    if (k < 4) body = conifer(r, w / 2, hh - 3, hh * (k % 2 ? 0.86 : 0.76), CON[k % 3]);
    else if (k < 8) body = roundTree(r, w / 2, hh - 3, w * 0.27, LEAF[k - 4]);
    else if (k < 12) body = deadTree(r, w / 2, hh - 3, hh * 0.85);
    else body = k % 2 ? snowFir(r, w / 2, hh - 3, hh * 0.86) : roundTree(r, w / 2, hh - 3, w * 0.26, { lit: '#ffffff', mid: '#eef2f5', dark: '#c3ced8' }).replace('#3e3c24', '#5a646e');
    return wrap('rgTree', body, 0.5);
  };
  /** Wald im Stil „Bemalt“: dichte Gruppe einzelner Bäume. */
  const grove = (t, v, pine) => {
    const r = mulberry(v * 97 + (pine ? 5 : 1));
    const [w, hh] = RG_SIZE[t];
    const pts = [];
    for (let k = 0; k < 40 && pts.length < 13; k++) {
      const x = 10 + r() * (w - 20);
      const y = hh * 0.42 + r() * (hh * 0.55);
      if (pts.some((q) => Math.hypot(q[0] - x, (q[1] - y) * 1.7) < 15)) continue;
      pts.push([x, y]);
    }
    pts.sort((a, b) => a[1] - b[1]);
    let body = '';
    for (const [x, y] of pts) {
      const sc = 0.85 + r() * 0.3;
      if (pine || r() < 0.4) body += conifer(r, x, y, 32 * sc, CON[Math.floor(r() * 3)]);
      else body += roundTree(r, x, y, 9.5 * sc, LEAF[[0, 0, 0, 1, 1, 1, 3, 2][Math.floor(r() * 8)]]);
    }
    return wrap(t, body, 0.5);
  };

  // --- Gebirge ----------------------------------------------------------------------------------------------------------
  // Fels: Schnee lavendelgrau mit Petrol-Kontur; braun oben hellgrau-beige, Mitte oliv, Fuß grün; Kontur warm dunkel
  const ROCK = {
    snow: { lit: '#d3d5df', mid: '#9a9db0', shade: '#6e7189', line: '#1d4658', lw: 2.4, spot: '#ffffff', dark: '#7c7f94', top: '#f4f6f9' },
    brown: { lit: '#dccfb4', mid: '#8f8a5c', shade: '#5c5236', line: '#2a1d12', lw: 2.2, spot: '#efe5cc', dark: '#5a4a32', top: '#e6dcc6', rust: '#b06a38', grass: '#5f7a34' },
    stone: { lit: '#d6cbb2', mid: '#8f8566', shade: '#5c5238', line: '#2a1d12', lw: 2.2, spot: '#ece2c8', dark: '#56483a', top: '#e2d8c2', grass: '#5f7a34' },
  };
  /** Weicher Linienzug durch die Punkte (Ecken gerundet), ab dem ersten Punkt als aktueller Stelle; Ende genau am letzten. */
  const curveSeg = (pts) => {
    let d = '';
    for (let i = 1; i < pts.length - 1; i++) {
      const m = lerp(pts[i], pts[i + 1], 0.5);
      d += ` Q${P2(pts[i][0], pts[i][1])} ${P2(m[0], m[1])}`;
    }
    const e = pts[pts.length - 1];
    return `${d} L${P2(e[0], e[1])}`;
  };
  /** Zackiger Linienzug von a nach b: viele kurze Stücke mit kleinen Knicken (Fels, handgezeichnet). */
  const kinks = (a, b, n, amp, r, bias = 0) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    const out = [];
    for (let i = 1; i < n; i++) {
      const t = i / n + (r() - 0.5) * (0.5 / n);
      const k = ((r() - 0.5) * 2 + bias * Math.sin(t * Math.PI)) * amp * len;
      out.push([a[0] + (b[0] - a[0]) * t + nx * k, a[1] + (b[1] - a[1]) * t + ny * k]);
    }
    return out;
  };
  /** Fleckige Struktur (Schnee- oder Felsflecken) als Rauschen, auf eine Form beschnitten. */
  const mottle = (clip, box, col, freq, cut, seed, op) => {
    const id = clipId();
    return `<filter id="${id}" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${f1(10)} 0 0 0 ${f1(-10 * cut)}" result="a"/><feComposite in="SourceGraphic" in2="a" operator="in"/></filter><g clip-path="url(#${clip})"><rect x="${f1(box[0])}" y="${f1(box[1])}" width="${f1(box[2])}" height="${f1(box[3])}" fill="${col}" filter="url(#${id})" opacity="${op}"/></g>`;
  };
  /** Spitz auslaufender Strich als gefüllte Fläche (Grat): Breite 0 an den Enden, wmax in der Mitte. */
  const taper = (pts, wmax) => {
    const L = [];
    const R = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const t = i / (pts.length - 1);
      const w = wmax * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (t < 0.1 ? t * 10 : 1) * 0.5;
      const nx = (-(b[1] - a[1]) / len) * w;
      const ny = ((b[0] - a[0]) / len) * w;
      L.push([pts[i][0] + nx, pts[i][1] + ny]);
      R.push([pts[i][0] - nx, pts[i][1] - ny]);
    }
    return `M${P2(L[0][0], L[0][1])}${curveSeg(L)}${curveSeg([L[L.length - 1], ...R.reverse()])}Z`;
  };
  /**
   * Gemaltes Bergmassiv: Umriss aus wenigen großen Bögen mit stumpfem Gipfel und Schultern, ein Hauptgrat und zwei bis
   * drei Nebengrate als spitz auslaufende dicke Striche, Schattenflanke als geschlossene Fläche, Schnee nur im oberen
   * Drittel (snow) bzw. oben hell, Mitte oliv, Fuß grün (brown, stone), dicke dunkle Kontur.
   * o: { rust (ganze Schattenflanke rostrot), shoulder (-1 links, 1 rechts, 0 keine) }
   */
  const rockPeak = (r, x0, x1, by, ax, ay, kind, sd = 1, o = {}) => {
    const pal = ROCK[kind];
    const H = by - ay;
    const W = x1 - x0;
    const j = (v) => v + (r() - 0.5) * W * 0.015;
    // stumpfer Gipfel
    const sw = W * (0.06 + r() * 0.04);
    const tl = [ax - sw, ay + H * 0.05];
    const tr = [ax + sw * 1.1, ay + H * 0.06];
    const sh = o.shoulder || 0;
    // Flanken: zwei bis drei große Bögen, eine Schulter
    const left = [[x0, by], [j(x0 + W * 0.12), j(by - H * 0.3)], sh < 0 ? [j(x0 + W * 0.2), j(ay + H * 0.36)] : [j(x0 + W * 0.25), j(ay + H * 0.5)], sh < 0 ? [j(x0 + W * 0.3), j(ay + H * 0.4)] : [j(ax - W * 0.16), j(ay + H * 0.2)], tl];
    const right = [tr, sh > 0 ? [j(ax + W * 0.16), j(ay + H * 0.3)] : [j(ax + W * 0.18), j(ay + H * 0.24)], sh > 0 ? [j(ax + W * 0.26), j(ay + H * 0.36)] : [j(x1 - W * 0.24), j(ay + H * 0.52)], [j(x1 - W * 0.1), j(by - H * 0.28)], [x1, by]];
    const silD = `M${P2(x0, by)}${curveSeg(left)} Q${P2(ax, ay - H * 0.03)} ${P2(tr[0], tr[1])}${curveSeg(right)}Z`;
    const openD = `M${P2(x0, by)}${curveSeg(left)} Q${P2(ax, ay - H * 0.03)} ${P2(tr[0], tr[1])}${curveSeg(right)}`;
    const id = clipId();
    const g = grad(pal.lit, pal.mid);
    // Hauptgrat vom Gipfel nach unten (leicht rechts), Nebengrate nach links und rechts
    const re = [ax + W * (0.08 + r() * 0.1), by + 2];
    const ridge = [[ax + sw * 0.2, ay + H * 0.04], [ax + W * 0.02, ay + H * 0.35], [ax + W * 0.06, ay + H * 0.68], re];
    const spurs = [];
    const ns = 2 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < ns; k++) {
      const p = lerp(ridge[1], ridge[2], 0.2 + k * 0.35);
      const dir = k % 2 ? 1 : -1;
      const end = [p[0] + dir * W * (0.18 + r() * 0.12), by - H * (0.02 + r() * 0.08)];
      spurs.push([p, [lerp(p, end, 0.5)[0] - dir * W * 0.03, lerp(p, end, 0.5)[1]], end]);
    }
    let inner = '';
    if (kind === 'snow') {
      // Schnee nur im oberen Drittel, gezackter Saum, der den Graten nach unten folgt
      let cap = `M${P2(x0 - 8, ay + H * 0.4)}`;
      for (let k = 0; k <= 10; k++) {
        const x = x0 + (W * k) / 10;
        cap += ` L${P2(x, ay + H * (0.3 + r() * 0.1) + Math.abs(x - ax) * 0.12 + (k % 2 ? H * 0.06 : 0))}`;
      }
      cap += ` L${P2(x1 + 8, ay - 8)} L${P2(x0 - 8, ay - 8)}Z`;
      inner += `<path d="${cap}" fill="${pal.top}" opacity=".9"/>`;
      inner += mottle(id, [x0 - 4, ay - 4, W + 8, H + 8], pal.spot, 0.09, 0.56, Math.floor(r() * 90) + sd, 0.7);
    } else {
      // oben hell, Mitte oliv (Grundverlauf), Fuß grün als weicher Verlauf auf den unteren 35 %
      const gt = grad(pal.top, pal.lit);
      const gg = clipId();
      inner += `<defs>${gt.def}<linearGradient id="${gg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.grass}" stop-opacity="0"/><stop offset=".55" stop-color="${pal.grass}" stop-opacity=".75"/><stop offset="1" stop-color="${pal.grass}" stop-opacity=".9"/></linearGradient></defs>`;
      inner += `<path d="M${P2(x0, ay + H * 0.42)} Q${P2(ax, ay + H * 0.3)} ${P2(x1, ay + H * 0.42)} L${P2(x1, ay - 8)} L${P2(x0, ay - 8)}Z" fill="${gt.url}" opacity=".8"/>`;
      inner += `<rect x="${f1(x0 - 4)}" y="${f1(by - H * 0.35)}" width="${f1(W + 8)}" height="${f1(H * 0.37)}" fill="url(#${gg})"/>`;
      inner += mottle(id, [x0 - 4, ay - 4, W + 8, H + 8], pal.spot, 0.11, 0.6, Math.floor(r() * 90) + sd, 0.35);
    }
    // Schattenflanke rechts vom Hauptgrat als geschlossene Fläche
    inner += `<path d="M${P2(ridge[0][0], ridge[0][1])}${curveSeg(ridge)} L${P2(x1 + 10, by + 4)} L${P2(x1 + 10, ay - 10)} L${P2(ax, ay - 10)}Z" fill="${o.rust ? pal.rust || pal.shade : pal.shade}" opacity="${o.rust ? 0.8 : 0.7}"/>`;
    inner += mottle(id, [x0 - 4, ay - 4, W + 8, H + 8], pal.dark, 0.15, 0.64, Math.floor(r() * 90) + 7, 0.25);
    const lw = pal.lw;
    let ridges = `<path d="${taper(ridge.map((q) => [q[0], q[1]]), lw * 1.5)}" fill="${pal.line}"/>`;
    for (const sp of spurs) ridges += `<path d="${taper(sp, lw * 1.1)}" fill="${pal.line}"/>`;
    let body = `<defs>${g.def}<clipPath id="${id}"><path d="${silD}"/></clipPath></defs><path d="${silD}" fill="${g.url}"/><g clip-path="url(#${id})">${inner}${ridges}</g>`;
    body += `<path d="${openD}" fill="none" stroke="${pal.line}" stroke-width="${f1(lw)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    // Fuß läuft weich in den Boden aus
    const fid = clipId();
    const mid = clipId();
    return `<defs><linearGradient id="${fid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(ay)}" x2="0" y2="${f1(by + 2)}"><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient><mask id="${mid}" maskUnits="userSpaceOnUse" x="${f1(x0 - 10)}" y="${f1(ay - 10)}" width="${f1(W + 20)}" height="${f1(H + 20)}"><rect x="${f1(x0 - 10)}" y="${f1(ay - 10)}" width="${f1(W + 20)}" height="${f1(H + 20)}" fill="url(#${fid})"/></mask></defs><g mask="url(#${mid})">${body}</g>`;
  };
  /** Feines Wackeln der Linien wie von Hand (Rauschen verschiebt die Zeichnung um Bruchteile eines Pixels). */
  const wobble = (body, seed = 3, k = 1.1, freq = 0.16) => {
    const id = clipId();
    return `<filter id="${id}" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${f1(k)}" xChannelSelector="R" yChannelSelector="G"/></filter><g filter="url(#${id})">${body}</g>`;
  };
  /** Bergmassiv: ein großer Berg, je nach Spielart mit Schulter oder einem kleineren Nachbarn dahinter; v ≥ 6 verschneit,
   * sonst braun (Spielarten 2 und 5 mit rostroter Flanke). */
  const mountain = (v) => {
    const r = mulberry((v % 6) * 131 + 17);
    const kind = v >= 6 ? 'snow' : 'brown';
    const [w, hh] = RG_SIZE.rgMountain;
    const by = hh - 3;
    const l6 = v % 6;
    let body = shadow(w * 0.56, by, w * 0.48, 4, 0.28);
    if (l6 === 1) body += rockPeak(r, w * 0.42, w - 1, by - 10, w * 0.74, hh * 0.18, kind, 11);
    if (l6 === 3) body += rockPeak(r, 1, w * 0.6, by - 8, w * 0.26, hh * 0.2, kind, 23);
    body += rockPeak(r, 2, w - 2, by, w * (0.42 + r() * 0.12), 4 + r() * 6, kind, 37, { rust: kind === 'brown' && (l6 === 2 || l6 === 5), shoulder: l6 === 0 ? 1 : l6 === 4 ? -1 : 0 });
    return wrap('rgMountain', wobble(body, v + 1, 0.8));
  };
  const peakSym = (v) => {
    const r = mulberry(v * 77 + 9);
    const [w, hh] = RG_SIZE.rgPeak;
    const by = hh - 4;
    const body = `${shadow(w * 0.55, by, w * 0.48, 5, 0.28)}${rockPeak(r, w * 0.5, w - 1, by - 10, w * 0.78, hh * 0.2, 'snow', 5)}${rockPeak(r, 2, w - 6, by, w * 0.44, 3, 'snow', 29, { shoulder: 1 })}`;
    return wrap('rgPeak', wobble(body, v + 7, 0.8));
  };
  const hillIll = (v) => {
    const r = mulberry(v * 53 + 11);
    const [w, hh] = RG_SIZE.rgHill;
    const by = hh - 4;
    const cx = w / 2;
    const hw = w * 0.44;
    const top = by - (hh - 8) * (0.75 + r() * 0.2);
    const d = `M${P2(cx - hw, by)} C${P2(cx - hw * 0.55, top)} ${P2(cx + hw * 0.45, top)} ${P2(cx + hw, by)}Z`;
    const g = grad('#8fa85c', '#557a36');
    return wrap('rgHill', `<defs>${g.def}</defs>${shadow(cx + 6, by, hw, 3, 0.2)}<path d="${d}" fill="${g.url}" stroke="#2c3a1e" stroke-width="1.6"/>${L(`M${P2(cx + hw * 0.15, top + 5)} q${f1(hw * 0.4)} ${f1((by - top) * 0.3)} ${f1(hw * 0.65)} ${f1((by - top) * 0.78)}`, '#3c5228', 3, ' opacity=".35"')}`);
  };

  // --- Gebäude ----------------------------------------------------------------------------------------------------------
  const ROOFS = ['#b8452e', '#a23a27', '#c95a3a', '#8e3022', '#b54a36', '#c0502f', '#7d5a7a'];
  /** Haus von schräg vorn: Giebel nach vorn, Dachfläche und Seitenwand nach rechts, Putz mit Fachwerk oder Stein. */
  const house = (r, x, yb, w, h, roofH, roofC, stone = false) => {
    const d = w * 0.5;
    const dy = d * 0.42;
    const wall = stone ? '#c2baa9' : '#efe3c8';
    const side = stone ? '#8f877a' : '#c2ad88';
    const rg = grad(tone(roofC, 1.18), tone(roofC, 0.68));
    const sideP = poly([[x + w, yb], [x + w + d, yb - dy], [x + w + d, yb - h - dy], [x + w, yb - h]]);
    const front = poly([[x, yb], [x, yb - h], [x + w / 2, yb - h - roofH], [x + w, yb - h], [x + w, yb]]);
    const roof = poly([[x + w / 2, yb - h - roofH], [x + w / 2 + d, yb - h - roofH - dy], [x + w + d + 0.8, yb - h - dy + 0.6], [x + w + 0.8, yb - h + 0.6]]);
    let tiles = '';
    for (let k = 1; k < 4; k++) {
      const a = lerp([x + w / 2, yb - h - roofH], [x + w + 0.8, yb - h + 0.6], k / 4);
      tiles += `M${P2(a[0], a[1])} l${f1(d)} ${f1(-dy)}`;
    }
    const beams = stone ? '' : L(`M${P2(x + w * 0.3, yb)} V${f1(yb - h)} M${P2(x + w * 0.7, yb)} V${f1(yb - h)} M${P2(x, yb - h * 0.5)} H${f1(x + w)} M${P2(x, yb - h)} L${P2(x + w * 0.3, yb - h * 0.5)} M${P2(x + w, yb - h)} L${P2(x + w * 0.7, yb - h * 0.5)} M${P2(x + w * 0.5, yb - h - roofH * 0.7)} V${f1(yb - h)}`, '#6b4a30', 0.55, ' opacity=".85"');
    const win = `<rect x="${f1(x + w * 0.14)}" y="${f1(yb - h * 0.85)}" width="${f1(w * 0.14)}" height="${f1(h * 0.22)}" fill="#3a2a1c"/><rect x="${f1(x + w * 0.72)}" y="${f1(yb - h * 0.85)}" width="${f1(w * 0.14)}" height="${f1(h * 0.22)}" fill="#3a2a1c"/><rect x="${f1(x + w * 0.4)}" y="${f1(yb - h * 0.42)}" width="${f1(w * 0.2)}" height="${f1(h * 0.42)}" fill="#4a3322"/><path d="M${P2(x + w + d * 0.35, yb - h * 0.55 - dy * 0.35)} l${f1(d * 0.25)} ${f1(-dy * 0.25)} v${f1(h * 0.22)} l${f1(-d * 0.25)} ${f1(dy * 0.25)}Z" fill="#3a2a1c" opacity=".8"/>`;
    return `<defs>${rg.def}</defs>${F(sideP, side, 0.8)}${F(front, wall, 0.8)}${beams}${win}${F(roof, rg.url, 0.8)}${L(tiles, tone(roofC, 0.6), 0.5, ' opacity=".7"')}${L(`M${P2(x - 1.2, yb - h + 1.2)} L${P2(x + w / 2, yb - h - roofH - 0.8)} L${P2(x + w + 1, yb - h + 0.8)}`, tone(roofC, 0.85), 1.6)}${L(`M${P2(x - 1.2, yb - h + 1.2)} L${P2(x + w / 2, yb - h - roofH - 0.8)} L${P2(x + w + 1, yb - h + 0.8)}`, INKD, 0.5)}`;
  };
  /** Rundturm mit spitzem Kegeldach (Schieferblau oder Rot), Licht links, Schatten rechts. */
  const cone = (x, yb, w, hgt, roofH, roofC = '#4f5679', wallC = '#c39a68') => {
    const gw = grad(tone(wallC, 1.15), tone(wallC, 0.7), 'h');
    const gr = grad(tone(roofC, 1.4), tone(roofC, 0.6), 'h');
    const body = `M${P2(x, yb)} L${P2(x, yb - hgt)} L${P2(x + w, yb - hgt)} L${P2(x + w, yb)} Q${P2(x + w / 2, yb + w * 0.22)} ${P2(x, yb)}Z`;
    const roof = `M${P2(x - w * 0.18, yb - hgt + 0.5)} Q${P2(x + w / 2, yb - hgt + w * 0.3)} ${P2(x + w * 1.18, yb - hgt + 0.5)} L${P2(x + w / 2, yb - hgt - roofH)}Z`;
    return `<defs>${gw.def}${gr.def}</defs><path d="${body}" fill="${gw.url}" stroke="${INKD}" stroke-width=".8" stroke-linejoin="round"/><rect x="${f1(x + w * 0.38)}" y="${f1(yb - hgt * 0.62)}" width="${f1(w * 0.24)}" height="${f1(hgt * 0.2)}" rx="${f1(w * 0.1)}" fill="#2a2218"/><path d="${roof}" fill="${gr.url}" stroke="${INKD}" stroke-width=".8" stroke-linejoin="round"/>${L(`M${P2(x + w * 0.3, yb - hgt + 0.6)} L${P2(x + w / 2 - 0.3, yb - hgt - roofH + 2)}`, tone(roofC, 1.8), 0.6, ' opacity=".6"')}`;
  };
  /** Mauerstück von a nach b (Fußpunkte), Höhe hgt, mit Zinnen; dunkler, wenn es nach hinten läuft. */
  const wallSeg = (a, b, hgt, col = '#c4a272') => {
    const g = grad(tone(col, 1.08), tone(col, 0.78));
    let cren = '';
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.6));
    for (let k = 0; k < n; k += 2) {
      const p = lerp(a, b, (k + 0.5) / n);
      const q = lerp(a, b, (k + 1.4) / n);
      cren += `M${P2(p[0], p[1] - hgt)} L${P2(p[0], p[1] - hgt - 1.6)} L${P2(q[0], q[1] - hgt - 1.6)} L${P2(q[0], q[1] - hgt)}`;
    }
    return `<defs>${g.def}</defs>${F(poly([a, [a[0], a[1] - hgt], [b[0], b[1] - hgt], b]), g.url, 0.8)}${F(cren, tone(col, 0.9), 0.5)}`;
  };
  /** Bergfried aus Stein: Vorder- und Seitenwand, Zinnen, Pyramidendach. */
  const keep = (x, yb, w, h, roofC = '#8e3022') => {
    const d = w * 0.45;
    const dy = d * 0.42;
    const gs = grad('#bdb6a8', '#8a8376', 'h');
    const rg = grad(tone(roofC, 1.2), tone(roofC, 0.65));
    let cren = '';
    for (let k = 0; k < 4; k++) cren += `<rect x="${f1(x + (k * w) / 4 + w * 0.04)}" y="${f1(yb - h - 2)}" width="${f1(w * 0.14)}" height="2.2" fill="#a69f92" stroke="${INKD}" stroke-width=".5"/>`;
    return `<defs>${gs.def}${rg.def}</defs>${F(poly([[x + w, yb], [x + w + d, yb - dy], [x + w + d, yb - h - dy], [x + w, yb - h]]), '#6f695f', 0.8)}${F(poly([[x, yb], [x, yb - h], [x + w, yb - h], [x + w, yb]]), gs.url, 0.8)}${cren}${F(poly([[x - 0.6, yb - h - 2], [x + w / 2 + d / 2, yb - h - w * 0.95], [x + w + d + 0.6, yb - h - dy - 1.6], [x + w + 0.6, yb - h - 1.6]]), rg.url, 0.8)}<rect x="${f1(x + w * 0.4)}" y="${f1(yb - h * 0.6)}" width="${f1(w * 0.2)}" height="${f1(h * 0.16)}" rx="${f1(w * 0.08)}" fill="#2a2218"/><path d="M${P2(x + w * 0.36, yb)} v${f1(-h * 0.2)} q${f1(w * 0.14)} ${f1(-w * 0.18)} ${f1(w * 0.28)} 0 v${f1(h * 0.2)}Z" fill="#2a2218"/>`;
  };
  const shipSmall = (x, y, s = 1) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})">${F('M-16 0 L16 0 Q12 8 0 8 Q-12 8 -16 0Z', '#7a4e2c', 1.1)}${L('M-2 0 V-26', INKD, 1.2)}${F('M-13 -24 Q-2 -28 9 -24 Q11 -13 9 -4 L-13 -4 Q-11 -13 -13 -24Z', '#f0e6cc', 1)}${L('M-12 -17 H9 M-12 -10 H9', '#b04a32', 2.4)}${L('M-2 -26 L10 -2 M-2 -26 L-15 -1', INKD, 0.4)}</g>`;
  /** Ort: Häuser in Reihen (hinten höher), Kirchturm, Mauer; v & 1 Burg, v & 2 Hafen mit Kai und Schiff. */
  const town = (t, v, opts) => {
    const r = mulberry((v >> 2) * 59 + opts.seed);
    const [w, hh] = RG_SIZE[t];
    const yb = hh - 5;
    let body = shadow(w * 0.55, yb + 1, w * 0.46, 5, 0.28);
    // Hafen: Kai und Schiff vorn links
    if (v & 2) body += F(poly([[w * 0.02, yb + 2], [w * 0.3, yb - 2], [w * 0.34, yb + 2], [w * 0.06, yb + 5]]), '#a59c8c', 0.8) + L(`M${P2(w * 0.08, yb + 2.5)} L${P2(w * 0.3, yb - 0.5)}`, '#6e665a', 0.5);
    const hw = opts.hw;
    opts.rows.forEach(([dy, m], ri) => {
      const y = yb - dy;
      for (let k = 0; k < m; k++) {
        const ww = hw * (0.8 + r() * 0.35);
        const x = w * 0.1 + ((w * 0.7 - ww) * (k + (ri % 2) * 0.45)) / Math.max(1, m - 0.55);
        const roof = r() < 0.86 ? ROOFS[Math.floor(r() * 6)] : ROOFS[6];
        const tall = r() < 0.18;
        body += house(r, Math.min(w - ww * 1.5 - 2, x), y - r() * 1.5, tall ? ww * 0.75 : ww, hw * (tall ? 1.05 : 0.6 + r() * 0.3), hw * (tall ? 0.85 : 0.5 + r() * 0.25), roof, r() < 0.2);
      }
      if (ri === 0 && opts.church) {
        const cw = hw * 0.62;
        body += cone(w * 0.46, y - 1, cw, hw * 1.35, hw * 1.05, '#9a3a28', '#d9ccb0');
      }
      if (ri === 0 && opts.keep) body += keep(w * 0.3, y + 1, hw * 0.9, hw * 1.6, ROOFS[Math.floor(r() * 4)]);
    });
    if (opts.walls) {
      body += wallSeg([w * 0.04, yb + 1.5], [w * 0.9, yb + 1.5], opts.walls * 0.7, '#b4ab9c');
      body += cone(w * 0.02, yb + 2, opts.walls * 0.9, opts.walls * 1.3, opts.walls * 0.9, '#8e3022', '#b4ab9c') + cone(w * 0.86, yb + 2, opts.walls * 0.9, opts.walls * 1.3, opts.walls * 0.9, '#8e3022', '#b4ab9c');
    }
    if (v & 1) {
      body += cone(w * 0.7, yb - hw * 0.5, hw * 0.75, hw * 1.7, hw * 1.15);
      body += cone(w * 0.83, yb - hw * 0.15, hw * 0.6, hw * 1.3, hw * 0.95);
    }
    if (v & 2) body += shipSmall(w * 0.14, yb + 3, opts.ship);
    return wrap(t, body);
  };
  const city = (v) => town('rgCity', v, { seed: 3, rows: [[24, 4], [15, 5], [6, 5]], hw: 13, walls: 9, church: true, keep: true, ship: 1 });
  const townSym = (v) => town('rgTown', v, { seed: 1, rows: [[13, 3], [4, 4]], hw: 12, walls: 7, church: true, keep: !(v & 1), ship: 0.85 });
  const market = (v) => town('rgMarket', v, { seed: 5, rows: [[7, 2], [0, 2]], hw: 11, walls: 0, church: true, ship: 0.7 });
  const village = (v) => town('rgVillage', v, { seed: 7, rows: [[4, 2], [0, 1]], hw: 10, walls: 0, church: true, ship: 0.55 });
  const hamlet = (v) => town('rgHamlet', v, { seed: 9, rows: [[0, 1]], hw: 9, walls: 0, church: false, ship: 0.4 });
  /** Burg: Ringmauer mit vielen Rundtürmen und spitzen schieferblauen Dächern, Bergfried in der Mitte, Torbau. */
  const castle = (v) => {
    const [w, hh] = RG_SIZE.rgCastle;
    if (v === 3) {
      // Feste: Holzpalisade mit Turm
      const yb = hh - 4;
      let pal = '';
      for (let x = 6; x < w - 5; x += 3.6) pal += `<path d="M${P2(x, yb)} l0 -10 l1.6 -2.4 l1.6 2.4 l0 10Z" fill="#8a6440" stroke="${INKD}" stroke-width=".7"/>`;
      return wrap('rgCastle', shadow(w * 0.55, yb, w * 0.45, 4, 0.25) + cone(w * 0.38, yb - 6, 11, 20, 10, '#7a3a28', '#a9926a') + pal);
    }
    const yb = hh - 3;
    let b = shadow(w * 0.55, yb, w * 0.48, 4, 0.3);
    b += F(poly([[6, yb - 3], [10, yb - 19], [38, yb - 19], [42, yb - 3]]), '#8a7656', 0.6);
    b += wallSeg([10, yb - 19], [38, yb - 19], 6, '#a98a5e');
    b += cone(7.6, yb - 17, 5, 9, 7.5) + cone(35.4, yb - 17, 5, 9, 7.5) + cone(21.4, yb - 20, 5, 8, 7);
    b += wallSeg([6, yb - 4], [10, yb - 19], 6, '#9c7d52') + wallSeg([38, yb - 19], [42, yb - 4], 6, '#b4946a');
    // Bergfried
    b += cone(19.6, yb - 8, 8.8, 18, 13, '#474e70', '#c39a68');
    b += cone(3.2, yb - 9, 5.6, 10, 8.5) + cone(39.2, yb - 9, 5.6, 10, 8.5);
    b += wallSeg([5, yb - 1], [43, yb - 1], 7, '#c9a676');
    b += `<path d="M${P2(22, yb - 1)} v-4.6 q2 -2.6 4 0 v4.6Z" fill="#2a2218"/>`;
    b += cone(0.8, yb + 0.5, 6.4, 12, 10) + cone(40.8, yb + 0.5, 6.4, 12, 10) + cone(15.6, yb + 0.2, 5, 10, 8.5) + cone(27.4, yb + 0.2, 5, 10, 8.5);
    void v;
    return wrap('rgCastle', b, 0.5);
  };
  /** Turm: 0 Wachturm (Stein, Zinnen, rotes Dach), 1 Zauberturm, 2 Leuchtturm auf Felsen mit Wärterhaus. */
  const towerSym = (v) => {
    const [w, hh] = RG_SIZE.rgTower;
    const yb = hh - 3;
    const stone = grad('#d2cec5', '#8a857c', 'h');
    let body = `<defs>${stone.def}</defs>${shadow(w * 0.6, yb, w * 0.42, 3, 0.28)}`;
    if (v === 2) {
      const rg = grad('#c2bdb3', '#7e796f');
      const boulder = (x, y, s) => `<path d="M${P2(x - 4 * s, y)} Q${P2(x - 4.6 * s, y - 4 * s)} ${P2(x - 1 * s, y - 5 * s)} Q${P2(x + 3.6 * s, y - 5 * s)} ${P2(x + 4.4 * s, y - 1 * s)} L${P2(x + 4 * s, y)}Z" fill="${rg.url}" stroke="${INKD}" stroke-width=".7"/>`;
      body += `<defs>${rg.def}</defs>${boulder(7, yb - 2, 1.1)}${boulder(22, yb - 2, 1)}${boulder(12, yb, 1.2)}${boulder(18, yb + 0.5, 1)}${boulder(26, yb, 0.8)}`;
      body += house(mulberry(3), 19, yb - 5, 6, 4.5, 3.4, '#b8452e', true);
      body += F(poly([[9, yb - 6], [10.6, yb - 32], [17.4, yb - 32], [19, yb - 6]]), stone.url, 0.9);
      body += L(`M${P2(9.6, yb - 14)} H${f1(18.4)} M${P2(10.1, yb - 23)} H${f1(17.9)}`, '#6e6a62', 0.5) + `<rect x="13" y="${f1(yb - 20)}" width="2" height="3" fill="#2a2218"/>`;
      body += F(`M${P2(9.6, yb - 32)} h8.8 v-1.8 h-8.8Z`, '#5a5650', 0.6);
      body += F(`M${P2(10.8, yb - 33.8)} h6.4 v-5 h-6.4Z`, '#f1e3a0', 0.7) + L(`M${P2(14, yb - 33.8)} v-5`, INKD, 0.5);
      body += `<circle cx="14" cy="${f1(yb - 36.3)}" r="4.5" fill="#fff4b8" opacity=".35"/>`;
      body += F(`M${P2(9.8, yb - 38.8)} L${P2(14, yb - 44)} L${P2(18.2, yb - 38.8)}Z`, '#b8452e', 0.8);
      return wrap('rgTower', body, 0.5);
    }
    const x = w / 2 - 5.5;
    body += F(poly([[x, yb], [x + 1, yb - 27], [x + 10, yb - 27], [x + 11, yb]]), stone.url, 0.9);
    body += L(`M${P2(x + 0.5, yb - 9)} H${f1(x + 10.5)} M${P2(x + 0.8, yb - 18)} H${f1(x + 10.2)}`, '#6e6a62', 0.5);
    body += `<rect x="${f1(x + 4)}" y="${f1(yb - 21)}" width="3" height="5" rx="1.4" fill="#2a2218"/><rect x="${f1(x + 4)}" y="${f1(yb - 6)}" width="3" height="6" rx="1.4" fill="#3a2a1c"/>`;
    if (v === 1) {
      body += F(`M${P2(x - 2, yb - 27)} L${P2(x + 5.5, yb - 43)} L${P2(x + 13, yb - 27)}Z`, '#5a4a8a', 0.9) + `<circle cx="${f1(x + 5.5)}" cy="${f1(yb - 44)}" r="2.2" fill="#e7c64a" stroke="${INKD}" stroke-width=".6"/>`;
    } else {
      body += F(`M${P2(x - 1.6, yb - 27)} h14.2 v-3 h-14.2Z`, '#a9a49a', 0.8);
      for (let k = 0; k < 4; k++) body += `<rect x="${f1(x - 1.4 + k * 3.8)}" y="${f1(yb - 32)}" width="2.4" height="2.2" fill="#a9a49a" stroke="${INKD}" stroke-width=".5"/>`;
      body += F(`M${P2(x, yb - 32)} L${P2(x + 5.5, yb - 41)} L${P2(x + 11, yb - 32)}Z`, '#b8452e', 0.8);
    }
    return wrap('rgTower', body, 0.5);
  };
  /** Steinbrücke (längs der Straße gedreht): helle Fahrbahn, Brüstungen beiderseits, Pfeilerköpfe an den Enden. */
  const bridge = () => {
    const [w, hh] = RG_SIZE.rgBridge;
    const deck = grad('#d8d3c8', '#b4aea2');
    const par = (y) => `${F(`M${P2(3, y)} H${f1(w - 3)} v3 H3Z`, '#ece8e0', 0.9)}${L(`M${P2(w * 0.25, y)} v3 M${P2(w * 0.5, y)} v3 M${P2(w * 0.75, y)} v3`, '#8a857c', 0.5)}`;
    return wrap('rgBridge', `<defs>${deck.def}</defs><path d="M${P2(1, hh - 2)} H${f1(w - 1)}" stroke="#10140c" stroke-width="2" opacity=".25"/>${F(`M${P2(2, 3)} L${P2(w - 2, 3)} L${P2(w - 2, hh - 3)} L${P2(2, hh - 3)}Z`, deck.url, 0.9)}${L(`M${P2(5, hh / 2)} H${f1(w - 5)}`, '#a39d92', 0.6, ' stroke-dasharray="3 2"')}${par(2)}${par(hh - 5)}${F(`M${P2(0.5, 1)} h4 v${f1(hh - 2)} h-4Z M${P2(w - 4.5, 1)} h4 v${f1(hh - 2)} h-4Z`, '#c9c3b7', 0.8)}`, 0.3);
  };
  /** Schiff unter Segeln. */
  const ship = () => {
    const [w, hh] = RG_SIZE.rgShip;
    return wrap('rgShip', `${shadow(w * 0.5, hh - 8, w * 0.38, 4, 0.2)}<g transform="translate(${f1(w / 2)} ${f1(hh - 18)}) scale(1.9)">${F('M-16 0 L16 0 Q12 8 0 8 Q-12 8 -16 0Z', '#7a4e2c', 1)}${L('M-2 0 V-26', INKD, 1.2)}${F('M-13 -24 Q-2 -28 9 -24 Q11 -13 9 -4 L-13 -4 Q-11 -13 -13 -24Z', '#f0e6cc', 0.9)}${L('M-12 -17 H9 M-12 -10 H9', '#b04a32', 2.2)}${L('M-2 -26 L12 -1 M-2 -26 L-15 -1', INKD, 0.4)}</g>${L(`M${P2(6, hh - 5)} q8 -4 16 0 t16 0 M${P2(w - 34, hh - 3)} q8 -4 16 0 t16 0`, '#e6f2f2', 1.4)}`);
  };
  /** Seeschlange: Windungen aus dem Wasser, dunkelblau-violett. */
  const serpent = () => {
    const [w, hh] = RG_SIZE.rgSeaMonster;
    const g = grad('#5a5a8a', '#2a2a4a');
    const coil = (x, r) => `${F(`M${P2(x - r, hh - 16)} A${P2(r, r * 1.15)} 0 0 1 ${P2(x + r, hh - 16)} L${P2(x + r - 7, hh - 16)} A${P2(r - 7, r * 1.15 - 7)} 0 0 0 ${P2(x - r + 7, hh - 16)}Z`, g.url, 1.6)}${L(`M${P2(x - r + 3, hh - 18)} A${P2(r - 3, r * 1.1 - 3)} 0 0 1 ${P2(x, hh - 16 - r * 1.1 + 3)}`, '#8a90c8', 1.2, ' opacity=".7"')}${L(`M${P2(x - 2, hh - 16 - r * 1.15)} l-2 -6 M${P2(x + 4, hh - 16 - r * 1.1)} l1 -6`, '#2a2a4a', 1.6)}`;
    const head = F(`M${P2(w - 36, hh - 16)} Q${P2(w - 40, hh - 54)} ${P2(w - 22, hh - 60)} Q${P2(w - 6, hh - 62)} ${P2(w - 4, hh - 50)} Q${P2(w - 14, hh - 48)} ${P2(w - 22, hh - 44)} Q${P2(w - 28, hh - 32)} ${P2(w - 26, hh - 16)}Z`, g.url, 1.6);
    const fins = F(`M${P2(w - 24, hh - 58)} l-6 -9 l6 3 l2 -8 l3 9Z`, '#c4502a', 1);
    const ripples = L(`M${P2(4, hh - 13)} q8 -4 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0`, '#e6f2f2', 1.3, ' opacity=".8"');
    return wrap('rgSeaMonster', `<defs>${g.def}</defs>${coil(26, 14)}${coil(62, 17)}${fins}${head}<circle cx="${w - 15}" cy="${hh - 53}" r="2" fill="#f0d24a"/>${ripples}`);
  };

  // --- Neue Orte und Schmuck ---------------------------------------------------------------------------------------------
  // --- Elfische Bauten: organische Formen (Zwiebel- und Spitzkuppeln, geschwungene Dächer, schlanke Türme) -------------
  /** Kuppelturm: runder heller Turm, Kuppel mit geschwungener Spitze (blau), Bogenfenster. */
  const elfDome = (x, yb, w, h, roofC = '#6f82b8') => {
    const gw = grad('#f6f8f6', '#b9c4c4', 'h');
    const gr = grad(tone(roofC, 1.35), tone(roofC, 0.62), 'h');
    const body = `M${P2(x, yb)} L${P2(x, yb - h)} L${P2(x + w, yb - h)} L${P2(x + w, yb)} Q${P2(x + w / 2, yb + w * 0.2)} ${P2(x, yb)}Z`;
    const dh = w * 0.95;
    const dome = `M${P2(x - w * 0.1, yb - h)} C${P2(x - w * 0.08, yb - h - dh * 0.55)} ${P2(x + w * 0.42, yb - h - dh * 0.6)} ${P2(x + w / 2, yb - h - dh)} C${P2(x + w * 0.58, yb - h - dh * 0.6)} ${P2(x + w * 1.08, yb - h - dh * 0.55)} ${P2(x + w * 1.1, yb - h)} Q${P2(x + w / 2, yb - h + w * 0.18)} ${P2(x - w * 0.1, yb - h)}Z`;
    return `<defs>${gw.def}${gr.def}</defs>${F(body, gw.url, 0.9, '#3a4040')}<path d="M${P2(x + w * 0.4, yb)} v${f1(-h * 0.32)} q${f1(w * 0.1)} ${f1(-w * 0.16)} ${f1(w * 0.2)} 0 v${f1(h * 0.32)}Z" fill="#3c5a66"/><path d="M${P2(x + w * 0.16, yb - h * 0.55)} v${f1(-h * 0.18)} q${f1(w * 0.05)} ${f1(-w * 0.08)} ${f1(w * 0.1)} 0 v${f1(h * 0.18)}Z M${P2(x + w * 0.74, yb - h * 0.55)} v${f1(-h * 0.18)} q${f1(w * 0.05)} ${f1(-w * 0.08)} ${f1(w * 0.1)} 0 v${f1(h * 0.18)}Z" fill="#4e6e78"/>${F(dome, gr.url, 0.9, '#2a3040')}${L(`M${P2(x + w * 0.2, yb - h - dh * 0.15)} Q${P2(x + w * 0.3, yb - h - dh * 0.55)} ${P2(x + w * 0.48, yb - h - dh * 0.9)}`, tone(roofC, 1.8), 0.7, ' opacity=".7"')}<circle cx="${f1(x + w / 2)}" cy="${f1(yb - h - dh - 1.2)}" r="${f1(w * 0.07)}" fill="#e8d27a" stroke="#5a4a20" stroke-width=".4"/>`;
  };
  /** Schlanker Turm mit langer, blattförmiger Spitze und Kristall. */
  const elfSpire = (x, yb, w, h, roofC = '#2f8f80') => {
    const gw = grad('#f6f8f6', '#b9c4c4', 'h');
    const gr = grad(tone(roofC, 1.4), tone(roofC, 0.6), 'h');
    const sh = h * 0.6;
    const spire = `M${P2(x - w * 0.25, yb - h)} Q${P2(x + w * 0.2, yb - h - sh * 0.35)} ${P2(x + w / 2, yb - h - sh)} Q${P2(x + w * 0.8, yb - h - sh * 0.35)} ${P2(x + w * 1.25, yb - h)} Q${P2(x + w / 2, yb - h + w * 0.25)} ${P2(x - w * 0.25, yb - h)}Z`;
    return `<defs>${gw.def}${gr.def}</defs>${F(`M${P2(x, yb)} L${P2(x + w * 0.08, yb - h)} L${P2(x + w * 0.92, yb - h)} L${P2(x + w, yb)} Q${P2(x + w / 2, yb + w * 0.25)} ${P2(x, yb)}Z`, gw.url, 0.8, '#3a4040')}<path d="M${P2(x + w * 0.35, yb - h * 0.62)} v${f1(-h * 0.12)} q${f1(w * 0.15)} ${f1(-w * 0.2)} ${f1(w * 0.3)} 0 v${f1(h * 0.12)}Z" fill="#4e6e78"/>${F(spire, gr.url, 0.8, '#203a38')}<path d="M${P2(x + w / 2, yb - h - sh - w * 0.9)} l${f1(w * 0.28)} ${f1(w * 0.5)} l${f1(-w * 0.28)} ${f1(w * 0.42)} l${f1(-w * 0.28)} ${f1(-w * 0.42)}Z" fill="#9ff0e4" stroke="#2a5a58" stroke-width=".4"/>`;
  };
  /** Halle mit geschwungenem, nach oben auslaufendem Dach (Türkis) und Spitzbogenfenstern. */
  const elfHall = (x, yb, w, h, roofC = '#2f8f80') => {
    const gw = grad('#f4f7f6', '#c2cccc');
    const gr = grad(tone(roofC, 1.35), tone(roofC, 0.62));
    const rh = h * 1.1;
    const roof = `M${P2(x - w * 0.12, yb - h + 1)} Q${P2(x + w * 0.22, yb - h - rh * 0.1)} ${P2(x + w * 0.36, yb - h - rh)} L${P2(x + w * 0.64, yb - h - rh)} Q${P2(x + w * 0.78, yb - h - rh * 0.1)} ${P2(x + w * 1.12, yb - h + 1)} Q${P2(x + w / 2, yb - h - rh * 0.25)} ${P2(x - w * 0.12, yb - h + 1)}Z`;
    let wins = '';
    for (let k = 0; k < 3; k++) wins += `<path d="M${P2(x + w * (0.16 + k * 0.27), yb - h * 0.2)} v${f1(-h * 0.35)} q${f1(w * 0.05)} ${f1(-h * 0.2)} ${f1(w * 0.1)} 0 v${f1(h * 0.35)}Z" fill="#4e6e78"/>`;
    return `<defs>${gw.def}${gr.def}</defs>${F(`M${P2(x, yb)} v${f1(-h)} h${f1(w)} v${f1(h)}Z`, gw.url, 0.8, '#3a4040')}${wins}${F(roof, gr.url, 0.9, '#203a38')}${L(`M${P2(x + w * 0.38, yb - h - rh + 1)} L${P2(x + w * 0.62, yb - h - rh + 1)}`, tone(roofC, 1.7), 0.8, ' opacity=".7"')}`;
  };
  /** Elfischer Bau (einzeln im Wald): v % 4 → Kuppel mit Turm, Halle mit Turm, große Gruppe, Kuppel mit Halle. */
  const elfHome = (v) => {
    const [w, hh] = RG_SIZE.rgElfHome;
    const yb = hh - 4;
    const k = v % 4;
    let b = shadow(w * 0.52, yb, w * 0.45, 3.5, 0.25);
    if (k === 0) b += elfSpire(w * 0.62, yb - 1, 6, 26, '#4a5aa0') + elfDome(w * 0.22, yb, 18, 14);
    else if (k === 1) b += elfSpire(w * 0.7, yb - 2, 6, 28) + elfHall(w * 0.1, yb, 30, 11);
    else if (k === 2) b += elfSpire(w * 0.06, yb - 3, 5, 22) + elfHall(w * 0.18, yb, 24, 10) + elfDome(w * 0.5, yb + 1, 20, 15) + elfSpire(w * 0.84, yb - 1, 5.5, 26, '#4a5aa0');
    else b += elfHall(w * 0.04, yb, 26, 10, '#3a7fa0') + elfDome(w * 0.52, yb, 19, 14, '#7a8ec0');
    return wrap('rgElfHome', wobble(b, k + 3, 0.7), 0.4);
  };
  /** Elfenstadt: großer alter Baum mit Wurzeln und Nebelring in der Mitte; v = 1 nur der Baum (Bauten einzeln daneben),
   * sonst stehen ringsum, nie über der Krone, Kuppeln, Hallen und schlanke Türme. */
  const elfCity = (v) => {
    const [w, hh] = RG_SIZE.rgElfCity;
    const r = mulberry(41);
    const tx = w * 0.5;
    const ty = hh * 0.7;
    let body = shadow(w * 0.52, hh - 8, w * 0.42, 7, 0.22);
    // Wurzeln, Stamm, Nebelring
    const gT = grad('#8a6a44', '#4e3820', 'h');
    body += L(`M${P2(tx - 5, ty)} Q${P2(tx - 16, ty + 6)} ${P2(tx - 26, ty + 5)} M${P2(tx + 5, ty)} Q${P2(tx + 16, ty + 7)} ${P2(tx + 25, ty + 4)} M${P2(tx, ty + 1)} Q${P2(tx - 3, ty + 8)} ${P2(tx - 10, ty + 13)} M${P2(tx + 2, ty + 1)} Q${P2(tx + 7, ty + 8)} ${P2(tx + 14, ty + 12)}`, '#4e3820', 3.6);
    body += `<defs>${gT.def}</defs>${F(`M${P2(tx - 8, ty + 2)} Q${P2(tx - 4, ty - 14)} ${P2(tx - 7, ty - 28)} L${P2(tx + 7, ty - 28)} Q${P2(tx + 4, ty - 14)} ${P2(tx + 8, ty + 2)}Z`, gT.url, 1.2)}`;
    body += `<ellipse cx="${f1(tx)}" cy="${f1(ty - 8)}" rx="${f1(w * 0.24)}" ry="${f1(hh * 0.05)}" fill="none" stroke="#e8f2f6" stroke-width="4" opacity=".8"/><ellipse cx="${f1(tx)}" cy="${f1(ty - 8)}" rx="${f1(w * 0.24)}" ry="${f1(hh * 0.05)}" fill="none" stroke="#a9c4d0" stroke-width="1" opacity=".7"/>`;
    // Krone: weiche Wolkenform aus vielen Blattbüscheln (oliv-gold)
    const blobs = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      blobs.push([tx + Math.cos(a) * w * 0.22 * (0.85 + r() * 0.2), hh * 0.32 + Math.sin(a) * hh * 0.13 * (0.85 + r() * 0.2), 10 + r() * 5]);
    }
    blobs.push([tx, hh * 0.32, w * 0.17]);
    const id = clipId();
    const circ = (k) => blobs.map(([bx, by, br]) => `<circle cx="${f1(bx)}" cy="${f1(by)}" r="${f1(br + k)}"/>`).join('');
    body += `<defs><clipPath id="${id}">${circ(0)}</clipPath></defs><g fill="#3a3814">${circ(1.3)}</g><g fill="#8c8a3a">${circ(0)}</g><g clip-path="url(#${id})"><ellipse cx="${f1(tx + 6)}" cy="${f1(hh * 0.46)}" rx="${f1(w * 0.28)}" ry="${f1(hh * 0.1)}" fill="#4e4a1c" opacity=".8"/>`;
    for (let k = 0; k < 28; k++) {
      const cx = tx - w * 0.24 + r() * w * 0.48;
      const cy = hh * 0.18 + r() * hh * 0.26;
      const lit = cy < hh * 0.32 && cx < tx + w * 0.08;
      body += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(2.6 + r() * 3)}" fill="${lit ? '#c9bb62' : r() < 0.5 ? '#6e6a28' : '#a59c48'}" opacity=".8" stroke="#3a3814" stroke-width=".5"/>`;
    }
    body += '</g>';
    if (v !== 1) {
      // Bauten links, rechts und unten – nie über der Krone
      body += elfDome(w * 0.02, hh * 0.86, 15, 12) + elfSpire(w * 0.16, hh * 0.84, 5, 22, '#4a5aa0');
      body += elfHall(w * 0.74, hh * 0.84, 24, 10) + elfSpire(w * 0.92, hh * 0.82, 5, 24);
      body += elfDome(w * 0.6, hh - 2, 17, 13, '#7a8ec0') + elfHall(w * 0.22, hh - 2, 22, 9, '#3a7fa0');
    }
    return wrap('rgElfCity', wobble(body, 9, 0.8), 0.4);
  };
  /** Zwergenstadt: Tore und Bauwerk in eine Felswand gehauen – dunkle Steinrahmen mit Pfeilern und goldenen Kappen,
   * Treppe davor, braune Berge links und rechts dahinter. */
  const dwarfHold = () => {
    const [w, hh] = RG_SIZE.rgDwarfHold;
    const r = mulberry(23);
    let body = shadow(w * 0.55, hh - 6, w * 0.47, 6, 0.28);
    body += rockPeak(r, 0, w * 0.55, hh - 18, w * 0.24, hh * 0.1, 'brown', 3);
    body += rockPeak(r, w * 0.46, w, hh - 16, w * 0.78, hh * 0.04, 'brown', 9);
    body += rockPeak(r, w * 0.08, w * 0.92, hh - 4, w * 0.5, hh * 0.16, 'stone', 15);
    // in den Fels gehauene Fassade: abgeflachte Wand mit Kanten
    // in den Fels gehauen: flache Abarbeitungen hinter den Toren
    body += `<path d="${poly([[w * 0.34, hh - 6], [w * 0.36, hh * 0.56], [w * 0.46, hh * 0.5], [w * 0.66, hh * 0.52], [w * 0.72, hh * 0.6], [w * 0.74, hh - 6]])}" fill="#8e887f" opacity=".45"/>`;
    const gate = (x, yb, s) => {
      const st = grad('#6f6a63', '#3a3632', 'h');
      return `<defs>${st.def}</defs>${F(`M${P2(x - 15 * s, yb)} v${f1(-25 * s)} l${f1(4 * s)} ${f1(-5 * s)} h${f1(22 * s)} l${f1(4 * s)} ${f1(5 * s)} v${f1(25 * s)}Z`, st.url, 1.1)}<path d="M${P2(x - 8 * s, yb)} v${f1(-13 * s)} q${f1(8 * s)} ${f1(-10 * s)} ${f1(16 * s)} 0 v${f1(13 * s)}Z" fill="#140f0b" stroke="#d3a043" stroke-width="${f1(1.2 * s)}"/>${L(`M${P2(x - 6 * s, yb - 4 * s)} h${f1(12 * s)} M${P2(x - 7 * s, yb - 9 * s)} h${f1(14 * s)}`, '#3a2a1a', 0.6 * s)}${F(`M${P2(x - 18 * s, yb)} v${f1(-29 * s)} h${f1(4.5 * s)} v${f1(29 * s)}Z M${P2(x + 13.5 * s, yb)} v${f1(-29 * s)} h${f1(4.5 * s)} v${f1(29 * s)}Z`, '#4c4741', 0.9)}${F(`M${P2(x - 18.6 * s, yb - 29 * s)} l${f1(2.85 * s)} ${f1(-4 * s)} l${f1(2.85 * s)} ${f1(4 * s)}Z M${P2(x + 12.9 * s, yb - 29 * s)} l${f1(2.85 * s)} ${f1(-4 * s)} l${f1(2.85 * s)} ${f1(4 * s)}Z`, '#e2a43a', 0.7)}`;
    };
    body += gate(w * 0.4, hh * 0.58, 0.55) + gate(w * 0.62, hh * 0.5, 0.5);
    body += F(`M${P2(w * 0.42, hh - 1)} l${f1(w * 0.24)} 0 l-4 -5 l${f1(-w * 0.24 + 8)} 0Z`, '#8a857c', 0.8) + L(`M${P2(w * 0.44, hh - 3.4)} h${f1(w * 0.2)}`, '#5e5953', 0.6);
    body += gate(w * 0.54, hh - 6, 1.05);
    return wrap('rgDwarfHold', wobble(body, 5, 1), 0.5);
  };
  /** Orklager: Zelte aus Häuten mit Knochenspitzen, Palisade vorn, Schädelpfahl mit Banner, Feuer. */
  const orcCamp = () => {
    const [w, hh] = RG_SIZE.rgOrcCamp;
    let body = `<ellipse cx="${w / 2}" cy="${hh * 0.62}" rx="${f1(w * 0.46)}" ry="${f1(hh * 0.32)}" fill="#7a4a30" opacity=".35"/>`;
    const tent = (x, yb, s, c) => {
      const g = grad(tone(c, 1.2), tone(c, 0.7), 'h');
      const d = `M${P2(x - 13 * s, yb)} Q${P2(x - 8 * s, yb - 12 * s)} ${P2(x, yb - 24 * s)} Q${P2(x + 8 * s, yb - 12 * s)} ${P2(x + 13 * s, yb)} Q${P2(x, yb + 3 * s)} ${P2(x - 13 * s, yb)}Z`;
      const bones = `M${P2(x - 1, yb - 24 * s)} q${f1(-4 * s)} ${f1(-4 * s)} ${f1(-6 * s)} ${f1(-9 * s)} M${P2(x + 1, yb - 24 * s)} q${f1(4 * s)} ${f1(-4 * s)} ${f1(5 * s)} ${f1(-9 * s)} M${P2(x - 12 * s, yb - 2)} q${f1(-3 * s)} ${f1(-2 * s)} ${f1(-5 * s)} ${f1(-6 * s)} M${P2(x + 12 * s, yb - 2)} q${f1(3 * s)} ${f1(-2 * s)} ${f1(5 * s)} ${f1(-6 * s)}`;
      return `<defs>${g.def}</defs>${shadow(x + 5 * s, yb, 14 * s, 2.5 * s, 0.3)}${L(bones, INKD, 2.4)}${L(bones, '#ece4cc', 1.3)}${F(d, g.url, 1.1)}${L(`M${P2(x - 6 * s, yb - 12 * s)} l${f1(12 * s)} ${f1(2 * s)} M${P2(x - 9 * s, yb - 5 * s)} l${f1(18 * s)} ${f1(1 * s)}`, tone(c, 0.55), 0.8)}<path d="M${P2(x - 3 * s, yb)} L${P2(x, yb - 9 * s)} L${P2(x + 3 * s, yb)}Z" fill="#1e1510"/>`;
    };
    body += tent(w * 0.52, hh * 0.5, 1.25, '#8a8a3e');
    body += tent(w * 0.3, hh * 0.62, 1, '#9a6a3a') + tent(w * 0.72, hh * 0.6, 1.05, '#7a5a34');
    let pal = '';
    for (let k = 0; k <= 18; k++) {
      const a = Math.PI * (0.12 + (k / 18) * 0.76);
      const x = w / 2 - Math.cos(a) * w * 0.44;
      const y = hh * 0.6 + Math.sin(a) * hh * 0.32;
      pal += `<path d="M${P2(x - 1.5, y)} v-8 l1.5 -3 l1.5 3 v8Z" fill="#8a6440" stroke="${INKD}" stroke-width=".7"/>`;
    }
    body += pal;
    body += L(`M${P2(w * 0.86, hh * 0.86)} v-26`, INKD, 1.4) + `<circle cx="${f1(w * 0.86)}" cy="${f1(hh * 0.86 - 27)}" r="2.6" fill="#ece4cc" stroke="${INKD}" stroke-width=".7"/>${F(`M${P2(w * 0.86, hh * 0.86 - 23)} l8 2 l-8 3Z`, '#a8301e', 0.6)}`;
    body += `<circle cx="${f1(w * 0.48)}" cy="${f1(hh * 0.74)}" r="5" fill="#f0a040" opacity=".35"/><circle cx="${f1(w * 0.48)}" cy="${f1(hh * 0.74)}" r="2.4" fill="#e8822a"/>`;
    return wrap('rgOrcCamp', body, 0.5);
  };
  /** Krater: aufgeworfener, oben heller Rand, tiefes dunkles Loch, Risse und Brocken ringsum. */
  const crater = () => {
    const [w, hh] = RG_SIZE.rgCrater;
    const r = mulberry(5);
    const ring = (rx, ry, jit) => Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * 6.283;
      const k = 1 + (r() - 0.5) * jit;
      return [w / 2 + Math.cos(a) * rx * k, hh / 2 + 2 + Math.sin(a) * ry * k];
    });
    const g = grad('#a88660', '#5e4630');
    const pit = grad('#2a1d12', '#0e0906');
    let cracks = '';
    for (let k = 0; k < 7; k++) {
      const a = r() * 6.283;
      const p = [w / 2 + Math.cos(a) * w * 0.42, hh / 2 + 2 + Math.sin(a) * hh * 0.36];
      cracks += `M${P2(p[0], p[1])} l${f1(Math.cos(a) * 6)} ${f1(Math.sin(a) * 4)} l${f1(Math.cos(a + 0.5) * 4)} ${f1(Math.sin(a + 0.5) * 3)}`;
    }
    let rocks = '';
    for (let k = 0; k < 8; k++) {
      const a = r() * 6.283;
      rocks += `<ellipse cx="${f1(w / 2 + Math.cos(a) * w * 0.47)}" cy="${f1(hh / 2 + 2 + Math.sin(a) * hh * 0.42)}" rx="${f1(2 + r() * 2)}" ry="${f1(1.4 + r() * 1.4)}" fill="#a39d92" stroke="${INKD}" stroke-width=".6"/>`;
    }
    return wrap('rgCrater', `<defs>${g.def}${pit.def}</defs>${shadow(w * 0.55, hh * 0.62, w * 0.46, hh * 0.32, 0.18)}${L(cracks, '#3a2616', 1.2, ' opacity=".7"')}<path d="${smoothPath(ring(w * 0.42, hh * 0.36, 0.16))}" fill="${g.url}" stroke="${INKD}" stroke-width="1.4"/><path d="${smoothPath(ring(w * 0.27, hh * 0.22, 0.12))}" fill="${pit.url}" stroke="#3a2616" stroke-width="1.2"/>${L(`M${P2(w * 0.2, hh * 0.38)} Q${P2(w * 0.36, hh * 0.16)} ${P2(w * 0.62, hh * 0.2)}`, '#d8bb8a', 2.2, ' opacity=".8"')}${rocks}`, 0.6);
  };
  /** Schiffswrack: gebrochener Rumpf mit Spanten auf Felsen, schiefer Mast mit zerrissenem Segel, Wellen. */
  const wreck = () => {
    const [w, hh] = RG_SIZE.rgWreck;
    const hull = grad('#86603c', '#4a3020');
    const rock = (x, y, s) => F(`M${P2(x - 6 * s, y)} Q${P2(x - 5 * s, y - 5 * s)} ${P2(x, y - 5.5 * s)} Q${P2(x + 5 * s, y - 4 * s)} ${P2(x + 6 * s, y)}Z`, '#a39d92', 0.8);
    const yb = hh - 12;
    let b = `<defs>${hull.def}</defs>${rock(w * 0.18, yb + 4, 1.1)}${rock(w * 0.72, yb + 5, 1.3)}`;
    b += F(`M${P2(w * 0.1, yb - 2)} Q${P2(w * 0.32, yb + 8)} ${P2(w * 0.56, yb + 1)} L${P2(w * 0.6, yb - 12)} L${P2(w * 0.52, yb - 7)} L${P2(w * 0.46, yb - 14)} L${P2(w * 0.38, yb - 6)} L${P2(w * 0.28, yb - 12)} L${P2(w * 0.2, yb - 5)}Z`, hull.url, 1.1);
    b += L(`M${P2(w * 0.24, yb + 1)} q2 -8 0 -12 M${P2(w * 0.32, yb + 3)} q2 -9 0 -14 M${P2(w * 0.4, yb + 3)} q2 -9 0 -13`, '#3a2616', 1.1);
    b += L(`M${P2(w * 0.36, yb - 4)} L${P2(w * 0.6, 4)}`, INKD, 1.5) + L(`M${P2(w * 0.5, 14)} L${P2(w * 0.64, 18)}`, INKD, 0.9);
    b += F(`M${P2(w * 0.55, 9)} L${P2(w * 0.76, 13)} L${P2(w * 0.7, 19)} L${P2(w * 0.78, 24)} L${P2(w * 0.6, 26)} L${P2(w * 0.64, 20)} L${P2(w * 0.52, 18)}Z`, '#e9e0c8', 0.9);
    b += F(`M${P2(w * 0.78, yb - 3)} l7 -9 l3 2 l-6 9Z`, '#6a4428', 0.9) + F(`M${P2(w * 0.86, yb + 1)} l9 -3 l1 2.4 l-9 3Z`, '#7a5434', 0.8);
    b += L(`M${P2(2, hh - 5)} q6 -3 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0`, '#e6f2f2', 1.3, ' opacity=".85"');
    return wrap('rgWreck', b, 0.5);
  };
  /** Drache im Flug: roter Leib, aufgespannte Schwingen, langer Schwanz. */
  const dragon = () => {
    const [w, hh] = RG_SIZE.rgDragon;
    const g = grad('#d8603e', '#8a2a1e');
    const gw = grad('#e7805a', '#a8402a');
    const wingL = `M${P2(w * 0.46, hh * 0.46)} Q${P2(w * 0.3, hh * 0.1)} ${P2(w * 0.06, hh * 0.08)} Q${P2(w * 0.14, hh * 0.2)} ${P2(w * 0.12, hh * 0.3)} Q${P2(w * 0.2, hh * 0.3)} ${P2(w * 0.2, hh * 0.4)} Q${P2(w * 0.3, hh * 0.38)} ${P2(w * 0.32, hh * 0.5)}Z`;
    const wingR = `M${P2(w * 0.54, hh * 0.44)} Q${P2(w * 0.66, hh * 0.08)} ${P2(w * 0.94, hh * 0.04)} Q${P2(w * 0.86, hh * 0.18)} ${P2(w * 0.88, hh * 0.28)} Q${P2(w * 0.8, hh * 0.28)} ${P2(w * 0.8, hh * 0.38)} Q${P2(w * 0.7, hh * 0.36)} ${P2(w * 0.66, hh * 0.5)}Z`;
    const bodyP = `M${P2(w * 0.5, hh * 0.3)} Q${P2(w * 0.6, hh * 0.45)} ${P2(w * 0.55, hh * 0.62)} Q${P2(w * 0.52, hh * 0.78)} ${P2(w * 0.62, hh * 0.92)} Q${P2(w * 0.5, hh * 0.86)} ${P2(w * 0.46, hh * 0.64)} Q${P2(w * 0.42, hh * 0.46)} ${P2(w * 0.5, hh * 0.3)}Z`;
    const head = `M${P2(w * 0.5, hh * 0.32)} Q${P2(w * 0.46, hh * 0.18)} ${P2(w * 0.5, hh * 0.12)} Q${P2(w * 0.56, hh * 0.18)} ${P2(w * 0.52, hh * 0.32)}Z`;
    const ribs = L(`M${P2(w * 0.3, hh * 0.18)} L${P2(w * 0.36, hh * 0.42)} M${P2(w * 0.18, hh * 0.16)} L${P2(w * 0.3, hh * 0.42)} M${P2(w * 0.7, hh * 0.16)} L${P2(w * 0.64, hh * 0.42)} M${P2(w * 0.82, hh * 0.12)} L${P2(w * 0.72, hh * 0.4)}`, '#7a2418', 1.1);
    return wrap('rgDragon', `<defs>${g.def}${gw.def}</defs>${shadow(w * 0.56, hh * 0.98, w * 0.22, 3, 0.15)}${F(wingL, gw.url, 1.5)}${F(wingR, gw.url, 1.5)}${ribs}${F(bodyP, g.url, 1.5)}${F(head, g.url, 1.3)}${L(`M${P2(w * 0.62, hh * 0.92)} q${f1(w * 0.08)} ${f1(-hh * 0.02)} ${f1(w * 0.1)} ${f1(-hh * 0.1)}`, '#8a2a1e', 2.2)}`);
  };
  /**
   * Spruchband wie gemalt: Band mit gerissenen Rändern und Pergamentverlauf, an beiden Enden eine Rolle, dahinter je ein
   * umgeschlagenes Stück mit eingeschnittenem, zerfranstem Ende. v = Breitenstufe (Band 160 + 36·v px).
   */
  const banner = (v) => {
    const [W0, hh] = RG_SIZE.rgBanner;
    const r = mulberry(v * 7 + 1);
    const cx = W0 / 2;
    const bw = Math.min(W0 - 300, 160 + 36 * (v % 14));
    const xL = cx - bw / 2;
    const xR = cx + bw / 2;
    const yT = 28;
    const yB = 80;
    const ED = '#3a2412';
    const edge = (a, b, n, amp) => [a, ...jag(a, b, n, amp, r), b];
    // Band
    const top = [];
    for (let k = 0; k <= 20; k++) top.push([xL + (bw * k) / 20, yT - Math.sin((k / 20) * Math.PI) * 4 + (r() - 0.5) * 3 + (r() < 0.15 ? 2.5 : 0)]);
    const bot = [];
    for (let k = 20; k >= 0; k--) bot.push([xL + (bw * k) / 20, yB + Math.sin((k / 20) * Math.PI) * 3 + (r() - 0.5) * 3 - (r() < 0.15 ? 2.5 : 0)]);
    const band = [...top, ...bot];
    // umgeschlagene Enden hinter dem Band: tiefer, mit eingeschnittenem, zerfranstem Ende
    const back = (x0, dir) => {
      const y0 = yT + 14;
      const y1 = yB + 12;
      const xe = x0 + dir * (78 + r() * 16);
      const notch = x0 + dir * (58 + r() * 10);
      return [[x0 - dir * 12, y0], ...edge([x0, y0 + 1], [xe, y0 - 3], 4, 2.5).slice(1), [notch, (y0 + y1) / 2 + (r() - 0.5) * 4], [xe + dir * 6, y1 + 2], ...edge([xe + dir * 6, y1 + 2], [x0, y1], 4, 2.5).slice(1), [x0 - dir * 12, y1]];
    };
    // Rolle: schmaler Zylinder am Bandende mit Streifen
    const roll = (x, dir) => {
      const w = 16;
      const xa = dir < 0 ? x - w : x;
      const g = grad('#e6cf98', '#a8864e', 'h');
      let st = '';
      for (let k = 1; k < 4; k++) st += `M${P2(xa + (w * k) / 4, yT + 2)} L${P2(xa + (w * k) / 4 + (r() - 0.5) * 2, yB + 4)}`;
      return `<defs>${g.def}</defs>${F(`M${P2(xa, yT + 1)} Q${P2(xa + w / 2, yT - 4)} ${P2(xa + w, yT + 1)} L${P2(xa + w, yB + 5)} Q${P2(xa + w / 2, yB + 10)} ${P2(xa, yB + 5)}Z`, g.url, 2, ED)}${L(st, '#7a5a30', 1, ' opacity=".7"')}`;
    };
    const gb = grad('#f5e6c2', '#d6b985');
    const gk = grad('#d8bd86', '#a9874f');
    const id = clipId();
    let stains = '';
    for (let k = 0; k < 8; k++) stains += `<ellipse cx="${f1(xL + 20 + r() * (bw - 40))}" cy="${f1(yT + 8 + r() * (yB - yT - 16))}" rx="${f1(8 + r() * 16)}" ry="${f1(2 + r() * 5)}" fill="#9a7444" opacity=".13"/>`;
    let fibres = '';
    for (let k = 0; k < 18; k++) {
      const x = xL + 10 + r() * (bw - 20);
      const y = r() < 0.5 ? yT + 3 + r() * 7 : yB - 3 - r() * 7;
      fibres += `M${P2(x, y)} l${f1(4 + r() * 8)} ${f1((r() - 0.5) * 1.5)}`;
    }
    let body = `<defs>${gb.def}${gk.def}<clipPath id="${id}"><path d="${poly(band)}"/></clipPath></defs>`;
    body += shadow(cx + 8, yB + 12, bw * 0.5 + 70, 5, 0.25);
    for (const [x0, dir] of [[xL - 10, -1], [xR + 10, 1]]) {
      body += `<path d="${poly(back(x0, dir))}" fill="${gk.url}" stroke="${ED}" stroke-width="2" stroke-linejoin="round"/>`;
      body += L(`M${P2(x0 + dir * 18, yT + 17)} L${P2(x0 + dir * 20, yB + 10)} M${P2(x0 + dir * 40, yT + 16)} L${P2(x0 + dir * 42, yB + 11)}`, '#7a5a30', 1.2, ' opacity=".6"');
    }
    body += `<path d="${poly(band)}" fill="${gb.url}"/><g clip-path="url(#${id})">${stains}<path d="${poly(band)}" fill="none" stroke="#8a6030" stroke-width="12" opacity=".34"/>${L(fibres, '#8a6a3a', 0.9, ' opacity=".45"')}</g>`;
    body += `<path d="${poly(band)}" fill="none" stroke="${ED}" stroke-width="2.4" stroke-linejoin="round"/>`;
    body += roll(xL + 2, -1) + roll(xR - 2, 1);
    return wrap('rgBanner', body, 0.7);
  };
  const lair = () => {
    const [w, hh] = RG_SIZE.rgLair;
    return wrap('rgLair', `${shadow(w * 0.55, hh - 3, w * 0.4, 3, 0.25)}${F(`M${P2(3, hh - 3)} Q${P2(w / 2, hh - 22)} ${P2(w - 3, hh - 3)}Z`, '#8d8981', 1.5)}<ellipse cx="${w / 2}" cy="${hh - 8}" rx="9" ry="5" fill="#1e1a16"/><circle cx="${w / 2 + 10}" cy="${hh - 16}" r="5" fill="#ece4cf" stroke="${INKD}" stroke-width="1"/><circle cx="${w / 2 + 8.5}" cy="${hh - 16.5}" r="1.2" fill="${INKD}"/><circle cx="${w / 2 + 11.5}" cy="${hh - 16.5}" r="1.2" fill="${INKD}"/>`);
  };
  /** Höhle: Fels mit dunklem, gewölbtem Eingang, Licht oben links. */
  const cave = () => {
    const [w, hh] = RG_SIZE.rgCave;
    const r = mulberry(17);
    const g = grad('#b0a08a', '#6a5a46');
    const sil = [[2, hh - 3], [4, hh * 0.45], [w * 0.3, hh * 0.16], [w * 0.62, hh * 0.12], [w * 0.88, hh * 0.36], [w - 2, hh - 3]];
    const mouth = `M${P2(w * 0.28, hh - 3)} Q${P2(w * 0.26, hh * 0.38)} ${P2(w * 0.52, hh * 0.34)} Q${P2(w * 0.76, hh * 0.38)} ${P2(w * 0.74, hh - 3)}Z`;
    const pit = grad('#3a2a1c', '#0e0a06');
    void r;
    return wrap('rgCave', `<defs>${g.def}${pit.def}</defs>${shadow(w * 0.55, hh - 3, w * 0.44, 3, 0.28)}${F(poly(sil), g.url, 1.3)}<path d="M${P2(w * 0.62, hh * 0.12)} L${P2(w * 0.88, hh * 0.36)} L${P2(w - 2, hh - 3)} L${P2(w * 0.7, hh - 3)}Z" fill="#5a4a38" opacity=".5"/>${F(mouth, pit.url, 1.2, '#4a3624')}${L(`M${P2(w * 0.3, hh * 0.4)} Q${P2(w * 0.5, hh * 0.26)} ${P2(w * 0.72, hh * 0.4)}`, '#d8c6a4', 1.2, ' opacity=".7"')}`, 0.6);
  };
  /** Ruine: breite, niedrige Gruppe zerbrochener Mauerstücke (schräg abgebrochen, Bogenreste), Schutt an den Seiten. */
  const ruin = (v) => {
    const [w, hh] = RG_SIZE.rgRuin;
    const r = mulberry((v || 0) * 13 + 5);
    const g = grad('#d2ccc1', '#8c867c');
    const yb = hh - 6;
    let b = `<defs>${g.def}</defs>${shadow(w * 0.52, yb + 1, w * 0.48, 2.6, 0.25)}`;
    let x = 4;
    let n = 0;
    const pieces = [];
    while (x < w - 7 && n < 6) {
      const pw = 4 + r() * 5;
      const ph = n === 1 || n === 3 ? 8 + r() * 5 : 3.5 + r() * 4.5;
      pieces.push([x, pw, ph]);
      x += pw + (r() < 0.5 ? 0 : 1.5 + r() * 2);
      n++;
    }
    for (const [x0, pw, ph] of pieces) {
      // schräg abgebrochene Oberkante mit Zacken
      const tl = yb - ph * (0.7 + r() * 0.3);
      const tr = yb - ph * (0.4 + r() * 0.6);
      const mid = [x0 + pw * (0.3 + r() * 0.4), Math.min(tl, tr) - r() * 2.5];
      b += F(poly([[x0, yb], [x0, tl], [x0 + pw * 0.2, tl - 1], mid, [x0 + pw * 0.8, tr + 1], [x0 + pw, tr], [x0 + pw, yb]]), g.url, 0.7);
      if (ph > 9) b += `<path d="M${P2(x0 + pw * 0.28, yb)} v${f1(-ph * 0.42)} q${f1(pw * 0.22)} ${f1(-pw * 0.34)} ${f1(pw * 0.44)} 0 v${f1(ph * 0.42)}Z" fill="#433a32"/>`;
      b += L(`M${P2(x0 + 0.6, yb - ph * 0.3)} h${f1(pw * 0.5)} M${P2(x0 + pw * 0.4, yb - ph * 0.55)} h${f1(pw * 0.5)}`, '#7a746a', 0.4);
      b += `<path d="M${P2(x0 + pw * 0.55, yb)} L${P2(x0 + pw, yb)} L${P2(x0 + pw, tr)} L${P2(x0 + pw * 0.8, tr + 1)}Z" fill="#6e685f" opacity=".45"/>`;
    }
    for (let k = 0; k < 9; k++) {
      const side = r() < 0.5 ? 1 + r() * 6 : w - 2 - r() * 7;
      const xx = k < 5 ? side : 4 + r() * (w - 8);
      b += `<ellipse cx="${f1(xx)}" cy="${f1(yb + 0.3 - r() * 1.2)}" rx="${f1(1 + r() * 1.3)}" ry="${f1(0.8 + r() * 0.6)}" fill="#b2aca1" stroke="${INKD}" stroke-width=".4"/>`;
    }
    b += `<path d="M${P2(pieces[0][0] + 1, yb - 3)} q2 -1.4 4 0" stroke="#6a8a42" stroke-width="1.3" fill="none" opacity=".7"/>`;
    return wrap('rgRuin', b, 0.4);
  };
  /** Nebelschleier: weiche, wolkige Bank aus Grau-Weiß (liegt über der Landschaft, die darunter durchschimmert). */
  const fog = (v) => {
    const [w, hh] = RG_SIZE.rgFog;
    const r = mulberry(v * 19 + 7);
    const id = clipId();
    let blobs = '';
    for (let k = 0; k < 9; k++) blobs += `<ellipse cx="${f1(w * (0.32 + r() * 0.36))}" cy="${f1(hh * (0.44 + r() * 0.12))}" rx="${f1(w * (0.1 + r() * 0.07))}" ry="${f1(hh * (0.12 + r() * 0.06))}" fill="#fff"/>`;
    // unsichtbares Rechteck: der Rahmen der Zeichnung umfasst die ganze Fläche (sonst schneidet der Filter die Weichzeichnung ab)
    return wrap('rgFog', `<rect x="0" y="0" width="${w}" height="${hh}" fill="#fff" opacity="0"/><filter id="${id}" x="-60%" y="-120%" width="220%" height="340%"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="3" seed="${v + 3}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0.84  0 0 0 0 0.85  0 0 0 0 0.85  0 0 0 2.6 -0.25" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in" result="m"/><feGaussianBlur in="m" stdDeviation="${f1(hh * 0.065)}"/></filter><g filter="url(#${id})" opacity=".9">${blobs}</g>`, 0);
  };
  /** Steinkreis: aufrechte Steine im Oval, hinten kleiner, ein Paar mit Deckstein, Schlagschatten. */
  const stones = () => {
    const [w, hh] = RG_SIZE.rgStones;
    let b = shadow(w * 0.55, hh * 0.66, w * 0.46, hh * 0.26, 0.18);
    const g = grad('#c7c2b8', '#7f7a71', 'h');
    b = `<defs>${g.def}</defs>${b}`;
    const list = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283 + 0.2;
      list.push([w / 2 + Math.cos(a) * w * 0.4, hh * 0.58 + Math.sin(a) * hh * 0.26, 0.75 + (Math.sin(a) + 1) * 0.18]);
    }
    list.sort((p, q) => p[1] - q[1]);
    for (const [x, y, s] of list) {
      b += `<ellipse cx="${f1(x + 2.5 * s)}" cy="${f1(y)}" rx="${f1(3.4 * s)}" ry="${f1(1 * s)}" fill="#10140c" opacity=".25"/>`;
      b += F(`M${P2(x - 2.4 * s, y)} L${P2(x - 2 * s, y - 9 * s)} Q${P2(x, y - 11 * s)} ${P2(x + 2 * s, y - 9 * s)} L${P2(x + 2.4 * s, y)}Z`, g.url, 0.8);
    }
    const top = list.slice(0, 2);
    b += F(`M${P2(top[0][0] - 3, top[0][1] - 10)} L${P2(top[1][0] + 3, top[1][1] - 10)} l0 -2.4 L${P2(top[0][0] - 3, top[0][1] - 12.4)}Z`, '#b8b3a8', 0.7);
    return wrap('rgStones', b, 0.5);
  };
  /** Zeltlager: rot-weiß gestreifte Zelte, Feuer mit Rauch. */
  const camp = () => {
    const [w, hh] = RG_SIZE.rgCamp;
    const tent = (x, yb, tw, th, c) => `${F(`M${P2(x, yb)} L${P2(x + tw / 2, yb - th)} L${P2(x + tw, yb)}Z`, c, 0.9)}${L(`M${P2(x + tw * 0.25, yb)} L${P2(x + tw / 2, yb - th)} M${P2(x + tw * 0.75, yb)} L${P2(x + tw / 2, yb - th)}`, c === '#c0442e' ? '#f0e6d0' : '#c0442e', 1.2)}<path d="M${P2(x + tw / 2, yb - th)} L${P2(x + tw, yb)} L${P2(x + tw / 2, yb)}Z" fill="#000" opacity=".18"/><path d="M${P2(x + tw / 2 - 2, yb)} l2 -6 l2 6Z" fill="#2a2218"/>`;
    return wrap('rgCamp', `${shadow(w * 0.55, hh - 3, w * 0.44, 3, 0.25)}${tent(2, hh - 6, 15, 15, '#c0442e')}${tent(20, hh - 4, 17, 17, '#e9dfc6')}${tent(12, hh - 1, 12, 11, '#c0442e')}<circle cx="34" cy="${hh - 4}" r="3" fill="#f0a040" opacity=".4"/><circle cx="34" cy="${hh - 4}" r="1.6" fill="#e8822a"/>${L(`M34 ${hh - 7} q-2 -4 1 -7 q2 -3 0 -6`, '#bfbab0', 1.2, ' opacity=".7"')}`, 0.5);
  };
  /** Windmühle: Holzturm mit Kegeldach und vier Flügeln. */
  const mill = () => {
    const [w, hh] = RG_SIZE.rgMill;
    const yb = hh - 3;
    const cx = w / 2;
    const wood = grad('#c9a77a', '#8a6440', 'h');
    let sails = '';
    for (const a of [0.5, 2.07, 3.64, 5.21]) {
      const ex = cx + Math.cos(a) * 17;
      const ey = yb - 26 + Math.sin(a) * 17;
      const nx = -Math.sin(a) * 3.2;
      const ny = Math.cos(a) * 3.2;
      sails += F(`M${P2(cx + Math.cos(a) * 4, yb - 26 + Math.sin(a) * 4)} L${P2(ex, ey)} L${P2(ex + nx, ey + ny)} L${P2(cx + Math.cos(a) * 4 + nx, yb - 26 + Math.sin(a) * 4 + ny)}Z`, '#efe4c8', 0.9);
    }
    return wrap('rgMill', `<defs>${wood.def}</defs>${shadow(cx + 4, yb, w * 0.32, 3, 0.25)}${F(`M${P2(cx - 7, yb)} L${P2(cx - 5, yb - 22)} L${P2(cx + 5, yb - 22)} L${P2(cx + 7, yb)}Z`, wood.url, 1.1)}${F(`M${P2(cx - 7, yb - 22)} L${P2(cx, yb - 31)} L${P2(cx + 7, yb - 22)}Z`, '#9a3e2a', 1)}<rect x="${f1(cx - 1.6)}" y="${f1(yb - 7)}" width="3.2" height="7" fill="#2a2218"/>${sails}<circle cx="${f1(cx)}" cy="${f1(yb - 26)}" r="1.8" fill="#4a3322"/>`);
  };
  const api = { tree, grove, mountain, peak: peakSym, hill: hillIll, city, town: townSym, market, village, hamlet, castle, tower: towerSym, bridge, ship, serpent, elfCity, dwarfHold, orcCamp, crater, wreck, dragon, banner, lair, cave, ruin, stones, camp, mill, elfHome, fog };
  // je Zeichnung: Verlaufskennungen von vorn zählen (gleiche Zeichnung → gleicher SVG-Text) und Stil merken
  for (const k of Object.keys(api)) {
    const fn = api[k];
    api[k] = (...args) => {
      gid = 0;
      mode = args.find((a) => a && typeof a === 'object' && a.region)?.region || 'illustrated';
      return fn(...args);
    };
  }
  return api;
}
