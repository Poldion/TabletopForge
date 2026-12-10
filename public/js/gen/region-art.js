// Regionalkarte, Stil „Bemalt“: gemalte Symbole mit weichen Farbverläufen, Licht- und Schattenseite, kräftigen dunklen
// Konturen und kleinem Schlagschatten – Bäume einzeln (Nadel, Laub, kahl, verschneit), plastische Gebirge mit Grat,
// Schnee und Felsstruktur, Orte als farbige Bilder (Häuser mit Giebel, Fachwerk und Dächern in verschiedenen Rottönen,
// Burg mit vielen spitzen Türmen, Hafen mit Kai und Segelschiff), Elfenstadt mit großem Baum und Türmen, Zwergenstadt
// mit Toren im Fels, Orklager mit Zelten und Palisade, Leuchtturm, Krater, Wrack, Drache, Seeschlange und Spruchband.
// Alle Zeichnungen sind eigene SVG-Zeichnungen im Stil des Katalogs (svgF aus mb-assets.js).
import { RG_SIZE, fogEdge } from './region-util.js';
import { fineArt } from './region-art2.js';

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
  /** Weicher Schatten: Ellipse, die zum Rand hin ausläuft (unter Bergen, damit sie nicht auf einer Platte stehen). */
  const softShadow = (cx, cy, rx, ry, a = 0.2) => {
    const id = `g${gid++}`;
    return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#10140c" stop-opacity="${a}"/><stop offset=".6" stop-color="#10140c" stop-opacity="${f1(a * 0.6)}"/><stop offset="1" stop-color="#10140c" stop-opacity="0"/></radialGradient></defs><ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#${id})"/>`;
  };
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
  // Einheitliche Kontur wie gezeichnet: Pflanzen fast schwarzgrün, Schnee graublau; Strichstärke ~7 % der Baumhöhe
  const TINK = '#1e2216';
  const SINK = '#4a5866';
  const TW = 2.4;
  const CON = [
    { lit: '#b4b878', mid: '#808d52', dark: '#46502a' },
    { lit: '#aab070', mid: '#76854c', dark: '#404a26' },
    { lit: '#bcc082', mid: '#8a955a', dark: '#4c5630' },
  ];
  const LEAF = [
    { lit: '#8f8c4c', mid: '#5c5a2c', dark: '#38381a' },
    { lit: '#a8935a', mid: '#7a6a34', dark: '#48391a' },
    { lit: '#b38f56', mid: '#8a6d3a', dark: '#553e1d' },
    { lit: '#96a05a', mid: '#66743a', dark: '#3c4822' },
  ];
  /** Nadelbaum als Flamme: Tropfenform ~0,55 × so breit wie hoch, je Seite 3–4 Ausbuchtungen, runde Spitze, helle Tupfer. */
  const conifer = (r, x, yb, hh, pal = CON[0], ink = TINK) => {
    const top = yb - hh;
    const foot = yb - hh * 0.06;
    const half = hh * 0.275;
    const lean = (r() - 0.5) * hh * 0.05;
    const nb = 3 + (r() < 0.5 ? 1 : 0);
    // Umrisspunkte einer Seite: Spitze schmal, unten am breitesten, Ausbuchtungen als Bögen
    const side = (sg) => {
      let d = '';
      let prev = [x + lean + sg * hh * 0.04, top + hh * 0.06];
      for (let k = 1; k <= nb; k++) {
        const t = k / nb;
        const y = top + hh * (0.06 + t * 0.86);
        const wv = half * Math.min(1, 0.35 + t * 0.75) * (1 + (r() - 0.5) * 0.12);
        const p = [x + lean * (1 - t) + sg * wv, y];
        const mid = lerp(prev, p, 0.55);
        d += ` Q${P2(mid[0] + sg * hh * 0.1, mid[1] - hh * 0.02)} ${P2(p[0], p[1])}`;
        // kleine Einkerbung nach innen vor der nächsten Ausbuchtung
        if (k < nb) {
          const notch = [p[0] - sg * hh * 0.06, p[1] + hh * 0.015];
          d += ` L${P2(notch[0], notch[1])}`;
          prev = notch;
        } else prev = p;
      }
      return { d, end: prev };
    };
    const L1 = side(-1);
    const S0 = [x + lean - hh * 0.04, top + hh * 0.06];
    // rechte Seite: linke an der Achse gespiegelt und rückwärts nachgezogen, oben eine runde Spitze
    const d = `M${P2(S0[0], S0[1])}${L1.d} Q${P2(x, foot + hh * 0.04)} ${P2(2 * x - L1.end[0], L1.end[1])}${mirror(L1.d, x, S0)} Q${P2(x + lean, top - hh * 0.03)} ${P2(S0[0], S0[1])}Z`;
    const id = clipId();
    let dabs = '';
    for (let k = 0; k < 3; k++) dabs += `<circle cx="${f1(x - half * (0.15 + r() * 0.4))}" cy="${f1(top + hh * (0.3 + k * 0.2 + r() * 0.06))}" r="${f1(hh * 0.06)}" fill="${pal.lit}" opacity=".55"/>`;
    return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>${shadow(x + half * 0.9, yb - 1, half * 1.2, hh * 0.08, 0.3)}<path d="M${P2(x - 1.5, foot)} h3 v${f1(hh * 0.06 + 1)} h-3Z" fill="#4a3322"/><path d="${d}" fill="${pal.mid}"/><g clip-path="url(#${id})"><path d="M${P2(x + lean + 1, top)} Q${P2(x + half * 0.3, top + hh * 0.5)} ${P2(x + half * 0.15, yb)} L${P2(x + half * 2, yb)} L${P2(x + half * 2, top)}Z" fill="${pal.dark}" opacity=".7"/>${dabs}</g><path d="${d}" fill="none" stroke="${ink}" stroke-width="${f1(TW)}" stroke-linejoin="round"/>`;
  };
  /** Pfad einer linken Baumseite an der senkrechten Achse x spiegeln und umkehren (Q/L-Befehle mit absoluten Punkten). */
  const mirror = (d, x, start) => {
    const cmds = [];
    const re = /([QL])\s*([-\d.]+) ([-\d.]+)(?: ([-\d.]+) ([-\d.]+))?/g;
    let m;
    while ((m = re.exec(d))) cmds.push(m[1] === 'Q' ? { c: 'Q', p: [[+m[2], +m[3]], [+m[4], +m[5]]] } : { c: 'L', p: [[+m[2], +m[3]]] });
    // Endpunkte der Reihe nach, Start ist der Endpunkt des letzten Befehls
    const ends = cmds.map((q) => q.p[q.p.length - 1]);
    let out = '';
    for (let i = cmds.length - 1; i >= 0; i--) {
      const target = i > 0 ? ends[i - 1] : start;
      const q = cmds[i];
      const mx = (p) => P2(2 * x - p[0], p[1]);
      out += q.c === 'Q' ? ` Q${mx(q.p[0])} ${mx(target)}` : ` L${mx(target)}`;
    }
    return out;
  };
  /** Laubbaum als aufrechtes Ei (1 : 1,3) aus Blattbüscheln, so hoch wie ein Nadelbaum, Stamm kaum sichtbar. */
  const roundTree = (r, x, yb, rr, pal, ink = TINK) => {
    const ry = rr * 1.3;
    const cy = yb - ry - 2.5;
    const n = 9;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * 6.283 + (r() - 0.5) * 0.25;
      const k = 0.9 + r() * 0.12;
      // Ei: unten etwas breiter
      const ex = Math.sin(a) > 0 ? 1.05 : 0.92;
      pts.push([x + Math.cos(a) * rr * k * ex, cy + Math.sin(a) * ry * k]);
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
      const b = len * (0.22 + r() * 0.12);
      d += ` Q${P2(m[0] + (ox / ol) * b, m[1] + (oy / ol) * b)} ${P2(q[0], q[1])}`;
    }
    d += 'Z';
    const id = clipId();
    return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>${shadow(x + rr * 0.7, yb - 1, rr * 1.2, rr * 0.24, 0.3)}<path d="M${P2(x - 1.5, cy + ry * 0.8)} h3 v${f1(yb - cy - ry * 0.8)} h-3Z" fill="#4a3322"/><path d="${d}" fill="${pal.mid}"/><g clip-path="url(#${id})"><ellipse cx="${f1(x + rr * 0.45)}" cy="${f1(cy + ry * 0.55)}" rx="${f1(rr * 1.05)}" ry="${f1(ry * 0.7)}" fill="${pal.dark}" opacity=".72"/><circle cx="${f1(x - rr * 0.35)}" cy="${f1(cy - ry * 0.3)}" r="${f1(rr * 0.22)}" fill="${pal.lit}" opacity=".6"/><circle cx="${f1(x - rr * 0.05)}" cy="${f1(cy - ry * 0.05)}" r="${f1(rr * 0.16)}" fill="${pal.lit}" opacity=".5"/></g><path d="${d}" fill="none" stroke="${ink}" stroke-width="${f1(TW)}" stroke-linejoin="round"/>`;
  };
  /** Kahler Baum: knorriger, unsymmetrischer Stamm mit verzweigten Ästen. */
  const deadTree = (r, x, yb, hh) => {
    let d = '';
    const br = (x0, y0, a, len, depth) => {
      const bend = (r() - 0.5) * 0.5;
      const xm = x0 + Math.cos(a + bend) * len * 0.5;
      const ym = y0 + Math.sin(a + bend) * len * 0.5;
      const x1 = x0 + Math.cos(a) * len;
      const y1 = y0 + Math.sin(a) * len;
      d += `M${P2(x0, y0)} Q${P2(xm, ym)} ${P2(x1, y1)}`;
      if (depth > 0) {
        br(x1, y1, a - 0.35 - r() * 0.45, len * (0.5 + r() * 0.2), depth - 1);
        if (r() < 0.8) br(x1, y1, a + 0.3 + r() * 0.5, len * (0.45 + r() * 0.2), depth - 1);
      }
    };
    const lean = (r() - 0.5) * 0.3;
    const ty = yb - hh * (0.38 + r() * 0.1);
    br(x + lean * 6, ty, -Math.PI / 2 + lean, hh * 0.32, 2);
    br(x, ty + hh * 0.08, -Math.PI / 2 - 0.9 - r() * 0.3, hh * 0.24, 1);
    if (r() < 0.7) br(x, ty + hh * 0.14, -Math.PI / 2 + 0.8 + r() * 0.3, hh * 0.2, 1);
    const trunk = `M${P2(x - 3, yb)} Q${P2(x - 1, yb - hh * 0.2)} ${P2(x - 1.4 + lean * 6, ty)} L${P2(x + 1.4 + lean * 6, ty)} Q${P2(x + 1.2, yb - hh * 0.2)} ${P2(x + 3, yb)}Z`;
    return `${shadow(x + 5, yb - 1, 7, 2, 0.25)}${L(d, TINK, 3.4)}${L(d, '#7a6248', 1.3)}<path d="${trunk}" fill="#6a5440" stroke="${TINK}" stroke-width="${f1(TW * 0.8)}" stroke-linejoin="round"/>`;
  };
  /** Verschneite Tanne: Flammenform weiß mit blaugrauem Schatten, graublaue Kontur. */
  const snowFir = (r, x, yb, hh) => conifer(r, x, yb, hh, { lit: '#ffffff', mid: '#eef2f5', dark: '#b8c4ce' }, SINK).replace(/fill="#4a3322"/, 'fill="#5a4a3a"');
  /** Einzelbaum: v % 16 → 0–3 Nadel, 4–7 Laub (dunkeloliv/braun, 6 herbstlich), 8–11 kahl, 12–15 verschneit. */
  const tree = (v) => {
    const r = mulberry(v * 31 + 3);
    const [w, hh] = RG_SIZE.rgTree;
    const k = v % 16;
    let body;
    if (k < 4) body = conifer(r, w / 2, hh - 3, hh * (k % 2 ? 0.92 : 0.84), CON[k % 3]);
    else if (k < 8) body = roundTree(r, w / 2, hh - 3, w * 0.33, LEAF[k - 4]);
    else if (k < 12) body = deadTree(r, w / 2, hh - 3, hh * 0.88);
    else body = k % 2 ? snowFir(r, w / 2, hh - 3, hh * 0.88) : roundTree(r, w / 2, hh - 3, w * 0.32, { lit: '#ffffff', mid: '#eef2f5', dark: '#c3ced8' }, SINK);
    return wrap('rgTree', body, 0.5);
  };
  /** Wald im Stil „Bemalt“: dichte Gruppe einzelner, sich überdeckender Bäume. */
  const grove = (t, v, pine) => {
    const r = mulberry(v * 97 + (pine ? 5 : 1));
    const [w, hh] = RG_SIZE[t];
    const pts = [];
    for (let k = 0; k < 60 && pts.length < 12; k++) {
      const x = 12 + r() * (w - 24);
      const y = hh * 0.5 + r() * (hh * 0.47);
      if (pts.some((q) => Math.hypot(q[0] - x, (q[1] - y) * 1.6) < 13)) continue;
      pts.push([x, y]);
    }
    pts.sort((a, b) => a[1] - b[1]);
    let body = '';
    for (const [x, y] of pts) {
      const sc = 0.85 + r() * 0.25;
      if (pine || r() < 0.45) body += conifer(r, x, y, 34 * sc, CON[Math.floor(r() * 3)]);
      else body += roundTree(r, x, y, 10.5 * sc, LEAF[[0, 0, 0, 1, 1, 3, 3, 2][Math.floor(r() * 8)]]);
    }
    return wrap(t, body, 0.5);
  };

  // --- Gebirge ----------------------------------------------------------------------------------------------------------
  // Fels: Schnee lavendelgrau mit Petrol-Kontur; braun oben hellgrau-beige, Mitte oliv, Fuß grün; Kontur warm dunkel
  const ROCK = {
    snow: { lit: '#d3d5df', mid: '#9a9db0', shade: '#6e7189', line: '#1d4658', lw: 2.4, spot: '#ffffff', dark: '#7c7f94', top: '#f4f6f9' },
    brown: { lit: '#d2c6a6', mid: '#837c44', shade: '#57502e', line: '#2a1d12', lw: 2.2, spot: '#e8dec2', dark: '#55482e', top: '#e0d5b8', rust: '#b06a38', grass: '#5f7a34' },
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
  /** Gefüllter Strich mit veränderlicher Breite entlang der Punkte: hw(t) ist die halbe Breite bei t (0 … 1). */
  const tube = (pts, hw) => {
    const A = [];
    const B = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const k = hw(i / (pts.length - 1));
      A.push([pts[i][0] - ((b[1] - a[1]) / len) * k, pts[i][1] + ((b[0] - a[0]) / len) * k]);
      B.push([pts[i][0] + ((b[1] - a[1]) / len) * k, pts[i][1] - ((b[0] - a[0]) / len) * k]);
    }
    return `M${P2(A[0][0], A[0][1])}${curveSeg(A)}${curveSeg([A[A.length - 1], ...B.reverse()])}Z`;
  };
  /** Punkte auf einer kubischen Kurve p0 … p3. */
  const bez = (p0, p1, p2, p3, n = 12) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const c = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [c[0] * p0[0] + c[1] * p1[0] + c[2] * p2[0] + c[3] * p3[0], c[0] * p0[1] + c[1] * p1[1] + c[2] * p2[1] + c[3] * p3[1]];
  });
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
    const sw = W * (kind === 'snow' ? 0.06 + r() * 0.04 : 0.025 + r() * 0.025);
    const tl = [ax - sw, ay + H * 0.05];
    const tr = [ax + sw * 1.1, ay + H * 0.06];
    const sh = o.shoulder || 0;
    // Flanken: zwei bis drei große Bögen, eine Schulter
    // gewölbte Flanken (breiter Fuß, runde Schultern); mit Schulter: eine Stufe auf halber Höhe
    // braun: steiler, spitzer Gipfel und leicht eingezogene Flanken (Felsberg statt Kuppe)
    const steep = kind === 'snow' ? 0 : 1;
    const left = [[x0, by], [j(x0 + W * (0.06 + steep * 0.08)), j(by - H * (0.32 - steep * 0.14))], sh < 0 ? [j(x0 + W * 0.14), j(ay + H * 0.42)] : [j(x0 + W * (0.18 + steep * 0.1)), j(ay + H * (0.36 + steep * 0.08))], sh < 0 ? [j(x0 + W * 0.3), j(ay + H * 0.34)] : [j(ax - W * (0.13 - steep * 0.05)), j(ay + H * 0.12)], tl];
    const right = [tr, sh > 0 ? [j(ax + W * 0.16), j(ay + H * 0.28)] : [j(ax + W * (0.15 - steep * 0.05)), j(ay + H * 0.14)], sh > 0 ? [j(ax + W * 0.28), j(ay + H * 0.34)] : [j(x1 - W * (0.18 + steep * 0.1)), j(ay + H * (0.38 + steep * 0.08))], [j(x1 - W * (0.06 + steep * 0.08)), j(by - H * (0.3 - steep * 0.14))], [x1, by]];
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
      inner += `<path d="M${P2(x0, ay + H * 0.38)} Q${P2(ax, ay + H * 0.26)} ${P2(x1, ay + H * 0.38)} L${P2(x1, ay - 8)} L${P2(x0, ay - 8)}Z" fill="${gt.url}" opacity=".7"/>`;
      inner += `<rect x="${f1(x0 - 4)}" y="${f1(by - H * 0.42)}" width="${f1(W + 8)}" height="${f1(H * 0.44)}" fill="url(#${gg})"/>`;
      inner += mottle(id, [x0 - 4, ay - 4, W + 8, H + 8], pal.spot, 0.11, 0.6, Math.floor(r() * 90) + sd, 0.35);
    }
    // Schattenflanke rechts vom Hauptgrat als geschlossene Fläche
    inner += `<path d="M${P2(ridge[0][0], ridge[0][1])}${curveSeg(ridge)} L${P2(x1 + 10, by + 4)} L${P2(x1 + 10, ay - 10)} L${P2(ax, ay - 10)}Z" fill="${o.rust ? pal.rust || pal.shade : pal.shade}" opacity="${o.rust ? 0.8 : 0.7}"/>`;
    inner += mottle(id, [x0 - 4, ay - 4, W + 8, H + 8], pal.dark, 0.15, 0.64, Math.floor(r() * 90) + 7, 0.25);
    const lw = pal.lw;
    let ridges = `<path d="${taper(ridge.map((q) => [q[0], q[1]]), lw * 2.2)}" fill="${pal.line}"/>`;
    for (const sp of spurs) ridges += `<path d="${taper(sp, lw * 1.6)}" fill="${pal.line}"/>`;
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
    let body = softShadow(w * 0.58, by - 2, w * 0.46, 6, 0.22);
    if (l6 === 1) body += rockPeak(r, w * 0.42, w - 1, by - 10, w * 0.74, hh * 0.18, kind, 11);
    if (l6 === 3) body += rockPeak(r, 1, w * 0.6, by - 8, w * 0.26, hh * 0.2, kind, 23);
    body += rockPeak(r, 2, w - 2, by, w * (0.42 + r() * 0.12), 4 + r() * 6, kind, 37, { rust: kind === 'brown' && (l6 === 2 || l6 === 5), shoulder: l6 === 0 ? 1 : l6 === 4 ? -1 : 0 });
    return wrap('rgMountain', wobble(body, v + 1, 0.8));
  };
  const peakSym = (v) => {
    const r = mulberry(v * 77 + 9);
    const [w, hh] = RG_SIZE.rgPeak;
    const by = hh - 4;
    const body = `${softShadow(w * 0.57, by - 2, w * 0.46, 7, 0.22)}${rockPeak(r, w * 0.5, w - 1, by - 10, w * 0.78, hh * 0.2, 'snow', 5)}${rockPeak(r, 2, w - 6, by, w * 0.44, 3, 'snow', 29, { shoulder: 1 })}`;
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
    // schräg von oben: Giebelwand vorn, Längswand rechts (dunkler), Satteldach mit heller rechter und dunkler linker Fläche
    const BL = '#2a1d12';
    const d = w * 0.62;
    const dy = d * 0.42;
    const wall = stone ? '#a9a395' : '#b9ad98';
    const side = stone ? '#7c776c' : '#8f8574';
    const G = [x + w / 2, yb - h - roofH];
    const G2 = [G[0] + d, G[1] - dy];
    const A2 = [x, yb - h];
    const B2 = [x + w, yb - h];
    const rl = grad(tone(roofC, 1.15), tone(roofC, 0.8));
    const roofFar = poly([[A2[0] - 1, A2[1] + 0.6], G, G2, [A2[0] + d - 1, A2[1] - dy + 0.6]]);
    const sideP = poly([[x + w, yb], [x + w + d, yb - dy], [x + w + d, yb - h - dy], B2]);
    const front = poly([[x, yb], A2, G, B2, [x + w, yb]]);
    const roofNear = poly([G, G2, [B2[0] + d + 1, B2[1] - dy + 0.6], [B2[0] + 1, B2[1] + 0.6]]);
    let tiles = '';
    for (let k = 1; k < 4; k++) {
      const a = lerp(G, [B2[0] + 1, B2[1] + 0.6], k / 4);
      tiles += `M${P2(a[0], a[1])} l${f1(d)} ${f1(-dy)}`;
    }
    const beams = stone ? '' : L(`M${P2(x + w * 0.25, yb)} V${f1(yb - h)} M${P2(x + w * 0.75, yb)} V${f1(yb - h)} M${P2(x, yb - h * 0.5)} H${f1(x + w)} M${P2(x + w + d * 0.5, yb - dy * 0.5)} V${f1(yb - h - dy * 0.5)} M${P2(x + w, yb - h * 0.5)} L${P2(x + w + d, yb - h * 0.5 - dy)}`, '#3a2a1c', 0.55, ' opacity=".85"');
    const win = `<rect x="${f1(x + w * 0.35)}" y="${f1(yb - h * 0.46)}" width="${f1(w * 0.3)}" height="${f1(h * 0.46)}" fill="#3a2a1c"/><rect x="${f1(x + w * 0.4)}" y="${f1(yb - h - roofH * 0.45)}" width="${f1(w * 0.2)}" height="${f1(roofH * 0.25)}" fill="#3a2a1c"/><path d="M${P2(x + w + d * 0.18, yb - h * 0.62 - dy * 0.18)} l${f1(d * 0.18)} ${f1(-dy * 0.18)} v${f1(h * 0.24)} l${f1(-d * 0.18)} ${f1(dy * 0.18)}Z M${P2(x + w + d * 0.62, yb - h * 0.62 - dy * 0.62)} l${f1(d * 0.18)} ${f1(-dy * 0.18)} v${f1(h * 0.24)} l${f1(-d * 0.18)} ${f1(dy * 0.18)}Z" fill="#3a2a1c"/>`;
    return `<defs>${rl.def}</defs>${F(roofFar, tone(roofC, 0.6), 0.9, BL)}${F(sideP, side, 0.9, BL)}${F(front, wall, 0.9, BL)}${beams}${win}${F(roofNear, rl.url, 0.9, BL)}${L(tiles, tone(roofC, 0.55), 0.5, ' opacity=".7"')}`;
  };
  /** Turm aus Stein, schräg von oben (Vorder- und Seitenwand), mit Spitz- bzw. Pyramidendach; bell: Glockenstube. */
  const stoneTower = (x, yb, w, h, roofC, bell = false) => {
    const BL = '#2a1d12';
    const d = w * 0.55;
    const dy = d * 0.42;
    const gs = grad('#b6ae9e', '#8a8375', 'h');
    const rg = grad(tone(roofC, 1.2), tone(roofC, 0.65), 'h');
    const rh = w * 1.5;
    const apex = [x + (w + d) / 2, yb - h - dy / 2 - rh];
    let b = `<defs>${gs.def}${rg.def}</defs>${F(poly([[x + w, yb], [x + w + d, yb - dy], [x + w + d, yb - h - dy], [x + w, yb - h]]), '#6e685e', 0.9, BL)}${F(poly([[x, yb], [x, yb - h], [x + w, yb - h], [x + w, yb]]), gs.url, 0.9, BL)}`;
    b += `<rect x="${f1(x + w * 0.35)}" y="${f1(yb - h * (bell ? 0.88 : 0.6))}" width="${f1(w * 0.3)}" height="${f1(h * 0.18)}" rx="${f1(w * 0.12)}" fill="#2a1d12"/>`;
    b += F(poly([[x - 0.8, yb - h], apex, [x + w + 0.6, yb - h]]), rg.url, 0.9, BL) + F(poly([[x + w + 0.6, yb - h], apex, [x + w + d + 0.8, yb - h - dy]]), tone(roofC, 0.6), 0.9, BL);
    return b;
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
  /** Kleine Kogge am Kai (Hafen der Orte): dieselbe Zeichnung wie das Schiffssymbol, verkleinert; y = Unterkante. */
  const shipSmall = (x, y, s = 1) => `<g transform="translate(${f1(x - 40 * s * 0.47)} ${f1(y - 68 * s * 0.47)}) scale(${f1(s * 0.47)})">${cog()}</g>`;
  /** Ort: Häuser in Reihen (hinten höher), Kirchturm, Mauer; v & 1 Burg, v & 2 Hafen mit Kai und Schiff. */
  /**
   * Ort als Gruppe, schräg von oben: Häuser unregelmäßig um die Mitte (hinten zuerst), Bergfried (Stadt) oder
   * Glockenturm (Dorf); die Größe ergibt sich aus der Zahl der Häuser. v & 1: Burgtürme, v & 2: Hafen mit Kai und Schiff.
   */
  const town = (t, v, opts) => {
    const r = mulberry((v >> 2) * 59 + opts.seed);
    const [w, hh] = RG_SIZE[t];
    const yb = hh - 3;
    const hw = opts.hw;
    let body = shadow(w * 0.55, yb - hh * 0.1, w * 0.48, hh * 0.1, 0.25);
    if (v & 2) body += F(poly([[w * 0.02, yb + 1], [w * 0.3, yb - 2], [w * 0.34, yb + 1], [w * 0.06, yb + 3]]), '#a59c8c', 0.8, '#2a1d12');
    const items = [];
    const cx = w * 0.46;
    const cy = yb - hh * 0.3;
    if (opts.keep) items.push({ k: 'keep', x: cx - hw * 0.4, yb: cy - hh * 0.06, roof: ROOFS[Math.floor(r() * 4)] });
    if (opts.bell) items.push({ k: 'bell', x: cx - hw * 0.2, yb: cy - hh * 0.04, roof: r() < 0.5 ? '#6a4f7a' : '#8e3022' });
    for (let k = 0; k < opts.n; k++) {
      const a = (k / opts.n) * 6.283 + 0.4 + (r() - 0.5) * 0.5;
      const rad = 0.55 + r() * 0.45;
      const x = clampN(cx + Math.cos(a) * w * 0.34 * rad - hw / 2, 1, w - hw * 1.62 - 1);
      const y = clampN(cy + Math.sin(a) * hh * 0.26 * rad + hh * 0.06, hh * 0.5, yb);
      const roof = r() < 0.72 ? ROOFS[Math.floor(r() * 6)] : r() < 0.5 ? '#6a4f7a' : '#4f5e86';
      items.push({ k: 'house', x, yb: y, w: hw * (0.85 + r() * 0.3), h: hw * (0.55 + r() * 0.2), rh: hw * (0.5 + r() * 0.15), roof, stone: r() < 0.15 });
    }
    items.sort((a, b) => a.yb - b.yb);
    for (const it of items) {
      if (it.k === 'keep') body += keep(it.x, it.yb, hw * 0.95, hw * 1.7, it.roof);
      else if (it.k === 'bell') body += stoneTower(it.x, it.yb, hw * 0.6, hw * 1.45, it.roof, true);
      else body += house(r, it.x, it.yb, it.w, it.h, it.rh, it.roof, it.stone);
    }
    if (v & 1) {
      body += cone(w * 0.72, yb - hw * 0.4, hw * 0.7, hw * 1.6, hw * 1.1);
      body += cone(w * 0.84, yb - hw * 0.1, hw * 0.55, hw * 1.2, hw * 0.9);
    }
    if (v & 2) body += shipSmall(w * 0.14, yb + 2, opts.ship);
    return wrap(t, body);
  };
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  // feste Ortsstufen: Stadt = Bergfried und 8–9 Häuser, kleine Stadt = Bergfried und 6–7, Markt = Glockenturm und 5,
  // Dorf = Glockenturm und 4–6 Häuser, Weiler = 1–2 Häuser; keine Stadtmauer (die hat nur die Burg)
  const city = (v) => town('rgCity', v, { seed: 3, n: 9, hw: 15, keep: true, ship: 1 });
  const townSym = (v) => town('rgTown', v, { seed: 1, n: 6 + (v % 2), hw: 11, keep: !(v & 1), ship: 0.85 });
  const market = (v) => town('rgMarket', v, { seed: 5, n: 5, hw: 8.5, bell: true, ship: 0.7 });
  const village = (v) => town('rgVillage', v, { seed: 7, n: 4 + ((v >> 2) % 3), hw: 6.6, bell: true, ship: 0.55 });
  const hamlet = (v) => town('rgHamlet', v, { seed: 9, n: 1 + ((v >> 2) % 2), hw: 6.5, ship: 0.4 });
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
  /**
   * Kogge unter Segeln, schräg von vorn: lange Bordwand mit gebogenen Planken, schmale dunklere Bugseite, Achter- und
   * Vorderkastell, gebauchtes Rahsegel mit senkrechten roten Streifen, Wimpel, dunkle Wellenstriche.
   */
  const cog = () => {
    const [w, hh] = RG_SIZE.rgShip;
    const wl = hh - 12;
    const wood = grad('#8a6250', '#4e3226');
    const sail = grad('#f6eed6', '#d4c49e', 'h');
    let b = `<defs>${wood.def}${sail.def}</defs>${shadow(w * 0.5, wl + 3, w * 0.4, 4, 0.2)}`;
    // Rumpf: Bordwand (hell) und Bugseite (dunkel)
    const side = `M${P2(10, wl - 20)} Q${P2(38, wl - 11)} ${P2(66, wl - 19)} L${P2(62, wl - 5)} Q${P2(54, wl + 3)} ${P2(38, wl + 3)} Q${P2(20, wl + 3)} ${P2(14, wl - 6)}Z`;
    const bow = `M${P2(66, wl - 19)} L${P2(76, wl - 23)} Q${P2(75, wl - 6)} ${P2(62, wl + 1)} L${P2(62, wl - 5)}Z`;
    b += F(bow, '#47291c', 1.2) + F(side, wood.url, 1.2);
    b += L(`M${P2(12, wl - 14)} Q${P2(38, wl - 5)} ${P2(64, wl - 13)} M${P2(14, wl - 8)} Q${P2(38, wl + 0)} ${P2(62, wl - 7)} M${P2(68, wl - 17)} Q${P2(71, wl - 9)} ${P2(65, wl - 2)}`, '#3a2414', 0.8, ' opacity=".8"');
    // Kastelle mit Reling
    b += F(`M${P2(8, wl - 20)} L${P2(8, wl - 29)} L${P2(24, wl - 27)} L${P2(24, wl - 16)}Z`, '#96705a', 1);
    b += F(`M${P2(60, wl - 18)} L${P2(60, wl - 25)} L${P2(73, wl - 28)} L${P2(73, wl - 21)}Z`, '#96705a', 1);
    b += L(`M${P2(12, wl - 28.5)} v4 M${P2(16, wl - 28)} v4 M${P2(20, wl - 27.5)} v4 M${P2(64, wl - 25.5)} v4 M${P2(68, wl - 26.5)} v4`, '#4a3020', 0.8);
    // Mast, Rah, gebauchtes Segel mit Streifen
    b += L(`M${P2(40, wl - 13)} L${P2(40, 5)}`, INKD, 1.6);
    b += L(`M${P2(40, 6)} L${P2(9, wl - 28)} M${P2(40, 6)} L${P2(73, wl - 27)}`, INKD, 0.5, ' opacity=".8"');
    const sp = `M${P2(22, 12)} Q${P2(40, 8)} ${P2(58, 11)} Q${P2(64, 25)} ${P2(58, 40)} Q${P2(40, 44)} ${P2(22, 41)} Q${P2(27, 26)} ${P2(22, 12)}Z`;
    const id = clipId();
    b += `<defs><clipPath id="${id}"><path d="${sp}"/></clipPath></defs>${F(sp, sail.url, 1.2)}`;
    b += `<g clip-path="url(#${id})">${L(`M${P2(30.5, 8)} Q${P2(34, 26)} ${P2(30.5, 44)} M${P2(40.5, 7)} Q${P2(44.5, 26)} ${P2(40.5, 45)} M${P2(50.5, 8)} Q${P2(55.5, 26)} ${P2(50.5, 44)}`, '#bf6a5e', 3.6)}${L(`M${P2(50, 12)} Q${P2(56, 26)} ${P2(51, 41)}`, '#a89470', 1, ' opacity=".7"')}</g>`;
    b += L(`M${P2(20, 11)} Q${P2(40, 7)} ${P2(60, 10)}`, '#4a3020', 1.6);
    b += F(`M${P2(40, 5)} Q${P2(46, 2)} ${P2(52, 4)} Q${P2(47, 5)} ${P2(52, 8)} Q${P2(46, 7)} ${P2(40, 9)}Z`, '#b0402e', 0.8);
    // Bugwelle und Wellen
    b += L(`M${P2(60, wl + 2)} q8 -1 14 -6 M${P2(56, wl + 4)} q10 1 18 -3 M${P2(4, wl + 3)} q6 -3 12 0 t12 0 M${P2(w - 14, wl + 6)} q4 -2 8 0`, '#22303a', 1.1, ' opacity=".75"');
    return b;
  };
  const ship = () => wrap('rgShip', cog(), 0.5);
  /**
   * Seeschlange: drei Windungen mit Rückenstacheln (zum Kopf hin größer), Drachenkopf mit Hörnern, offenem Maul und
   * Nackenkamm, Schwanzflosse links; um jede Wasserstelle helle Wellenringe.
   */
  const serpent = () => {
    const [w, hh] = RG_SIZE.rgSeaMonster;
    const wl = hh - 16;
    const g = grad('#5a9486', '#1f4a48');
    const FIN = '#c4502a';
    let back = '';
    let front = '';
    const ring = (x, rx) => {
      back += `<ellipse cx="${f1(x)}" cy="${f1(wl + 1)}" rx="${f1(rx)}" ry="${f1(rx * 0.22)}" fill="none" stroke="#eef6f6" stroke-width="1.2" opacity=".6"/>`;
      front += L(`M${P2(x - rx, wl + 1)} A${P2(rx, rx * 0.22)} 0 0 0 ${P2(x + rx, wl + 1)} M${P2(x - rx - 5, wl + 3)} A${P2(rx + 5, rx * 0.3 + 1)} 0 0 0 ${P2(x + rx + 5, wl + 3)}`, '#eef6f6', 1.3, ' opacity=".85"');
    };
    let body = '';
    const spines = (pts, from, to, size) => {
      let d = '';
      for (let i = from; i < to; i += 2) {
        const a = pts[i - 1];
        const c = pts[i + 1];
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
        const nx = (c[1] - a[1]) / len;
        const ny = -(c[0] - a[0]) / len;
        const p = pts[i];
        d += `M${P2(p[0] - (c[0] - a[0]) / len * size * 0.5, p[1] - (c[1] - a[1]) / len * size * 0.5)} L${P2(p[0] + nx * size * 1.6 - (c[0] - a[0]) / len * size * 0.4, p[1] + ny * size * 1.6 - (c[1] - a[1]) / len * size * 0.4)} L${P2(p[0] + (c[0] - a[0]) / len * size * 0.5, p[1] + (c[1] - a[1]) / len * size * 0.5)}Z `;
      }
      return F(d, FIN, 0.8);
    };
    // drei Windungen
    for (const [x, r0, hw] of [[30, 9, 3.6], [58, 12, 4.4], [90, 14, 5]]) {
      ring(x - r0, 5);
      ring(x + r0, 5);
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI + (i / 14) * Math.PI;
        pts.push([x + Math.cos(a) * r0, wl + Math.sin(a) * r0 * 1.15]);
      }
      body += spines(pts, 3, 12, hw * 0.75);
      body += F(tube(pts, () => hw), g.url, 1.5);
      body += L(`M${P2(pts[3][0] + 2, pts[3][1] + 2)}${curveSeg(pts.slice(3, 12).map(([px, py]) => [px + (x - px) * 0.22, py + (wl - py) * 0.22]))}`, '#c8dcb4', 1.2, ' opacity=".55"');
    }
    // Schwanzflosse
    body += F(`M${P2(4, wl)} Q${P2(6, wl - 9)} ${P2(12, wl - 12)} L${P2(9, wl - 4)} L${P2(16, wl - 6)} Q${P2(12, wl - 1)} ${P2(12, wl)}Z`, g.url, 1.2);
    ring(9, 6);
    // Hals und Kopf
    const neck = bez([116, wl], [112, wl - 22], [118, wl - 36], [126, wl - 40], 14);
    ring(116, 8);
    body += spines(neck, 2, 12, 3.4);
    body += F(tube(neck, (t) => 6 - t * 1.8), g.url, 1.5);
    const hx = 126;
    const hy = wl - 40;
    body += F(`M${P2(hx - 6, hy - 5)} l-9 -6 l3 5 l-7 -1 l6 6 l-6 2 l9 1Z`, FIN, 0.8);
    body += F(`M${P2(hx - 4, hy - 4)} Q${P2(hx - 10, hy - 14)} ${P2(hx - 18, hy - 16)} Q${P2(hx - 11, hy - 10)} ${P2(hx - 1, hy - 1)}Z`, '#e8dcc0', 0.8);
    body += F(`M${P2(hx - 5, hy + 3)} Q${P2(hx - 2, hy - 7)} ${P2(hx + 4, hy - 7)} L${P2(hx + 17, hy - 4)} Q${P2(hx + 19, hy - 1)} ${P2(hx + 16, hy)} L${P2(hx + 4, hy + 1)} L${P2(hx + 14, hy + 5)} Q${P2(hx + 12, hy + 8)} ${P2(hx + 4, hy + 8)}Z`, g.url, 1.3);
    body += L(`M${P2(hx + 6, hy + 0.6)} l1.4 1.6 l1.4 -1.6 l1.4 1.6 l1.4 -1.6 M${P2(hx + 6, hy + 4.6)} l1.4 -1.4 l1.4 1.4 l1.4 -1.4`, '#f4f0e0', 0.6);
    body += `<circle cx="${f1(hx + 5)}" cy="${f1(hy - 3.6)}" r="1.4" fill="#f0d24a" stroke="${INKD}" stroke-width=".4"/>`;
    return wrap('rgSeaMonster', `<defs>${g.def}</defs>${back}${body}${front}`);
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
  /** Elfische Halle: schräg von oben, steiles petrolgrünes Dach, helle Wände, Spitzbogenfenster. */
  const elfHall2 = (r, x, yb, w, roofC = '#2f7a6e') => house(r, x, yb, w, w * 0.5, w * 0.85, roofC, false).replace(/#b9ad98/g, '#dfe2dc').replace(/#8f8574/g, '#aab3ae').replace(/#3a2a1c/g, '#4e6a70');
  /** Rundturm mit blauem Kegeldach (höchstens doppelt so hoch wie breit). */
  const elfRound = (x, yb, w, roofC = '#5a6ea8') => cone(x, yb, w, w * 0.9, w * 0.95, roofC, '#e6e9e4');
  /** Elfischer Bau: Gruppe aus 3–5 sich überdeckenden Bauten (Hallen mit steilen petrolgrünen Dächern, ein Rundturm mit
   * blauem Kegeldach, eine Kuppel), v % 4 wählt die Anordnung. */
  const elfHome = (v) => {
    const [w, hh] = RG_SIZE.rgElfHome;
    const r = mulberry(v * 13 + 3);
    const yb = hh - 4;
    const k = v % 4;
    let b = shadow(w * 0.52, yb - 1, w * 0.46, 4, 0.28);
    const parts = [
      [['hall', 0.08, -10, 18], ['round', 0.52, -12, 11], ['hall', 0.36, 0, 20], ['dome', 0.7, 0, 14]],
      [['round', 0.14, -11, 12], ['hall', 0.4, -9, 19], ['hall', 0.06, 0, 18], ['hall', 0.56, 1, 17]],
      [['dome', 0.1, -9, 15], ['hall', 0.42, -12, 20], ['round', 0.72, -6, 11], ['hall', 0.2, 1, 18], ['hall', 0.58, 2, 16]],
      [['hall', 0.18, -9, 20], ['round', 0.6, -7, 12], ['dome', 0.04, 0, 13], ['hall', 0.44, 1, 18]],
    ][k];
    for (const [kind, fx, dy, size] of parts) {
      const x = w * fx;
      const y = yb + dy;
      if (kind === 'hall') b += elfHall2(r, x, y, size * 0.62, r() < 0.75 ? '#2f7a6e' : '#3b6f8a');
      else if (kind === 'round') b += elfRound(x, y, size * 0.8);
      else b += elfDome(x, y, size * 0.85, size * 0.55, '#6f82b8');
    }
    return wrap('rgElfHome', b, 0.4);
  };
  /**
   * Elfenstadt: großer alter Baum – Krone als Schirm aus Blattbüscheln mit Kontur und dunkler Unterseite, kräftiger Stamm,
   * breit verzweigte Wurzeln, am Wurzelfuß ein Nebelring aus abgerissenen Wischstrichen (hintere Hälfte hinter dem Stamm,
   * vordere davor). v = 1: nur der Baum (Bauten stehen als eigene Symbole ringsum), sonst kleine Bautengruppen in den
   * unteren Ecken – nie innerhalb des 1,2-fachen Kronenradius.
   */
  const elfCity = (v) => {
    const [w, hh] = RG_SIZE.rgElfCity;
    const r = mulberry(41);
    const tx = w * 0.5;
    const foot = hh * 0.86;
    const crx = w * 0.45;
    const cry = crx / 2.2;
    const ccy = hh * 0.45;
    let body = `<ellipse cx="${f1(tx + 4)}" cy="${f1(foot + 2)}" rx="${f1(w * 0.26)}" ry="${f1(hh * 0.05)}" fill="#10140c" opacity=".3"/>`;
    // Nebelring, hintere Hälfte
    const wisp = (a0, a1, k) => {
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const a = a0 + ((a1 - a0) * i) / 6;
        pts.push([tx + Math.cos(a) * w * 0.33 * k * (1 + (r() - 0.5) * 0.06), foot - 6 + Math.sin(a) * hh * 0.09 * k * (1 + (r() - 0.5) * 0.1)]);
      }
      const d = `M${P2(pts[0][0], pts[0][1])}${curveSeg(pts)}`;
      const sw = 4 + r() * 4;
      return `<path d="${d}" fill="none" stroke="#e8f0f4" stroke-width="${f1(sw)}" stroke-linecap="round" opacity="${f1(0.6 + r() * 0.3)}" filter="url(#bl)"/>${r() < 0.6 ? `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${f1(sw * 0.3)}" stroke-linecap="round" opacity=".85"/>` : ''}`;
    };
    body += `<defs><filter id="bl" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="1.3"/></filter></defs>`;
    body += `<ellipse cx="${f1(tx)}" cy="${f1(foot - 6)}" rx="${f1(w * 0.32)}" ry="${f1(hh * 0.085)}" fill="#dfe9ee" opacity=".28"/>`;
    for (const [a0, a1, k] of [[3.15, 3.85, 1], [3.75, 4.6, 0.95], [4.7, 5.4, 1.03], [5.3, 6.2, 0.97], [3.5, 4.2, 1.08], [4.9, 5.7, 1.1]]) body += wisp(a0, a1, k);
    // Wurzeln: breit verzweigt bis in den Ring, am Stamm dick, zur Spitze dünn auslaufend
    const root = (pts, w0) => tube(pts, (t) => (w0 * (1 - t) ** 1.2) / 2 + 0.4);
    const gT = grad('#8a6a44', '#4a321c', 'h');
    const gR = grad('#7e6040', '#4e3620', 'h');
    let roots = '';
    for (const [dir, len, drop, wig] of [[-1, 0.32, 10, 0.5], [-1, 0.22, 17, -0.4], [-0.6, 0.13, 22, 0.6], [1, 0.3, 9, -0.5], [1, 0.2, 16, 0.4], [0.55, 0.12, 22, -0.6], [-0.1, 0.05, 18, 0.3]]) {
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        pts.push([tx + dir * (5 + w * len * t ** 0.85) + Math.sin(t * Math.PI * 2.2) * wig * 3, foot - 12 + drop * t ** 1.15]);
      }
      roots += F(root(pts, Math.abs(dir) < 0.2 ? 9 : 11), gR.url, 1.6, TINK);
    }
    body += `<defs>${gT.def}${gR.def}</defs>${roots}`;
    // Stamm mit zwei Hauptästen in die Krone
    body += F(`M${P2(tx - 15, foot - 6)} Q${P2(tx - 6, foot - 18)} ${P2(tx - 8, ccy + cry * 0.7)} L${P2(tx - 18, ccy + cry * 0.25)} L${P2(tx - 12, ccy + cry * 0.15)} L${P2(tx - 1, ccy + cry * 0.55)} L${P2(tx + 2, ccy + cry * 0.55)} L${P2(tx + 13, ccy + cry * 0.1)} L${P2(tx + 19, ccy + cry * 0.25)} L${P2(tx + 6, ccy + cry * 0.75)} Q${P2(tx + 6, foot - 18)} ${P2(tx + 15, foot - 6)}Z`, gT.url, 1.8, TINK);
    body += L(`M${P2(tx - 3, foot - 14)} q2 -10 0 -20 M${P2(tx + 3, foot - 18)} q-1 -8 1 -14`, '#3a2616', 1, ' opacity=".7"');
    // Krone: Schirm aus vielen Blattbüscheln in drei Reihen (hinten zuerst), jedes Büschel mit Kontur, dunkler Unterseite,
    // mittlerem Ton und hellem Fleck oben links; die Ränder gewellt wie Laub, darüber feine dunkle Sprenkel.
    const blob = (cx, cy, rx, ry, n) => {
      const pts = [];
      const a0 = r() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        const k = 0.86 + r() * 0.12;
        pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, a]);
      }
      let d = `M${P2(pts[0][0], pts[0][1])}`;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % n];
        const am = p[2] + Math.PI / n;
        d += ` Q${P2(cx + Math.cos(am) * rx * 1.2, cy + Math.sin(am) * ry * 1.2)} ${P2(q[0], q[1])}`;
      }
      return `${d}Z`;
    };
    const clusters = [];
    const rows = [[-0.72, 7, 0.66, 0.16], [-0.22, 8, 0.88, 0.17], [0.3, 9, 1, 0.165]];
    for (const [ry0, n, spread, rad] of rows) {
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        const u = (t - 0.5) * 2;
        const x = tx + u * crx * spread * 0.86 + (r() - 0.5) * 5;
        // Schirm: außen tiefer hängend
        const y = ccy + cry * (ry0 + u * u * 0.4) + (r() - 0.5) * 3;
        const rr = crx * rad * (0.82 + r() * 0.45);
        clusters.push([x, y, rr]);
      }
    }
    const id = clipId();
    const shapes = clusters.map(([x, y, rr]) => blob(x, y, rr, rr * 0.78, 9));
    let crown = '';
    clusters.forEach(([x, y, rr], i) => {
      const d = shapes[i];
      crown += F(d, '#5a4e1a', 2, '#2a2410');
      crown += `<path d="${blob(x - rr * 0.08, y - rr * 0.14, rr * 0.84, rr * 0.62, 8)}" fill="#96862e"/>`;
      crown += `<path d="${blob(x - rr * 0.22, y - rr * 0.3, rr * 0.46, rr * 0.3, 7)}" fill="#c0aa48" opacity=".85"/>`;
      crown += L(`M${P2(x - rr * 0.55, y + rr * 0.05)} q${f1(rr * 0.25)} ${f1(-rr * 0.3)} ${f1(rr * 0.5)} 0 M${P2(x + rr * 0.05, y + rr * 0.2)} q${f1(rr * 0.22)} ${f1(-rr * 0.26)} ${f1(rr * 0.44)} 0`, '#4a441a', 1.1, ' opacity=".7"');
    });
    body += `<defs><clipPath id="${id}">${shapes.map((d) => `<path d="${d}"/>`).join('')}</clipPath></defs>${crown}`;
    body += mottle(id, [tx - crx * 1.3, ccy - cry * 1.6, crx * 2.6, cry * 3.4], '#2e2c10', 0.22, 0.6, 17, 0.45);
    body += mottle(id, [tx - crx * 1.3, ccy - cry * 1.6, crx * 2.6, cry * 3.4], '#d8cc78', 0.18, 0.66, 29, 0.35);
    // Nebelring, vordere Hälfte (vor Stamm und Wurzeln)
    for (const [a0, a1, k] of [[0.0, 0.75, 1], [0.95, 1.6, 0.97], [1.7, 2.5, 1.02], [2.6, 3.2, 0.98], [0.4, 1.2, 1.08], [1.9, 2.7, 1.1]]) body += wisp(a0, a1, k);
    if (v !== 1) {
      // kleine Bautengruppen in den unteren Ecken
      body += elfRound(w * 0.02, hh - 6, 10) + elfHall2(r, w * 0.1, hh - 2, 12);
      body += elfHall2(r, w * 0.8, hh - 4, 12) + elfRound(w * 0.9, hh - 1, 9);
    }
    return wrap('rgElfCity', body, 0.4);
  };
  /** Zwergenstadt: Feste in den braunen Fels gehauen – großes Portal mit gestuftem Rahmen, zwei Pfeiler mit Goldkappe,
   * Seitentürme, kleinere Tore weiter oben, Treppe davor; schräg von oben gesehen (Seitenflächen dunkler). */
  const dwarfHold = () => {
    const [w, hh] = RG_SIZE.rgDwarfHold;
    const r = mulberry(23);
    const LN = '#2a1d12';
    let body = shadow(w * 0.55, hh - 6, w * 0.47, 6, 0.28);
    body += rockPeak(r, w * 0.04, w * 0.96, hh - 4, w * 0.5, hh * 0.04, 'stone', 15, { shoulder: -1 });
    const stone = (a, b) => grad(a, b, 'h');
    // Pfeiler mit Seitenfläche und Goldkappe
    const pillar = (x, yb, pw, ph) => {
      const g = stone('#9a948a', '#5e5850');
      return `<defs>${g.def}</defs>${F(poly([[x + pw, yb], [x + pw + pw * 0.45, yb - pw * 0.25], [x + pw + pw * 0.45, yb - ph - pw * 0.25], [x + pw, yb - ph]]), '#46413a', 0.8, LN)}${F(poly([[x, yb], [x, yb - ph], [x + pw, yb - ph], [x + pw, yb]]), g.url, 0.9, LN)}${F(poly([[x - 0.8, yb - ph], [x + pw / 2, yb - ph - pw * 0.9], [x + pw + 0.8, yb - ph], [x + pw * 1.45, yb - ph - pw * 0.25]]), '#d49a2a', 0.7, LN)}`;
    };
    // Portal: gestufter Rahmen (drei Bögen), dunkler Durchgang
    const portal = (cx, yb, pw, ph) => {
      let b = '';
      const steps = [['#8d877d', 1], ['#6c665d', 0.8], ['#4c463f', 0.62]];
      for (const [col, k] of steps) b += F(`M${P2(cx - pw * k / 2, yb)} v${f1(-ph * k * 0.62)} q${f1(pw * k / 2)} ${f1(-ph * k * 0.5)} ${f1(pw * k)} 0 v${f1(ph * k * 0.62)}Z`, col, 0.8, LN);
      b += `<path d="M${P2(cx - pw * 0.22, yb)} v${f1(-ph * 0.36)} q${f1(pw * 0.22)} ${f1(-ph * 0.3)} ${f1(pw * 0.44)} 0 v${f1(ph * 0.36)}Z" fill="#120d09" stroke="#d49a2a" stroke-width=".8"/>`;
      return b;
    };
    // obere Tore klein
    body += portal(w * 0.38, hh * 0.62, 13, 20) + pillar(w * 0.38 - 10, hh * 0.62, 3.2, 16) + pillar(w * 0.38 + 7, hh * 0.62, 3.2, 16);
    body += portal(w * 0.64, hh * 0.52, 11, 17) + pillar(w * 0.64 - 9, hh * 0.52, 3, 14) + pillar(w * 0.64 + 6, hh * 0.52, 3, 14);
    // Treppe
    for (let k = 0; k < 3; k++) body += F(poly([[w * (0.4 - k * 0.02), hh - 2 - k * 2.6], [w * (0.68 + k * 0.02), hh - 2 - k * 2.6], [w * (0.66 + k * 0.02), hh - 4.6 - k * 2.6], [w * (0.42 - k * 0.02), hh - 4.6 - k * 2.6]]), k % 2 ? '#a39d93' : '#8f897f', 0.6, LN);
    // Haupttor mit Seitentürmen
    body += pillar(w * 0.3, hh - 9, 6, 30) + pillar(w * 0.72, hh - 9, 6, 30);
    body += portal(w * 0.54, hh - 9, 30, 44);
    body += pillar(w * 0.43, hh - 9, 4.4, 26) + pillar(w * 0.6, hh - 9, 4.4, 26);
    void r;
    return wrap('rgDwarfHold', wobble(body, 5, 0.9), 0.5);
  };
  /**
   * Orklager: Kuppelhütten aus Fell (kurze Strichlagen) mit großen gebogenen Hauern, in der Mitte ein hohes Zelt aus
   * Häuten, ringsum ein Zaun aus angespitzten Pfählen und Knochenspitzen, Schädelpfahl mit Banner, Feuer.
   */
  const orcCamp = () => {
    const [w, hh] = RG_SIZE.rgOrcCamp;
    const r = mulberry(31);
    const BONE = '#ece2c8';
    let body = `<ellipse cx="${w / 2}" cy="${hh * 0.62}" rx="${f1(w * 0.46)}" ry="${f1(hh * 0.32)}" fill="#7a4a30" opacity=".35"/>`;
    const tusk = (x0, y0, x1, y1, bend, wd) => {
      const pts = bez([x0, y0], [x0 + bend, y0 - (y0 - y1) * 0.5], [x1 + bend * 0.6, y1 + 2], [x1, y1], 8);
      return F(tube(pts, (t) => wd * (1 - t) + 0.2), BONE, 0.8);
    };
    const fur = (x, yb, s, rows) => {
      let d = '';
      for (let k = 0; k < rows; k++) {
        const y = yb - (3 + k * 4) * s;
        const half = 12 * s * Math.sqrt(Math.max(0.05, 1 - (k * 4 + 3) / (17 + rows)));
        for (let xx = x - half + 2; xx < x + half - 2; xx += 3.2 * s) d += `M${P2(xx + (r() - 0.5), y)} l${f1(1.2 * s)} ${f1(-2.4 * s)} l${f1(1.2 * s)} ${f1(2.4 * s)}`;
      }
      return d;
    };
    const hut = (x, yb, s, c) => {
      const g = grad(tone(c, 1.25), tone(c, 0.6));
      const d = `M${P2(x - 14 * s, yb)} Q${P2(x - 15 * s, yb - 13 * s)} ${P2(x - 1 * s, yb - 17 * s)} Q${P2(x + 15 * s, yb - 14 * s)} ${P2(x + 14 * s, yb)} Q${P2(x, yb + 3 * s)} ${P2(x - 14 * s, yb)}Z`;
      let t = `<defs>${g.def}</defs>${shadow(x + 5 * s, yb + 1, 15 * s, 2.6 * s, 0.3)}`;
      t += tusk(x - 3 * s, yb - 15 * s, x - 9 * s, yb - 27 * s, -3 * s, 1.6 * s) + tusk(x + 3 * s, yb - 15 * s, x + 9 * s, yb - 26 * s, 3 * s, 1.6 * s);
      t += F(d, g.url, 1.3);
      t += L(fur(x, yb, s, 3), tone(c, 0.5), 0.7, ' opacity=".8"');
      t += `<path d="M${P2(x - 4 * s, yb)} q${f1(4 * s)} ${f1(-11 * s)} ${f1(8 * s)} 0Z" fill="#1e1510"/>`;
      t += tusk(x - 10 * s, yb - 2, x - 18 * s, yb - 13 * s, -4 * s, 2 * s) + tusk(x + 10 * s, yb - 2, x + 18 * s, yb - 12 * s, 4 * s, 2 * s);
      return t;
    };
    const tall = (x, yb, s, c) => {
      const g = grad(tone(c, 1.2), tone(c, 0.62), 'h');
      const d = `M${P2(x - 11 * s, yb)} Q${P2(x - 6 * s, yb - 14 * s)} ${P2(x, yb - 30 * s)} Q${P2(x + 6 * s, yb - 14 * s)} ${P2(x + 11 * s, yb)} Q${P2(x, yb + 3 * s)} ${P2(x - 11 * s, yb)}Z`;
      let t = `<defs>${g.def}</defs>${shadow(x + 5 * s, yb + 1, 12 * s, 2.4 * s, 0.3)}`;
      t += L(`M${P2(x - 1, yb - 29 * s)} l${f1(-5 * s)} ${f1(-7 * s)} M${P2(x + 1, yb - 29 * s)} l${f1(5 * s)} ${f1(-7 * s)}`, INKD, 2.2) + L(`M${P2(x - 1, yb - 29 * s)} l${f1(-5 * s)} ${f1(-7 * s)} M${P2(x + 1, yb - 29 * s)} l${f1(5 * s)} ${f1(-7 * s)}`, '#8a6440', 1.2);
      t += F(d, g.url, 1.3);
      t += L(`M${P2(x - 5 * s, yb - 14 * s)} q${f1(5 * s)} ${f1(2 * s)} ${f1(10 * s)} 0 M${P2(x - 8 * s, yb - 6 * s)} q${f1(8 * s)} ${f1(2 * s)} ${f1(16 * s)} 0 M${P2(x, yb - 28 * s)} L${P2(x + 1, yb)}`, tone(c, 0.5), 0.8, ' stroke-dasharray="2 1.4"');
      t += `<path d="M${P2(x - 3 * s, yb)} L${P2(x, yb - 9 * s)} L${P2(x + 3 * s, yb)}Z" fill="#1e1510"/>`;
      return t;
    };
    body += tall(w * 0.5, hh * 0.5, 1.15, '#7e8a3e');
    body += hut(w * 0.27, hh * 0.62, 1, '#8a4e2e') + hut(w * 0.74, hh * 0.6, 1.05, '#7a5a34');
    // Zaun: angespitzte Pfähle, dazwischen nach außen geneigte Knochenspitzen
    let pal = '';
    for (let k = 0; k <= 20; k++) {
      const a = Math.PI * (0.1 + (k / 20) * 0.8);
      const x = w / 2 - Math.cos(a) * w * 0.45;
      const y = hh * 0.6 + Math.sin(a) * hh * 0.33;
      const ph = 7 + r() * 3;
      if (k % 3 === 1) {
        const lean = -Math.cos(a) * 4;
        pal += tusk(x, y, x + lean, y - ph - 3, lean * 0.6, 1.5);
      } else pal += F(`M${P2(x - 1.6, y)} v${f1(-ph)} l1.6 -3.4 l1.6 3.4 v${f1(ph)}Z`, k % 2 ? '#8a6440' : '#7a5636', 0.7);
    }
    body += pal;
    body += L(`M${P2(w * 0.86, hh * 0.86)} v-26`, INKD, 1.4) + `<circle cx="${f1(w * 0.86)}" cy="${f1(hh * 0.86 - 27)}" r="2.6" fill="${BONE}" stroke="${INKD}" stroke-width=".7"/>${F(`M${P2(w * 0.86, hh * 0.86 - 23)} l9 1 l-3 3 l3 3 l-9 0Z`, '#a8301e', 0.6)}`;
    body += `<circle cx="${f1(w * 0.48)}" cy="${f1(hh * 0.74)}" r="5" fill="#f0a040" opacity=".35"/><circle cx="${f1(w * 0.48)}" cy="${f1(hh * 0.74)}" r="2.4" fill="#e8822a"/>`;
    return wrap('rgOrcCamp', body, 0.5);
  };
  /**
   * Krater: gezackter, aufgeworfener Felsrand (oben hell, unten dunkler) mit Rissen quer über den Rand, im Loch die
   * hintere Innenwand oben hell und unten dunkel mit senkrechten Kanten; ringsum Splitter und Brocken, nach vorn weiter.
   */
  const crater = () => {
    const [w, hh] = RG_SIZE.rgCrater;
    const r = mulberry(5);
    const cx = w / 2;
    const cy = hh * 0.48;
    const ring = (rx, ry, n, jit, oy = 0) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const k = 1 + (r() - 0.5) * jit;
      return [cx + Math.cos(a) * rx * k, cy + oy + Math.sin(a) * ry * k];
    });
    const outer = ring(w * 0.36, hh * 0.3, 28, 0.16);
    const pit = ring(w * 0.2, hh * 0.15, 20, 0.18, 1.5);
    const g = grad('#c99a68', '#6a4628');
    const gw = grad('#c4a078', '#2e2014');
    let spl = '';
    let chips = '';
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2 + (r() - 0.5) * 0.2;
      const down = Math.max(0, Math.sin(a));
      const len = 3 + r() * 4 + down * 9;
      const x0 = cx + Math.cos(a) * w * 0.34;
      const y0 = cy + Math.sin(a) * hh * 0.28;
      const x1 = x0 + Math.cos(a) * len;
      const y1 = y0 + Math.sin(a) * len * 0.62;
      spl += `M${P2(x0 - Math.sin(a) * 1.4, y0 + Math.cos(a) * 0.9)} L${P2(x1, y1)} L${P2(x0 + Math.sin(a) * 1.4, y0 - Math.cos(a) * 0.9)}Z `;
      if (k % 2 === 0) {
        const d = 1.08 + r() * 0.35 + down * 0.25;
        const px = cx + Math.cos(a + 0.12) * w * 0.36 * d;
        const py = cy + Math.sin(a + 0.12) * hh * 0.3 * d;
        const q = 0.8 + r() * 1.2;
        chips += F(poly([[px - q, py], [px - q * 0.3, py - q * 0.9], [px + q, py - q * 0.4], [px + q * 0.6, py + q * 0.6]]), '#c8beac', 0.5);
      }
    }
    let cracks = '';
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + r() * 0.3;
      const p0 = [cx + Math.cos(a) * w * 0.205, cy + 1.5 + Math.sin(a) * hh * 0.155];
      const p1 = [cx + Math.cos(a) * w * 0.35, cy + Math.sin(a) * hh * 0.29];
      cracks += `M${P2(p0[0], p0[1])}${jag(p0, p1, 3, 1.2, r).map(([x, y]) => ` L${P2(x, y)}`).join('')} L${P2(p1[0], p1[1])}`;
    }
    const id = clipId();
    const pitTop = cy + 1.5 - hh * 0.17;
    let facets = '';
    for (let k = 0; k < 7; k++) {
      const x = cx - w * 0.17 + (k / 6) * w * 0.34 + (r() - 0.5) * 2;
      facets += `M${P2(x, pitTop + 1 + r() * 2)} l${f1((r() - 0.5) * 1.5)} ${f1(4 + r() * 4)}`;
    }
    let b = `<defs>${g.def}${gw.def}<clipPath id="${id}"><path d="${poly(pit)}"/></clipPath></defs>`;
    b += shadow(w * 0.55, cy + hh * 0.2, w * 0.42, hh * 0.18, 0.2);
    b += F(spl, '#d8ccb0', 0.5);
    b += F(poly(outer), g.url, 1.4);
    b += L(cracks, '#3a2616', 0.8, ' opacity=".8"');
    b += L(`M${P2(cx - w * 0.3, cy - hh * 0.06)} Q${P2(cx - w * 0.18, cy - hh * 0.27)} ${P2(cx + w * 0.08, cy - hh * 0.27)}`, '#ecd4a8', 1.6, ' opacity=".75"');
    b += `<path d="${poly(pit)}" fill="#1a120c"/><g clip-path="url(#${id})"><rect x="0" y="${f1(pitTop)}" width="${w}" height="${f1(hh * 0.19)}" fill="${gw.url}"/>${L(facets, '#3a2616', 0.8)}</g>`;
    b += `<path d="${poly(pit)}" fill="none" stroke="${INKD}" stroke-width="1.2" stroke-linejoin="round"/>`;
    b += L(`M${P2(cx - w * 0.17, cy + hh * 0.11)} Q${P2(cx, cy + hh * 0.2)} ${P2(cx + w * 0.17, cy + hh * 0.11)}`, '#e0c294', 1.1, ' opacity=".8"');
    b += chips;
    return wrap('rgCrater', b, 0.6);
  };
  /**
   * Drei Wracks: ein gekenterter Rumpf mit Spanten und schiefem Mast, ein steil aufragender Bug mit zerfetztem Segel,
   * ein Heck auf Felsen mit Maststumpf; Treibgut und Wellenringe.
   */
  const wreck = () => {
    const [w, hh] = RG_SIZE.rgWreck;
    const r = mulberry(19);
    const hull = grad('#9a7048', '#4a3020');
    const SAIL = '#e9e0c8';
    const rock = (x, y, s) => F(`M${P2(x - 6 * s, y)} Q${P2(x - 5 * s, y - 5 * s)} ${P2(x - 1 * s, y - 5.5 * s)} Q${P2(x + 5 * s, y - 4 * s)} ${P2(x + 6 * s, y)}Z`, '#a39d92', 0.8) + L(`M${P2(x - 1 * s, y - 5 * s)} l${f1(2 * s)} ${f1(4 * s)}`, '#6e685f', 0.6);
    const waves = (x, y, rx) => L(`M${P2(x - rx, y)} A${P2(rx, rx * 0.25)} 0 0 0 ${P2(x + rx, y)} M${P2(x - rx - 4, y + 2)} A${P2(rx + 4, rx * 0.3 + 1)} 0 0 0 ${P2(x + rx + 4, y + 2)}`, '#eef6f6', 1.2, ' opacity=".85"');
    const tatters = (x0, y0, x1, y1, drop) => {
      const pts = [[x0, y0], [x1, y1]];
      const n = 5;
      for (let k = n; k >= 0; k--) pts.push([x0 + ((x1 - x0) * k) / n + (r() - 0.5) * 2, y0 + ((y1 - y0) * k) / n + drop * (0.55 + r() * 0.45)]);
      return F(poly(pts), SAIL, 0.8);
    };
    let b = `<defs>${hull.def}</defs>`;
    // 1: gekenterter Rumpf links
    {
      const x = 18;
      const y = 40;
      b += waves(x, y + 1, 13);
      b += F(`M${P2(x - 13, y - 5)} Q${P2(x - 8, y + 4)} ${P2(x + 10, y + 1)} L${P2(x + 13, y - 6)} L${P2(x + 8, y - 4)} L${P2(x + 5, y - 9)} L${P2(x, y - 5)} L${P2(x - 4, y - 10)} L${P2(x - 8, y - 5)}Z`, hull.url, 1);
      b += L(`M${P2(x - 10, y - 2)} Q${P2(x, y + 2)} ${P2(x + 11, y - 2)} M${P2(x - 3, y - 6)} q1 -4 -1 -7 M${P2(x + 2, y - 5)} q1 -5 -1 -8 M${P2(x + 6, y - 5)} q1 -4 0 -6`, '#3a2616', 0.9);
      b += L(`M${P2(x + 1, y - 5)} L${P2(x + 14, y - 24)}`, INKD, 1.3) + L(`M${P2(x + 5, y - 13)} L${P2(x + 16, y - 15)}`, INKD, 0.8);
      b += tatters(x + 6, y - 12, x + 15, y - 14, 6);
      b += rock(x + 12, y + 2, 0.9);
    }
    // 2: steil aufragender Bug vorn in der Mitte
    {
      const x = 48;
      const y = hh - 7;
      b += waves(x, y + 1, 11);
      b += F(`M${P2(x - 9, y)} L${P2(x - 7, y - 9)} Q${P2(x - 2, y - 18)} ${P2(x + 5, y - 24)} L${P2(x + 7, y - 14)} Q${P2(x + 8, y - 6)} ${P2(x + 7, y)}Z`, hull.url, 1);
      b += F(`M${P2(x + 5, y - 24)} L${P2(x + 9, y - 22)} Q${P2(x + 10, y - 10)} ${P2(x + 9, y)} L${P2(x + 7, y)} Q${P2(x + 8, y - 6)} ${P2(x + 7, y - 14)}Z`, '#5e3c22', 0.9);
      b += L(`M${P2(x - 7, y - 4)} Q${P2(x, y - 12)} ${P2(x + 6, y - 20)} M${P2(x - 4, y - 1)} Q${P2(x + 2, y - 8)} ${P2(x + 7, y - 12)}`, '#3a2616', 0.8);
      b += L(`M${P2(x + 6, y - 23)} L${P2(x + 13, y - 31)}`, INKD, 1.1);
      b += L(`M${P2(x - 2, y - 12)} L${P2(x - 13, y - 33)}`, INKD, 1.3) + L(`M${P2(x - 14, y - 27)} L${P2(x - 4, y - 31)} M${P2(x - 11, y - 20)} L${P2(x - 3, y - 23)}`, INKD, 0.8);
      b += tatters(x - 13, y - 27, x - 4, y - 31, 5) + tatters(x - 11, y - 20, x - 3, y - 23, 4);
    }
    // 3: Heck auf Felsen rechts
    {
      const x = 74;
      const y = 38;
      b += waves(x, y + 2, 14);
      b += rock(x - 7, y + 3, 1.2) + rock(x + 8, y + 3, 1);
      b += F(`M${P2(x - 8, y)} L${P2(x - 9, y - 13)} L${P2(x + 1, y - 15)} L${P2(x + 9, y - 11)} L${P2(x + 10, y - 2)} L${P2(x + 4, y - 5)} L${P2(x, y + 1)}Z`, hull.url, 1);
      b += F(`M${P2(x - 9, y - 13)} L${P2(x - 10, y - 17)} L${P2(x + 1, y - 19)} L${P2(x + 1, y - 15)}Z`, '#b08458', 0.8);
      b += `<rect x="${f1(x - 6)}" y="${f1(y - 11)}" width="2" height="2.4" fill="#2a1d12"/><rect x="${f1(x - 2)}" y="${f1(y - 12)}" width="2" height="2.4" fill="#2a1d12"/>`;
      b += L(`M${P2(x + 3, y - 12)} L${P2(x + 4, y - 22)} l1.5 -1 l-0.5 3`, INKD, 1.2);
    }
    // Treibgut
    b += F(`M${P2(33, 48)} l7 -2 l0.6 1.6 l-7 2Z M${P2(62, 50)} l6 1 l-0.3 1.6 l-6 -1Z`, '#7a5434', 0.6);
    return wrap('rgWreck', b, 0.5);
  };
  /**
   * Drache im Flug, schräg von vorn: Leib in S-Form (Hals, Brust, Schwanz mit eingerollter Spitze), Rückenzacken, Kopf mit
   * Hörnern; Schwingen mit Arm- und Fingerknochen und zwischen den Fingern eingebuchteter Haut; rot, karminrot schattiert.
   */
  const dragon = () => {
    const [w, hh] = RG_SIZE.rgDragon;
    const gB = grad('#dc5c3e', '#8a1e2a');
    const gN = grad('#e4724e', '#a02a2e');
    const gF = grad('#b84a3a', '#6e1a22');
    const BONE = '#5a1418';
    const wing = (sh, wr, tips, back, gurl) => {
      const pts = [sh, wr, tips[0]];
      let d = `M${P2(sh[0], sh[1])} L${P2(wr[0], wr[1])} L${P2(tips[0][0], tips[0][1])}`;
      const all = [...tips, back];
      for (let i = 1; i < all.length; i++) {
        const p = all[i - 1];
        const q = all[i];
        const m = lerp(p, q, 0.5);
        const c = lerp(m, wr, 0.3);
        d += ` Q${P2(c[0], c[1])} ${P2(q[0], q[1])}`;
      }
      void pts;
      d += ` Q${P2((back[0] + sh[0]) / 2 + 2, (back[1] + sh[1]) / 2)} ${P2(sh[0], sh[1])}Z`;
      let t = F(d, gurl, 1.4);
      t += L(`M${P2(sh[0], sh[1])} L${P2(wr[0], wr[1])}`, BONE, 2.4);
      t += L(tips.map((q) => `M${P2(wr[0], wr[1])} L${P2(q[0], q[1])}`).join(''), BONE, 1.2);
      t += F(`M${P2(wr[0] - 1, wr[1])} l-1 -4 l3 3Z`, '#e8dcc0', 0.6);
      return t;
    };
    let b = `<defs>${gB.def}${gN.def}${gF.def}</defs>${shadow(w * 0.52, hh * 0.97, w * 0.2, 3, 0.13)}`;
    // hintere Schwinge (nach links oben)
    b += wing([88, 42], [68, 14], [[30, 6], [36, 24], [48, 38]], [64, 56], gF.url);
    // Leib: Hals → Brust → Hüfte → Schwanz mit eingerollter Spitze
    const spine = [...bez([104, 30], [96, 36], [88, 54], [72, 61], 8), ...bez([72, 61], [60, 66], [50, 66], [42, 72], 6).slice(1), ...bez([42, 72], [34, 78], [30, 90], [22, 92], 6).slice(1)];
    const c0 = [17, 87];
    for (let i = 1; i <= 10; i++) {
      const a = Math.PI * 0.25 + (i / 10) * Math.PI * 1.7;
      const rr = 5.5 * (1 - i * 0.035);
      spine.push([c0[0] + Math.cos(a) * rr, c0[1] + Math.sin(a) * rr]);
    }
    const hw = (t) => (t < 0.2 ? 3.4 + 4.6 * (t / 0.2) : t < 0.4 ? 8 - ((t - 0.2) / 0.2) * 1.6 : 6.4 * (1 - (t - 0.4) / 0.6) ** 1.1 + 0.6);
    // Rückenzacken
    let sp = '';
    for (let i = 2; i < spine.length - 6; i += 2) {
      const a = spine[i - 1];
      const c = spine[i + 1];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const tx = (c[0] - a[0]) / len;
      const ty = (c[1] - a[1]) / len;
      const k = hw(i / (spine.length - 1));
      const p = [spine[i][0] - ty * k, spine[i][1] + tx * k];
      const z = 2.2 + k * 0.25;
      sp += `M${P2(p[0] - tx * z * 0.6, p[1] - ty * z * 0.6)} L${P2(p[0] - ty * z * 1.4 + tx * z * 0.5, p[1] + tx * z * 1.4 + ty * z * 0.5)} L${P2(p[0] + tx * z * 0.6, p[1] + ty * z * 0.6)}Z `;
    }
    b += F(sp, '#7a1a22', 0.7);
    // Hinterbein
    b += F(`M${P2(58, 64)} Q${P2(54, 74)} ${P2(60, 78)} L${P2(64, 82)} l2 -1 l-1 3 l2 0 l-3 1.6 Q${P2(58, 82)} ${P2(56, 78)} Q${P2(50, 72)} ${P2(52, 64)}Z`, gB.url, 1.1);
    b += F(tube(spine, hw), gB.url, 1.5);
    // Bauch heller
    b += L(`M${P2(spine[3][0] + 3, spine[3][1] + 2)}${curveSeg(spine.slice(3, 15).map(([x, y]) => [x + 2.4, y + 3.4]))}`, '#f4a070', 2.4, ' opacity=".55"');
    b += F(`M${P2(spine[spine.length - 1][0], spine[spine.length - 1][1])} l-4 1 l2 -4Z`, '#7a1a22', 0.8);
    // Vorderbein
    b += F(`M${P2(88, 52)} Q${P2(92, 60)} ${P2(96, 62)} l2 1 l-1 1.6 l-2 -0.6 Q${P2(88, 62)} ${P2(84, 54)}Z`, gB.url, 1);
    // Kopf mit Hörnern
    b += F(`M${P2(103, 23)} Q${P2(98, 15)} ${P2(90, 11)} Q${P2(97, 17)} ${P2(100, 25)}Z M${P2(107, 22)} Q${P2(104, 12)} ${P2(98, 6)} Q${P2(103, 13)} ${P2(104, 23)}Z`, '#ece2c8', 0.8);
    b += F(`M${P2(99, 33)} Q${P2(98, 24)} ${P2(104, 21)} Q${P2(110, 18)} ${P2(122, 16)} L${P2(127, 19)} Q${P2(126, 22)} ${P2(122, 23)} L${P2(114, 25)} L${P2(121, 27)} Q${P2(118, 30)} ${P2(110, 30)} Q${P2(104, 31)} ${P2(103, 35)}Z`, gB.url, 1.3);
    b += `<circle cx="112" cy="20.6" r="1.4" fill="#f0d24a" stroke="${INKD}" stroke-width=".4"/><circle cx="124.6" cy="18.4" r=".6" fill="${INKD}"/>`;
    // vordere Schwinge (nach rechts unten) über dem Leib
    b += wing([84, 46], [110, 42], [[136, 50], [132, 74], [114, 92]], [72, 64], gN.url);
    return wrap('rgDragon', `<g transform="translate(70 53) scale(.92 1.16) translate(-70 -51)">${b}</g>`);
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
    // leicht gewellt: beide Kanten folgen derselben Welle
    const wave = (t) => -Math.sin(t * Math.PI) * 3 + Math.sin(t * Math.PI * 2 + 0.6) * 2.2;
    // gerissene Kanten: viele kleine Zacken, ab und zu eine tiefere Kerbe
    const NB = 36;
    for (let k = 0; k <= NB; k++) top.push([xL + (bw * k) / NB, yT + wave(k / NB) + (r() - 0.5) * 3.6 + (r() < 0.22 ? 3.4 : 0)]);
    const bot = [];
    for (let k = NB; k >= 0; k--) bot.push([xL + (bw * k) / NB, yB + wave(k / NB) + (r() - 0.5) * 3.6 - (r() < 0.22 ? 3.4 : 0)]);
    const band = [...top, ...bot];
    // umgeschlagene Enden hinter dem Band: tiefer, mit eingeschnittenem, zerfranstem Ende
    const back = (x0, dir) => {
      const y0 = yT + 14;
      const y1 = yB + 12;
      const xe = x0 + dir * (78 + r() * 16);
      const notch = x0 + dir * (58 + r() * 10);
      const mid = [notch, (y0 + y1) / 2 + (r() - 0.5) * 4];
      // Schwalbenschwanz mit zerfransten Schnittkanten
      return [[x0 - dir * 12, y0], ...edge([x0, y0 + 1], [xe, y0 - 3], 9, 3.6).slice(1), ...edge([xe, y0 - 3], mid, 5, 3).slice(1), ...edge(mid, [xe + dir * 6, y1 + 2], 5, 3).slice(1), ...edge([xe + dir * 6, y1 + 2], [x0, y1], 9, 3.6).slice(1), [x0 - dir * 12, y1]];
    };
    // Rolle: schmaler Zylinder am Bandende mit Streifen
    const roll = (x, dir) => {
      const w = 16;
      const xa = dir < 0 ? x - w : x;
      const g = grad('#e6cf98', '#a8864e', 'h');
      let st = '';
      for (let k = 1; k < 4; k++) st += `M${P2(xa + (w * k) / 4, yT + 2)} L${P2(xa + (w * k) / 4 + (r() - 0.5) * 2, yB + 4)}`;
      // eingerollte Enden: oben und unten die Spirale der Rolle
      const curl = (cy) => `<ellipse cx="${f1(xa + w / 2)}" cy="${f1(cy)}" rx="${f1(w / 2)}" ry="3.6" fill="#ead6a4" stroke="${ED}" stroke-width="1.6"/>${L(`M${P2(xa + w / 2, cy)} a1.4 1 0 1 1 2.6 0.4 a3 2.2 0 1 1 -5.6 -0.8 a4.6 3 0 0 1 ${f1(w / 2 - 1)} 0.2`, ED, 1.1)}`;
      return `<defs>${g.def}</defs>${F(`M${P2(xa, yT + 1)} L${P2(xa + w, yT + 1)} L${P2(xa + w, yB + 5)} L${P2(xa, yB + 5)}Z`, g.url, 2, ED)}${L(st, '#7a5a30', 1, ' opacity=".7"')}${curl(yT + 1)}${curl(yB + 5)}`;
    };
    const gb = grad('#f2e4bc', '#e2cc98');
    const gk = grad('#d8bd86', '#a9874f');
    const id = clipId();
    let stains = '';
    for (let k = 0; k < 8; k++) stains += `<ellipse cx="${f1(xL + 20 + r() * (bw - 40))}" cy="${f1(yT + 8 + r() * (yB - yT - 16))}" rx="${f1(8 + r() * 16)}" ry="${f1(2 + r() * 5)}" fill="#9a7444" opacity=".13"/>`;
    // braune Flecken (gealtertes Pergament)
    for (let k = 0; k < 7; k++) stains += `<circle cx="${f1(xL + 12 + r() * (bw - 24))}" cy="${f1(yT + 6 + r() * (yB - yT - 12))}" r="${f1(1.2 + r() * 2.2)}" fill="#8a5a2a" opacity=".22"/>`;
    let fibres = '';
    for (let k = 0; k < 18; k++) {
      const x = xL + 10 + r() * (bw - 20);
      const y = r() < 0.5 ? yT + 3 + r() * 7 : yB - 3 - r() * 7;
      fibres += `M${P2(x, y)} l${f1(4 + r() * 8)} ${f1((r() - 0.5) * 1.5)}`;
    }
    let body = `<defs>${gb.def}${gk.def}<clipPath id="${id}"><path d="${poly(band)}"/></clipPath></defs>`;
    // Schatten in Bandform: weich, nach rechts unten versetzt
    const backs = [[xL - 10, -1], [xR + 10, 1]].map(([x0, dir]) => [x0, dir, back(x0, dir)]);
    const sid = clipId();
    body += `<defs><filter id="${sid}" x="-5%" y="-40%" width="110%" height="180%"><feGaussianBlur stdDeviation="6"/></filter></defs><g transform="translate(4 6)" filter="url(#${sid})" opacity=".35" fill="#10140c"><path d="${poly(band)}"/>${backs.map(([, , pts]) => `<path d="${poly(pts)}"/>`).join('')}</g>`;
    const kid = clipId();
    body += `<defs><clipPath id="${kid}">${backs.map(([, , pts]) => `<path d="${poly(pts)}"/>`).join('')}</clipPath></defs>`;
    for (const [x0, dir, pts] of backs) {
      body += `<path d="${poly(pts)}" fill="${gk.url}" stroke="${ED}" stroke-width="2" stroke-linejoin="round"/>`;
      body += L(`M${P2(x0 + dir * 18, yT + 17)} L${P2(x0 + dir * 20, yB + 10)} M${P2(x0 + dir * 40, yT + 16)} L${P2(x0 + dir * 42, yB + 11)}`, '#7a5a30', 1.2, ' opacity=".6"');
    }
    // gealtert: fleckige Struktur auf den Enden und dem Band, dunkler, angesengter Rand
    body += mottle(kid, [xL - 120, yT, bw + 240, yB - yT + 20], '#7a5228', 0.05, 0.55, (v % 9) + 3, 0.35);
    body += `<path d="${poly(band)}" fill="${gb.url}"/><g clip-path="url(#${id})">${stains}<path d="${poly(band)}" fill="none" stroke="#c9a46a" stroke-width="14" opacity=".75"/><path d="${poly(band)}" fill="none" stroke="#8a5a2a" stroke-width="5" opacity=".45"/>${L(fibres, '#8a6a3a', 0.9, ' opacity=".45"')}</g>`;
    body += mottle(id, [xL - 4, yT - 10, bw + 8, yB - yT + 20], '#9a6a34', 0.045, 0.58, (v % 7) + 11, 0.28);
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
  /**
   * Ruine: ein bis zwei gebrochene Türme (Höhe etwa 1,3 × Breite und mehr) mit Zinnenresten, Fensterlöchern und dunkler
   * Seitenwand (schräg von oben), dazwischen zerfallene Mauern mit Bogenrest, Schutt am Fuß, etwas Grün. v % 3 wählt die
   * Anordnung (0: breiter Turm links, hoher rechts; 1: gespiegelt; 2: ein Turm mit langer Hauswand).
   */
  const ruin = (v) => {
    const [w, hh] = RG_SIZE.rgRuin;
    const r = mulberry((v || 0) * 13 + 5);
    const g = grad('#d6d0c4', '#8e887e');
    const yb = hh - 5;
    const SIDE = '#7a746a';
    let b = `<defs>${g.def}</defs>${shadow(w * 0.55, yb + 1, w * 0.46, 2.6, 0.25)}`;
    const masonry = (x, y0, pw, ph) => {
      let d = '';
      for (let y = y0 - 2.6; y > y0 - ph + 1.5; y -= 2.6) {
        const o = r() * pw * 0.4;
        d += `M${P2(x + o, y)} h${f1(pw * (0.25 + r() * 0.3))}`;
      }
      return L(d, '#7a746a', 0.4, ' opacity=".8"');
    };
    const win = (x, y, ww, wh) => `<path d="M${P2(x, y)} v${f1(-wh)} q${f1(ww / 2)} ${f1(-ww * 0.8)} ${f1(ww)} 0 v${f1(wh)}Z" fill="#2a2520"/>`;
    // Turm: Vorderseite mit Zinnenresten links und schräg abgebrochener Kante rechts, Seitenwand rechts (dunkler)
    const tower = (x, tw, th, crenLeft) => {
      const sd = tw * 0.32;
      const top = yb - th;
      const brk = top + th * (0.22 + r() * 0.14);
      const front = [[x, yb]];
      const cr = [];
      const xs = crenLeft ? x : x + tw * 0.5;
      const n = 2;
      for (let k = 0; k < n; k++) {
        const m = xs + k * tw * 0.25;
        cr.push([m, top - 1.8], [m + tw * 0.13, top - 1.8], [m + tw * 0.13, top], [m + tw * 0.25, top]);
      }
      if (crenLeft) {
        front.push(...cr, [x + tw * 0.62, top + 1.2], [x + tw * 0.72, brk - 2], [x + tw * 0.84, brk + 1], [x + tw, brk]);
      } else {
        front.push([x, brk], [x + tw * 0.18, brk - 1.5], [x + tw * 0.3, top + 2], [x + tw * 0.42, top + 0.5], ...cr);
        front.push([x + tw, top]);
      }
      front.push([x + tw, yb]);
      const ytr = crenLeft ? brk : top;
      const side = [[x + tw, yb], [x + tw, ytr], [x + tw + sd, ytr - sd * 0.5 + (crenLeft ? 2 : 0)], [x + tw + sd, yb - sd * 0.5]];
      let t = F(poly(side), SIDE, 0.8);
      t += F(poly(front), g.url, 0.8);
      t += masonry(x, yb, tw, th);
      // Fensterlöcher
      t += win(x + tw * 0.38, yb - th * 0.42, tw * 0.22, th * 0.12);
      if (th > 13) t += win(x + tw * 0.38, yb - th * 0.72, tw * 0.2, th * 0.08);
      t += win(x + tw + sd * 0.35, yb - th * 0.45 - sd * 0.2, sd * 0.35, th * 0.1).replace('#2a2520', '#1e1a16');
      return t;
    };
    // Mauerstück mit abgebrochener Oberkante, optional mit Bogen
    const wall = (x0, x1, y, wh, arch) => {
      const pts = [[x0, y], [x0, y - wh * (0.6 + r() * 0.3)]];
      const n = 5;
      for (let k = 1; k < n; k++) pts.push([x0 + ((x1 - x0) * k) / n, y - wh * (0.35 + r() * 0.65)]);
      pts.push([x1, y - wh * (0.5 + r() * 0.4)], [x1, y]);
      let t = F(poly(pts), g.url, 0.7);
      t += F(poly([[x0, y], [x0, y - wh * 0.5], [x0 - 1.8, y - wh * 0.5 - 0.9], [x0 - 1.8, y - 0.9]]), SIDE, 0.6);
      if (arch) t += `<path d="M${P2((x0 + x1) / 2 - 2, y)} v${f1(-wh * 0.35)} q2 -2.6 4 0 v${f1(wh * 0.35)}Z" fill="#2a2520"/>`;
      return t;
    };
    const k = (v || 0) % 3;
    if (k === 0) {
      b += wall(12, 29, yb - 3, 8, false);
      b += tower(4, 10, 14, true);
      b += tower(26, 7, 21, false);
      b += wall(14, 24, yb, 5.5, true);
    } else if (k === 1) {
      b += wall(13, 30, yb - 3, 8, false);
      b += tower(8, 7, 20, true);
      b += tower(24, 10, 13, false);
      b += wall(16, 24, yb, 5, true);
    } else {
      b += wall(16, 37, yb - 2, 11, true);
      b += wall(18, 35, yb + 0.5, 4.5, false);
      b += tower(6, 9, 17, true);
    }
    // Schutt am Fuß und auf der Mauer
    for (let q = 0; q < 12; q++) {
      const xx = 2 + r() * (w - 4);
      b += `<ellipse cx="${f1(xx)}" cy="${f1(yb + 1 - r() * 1.6)}" rx="${f1(0.9 + r() * 1.3)}" ry="${f1(0.7 + r() * 0.6)}" fill="#b2aca1" stroke="${INKD}" stroke-width=".4"/>`;
    }
    b += L(`M${P2(5, yb - 1)} q1.5 -2 3 0 M${P2(w * 0.62, yb - 0.5)} q1.2 -1.6 2.4 0 M${P2(w * 0.4, yb - 4)} q1 -1.5 2 0`, '#5f7a34', 1.2, ' opacity=".8"');
    return wrap('rgRuin', b, 0.4);
  };
  /** Nebelschleier: glatte Verlaufsfläche, oben deckend, nach unten auslaufend, Unterkante aus drei großen weichen Bögen. */
  const fog = (v) => {
    const [w, hh] = RG_SIZE.rgFog;
    const id = clipId();
    const gid2 = clipId();
    let edge = '';
    for (let k = 40; k >= 0; k--) {
      const t = k / 40;
      edge += ` L${P2(-20 + t * (w + 40), hh * fogEdge(v, t))}`;
    }
    const d = `M${P2(-20, -30)} L${P2(w + 20, -30)}${edge}Z`;
    return wrap('rgFog', `<rect x="0" y="0" width="${w}" height="${hh}" fill="#fff" opacity="0"/><defs><linearGradient id="${gid2}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${f1(hh * 0.8)}"><stop offset="0" stop-color="#e4e6e5" stop-opacity=".96"/><stop offset=".55" stop-color="#e2e4e3" stop-opacity=".6"/><stop offset="1" stop-color="#dfe2e1" stop-opacity=".06"/></linearGradient><filter id="${id}" x="-5%" y="-20%" width="110%" height="160%"><feGaussianBlur stdDeviation="${f1(hh * 0.08)}"/></filter></defs><path d="${d}" fill="url(#${gid2})" filter="url(#${id})"/>`, 0);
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
  /**
   * Räuberlager: großer Pavillon mit rot-weiß gestreiften Wänden, geschwungenem Dach und gezackter Bordüre, ein rundes
   * rotes Zelt, ein helles Segeltuchzelt vorn, Feuer mit Rauch, Kisten.
   */
  const camp = () => {
    const [w, hh] = RG_SIZE.rgCamp;
    const RED = '#b0382c';
    const CREAM = '#ece2c8';
    const pav = (x, yb, pw, ph, roofC, wallA, wallB) => {
      const wh = ph * 0.42;
      const sd = pw * 0.22;
      let t = shadow(x + pw * 0.6, yb, pw * 0.62, 2, 0.28);
      // Seitenwand und Vorderwand gestreift
      t += F(poly([[x + pw, yb], [x + pw, yb - wh], [x + pw + sd, yb - wh - sd * 0.45], [x + pw + sd, yb - sd * 0.45]]), tone(wallB, 0.72), 0.7);
      let st = '';
      const n = 5;
      for (let k = 0; k < n; k++) st += `<path d="M${P2(x + (pw * k) / n, yb)} v${f1(-wh)} h${f1(pw / n)} v${f1(wh)}Z" fill="${k % 2 ? wallA : wallB}"/>`;
      t += st + `<path d="M${P2(x, yb)} v${f1(-wh)} h${f1(pw)} v${f1(wh)}Z" fill="none" stroke="${INKD}" stroke-width=".8"/>`;
      t += `<path d="M${P2(x + pw * 0.4, yb)} v${f1(-wh * 0.8)} h${f1(pw * 0.2)} v${f1(wh * 0.8)}Z" fill="#2a2218"/>`;
      // Dach: geschwungene Flanken zur Spitze, Bordüre mit Zacken
      const top = [x + pw * 0.55, yb - ph];
      const e0 = [x - 1.5, yb - wh];
      const e1 = [x + pw + sd + 1.5, yb - wh - sd * 0.45];
      const g = grad(tone(roofC, 1.25), tone(roofC, 0.7), 'h');
      t += `<defs>${g.def}</defs>`;
      t += F(`M${P2(e0[0], e0[1])} Q${P2(x + pw * 0.4, yb - wh - ph * 0.15)} ${P2(top[0], top[1])} Q${P2(x + pw * 0.75, yb - wh - ph * 0.18)} ${P2(e1[0], e1[1])} Z`, g.url, 0.9);
      let zz = `M${P2(e0[0], e0[1])}`;
      const m = 6;
      for (let k = 1; k <= m; k++) {
        const p = lerp(e0, e1, k / m);
        const q = lerp(e0, e1, (k - 0.5) / m);
        zz += ` L${P2(q[0], q[1] + 1.6)} L${P2(p[0], p[1])}`;
      }
      t += F(`${zz} L${P2(e1[0], e1[1] - 1.2)} L${P2(e0[0], e0[1] - 1.2)}Z`, wallA === CREAM ? RED : CREAM, 0.5);
      t += L(`M${P2(top[0], top[1])} v-4`, INKD, 0.7) + F(`M${P2(top[0], top[1] - 4)} l4 1 l-4 1.4Z`, RED, 0.4);
      return t;
    };
    let b = pav(3, 15, 17, 14, RED, CREAM, RED);
    b += cone(24, 17, 9, 5, 9, RED, CREAM);
    b += pav(12, 26, 13, 10, '#d8ccb0', '#d8ccb0', '#bfb293');
    b += F(`M${P2(28, 24)} h3 v-2.4 h-3Z M${P2(31.4, 25)} h2.6 v-2 h-2.6Z`, '#8a6440', 0.5);
    b += `<circle cx="35" cy="${hh - 4}" r="3" fill="#f0a040" opacity=".4"/><circle cx="35" cy="${hh - 4}" r="1.6" fill="#e8822a"/>${L(`M35 ${hh - 7} q-2 -4 1 -7 q2 -3 0 -6`, '#bfbab0', 1.2, ' opacity=".7"')}`;
    return wrap('rgCamp', b, 0.5);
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
  // die fein gezeichneten Symbole (region-art2.js) ersetzen die gleichnamigen älteren und bringen neue mit
  return { ...api, ...fineArt(h) };
}
