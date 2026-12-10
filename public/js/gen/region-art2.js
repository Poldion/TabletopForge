// Regionalkarte, Stil „Bemalt“: fein gezeichnete Symbole – alle mit derselben warmen, dunklen Kontur und Licht von links
// oben, mit zwei bis drei Tonstufen schattiert statt flach gefüllt: Bäume (heller Nadelbaum, Laubbaum in vier Farben,
// kahler Baum, Schneebaum, Stufentanne), kantige Gebirge mit Graten und schraffierten Schattenflanken, Orte in
// Schrägansicht (Burg, Stadt, Hafen, Dorf, Festung, Elfenbauten, Zeltlager), Feld-Parzellen, Klippe, Wracks, Drache,
// Seeschlange, Brücken und Spruchbänder. Alles eigene SVG-Zeichnungen (svgF aus mb-assets.js); region-art.js reicht
// sie an den Katalog weiter (assets-region.js). Jede Zeichnung ist eine Funktion (v, B) → SVG-Text.
import { RG_SIZE } from './region-util.js';

const SIZE = (t) => RG_SIZE[t];

/** Werkzeugkasten: Pfade, Farben, Verläufe, Schatten, Schrägansicht. h: { svgF, f1, mulberry }. */
function kit(h) {
  const { svgF, f1, mulberry } = h;
  const st = { gid: 0, mode: 'illustrated' };
  const id = () => `f${st.gid++}`;
  const P = (x, y) => `${f1(x)} ${f1(y)}`;
  const INK = '#241a12';
  const poly = (pts, close = true) => pts.map((p, i) => `${i ? 'L' : 'M'}${P(p[0], p[1])}`).join(' ') + (close ? 'Z' : '');
  const F = (d, fill, w = 1, c = INK, extra = '') => `<path d="${d}" fill="${fill}" stroke="${c}" stroke-width="${f1(w)}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
  const L = (d, c, w, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const rgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  const hex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
  /** Farbe heller (k > 1) oder dunkler (k < 1). */
  const tone = (col, k) => hex(rgb(col).map((v) => v * k));
  const mixc = (a, b, t) => {
    const p = rgb(a);
    const q = rgb(b);
    return hex(p.map((v, i) => v + (q[i] - v) * t));
  };
  /** Linearer Verlauf a → b: dir 'v' von oben nach unten, 'h' von links nach rechts, 'd' schräg (links oben → rechts unten). */
  const lin = (a, b, dir = 'h') => {
    const k = id();
    const [x2, y2] = dir === 'v' ? [0, 1] : dir === 'd' ? [1, 1] : [1, 0];
    return { def: `<linearGradient id="${k}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`, url: `url(#${k})` };
  };
  /** Verlauf mit mehreren Stufen: stops = [[Stelle 0 … 1, Farbe, Deckung?]…]. */
  const grad = (stops, dir = 'h') => {
    const k = id();
    const [x2, y2] = dir === 'v' ? [0, 1] : dir === 'd' ? [1, 1] : [1, 0];
    return { def: `<linearGradient id="${k}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, col, op]) => `<stop offset="${o}" stop-color="${col}"${op == null ? '' : ` stop-opacity="${op}"`}/>`).join('')}</linearGradient>`, url: `url(#${k})` };
  };
  /** Weicher Bodenschatten (Ellipse, zum Rand auslaufend). */
  const shade = (cx, cy, rx, ry, a = 0.3, col = '#141c0a') => {
    const k = id();
    return `<defs><radialGradient id="${k}"><stop offset="0" stop-color="${col}" stop-opacity="${a}"/><stop offset=".5" stop-color="${col}" stop-opacity="${f1(a * 0.72)}"/><stop offset=".8" stop-color="${col}" stop-opacity="${f1(a * 0.26)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#${k})"/>`;
  };
  /**
   * Schlagschatten am Fuß eines Symbols: flache, weiche Ellipse, die den Fuß (fx, fy) berührt und nach rechts unten
   * fällt. wd = Breite des Symbols am Boden; die Ellipse bleibt mit rund 2,6 Einheiten Höhe im Rahmen, wenn unter
   * dem Fuß 2,5 Einheiten frei sind. snow: kühles Grau statt dunklem Grün.
   */
  const ground = (fx, fy, wd, o = {}) => shade(fx + wd * 0.16, fy - (o.up ?? 0.5), wd * (o.k ?? 0.6), o.ry ?? 2.6, o.a ?? (o.snow ? 0.4 : 0.36), o.snow ? '#5c626c' : '#141c0a');
  /** Glatte geschlossene Kurve durch die Punkte (Catmull-Rom als Bézier), tension 0 … 1 (1 = eckig). */
  const smoothD = (pts, tension = 0, close = true) => {
    const n = pts.length;
    const k = (1 - tension) / 6;
    const at = (i) => (close ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    let d = `M${P(pts[0][0], pts[0][1])}`;
    for (let i = 0; i < (close ? n : n - 1); i++) {
      const p0 = at(i - 1);
      const p1 = at(i);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      d += ` C${P(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k)} ${P(p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k)} ${P(p2[0], p2[1])}`;
    }
    return close ? `${d}Z` : d;
  };
  /**
   * Pinselkontur einer Form: die Linie nach rechts unten kräftiger (eine zweite, versetzte Kontur liegt UNTER der
   * Füllung und schaut nur an der Schattenseite hervor). inner: was auf die Form beschnitten in ihr liegt.
   */
  const inked = (d, fill, lw, ink, inner = '') => `<path d="${d}" fill="${ink}" stroke="${ink}" stroke-width="${f1(lw)}" stroke-linejoin="round" transform="translate(${f1(lw * 0.2)} ${f1(lw * 0.26)})"/><path d="${d}" fill="${fill}"/>${inner ? clip(d, inner) : ''}<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f1(lw)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  /** Zeichnung auf eine Form beschneiden. */
  const clip = (d, inner) => {
    const k = id();
    return `<clipPath id="${k}"><path d="${d}"/></clipPath><g clip-path="url(#${k})">${inner}</g>`;
  };
  /** Weichzeichner-Gruppe (für Lichter und Schatten innerhalb einer beschnittenen Form). */
  const blur = (inner, sd) => {
    const k = id();
    return `<filter id="${k}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${sd}"/></filter><g filter="url(#${k})">${inner}</g>`;
  };
  /**
   * Geschlossene Form aus Buckeln: pts sind die Kerben (im Uhrzeigersinn), dazwischen wölbt sich die Linie um bulge
   * (Anteil der Sehnenlänge) nach außen – Laubkronen, Büsche, Wolken.
   */
  const lobes = (pts, bulge = 0.3, r = null) => {
    let cx = 0;
    let cy = 0;
    for (const p of pts) (cx += p[0] / pts.length), (cy += p[1] / pts.length);
    let d = `M${P(pts[0][0], pts[0][1])}`;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const m = lerp(p, q, 0.5);
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const ox = m[0] - cx;
      const oy = m[1] - cy;
      const ol = Math.hypot(ox, oy) || 1;
      const b = len * bulge * (r ? 0.75 + r() * 0.5 : 1);
      d += ` Q${P(m[0] + (ox / ol) * b, m[1] + (oy / ol) * b)} ${P(q[0], q[1])}`;
    }
    return `${d}Z`;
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
    return poly([...A, ...B.reverse()]);
  };
  /** Punkte auf einer kubischen Kurve p0 … p3. */
  const bez = (p0, p1, p2, p3, n = 12) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  });
  /** Zwischenpunkte von a nach b mit seitlichem Zittern (ohne die Enden) – Felskanten, Risse, zerrissene Ränder. */
  const jag = (a, b, n, amp, r) => {
    const out = [];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    for (let i = 1; i < n; i++) {
      const t = i / n + (r() - 0.5) * (0.4 / n);
      const k = (r() - 0.5) * 2 * amp;
      out.push([a[0] + (b[0] - a[0]) * t + nx * k, a[1] + (b[1] - a[1]) * t + ny * k]);
    }
    return out;
  };
  // Pergament: dieselben Zeichnungen in Sepia
  const SEPIA = '<filter id="sp" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.34 0.6 0.12 0 0.08  0.29 0.53 0.1 0 0.05  0.21 0.4 0.08 0 0.01  0 0 0 1 0"/></filter>';
  // Übliche Vergrößerung je Symbol auf der Karte: danach richten sich Körnung und Schatten (sie sollen auf der Karte
  // gleich fein ausfallen, ob das Symbol 1,3- oder 6-fach vergrößert liegt)
  const SCALE = {
    rgTree: 1.3, rgFir: 1.3, rgTreeDead: 1.5, rgTreeSnow: 1.3, rgCastle: 4.4, rgVillage: 4.6, rgCity: 2.8, rgTown: 2.6, rgMarket: 2.6, rgHamlet: 3,
    rgMountain: 2.4, rgPeak: 3.2, rgDwarfHold: 3.2, rgCave: 3.4, rgElfHome: 2.6, rgElfCity: 1.9, rgOrcCamp: 1.8, rgCamp: 2.1, rgTower: 3.8, rgRuin: 4,
    rgStones: 3.1, rgCrater: 3, rgField: 1.7, rgCliff: 1.8, rgWreck: 1.7, rgDragon: 1.8, rgSeaMonster: 2.4, rgShip: 2.1, rgBridge: 2.5, rgBanner: 1.6,
  };
  const n2 = (v) => Number(v.toFixed(3));
  /**
   * SVG-Rahmen des Stils „Bemalt“: die Zeichnung leicht verzogen (wie von Hand), mit feiner Malkörnung und gedeckten
   * Farben. Schatten zeichnet jedes Symbol selbst an seinem Fuß (ground) – ein Schatten rundum endete am Rahmen als Kante. Im Stil „Pergament“ der Rahmen des Katalogs in
   * Sepia. o: { shadow: Stärke des Schattens (0 = keiner), grain: Stärke der Körnung, lum: Helligkeit (alle Farben
   * werden damit multipliziert; üblich 0,9, Bäume 0,72, Schnee und Pergament heller) }.
   */
  const wrap = (t, body, wob = 0.6, o = {}) => {
    const [w, hh] = SIZE(t);
    if (st.mode === 'parchment') return svgF(w, hh, `${SEPIA}<g filter="url(#sp)">${body}</g>`, wob);
    const sc = SCALE[t] || 2;
    const seed = Math.round(w * 3 + hh) % 89;
    const sh = o.shadow ?? 0;
    const gr = o.grain ?? 0.16;
    // die Körnung zählt Rot, Grün und Blau des Rauschens zusammen (im Mittel 1,5): so bleibt die mittlere Helligkeit lum
    const lum = (o.lum ?? 0.9) - 1.5 * gr;
    const g = `${gr} ${gr} ${gr} 0 ${lum}  ${gr} ${gr} ${gr} 0 ${lum}  ${gr} ${gr} ${gr} 0 ${lum}  0 0 0 0 1`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}"><filter id="w" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">${
      wob ? `<feTurbulence type="fractalNoise" baseFrequency="${n2(0.07 / sc)}" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${wob}" xChannelSelector="R" yChannelSelector="G" result="d"/>` : '<feOffset in="SourceGraphic" result="d"/>'
    }<feTurbulence type="fractalNoise" baseFrequency="${n2(0.62 / sc)}" numOctaves="2" seed="${seed + 5}" result="g"/><feColorMatrix in="g" type="matrix" values="${g}" result="g1"/><feComposite in="d" in2="g1" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="m"/><feColorMatrix in="m" type="saturate" values="0.92" result="c"/>${
      sh ? `<feGaussianBlur in="d" stdDeviation="${n2(2.1 / sc)}" result="b"/><feOffset in="b" dx="${n2(0.7 / sc)}" dy="${n2(1.8 / sc)}" result="bo"/><feColorMatrix in="bo" type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.07  0 0 0 0 0.03  0 0 0 ${sh} 0" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="c"/></feMerge>` : ''
    }</filter><g filter="url(#w)">${body}</g></svg>`;
  };
  return { st, id, P, INK, poly, F, L, lerp, tone, mixc, lin, grad, shade, ground, smoothD, inked, clip, blur, lobes, tube, bez, jag, wrap, f1, mulberry, SIZE };
}

// --- Bäume --------------------------------------------------------------------------------------------------------------
/**
 * Einzelbäume im Rahmen 34 × 46: jede Art ist rund 40 px hoch (Spitze y = 3, Fuß y = 43), die Mitte liegt bei x = 17.
 * Wie mit dem Pinsel gesetzt: weiche, dunkle Kontur (nach rechts unten kräftiger), Füllung mit weichem Licht links oben
 * und Schatten rechts unten, kurzer Stammfuß, flacher Schlagschatten nach rechts. form wählt je Art einen anderen Umriss:
 * heller Nadelbaum als glatter Tropfen mit ein, zwei Kerben; Laubbaum als buckliger Busch, der unten ohne Absatz in den
 * Stammfuß übergeht; Herbstbaum (Form 0–2 runde breite Krone, 3–5 spitz) mit gezacktem Blattrand; kahler Baum aus
 * krummen, sich verjüngenden Ästen (Art 8/9 Zweiergabel, 10 aufrecht, 11 nach links geneigtes Y); Schneebaum glatt weiß.
 */
function treeArt(K) {
  const { P, shade, ground, smoothD, inked, blur, wrap, f1, mulberry, tube } = K;
  const CX = 17;
  const TOP = 3;
  const FOOT = 43;
  // Farben an der Vorlage gemessen (Füllung hell / mittel / dunkel, Kontur); der Rahmen ändert sie nicht (lum 1)
  const CON = [
    { lit: '#8a9860', mid: '#687649', dark: '#4a5732', ink: '#27351a' },
    { lit: '#87955d', mid: '#657346', dark: '#475430', ink: '#27351a' },
    { lit: '#8d9b63', mid: '#6b794b', dark: '#4d5a34', ink: '#293719' },
    { lit: '#84925a', mid: '#627044', dark: '#45522e', ink: '#263318' },
  ];
  const LEAF = {
    4: { lit: '#7a733a', mid: '#4f4e24', dark: '#363617', ink: '#2a3012', aspect: 0.66 },
    5: { lit: '#7b7a4c', mid: '#4d4d24', dark: '#33331a', ink: '#2c2c10', aspect: 0.6, small: 0.93 },
    6: { lit: '#94832c', mid: '#6a5d20', dark: '#463c14', ink: '#452f11', trunk: '#683819', leafy: true },
    7: { lit: '#788040', mid: '#4f5a28', dark: '#36401a', ink: '#283012', aspect: 0.66 },
  };
  const SNOW = { lit: '#f3f6f6', mid: '#e3e8e9', dark: '#c6c6b9', ink: '#464a50', snow: true };
  /** Füllung einer Krone: Grundton, weicher Schatten rechts unten, weiches Licht links oben. */
  const light = (pal, box, k = 1) => {
    const [x0, y0, w, hh] = box;
    return `${blur(
      `<ellipse cx="${f1(x0 + w * 0.82)}" cy="${f1(y0 + hh * 0.74)}" rx="${f1(w * 0.5)}" ry="${f1(hh * 0.44)}" fill="${pal.dark}"/><ellipse cx="${f1(x0 + w * 0.34)}" cy="${f1(y0 + hh * 0.36)}" rx="${f1(w * 0.3 * k)}" ry="${f1(hh * 0.27 * k)}" fill="${pal.lit}"/>`,
      1.7,
    )}`;
  };
  /** Stammfuß in Konturfarbe: wächst aus der Krone, unten leicht gespreizt. */
  const foot = (x, y0, w, col, spread = 1.3) => `<path d="M${P(x - w / 2, y0)} Q${P(x - w / 2, FOOT - 1.6)} ${P(x - w / 2 - spread, FOOT)} L${P(x + w / 2 + spread, FOOT)} Q${P(x + w / 2, FOOT - 1.6)} ${P(x + w / 2, y0)}Z" fill="${col}"/>`;

  /** Nadelbaum / spitzer Baum: glatter Tropfen mit ein, zwei kleinen Kerben, Spitze leicht geneigt, runder Boden. */
  const drop = (r, pal, o = {}) => {
    const W = (o.w || 9.3) + r() * 1.1;
    const lean = -0.5 - r() * 1.1 + (o.lean || 0);
    const yb = FOOT - 2.6;
    const H = yb - TOP;
    // halbe Breite über die Höhe: schlanke Spitze, breiteste Stelle bei 70 %, darunter rund eingezogen
    const prof = (t) => (t < 0.76 ? 0.08 + 0.92 * Math.sin((t / 0.76) * 1.5708) ** 1.3 : 1 - 0.42 * ((t - 0.76) / 0.24) ** 2.4);
    const N = 9;
    const side = (sg) => {
      const pts = [];
      // Kerbe: an einer Stelle springt der Umriss um eine gute Einheit nach innen (wie zwei Pinselzüge)
      const notch = sg > 0 ? 0.52 + r() * 0.3 : r() < 0.55 ? 0.4 + r() * 0.35 : 9;
      const bump = (r() - 0.5) * 0.12;
      for (let i = 1; i < N; i++) {
        const t = i / N;
        let w = W * prof(t) * (1 + bump * Math.sin(t * 5 + sg));
        w += (r() - 0.5) * 0.5;
        const x = CX + lean * (1 - t) ** 1.4 + sg * w;
        const y = TOP + H * t;
        if (Math.abs(t - notch) < 0.5 / N) pts.push([x, y - 0.4], [x - sg * (1.1 + r() * 0.6), y + 0.9]);
        else pts.push([x - (t > notch ? sg * 0.5 : 0), y]);
      }
      return pts;
    };
    const Lp = side(-1);
    const Rp = side(1).reverse();
    const d = smoothD([[CX + lean, TOP], ...Lp, [CX - W * 0.34, yb + 0.2], [CX - W * 0.1, yb + 0.9], [CX + W * 0.16, yb + 0.7], [CX + W * 0.36, yb + 0.1], ...Rp], 0.15);
    const box = [CX - W, TOP, W * 2, H];
    const trunk = pal.snow
      ? `<path d="M${P(CX - 1.2, yb - 0.5)} v${f1(FOOT - yb + 0.2)} M${P(CX + 1.3, yb - 0.5)} v${f1(FOOT - yb + 0.2)}" stroke="${pal.ink}" stroke-width="1.5" stroke-linecap="round" fill="none"/>`
      : foot(CX, yb - 1, 3, pal.trunk || pal.ink, 0.9);
    return `${ground(CX, FOOT, W * 2, { snow: pal.snow })}${trunk}${inked(d, pal.mid, o.lw || 2.7, pal.ink, light(pal, box, pal.snow ? 0 : 0.82))}`;
  };

  /**
   * Laubbaum: bucklige Krone (oben schmaler als unten), die unten in einen kurzen, breiten Stammfuß in Konturfarbe
   * übergeht; helle Pinseltupfer links oben. leafy: Rand in vielen kleinen Blattzacken (Herbstbaum).
   */
  const bush = (r, pal, o = {}) => {
    const yb = FOOT - 4.6 - (pal.snow ? -1.6 : 0);
    const H = (yb - TOP) * (pal.small || 1);
    const y0 = yb - H;
    const rx = Math.min(14.4, o.rx || (H * (pal.aspect || 0.7)) / 2 + (r() - 0.5) * 1.6);
    const cy = y0 + H * 0.52;
    const n = pal.leafy ? 17 : 8 + Math.floor(r() * 2);
    const pts = [];
    const a0 = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + (r() - 0.5) * (2.4 / n);
      const s = Math.sin(a);
      // unten breiter als oben, Buckel ungleich tief
      const wide = 0.84 + 0.16 * Math.max(0, s) - 0.1 * Math.max(0, -s);
      const k = (pal.leafy ? 0.9 : 0.82) + r() * (pal.leafy ? 0.16 : 0.24);
      pts.push([CX + Math.cos(a) * rx * k * wide, cy + s * (H / 2) * k * (s > 0 ? 0.94 : 1)]);
    }
    // Buckel: zwischen zwei Kerben wölbt sich der Rand nach außen
    let d = `M${P(pts[0][0], pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      const mx = (p[0] + q[0]) / 2;
      const my = (p[1] + q[1]) / 2;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const ox = mx - CX;
      const oy = my - cy;
      const ol = Math.hypot(ox, oy) || 1;
      const b = len * (pal.leafy ? 0.5 : 0.34 + r() * 0.2);
      d += ` Q${P(mx + (ox / ol) * b, my + (oy / ol) * b)} ${P(q[0], q[1])}`;
    }
    d += 'Z';
    let dabs = '';
    for (let i = 0, m = pal.snow ? 0 : 4 + Math.floor(r() * 2); i < m; i++) {
      const x = CX - rx * 0.62 + r() * rx * 0.9;
      const y = y0 + H * 0.16 + r() * H * 0.5;
      dabs += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(1.5 + r() * 1.6)}" ry="${f1(1 + r() * 0.9)}" fill="${pal.lit}" opacity=".62" transform="rotate(${Math.round(-35 + r() * 30)} ${f1(x)} ${f1(y)})"/>`;
    }
    const box = [CX - rx, y0, rx * 2, H];
    const trunk = pal.snow
      ? `<path d="M${P(CX - 1.3, yb - 1)} v${f1(FOOT - yb + 0.6)} M${P(CX + 1.4, yb - 1)} v${f1(FOOT - yb + 0.6)}" stroke="${pal.ink}" stroke-width="1.5" stroke-linecap="round" fill="none"/>`
      : foot(CX + (r() - 0.5), yb - 2.4, pal.leafy ? 4.4 : 5.2, pal.trunk || pal.ink, pal.leafy ? 1.6 : 1.9);
    return `${ground(CX, FOOT, rx * 2, { snow: pal.snow })}${trunk}${inked(d, pal.mid, pal.leafy ? 3 : 2.6, pal.ink, light(pal, box, pal.snow ? 0 : 0.8) + dabs)}`;
  };

  /**
   * Kahler Baum: heller Stamm zwischen zwei dunklen, unten ausschwingenden Pinselzügen, darüber krumme Äste, die sich
   * zur Spitze verjüngen, mit kurzen Zweigen wechselseitig – jede Form anders gewachsen. kind: 'up' aufrecht mit drei
   * bis fünf Ästen, 'y' nach links geneigtes Y, 'twin' weite Zweiergabel.
   */
  const bare = (r, kind, o = {}) => {
    const ink = o.ink || '#4b422c';
    const core = o.core || '#c2bba4';
    const dark = [];
    const lightP = [];
    /** Ast von p in Richtung a (Bogenmaß), Länge len, halbe Breite hw am Ansatz: ein, zwei Knicke, Zweige. */
    const limb = (p, a, len, hw, twigs, lit) => {
      const pts = [p];
      const kinks = 2 + (r() < 0.5 ? 1 : 0);
      let ang = a;
      let cur = p;
      const marks = [];
      for (let k = 1; k <= kinks; k++) {
        const seg = (len / kinks) * (0.8 + r() * 0.4);
        cur = [cur[0] + Math.cos(ang) * seg, cur[1] + Math.sin(ang) * seg];
        pts.push(cur);
        marks.push([cur, ang]);
        // Knick: zur Senkrechten hin oder von ihr weg
        ang += (r() < 0.6 ? -1 : 1) * Math.sign(Math.cos(ang) || 1) * (0.26 + r() * 0.36) * (k % 2 ? 1 : -0.8);
      }
      dark.push(tube(pts, (t) => hw * (1 - t) ** 0.8 + 0.5));
      if (lit) lightP.push(tube([pts[0], [pts[0][0] + (pts[1][0] - pts[0][0]) * 0.62, pts[0][1] + (pts[1][1] - pts[0][1]) * 0.62]], (t) => Math.max(0.1, (hw - 1.05) * (1 - t))));
      for (let k = 0; k < twigs; k++) {
        const [base, a1] = marks[Math.min(marks.length - 1, Math.floor(r() * marks.length))];
        const back = 0.1 + r() * 0.5;
        const q = [base[0] - Math.cos(a1) * len * 0.12 * back, base[1] - Math.sin(a1) * len * 0.12 * back];
        const sg = k % 2 ? 1 : -1;
        const ta = a1 + sg * (0.55 + r() * 0.5);
        const tl = len * (0.22 + r() * 0.2);
        const m = [q[0] + Math.cos(ta) * tl * 0.55, q[1] + Math.sin(ta) * tl * 0.55];
        const e = [m[0] + Math.cos(ta - sg * 0.5) * tl * 0.5, m[1] + Math.sin(ta - sg * 0.5) * tl * 0.5];
        dark.push(tube([q, m, e], (t) => hw * 0.5 * (1 - t) + 0.42));
      }
    };
    const lean = kind === 'y' ? -0.21 + (r() - 0.5) * 0.1 : (r() - 0.5) * 0.22;
    const tw = 2.7 + r() * 0.7; // halbe Stammbreite
    const forkY = FOOT - 14 - r() * 4;
    const fx = CX + Math.tan(lean) * (FOOT - forkY) + (kind === 'y' ? 1.5 : 0);
    const bx = CX + (kind === 'y' ? 2.2 : 0);
    const up = -Math.PI / 2 + lean;
    const lenM = forkY - TOP - 1.5;
    if (kind === 'twin') {
      limb([fx - 0.8, forkY + 1], up - 0.62 - r() * 0.14, lenM * 1.02, 2.5, 3, true);
      limb([fx + 0.8, forkY + 1], up + 0.6 + r() * 0.16, lenM * 0.98, 2.4, 3, true);
    } else if (kind === 'y') {
      limb([fx - 0.6, forkY + 1], up - 0.5 - r() * 0.12, lenM * 1.06, 2.6, 3, true);
      limb([fx + 0.7, forkY + 1], up + 0.56 + r() * 0.14, lenM * 0.86, 2.4, 2 + (r() < 0.5 ? 1 : 0), true);
      if (r() < 0.5) limb([fx, forkY], up + 0.05, lenM * 0.66, 1.6, 1, false);
    } else {
      const n = 3 + Math.floor(r() * 2.6);
      const fan = 0.62 + r() * 0.2;
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
        const a = up + u * fan + (r() - 0.5) * 0.2;
        limb([fx + u * tw * 0.5, forkY + 1 - Math.abs(u) * 0.2], a, lenM * (0.8 + (1 - Math.abs(u)) * 0.2 + r() * 0.12), 1.9 + (1 - Math.abs(u) * 0.3) * 0.6, 2 + (r() < 0.6 ? 1 : 0), i === 0 || i === n - 1 || n < 4);
      }
    }
    // Stamm: zwei dunkle Züge, die unten nach außen schwingen, dazwischen der helle Kern
    const sL = [[fx - tw * 0.84, forkY - 0.6], [(fx + bx) / 2 - tw * 0.78, (forkY + FOOT) / 2], [bx - tw, FOOT - 3], [bx - tw - 1.9 - r(), FOOT - 0.3]];
    const sR = [[fx + tw * 0.84, forkY - 0.6], [(fx + bx) / 2 + tw * 0.78, (forkY + FOOT) / 2], [bx + tw, FOOT - 3], [bx + tw + 1.7 + r(), FOOT - 0.5]];
    const stem = `M${P(...sL[0])} L${P(...sL[1])} L${P(...sL[2])} L${P(sL[3][0] + 0.8, FOOT - 0.9)} Q${P(bx, FOOT - 2.2)} ${P(sR[3][0] - 0.8, FOOT - 1)} L${P(...sR[2])} L${P(...sR[1])} L${P(...sR[0])}Z`;
    dark.push(tube(sL, (t) => 1.6 - t * 0.6), tube(sR, (t) => 1.7 - t * 0.6));
    const body = `<path d="${dark.join(' ')}" fill="${ink}"/><path d="${stem}" fill="${core}"/><path d="${lightP.join(' ')}" fill="${core}"/><path d="M${P(sR[0][0] - 0.9, forkY + 1)} L${P(sR[2][0] - 0.9, FOOT - 3)} L${P(sR[2][0] - 2.1, FOOT - 3)} L${P(sR[0][0] - 1.6, forkY + 1)}Z" fill="${ink}" opacity=".22"/>`;
    const s = o.s || 1;
    return `${shade(CX + 3.4, FOOT - 0.4, 9.5 * s, 2.2, o.snow ? 0.3 : 0.34)}<g transform="translate(${CX} ${FOOT}) scale(${s}) translate(${-CX} ${-FOOT})">${body}</g>`;
  };

  /**
   * Stufentanne wie gemalt: sechs, sieben Astlagen, die nach außen unten hängen – je Seite ungleich lang, der Rand
   * ausgefranst; heller Mittelstreifen, dunkle Astschatten, dünne Kontur nur außen. snow: graublau mit weißen Auflagen.
   */
  const fir = (r, snow) => {
    const pal = snow ? { fill: '#98aab0', lit: '#e6edee', dark: '#6f858d', ink: '#465156', trunk: '#465156' } : { fill: '#474d26', lit: '#787e4a', dark: '#2a3110', ink: '#242b0e', trunk: '#2a3110' };
    const n = 5 + (r() < 0.6 ? 1 : 0);
    const yb = FOOT - 4.2;
    const H = yb - TOP;
    const W = 11.4 + r() * 1.1;
    const lean = (r() - 0.5) * 1.4;
    const cxAt = (t) => CX + lean * (1 - t);
    const side = (sg) => {
      const pts = [];
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const y = TOP + H * (0.1 + 0.9 * t);
        const w = W * (0.16 + 0.84 * t ** 0.9) * (0.84 + r() * 0.3);
        // einwärts (unter der Lage darüber), dann die hängende Spitze
        pts.push([cxAt(t) + sg * w * (0.36 + r() * 0.12), y - (H / n) * (0.5 + r() * 0.16)], [cxAt(t) + sg * w, y + r() * 1.2]);
      }
      return pts;
    };
    const Lp = side(-1);
    const Rp = side(1).reverse();
    const sil = [[CX + lean, TOP], ...Lp, [CX - W * 0.34, yb - 1.2 + r()], [CX - 1.4, yb + 0.3], [CX + 1.6, yb + 0.2], [CX + W * 0.36, yb - 1.4 + r()], ...Rp];
    const d = K.poly(sil);
    // Astschatten: von der Mitte zu jeder Spitze ein dunkler Zug unter der Lage; darüber helle Oberseiten
    let sh = '';
    let top = '';
    for (const pts of [Lp, Rp.slice().reverse()]) {
      for (let k = 0; k < pts.length; k += 2) {
        const inn = pts[k];
        const tip = pts[k + 1];
        const t = (k / 2 + 1) / n;
        const c0 = [cxAt(t), tip[1] - (H / n) * 0.9];
        sh += tube([[c0[0] + (tip[0] - c0[0]) * 0.3, c0[1] + (H / n) * 0.7], [(c0[0] + tip[0]) / 2, tip[1] - (H / n) * 0.12], [tip[0], tip[1]]], (u) => 0.9 * (1 - u) + 0.25);
        top += tube([[c0[0], c0[1] + (H / n) * 0.1], [(c0[0] + inn[0]) / 2 + (tip[0] - c0[0]) * 0.2, c0[1] + (H / n) * 0.3], [tip[0] - (tip[0] - c0[0]) * 0.12, tip[1] - (H / n) * 0.34]], (u) => (snow ? 1.2 : 0.7) * (1 - u * 0.6));
      }
    }
    const inner = `${blur(`<rect x="${f1(CX + lean * 0.5 - W * 0.24)}" y="${f1(TOP + 2)}" width="${f1(W * (snow ? 0.42 : 0.3))}" height="${f1(H)}" fill="${pal.lit}" opacity="${snow ? 0.9 : 0.42}"/>`, 1.5)}<path d="${top}" fill="${pal.lit}" opacity="${snow ? 0.95 : 0.22}"/><path d="${sh}" fill="${pal.dark}" opacity="${snow ? 0.5 : 0.5}"/>`;
    const trunk = `<rect x="${f1(CX - 1.3)}" y="${f1(yb - 1)}" width="2.6" height="${f1(FOOT - yb + 0.6)}" fill="${pal.trunk}"/>`;
    return `${ground(CX, FOOT, W * 1.9, { snow })}${trunk}${inked(d, pal.fill, snow ? 1.9 : 1.6, pal.ink, inner)}`;
  };

  /** Kleiner gelbgrüner, fast kahler Strauch. */
  const shrub = (r) => bare(r, r() < 0.5 ? 'twin' : 'up', { ink: '#5a5632', core: '#d2cc86', s: 0.62 });

  /** rgTree: v % 16 = Art (0–3 Nadel hell, 4–7 Laub, 8–11 kahl, 12–15 Schnee), v / 16 = weitere Form derselben Art. */
  const tree = (v) => {
    const k = ((v % 16) + 16) % 16;
    const form = Math.floor(v / 16);
    const r = mulberry(k * 131 + form * 977 + 5);
    let body;
    if (k < 4) body = drop(r, CON[k]);
    else if (k === 6) body = form % 6 < 3 ? bush(r, LEAF[6], { rx: 13.6 + r() * 0.8 }) : drop(r, LEAF[6], { w: 9.4, lw: 3 });
    else if (k === 5) body = bush(r, { ...LEAF[5], aspect: form % 2 ? 0.54 : 0.62 });
    else if (k < 8) body = bush(r, { ...LEAF[k], aspect: [0.66, 0.6, 0.72, 0.64, 0.7, 0.58][form % 6], small: form % 3 === 1 ? 0.86 : 1 });
    else if (k === 11) body = bare(r, 'y');
    else if (k === 10) body = bare(r, 'up');
    else if (k < 10) body = bare(r, 'twin');
    else body = k % 2 ? drop(r, SNOW, { w: 8 }) : bush(r, { ...SNOW, aspect: 0.8 }, { rx: 13.2 + r() * 1.6 });
    return wrap('rgTree', body, 0.55, { lum: 1, grain: k >= 12 ? 0.04 : 0.13 });
  };
  /** rgFir: v % 8: 0–3 dunkle Stufentanne, 4–7 verschneit; v / 8 = weitere Form. */
  const firSym = (v) => wrap('rgFir', fir(mulberry((v % 8) * 53 + Math.floor(v / 8) * 331 + 9), v % 8 >= 4), 0.5, { lum: 1, grain: v % 8 >= 4 ? 0.05 : 0.09 });
  /** rgTreeDead: v % 8: 0–3 kahler Baum (0/1 zweistämmig), 4–7 kleiner gelbgrüner Strauch. */
  const deadSym = (v) => {
    const k = v % 8;
    const r = mulberry((8 + (k % 4)) * 131 + Math.floor(v / 8) * 977 + 5);
    return wrap('rgTreeDead', k < 4 ? bare(r, k < 2 ? 'twin' : k === 3 ? 'y' : 'up') : shrub(mulberry(v * 71 + 3)), 0.5, { lum: 1, grain: 0.08 });
  };
  /** rgTreeSnow: v % 2: 0 rund, 1 spitz; v / 2 = weitere Form. */
  const snowSym = (v) => {
    const r = mulberry((12 + (v % 2)) * 131 + Math.floor(v / 2) * 977 + 5);
    return wrap('rgTreeSnow', v % 2 ? drop(r, SNOW, { w: 8 }) : bush(r, { ...SNOW, aspect: 0.8 }, { rx: 13.2 + r() * 1.6 }), 0.5, { lum: 1, grain: 0.04 });
  };
  return { tree, fir: firSym, treeDead: deadSym, treeSnow: snowSym };
}

// --- Gebirge, Fels und Stein ---------------------------------------------------------------------------------------------
/**
 * Massige Berge mit dunkler Pinselkontur: breit hingelagerte Rücken, die einander überdecken; geschwungener Hauptgrat
 * vom Gipfel bis zum Fuß, Nebengrate als gebogene Keile, helle Lichtflanke links und dunkle Schattenflanke rechts; der
 * Fuß läuft unregelmäßig in den Boden aus. Braun: oben cremefarbener Fels, zur Mitte sandfarben, am Fuß grün lasiert
 * (rust: rostrote Flanken). Schnee: runde Kuppen und Schultern in Blaugrau mit weißer Kappe, kräftige Petrol-Kontur.
 */
function rockArt(K) {
  const { P, F, L, shade, clip, blur, lobes, wrap, f1, mulberry, poly, tube, lerp, jag, lin, id, INK, tone } = K;
  const ROCK = {
    // an der Vorlage gemessene Töne: Lichtflanke oben cremefarbener Fels, zur Mitte sandfarben, am Fuß oliv; die
    // Schattenflanke braun (kräftiger Gegensatz wie gemalt); Grün nur als Lasur am Fuß
    brown: { top: '#cfc3a4', lit: '#aaa180', mid: '#8b8662', foot: '#6f7848', sh: '#4f4424', shTop: '#6e5e38', shFoot: '#3b3516', line: '#33290f', lw: 1.9 },
    rust: { top: '#d6bc98', lit: '#b0946c', mid: '#9a7448', foot: '#76703f', sh: '#7a542c', shTop: '#8e6236', shFoot: '#56401e', line: '#3a2410', lw: 1.9 },
    stone: { top: '#d6caae', lit: '#c4b799', mid: '#a89c7c', foot: '#8c8264', sh: '#655a40', shTop: '#847959', shFoot: '#4e4432', line: '#2e2616', lw: 1.5, green: '#7a7c52' },
    snow: { top: '#dfe4ea', lit: '#c3c8d2', mid: '#a6abba', foot: '#b9bdc8', sh: '#74818c', shTop: '#8e98a6', shFoot: '#909aa6', line: '#245063', lw: 2.5 },
  };
  /** Fleckige Struktur (Schnee auf Fels, Bewuchs) als Rauschen. */
  const mottle = (box, col, freq, cut, seed, op) => {
    const k = id();
    return `<filter id="${k}" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  9 0 0 0 ${f1(-9 * cut)}" result="a"/><feComposite in="SourceGraphic" in2="a" operator="in"/></filter><rect x="${f1(box[0])}" y="${f1(box[1])}" width="${f1(box[2])}" height="${f1(box[3])}" fill="${col}" filter="url(#${k})" opacity="${op}"/>`;
  };
  /**
   * Ein Bergrücken: Fuß x0 … x1 auf Höhe by, Gipfel (ax, ay). kind: brown | rust | stone | snow. Massig statt spitz: die
   * Flanken wölben sich nach außen (Schnee: runde Schultern und Kuppe; Fels: fast gerade, mit einem Absatz), der
   * Hauptgrat läuft geschwungen vom Gipfel zum Fuß, Nebengrate zweigen als gebogene Keile nach beiden Seiten ab; links
   * Licht, rechts Schatten, unten bewachsen. o.fade: Anteil der Höhe, über den der Fuß unregelmäßig in den Boden ausläuft
   * (kleiner für Rücken hinter anderen), o.round: Wölbung der Flanken, o.ridge: Versatz des Gratfußes.
   */
  const crag = (r, x0, x1, by, ax, ay, kind, o = {}) => {
    const pal = ROCK[kind];
    const snow = kind === 'snow';
    const W = x1 - x0;
    const H = by - ay;
    const cap = snow ? W * (o.cap ?? 0.05 + r() * 0.03) : W * 0.008;
    const flank = (fx, sg) => {
      const hwF = Math.abs(fx - ax);
      const p = o.round ?? (snow ? 1.7 + r() * 0.5 : 1.1 + r() * 0.22);
      const n = snow ? 6 : 5;
      const step = 1 + Math.floor(r() * (n - 2));
      const pts = [];
      for (let k = 0; k < n; k++) {
        const t = k / n;
        let x = ax + sg * (cap + (hwF - cap) * (1 - t ** p));
        let y = by - H * t;
        if (k) {
          x += (r() - 0.5) * W * (snow ? 0.022 : 0.034);
          y += (r() - 0.5) * H * (snow ? 0.022 : 0.03);
        }
        pts.push([x, y]);
        // Absatz: die Flanke springt ein Stück nach innen und steigt kurz steil
        if (k === step) pts.push([x - sg * W * (0.018 + r() * 0.024), y - H * (0.05 + r() * 0.03)]);
      }
      return pts;
    };
    const left = flank(x0, -1);
    const right = flank(x1, 1).reverse();
    const top = snow ? [[ax - cap, ay + H * 0.03], [ax + cap * 0.2, ay], [ax + cap, ay + H * 0.035]] : [[ax, ay]];
    const sil = [...left, ...top, ...right];
    const lineD = K.smoothD(sil, snow ? 0.1 : 0.55, false);
    const silD = `${lineD} L${P(x1 + 1, by + 2)} L${P(x0 - 1, by + 2)}Z`;
    // Hauptgrat: vom Gipfel in einem S zum Fuß, etwas rechts der Mitte auslaufend
    const NR = 8;
    const rs = snow ? [ax + cap * 0.5, ay + H * 0.015] : [ax, ay];
    const rEnd = ax + (x1 - ax) * (0.16 + r() * 0.2) + (o.ridge || 0);
    const sw = W * (0.03 + r() * 0.03) * (r() < 0.5 ? 1 : -1);
    const ridge = [];
    for (let k = 0; k <= NR; k++) {
      const t = k / NR;
      ridge.push([rs[0] + (rEnd - rs[0]) * t ** 1.3 + Math.sin(t * Math.PI * 1.6) * sw + (k && k < NR ? (r() - 0.5) * W * 0.02 : 0), rs[1] + (by + 1 - rs[1]) * t]);
    }
    const shadeP = poly([...ridge, ...right.slice().reverse(), ...(snow ? [top[2]] : [])]);
    const gl = id();
    const gs = id();
    let inner = `<linearGradient id="${gl}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(ay)}" x2="0" y2="${f1(by)}"><stop offset="0" stop-color="${pal.top}"/><stop offset="${snow ? 0.3 : 0.24}" stop-color="${pal.lit}"/><stop offset="${snow ? 0.66 : 0.6}" stop-color="${pal.mid}"/><stop offset="1" stop-color="${pal.foot}"/></linearGradient>`;
    inner += `<linearGradient id="${gs}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(ay)}" x2="0" y2="${f1(by)}"><stop offset="0" stop-color="${pal.shTop}"/><stop offset=".4" stop-color="${pal.sh}"/><stop offset="1" stop-color="${pal.shFoot}"/></linearGradient>`;
    inner += `<rect x="${f1(x0 - 2)}" y="${f1(ay - 2)}" width="${f1(W + 4)}" height="${f1(H + 6)}" fill="url(#${gl})"/>${snow ? blur(`<path d="${shadeP}" fill="url(#${gs})" opacity=".85"/>`, 1.6) : `<path d="${shadeP}" fill="url(#${gs})"/>`}`;
    const box = [x0 - 2, ay - 2, W + 4, H + 4];
    if (snow) {
      // Schnee: oben eine weiche weiße Kappe und wenige größere Tupfer, keine gleichmäßige Sprenkelung
      inner += blur(`<ellipse cx="${f1(ax - W * 0.07)}" cy="${f1(ay + H * 0.2)}" rx="${f1(W * 0.2)}" ry="${f1(H * 0.19)}" fill="#fff" opacity=".55"/><ellipse cx="${f1(ax + W * 0.12)}" cy="${f1(ay + H * 0.16)}" rx="${f1(W * 0.1)}" ry="${f1(H * 0.12)}" fill="#fff" opacity=".4"/>`, 2.4);
      inner += mottle([box[0], box[1], box[2], box[3] * 0.62], '#ffffff', 0.2, 0.57, Math.floor(r() * 80) + 3, 0.42) + mottle(box, '#7c8894', 0.12, 0.6, Math.floor(r() * 80) + 9, 0.2);
    } else {
      // Bewuchs: grüne Lasur nur am Fuß; darüber fleckiger Fels
      inner += mottle(box, pal.top, 0.2, 0.58, Math.floor(r() * 80) + 3, 0.26) + mottle(box, pal.shFoot, 0.3, 0.62, Math.floor(r() * 80) + 9, 0.2);
      inner += blur(`<ellipse cx="${f1((x0 + ax) / 2 - W * 0.02)}" cy="${f1(by - H * 0.16)}" rx="${f1((ax - x0) * 0.66)}" ry="${f1(H * 0.3)}" fill="${pal.green || '#5c7a3c'}" opacity=".72"/><ellipse cx="${f1((ax + x1) / 2 + W * 0.04)}" cy="${f1(by - H * 0.12)}" rx="${f1((x1 - ax) * 0.6)}" ry="${f1(H * 0.22)}" fill="${pal.green ? '#5e6040' : '#46602c'}" opacity=".55"/>`, 2.6);
    }
    // Nebengrate: vom Hauptgrat erst an ihm entlang hinab, dann hinaus zur Flanke (hängender Bogen), spitz auslaufend;
    // unter jedem ein weicher Schatten, der die Fläche in Facetten teilt
    let ribs = '';
    let soft = '';
    const rib = (t0, sg, len) => {
      const a = ridge[Math.min(NR - 1, Math.max(1, Math.round(t0 * NR)))];
      const fx = sg < 0 ? x0 : x1;
      const tt = Math.max(0.03, (1 - t0) * (0.2 + r() * 0.3));
      const e0 = [fx + (ax - fx) * tt, by - H * tt];
      const e = lerp(a, e0, len);
      const c = [a[0] + (e[0] - a[0]) * (0.2 + r() * 0.15), a[1] + (e[1] - a[1]) * (0.66 + r() * 0.2)];
      const pts = [];
      for (let q = 0; q <= 5; q++) {
        const u = q / 5;
        pts.push([(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * c[0] + u * u * e[0] + (q && q < 5 ? (r() - 0.5) * W * 0.008 : 0), (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * c[1] + u * u * e[1]]);
      }
      ribs += `<path d="${tube(pts, (u) => pal.lw * 0.6 * (1 - u) ** 0.8 + 0.12)}" fill="${pal.line}"/>`;
      soft += `<path d="${poly(pts, false)}" fill="none" stroke="${sg < 0 ? pal.mid : pal.shFoot}" stroke-width="${f1(H * 0.075)}" stroke-linecap="round" opacity="${sg < 0 ? 0.6 : 0.5}" transform="translate(${f1(W * 0.014)} ${f1(H * 0.04)})"/>`;
    };
    const nl = 2 + (r() < 0.6 ? 1 : 0);
    for (let k = 0; k < nl; k++) rib(0.14 + (k / nl) * 0.62 + r() * 0.08, -1, 0.6 + r() * 0.3);
    const nr = 2 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < nr; k++) rib(0.2 + (k / nr) * 0.56 + r() * 0.08, 1, 0.58 + r() * 0.3);
    inner += blur(soft, 1.4) + ribs;
    inner += `<path d="${tube(ridge, (u) => pal.lw * (snow ? 0.8 : 0.72) * (1 - u * 0.8) + 0.18)}" fill="${pal.line}"/>`;
    let body = `${clip(silD, inner)}${L(lineD, pal.line, pal.lw)}`;
    const fade = o.fade ?? 0.26;
    if (fade > 0) {
      const g = id();
      const m = id();
      // Fuß läuft aus – nicht als gerade Kante: dunkle Flecken in der Maske reißen ihn unregelmäßig auf
      let torn = '';
      for (let k = 0; k < 4; k++) torn += `<ellipse cx="${f1(x0 + W * (0.06 + (0.88 * (k + r())) / 4))}" cy="${f1(by - H * fade * (0.1 + r() * 0.55))}" rx="${f1(W * (0.05 + r() * 0.06))}" ry="${f1(H * fade * (0.25 + r() * 0.3))}" fill="#000" opacity=".6"/>`;
      body = `<defs><linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(by - H * fade)}" x2="0" y2="${f1(by + 0.5)}"><stop offset="0" stop-color="#fff"/><stop offset=".8" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="${m}" maskUnits="userSpaceOnUse" x="${f1(x0 - 8)}" y="${f1(ay - 8)}" width="${f1(W + 16)}" height="${f1(H + 16)}"><rect x="${f1(x0 - 8)}" y="${f1(ay - 8)}" width="${f1(W + 16)}" height="${f1(H + 16)}" fill="url(#${g})"/>${blur(torn, 1.3)}</mask></defs><g mask="url(#${m})">${body}</g>`;
    }
    return body;
  };
  /**
   * rgMountain: v % 6 = Form, v ≥ 6 verschneit. Jede Form ist ein breit hingelagerter Berg mit ein, zwei kleineren
   * Rücken davor oder dahinter (Inhalt Breite : Höhe): 0 Gipfel links der Mitte mit Schulter rechts (1,4), 1 Gipfel mit
   * Rücken rechts hinten und links vorn (1,5), 2 ein einzelner steiler Berg (1,05; braun: rostrot), 3 Gipfel rechts der
   * Mitte mit Schulter links (1,4), 4 braun: einzelner Berg mit kleinem Rücken rechts vorn (1,05), verschneit: breite,
   * niedrige Kuppe mit zwei Vorbergen (1,7), 5 braun: steiler rostroter Berg mit Rücken dahinter (1,05), verschneit:
   * breite Kuppe links der Mitte (1,7).
   */
  const mountain = (v) => {
    const form = ((v % 6) + 6) % 6;
    const snow = v >= 6;
    const r = mulberry(form * 131 + (snow ? 17 : 3));
    const [w, hh] = K.SIZE('rgMountain');
    const by = hh - 2;
    const kind = snow ? 'snow' : form === 2 || form === 5 ? 'rust' : 'brown';
    const k2 = snow ? 'snow' : 'brown';
    let b = '';
    if (form === 0) b = crag(r, w * 0.5, w - 1, by - 3, w * 0.78, hh * 0.42, k2, { fade: 0.2 }) + crag(r, 1, w * 0.88, by, w * 0.42, hh * 0.06, kind);
    else if (form === 1) b = crag(r, w * 0.52, w - 1, by - 2, w * 0.8, hh * 0.5, k2, { fade: 0.2 }) + crag(r, w * 0.08, w * 0.9, by, w * 0.47, hh * 0.1, kind) + crag(r, 1, w * 0.4, by, w * 0.17, hh * 0.56, k2, { fade: 0.24 });
    else if (form === 2) b = crag(r, w * 0.12, w * 0.88, by, w * 0.47, 3, kind);
    else if (form === 3) b = crag(r, 1, w * 0.5, by - 3, w * 0.22, hh * 0.4, k2, { fade: 0.2 }) + crag(r, w * 0.12, w - 1, by, w * 0.6, hh * 0.06, kind);
    else if (snow && form === 4) b = crag(r, w * 0.14, w - 1, by - 2, w * 0.5, hh * 0.21, kind, { fade: 0.2 }) + crag(r, 1, w * 0.42, by, w * 0.2, hh * 0.52, kind) + crag(r, w * 0.6, w - 1, by, w * 0.8, hh * 0.56, kind);
    else if (snow) b = crag(r, w * 0.5, w - 1, by - 3, w * 0.76, hh * 0.44, kind, { fade: 0.2 }) + crag(r, 1, w * 0.86, by, w * 0.44, hh * 0.21, kind) + crag(r, w * 0.56, w * 0.98, by, w * 0.76, hh * 0.6, kind);
    else if (form === 4) b = crag(r, w * 0.14, w * 0.86, by, w * 0.44, hh * 0.04, kind) + crag(r, w * 0.5, w * 0.9, by, w * 0.72, hh * 0.6, k2, { fade: 0.24 });
    else b = crag(r, w * 0.48, w * 0.9, by - 3, w * 0.72, hh * 0.46, k2, { fade: 0.2 }) + crag(r, w * 0.14, w * 0.84, by, w * 0.42, 2.5, kind);
    return wrap('rgMountain', b, 0.7, { lum: 1, grain: 0.13 });
  };
  /** rgPeak: großes verschneites Massiv – Hauptkuppe, Nebengipfel links hinten, Schulter rechts, davor vier Vorberge. */
  const peak = (v) => {
    const r = mulberry(v * 77 + 9);
    const [w, hh] = K.SIZE('rgPeak');
    const by = hh - 3;
    let b = crag(r, 2, w * 0.34, by - 24, w * 0.13, hh * 0.3, 'snow', { fade: 0.12 }) + crag(r, w * 0.08, w * 0.46, by - 18, w * 0.25, hh * 0.2, 'snow', { fade: 0.12 });
    b += crag(r, w * 0.5, w - 2, by - 9, w * 0.72, hh * 0.32, 'snow', { fade: 0.16 });
    b += crag(r, w * 0.12, w * 0.84, by - 4, w * 0.45, hh * 0.08, 'snow', { fade: 0.2, cap: 0.1, round: 2.3 });
    b += crag(r, 1, w * 0.3, by, w * 0.14, hh * 0.54, 'snow') + crag(r, w * 0.2, w * 0.5, by, w * 0.36, hh * 0.64, 'snow') + crag(r, w * 0.42, w * 0.72, by, w * 0.57, hh * 0.68, 'snow') + crag(r, w * 0.64, w * 0.97, by, w * 0.8, hh * 0.72, 'snow');
    return wrap('rgPeak', b, 0.8, { lum: 1, grain: 0.1 });
  };

  /** Höhle: brauner, gewölbter Höhlenmund aus Erdschichten mit dunklem Schlund (an einen Bergfuß setzen). */
  const cave = () => {
    const [w, hh] = K.SIZE('rgCave');
    const r = mulberry(17);
    const yb = hh - 3;
    const cx = w * 0.5;
    let b = shade(w * 0.52, yb, w * 0.46, 2.8, 0.3);
    const g = lin('#a08462', '#5e4630', 'v');
    const arch = (rx, ry, n) => {
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const a = Math.PI + (i / n) * Math.PI;
        pts.push([cx + Math.cos(a) * rx * (1 + (r() - 0.5) * 0.08), yb + Math.sin(a) * ry * (1 + (r() - 0.5) * 0.1)]);
      }
      return pts;
    };
    const outer = arch(w * 0.46, hh * 0.8, 9);
    b += `<defs>${g.def}</defs>${F(lobes([...outer, [w * 0.92, yb + 1], [w * 0.08, yb + 1]], 0.12, r), g.url, 1.2, '#2e2014')}`;
    b += L(poly(arch(w * 0.38, hh * 0.64, 8), false), '#4a3624', 0.9, ' opacity=".8"') + L(poly(arch(w * 0.31, hh * 0.5, 7), false), '#3a2a1c', 0.9, ' opacity=".8"');
    const hole = lin('#2a1c12', '#0c0806', 'v');
    b += `<defs>${hole.def}</defs>${F(poly([...arch(w * 0.24, hh * 0.4, 8), [cx + w * 0.24, yb], [cx - w * 0.24, yb]]), hole.url, 0.9, '#1c120a')}`;
    b += L(`M${P(cx - w * 0.36, yb - hh * 0.3)} Q${P(cx - w * 0.2, yb - hh * 0.68)} ${P(cx + w * 0.05, yb - hh * 0.72)}`, '#d2b88e', 1, ' opacity=".6"');
    return wrap('rgCave', b, 0.5);
  };

  /**
   * Zwergentor: grau-beiger Felsstock mit spitzem Zahn, darin drei Tore – das große unten rechts (zurückgesetzte Wand
   * mit gestuftem Portal und Holztor, Rampe davor), zwei kleinere weiter oben links; alle zwischen sich verjüngenden
   * Steinpfeilern mit goldenen Kappen.
   */
  const dwarfHold = () => {
    const [w, hh] = K.SIZE('rgDwarfHold');
    const r = mulberry(23);
    const by = hh - 3;
    let b = crag(r, w * 0.26, w - 2, by, w * 0.61, hh * 0.2, 'stone', { fade: 0.18 });
    b += crag(r, 2, w * 0.72, by, w * 0.32, hh * 0.44, 'stone', { fade: 0.2 });
    b += crag(r, w * 0.42, w * 0.98, by, w * 0.76, hh * 0.52, 'stone', { fade: 0.2 });
    const LN = '#231a14';
    const sg = lin('#a6a49c', '#74716a', 'h');
    b += `<defs>${sg.def}</defs>`;
    // Pfeiler: unten breit, oben schmal, Lichtseite links, Goldkappe
    const pillar = (x, yb, pw, ph) => {
      const tw = pw * 0.62;
      const front = [[x, yb], [x + (pw - tw) * 0.35, yb - ph], [x + (pw - tw) * 0.35 + tw, yb - ph], [x + pw, yb]];
      const side = [[x + pw, yb], [x + (pw - tw) * 0.35 + tw, yb - ph], [x + (pw - tw) * 0.35 + tw + pw * 0.3, yb - ph - pw * 0.14], [x + pw * 1.36, yb - pw * 0.16]];
      const capH = ph * 0.16;
      const cap = [[front[1][0] - 0.3, front[1][1] + capH], [front[1][0], front[1][1] - capH * 0.3], [front[2][0], front[2][1] - capH * 0.3], [side[2][0], side[2][1] - capH * 0.3], [side[2][0] + 0.3, side[2][1] + capH], [front[2][0] + 0.2, front[2][1] + capH]];
      return `${F(poly(side), '#55524c', 0.8, LN)}${F(poly(front), sg.url, 0.8, LN)}${F(poly(cap), '#e0a52e', 0.7, LN)}${L(`M${P(front[2][0], front[2][1] - capH * 0.3)} L${P(front[2][0] + 0.2, front[2][1] + capH)}`, '#8a5a12', 0.6)}`;
    };
    // Tor: zurückgesetzte Wand zwischen zwei Pfeilern, Portal mit abgeschrägtem Sturz in drei Stufen, Holztor
    const gate = (x, yb, gw, gh) => {
      const pw = gw * 0.17;
      const wall = [[x + pw * 0.7, yb - gh * 0.04], [x + pw * 0.9, yb - gh * 0.86], [x + gw - pw * 0.6, yb - gh * 0.86], [x + gw - pw * 0.5, yb - gh * 0.04]];
      let t = F(poly(wall), '#6a665e', 0.8, LN);
      // Zinnenband
      t += L(`M${P(wall[1][0], wall[1][1] + gh * 0.1)} L${P(wall[2][0], wall[2][1] + gh * 0.1)}`, '#45423c', 0.7);
      const cx = x + gw * 0.52;
      for (const [k, col] of [[1, '#8a8882'], [0.78, '#5a5750'], [0.58, '#3c3934']]) {
        const dw = gw * 0.42 * k;
        const dh = gh * 0.62 * k;
        t += F(poly([[cx - dw / 2, yb - gh * 0.03], [cx - dw / 2, yb - dh * 0.78], [cx - dw * 0.3, yb - dh], [cx + dw * 0.3, yb - dh], [cx + dw / 2, yb - dh * 0.78], [cx + dw / 2, yb - gh * 0.03]]), col, 0.7, LN);
      }
      const dw = gw * 0.15;
      t += F(poly([[cx - dw / 2, yb - gh * 0.03], [cx - dw / 2, yb - gh * 0.26], [cx, yb - gh * 0.32], [cx + dw / 2, yb - gh * 0.26], [cx + dw / 2, yb - gh * 0.03]]), '#6a4424', 0.6, LN);
      // Rampe
      t += F(poly([[cx - gw * 0.2, yb - gh * 0.02], [cx + gw * 0.2, yb - gh * 0.02], [cx + gw * 0.3, yb + gh * 0.08], [cx - gw * 0.26, yb + gh * 0.08]]), '#8c8a82', 0.7, LN);
      t += pillar(x, yb + gh * 0.04, pw, gh * 0.98) + pillar(x + gw - pw * 1.15, yb, pw, gh * 0.92);
      return t;
    };
    b += gate(w * 0.205, hh * 0.77, w * 0.12, hh * 0.2);
    b += gate(w * 0.385, hh * 0.68, w * 0.16, hh * 0.23);
    b += gate(w * 0.56, by - 3, w * 0.29, hh * 0.36);
    // Geröll am Fuß
    let st = '';
    for (let k = 0; k < 9; k++) st += `<ellipse cx="${f1(w * 0.2 + r() * w * 0.6)}" cy="${f1(by - 2 - r() * 4)}" rx="${f1(1 + r() * 1.4)}" ry="${f1(0.7 + r() * 0.7)}" fill="#9a8c76" stroke="${LN}" stroke-width=".4"/>`;
    return wrap('rgDwarfHold', b + st, 0.6, { lum: 1, grain: 0.12 });
  };

  /**
   * Klippe / dunkle Erdkante: dunkelbraune, flügelartige Kante mit scharfer Oberkante, nach unten weich auslaufend, mit
   * hängenden Wurzel-Rissen und einem aufragenden Horn am äußeren Ende. v: 0 beide Flügel, 1 nur links, 2 nur rechts.
   */
  const cliff = (v) => {
    const [w, hh] = K.SIZE('rgCliff');
    const r = mulberry(7 + (v % 3));
    const g = id();
    let b = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3220"/><stop offset=".6" stop-color="#5e4428"/><stop offset="1" stop-color="#6c5030"/></linearGradient></defs>`;
    const wing = (sg) => {
      const cx = w / 2;
      const X = (u) => cx + sg * u * (w / 2 - 3);
      // Oberkante: von der Mitte (tief) nach außen ansteigend bis zum Horn
      const topE = [[X(0), hh * 0.52], [X(0.16), hh * 0.44], [X(0.3), hh * 0.5], [X(0.46), hh * 0.36], [X(0.62), hh * 0.34], [X(0.76), hh * 0.24], [X(0.86), hh * 0.2], [X(0.93), hh * 0.04], [X(1), hh * 0.3]];
      const top = [topE[0]];
      for (let i = 1; i < topE.length; i++) top.push(...jag(topE[i - 1], topE[i], 2, 0.9, r), topE[i]);
      // Abbruchkante: ein schmales dunkles Band unter der Oberkante (in der Mitte am stärksten, zu den Hörnern dünn) –
      // darunter liegt wieder Land, nur ein weicher Schatten fällt darauf
      const low = [];
      for (let i = topE.length - 1; i >= 0; i--) {
        const u = i / (topE.length - 1);
        low.push([topE[i][0] + (r() - 0.5) * 1.4, topE[i][1] + hh * (0.2 - 0.13 * u) * (i === topE.length - 1 ? 0.2 : 1) + (r() - 0.5) * 2]);
      }
      const band = poly([...top, ...low]);
      let t = blur(`<path d="${band}" fill="#1a1408" opacity=".34" transform="translate(0 ${f1(hh * 0.07)})"/>`, 1.8);
      t += `<path d="${band}" fill="url(#${g})"/>`;
      t += L(poly(top, false), '#2c1c10', 1.5) + L(poly(low, false), '#2c1c10', 0.7, ' opacity=".6"');
      // Risse und Wurzeln: von der Kante schräg nach unten außen, verzweigt
      let d = '';
      for (const u of [0.08, 0.3, 0.52, 0.7, 0.88]) {
        const a = [X(u), hh * (0.5 - u * 0.24)];
        const e = [X(u + 0.05 + r() * 0.06), a[1] + hh * (0.24 + r() * 0.16) * (1 - u * 0.5)];
        const m = jag(a, e, 3, 1.6, r);
        d += `M${P(a[0], a[1])} ${m.map((q) => `L${P(q[0], q[1])}`).join(' ')} L${P(e[0], e[1])}`;
        if (r() < 0.7) d += ` M${P(m[1][0], m[1][1])} l${f1(-sg * (2 + r() * 3))} ${f1(2.5 + r() * 3)}`;
      }
      return t + L(d, '#2c1c10', 0.9, ' opacity=".8"');
    };
    const k = v % 3;
    if (k !== 2) b += wing(-1);
    if (k !== 1) b += wing(1);
    return wrap('rgCliff', b, 0.8);
  };

  /**
   * Krater: unregelmäßig aufgerissenes Loch – hinten eine Wand aus gekippten Erdschollen (oben heller Rand), darunter
   * der dunkle Schlund mit grauen Steinplatten, die vordere Kante offen: Risse und Platten laufen ins Gras aus; ringsum
   * verstreute Brocken. Links läuft er spitz aus.
   */
  const crater = () => {
    const [w, hh] = K.SIZE('rgCrater');
    const r = mulberry(5);
    const cx = w / 2;
    const cy = hh * 0.42;
    const RX = 31;
    const RY = 14;
    const N = 7;
    // hintere Kante von links nach rechts
    const rim = [];
    for (let k = 0; k <= N; k++) {
      const a = Math.PI * (1.04 - (k / N) * 1.08);
      const q = 0.7 + r() * 0.5;
      rim.push([cx + Math.cos(a) * RX * (k === 0 ? 1.14 : k === N ? 0.96 : q), cy - Math.sin(a) * RY * q - (k && k < N ? r() * 3.6 : 0)]);
    }
    // Fuß der hinteren Wand (Oberkante des Schlunds) und vordere Kante des Schlunds
    const mid = rim.map(([x, y]) => [cx + (x - cx) * 0.76 + (r() - 0.5) * 2, y + (cy + 3 - y) * (0.6 + r() * 0.22)]);
    const low = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      low.push([rim[N][0] + (rim[0][0] - rim[N][0]) * t + (r() - 0.5) * 3, cy + 5 + Math.sin(t * Math.PI) * 4.6 + (r() - 0.5) * 2.6]);
    }
    let b = blur(`<ellipse cx="${f1(cx)}" cy="${f1(cy + 9)}" rx="${f1(RX * 0.9)}" ry="9" fill="#5c4630" opacity=".42"/>`, 2.6);
    // Schollen der hinteren Wand: abwechselnd Licht und Schatten, dazwischen dunkle Fugen
    const tones = ['#826f54', '#6a5840', '#8a6f52', '#5c4b35', '#917c5e', '#64523a', '#7a674c'];
    let joints = '';
    for (let k = 0; k < N; k++) {
      b += `<path d="${poly([rim[k], rim[k + 1], mid[k + 1], mid[k]])}" fill="${tones[k % tones.length]}"/>`;
      if (k) joints += `M${P(rim[k][0], rim[k][1])} L${P(mid[k][0], mid[k][1])}`;
      const m0 = lerp(rim[k], rim[k + 1], 0.3 + r() * 0.4);
      const m1 = lerp(mid[k], mid[k + 1], 0.3 + r() * 0.4);
      joints += `M${P(...lerp(m0, m1, 0.2))} L${P(...lerp(m0, m1, 0.6 + r() * 0.3))}`;
    }
    // Schlund mit Steinplatten an der Rückwand
    const holeD = poly([...mid, ...low]);
    let slabs = '';
    for (let k = 0; k < 4; k++) {
      // wenige, ungleich breite Platten, links der Mitte gehäuft
      const x = cx - 16 + r() * 9 + k * (3.5 + r() * 4);
      const y0 = cy - 3 + r() * 4;
      const hgt = 4 + r() * 6;
      const sw = 2.6 + r() * 3;
      slabs += `<path d="${poly([[x, y0], [x + sw, y0 + 0.6 - r()], [x + sw * 0.92, y0 + hgt], [x + 0.3, y0 + hgt - r() * 1.6]])}" fill="${k % 2 ? '#8a8272' : '#6a665c'}" stroke="#2a2216" stroke-width=".5"/><path d="${poly([[x + 0.4, y0 + 0.4], [x + sw * 0.34, y0 + 0.6], [x + sw * 0.3, y0 + hgt * 0.6], [x + 0.5, y0 + hgt * 0.5]])}" fill="#b8b09e" opacity=".45"/>`;
    }
    b += `<path d="${holeD}" fill="#3d331e"/>${clip(holeD, `${slabs}${blur(`<ellipse cx="${f1(cx)}" cy="${f1(cy + 8)}" rx="${f1(RX * 0.7)}" ry="4.5" fill="#241c10" opacity=".8"/>`, 1.4)}`)}`;
    b += L(joints, '#33271a', 0.7, ' opacity=".8"') + L(poly(mid, false), '#2c2216', 0.8);
    // hintere Kante: dunkle Kontur, darunter ein heller Saum; an den Enden zum Schlund geschlossen
    b += L(poly(rim.map(([x, y]) => [x, y + 1.1]), false), '#b9a47e', 0.8, ' opacity=".6"') + L(`${poly(rim, false)} M${P(...rim[0])} L${P(...low[6])} M${P(...rim[N])} L${P(...low[0])}`, '#2e2212', 0.9);
    // vordere Kante offen: Risse und hängende Platten laufen ins Gras aus
    let streaks = '';
    let plates = '';
    for (let k = 0; k < 12; k++) {
      const p = lerp(low[Math.floor(r() * 6)], low[Math.floor(r() * 6) + 1], r());
      streaks += `M${P(p[0], p[1] - 0.5)} l${f1((r() - 0.5) * 1.8)} ${f1(3 + r() * 6.5)}`;
    }
    let streaks2 = '';
    for (let k = 0; k < 9; k++) {
      const p = lerp(low[Math.floor(r() * 6)], low[Math.floor(r() * 6) + 1], r());
      streaks2 += `M${P(p[0], p[1] - 1)} l${f1((r() - 0.5) * 2.2)} ${f1(2 + r() * 4)}`;
    }
    for (let k = 0; k < 3; k++) {
      // liegende Steine an der vorderen Kante
      const p = lerp(low[1 + k * 2], low[2 + k * 2], 0.2 + r() * 0.6);
      const q = 1.5 + r() * 1.3;
      const y = p[1] + 1 + r() * 2.5;
      plates += F(poly([[p[0] - q, y + q * 0.3], [p[0] - q * 0.5, y - q * 0.7], [p[0] + q * 0.6, y - q * 0.8], [p[0] + q, y], [p[0] + q * 0.4, y + q * 0.6]]), k % 2 ? '#a69c88' : '#8e846f', 0.45, '#3a2a1c');
    }
    b += L(streaks, '#6a563c', 0.8, ' opacity=".7"') + L(streaks2, '#8c7654', 1.1, ' opacity=".6"') + plates;
    // Risse von der hinteren Kante ins Gras, Brocken ringsum
    let cracks = '';
    for (let k = 1; k < N; k++) if (r() < 0.75) cracks += `M${P(...rim[k])} l${f1((r() - 0.5) * 5)} ${f1(-1.6 - r() * 3)}`;
    cracks += `M${P(...rim[0])} l${f1(-3 - r() * 3)} ${f1((r() - 0.5) * 2)} M${P(...rim[N])} l${f1(3 + r() * 3)} ${f1((r() - 0.5) * 2)}`;
    b += L(cracks, '#3a2c18', 0.7, ' opacity=".8"');
    let rocks = '';
    for (let k = 0; k < 9; k++) {
      const a = r() * 6.283;
      const d = 1.08 + r() * 0.24;
      const x = cx + Math.cos(a) * RX * d;
      const y = cy + 4 + Math.sin(a) * (RY + 6) * d;
      const q = 0.8 + r() * 1.1;
      rocks += F(poly([[x - q, y], [x - q * 0.3, y - q * 0.9], [x + q, y - q * 0.4], [x + q * 0.6, y + q * 0.6]]), k % 2 ? '#bcb2a0' : '#9a917e', 0.45, '#3a2a1c');
    }
    return wrap('rgCrater', b + rocks, 0.7, { lum: 1, grain: 0.13 });
  };

  /** Steinkreis: zwei Trilithen (zwei Tragsteine mit Deckstein) und drei, vier stehende Steine, grauviolett. */
  const stones = () => {
    const [w, hh] = K.SIZE('rgStones');
    const r = mulberry(11);
    const yb = hh - 3;
    const g = lin('#a09ca8', '#66626e', 'h');
    let b = `<defs>${g.def}</defs>${shade(w * 0.5, yb, w * 0.48, 2.6, 0.3)}`;
    const stone = (x, sw, sh2, lean = 0) => F(poly([[x - sw / 2, yb], [x - sw * 0.4 + lean, yb - sh2 * 0.9], [x - sw * 0.1 + lean, yb - sh2], [x + sw * 0.34 + lean, yb - sh2 * 0.94], [x + sw / 2, yb]]), g.url, 0.8, '#231c20') + L(`M${P(x + sw * 0.12 + lean, yb - sh2 * 0.8)} L${P(x + sw * 0.2, yb - 1)}`, '#4e4a56', 0.5, ' opacity=".7"');
    const lintel = (x0, x1, y, t) => F(poly([[x0 - 1, y], [x0 - 0.4, y - t], [x1 + 0.6, y - t * 1.15], [x1 + 1.2, y - t * 0.1]]), '#8e8a98', 0.8, '#231c20');
    // hinten stehende Steine
    b += stone(w * 0.08, 3, 5) + stone(w * 0.93, 3, 6.5, 0.3);
    // Trilith links (groß) und rechts (kleiner)
    b += stone(w * 0.2, 4.4, 11) + stone(w * 0.38, 4.2, 11.4, -0.3) + lintel(w * 0.16, w * 0.42, yb - 11, 3);
    b += stone(w * 0.56, 3.8, 9) + stone(w * 0.7, 3.6, 9, 0.2) + lintel(w * 0.52, w * 0.73, yb - 9, 2.6);
    b += stone(w * 0.82, 3.4, 8.4, 0.5) + stone(w * 0.47, 2.6, 4.6);
    void r;
    return wrap('rgStones', b, 0.4);
  };

  /**
   * Ruine in Ansicht: hellgraue, gebrochene Mauern und Türme mit gezackten Kronen, Fensterlöchern, Rissen und Schutt.
   * v % 4: 0 zwei Türme mit Mauer dazwischen, 1 gespiegelte Anordnung mit Giebelrest, 2 ein Turm mit langer Mauer,
   * 3 niedrige Trümmerreihe (breit und flach).
   */
  const ruin = (v) => {
    const [w, hh] = K.SIZE('rgRuin');
    const k = (((v || 0) % 4) + 4) % 4;
    const r = mulberry(k * 13 + 5);
    const yb = hh - 3;
    const LN = '#2a2624';
    const g = lin('#b9b7b2', '#8c8a86', 'v');
    let b = `<defs>${g.def}</defs>${shade(w * 0.5, yb, w * 0.48, 2.4, 0.28)}`;
    /** Mauerstück x0 … x1 mit gebrochener Oberkante um Höhe h0 (hts: Höhenanteile je Zacke). */
    const wall = (x0, x1, h0, hts, dark = false) => {
      const pts = [[x0, yb]];
      const n = hts.length;
      for (let i = 0; i < n; i++) {
        const xa = x0 + ((x1 - x0) * i) / n;
        const xb = x0 + ((x1 - x0) * (i + 1)) / n;
        const y = yb - h0 * hts[i];
        pts.push([xa + (i ? 0.3 : 0), y + (r() - 0.5) * 0.8], [xb - 0.3, y + (r() - 0.5) * 0.8]);
      }
      pts.push([x1, yb]);
      let t = F(poly(pts), dark ? '#8f8d89' : g.url, 0.8, LN);
      // Fugen und Risse
      let d = '';
      for (let q = 0; q < Math.max(2, Math.round((x1 - x0) / 4)); q++) {
        const x = x0 + 1 + r() * (x1 - x0 - 2);
        const y = yb - 1 - r() * h0 * 0.55;
        d += `M${P(x, y)} h${f1(1.4 + r() * 2)}`;
      }
      t += L(d, '#6e6c68', 0.45, ' opacity=".8"');
      return t;
    };
    const win = (x, y, ww, wh) => `<path d="M${P(x, y)} v${f1(-wh)} q${f1(ww / 2)} ${f1(-ww * 0.7)} ${f1(ww)} 0 v${f1(wh)}Z" fill="#2a2624"/>`;
    const rubble = (n, x0, x1) => {
      let t = '';
      for (let q = 0; q < n; q++) {
        const x = x0 + r() * (x1 - x0);
        const s = 0.8 + r() * 1.3;
        t += F(poly([[x - s, yb + 0.6], [x - s * 0.6, yb - s * 0.8], [x + s * 0.5, yb - s], [x + s, yb + 0.6]]), q % 2 ? '#a9a7a2' : '#8f8d89', 0.45, LN);
      }
      return t;
    };
    if (k === 3) {
      // niedrige Trümmerreihe: Mauerstümpfe und Blöcke
      b += wall(2, 9, 7, [0.6, 1, 0.5], true) + wall(8, 17, 9.4, [0.5, 0.9, 1.2, 0.6]) + wall(18, 25, 7, [1, 0.6, 0.8], true) + wall(24, 33, 10.4, [0.7, 1.1, 0.9, 0.4]) + wall(33, 40, 6, [0.8, 0.5]);
      b += win(11.4, yb - 2, 1.8, 2) + win(27.5, yb - 3, 1.8, 2.2) + rubble(12, 1, w - 1);
      return wrap('rgRuin', b, 0.4);
    }
    const T = k === 1 ? (x) => w - x : (x) => x;
    const W2 = (xa, xb, h0, hts, dark) => (k === 1 ? wall(w - xb, w - xa, h0, hts.slice().reverse(), dark) : wall(xa, xb, h0, hts, dark));
    if (k === 2) {
      b += W2(13, 39, 12, [1, 0.8, 0.5, 0.9, 0.6, 0.3], true) + W2(4, 14, 26, [0.8, 1, 0.9, 0.7]) + win(T(8), yb - 15, 2.2, 3) + win(T(8), yb - 5, 2.2, 3) + W2(16, 36, 6, [0.9, 0.6, 1, 0.5]) + win(T(26), yb - 1.5, 2.4, 2.4);
    } else {
      // hinten eine Mauer, davor links ein breiter, rechts ein hoher gebrochener Turm, vorn ein niedriger Mauerrest
      b += W2(12, 31, 13, [0.9, 0.7, 1, 0.5, 0.8], true);
      b += W2(3, 14, 17, [0.85, 1, 0.75, 0.55]) + win(T(7.4), yb - 8, 2.2, 3);
      b += W2(27, 36, 28, [0.62, 0.8, 1, 0.92]) + win(T(30.6), yb - 17, 2, 3) + win(T(30.6), yb - 7, 2, 3);
      b += W2(15, 27, 7, [1, 0.6, 0.9, 0.5]) + win(T(20), yb - 1.8, 2.4, 2.6) + W2(36, 40, 5, [0.8, 0.5]);
    }
    b += rubble(10, 1, w - 1);
    b += L(`M${P(5, yb - 0.5)} q1.4 -2 2.8 0 M${P(w * 0.6, yb - 0.4)} q1.2 -1.6 2.4 0`, '#5f7a34', 1, ' opacity=".8"');
    return wrap('rgRuin', b, 0.4);
  };
  void INK;
  void lobes;
  return { mountain, peak, cave, dwarfHold, cliff, crater, stones, ruin };
}

// --- Spruchband ----------------------------------------------------------------------------------------------------------
/**
 * Spruchband aus Pergament, Rahmen 880 × 110, Bandmitte = Rahmenmitte (dort steht die Schrift). v = Länge + 14 · Form:
 * Form 1: links nur die Rolle, rechts Rolle und Zipfel; Form 2: beidseitig Rolle und langer Zipfel; Form 0 (ältere
 * Karten) wie 2, aber mit dem breiteren Band (160 + 36 · Länge). Das Band (Schriftfeld) ist 52 px hoch und bei Form 1
 * und 2 (70 + 14 · Länge) px lang; die Enden sind nach hinten eingerollt, die Zipfel ausgerissene Schwalbenschwänze;
 * dunkle Kontur, eingerissene Kanten, gealterter Rand, weicher Schatten.
 */
function bannerArt(K) {
  const { P, F, L, clip, wrap, f1, mulberry, poly, jag, id } = K;
  const banner = (v) => {
    const [W0] = K.SIZE('rgBanner');
    const form = Math.floor((v || 0) / 14) % 3;
    const len = (((v || 0) % 14) + 14) % 14;
    const r = mulberry((v || 0) * 7 + 1);
    const cx = W0 / 2;
    const bw = form === 0 ? Math.min(W0 - 300, 160 + 36 * len) : 70 + 14 * len;
    const xL = cx - bw / 2;
    const xR = cx + bw / 2;
    const yT = 29;
    const yB = 81;
    const ED = '#4a2c18';
    const wave = (t) => -Math.sin(t * Math.PI) * 2.6 + Math.sin(t * Math.PI * 2 + 0.6) * 1.5;
    const N = Math.max(8, Math.round(bw / 8));
    const top = [];
    const bot = [];
    for (let k = 0; k <= N; k++) top.push([xL + (bw * k) / N, yT + wave(k / N) + (r() - 0.5) * 1.6 + (k && k < N && r() < 0.2 ? 2.2 + r() * 2.4 : 0)]);
    for (let k = N; k >= 0; k--) bot.push([xL + (bw * k) / N, yB + wave(k / N) + (r() - 0.5) * 1.6 - (k && k < N && r() < 0.2 ? 2.2 + r() * 2.4 : 0)]);
    const band = [...top, ...bot];
    // Pergament: warmes Hellgelb, zu den Rändern lederbraun; Umschlag (Rückseite) dunkler
    const gb = K.grad([[0, '#dcc48c'], [0.2, '#f1dfb0'], [0.62, '#ecd8a6'], [1, '#ccae74']], 'v');
    const gt = K.grad([[0, '#e2ca94'], [0.6, '#d6ba80'], [1, '#bc985c']], 'v');
    /**
     * Bandende; dir = 1 rechts, −1 links. Das Band ist nach hinten eingerollt (stehende Rolle mit Querstrichen, etwas
     * höher als das Band); mit tail kommt dahinter, etwas tiefer, der Zipfel hervor: erst breit, dann als ausgerissener
     * Schwalbenschwanz mit langer oberer Spitze. Bei Form 2 sind die Zipfel länger.
     */
    const end = (dir, tail) => {
      const x0 = dir > 0 ? xR : xL;
      const X = (d) => x0 + dir * d;
      const y0 = yT + 10;
      const y1 = yB + 9;
      let tailD = '';
      let extra = '';
      if (tail) {
        const reach = form === 2 ? 95 + r() * 6 : 70 + r() * 8;
        const k = reach / 70;
        const J = (d, y, a = 1.2) => [X(d * k + (r() - 0.5) * a), y + (r() - 0.5) * a];
        const tip = [X(reach), y0 + 17 + r() * 4];
        const a0 = [X(3), y0];
        const g0 = [X(3), y1];
        const pts = [a0, ...jag(a0, [X(27 * k), y0 + 2], 3, 1.1, r), J(27, y0 + 2), J(31, y0 + 7), J(36, y0 + 4.6), J(46, y0 + 9), ...jag([X(46 * k), y0 + 9], tip, 4, 0.9, r), tip,
          ...jag(tip, [X(50 * k), y0 + 23.5], 3, 0.8, r), J(50, y0 + 23.5), J(44, y0 + 28), J(53, y0 + 33), J(57, y1 - 11), J(47, y1 - 8.5), J(49, y1 - 3), J(38, y1 - 1), J(30, y1 + 1.6),
          ...jag([X(30 * k), y1 + 1.6], g0, 3, 1.1, r), g0];
        tailD = poly(pts);
        // Falten hinter der Rolle (dort staucht sich das Band) und entlang der Kanten
        let ticks = '';
        for (let q = 0; q < 5; q++) {
          const yy = y0 + 5 + q * ((y1 - y0 - 10) / 4) + (r() - 0.5) * 2;
          ticks += `M${P(X(12.5), yy)} l${f1(dir * (3.5 + r() * 4))} ${f1((r() - 0.5) * 1.2)}`;
        }
        for (let q = 0; q < 4; q++) {
          const x = X(20 + q * 7 * k + r() * 3);
          ticks += `M${P(x, y0 + 2.5 + r())} l${f1((r() - 0.5) * 1.5)} ${f1(3 + r() * 4)}`;
        }
        extra = clip(tailD, K.blur(`<rect x="${f1(Math.min(X(0), X(24)))}" y="${f1(y0 - 4)}" width="24" height="${f1(y1 - y0 + 8)}" fill="#4a2c14" opacity=".5"/><path d="${tailD}" fill="none" stroke="#9a6c38" stroke-width="7" opacity=".5"/>`, 3)) + L(ticks, '#7a5230', 0.8, ' opacity=".8"');
      }
      // Rolle
      const rw = 15;
      const xa = X(-2);
      const xb = X(rw - 2);
      const ya = yT - 3.6 + (r() - 0.5);
      const yb2 = yB + 4.6 + (r() - 0.5);
      const xm = (xa + xb) / 2;
      const rollD = `M${P(xa, ya + 2)} Q${P(xm, ya - 2.6)} ${P(xb, ya + 2.2)} L${P(xb + dir * 0.9, yb2 - 3)} Q${P(xm, yb2 + 3.2)} ${P(xa - dir * 0.4, yb2 - 2)}Z`;
      const st = [[0, '#c4a06a'], [0.34, '#f0dcaa'], [0.66, '#dfc48e'], [1, '#a47e4a']];
      const gr = K.grad(dir > 0 ? st : st.map(([o, c]) => [1 - o, c]).reverse(), 'h');
      let hatch = '';
      for (let q = 0; q < 9; q++) {
        const yy = ya + 6 + q * ((yb2 - ya - 11) / 8) + (r() - 0.5) * 1.4;
        hatch += `M${P(xb - dir * 0.6, yy)} l${f1(-dir * (3.2 + r() * 2.6))} ${f1((r() - 0.5) * 1.2)}`;
        if (q % 3 === 1) hatch += `M${P(xa + dir * 1.2, yy + 2)} l${f1(dir * (2 + r() * 2))} ${f1((r() - 0.5))}`;
      }
      const roll = `<defs>${gr.def}</defs>${F(rollD, gr.url, 2.2, ED)}${L(hatch, '#6b4a26', 0.85, ' opacity=".85"')}<ellipse cx="${f1(xm)}" cy="${f1(ya + 1.5)}" rx="${f1(rw / 2 - 1.4)}" ry="1.7" fill="#8a6638" stroke="${ED}" stroke-width="1"/>${L(`M${P(xm + dir * 3.4, yb2 - 1.2)} a4.6 3.2 0 1 ${dir > 0 ? 1 : 0} ${f1(-dir * 4.4)} -3.4 a2.4 1.8 0 1 ${dir > 0 ? 1 : 0} ${f1(dir * 1.5)} 2.8`, ED, 1.1)}`;
      return { tailD, rollD, roll, extra };
    };
    const ends = form === 1 ? [end(-1, false), end(1, true)] : [end(-1, true), end(1, true)];
    // Schatten: weiche dunkle Kopie, nach rechts unten versetzt
    const sid = id();
    let body = `<defs>${gb.def}${gt.def}<filter id="${sid}" x="-5%" y="-40%" width="110%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>`;
    body += `<g transform="translate(2.5 4.5)" filter="url(#${sid})" opacity=".42" fill="#10140c"><path d="${poly(band)}"/>${ends.map((q) => `${q.tailD ? `<path d="${q.tailD}"/>` : ''}<path d="${q.rollD}"/>`).join('')}</g>`;
    for (const q of ends) if (q.tailD) body += F(q.tailD, gt.url, 2.3, ED) + q.extra;
    // Band: Grundton, gealterter Rand, Flecken, kurze Falten von den Kanten her
    let stains = '';
    for (let k = 0; k < 7; k++) stains += `<ellipse cx="${f1(xL + 10 + r() * (bw - 20))}" cy="${f1(yT + 8 + r() * (yB - yT - 16))}" rx="${f1(6 + r() * 12)}" ry="${f1(2 + r() * 4)}" fill="#a57c48" opacity=".12"/>`;
    for (let k = 0; k < 6; k++) stains += `<circle cx="${f1(xL + 8 + r() * (bw - 16))}" cy="${f1(yT + 6 + r() * (yB - yT - 12))}" r="${f1(0.8 + r() * 1.6)}" fill="#8a5a2a" opacity=".22"/>`;
    let ticks = '';
    for (let x = xL + 10 + r() * 8; x < xR - 8; x += 12 + r() * 22) {
      const t = (x - xL) / bw;
      if (r() < 0.6) ticks += `M${P(x, yT + wave(t) + 1)} l${f1((r() - 0.5) * 2.4)} ${f1(2.5 + r() * 7)}`;
      if (r() < 0.6) ticks += `M${P(x + 5, yB + wave(t) - 1)} l${f1((r() - 0.5) * 2.4)} ${f1(-2.5 - r() * 7)}`;
    }
    const bandD = poly(band);
    body += `<path d="${bandD}" fill="${gb.url}"/>${clip(bandD, `${stains}${K.blur(`<path d="${bandD}" fill="none" stroke="#b88e52" stroke-width="14" opacity=".66"/><path d="${bandD}" fill="none" stroke="#8e5e2c" stroke-width="4.5" opacity=".5"/>`, 2.2)}${L(ticks, '#7a5230', 0.9, ' opacity=".85"')}`)}`;
    body += `<path d="${bandD}" fill="none" stroke="${ED}" stroke-width="2.6" stroke-linejoin="round"/>`;
    for (const q of ends) body += q.roll;
    return wrap('rgBanner', body, 0.7, { shadow: 0, lum: 0.96, grain: 0.1 });
  };
  return { banner };
}

// --- Orte in Schrägansicht -----------------------------------------------------------------------------------------------
/**
 * Bauten wie von schräg oben gesehen: Grundriss in zwei Schrägachsen (u nach rechts hinten, v nach links hinten), dazu
 * die Höhe z. Die Wand nach links vorn liegt im Licht, die nach rechts vorn im Schatten; Dächer mit heller und dunkler
 * Fläche, Ziegellinien und dunkler Kontur. Daraus: Burg (Sandstein, blauviolette Kegeldächer), graue Festung, Stadt
 * (dunkler Stein, rote Dächer, Hafen mit Steg und Schiff), Dorf (Turm mit violettem Schweifdach), Elfenbauten (weiß mit
 * petrolgrünen und blauen Dächern), Zeltlager, Wach-, Zauber- und Leuchtturm.
 */
function placeArt(K) {
  const { P, F, L, shade, f1, mulberry, poly, lin, grad, tone, INK, lerp } = K;
  // Bauten heller als Bäume (Sandstein, Putz, weiße Elfenbauten brauchen helle Lichter)
  const wrap = (t, body, wob, o = {}) => K.wrap(t, body, wob, { lum: 0.9, ...o });
  const UX = 0.87;
  const UY = 0.5;
  /** Zeichner für eine Gruppe von Bauten: o = Bildpunkt des Grundriss-Ursprungs, lw = Strichstärke. */
  const scene = (o, lw) => {
    const items = [];
    const pt = (u, v, z = 0) => [o[0] + (u - v) * UX, o[1] - (u + v) * UY - z];
    const add = (depth, svg) => items.push([depth, svg]);
    const out = () => items.sort((a, b) => b[0] - a[0]).map((q) => q[1]).join('');
    const HOLE = '#2a1e16';
    /**
     * Mauerwerk: kurze Fugenstriche in einem Wandviereck (A unten links, B unten rechts, C oben rechts, D oben links im
     * Bild), verstreut und immer gleich (seed) – die Wand wirkt gemauert statt gestrichen.
     */
    const marks = (A, B, C, D, col, seed) => {
      const r = mulberry(Math.round(seed * 13 + 7) >>> 0);
      const wd = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const ht = Math.hypot(D[0] - A[0], D[1] - A[1]);
      const n = Math.max(2, Math.min(16, Math.round((wd * ht) / 22)));
      let d = '';
      for (let i = 0; i < n; i++) {
        const s = 0.06 + r() * 0.72;
        const t = 0.08 + r() * 0.76;
        const len = Math.min(0.22, (1.1 + r() * 1.3) / (wd || 1));
        const p = lerp(lerp(A, B, s), lerp(D, C, s), t);
        const q = lerp(lerp(A, B, s + len), lerp(D, C, s + len), t);
        d += `M${P(p[0], p[1])} L${P(q[0], q[1])}`;
      }
      return L(d, col, lw * 0.5, ' opacity=".42"');
    };
    /** Fenster/Tür auf einer Wand: face 'l' (Wand bei u = u0, entlang v) oder 'r' (Wand bei v = v0, entlang u). */
    const hole = (face, u0, v0, p0, p1, z0, z1, col = HOLE) => {
      const q = face === 'l' ? [pt(u0, v0 + p0, z0), pt(u0, v0 + p1, z0), pt(u0, v0 + p1, z1), pt(u0, v0 + p0, z1)] : [pt(u0 + p0, v0, z0), pt(u0 + p1, v0, z0), pt(u0 + p1, v0, z1), pt(u0 + p0, v0, z1)];
      // Türen (ab Boden, breiter) mit Bogen und Brettern, Fenster als dunkle Schlitze mit hellem Sims
      if (z0 === 0 && col !== HOLE) {
        const m = lerp(q[2], q[3], 0.5);
        const up = (q[2][1] - q[1][1]) * 0.32;
        return `${F(`M${P(q[0][0], q[0][1])} L${P(q[1][0], q[1][1])} L${P(q[2][0], q[2][1])} Q${P(m[0], m[1] + up)} ${P(q[3][0], q[3][1])}Z`, col, lw * 0.7)}${L(`M${P(...lerp(q[0], q[1], 0.5))} L${P(m[0], m[1] + up * 0.5)}`, tone(col, 0.55), lw * 0.4)}`;
      }
      return `<path d="${poly(q)}" fill="${col}"/>`;
    };
    /**
     * Quader: Grundriss u0 … u0 + a, v0 … v0 + b, Höhe h ab z0. c: { lit, sh, top }. q: { cren (Zinnen), win ([[face, p0, p1,
     * z0, z1]…]), flat (Deckfläche zeichnen) }. Die Wand nach links vorn im Licht, die nach rechts vorn im Schatten, beide
     * nach unten dunkler, mit Fugen.
     */
    const box = (u0, v0, a, b, h, c, q = {}) => {
      const z0 = q.z0 || 0;
      const z1 = z0 + h;
      const edge = (A, B, n, t) => {
        // Oberkante mit Zinnen von A nach B (Grundrisspunkte), n Zinnen der Höhe t
        const pts = [];
        for (let i = 0; i < n; i++) {
          const p0 = lerp(A, B, i / n);
          const p1 = lerp(A, B, (i + 0.5) / n);
          const p2 = lerp(A, B, (i + 1) / n);
          pts.push(pt(p0[0], p0[1], z1 + t), pt(p1[0], p1[1], z1 + t), pt(p1[0], p1[1], z1), pt(p2[0], p2[1], z1));
        }
        return pts;
      };
      const n = q.cren ? Math.max(2, Math.round(b / q.cren)) : 0;
      const m = q.cren ? Math.max(2, Math.round(a / q.cren)) : 0;
      const t = q.cren ? q.cren * 0.42 : 0;
      const left = q.cren ? [pt(u0, v0, z0), pt(u0, v0 + b, z0), ...edge([u0, v0 + b], [u0, v0], n, t)] : [pt(u0, v0, z0), pt(u0, v0 + b, z0), pt(u0, v0 + b, z1), pt(u0, v0, z1)];
      const right = q.cren ? [pt(u0 + a, v0, z0), pt(u0, v0, z0), ...edge([u0, v0], [u0 + a, v0], m, t)] : [pt(u0, v0, z0), pt(u0 + a, v0, z0), pt(u0 + a, v0, z1), pt(u0, v0, z1)];
      const gl = grad([[0, tone(c.lit, 1.06)], [0.62, tone(c.lit, 0.95)], [1, tone(c.lit, 0.76)]], 'v');
      const gr = grad([[0, tone(c.sh, 1.04)], [0.6, tone(c.sh, 0.9)], [1, tone(c.sh, 0.7)]], 'v');
      let s = `<defs>${gl.def}${gr.def}</defs>`;
      if (q.flat !== false) s += F(poly([pt(u0, v0, z1), pt(u0 + a, v0, z1), pt(u0 + a, v0 + b, z1), pt(u0, v0 + b, z1)]), c.top || tone(c.lit, 0.92), lw * 0.8);
      s += F(poly(right), gr.url, lw) + F(poly(left), gl.url, lw);
      s += marks(pt(u0, v0 + b, z0), pt(u0, v0, z0), pt(u0, v0, z1), pt(u0, v0 + b, z1), tone(c.sh, 0.72), u0 * 3 + v0 * 5 + h);
      s += marks(pt(u0, v0, z0), pt(u0 + a, v0, z0), pt(u0 + a, v0, z1), pt(u0, v0, z1), tone(c.sh, 0.5), u0 * 7 + v0 * 3 + h + 1);
      for (const [face, p0, p1, w0, w1, col] of q.win || []) s += hole(face, u0, v0, p0, p1, z0 + w0, z0 + w1, col);
      if (q.band) s += L(`M${P(...pt(u0, v0 + b, z0 + h * q.band))} L${P(...pt(u0, v0, z0 + h * q.band))} L${P(...pt(u0 + a, v0, z0 + h * q.band))}`, tone(c.sh, 0.62), lw * 0.6, ' opacity=".8"');
      // helle Kante an der vorderen Ecke
      s += L(`M${P(pt(u0, v0, z0)[0] - lw * 0.7, pt(u0, v0, z0)[1] - h * 0.12)} L${P(pt(u0, v0, z1)[0] - lw * 0.7, pt(u0, v0, z1)[1] + h * 0.06)}`, tone(c.lit, 1.25), lw * 0.5, ' opacity=".45"');
      add(u0 + v0 + (q.bias || 0), s);
    };
    /**
     * Satteldach auf dem Quader (Traufhöhe z): ridge 'u' = First längs u (Giebel zeigt nach links vorn, Dachfläche nach
     * rechts vorn), 'v' = First längs v (Giebel nach rechts vorn, helle Dachfläche nach links vorn). e: Überstand.
     */
    const gable = (u0, v0, a, b, z, rh, roof, wall, ridge = 'u', e = 0.8, q = {}) => {
      let s = '';
      const tiles = (A, B, C, D, col) => {
        // Ziegel: Bahnen von der Traufe (A–B) zum First (D–C) und zwei Reihen quer
        let d = '';
        for (let k = 1; k < 5; k++) {
          const p = lerp(A, B, k / 5);
          const p2 = lerp(D, C, k / 5);
          d += `M${P(p[0], p[1])} L${P(p2[0], p2[1])}`;
        }
        for (const k of [0.36, 0.7]) d += `M${P(...lerp(A, D, k))} L${P(...lerp(B, C, k))}`;
        return L(d, col, lw * 0.45, ' opacity=".5"');
      };
      const face = (pts, lit) => {
        // helle Fläche: am First am hellsten, zur Traufe satter; dunkle Fläche: zur Traufe hin tief
        const g = lit ? grad([[0, tone(roof, 1.34)], [0.5, tone(roof, 1.12)], [1, tone(roof, 0.94)]], 'v') : grad([[0, tone(roof, 0.92)], [1, tone(roof, 0.58)]], 'v');
        return `<defs>${g.def}</defs>${F(poly(pts), g.url, lw)}${tiles(pts[0], pts[1], pts[2], pts[3], tone(roof, lit ? 0.6 : 0.4))}${L(`M${P(pts[3][0], pts[3][1])} L${P(pts[2][0], pts[2][1])}`, tone(roof, lit ? 1.7 : 1.2), lw * 0.5, ' opacity=".55"')}`;
      };
      const gw = (pts, col) => {
        const g = grad([[0, tone(col, 1.02)], [1, tone(col, 0.8)]], 'v');
        return `<defs>${g.def}</defs>${F(poly(pts), g.url, lw)}`;
      };
      if (ridge === 'u') {
        const g0 = pt(u0 - e, v0 + b / 2, z + rh);
        const g1 = pt(u0 + a + e, v0 + b / 2, z + rh);
        const A = pt(u0 - e, v0 - e, z - (e * rh) / (b / 2));
        const B = pt(u0 + a + e, v0 - e, z - (e * rh) / (b / 2));
        const far = [pt(u0 - e, v0 + b + e, z - (e * rh) / (b / 2)), pt(u0 + a + e, v0 + b + e, z - (e * rh) / (b / 2)), g1, g0];
        s += F(poly(far), tone(roof, 1.24), lw * 0.9);
        s += gw([pt(u0, v0, z), pt(u0, v0 + b, z), pt(u0, v0 + b / 2, z + rh)], wall.lit);
        if (q.gwin) s += `<path d="${poly([pt(u0, v0 + b * 0.4, z + rh * 0.2), pt(u0, v0 + b * 0.6, z + rh * 0.2), pt(u0, v0 + b * 0.6, z + rh * 0.5), pt(u0, v0 + b * 0.4, z + rh * 0.5)])}" fill="${HOLE}"/>`;
        s += face([A, B, g1, g0], false);
      } else {
        const g0 = pt(u0 + a / 2, v0 - e, z + rh);
        const g1 = pt(u0 + a / 2, v0 + b + e, z + rh);
        const A = pt(u0 - e, v0 - e, z - (e * rh) / (a / 2));
        const B = pt(u0 - e, v0 + b + e, z - (e * rh) / (a / 2));
        const far = [pt(u0 + a + e, v0 - e, z - (e * rh) / (a / 2)), pt(u0 + a + e, v0 + b + e, z - (e * rh) / (a / 2)), g1, g0];
        s += F(poly(far), tone(roof, 0.66), lw * 0.9);
        s += gw([pt(u0, v0, z), pt(u0 + a, v0, z), pt(u0 + a / 2, v0, z + rh)], wall.sh);
        if (q.gwin) s += `<path d="${poly([pt(u0 + a * 0.4, v0, z + rh * 0.2), pt(u0 + a * 0.6, v0, z + rh * 0.2), pt(u0 + a * 0.6, v0, z + rh * 0.5), pt(u0 + a * 0.4, v0, z + rh * 0.5)])}" fill="${HOLE}"/>`;
        s += face([B, A, g0, g1], true);
      }
      if (q.chimney) {
        const [cu, cv] = q.chimney;
        const cz = z + rh * 0.55;
        s += F(poly([pt(cu, cv, cz), pt(cu + 1.6, cv, cz), pt(cu + 1.6, cv, cz + rh * 0.95), pt(cu, cv, cz + rh * 0.95)]), '#7a7264', lw * 0.8) + F(poly([pt(cu, cv, cz), pt(cu, cv + 1.6, cz), pt(cu, cv + 1.6, cz + rh * 0.95), pt(cu, cv, cz + rh * 0.95)]), '#b0a892', lw * 0.8);
      }
      add(u0 + v0 - 0.01 + (q.bias || 0), s);
    };
    /** Zelt-/Walmdach als Pyramide über dem Quader; curve > 0: geschweift (eingezogene Flanken, ausgestellter Fuß). */
    const pyramid = (u0, v0, a, b, z, rh, roof, e = 0.8, curve = 0, q = {}) => {
      const apex = pt(u0 + a / 2, v0 + b / 2, z + rh);
      const N = pt(u0 - e, v0 - e, z);
      const R = pt(u0 + a + e, v0 - e, z);
      const Lp = pt(u0 - e, v0 + b + e, z);
      const side = (A, B) => {
        if (!curve) return poly([A, B, apex]);
        const ca = lerp(lerp(A, apex, 0.45), [apex[0], A[1]], curve);
        const cb = lerp(lerp(B, apex, 0.45), [apex[0], B[1]], curve);
        return `M${P(A[0], A[1])} L${P(B[0], B[1])} Q${P(cb[0], cb[1])} ${P(apex[0], apex[1])} Q${P(ca[0], ca[1])} ${P(A[0], A[1])}Z`;
      };
      const gl = grad([[0, tone(roof, 1.32)], [0.55, tone(roof, 1.1)], [1, tone(roof, 0.92)]], 'v');
      const gd = grad([[0, tone(roof, 0.9)], [1, tone(roof, 0.56)]], 'v');
      // Ziegelbahnen: von der Traufe zur Spitze
      const rays = (A, B, col) => {
        let d = '';
        for (const k of [0.25, 0.5, 0.75]) {
          const p = lerp(A, B, k);
          d += `M${P(p[0], p[1])} L${P(...lerp(p, apex, 0.82))}`;
        }
        return L(d, col, lw * 0.45, ' opacity=".45"');
      };
      let s = `<defs>${gl.def}${gd.def}</defs>${F(side(N, R), gd.url, lw)}${rays(N, R, tone(roof, 0.36))}${F(side(Lp, N), gl.url, lw)}${rays(Lp, N, tone(roof, 0.56))}`;
      s += L(`M${P(apex[0], apex[1] + rh * 0.12)} L${P(N[0], N[1] - 0.2)}`, tone(roof, 1.75), lw * 0.5, ' opacity=".5"');
      if (q.ball) s += `${L(`M${P(apex[0], apex[1])} v${f1(-q.ball * 2.2)}`, INK, lw * 1.1)}<circle cx="${f1(apex[0])}" cy="${f1(apex[1] - q.ball * 1.2)}" r="${f1(q.ball * 0.55)}" fill="#e8c88a" stroke="${INK}" stroke-width="${f1(lw * 0.8)}"/>`;
      add(u0 + v0 - 0.01 + (q.bias || 0), s);
    };
    /**
     * Rundturm: Mitte (u, v), Halbmesser rad, Höhe h, Kegeldach rh. c: { lit, sh }, roof: Farbe. q: { slits, ticks
     * (Kragsteine unter dem Dach), dome (Kuppel statt Kegel), tip (helle Spitze), z0 }. Der Schaft rund schattiert
     * (Licht links, Schatten rechts, dunkler unter dem Dach und am Fuß), mit Fugen; das Dach leicht geschweift mit heller,
     * mittlerer und dunkler Fläche.
     */
    const round = (u, v, rad, h, rh, c, roof, q = {}) => {
      const [x, y0] = pt(u, v, q.z0 || 0);
      const ry = rad * 0.46;
      const yt = y0 - h;
      const gw = grad([[0, tone(c.lit, 0.86)], [0.13, tone(c.lit, 1.06)], [0.38, c.lit], [0.7, K.mixc(c.lit, c.sh, 0.85)], [1, tone(c.sh, 0.7)]]);
      const body = `M${P(x - rad, y0)} L${P(x - rad, yt)} L${P(x + rad, yt)} L${P(x + rad, y0)} Q${P(x, y0 + ry * 1.2)} ${P(x - rad, y0)}Z`;
      let s = `<defs>${gw.def}</defs>${F(body, gw.url, lw)}`;
      const r = mulberry(Math.round(u * 31 + v * 17 + rad * 7 + h * 3) >>> 0);
      // Schatten unter dem Dach und am Fuß, Fugen
      let inner = `<path d="M${P(x - rad, yt - 1)} H${f1(x + rad)} V${f1(yt + Math.min(h * 0.2, rad * 0.8))} Q${P(x, yt + Math.min(h * 0.2, rad * 0.8) + ry * 1.4)} ${P(x - rad, yt + Math.min(h * 0.2, rad * 0.8))}Z" fill="#241408" opacity=".3"/>`;
      inner += `<path d="M${P(x - rad, y0 - h * 0.16)} Q${P(x, y0 - h * 0.16 + ry * 1.3)} ${P(x + rad, y0 - h * 0.16)} V${f1(y0 + ry * 2)} H${f1(x - rad)}Z" fill="#241408" opacity=".16"/>`;
      let md = '';
      for (let i = 0, n = Math.max(2, Math.min(12, Math.round((rad * h) / 9))); i < n; i++) {
        const mx = x - rad * 0.82 + r() * rad * 1.5;
        const my = yt + h * 0.24 + r() * h * 0.7;
        md += `M${P(mx, my)} h${f1(0.7 + r() * rad * 0.3)}`;
      }
      inner += L(md, tone(c.sh, 0.6), lw * 0.5, ' opacity=".45"');
      s += K.clip(body, inner);
      let d = '';
      for (let k = 0; k < (q.slits ?? 2); k++) {
        const sx = x - rad * 0.45 + k * rad * 0.8;
        d += `M${P(sx, yt + h * 0.36)} v${f1(Math.min(h * 0.24, rad * 0.9))}`;
      }
      s += L(d, HOLE, Math.max(lw * 1.1, rad * 0.15));
      if (q.ticks) {
        // Wehrplatte: Sims unter dem Dach, darunter Kragsteine
        const yl = yt + Math.min(h * 0.17, rad * 0.62);
        let t = '';
        for (let k = 0; k < 6; k++) {
          const tx = x - rad * 0.82 + k * rad * 0.33;
          t += `M${P(tx, yl + ry * 0.9 * (1 - ((tx - x) / rad) ** 2))} v${f1(rad * 0.34)}`;
        }
        s += L(`M${P(x - rad, yl)} Q${P(x, yl + ry * 1.3)} ${P(x + rad, yl)}`, tone(c.sh, 0.5), lw * 0.6, ' opacity=".85"') + L(t, tone(c.sh, 0.5), lw * 0.6, ' opacity=".8"');
      }
      if (q.arches) {
        let t = '';
        for (let k = 0; k < q.arches; k++) {
          const ax = x - rad * 0.78 + ((k + 0.5) * rad * 1.56) / q.arches;
          const aw = (rad * 1.1) / q.arches;
          t += `M${P(ax - aw / 2, y0 + ry * 0.5)} V${f1(y0 - h * 0.45)} q${f1(aw / 2)} ${f1(-aw * 0.9)} ${f1(aw)} 0 V${f1(y0 + ry * 0.5)}Z`;
        }
        s += `<path d="${t}" fill="${q.archCol || '#8c9c9c'}" stroke="${INK}" stroke-width="${f1(lw * 0.6)}"/>`;
      }
      const rr = rad * (q.over || 1.2);
      const apex = [x, yt - rh];
      const yb = yt + ry * 0.2;
      let cone;
      if (q.dome) {
        // Kuppel mit geschweifter Spitze
        cone = `M${P(x - rr, yb)} C${P(x - rr, yb - rh * 0.55)} ${P(x - rr * 0.25, yb - rh * 0.6)} ${P(apex[0], apex[1])} C${P(x + rr * 0.25, yb - rh * 0.6)} ${P(x + rr, yb - rh * 0.55)} ${P(x + rr, yb)} Q${P(x, yb + ry * 1.3)} ${P(x - rr, yb)}Z`;
      } else {
        cone = `M${P(x - rr, yb)} Q${P(x - rr * 0.44, yb - rh * 0.4)} ${P(apex[0], apex[1])} Q${P(x + rr * 0.44, yb - rh * 0.4)} ${P(x + rr, yb)} Q${P(x, yb + ry * 1.45)} ${P(x - rr, yb)}Z`;
      }
      // drei Flächen: links im Licht, Mitte, rechts im Schatten – dazu Grate und ein dunkler Saum an der Traufe
      const xl = x - rr * 0.36;
      const xr = x + rr * 0.34;
      const yl = yb + ry * 1.5;
      let ri = `<rect x="${f1(x - rr - 1)}" y="${f1(apex[1] - 1)}" width="${f1(rr * 2 + 2)}" height="${f1(rh + ry * 2 + 2)}" fill="${roof}"/>`;
      ri += `<path d="M${P(apex[0], apex[1] - 1)} L${P(x - rr - 2, yb - rh * 0.1)} L${P(x - rr - 2, yl)} L${P(xl, yl)}Z" fill="${tone(roof, 1.3)}"/>`;
      ri += `<path d="M${P(apex[0], apex[1] - 1)} L${P(xr, yl)} L${P(x + rr + 2, yl)} L${P(x + rr + 2, yb - rh * 0.1)}Z" fill="${tone(roof, 0.64)}"/>`;
      ri += L(`M${P(apex[0] - 0.2, apex[1] + rh * 0.14)} L${P(x - rr * 0.7, yb + ry * 0.6)}`, tone(roof, 1.7), lw * 1.3, ' opacity=".3"');
      ri += L(`M${P(apex[0], apex[1])} L${P(xl, yl)} M${P(apex[0], apex[1])} L${P(xr, yl)}`, tone(roof, 0.42), lw * 0.5, ' opacity=".6"');
      ri += L(`M${P(x - rr, yb)} Q${P(x, yb + ry * 1.45)} ${P(x + rr, yb)}`, tone(roof, 0.4), lw * 2.2, ' opacity=".34"');
      s += `${K.clip(cone, ri)}<path d="${cone}" fill="none" stroke="${INK}" stroke-width="${f1(lw * 1.05)}" stroke-linejoin="round"/>`;
      if (q.spike) s += L(`M${P(apex[0], apex[1] + 0.3)} v${f1(-rh * 0.16)}`, INK, lw * 1.1);
      if (q.tip) s += F(`M${P(x - rr * q.tip, yt - rh * (1 - q.tip))} L${P(apex[0], apex[1])} L${P(x + rr * q.tip, yt - rh * (1 - q.tip))} Q${P(x, yt - rh * (1 - q.tip) + ry * q.tip * 1.2)} ${P(x - rr * q.tip, yt - rh * (1 - q.tip))}Z`, '#f2dcc4', lw * 0.8);
      if (q.lancet) s += F(`M${P(x - rad * 0.26, yt - rh * 0.14)} L${P(x, yt - rh * 0.62)} L${P(x + rad * 0.26, yt - rh * 0.14)}Z`, '#eef2ee', lw * 0.7) + `<path d="M${P(x - rad * 0.12, yt - rh * 0.16)} L${P(x, yt - rh * 0.4)} L${P(x + rad * 0.12, yt - rh * 0.16)}Z" fill="#6a7a7a"/>`;
      add(u + v - rad * 0.9 + (q.bias || 0), s);
    };
    /**
     * Mauer zwischen zwei Grundrisspunkten (Höhe h), Farbe nach Richtung: nach links vorn hell, nach rechts vorn dunkel.
     * Oben Zinnen, darunter der Wehrgang als dunkle Linie, nach unten dunkler, mit Fugen.
     */
    const wall = (A, B, h, c, q = {}) => {
      const a = pt(A[0], A[1]);
      const b = pt(B[0], B[1]);
      const facing = (B[0] - A[0]) * (B[1] - A[1]) >= 0 ? (Math.abs(B[1] - A[1]) > Math.abs(B[0] - A[0]) ? c.lit : c.sh) : tone(c.lit, 0.9);
      const col = q.col || facing;
      const g = grad([[0, tone(col, 1.05)], [0.55, tone(col, 0.92)], [1, tone(col, 0.7)]], 'v');
      // Zinnenkranz
      const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (h * 0.42)));
      const top = [];
      for (let i = 0; i < n; i++) {
        const p0 = lerp(a, b, i / n);
        const p1 = lerp(a, b, (i + 0.5) / n);
        const p2 = lerp(a, b, (i + 1) / n);
        top.push([p0[0], p0[1] - h * 1.1], [p1[0], p1[1] - h * 1.1], [p1[0], p1[1] - h], [p2[0], p2[1] - h]);
      }
      let s = `<defs>${g.def}</defs>${F(poly([b, a, ...top]), g.url, lw)}`;
      s += L(`M${P(a[0], a[1] - h * 0.8)} L${P(b[0], b[1] - h * 0.8)}`, tone(col, 0.55), lw * 0.6, ' opacity=".8"');
      s += marks(a, b, [b[0], b[1] - h * 0.8], [a[0], a[1] - h * 0.8], tone(col, 0.55), A[0] * 3 + A[1] * 5 + B[0]);
      if (q.gate) {
        const m = lerp(a, b, 0.5);
        const gw = q.gate;
        s += F(`M${P(m[0] - gw / 2, m[1])} v${f1(-h * 0.42)} q${f1(gw / 2)} ${f1(-gw * 0.7)} ${f1(gw)} 0 v${f1(h * 0.42)}Z`, '#4a3c30', lw * 0.9) + L(`M${P(m[0], m[1])} v${f1(-h * 0.62)} M${P(m[0] - gw * 0.25, m[1])} v${f1(-h * 0.55)} M${P(m[0] + gw * 0.25, m[1])} v${f1(-h * 0.55)}`, HOLE, lw * 0.5);
      }
      add((A[0] + A[1] + B[0] + B[1]) / 2 + (q.bias || 0), s);
    };
    return { pt, add, out, box, gable, pyramid, round, wall };
  };
  // Farben an der Vorlage gemessen (geteilt durch die Helligkeit 0,9 des Rahmens)
  const STONE = { lit: '#a89c86', sh: '#6c6356', top: '#8e8676' };
  const PLASTER = { lit: '#b2a690', sh: '#786e5e', top: '#9c9280' };
  const SAND = { lit: '#d2a264', sh: '#8c623a', top: '#b88e56' };
  const GREY = { lit: '#b9b8b2', sh: '#7b7a78', top: '#a2a19c' };
  const WHITE = { lit: '#fbfcf8', sh: '#bcc8c4', top: '#e2e6e0' };
  const RED = '#c25632';
  const SLATE = '#66627a';
  const VIOLET = '#7a66ac';
  const MAUVE = '#b0869a';
  const BLUE = '#6686b0';
  const BROWN = '#8a5640';
  const EGREEN = '#3c917e';
  const EBLUE = '#6f84b8';

  /** Burg. v: 0 große Sandsteinburg mit vielen Türmen (blauviolette Kegeldächer), 1 kleine graue Festung mit vier
   * Zinnentürmen und roten Dächern, 2 kleinere Sandsteinburg, 3 Palisadenfeste. */
  const castle = (v) => {
    const [w, hh] = K.SIZE('rgCastle');
    const k = (((v || 0) % 4) + 4) % 4;
    if (k === 1) {
      const S = scene([w / 2, hh - 3.5], 0.5);
      let b = shade(w * 0.52, hh - 4.4, w * 0.46, 3.8, 0.3);
      const T = 6.4;
      const D = 17;
      // Hof und Mauern
      S.wall([T, T / 2], [D, T / 2], 6, GREY, { col: GREY.sh });
      S.wall([T / 2, T], [T / 2, D], 6, GREY, { col: GREY.lit });
      S.wall([D + T / 2, T], [D + T / 2, D], 6, GREY, { col: tone(GREY.lit, 0.86), bias: 3 });
      S.wall([T, D + T / 2], [D, D + T / 2], 6, GREY, { col: tone(GREY.sh, 0.9), bias: 3 });
      // rote Dächer im Hof
      S.gable(T + 1, T + 1, 5, 7, 4, 4, '#b8402c', GREY, 'v', 0.4, { bias: 2 });
      S.gable(T + 7, T + 3, 6, 5, 4, 4, '#a83a28', GREY, 'u', 0.4, { bias: 2 });
      S.round(T + 5, T + 9, 1.6, 6, 8, GREY, '#c2452e', { slits: 0, bias: 2 });
      for (const [u, vv, h] of [[D, D, 15], [0, D, 13], [D, 0, 13], [0, 0, 12]]) S.box(u, vv, T, T, h, GREY, { cren: 2.1, win: [['l', T * 0.4, T * 0.6, h * 0.55, h * 0.72], ['r', T * 0.4, T * 0.6, h * 0.55, h * 0.72]], band: 0.86 });
      // Tor in der vorderen linken Mauer
      S.add(-5, `<path d="${poly([S.pt(T / 2, T + 3.4, 0), S.pt(T / 2, T + 6.4, 0), S.pt(T / 2, T + 6.4, 3.4), S.pt(T / 2, T + 4.9, 4.4), S.pt(T / 2, T + 3.4, 3.4)])}" fill="#3a3028" stroke="${INK}" stroke-width=".4"/>`);
      return wrap('rgCastle', b + S.out(), 0.3);
    }
    if (k === 3) {
      // Feste: Holzpalisade im Rund mit Turm
      const yb = hh - 5;
      let pal = '';
      for (let i = 0; i <= 22; i++) {
        const a = Math.PI * (i / 22);
        const x = w / 2 - Math.cos(a) * w * 0.4;
        const y = yb - 6 + Math.sin(a) * 8;
        pal += `<path d="M${P(x - 1.5, y)} v-8 l1.5 -2.2 l1.5 2.2 v8Z" fill="${i % 2 ? '#8a6440' : '#7a5636'}" stroke="${INK}" stroke-width=".5"/>`;
      }
      const S = scene([w / 2, yb - 4], 0.6);
      S.round(4, 4, 5, 16, 9, { lit: '#b89a6e', sh: '#806844' }, '#8a3a28', { slits: 1 });
      return wrap('rgCastle', shade(w * 0.53, Math.min(yb, hh - 3.6), w * 0.45, 3, 0.28) + S.out() + pal, 0.4);
    }
    // Sandsteinburg wie gemalt: weiter Mauerring mit sechs Rundtürmen (zwei am Tor vorn, je einer links und rechts, zwei
    // hinten), darin zwei dicke Türme, ein dritter vorn in der Mitte, hinten der hohe Bergfried mit spitzem Helm,
    // Wohnbauten mit Schieferdach im Hof. Maße in Rahmeneinheiten: X nach rechts, D in die Tiefe (im Bild nach oben)
    const small = k === 2;
    const kk = small ? 0.86 : 0.95;
    const S = scene([w / 2 + 0.4, hh - 2.2], 0.4);
    const at = (X, D) => [((X * kk) / UX + (D * kk) / UY) / 2, ((D * kk) / UY - (X * kk) / UX) / 2];
    const tw = (X, D, rad, h, rh, q = {}) => {
      const [u, vv] = at(X, D);
      S.round(u, vv, rad * kk, h * kk, rh * kk, SAND, SLATE, { ticks: true, slits: 2, over: 1.24, ...q });
    };
    let b = shade(w * 0.52, hh - 5.5, w * 0.46, 5, 0.34);
    const GL = [-6.6, 0];
    const GR = [6.6, 0];
    const WL = [-17, 8.4];
    const WR = [17.4, 7.6];
    const BL = [-14.4, 17.6];
    const BR = [15, 16.8];
    const KEEP = [-0.4, 20.4];
    // Hof: dunkler Boden zwischen den Mauern
    b += `<path d="${poly([GL, WL, BL, KEEP, BR, WR, GR].map(([X, D]) => S.pt(...at(X, D))))}" fill="#4a4a26" opacity=".85"/>`;
    const wl = (A, B, col, q = {}) => S.wall(at(...A), at(...B), 5 * kk, SAND, { col, ...q });
    // Rückseite (Innenseite sichtbar), Seiten, Vorderseite mit Tor
    wl(BL, KEEP, tone(SAND.sh, 0.92), { bias: 4 });
    wl(KEEP, BR, tone(SAND.lit, 0.82), { bias: 4 });
    wl(WL, BL, tone(SAND.sh, 0.86), { bias: 3 });
    wl(BR, WR, tone(SAND.lit, 0.8), { bias: 3 });
    wl(WL, GL, SAND.lit, { bias: -1.5 });
    wl(GR, WR, SAND.sh, { bias: -1.5 });
    wl(GL, GR, tone(SAND.lit, 0.9), { gate: 3.4 * kk, bias: -2 });
    tw(...BL, 2.7, 7.6, 6);
    tw(...BR, 2.7, 7.6, 6);
    tw(...KEEP, 3.5, small ? 9 : 12, small ? 9 : 11, { spike: true, bias: 1, over: 1.16 });
    tw(...WL, 2.6, 7.4, 5.4);
    tw(...WR, 2.7, 7.4, 5.4);
    if (!small) {
      tw(-9.4, 13.2, 3.9, 8.4, 7.7, { over: 1.12 });
      tw(10.4, 12.4, 3.9, 7.6, 7.5, { over: 1.12 });
      tw(3, 17.6, 2.6, 6.6, 5.2, { slits: 1 });
      // Wohnbauten mit Schieferdach
      const [hu, hv] = at(-4.6, 8.4);
      S.box(hu, hv, 5.6 * kk, 4.2 * kk, 3.6 * kk, SAND, { flat: false, win: [['r', 1.4, 2.2, 1, 2.4], ['r', 3.4, 4.2, 1, 2.4]] });
      S.gable(hu, hv, 5.6 * kk, 4.2 * kk, 3.6 * kk, 2.8 * kk, SLATE, SAND, 'u', 0.4);
      const [iu, iv] = at(6.6, 6.4);
      S.box(iu, iv, 4 * kk, 5.4 * kk, 3.6 * kk, SAND, { flat: false, win: [['l', 2, 3.2, 0, 2.6, '#5a4028']] });
      S.gable(iu, iv, 4 * kk, 5.4 * kk, 3.6 * kk, 2.8 * kk, SLATE, SAND, 'v', 0.4);
    }
    tw(small ? 0.6 : 2.2, small ? 9 : 6.8, small ? 3.4 : 3.9, 7.6, 7.2, { over: 1.12, bias: -1 });
    tw(...GL, 2.7, 6.8, 5.4, { bias: -3 });
    tw(...GR, 2.7, 6.8, 5.4, { bias: -3 });
    return wrap('rgCastle', b + S.out(), 0.25);
  };

  /** Kleine Kogge (für den Hafen): Rumpf, Kastell, gestreiftes Segel; (x, y) = Mitte der Wasserlinie, k = Größe. */
  const boat = (x, y, k) => {
    const g = lin('#a06a52', '#6a3e30', 'v');
    const T = (px, py) => P(x + px * k, y + py * k);
    let s = `<defs>${g.def}</defs>`;
    s += L(`M${T(-13, 3)} q6 2 12 0 t12 0`, '#c8dedc', 0.6 * k, ' opacity=".8"');
    s += F(`M${T(-13, -6)} Q${T(-2, 0)} ${T(11, -5)} L${T(15, -9)} Q${T(13, 2)} ${T(4, 3)} L${T(-7, 3)} Q${T(-12, 1)} ${T(-13, -6)}Z`, g.url, 0.5 * k);
    s += L(`M${T(-11, -3)} Q${T(-2, 2)} ${T(12, -4)}`, '#3a2018', 0.35 * k, ' opacity=".8"');
    s += F(`M${T(-13, -6)} L${T(-13, -10)} L${T(-6, -8)} L${T(-6, -4)}Z`, '#8e5a44', 0.45 * k);
    s += L(`M${T(0, -3)} L${T(1, -27)}`, INK, 0.7 * k) + L(`M${T(1, -26)} L${T(-12, -8)} M${T(1, -26)} L${T(13, -7)}`, INK, 0.25 * k, ' opacity=".8"');
    const sail = `M${T(-8, -23)} Q${T(1, -25)} ${T(9, -22)} Q${T(12, -13)} ${T(10, -6)} Q${T(1, -4)} ${T(-7, -7)} Q${T(-5, -15)} ${T(-8, -23)}Z`;
    s += F(sail, '#efe2cc', 0.5 * k);
    s += K.clip(sail, L(`M${T(-9, -19)} Q${T(1, -21)} ${T(12, -18)} M${T(-8, -13)} Q${T(1, -15)} ${T(12, -12)} M${T(-8, -8)} Q${T(1, -9)} ${T(12, -7)}`, '#c0503c', 2.1 * k, ' opacity=".9"')) + L(`M${T(-9, -23.4)} L${T(10, -22)}`, '#3a2018', 0.7 * k);
    return s;
  };

  /**
   * Ort aus Stein- und Fachwerkbauten. t: Typ (Rahmen), o: { unit (Maßeinheit in px), hero (feste Anordnung der Vorlage
   * für die Anordnung 0), n (Häuser sonst), tower }. v & 1: zusätzlicher Rundturm, v & 2: Hafen (Steg und Schiff unten
   * links), v >> 2: Anordnung.
   */
  const settle = (t, v, o) => {
    const [w, hh] = K.SIZE(t);
    const arr = (v || 0) >> 2;
    const heroArr = !!o.hero && arr === 0;
    const U = heroArr ? o.unit : o.unit2 || o.unit;
    const lw = o.lw;
    const r = mulberry(arr * 59 + o.seed);
    const port = (v & 2) !== 0;
    const S = scene(heroArr && o.hero === 'village' ? [w * 0.5 + 1.4, hh - 2] : [w * 0.5, hh - 3], lw);
    let b = shade(w * 0.53, hh - 4.2, w * 0.45, Math.min(hh * 0.09, 3.8), 0.3);
    const roofs = [RED, tone(RED, 0.9), tone(RED, 1.08), RED, VIOLET, BROWN, MAUVE];
    const house = (u, vv, a, bb, h, rh, roof, ridge, wallC = PLASTER, q = {}) => {
      S.box(u * U, vv * U, a * U, bb * U, h * U, wallC, { flat: false, win: ridge === 'u' ? [['r', a * U * 0.2, a * U * 0.36, h * U * 0.35, h * U * 0.7], ['r', a * U * 0.6, a * U * 0.76, h * U * 0.35, h * U * 0.7], ['l', bb * U * 0.38, bb * U * 0.62, 0, h * U * 0.55, '#4a3020']] : [['l', bb * U * 0.2, bb * U * 0.36, h * U * 0.35, h * U * 0.7], ['l', bb * U * 0.6, bb * U * 0.76, h * U * 0.35, h * U * 0.7], ['r', a * U * 0.38, a * U * 0.62, 0, h * U * 0.55, '#4a3020']], band: 0.5 });
      S.gable(u * U, vv * U, a * U, bb * U, h * U, rh * U, roof, wallC, ridge, 0.7 * U, { gwin: true, chimney: q.chimney ? [(u + a * 0.5) * U, (vv + bb * 0.5) * U] : null });
    };
    if (o.hero === 'city' && arr === 0) {
      // wie Stahlheim: Halle mit Zinnen und Tor, hoher Turm mit steilem Walmdach und Ecktürmchen, zweiter Turm mit
      // Zeltdach, kleiner Turm mit blauem Dach, Rundturm mit malvenfarbenem Kegel, Häuser mit roten Dächern
      S.box(2, 14, 26, 12, 12, STONE, { cren: 3, win: [['r', 11, 15, 0, 6.5, '#5a3c22'], ['r', 4, 5.4, 5, 8], ['r', 20, 21.4, 5, 8], ['l', 5, 6.4, 5, 8]], band: 0.84 });
      S.box(22, 24, 11, 11, 30, STONE, { flat: false, win: [['l', 2, 3.4, 16, 25], ['l', 5, 6.4, 16, 25], ['l', 8, 9.4, 16, 25], ['r', 2, 3.4, 16, 25], ['r', 5, 6.4, 16, 25], ['r', 8, 9.4, 16, 25]], band: 0.5 });
      S.pyramid(22, 24, 11, 11, 30, 15, RED, 1.2, 0.25);
      for (const [du, dv] of [[0, 0], [11, 0], [0, 11], [11, 11]]) S.round(22 + du, 24 + dv, 1.3, 3, 6, STONE, RED, { slits: 0, z0: 30, bias: du + dv > 0 ? 0.5 : -3 });
      S.box(2, 28, 9, 9, 20, STONE, { flat: false, win: [['l', 3.6, 5.4, 12, 16], ['r', 3.6, 5.4, 12, 16]], band: 0.9 });
      S.pyramid(2, 28, 9, 9, 20, 14, tone(RED, 0.95), 1, 0.3);
      S.box(-6, 30, 6, 6, 13, STONE, { flat: false, win: [['l', 2.2, 3.8, 8, 11]] });
      S.pyramid(-6, 30, 6, 6, 13, 7, BLUE, 0.9, 0.2);
      S.round(31, 9, 6, 14, 10, STONE, MAUVE, { slits: 2 });
      house(-9, 16, 10, 9, 7, 6, RED, 'v', PLASTER, { chimney: true });
      house(-12, 6, 9, 9, 7, 6, tone(RED, 1.05), 'u', PLASTER, { chimney: true });
      house(-1, -2, 10, 9, 6.5, 6, RED, 'v', PLASTER, { chimney: true });
      house(36, 16, 9, 8, 9, 6, BLUE, 'u', STONE);
      house(34, -2, 11, 9, 9, 7, tone(RED, 0.95), 'v', PLASTER, { chimney: true });
      house(40, 8, 8, 7, 8, 5, MAUVE, 'u', STONE);
    } else if (o.hero === 'village' && arr === 0) {
      // wie Oblecks Fleck: Turm mit violettem Schweifdach und Knauf, Häuser mit orangeroten, violetten und braunen Dächern
      S.box(4 * U, 7 * U, 4.4 * U, 4.4 * U, 13.4 * U, PLASTER, { flat: false, win: [['l', 1.4 * U, 2.6 * U, 9.4 * U, 11.8 * U], ['r', 1.4 * U, 2.6 * U, 9.4 * U, 11.8 * U]], band: 0.62 });
      S.pyramid(4 * U, 7 * U, 4.4 * U, 4.4 * U, 13.4 * U, 8.2 * U, VIOLET, 1.1 * U, 0.42, { ball: 1.1 * U });
      house(-0.5, 11.4, 5, 4.4, 4.2, 4.2, BROWN, 'u');
      house(-2.4, 4.2, 5.8, 6.4, 4.8, 5, '#cf6a36', 'v', PLASTER, { chimney: true });
      house(8, 7.6, 5.4, 5, 4.8, 4.4, '#c9603a', 'u', PLASTER, { chimney: true });
      house(3, -0.6, 5.2, 5.6, 4.8, 5.2, VIOLET, 'v', PLASTER, { chimney: true });
      house(8.4, 0.8, 5.4, 5.6, 4.8, 4.4, '#c4553a', 'v');
    } else {
      // frei gewürfelt: Turm in der Mitte (Stadt), Häuser ringsum
      const n = o.n + (arr % 2);
      if (o.tower) {
        const th = o.tower;
        S.box(3 * U, 3 * U, 4.6 * U, 4.6 * U, th * U, STONE, { flat: false, win: [['l', 1.6 * U, 2.8 * U, th * U * 0.62, th * U * 0.84], ['r', 1.6 * U, 2.8 * U, th * U * 0.62, th * U * 0.84]], band: 0.9 });
        S.pyramid(3 * U, 3 * U, 4.6 * U, 4.6 * U, th * U, th * U * 0.55, r() < 0.5 ? RED : VIOLET, U, 0.3, o.ball ? { ball: U } : {});
      }
      const taken = o.tower ? [[5.3, 5.3, 4]] : [];
      for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
        const a = (i / n) * 6.283 + (r() - 0.5) * 0.9 + arr;
        const rad = n < 3 ? 2.5 + i * 2 : 5 + r() * (2 + n * 0.55);
        const cu = 5.3 + Math.cos(a) * rad;
        const cv = 5.3 + Math.sin(a) * rad;
        if (taken.some((q) => Math.hypot(q[0] - cu, q[1] - cv) < q[2] + 3.1)) continue;
        taken.push([cu, cv, 3.2]);
        const big = 5.2 + r() * 1.6;
        house(cu - big / 2, cv - big / 2, big, big * (0.8 + r() * 0.3), 4.4 + r() * 1.4, 4.2 + r() * 1.2, o.n === 1 && arr === 0 ? RED : roofs[Math.floor(r() * roofs.length)], r() < 0.5 ? 'u' : 'v', r() < 0.2 ? STONE : PLASTER, { chimney: r() < 0.5 });
        i++;
      }
    }
    if (v & 1) {
      if (heroArr && o.hero === 'city') S.round(44, 24, 4.2, 15, 11, STONE, SLATE, { ticks: true });
      else S.round(12 * U, 9 * U, 2.4 * U, 8 * U, 6 * U, STONE, SLATE, { ticks: true });
    }
    b += S.out();
    if (port) {
      // Hafen: der Ort rückt verkleinert nach rechts oben; ein Holzsteg führt von seinem Fuß nach links unten, davor
      // liegt das Schiff (Inhalt etwa 0,9 : 1 wie gemalt)
      const k = w / 96;
      b = `<g transform="translate(${f1(w * 0.215)} ${f1(-hh * 0.02)}) scale(.7)">${b}</g>`;
      const p0 = [w * 0.6, hh * 0.69];
      const p1 = [w * 0.42, hh * 0.84];
      const pier = [[p0[0] - 2.2 * k, p0[1] - 1.6 * k], [p0[0] + 2.2 * k, p0[1] + 1.6 * k], [p1[0] + 2.2 * k, p1[1] + 1.6 * k], [p1[0] - 2.2 * k, p1[1] - 1.6 * k]];
      let posts = '';
      for (const tq of [0.2, 0.55, 0.9]) {
        const p = lerp(pier[0], pier[3], tq);
        const q = lerp(pier[1], pier[2], tq);
        posts += `M${P(p[0], p[1])} v${f1(-2.4 * k)} M${P(q[0], q[1])} v${f1(3 * k)}`;
      }
      b += F(poly(pier), '#8a6a4c', lw * 0.9) + L(`M${P(...lerp(pier[0], pier[1], 0.5))} L${P(...lerp(pier[3], pier[2], 0.5))}`, '#5a4028', lw * 0.5) + L(posts, '#3a2818', lw * 1.3);
      b += boat(w * 0.325, hh * 0.93, k * 1.42);
    }
    return wrap(t, b, 0.4);
  };
  const city = (v) => settle('rgCity', v, { unit: 1, unit2: 1.85, lw: 0.75, hero: 'city', seed: 3, n: 8, tower: 11 });
  const town = (v) => settle('rgTown', v, { unit: 1.75, lw: 0.7, seed: 1, n: 6, tower: 10 });
  const market = (v) => settle('rgMarket', v, { unit: 1.45, lw: 0.6, seed: 5, n: 4, tower: 8.5, ball: true });
  const village = (v) => settle('rgVillage', v, { unit: 0.84, unit2: 0.95, lw: 0.4, hero: 'village', seed: 7, n: 4, tower: 8, ball: true });
  const hamlet = (v) => settle('rgHamlet', v, { unit: 1.05, lw: 0.4, seed: 9, n: 1, tower: 0 });

  /**
   * Elfenbauten, weiß mit petrolgrünen und blauen Dächern. v % 4: 0 Rundturm mit grünem Kegeldach und drei grüne Hallen,
   * 1 große blaue Kuppelhalle mit heller Spitze, grüne Halle, kleine blaue Kuppel und schlanker Turm, 2 nur Kuppel und
   * Halle, 3 wie 0, seitenverkehrt.
   */
  const elfHome = (v) => {
    const [w, hh] = K.SIZE('rgElfHome');
    const k = (((v || 0) % 4) + 4) % 4;
    const S = scene([w * 0.5, hh - 4], 0.6);
    let b = shade(w * 0.54, hh - 5, w * 0.44, 4.4, 0.3);
    const hall = (u, vv, a, bb, h, rh, ridge, roof = EGREEN) => {
      S.box(u, vv, a, bb, h, WHITE, { flat: false, win: ridge === 'u' ? [['r', a * 0.18, a * 0.32, 0, h * 0.8, '#8a9a98'], ['r', a * 0.44, a * 0.58, 0, h * 0.8, '#8a9a98'], ['r', a * 0.7, a * 0.84, 0, h * 0.8, '#8a9a98']] : [['l', bb * 0.18, bb * 0.32, 0, h * 0.8, '#8a9a98'], ['l', bb * 0.44, bb * 0.58, 0, h * 0.8, '#8a9a98'], ['l', bb * 0.7, bb * 0.84, 0, h * 0.8, '#8a9a98']] });
      S.gable(u, vv, a, bb, h, rh, roof, WHITE, ridge, 0.9, { gwin: true });
    };
    if (k === 0 || k === 3) {
      S.round(13, 13, 7, 17, 15, WHITE, EGREEN, { slits: 0, over: 1.12 });
      hall(-6, 12, 9, 12, 5, 8, 'v');
      hall(2, -2, 9, 8, 5, 8, 'u');
      hall(17, 0, 10, 8, 5.5, 8, 'v');
      hall(-2, 5, 6, 6, 5, 8, 'u');
    } else {
      S.round(15, 15, 13.6, 7, 24, WHITE, EBLUE, { slits: 0, arches: 5, tip: 0.2, over: 1.06 });
      if (k === 1) S.round(27, 18, 2.5, 20, 11, WHITE, EBLUE, { slits: 1 });
      hall(-7, 8, 8, 13, 6, 9, 'v');
      S.round(k === 1 ? 22 : 20, -2, 7.4, 6, 14, WHITE, EBLUE, { slits: 0, arches: 3, dome: true, lancet: true });
    }
    const body = b + S.out();
    return wrap('rgElfHome', k === 3 ? `<g transform="translate(${w} 0) scale(-1 1)">${body}</g>` : body, 0.35);
  };

  /**
   * Zeltlager. v % 4: 0 ganze Gruppe, 1 großes rotes Doppelzelt mit hellen Bahnen, 2 rundes rotes Zelt, 3 helles Zelt.
   */
  const camp = (v) => {
    const [w, hh] = K.SIZE('rgCamp');
    const k = (((v || 0) % 4) + 4) % 4;
    const RD = '#b23a34';
    const CR = '#e9dcc2';
    const lw = 0.55;
    /** Doppelzelt: zwei Firste nebeneinander, niedrige gestreifte Wand, helle Bahnen, geschwungene Spitzen. */
    const pavilion = (x, yb, pw, ph) => {
      const wl = ph * 0.3;
      const e0 = [x, yb - wl];
      const e1 = [x + pw, yb - wl];
      const p1 = [x + pw * 0.27, yb - ph];
      const p2 = [x + pw * 0.73, yb - ph];
      const va = [x + pw * 0.5, yb - ph * 0.62];
      let s = shade(x + pw * 0.55, yb, pw * 0.6, 2, 0.3);
      // Wand mit Streifen
      s += F(poly([[x + pw * 0.04, yb], e0, e1, [x + pw * 0.96, yb]]), RD, lw);
      let st = '';
      for (let i = 1; i < 9; i++) st += `M${P(x + (pw * i) / 9, yb - wl)} L${P(x + pw * 0.04 + (pw * 0.92 * i) / 9, yb)}`;
      s += L(st, CR, lw * 0.9, ' opacity=".8"');
      // Dach: rot, darauf je First eine helle Bahn
      s += F(poly([[e0[0] - pw * 0.05, e0[1] + 0.6], p1, va, p2, [e1[0] + pw * 0.05, e1[1] + 0.6]]), RD, lw);
      s += F(poly([lerp(e0, p1, 0.35), p1, va, lerp(e0, va, 0.55)]), CR, lw * 0.8) + F(poly([lerp(e1, p2, 0.35), p2, va, lerp(e1, va, 0.55)]), tone(CR, 0.9), lw * 0.8);
      s += L(`M${P(p1[0], p1[1])} L${P(lerp(e0, va, 0.5)[0], yb - wl)} M${P(p2[0], p2[1])} L${P(lerp(e1, va, 0.5)[0], yb - wl)}`, tone(RD, 0.6), lw * 0.7);
      // geschwungene Spitzen und Eingang
      s += F(`M${P(p1[0], p1[1])} q${f1(-pw * 0.05)} ${f1(-ph * 0.16)} ${f1(-pw * 0.1)} ${f1(-ph * 0.26)} q${f1(pw * 0.02)} ${f1(ph * 0.16)} ${f1(pw * 0.13)} ${f1(ph * 0.28)}Z`, RD, lw * 0.8) + F(`M${P(p2[0], p2[1])} q${f1(pw * 0.05)} ${f1(-ph * 0.16)} ${f1(pw * 0.1)} ${f1(-ph * 0.26)} q${f1(-pw * 0.02)} ${f1(ph * 0.16)} ${f1(-pw * 0.13)} ${f1(ph * 0.28)}Z`, RD, lw * 0.8);
      s += `<path d="M${P(x + pw * 0.44, yb)} L${P(x + pw * 0.5, yb - wl * 0.95)} L${P(x + pw * 0.56, yb)}Z" fill="#3a1a18"/>`;
      return s;
    };
    /** Rundzelt: Kuppel mit gezacktem Saum und dunkleren Bahnen. */
    const dome = (x, yb, tw, th, col) => {
      let s = shade(x + tw * 0.56, yb, tw * 0.58, 1.8, 0.3);
      const g = lin(tone(col, 1.2), tone(col, 0.72), 'h');
      s += `<defs>${g.def}</defs>${F(`M${P(x, yb - th * 0.2)} Q${P(x + tw * 0.08, yb - th * 0.8)} ${P(x + tw / 2, yb - th)} Q${P(x + tw * 0.92, yb - th * 0.8)} ${P(x + tw, yb - th * 0.2)} L${P(x + tw * 0.96, yb)} Q${P(x + tw / 2, yb + th * 0.12)} ${P(x + tw * 0.04, yb)}Z`, g.url, lw)}`;
      let d = '';
      for (let i = 1; i < 6; i++) d += `M${P(x + tw / 2, yb - th)} Q${P(x + (tw * i) / 6, yb - th * 0.6)} ${P(x + (tw * i) / 6 + (i - 3) * tw * 0.03, yb - th * 0.16)}`;
      s += L(d, tone(col, 0.55), lw * 0.7, ' opacity=".8"');
      let z = `M${P(x, yb - th * 0.2)}`;
      for (let i = 1; i <= 8; i++) z += ` l${f1(tw / 16)} ${f1(th * 0.1)} l${f1(tw / 16)} ${f1(-th * 0.1)}`;
      s += L(z, tone(col, 0.5), lw * 0.8) + L(`M${P(x + tw / 2, yb - th)} v${f1(-th * 0.22)}`, INK, lw) + F(`M${P(x + tw / 2, yb - th * 1.22)} l${f1(tw * 0.14)} ${f1(th * 0.05)} l${f1(-tw * 0.14)} ${f1(th * 0.07)}Z`, col, lw * 0.6);
      return s;
    };
    /** Helles Firstzelt mit blauem Muster und dunklem Eingang. */
    const ridge = (x, yb, tw, th) => {
      let s = shade(x + tw * 0.56, yb, tw * 0.58, 1.6, 0.28);
      const top = [x + tw * 0.5, yb - th];
      s += F(poly([[x, yb], top, [x + tw, yb], [x + tw * 0.5, yb + th * 0.14]]), CR, lw);
      s += F(poly([top, [x + tw, yb], [x + tw * 0.62, yb + th * 0.1]]), tone(CR, 0.84), lw * 0.8);
      s += L(`M${P(x + tw * 0.2, yb - th * 0.28)} l${f1(tw * 0.06)} ${f1(-th * 0.14)} l${f1(tw * 0.06)} ${f1(th * 0.14)} l${f1(-tw * 0.06)} ${f1(th * 0.14)}Z M${P(x + tw * 0.33, yb - th * 0.5)} l${f1(tw * 0.05)} ${f1(-th * 0.12)} l${f1(tw * 0.05)} ${f1(th * 0.12)} l${f1(-tw * 0.05)} ${f1(th * 0.12)}Z`, '#6a82a8', lw * 0.6);
      s += `<path d="M${P(x + tw * 0.44, yb + th * 0.1)} L${P(x + tw * 0.5, yb - th * 0.5)} L${P(x + tw * 0.57, yb + th * 0.1)}Z" fill="#7a2a26"/>`;
      return s;
    };
    let b;
    if (k === 1) b = pavilion(1.5, hh - 2.5, w - 3, hh - 7);
    else if (k === 2) b = dome(w * 0.14, hh - 4, w * 0.72, hh * 0.62, RD);
    else if (k === 3) b = ridge(w * 0.05, hh - 6, w * 0.9, hh * 0.58);
    else b = pavilion(1, 15, 22, 12) + dome(25, 14, 13, 9, RD) + ridge(12, 24.5, 18, 8) + `<circle cx="34" cy="${hh - 5}" r="2.6" fill="#f0a040" opacity=".4"/><circle cx="34" cy="${hh - 5}" r="1.3" fill="#e8822a"/>`;
    return wrap('rgCamp', b, 0.35);
  };

  /** Turm: 0 Wachturm (Stein, Zinnen, rotes Zeltdach), 1 Zauberturm (rund, violettes Kegeldach), 2 Leuchtturm auf Felsen. */
  const tower = (v) => {
    const [w, hh] = K.SIZE('rgTower');
    const k = (((v || 0) % 3) + 3) % 3;
    const lw = 0.6;
    let b = shade(w * 0.54, hh - 3.6, w * 0.44, 3, 0.3);
    if (k === 2) {
      const yb = hh - 3;
      const rk = lin('#b9b7b2', '#77756f', 'v');
      const rock = (x, y, s) => F(poly([[x - 4 * s, y], [x - 3.4 * s, y - 3.6 * s], [x - 0.6 * s, y - 5 * s], [x + 3 * s, y - 4 * s], [x + 4.4 * s, y]]), rk.url, lw * 0.9) + L(`M${P(x - 0.6 * s, y - 5 * s)} L${P(x + 0.6 * s, y - 1 * s)}`, '#5a5852', lw * 0.6);
      b += `<defs>${rk.def}</defs>${rock(8, yb - 2, 1)}${rock(21, yb - 3, 1)}`;
      const S = scene([w * 0.45, yb - 4], lw);
      // sechseckig wirkender Schaft: zwei Wandflächen, sich verjüngend über zwei Stufen
      S.box(0, 0, 7.6, 7.6, 3, GREY, { flat: false });
      S.box(0.5, 0.5, 6.6, 6.6, 16.5, GREY, { z0: 3, win: [['l', 2.6, 3.6, 4.4, 6.2], ['l', 2.6, 3.6, 10.5, 12.3], ['r', 2.6, 3.6, 7, 8.8]], bias: -0.1 });
      S.pyramid(0.5, 0.5, 6.6, 6.6, 19.5, 3.2, '#b8402c', 1.3, 0, { bias: -0.2 });
      S.box(1.4, 1.4, 4.8, 4.8, 6, GREY, { z0: 21.7, flat: false, win: [['l', 1.6, 3.2, 2.2, 4.8, '#f3e2a0'], ['r', 1.6, 3.2, 2.2, 4.8, '#e0c878']], bias: -0.3 });
      S.pyramid(1.4, 1.4, 4.8, 4.8, 27.7, 4.4, '#b8402c', 1.2, 0, { bias: -0.4, ball: 0.7 });
      // Wärterhaus rechts vorn
      S.box(7.4, -3, 4, 3.6, 3.2, GREY, { flat: false, win: [['l', 1.2, 2.4, 0, 2.1, '#4a3020']] });
      S.gable(7.4, -3, 4, 3.6, 3.2, 2.6, '#b8402c', GREY, 'u', 0.5);
      b += S.out() + rock(11.6, yb, 1.1) + rock(17.6, yb + 0.4, 0.9) + rock(22.8, yb, 0.75) + rock(6, yb + 0.5, 0.7);
      return wrap('rgTower', b, 0.35);
    }
    const S = scene([w * 0.5, hh - 4], lw);
    if (k === 1) S.round(4, 4, 5.2, 22, 12.5, GREY, '#5a4a8a', { slits: 2, ticks: true });
    else {
      S.box(0, 0, 8.4, 8.4, 23, STONE, { cren: 2.8, win: [['l', 3.4, 5, 12, 17], ['r', 3.4, 5, 7, 11], ['l', 3, 5.4, 0, 6, '#4a3020']], band: 0.88 });
      S.pyramid(1.2, 1.2, 6, 6, 24, 8, RED, 0.6, 0.1);
    }
    b += S.out();
    if (k === 1) b += `<circle cx="${f1(w * 0.5)}" cy="${f1(hh - 4 - 4 - 22 - 13)}" r="1.6" fill="#e7c64a" stroke="${INK}" stroke-width=".5"/>`;
    return wrap('rgTower', b, 0.35);
  };

  /**
   * Feld-Parzellen in Schrägansicht. v % 4: 0 gezäunter brauner Acker mit Furchen, 1 drei goldene Heu- oder Kornreihen,
   * 2 kleine gelbgrüne Saat-Parzelle, 3 gezäunter Acker mit Strohballen.
   */
  const field = (v) => {
    const [w, hh] = K.SIZE('rgField');
    const k = (((v || 0) % 4) + 4) % 4;
    const r = mulberry(k * 7 + 3);
    const WOOD = '#6a4626';
    let b = '';
    if (k === 1) {
      // drei Reihen, schräg von links hinten nach rechts vorn
      b += shade(w * 0.52, hh * 0.62, w * 0.36, hh * 0.3, 0.2);
      for (let i = 0; i < 3; i++) {
        const x0 = w * 0.22 + i * w * 0.1;
        const y0 = hh * 0.58 - i * hh * 0.17;
        const pts = [];
        for (let q = 0; q <= 5; q++) pts.push([x0 + q * w * 0.085 + (r() - 0.5), y0 + q * hh * 0.055 - 2.4 - r() * 0.8]);
        for (let q = 5; q >= 0; q--) pts.push([x0 + q * w * 0.085 + (r() - 0.5), y0 + q * hh * 0.055 + 2.4 + r() * 0.8]);
        const g = K.grad([[0, '#d8b470'], [0.5, '#c29a52'], [1, '#8e6a30']], 'v');
        b += `<defs>${g.def}</defs>${F(K.lobes(pts, 0.22, r), g.url, 0.8, '#3e2810')}${L(`M${P(x0 + 1, y0 + 0.2)} l${f1(w * 0.4)} ${f1(hh * 0.26)}`, '#8a6420', 0.5, ' opacity=".6" stroke-dasharray="1.6 1.2"')}`;
      }
      return wrap('rgField', b, 0.4);
    }
    // Viereck in Schrägansicht: lange Seite fast waagrecht, kurze schräg nach hinten
    const s = k === 2 ? 0.62 : 1;
    const cx = w / 2;
    const cy = hh / 2 + 1;
    const A = k === 2 ? [cx - 11, cy + 5] : [cx - 19 * s, cy + 6 * s];
    const B = k === 2 ? [cx + 8, cy + 8] : [cx + 15 * s, cy + 10 * s];
    const C = k === 2 ? [cx + 12, cy - 6] : [cx + 20 * s, cy - 6 * s];
    const D = k === 2 ? [cx - 7, cy - 9] : [cx - 13 * s, cy - 10 * s];
    const quad = poly([A, B, C, D]);
    const soil = k === 2 ? lin('#84843a', '#6a6a28', 'v') : lin('#7e5a34', '#5e4022', 'v');
    b += shade(cx + 2, cy + 6 * s, 22 * s, 7 * s, 0.22) + `<defs>${soil.def}</defs>${F(quad, soil.url, 0.6, '#3a2616')}`;
    // Furchen längs der langen Seite, leicht gewellt
    let fur = '';
    const m = k === 2 ? 4 : 6;
    for (let i = 1; i < m; i++) {
      const p = lerp(A, D, i / m);
      const q = lerp(B, C, i / m);
      const mid = lerp(p, q, 0.5);
      fur += `M${P(p[0], p[1])} Q${P(mid[0], mid[1] + (i % 2 ? 1 : -1) * 0.9)} ${P(q[0], q[1])}`;
    }
    b += K.clip(quad, L(fur, k === 2 ? '#c2bc5a' : '#b08a52', k === 2 ? 0.9 : 1.1, k === 2 ? ' stroke-dasharray="1.2 1.4"' : ' opacity=".85"') + L(fur, k === 2 ? '#5a5a20' : '#3e2814', 0.4, ' opacity=".7" transform="translate(0 0.8)"'));
    if (k !== 2) {
      // Zaun: Pfosten und zwei Riegel
      let posts = '';
      let rails = '';
      for (const [p, q, n] of [[D, C, 5], [A, D, 3], [C, B, 3], [A, B, 5]]) {
        for (let i = 0; i <= n; i++) {
          const z = lerp(p, q, i / n);
          posts += `M${P(z[0], z[1] + 0.4)} v-3.4`;
        }
        rails += `M${P(p[0], p[1] - 1.2)} L${P(q[0], q[1] - 1.2)} M${P(p[0], p[1] - 2.6)} L${P(q[0], q[1] - 2.6)}`;
      }
      b += L(rails, WOOD, 0.6) + L(posts, '#2e1c0e', 1.3) + L(posts, '#8a6238', 0.6);
    }
    if (k === 3) {
      for (const [x, y] of [[cx - 5, cy - 1], [cx + 5, cy + 2], [cx + 9, cy - 3]]) b += `<ellipse cx="${f1(x + 1)}" cy="${f1(y + 1.6)}" rx="3" ry="1.2" fill="#0e1408" opacity=".3"/><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="2.6" ry="2.2" fill="#d8b860" stroke="#5a4020" stroke-width=".5"/><path d="M${P(x - 1.2, y)} q1.2 -1.4 2.4 0" fill="none" stroke="#8a6a28" stroke-width=".4"/>`;
    }
    return wrap('rgField', b, 0.4);
  };

  /**
   * Brücke, längs der x-Achse gezeichnet (rot dreht sie in Wegrichtung). v: 0 helle Steinplatte mit Brüstungen (von
   * oben), 1 schmaler dunkler Holzsteg auf Pfählen, 2 Bogenbrücke von der Seite (Fahrbahn mit Brüstung, darunter der gemauerte Bogen über dem Wasser).
   */
  const bridge = (v) => {
    const [w, hh] = K.SIZE('rgBridge');
    const k = (((v || 0) % 3) + 3) % 3;
    if (k === 2) {
      const g = lin('#d6d4cc', '#a9a79f', 'v');
      const yD = 2.6;
      let b = `<defs>${g.def}</defs>`;
      // Mauerwerk mit Bogen
      const face = `M${P(2.5, yD + 4)} L${P(w - 2.5, yD + 4)} L${P(w - 4, hh - 0.6)} L${P(w * 0.72, hh - 0.6)} Q${P(w * 0.7, yD + 5.2)} ${P(w * 0.5, yD + 5)} Q${P(w * 0.3, yD + 5.2)} ${P(w * 0.28, hh - 0.6)} L${P(4, hh - 0.6)}Z`;
      b += `<path d="M${P(w * 0.28, hh - 0.6)} Q${P(w * 0.3, yD + 5.2)} ${P(w * 0.5, yD + 5)} Q${P(w * 0.7, yD + 5.2)} ${P(w * 0.72, hh - 0.6)}Z" fill="#5c7b7e"/>`;
      b += F(face, '#b3b1a9', 0.7) + L(`M${P(w * 0.3, hh - 4)} l-2.4 -0.6 M${P(w * 0.34, yD + 7.6)} l-2 -1.6 M${P(w * 0.43, yD + 5.6)} l-0.8 -1.6 M${P(w * 0.57, yD + 5.6)} l0.8 -1.6 M${P(w * 0.66, yD + 7.6)} l2 -1.6 M${P(w * 0.7, hh - 4)} l2.4 -0.6`, '#6e6c66', 0.5);
      // Fahrbahn mit Brüstung, leicht gewölbt
      b += F(`M${P(0.8, yD + 1)} Q${P(w / 2, yD - 2.2)} ${P(w - 0.8, yD + 1)} L${P(w - 0.8, yD + 4.4)} Q${P(w / 2, yD + 1.6)} ${P(0.8, yD + 4.4)}Z`, g.url, 0.8);
      b += L(`M${P(1.4, yD + 2.4)} Q${P(w / 2, yD - 0.6)} ${P(w - 1.4, yD + 2.4)}`, '#8a8880', 0.5) + L(`M${P(w * 0.2, yD + 0.2)} v2.6 M${P(w * 0.4, yD - 0.6)} v2.6 M${P(w * 0.6, yD - 0.6)} v2.6 M${P(w * 0.8, yD + 0.2)} v2.6`, '#8a8880', 0.45);
      return wrap('rgBridge', b, 0.25);
    }
    if (k === 1) {
      // Holzsteg: schmal, dunkle Bohlen quer, an beiden Seiten Pfähle
      const wood = lin('#74584a', '#57403a', 'v');
      const y0 = 5.6;
      const y1 = hh - 5.6;
      let b = `<defs>${wood.def}</defs><path d="M2 ${f1(y1 + 1.4)} H${f1(w - 2)}" stroke="#0e1408" stroke-width="2" opacity=".26"/>`;
      b += F(`M${P(1.5, y0)} H${f1(w - 1.5)} V${f1(y1)} H1.5Z`, wood.url, 0.7);
      let joints = '';
      for (let x = 4.4; x < w - 3; x += 2.9) joints += `M${P(x, y0 + 0.6)} V${f1(y1 - 0.6)}`;
      b += L(joints, '#3a2a20', 0.45, ' opacity=".8"');
      for (let x = 4; x < w - 2; x += 7.2) b += F(`M${P(x - 0.9, y0 - 1.6)} h1.8 v2.4 h-1.8Z M${P(x - 0.9, y1 - 0.8)} h1.8 v2.6 h-1.8Z`, '#4a3428', 0.5);
      return wrap('rgBridge', b, 0.25);
    }
    const deck = lin('#d9d7d0', '#bdbbb3', 'v');
    const rail = '#ecebe6';
    let b = `<defs>${deck.def}</defs><path d="M1 ${f1(hh - 1.6)} H${f1(w - 1)}" stroke="#0e1408" stroke-width="2.4" opacity=".28"/>`;
    b += F(`M${P(2, 3.4)} H${f1(w - 2)} V${f1(hh - 3.4)} H2Z`, deck.url, 0.8);
    let joints = '';
    for (let x = 6; x < w - 4; x += 5.2) joints += `M${P(x, 4.4)} V${f1(hh - 4.4)}`;
    b += L(joints, '#9a988f', 0.4, ' opacity=".7"');
    for (const y of [2, hh - 4.6]) b += F(`M${P(1.2, y)} H${f1(w - 1.2)} v2.6 H1.2Z`, rail, 0.7);
    b += F(`M${P(0.4, 1.2)} h3 v${f1(hh - 2.4)} h-3Z M${P(w - 3.4, 1.2)} h3 v${f1(hh - 2.4)} h-3Z`, '#cfcdc5', 0.7);
    return wrap('rgBridge', b, 0.25);
  };
  return { castle, city, town, market, village, hamlet, elfHome, camp, tower, field, bridge };
}

// --- Wracks und Seeschlange ----------------------------------------------------------------------------------------------
function miscArt(K) {
  const { P, F, L, wrap, f1, mulberry, poly, lin, tube, bez, INK, shade, lerp } = K;
  const HULL = ['#9a7250', '#5a3c28'];
  const rock = (x, y, s) => F(poly([[x - 5 * s, y], [x - 4 * s, y - 4 * s], [x - 1 * s, y - 5.4 * s], [x + 3.6 * s, y - 4 * s], [x + 5 * s, y]]), '#a9a8a2', 0.7) + L(`M${P(x - 1 * s, y - 5.2 * s)} l${f1(1.6 * s)} ${f1(4 * s)}`, '#6e6c66', 0.5);
  const ripple = (x, y, rx) => L(`M${P(x - rx, y)} q${f1(rx * 0.5)} ${f1(rx * 0.16)} ${f1(rx)} 0 t${f1(rx)} 0 M${P(x - rx * 0.7, y + 2)} q${f1(rx * 0.35)} ${f1(rx * 0.14)} ${f1(rx * 0.7)} 0`, '#263a44', 0.6, ' opacity=".7"');
  /** Zerfetztes Segel an einer Rah von a nach b, drop px lang. */
  const tatters = (r, a, b, drop) => {
    const pts = [a, b];
    const n = 5;
    for (let k = n; k >= 0; k--) pts.push([a[0] + ((b[0] - a[0]) * k) / n + (r() - 0.5) * 1.6, a[1] + ((b[1] - a[1]) * k) / n + drop * (k % 2 ? 0.5 + r() * 0.3 : 0.85 + r() * 0.3)]);
    return F(poly(pts), '#e6dcc8', 0.6);
  };
  /** Ein Wrack: 1 gekenterter Rumpf mit schiefem Mast, 2 Masten mit zerfetzten Segeln (sinkend), 3 Bug auf Felsen. */
  const part = (k, x, y, s, r) => {
    const g = lin(HULL[0], HULL[1], 'v');
    const T = (px, py) => [x + px * s, y + py * s];
    const D = (pts) => poly(pts.map(([px, py]) => T(px, py)));
    let b = `<defs>${g.def}</defs>`;
    if (k === 1) {
      b += ripple(x, y + 2 * s, 20 * s) + rock(x - 17 * s, y + 1 * s, 0.9 * s) + rock(x + 6 * s, y + 2 * s, 1.1 * s);
      b += F(D([[-22, -3], [-15, 2], [8, 2], [20, -5], [13, -4], [9, -9], [3, -5], [-3, -10], [-9, -5], [-15, -8]]), g.url, 0.7);
      b += L(`M${P(...T(-17, -1))} Q${P(...T(-2, 3))} ${P(...T(15, -3))} M${P(...T(-6, -6))} l${f1(1 * s)} ${f1(6 * s)} M${P(...T(1, -6))} l${f1(1 * s)} ${f1(7 * s)} M${P(...T(7, -6))} l${f1(1 * s)} ${f1(6 * s)}`, '#2e1c10', 0.5);
      b += L(`M${P(...T(-12, -6))} L${P(...T(-21, -20))} M${P(...T(2, -5))} L${P(...T(24, -13))}`, INK, 1 * s) + L(`M${P(...T(-20, -17))} L${P(...T(8, -9))}`, INK, 0.35 * s, ' opacity=".8"');
    } else if (k === 2) {
      b += ripple(x + 2 * s, y + 1 * s, 16 * s) + rock(x + 19 * s, y, 1 * s) + rock(x - 14 * s, y + 1 * s, 0.8 * s);
      // schräger Rumpfrest, zwei Masten mit Rahen und Segelfetzen
      b += F(D([[2, 0], [6, -11], [15, -21], [21, -9], [22, 0]]), g.url, 0.7) + L(`M${P(...T(6, -8))} l${f1(13 * s)} ${f1(2 * s)} M${P(...T(9, -14))} l${f1(9 * s)} ${f1(2 * s)}`, '#2e1c10', 0.5);
      b += L(`M${P(...T(0, -2))} L${P(...T(-9, -30))} M${P(...T(9, -5))} L${P(...T(14, -28))}`, INK, 1.1 * s);
      b += L(`M${P(...T(-17, -23))} L${P(...T(-1, -27))} M${P(...T(-14, -12))} L${P(...T(2, -16))}`, INK, 0.7 * s);
      b += tatters(r, T(-17, -23), T(-1, -27), 8 * s) + tatters(r, T(-14, -12), T(2, -16), 7 * s);
    } else {
      b += ripple(x, y + 2 * s, 20 * s) + rock(x - 16 * s, y + 2 * s, 1.1 * s) + rock(x - 6 * s, y + 3 * s, 0.9 * s) + rock(x + 12 * s, y + 2 * s, 1 * s);
      // aufragender Bug mit Reling, gebrochene Planken, Bugspriet nach rechts
      b += F(D([[-16, -1], [-20, -18], [-6, -14], [6, -10], [12, -3], [4, -1], [1, -6], [-4, 0]]), g.url, 0.7);
      b += F(D([[-20, -18], [-21, -22], [-7, -18], [-6, -14]]), '#b08a62', 0.6);
      b += L(`M${P(...T(-17, -8))} Q${P(...T(-6, -6))} ${P(...T(8, -5))}`, '#2e1c10', 0.5) + `<circle cx="${f1(T(-12, -11)[0])}" cy="${f1(T(-12, -11)[1])}" r="${f1(0.9 * s)}" fill="#2e1c10"/><circle cx="${f1(T(-8, -10)[0])}" cy="${f1(T(-8, -10)[1])}" r="${f1(0.9 * s)}" fill="#2e1c10"/>`;
      b += L(`M${P(...T(-18, -20))} L${P(...T(-20, -22.5))} M${P(...T(6, -8))} L${P(...T(20, -12))} L${P(...T(26, -3))}`, INK, 1 * s);
    }
    return b;
  };
  /** rgWreck: v % 4: 0 drei Wracks als Gruppe, 1–3 einzeln (siehe part). */
  const wreck = (v) => {
    const [w, hh] = K.SIZE('rgWreck');
    const k = (((v || 0) % 4) + 4) % 4;
    const r = mulberry(19 + k);
    const b = k === 0 ? part(1, 21, 34, 0.74, r) + part(3, 70, 30, 0.72, r) + part(2, 44, hh - 4, 0.78, r) : k === 2 ? part(2, w * 0.47, hh - 5, 1.6, r) : part(k, w * 0.5, hh * 0.78, 1.6, r);
    return wrap('rgWreck', b, 0.4);
  };

  /**
   * Seeschlange, fast schwarzblau: links vorn Kopf und Hals aus dem Wasser (kurze helle Hörner, rostrote Kiemenflossen,
   * Zähne), dahinter – weiter oben im Bild – ein Bogen mit Rückenstacheln, ganz hinten die gegabelte Schwanzspitze; jedes
   * Stück taucht an seiner eigenen Stelle ein, mit feinen dunklen Wellenbögen.
   */
  const serpent = () => {
    const [w, hh] = K.SIZE('rgSeaMonster');
    const wl = hh - 9;
    const g = lin('#454852', '#1e222a', 'v');
    const SP = '#2c3038';
    const wlA = wl - 8;
    const wlT = wl - 36;
    let b = `<defs>${g.def}</defs>`;
    const spines = (pts, from, to, size, sgn = 1) => {
      let d = '';
      for (let i = from; i < to; i += 2) {
        const a = pts[i - 1];
        const c = pts[i + 1];
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
        const tx = (c[0] - a[0]) / len;
        const ty = (c[1] - a[1]) / len;
        const p = pts[i];
        d += `M${P(p[0] - tx * size * 0.6, p[1] - ty * size * 0.6)} L${P(p[0] + sgn * ty * size * 2.2 - tx * size * 0.6, p[1] - sgn * tx * size * 2.2 - ty * size * 0.6)} L${P(p[0] + tx * size * 0.6, p[1] + ty * size * 0.6)}Z `;
      }
      return F(d, SP, 0.6);
    };
    // Bogen in der Mitte
    const arch = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + (i / 16) * Math.PI;
      arch.push([w * 0.6 + Math.cos(a) * w * 0.115, wlA + Math.sin(a) * hh * 0.7]);
    }
    b += ripple(w * 0.485, wlA + 1, 9) + ripple(w * 0.715, wlA + 1, 9);
    b += spines(arch, 2, 15, 2.3, 1) + F(tube(arch, (t) => 6.4 - Math.abs(t - 0.5) * 3), g.url, 1.1);
    b += L(poly(arch.slice(3, 13).map(([x, y]) => [x + (w * 0.6 - x) * 0.3, y + (wlA - y) * 0.28]), false), '#676a73', 1, ' opacity=".5"');
    // Schwanzspitze rechts: gegabelt
    const tail = bez([w * 0.86, wlT], [w * 0.875, wlT - 11], [w * 0.9, wlT - 20], [w * 0.955, wlT - 27], 8);
    b += ripple(w * 0.865, wlT + 1, 7) + F(tube(tail, (t) => 3 * (1 - t) + 0.4), g.url, 1);
    b += F(poly([tail[4], [tail[4][0] + 9, tail[4][1] - 3], [tail[5][0] + 1, tail[5][1] - 1]]), '#2a2e36', 0.8) + F(poly([tail[2], [tail[2][0] + 8, tail[2][1] + 1], [tail[3][0] + 1, tail[3][1]]]), '#2a2e36', 0.8);
    // Hals und Kopf links: Hals steigt nach links oben, Kopf senkt sich nach links unten
    const neck = bez([w * 0.33, wl], [w * 0.335, wl - 17], [w * 0.29, wl - 31], [w * 0.2, wl - 32], 14);
    b += ripple(w * 0.33, wl + 1, 11);
    b += spines(neck, 2, 13, 2.6, -1) + F(tube(neck, (t) => 7 - t * 1.6), g.url, 1.1);
    const hx = w * 0.2;
    const hy = wl - 32;
    // Hörner und Kiemenflossen hinter dem Kopf
    b += F(poly([[hx + 6, hy - 5], [hx + 5, hy - 14], [hx + 1, hy - 6]]), '#8a9a9a', 0.8) + F(poly([[hx + 11, hy - 3], [hx + 16, hy - 12], [hx + 6, hy - 4]]), '#8a9a9a', 0.8) + F(poly([[hx + 14, hy], [hx + 21, hy - 6], [hx + 11, hy - 1]]), '#8a9a9a', 0.7);
    b += F(poly([[hx + 4, hy - 2], [hx + 17, hy - 12], [hx + 13, hy - 3], [hx + 20, hy - 3], [hx + 10, hy + 4]]), '#c0502c', 0.8);
    // Kopf: keilförmig nach links unten, offenes Maul mit Zähnen
    b += F(`M${P(hx + 9, hy - 6)} Q${P(hx - 2, hy - 9)} ${P(hx - 12, hy + 2)} L${P(hx - 21, hy + 13)} L${P(hx - 17, hy + 16)} L${P(hx - 9, hy + 12)} L${P(hx - 13, hy + 20)} Q${P(hx - 4, hy + 20)} ${P(hx + 2, hy + 12)} Q${P(hx + 9, hy + 6)} ${P(hx + 9, hy - 6)}Z`, g.url, 1.1);
    b += L(`M${P(hx - 16, hy + 13)} l1.6 2.2 l1.4 -2 l1.6 2 l1.4 -2 l1.4 1.8`, '#efe8d8', 0.7) + L(`M${P(hx - 9, hy - 3)} L${P(hx + 1, hy - 5)}`, '#15181e', 1.4);
    b += F(poly([[hx - 2, hy + 13], [hx + 7, hy + 16], [hx + 3, hy + 8]]), '#c0502c', 0.7);
    void shade;
    void lerp;
    return wrap('rgSeaMonster', `<g transform="translate(${f1(w * 0.05)} 0) scale(.9 1)">${b}</g>`, 0.5);
  };
  return { wreck, serpent };
}

/**
 * Alle fein gezeichneten Symbole des Stils „Bemalt“. h: { svgF, f1, mulberry } – liefert { name: (v, B) → SVG-Text }.
 * Jede Zeichnung zählt ihre Kennungen von vorn (gleiche Zeichnung → gleicher SVG-Text); im Stil „Pergament“ (B.region)
 * erscheint sie in Sepia.
 */
export function fineArt(h) {
  const K = kit(h);
  const api = { ...treeArt(K), ...rockArt(K), ...bannerArt(K), ...placeArt(K), ...miscArt(K) };
  for (const k of Object.keys(api)) {
    const fn = api[k];
    api[k] = (...args) => {
      K.st.gid = 0;
      K.st.mode = args.find((a) => a && typeof a === 'object' && a.region)?.region || 'illustrated';
      return fn(...args);
    };
  }
  return api;
}
