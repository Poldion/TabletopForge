// Kartenbauer: Gegenstände für den Generator „castle“ und „tower“ (gen/castle.js, gen/tower.js) im Stil des Katalogs – siehe mb-assets5.js als Vorbild
// (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben). Neue Kennungen bitte mit eindeutigem Namen.
// Alles von oben gesehen, im Kampfmaßstab (ein Feld = 70 px). Größen, die von der Variante abhängen, in castle-dims.js.
import { tr } from '../i18n.js';
import { FLIGHT_LEN, roofDims, roofVary, walkwayDims } from './castle-dims.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function castleGenAssets(h) {
  const { svg, svgF, O, T, WD, disc, grain, smoothPath, f1, INK, mulberry } = h;
  const st = ['#c9c7aa', '#bfbda0', '#b3b194', '#9d9b80', '#7c7a64', '#5e5c4b']; // Stein hell … dunkel
  const iron = ['#8a897e', '#6c6b64', '#4a4944', '#2a2622'];
  const brass = ['#d9b45a', '#b8913a', '#8a6a26'];
  const fire = { bright: 20, dim: 20, color: '#ff9a4a', flicker: true };
  const P = (pts, close = true) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') + (close ? 'Z' : '');
  const box = (x, y, w, hh, fill, rx = 2.5, line = O) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(hh)}" rx="${rx}" fill="${fill}" ${line}/>`;
  const rod = (d, w, col, o = 1.3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const mix = (a, b, t) => {
    const p = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    const A = p(a);
    const B2 = p(b);
    return `#${A.map((v, i) => Math.round(v + (B2[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
  };
  const flame = (x, y, s = 1) => `<path d="M${f1(x - 7 * s)} ${f1(y + 4 * s)} Q${f1(x - 9 * s)} ${f1(y - 5 * s)} ${f1(x - 2 * s)} ${f1(y - 8 * s)} Q${f1(x - 1 * s)} ${f1(y - 2 * s)} ${f1(x + 3 * s)} ${f1(y - 7 * s)} Q${f1(x + 9 * s)} ${f1(y - 2 * s)} ${f1(x + 7 * s)} ${f1(y + 5 * s)}Z" fill="#e8922e" stroke="#a8501e" stroke-width="1.1"/><path d="M${f1(x - 3 * s)} ${f1(y + 3 * s)} Q${f1(x - 3 * s)} ${f1(y - 2 * s)} ${f1(x)} ${f1(y - 3 * s)} Q${f1(x + 4 * s)} ${f1(y)} ${f1(x + 3 * s)} ${f1(y + 3 * s)}Z" fill="#f2c24a"/>`;
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  /** Holzbalken von oben mit Maserung. */
  const beam = (x, y, w, hh, fill = WD.mid, seed = 1) => `${box(x, y, w, hh, fill, 1.8)}${grain(x + 1, y + 1, w - 2, hh - 2, seed, hh > w)}`;
  /** Glocke von oben: Krone mit Bügel, Bronze mit Glanz. */
  const bellTop = (x, y, r) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="#8a6a2e" ${O}/><circle cx="${f1(x - r * 0.12)}" cy="${f1(y - r * 0.12)}" r="${f1(r * 0.78)}" fill="#a8843e"/><circle cx="${f1(x - r * 0.25)}" cy="${f1(y - r * 0.28)}" r="${f1(r * 0.3)}" fill="#d0ac62" opacity=".8"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.22)}" fill="#6a5022" ${T}/>`;
  /** Zahnrad von oben. */
  const gear = (x, y, r, n, fill) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const b = a + 3.1416 / n;
      d += `${i ? 'L' : 'M'}${f1(x + Math.cos(a) * r)} ${f1(y + Math.sin(a) * r)} L${f1(x + Math.cos(a + 0.15 / (n / 12)) * (r + 5))} ${f1(y + Math.sin(a + 0.15 / (n / 12)) * (r + 5))} L${f1(x + Math.cos(b - 0.15 / (n / 12)) * (r + 5))} ${f1(y + Math.sin(b - 0.15 / (n / 12)) * (r + 5))} L${f1(x + Math.cos(b) * r)} ${f1(y + Math.sin(b) * r)}`;
    }
    return `<path d="${d}Z" fill="${fill}" ${T}/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.62)}" fill="none" stroke="${INK}" stroke-width="1" opacity=".6"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.max(3, r * 0.18))}" fill="${iron[2]}" ${T}/>`;
  };

  return {
    // --- Treppen, Löcher, Wege nach oben und unten -----------------------------------------------------------------------
    stoneFlight: {
      // Gerade Steintreppe an einer Mauer (zum Wehrgang, Vortreppe des Bergfrieds): oben das höhere Ende. v % 3: Länge
      // 3/4/6 Felder; v % 6 ≥ 3: von oben gesehen (nach unten dunkler, mit Kante zur Tiefe)
      cat: 'fortress', label: tr('Steintreppe'), h: 0, layer: 'rug',
      make: (v) => {
        const n = FLIGHT_LEN[(v | 0) % 3];
        const down = (v | 0) % 6 >= 3;
        const H = n * 70;
        const steps = n * 4;
        const r = mulberry(v + 77);
        let s = box(2, 2, 66, H - 4, st[4], 2);
        for (let i = 0; i < steps; i++) {
          const y = 4 + (i * (H - 8)) / steps;
          const t = i / (steps - 1);
          const c = down ? mix(st[0], '#4a473c', t * 0.9) : mix(st[0], st[3], t * 0.75);
          s += `<rect x="${f1(5 + r() * 1.2)}" y="${f1(y)}" width="${f1(60 - r() * 1.5)}" height="${f1((H - 8) / steps - 1.4)}" rx="1.4" fill="${c}" stroke="${INK}" stroke-width="1"/><path d="M7 ${f1(y + (H - 8) / steps - 3)} H63" stroke="#000" stroke-width="2" opacity=".18"/>`;
          if (r() < 0.25) s += `<path d="M${f1(12 + r() * 40)} ${f1(y + 3)} l${f1(4 + r() * 5)} ${f1(2 + r() * 3)}" stroke="${INK}" stroke-width=".8" opacity=".5"/>`;
        }
        if (!down) s += `<path d="M35 ${H - 16} V${H - 52} M27 ${H - 42} L35 ${H - 52} L43 ${H - 42}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".4"/>`;
        return svg(70, H, s, 1.6);
      },
    },
    oubliette: {
      // Angstloch: rundes Loch im Boden, v % 2 = 0 mit Eisengitter, 1 offen (darunter schwarz)
      cat: 'dungeon', label: tr('Angstloch'), h: 0, layer: 'rug',
      make: (v) => {
        const open = (v | 0) % 2 === 1;
        let s = `<circle cx="35" cy="35" r="31" fill="${st[2]}" ${O}/><circle cx="35" cy="35" r="22" fill="#0f0c0a" ${T}/><path d="M18 32 A18 18 0 0 1 50 28" fill="none" stroke="#2c2620" stroke-width="5" opacity=".8"/>`;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283 + 0.2;
          s += `<path d="M${f1(35 + Math.cos(a) * 23)} ${f1(35 + Math.sin(a) * 23)} L${f1(35 + Math.cos(a) * 30)} ${f1(35 + Math.sin(a) * 30)}" stroke="${INK}" stroke-width="1" opacity=".5"/>`;
        }
        if (!open) s += rod('M17 27 H53 M14 35 H56 M17 43 H53 M27 15 V55 M35 13 V57 M43 15 V55', 2.4, iron[1], 1) + `<circle cx="56" cy="35" r="4" fill="${iron[2]}" ${T}/>`;
        return svg(70, 70, s, 1.4);
      },
    },
    floorHole: {
      // Eingestürzter Boden: ausgefranstes Loch mit gebrochenen Dielen und Balkenstümpfen, darunter Dunkelheit
      cat: 'dungeon', label: tr('Eingebrochener Boden'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry((v | 0) + 41);
        let s = `<path d="${blob((v | 0) + 3, 70, 70, 60, 54, 12, 0.32)}" fill="#14110e" ${O}/><path d="${blob((v | 0) + 9, 66, 74, 40, 34, 9, 0.35)}" fill="#0a0807"/>`;
        for (let i = 0; i < 9; i++) {
          const a = r() * 6.283;
          const R = 44 + r() * 14;
          const x = 70 + Math.cos(a) * R;
          const y = 70 + Math.sin(a) * R * 0.92;
          const L = 14 + r() * 22;
          const ang = (a * 180) / Math.PI + 180 + (r() - 0.5) * 30;
          s += `<g transform="rotate(${f1(ang)} ${f1(x)} ${f1(y)})"><path d="M${f1(x - 4)} ${f1(y - 4)} H${f1(x + L)} L${f1(x + L - 5)} ${f1(y)} L${f1(x + L + 2)} ${f1(y + 4)} H${f1(x - 4)}Z" fill="${[WD.top, WD.mid, WD.pale][i % 3]}" ${T}/></g>`;
        }
        s += `${box(8, 62, 30, 13, WD.dark, 2)}${box(104, 58, 28, 13, WD.dark, 2)}`;
        return svg(140, 140, s, 2.2);
      },
    },
    garderobe: {
      // Abort in der Mauer: Steinsitz mit Loch über dem Schacht, v % 2 = 1 offener Schacht ohne Sitz (Fluchtweg)
      cat: 'furniture', label: tr('Abort mit Schacht'), h: 4,
      make: (v) => {
        const open = (v | 0) % 2 === 1;
        if (open) return svg(70, 70, `${box(6, 8, 58, 54, st[3], 3)}<path d="${blob(5, 35, 37, 18, 16, 8, 0.25)}" fill="#0f0c0a" ${T}/><path d="M18 30 Q35 22 52 30" fill="none" stroke="#3a3328" stroke-width="3" opacity=".7"/>`, 1.4);
        return svg(70, 70, `${box(6, 8, 58, 54, st[3], 3)}${box(10, 30, 50, 28, st[1], 3)}<ellipse cx="35" cy="44" rx="9" ry="7" fill="#120f0c" ${T}/><path d="M14 34 H56" stroke="#fff" stroke-width="1.4" opacity=".25"/>`, 1.4);
      },
    },
    murderHoles: {
      // Mordlöcher: v % 2 = 0 im Boden der Windenstube (offene Schächte), 1 von unten an der Decke des Torwegs (blass)
      cat: 'fortress', label: tr('Mordlöcher'), h: 0, layer: 'rug',
      make: (v) => {
        const below = (v | 0) % 2 === 1;
        if (below) return svgF(140, 70, [22, 70, 118].map((x) => `<rect x="${x - 11}" y="24" width="22" height="22" rx="2" fill="#1e1a16" opacity=".22" stroke="${INK}" stroke-width="1.2" stroke-dasharray="4 3"/>`).join(''), 1);
        return svg(140, 70, `${box(3, 12, 134, 46, st[2], 3)}${[22, 70, 118].map((x) => `<rect x="${x - 12}" y="23" width="24" height="24" rx="2" fill="${st[4]}" ${T}/><rect x="${x - 8}" y="27" width="16" height="16" fill="#0f0c0a"/>`).join('')}<path d="M8 17 H132" stroke="#fff" stroke-width="1.4" opacity=".25"/>`, 1.4);
      },
    },
    portcullisGrid: {
      // Fallgitter im Torweg von oben: v % 2 = 0 unten (schwerer Kopfbalken mit den Spitzen der Eisenstäbe), 1 hochgezogen
      // (nur der Schlitz im Gewölbe und die Falze)
      cat: 'fortress', label: tr('Fallgitter'), h: 8,
      make: (v) => {
        if ((v | 0) % 2 === 1) return svgF(140, 24, `<rect x="4" y="9" width="132" height="6" rx="2" fill="#1e1a16" opacity=".75"/><rect x="0" y="5" width="7" height="14" fill="#1e1a16"/><rect x="133" y="5" width="7" height="14" fill="#1e1a16"/>`, 1);
        let s = `${beam(3, 6, 134, 12, '#5a4632', 7)}`;
        for (let x = 12; x <= 128; x += 13) s += `<rect x="${x - 3}" y="8" width="6" height="8" fill="${iron[1]}" ${T}/>`;
        s += `<rect x="0" y="3" width="8" height="18" rx="1.5" fill="${iron[2]}" ${T}/><rect x="132" y="3" width="8" height="18" rx="1.5" fill="${iron[2]}" ${T}/>`;
        return svg(140, 24, s, 1.2);
      },
    },
    winch: {
      // Winde des Fallgitters: Trommel zwischen zwei Böcken, Handkurbeln, Ketten zum Schlitz im Boden
      cat: 'fortress', label: tr('Winde'), h: 14,
      make: () => {
        let chains = '';
        for (const x of [52, 88]) for (let y = 46; y < 66; y += 6) chains += `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="3.4" fill="none" stroke="${iron[1]}" stroke-width="1.6"/>`;
        return svg(140, 70, `<rect x="20" y="58" width="100" height="8" rx="2" fill="#1e1a16" opacity=".8"/>${chains}${beam(4, 10, 20, 42, WD.dark, 3)}${beam(116, 10, 20, 42, WD.dark, 5)}${box(22, 18, 96, 26, WD.mid, 6)}${[30, 46, 62, 78, 94, 110].map((x) => `<path d="M${x} 19 V43" stroke="${WD.line}" stroke-width="1.2"/>`).join('')}<rect x="22" y="22" width="96" height="4" fill="${iron[1]}" opacity=".7"/><rect x="22" y="36" width="96" height="4" fill="${iron[1]}" opacity=".7"/>${rod('M4 31 H-2 M136 31 H142', 4, iron[1])}${rod('M1 24 V40 M139 22 V40', 3.4, WD.pale)}`, 1.4);
      },
    },
    drawbridgePit: {
      // Zugbrückengrube quer im Torweg, Drehbalken an der Außenseite; v % 2 = 1 Brücke heruntergelassen
      cat: 'fortress', label: tr('Zugbrückengrube'), h: 0, layer: 'rug',
      make: (v) => {
        const down = (v | 0) % 2 === 1;
        let s = `${box(4, 4, 132, 202, st[4], 3)}<rect x="12" y="12" width="116" height="186" rx="2" fill="#0f0c0a"/>${beam(2, 188, 136, 16, WD.dark, 9)}`;
        if (down) for (let y = 14; y < 186; y += 14.4) s += `<rect x="${12 + ((y / 14) % 2)}" y="${f1(y)}" width="${115 - ((y / 14) % 3)}" height="13" rx="1.4" fill="${[WD.top, WD.mid, '#8a7049'][Math.round(y / 14) % 3]}" ${T}/>`;
        return svg(140, 210, s, 1.4);
      },
    },
    siegeLadder: {
      // Sturmleiter an der Außenseite der Mauer, oben mit Haken über der Zinne
      cat: 'outdoor', label: tr('Sturmleiter'), h: 10,
      make: (v) => {
        const r = mulberry((v | 0) + 5);
        let rungs = '';
        for (let y = 22; y < 270; y += 16) rungs += `M17 ${f1(y + (r() - 0.5) * 2)} H53`;
        return svg(70, 280, `${rod(rungs, 3.4, WD.mid, 1)}${rod('M14 8 L16 274 M56 8 L54 274', 5, WD.pale, 1.2)}${rod('M14 8 Q14 -2 22 2 M56 8 Q56 -2 48 2', 2.6, iron[1], 1)}`, 1.4);
      },
    },
    // --- Küche, Burghof ---------------------------------------------------------------------------------------------------
    kitchenHearth: {
      // Großer Küchenherd an der Wand (Rückwand oben): Feuer, Bratspieß, Kesselgalgen mit Kessel
      cat: 'furniture', label: tr('Küchenherd'), h: 16, light: fire, lightAt: [0, 10],
      make: () => svg(210, 70, `${box(3, 3, 204, 64, st[3], 3)}${box(14, 3, 182, 14, st[4], 2)}<rect x="20" y="18" width="170" height="42" rx="3" fill="#2e2620" ${T}/>${beam(40, 34, 60, 10, WD.dark, 3)}${beam(110, 38, 56, 10, WD.dark, 4)}${flame(70, 40, 1.4)}${flame(130, 44, 1.2)}${flame(98, 38, 1)}${rod('M26 30 H184', 2.4, iron[1])}<ellipse cx="96" cy="30" rx="18" ry="8" fill="#8a5a3a" ${T}/>${rod('M186 18 V40 M186 22 L160 22', 2.4, iron[2])}<circle cx="160" cy="34" r="11" fill="${iron[2]}" ${O}/><circle cx="160" cy="34" r="7" fill="#5a4a34"/>`, 1.6),
    },
    bakeOven: {
      // Backofen von oben: gemauerte Kuppel, Ofenmund mit Glut, daneben Holz und Schieber
      cat: 'furniture', label: tr('Backofen'), h: 18, light: { bright: 10, dim: 15, color: '#ff9a4a', flicker: true }, lightAt: [0, 40],
      make: () => `${svg(140, 140, `<path d="${blob(13, 70, 62, 58, 52, 11, 0.06)}" fill="${st[3]}" ${O}/><circle cx="66" cy="56" r="40" fill="#a5563e" ${T}/><circle cx="58" cy="48" r="20" fill="#b86a4e" opacity=".7"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${f1(66 + Math.cos(i * 1.05) * 12)} ${f1(56 + Math.sin(i * 1.05) * 12)} L${f1(66 + Math.cos(i * 1.05) * 39)} ${f1(56 + Math.sin(i * 1.05) * 39)}" stroke="${INK}" stroke-width=".9" opacity=".4"/>`).join('')}${box(48, 100, 40, 24, '#2e2620', 4)}${flame(68, 114, 0.9)}${beam(96, 106, 38, 9, WD.mid, 2)}${beam(98, 118, 34, 9, WD.dark, 3)}${rod('M8 132 L40 104', 3, WD.pale)}<ellipse cx="44" cy="100" rx="9" ry="6" fill="${WD.top}" ${T}/>`, 1.6)}`,
    },
    // --- Turmspitzen: Leuchtfeuer, Leuchtturm, Glocken, Uhr ----------------------------------------------------------------
    beacon: {
      // Leuchtfeuer: eiserner Feuerkorb auf einem Steinsockel (weit sichtbares Licht)
      cat: 'outdoor', label: tr('Leuchtfeuer'), h: 22, light: { bright: 40, dim: 40, color: '#ff9a4a', flicker: true },
      make: () => {
        let bars = '';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283;
          bars += `M${f1(70 + Math.cos(a) * 26)} ${f1(70 + Math.sin(a) * 26)} L${f1(70 + Math.cos(a) * 44)} ${f1(70 + Math.sin(a) * 44)}`;
        }
        return svg(140, 140, `<path d="${blob(21, 70, 70, 64, 62, 8, 0.05)}" fill="${st[3]}" ${O}/><path d="${blob(22, 70, 70, 54, 52, 8, 0.05)}" fill="${st[2]}" ${T}/><circle cx="70" cy="70" r="44" fill="#2a2420" ${O}/>${rod(bars, 2.4, iron[1], 1)}<circle cx="70" cy="70" r="44" fill="none" stroke="${iron[1]}" stroke-width="3"/><circle cx="70" cy="70" r="30" fill="#5a2c18"/>${flame(62, 70, 2)}${flame(80, 64, 1.6)}${flame(72, 82, 1.5)}`, 1.6);
      },
    },
    lighthouseLamp: {
      // Laternenraum des Leuchtturms: verglaster Achteckrahmen, darin Lampe mit Messingspiegelring (helles Licht)
      cat: 'outdoor', label: tr('Leuchtturmlampe'), h: 26, light: { bright: 60, dim: 60, color: '#ffe2a0', flicker: true },
      make: () => {
        const oct = (r) => Array.from({ length: 8 }, (_, i) => [105 + Math.cos(((i + 0.5) / 8) * 6.283) * r, 105 + Math.sin(((i + 0.5) / 8) * 6.283) * r]);
        let bars = '';
        for (const [x, y] of oct(96)) bars += `M105 105 L${f1(x)} ${f1(y)}`;
        return svg(210, 210, `<path d="${P(oct(100))}" fill="#3e4a4c" ${O}/><path d="${P(oct(90))}" fill="#a9c8c6" opacity=".8" ${T}/><path d="${bars}" stroke="${iron[2]}" stroke-width="3"/><path d="${P(oct(90))}" fill="none" stroke="${iron[2]}" stroke-width="4"/><circle cx="105" cy="105" r="52" fill="${brass[2]}" ${O}/><circle cx="105" cy="105" r="44" fill="${brass[0]}" ${T}/>${Array.from({ length: 16 }, (_, i) => `<path d="M${f1(105 + Math.cos(i * 0.3927) * 22)} ${f1(105 + Math.sin(i * 0.3927) * 22)} L${f1(105 + Math.cos(i * 0.3927) * 44)} ${f1(105 + Math.sin(i * 0.3927) * 44)}" stroke="${brass[2]}" stroke-width="1.2"/>`).join('')}<circle cx="105" cy="105" r="22" fill="#fff2c8" ${T}/>${flame(105, 106, 1.8)}`, 1.4);
      },
    },
    bellFrame: {
      // Glockenstuhl von oben: schwerer Balkenrahmen mit Streben, darin 1–3 Glocken an ihren Jochen (v % 3 + 1)
      cat: 'furniture', label: tr('Glockenstuhl'), h: 30,
      make: (v) => {
        const n = ((v | 0) % 3) + 1;
        const W = n === 3 ? 210 : 140;
        const pos = n === 1 ? [[70, 70, 40]] : n === 2 ? [[42, 48, 28], [96, 92, 34]] : [[44, 52, 30], [108, 92, 36], [166, 50, 28]];
        let s = `${beam(4, 4, W - 8, 14, WD.dark, 3)}${beam(4, 122, W - 8, 14, WD.dark, 4)}${beam(4, 4, 14, 132, WD.dark, 5)}${beam(W - 18, 4, 14, 132, WD.dark, 6)}${rod(`M14 14 L${W - 14} 126 M${W - 14} 14 L14 126`, 5, WD.mid, 1.2)}`;
        for (const [x, y, r] of pos) s += `${bellTop(x, y, r)}${rod(`M${x - r - 8} ${y} H${x + r + 8}`, 7, WD.mid, 1.3)}`;
        return svg(W, 140, s, 1.4);
      },
    },
    bellRopes: {
      // Glockenseile in der Läutstube: aus Löchern in der Decke, mit gestreiften Wollgriffen
      cat: 'furniture', label: tr('Glockenseile'), h: 6,
      make: () => svg(70, 70, `${[[20, 22], [50, 30], [32, 52]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="9" fill="${['#8a3a32', '#3e5a7a', '#6a7a3a'][i]}" ${T}/><path d="M${x - 8} ${y - 3} H${x + 8} M${x - 8} ${y + 3} H${x + 8}" stroke="#e8dcb8" stroke-width="2.4"/><circle cx="${x}" cy="${y}" r="3" fill="#b5aa85" ${T}/>`).join('')}`, 1.2),
    },
    clockwork: {
      // Uhrwerk: Eisenrahmen mit Zahnrädern, Seiltrommeln und Gewichten
      cat: 'furniture', label: tr('Uhrwerk'), h: 20,
      make: () => svg(140, 140, `${rod('M10 10 H130 V130 H10Z M70 10 V130', 5, iron[2], 1.2)}${gear(44, 46, 26, 16, '#a08850')}${gear(96, 40, 18, 12, '#8f7a48')}${gear(96, 92, 24, 14, '#a08850')}${gear(40, 100, 14, 10, '#8f7a48')}<circle cx="120" cy="120" r="9" fill="${iron[2]}" ${O}/><circle cx="20" cy="124" r="7" fill="${iron[2]}" ${O}/>${rod('M120 111 V92 M20 117 V100', 1.4, '#b5aa85', 0.6)}`, 1.4),
    },
    // --- Mühle -----------------------------------------------------------------------------------------------------------
    millstones: {
      // Mahlgang: hölzerne Bütte um die Steine, Trichter darüber, Mehlrinne zur Seite
      cat: 'furniture', label: tr('Mahlgang'), h: 18,
      make: () => {
        let staves = '';
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * 6.283;
          staves += `M${f1(66 + Math.cos(a) * 44)} ${f1(66 + Math.sin(a) * 44)} L${f1(66 + Math.cos(a) * 56)} ${f1(66 + Math.sin(a) * 56)}`;
        }
        return svg(140, 140, `${box(100, 96, 34, 14, WD.mid, 2)}<path d="M104 103 H132" stroke="#e8dcb8" stroke-width="3"/>${disc(66, 66, 56, WD.top, WD.shade, '', 'mt')}<path d="${staves}" stroke="${WD.line}" stroke-width="1.2"/><circle cx="66" cy="66" r="44" fill="${st[1]}" ${T}/><circle cx="66" cy="66" r="44" fill="none" stroke="#e8e2cc" stroke-width="3" opacity=".6"/><path d="M38 38 H94 L76 78 H56Z" fill="${WD.mid}" ${O}/><path d="M48 44 H84 L72 70 H60Z" fill="#d9c690" ${T}/><circle cx="66" cy="64" r="4" fill="${WD.dark}"/>`, 1.4);
      },
    },
    millGear: {
      // Kammrad auf der Flügelwelle unter der Haube, darunter das Bunkler-Rad
      cat: 'furniture', label: tr('Mühlenräder'), h: 22,
      make: () => svg(140, 140, `${beam(2, 60, 136, 20, WD.dark, 9)}${gear(70, 70, 30, 14, WD.top)}${box(58, 8, 24, 124, WD.mid, 4)}${Array.from({ length: 9 }, (_, i) => `<rect x="54" y="${12 + i * 13}" width="32" height="5" rx="1.5" fill="${WD.pale}" ${T}/>`).join('')}<circle cx="70" cy="70" r="9" fill="${iron[2]}" ${O}/>`, 1.4),
    },
    millSails: {
      // Vier Gitterflügel einer Turmwindmühle von oben, teils mit Segeltuch bespannt (außerhalb des Turms)
      cat: 'outdoor', label: tr('Windmühlenflügel'), h: 40, layer: 'top',
      make: (v) => {
        const r = mulberry((v | 0) + 3);
        const c = 280;
        let s = '';
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * 6.283 + 0.785;
          const ux = Math.cos(a);
          const uy = Math.sin(a);
          const nx = -uy;
          const ny = ux;
          const at = (d, o) => [c + ux * d + nx * o, c + uy * d + ny * o];
          const sail = [at(40, 6), at(262, 6), at(262, 46), at(40, 46)];
          const cloth = r() < 0.6;
          s += `<path d="${P(sail)}" fill="${cloth ? '#ddd5b8' : 'none'}" ${cloth ? T : ''} opacity="${cloth ? 0.9 : 1}"/>`;
          let lat = '';
          for (let d = 40; d <= 262; d += 18.5) lat += `M${f1(at(d, 6)[0])} ${f1(at(d, 6)[1])} L${f1(at(d, 46)[0])} ${f1(at(d, 46)[1])}`;
          lat += `M${f1(at(40, 26)[0])} ${f1(at(40, 26)[1])} L${f1(at(262, 26)[0])} ${f1(at(262, 26)[1])} M${f1(at(40, 46)[0])} ${f1(at(40, 46)[1])} L${f1(at(262, 46)[0])} ${f1(at(262, 46)[1])}`;
          s += rod(lat, 2, WD.mid, 0.8) + rod(`M${f1(at(10, 0)[0])} ${f1(at(10, 0)[1])} L${f1(at(270, 0)[0])} ${f1(at(270, 0)[1])}`, 7, WD.pale, 1.3);
        }
        s += `<circle cx="${c}" cy="${c}" r="20" fill="${WD.dark}" ${O}/><circle cx="${c}" cy="${c}" r="8" fill="${iron[2]}" ${T}/>`;
        return svg(560, 560, s, 1.8);
      },
    },
    grainBin: {
      // Kornkästen im Bodengeschoss der Mühle: zwei offene Holzkästen voll Getreide
      cat: 'goods', label: tr('Kornkästen'), h: 10,
      make: () => svg(140, 70, `${[4, 72].map((x, i) => `${beam(x, 6, 64, 58, WD.mid, 3 + i)}<rect x="${x + 7}" y="13" width="50" height="44" rx="2" fill="#c9a85e" ${T}/><path d="M${x + 12} 30 q10 -6 20 0 t20 0 M${x + 12} 44 q10 -6 20 0 t20 0" fill="none" stroke="#a88a44" stroke-width="1.2"/>`).join('')}`, 1.4),
    },
    // --- Zauberei ---------------------------------------------------------------------------------------------------------
    telescope: {
      // Messingfernrohr auf einem Dreibein (Dach des Zauberturms)
      cat: 'furniture', label: tr('Fernrohr'), h: 20,
      make: () => svg(70, 140, `${rod('M35 88 L12 128 M35 88 L58 128 M35 88 L35 134', 3, WD.dark)}<path d="M28 10 H42 L46 104 H24Z" fill="${brass[1]}" ${O}/><path d="M30 14 H36 L37 100 H28Z" fill="${brass[0]}" opacity=".8"/><rect x="22" y="58" width="26" height="8" rx="2" fill="${brass[2]}" ${T}/><ellipse cx="35" cy="10" rx="8" ry="4" fill="#2a3a44" ${T}/>`, 1.4),
    },
    orrery: {
      // Planetenmaschine: Messingringe auf einem Ständer, Planeten als Kugeln, die Sonne in der Mitte
      cat: 'furniture', label: tr('Planetenmaschine'), h: 18,
      make: () => svg(140, 140, `${disc(70, 70, 22, '#6a5436', '#594930', '', 'or')}${[60, 46, 32].map((r) => `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${INK}" stroke-width="4"/><circle cx="70" cy="70" r="${r}" fill="none" stroke="${brass[1]}" stroke-width="2"/>`).join('')}<circle cx="70" cy="70" r="12" fill="#f2c24a" ${O}/>${[[70 + 60 * 0.7, 70 - 60 * 0.71, '#8aa0b8', 7], [70 - 46, 70 + 4, '#b86a4e', 6], [70 + 10, 70 + 31, '#7aa070', 5]].map(([x, y, c, r]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${c}" ${T}/>`).join('')}`, 1.2),
    },
    // --- Dächer (von einem höheren Stockwerk aus gesehen, nicht begehbar) --------------------------------------------------
    roofPlane: {
      // Satteldach über einem Gebäude: First längs der längeren Seite, Lichtseite nach links oben (lit). v siehe roofV
      // in castle-dims.js (Breite, Tiefe in Feldern; Ziegel, Schiefer, Blei, Stroh)
      // block: unten ein Nebengebäude, das man nicht betritt (sperrt im Spiel); auf höheren Stockwerken mit open: true
      cat: 'building', label: tr('Dachfläche'), h: 0, lit: true, block: true,
      vary: roofVary,
      make: (v, B, px, rot = 0) => {
        const d = roofDims(v);
        const W = d.w * 70;
        const H = d.h * 70;
        const pal = [['#b06a4c', '#8a4b36', '#6e3a2a'], ['#7c858a', '#5e676c', '#454c50'], ['#a8aeae', '#8e9494', '#737878'], ['#c4a868', '#a08648', '#7e6836']][d.mat];
        const along = W >= H; // First waagrecht
        const r = mulberry((v | 0) + 13 + (rot | 0));
        // Lichtseite: die Dachfläche, deren Außenrichtung zum Licht (links oben) zeigt
        const a = ((rot || 0) * Math.PI) / 180;
        const up = [Math.sin(a), -Math.cos(a)]; // Bildoberseite in der Karte
        const left = [-Math.cos(a), -Math.sin(a)];
        const litFirst = along ? up[0] * -1 + up[1] * -1 > 0 : left[0] * -1 + left[1] * -1 > 0;
        let s = `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="3" fill="${pal[1]}" ${O}/>`;
        if (d.mat === 2) {
          // Blei: flach, Bahnen mit Falzen, Rinne rundum
          for (let x = 30; x < W - 10; x += 34) s += `<path d="M${x} 8 V${H - 8}" stroke="${pal[2]}" stroke-width="2"/>`;
          s += `<rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="2" fill="none" stroke="${pal[0]}" stroke-width="2" opacity=".7"/>`;
          return svg(W, H, s, 1.4);
        }
        const half = along ? H / 2 : W / 2;
        const plane = (first) => {
          const lit = first === litFirst;
          const col = lit ? pal[0] : pal[1];
          const rect = along ? (first ? [4, 4, W - 8, half - 4] : [4, half, W - 8, half - 4]) : first ? [4, 4, half - 4, H - 8] : [half, 4, half - 4, H - 8];
          let o = `<rect x="${f1(rect[0])}" y="${f1(rect[1])}" width="${f1(rect[2])}" height="${f1(rect[3])}" fill="${col}"/>`;
          // Ziegel-/Schieferreihen parallel zum First, versetzte Stöße
          const step = d.mat === 3 ? 11 : 9;
          let lines = '';
          for (let k = step; k < half - 3; k += step) {
            if (along) {
              const y = first ? half - k : half + k;
              lines += `M6 ${f1(y)} H${W - 6}`;
              for (let x = 6 + ((k / step) % 2) * 7 + r() * 3; x < W - 6; x += 14 + r() * 2) lines += `M${f1(x)} ${f1(y)} v${first ? -step : step}`;
            } else {
              const x = first ? half - k : half + k;
              lines += `M${f1(x)} 6 V${H - 6}`;
              for (let y = 6 + ((k / step) % 2) * 7 + r() * 3; y < H - 6; y += 14 + r() * 2) lines += `M${f1(x)} ${f1(y)} h${first ? -step : step}`;
            }
          }
          o += `<path d="${lines}" stroke="${pal[2]}" stroke-width="${d.mat === 3 ? 1.6 : 1.1}" opacity="${lit ? 0.55 : 0.7}"/>`;
          return o;
        };
        s += plane(true) + plane(false);
        // First
        s += along ? rod(`M6 ${f1(half)} H${W - 6}`, 5, pal[2], 1.2) : rod(`M${f1(half)} 6 V${H - 6}`, 5, pal[2], 1.2);
        // Flecken (Moos, Ausbesserungen)
        for (let i = 0; i < 3; i++) s += `<path d="${blob(i + (v | 0), 20 + r() * (W - 40), 20 + r() * (H - 40), 8 + r() * 10, 6 + r() * 8, 7, 0.3)}" fill="#6a7a4a" opacity=".22"/>`;
        return svg(W, H, s, 1.6);
      },
    },
    walkway: {
      // Wehrgangpflaster: Steinplatten in Reihen quer zur Laufrichtung, Fugen versetzt, Kanten etwas dunkler. Liegt auf
      // schrägen und gebogenen Mauern im ersten Stock (v: Länge und Breite, siehe walkwayV in castle-dims.js)
      cat: 'fortress', label: tr('Wehrgangpflaster'), h: 0, layer: 'rug', vary: (v) => v,
      make: (v) => {
        const d = walkwayDims(v);
        const W = d.w;
        const H = d.h;
        const r = mulberry((v | 0) + 41);
        let s = `<rect x="0" y="0" width="${W}" height="${H}" fill="${st[2]}"/>`;
        // Plattenreihen quer zur Länge
        let x = 0;
        let row = 0;
        while (x < W) {
          const pw = 26 + r() * 16;
          const n = Math.max(1, Math.round(H / (30 + r() * 10)));
          let y = row % 2 ? -(H / n) * 0.45 : 0;
          for (let i = 0; i <= n; i++) {
            const ph = H / n;
            const y0 = Math.max(0, y);
            const y1 = Math.min(H, y + ph);
            if (y1 - y0 > 3) s += `<rect x="${f1(x + 1)}" y="${f1(y0 + 1)}" width="${f1(Math.min(pw, W - x) - 2)}" height="${f1(y1 - y0 - 2)}" rx="2" fill="${st[r() < 0.5 ? 0 : 1]}" stroke="${st[3]}" stroke-width="1.2"/>`;
            y += ph;
          }
          x += pw;
          row++;
        }
        s += `<rect x="0" y="0" width="${W}" height="4" fill="${st[3]}" opacity=".7"/><rect x="0" y="${H - 4}" width="${W}" height="4" fill="${st[3]}" opacity=".7"/>`;
        return svg(W, H, s, 1);
      },
    },
    roofCone: {
      // Kegeldach eines runden Turms von oben: Schiefer- oder Ziegelreihen um die Spitze, Lichtseite links oben
      cat: 'building', label: tr('Kegeldach'), h: 40,
      make: (v) => {
        const pal = (v | 0) % 2 ? ['#b06a4c', '#8a4b36', '#6e3a2a'] : ['#7c858a', '#5e676c', '#454c50'];
        let rings = '';
        for (let r = 20; r < 132; r += 12) rings += `<circle cx="140" cy="140" r="${r}" fill="none" stroke="${pal[2]}" stroke-width="1.2" opacity=".6"/>`;
        let rays = '';
        for (let i = 0; i < 16; i++) rays += `M${f1(140 + Math.cos(i * 0.3927) * 10)} ${f1(140 + Math.sin(i * 0.3927) * 10)} L${f1(140 + Math.cos(i * 0.3927) * 134)} ${f1(140 + Math.sin(i * 0.3927) * 134)}`;
        return svg(280, 280, `<circle cx="140" cy="140" r="136" fill="${pal[1]}" ${O}/><path d="M140 140 L${f1(140 + Math.cos(2.4) * 136)} ${f1(140 + Math.sin(2.4) * 136)} A136 136 0 0 1 ${f1(140 + Math.cos(5.5) * 136)} ${f1(140 + Math.sin(5.5) * 136)}Z" fill="${pal[0]}"/>${rings}<path d="${rays}" stroke="${pal[2]}" stroke-width="1.4" opacity=".7"/><circle cx="140" cy="140" r="9" fill="${iron[1]}" ${O}/>`, 1.6);
      },
    },
  };
}
