// Kartenbauer: Gegenstände für den Generator „town“ (gen/town.js) im Stil des Katalogs – siehe mb-assets5.js als Vorbild
// (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben). Neue Kennungen bitte mit eindeutigem Namen.
// Stadtviertel: Dach eines Stadthauses (Größe, Deckung und Form nach Variante: Ziegel, Stroh, Schiefer, Schindeln;
// Sattel-, Walm- und Pultdach), Schornstein, Tiefe der Dachebene, Markttisch mit Waren, Marktkreuz, Pumpe,
// angelehnte Leiter, Gerüst, Brett über eine Lücke, Wäscheleine, Zunftzeichen, Handkarren, Menschenmenge, Tretradkran,
// Gerberbottiche, Klappladen mit Waren.
import { tr } from '../i18n.js';
import { townRoofParts, townRoofDims, plankDims, scaffoldDims, lineDims, shadeDims, crowdDims } from './town-dims.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function townAssets(h) {
  const { svg, O, T, WD, grain, smoothPath, f1, INK, LIGHT, mulberry } = h;
  const iron = ['#8a897e', '#6c6b64', '#4a4944', '#2a2622'];
  const stone = ['#bdbc9d', '#a9a88a', '#8f8e74', '#5a594a'];
  const cloth = ['#7a4038', '#4f6a4a', '#5a5068', '#6f6a5a', '#4e5a66', '#8a6a3e', '#9a8a6a', '#6a3a4a'];
  const hair = ['#2e2018', '#5a3a22', '#8a6a3a', '#c9b48a', '#3a3430', '#6a4a30'];
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const shade = (c, k) => `rgb(${hex(c).map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;
  const rod = (d, w, col, o = 1.3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  const board = (x, y, w, hh, fill = WD.top, seed = 3, vertical = false) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(hh)}" rx="2.5" fill="${fill}" ${O}/>${grain(x + 2, y + 2, w - 4, hh - 4, seed, vertical)}`;
  const poly = (pts, fill, extra = '') => `<path d="${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('')}Z" fill="${fill}" ${extra}/>`;
  /** Helligkeit einer Dachfläche mit der Normalen (nx, ny) bei Drehung rot: Licht von links oben. */
  const lf = (nx, ny, rot) => {
    const a = (rot * Math.PI) / 180;
    const l = -((nx * Math.cos(a) - ny * Math.sin(a)) * LIGHT[0] + (nx * Math.sin(a) + ny * Math.cos(a)) * LIGHT[1]);
    return 0.86 + 0.17 * l;
  };

  // --- Dach eines Stadthauses ----------------------------------------------------------------------------------------
  const TONES = [
    ['#a65f45', '#9c5a40', '#b06a4c', '#94573f', '#a8664a'],
    ['#8f6248', '#86604a', '#9a6c4e', '#7d5a44', '#93684c'],
    ['#b39a5c', '#a89058', '#bba363', '#ad965e', '#a48c56'],
    ['#6d7479', '#646c72', '#757b7e', '#5f676d', '#6a7276'],
    ['#86775e', '#7d6f58', '#8e7f64', '#776a55', '#837460'],
  ];
  /** Deckmuster je Deckung, waagrecht (Traufe unten); wird je Dachfläche gedreht. */
  const texture = (style, id, a) => {
    const tf = `patternTransform="rotate(${a})"`;
    if (style <= 1) {
      // Hohlziegel: Reihen mit Bögen, jede zweite versetzt
      return `<pattern id="${id}" width="16" height="22" patternUnits="userSpaceOnUse" ${tf}><path d="M0 11 H16 M0 22 H16" stroke="#000" stroke-width="1.3" opacity=".3"/><path d="M0 11 Q4 5 8 11 Q12 5 16 11 M-8 22 Q-4 16 0 22 Q4 16 8 22 Q12 16 16 22 Q20 16 24 22" fill="none" stroke="#000" stroke-width=".9" opacity=".22"/><path d="M2 8 q2 -2 4 0 M10 19 q2 -2 4 0" stroke="#fff" stroke-width=".8" opacity=".14" fill="none"/></pattern>`;
    }
    if (style === 2) {
      // Stroh: kurze Halme in Fallrichtung, dazwischen helle und dunkle Bündel
      return `<pattern id="${id}" width="12" height="18" patternUnits="userSpaceOnUse" ${tf}><path d="M1 0 v9 M4 2 v10 M7 1 v8 M10 3 v10 M2.5 9 v9 M5.5 11 v7 M8.5 9 v9 M11 13 v5" stroke="#5a4520" stroke-width=".8" opacity=".35"/><path d="M2 1 v6 M6 3 v7 M9 0 v6 M4 11 v6 M10 12 v5" stroke="#f0dc9a" stroke-width=".8" opacity=".35"/><path d="M0 17.5 H12" stroke="#5a4520" stroke-width="1" opacity=".18"/></pattern>`;
    }
    if (style === 3) {
      // Schiefer: kleine Platten in versetzten Reihen
      return `<pattern id="${id}" width="14" height="18" patternUnits="userSpaceOnUse" ${tf}><path d="M0 9 H14 M0 18 H14 M7 0 V9 M0 9 V18 M14 9 V18" stroke="#1e2428" stroke-width=".9" opacity=".38"/><path d="M1 2 h5 M8 11 h5" stroke="#fff" stroke-width=".7" opacity=".14"/></pattern>`;
    }
    // Schindeln: größere Bretter, versetzt, mit Maserung
    return `<pattern id="${id}" width="20" height="26" patternUnits="userSpaceOnUse" ${tf}><path d="M0 13 H20 M0 26 H20 M11 0 V13 M3 13 V26" stroke="#2a2014" stroke-width="1" opacity=".34"/><path d="M2 4 q3 1 6 0 M14 7 q2 1 4 0 M6 18 q3 1 6 0" stroke="#2a2014" stroke-width=".6" opacity=".2" fill="none"/></pattern>`;
  };
  const roof = (v, rot) => {
    const [W, H] = townRoofDims(v);
    const { style, form, seed } = townRoofParts(v);
    const r = mulberry(v * 7 + 11);
    const col = TONES[style][seed % TONES[style].length];
    const k = 0.96 + r() * 0.08;
    const thatch = style === 2;
    const p = thatch ? 4 : 3;
    const [x, y, w, d] = [p, p, W - 2 * p, H - 2 * p];
    let defs = '';
    let s = '';
    let n = 0;
    // Dachfläche: Grundfarbe nach Licht, darüber das gedrehte Deckmuster
    const plane = (pts, nx, ny) => {
      const id = `t${n++}`;
      const a = nx > 0.5 ? -90 : nx < -0.5 ? 90 : ny < -0.5 ? 180 : 0;
      defs += texture(style, id, a);
      s += poly(pts, shade(col, lf(nx, ny, rot) * k)) + poly(pts, `url(#${id})`);
    };
    const lines = [];
    let ridge = null;
    if (form === 3) {
      plane([[x, y], [x + w, y], [x + w, y + d], [x, y + d]], 0, 1);
    } else if (form === 0 || (form === 2 && w >= d)) {
      const m = y + d / 2;
      const hip = form === 2 ? Math.min(d / 2, w / 2) : 0;
      const a = [x + hip, m];
      const b = [x + w - hip, m];
      plane([[x, y], [x + w, y], b, a], 0, -1);
      plane([a, b, [x + w, y + d], [x, y + d]], 0, 1);
      if (hip) {
        plane([[x, y], a, [x, y + d]], -1, 0);
        plane([[x + w, y], b, [x + w, y + d]], 1, 0);
        lines.push([[x, y], a], [[x, y + d], a], [[x + w, y], b], [[x + w, y + d], b]);
      }
      ridge = [a, b];
    } else {
      const m = x + w / 2;
      const hip = form === 2 ? Math.min(w / 2, d / 2) : 0;
      const a = [m, y + hip];
      const b = [m, y + d - hip];
      plane([[x, y], a, b, [x, y + d]], -1, 0);
      plane([a, [x + w, y], [x + w, y + d], b], 1, 0);
      if (hip) {
        plane([[x, y], [x + w, y], a], 0, -1);
        plane([[x, y + d], [x + w, y + d], b], 0, 1);
        lines.push([[x, y], a], [[x + w, y], a], [[x, y + d], b], [[x + w, y + d], b]);
      }
      ridge = [a, b];
    }
    // Ortgang (Giebelkante) mit Windbrett, Pultdach mit Wandanschluss oben
    if (!thatch && form === 0) s += `<path d="M${x + 2.5} ${y} V${y + d} M${x + w - 2.5} ${y} V${y + d}" stroke="${shade(col, 0.62)}" stroke-width="5"/>`;
    if (!thatch && form === 1) s += `<path d="M${x} ${y + 2.5} H${x + w} M${x} ${y + d - 2.5} H${x + w}" stroke="${shade(col, 0.62)}" stroke-width="5"/>`;
    if (form === 3) s += `<rect x="${x}" y="${y}" width="${w}" height="7" fill="${shade(col, 0.55)}"/><path d="M${x} ${y + 7} H${x + w}" stroke="${INK}" stroke-width="1.4"/>`;
    // Moos, Ruß und ausgebesserte Stellen
    for (let i = 0, m = 1 + Math.floor(r() * 3); i < m; i++) {
      const bx = x + 12 + r() * Math.max(1, w - 24);
      const by = y + 12 + r() * Math.max(1, d - 24);
      const c = r() < 0.5 ? '#3e5a2a' : '#2a2420';
      s += `<path d="${blob(v + i * 7, bx, by, 8 + r() * 16, 6 + r() * 10, 8, 0.45)}" fill="${c}" opacity="${f1(0.08 + r() * 0.08)}"/>`;
    }
    if (!thatch && r() < 0.55) {
      // ein paar neuere Ziegel oder Schindeln in anderer Farbe
      const bx = x + 10 + r() * Math.max(1, w - 30);
      const by = y + 10 + r() * Math.max(1, d - 26);
      s += `<rect x="${f1(bx)}" y="${f1(by)}" width="${f1(10 + r() * 12)}" height="${f1(6 + r() * 8)}" fill="${shade(col, 1.16)}" opacity=".5"/>`;
    }
    if (ridge) {
      if (thatch) {
        // Firstwulst aus Stroh mit Zickzack-Band
        const [[x1, y1], [x2, y2]] = ridge;
        const horiz = Math.abs(y2 - y1) < 1;
        let zz = `M${f1(x1)} ${f1(y1)}`;
        const len = Math.hypot(x2 - x1, y2 - y1);
        for (let t = 0, i = 0; t <= len; t += 7, i++) zz += horiz ? ` L${f1(x1 + t)} ${f1(y1 + (i % 2 ? 4 : -4))}` : ` L${f1(x1 + (i % 2 ? 4 : -4))} ${f1(y1 + t)}`;
        s += `<path d="M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}" stroke="${INK}" stroke-width="15" stroke-linecap="round"/><path d="M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}" stroke="${shade(col, 0.8)}" stroke-width="12" stroke-linecap="round"/><path d="${zz}" fill="none" stroke="#5a4520" stroke-width="1.2" opacity=".55"/>`;
        for (const [a2, b2] of lines) s += `<path d="M${f1(a2[0])} ${f1(a2[1])} L${f1(b2[0])} ${f1(b2[1])}" stroke="${shade(col, 0.72)}" stroke-width="5" stroke-linecap="round"/>`;
      } else {
        const [[x1, y1], [x2, y2]] = ridge;
        s += `<path d="M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}" stroke="${INK}" stroke-width="5.6" stroke-linecap="round"/><path d="M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}" stroke="${shade(col, style === 3 ? 0.8 : 0.9)}" stroke-width="3" stroke-linecap="round"/>`;
        for (const [a2, b2] of lines) s += `<path d="M${f1(a2[0])} ${f1(a2[1])} L${f1(b2[0])} ${f1(b2[1])}" stroke="${INK}" stroke-width="2"/>`;
      }
    }
    s += thatch
      ? `<rect x="${x}" y="${y}" width="${w}" height="${d}" rx="9" fill="none" stroke="${INK}" stroke-width="2.8"/><rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${d - 6}" rx="7" fill="none" stroke="#fff" stroke-width="1.4" opacity=".12"/>`
      : `<rect x="${x}" y="${y}" width="${w}" height="${d}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
    const body = `<defs>${defs}</defs>${s}`;
    // Strohdächer haben gerundete Ecken: außerhalb nichts zeichnen
    return svg(W, H, thatch ? `<clipPath id="cl"><rect x="${x - 1}" y="${y - 1}" width="${w + 2}" height="${d + 2}" rx="10"/></clipPath><g clip-path="url(#cl)">${body}</g>` : body, 1.3, true);
  };

  // --- Menschen von oben ---------------------------------------------------------------------------------------------
  const person = (x, y, a, c, hc, hat) => `<g transform="rotate(${f1(a)} ${f1(x)} ${f1(y)})"><ellipse cx="${f1(x)}" cy="${f1(y + 1)}" rx="18" ry="11.5" fill="${c}" ${T}/><path d="M${f1(x - 13)} ${f1(y + 4)} q13 5 26 0" fill="none" stroke="#000" stroke-width="1.2" opacity=".25"/><ellipse cx="${f1(x - 15)}" cy="${f1(y + 3)}" rx="4.6" ry="6" fill="${shade(c, 0.85)}" ${T}/><ellipse cx="${f1(x + 15)}" cy="${f1(y + 3)}" rx="4.6" ry="6" fill="${shade(c, 0.85)}" ${T}/>${
    hat ? `<circle cx="${f1(x)}" cy="${f1(y - 1)}" r="11" fill="${hat}" ${T}/><circle cx="${f1(x)}" cy="${f1(y - 1)}" r="6.4" fill="${shade(hat, 0.8)}"/>` : `<circle cx="${f1(x)}" cy="${f1(y - 1)}" r="8.4" fill="${hc}" ${T}/><path d="M${f1(x - 4)} ${f1(y - 5)} q4 -2.6 8 0" fill="none" stroke="#fff" stroke-width="1" opacity=".25"/>`
  }</g>`;

  return {
    // --- Häuser und Dächer -----------------------------------------------------------------------------------------
    townRoof: {
      // Dach eines Stadthauses, das man nicht betritt: sperrt im Spiel Bewegung und Sicht (auf der Dachebene mit
      // open: true begehbar). Größe 2–26 × 2–26 Felder in halben Feldern, Deckung und Form aus der Variante.
      cat: 'building', label: tr('Stadthaus (Dach)'), h: 30, lit: true, block: true,
      make: (v, B, px, rot = 0) => roof(v, rot),
    },
    chimney: {
      // Schornstein auf dem Dach: gemauert, mit Abdeckplatte und rußiger Öffnung; sperrt auf der Dachebene
      cat: 'building', label: tr('Schornstein'), h: 16, block: true,
      make: (v) => {
        const c = v % 2 ? ['#9a6a52', '#7d5340'] : [stone[1], stone[2]];
        return svg(44, 44, `<rect x="4" y="4" width="36" height="36" rx="2" fill="${c[1]}" ${O}/><rect x="7" y="7" width="30" height="30" rx="1.5" fill="${c[0]}" ${T}/><path d="M7 16 H37 M7 26 H37 M18 7 V16 M27 16 V26 M15 26 V37" stroke="#000" stroke-width=".9" opacity=".28"/><rect x="14" y="14" width="16" height="16" rx="2" fill="#221c18" ${T}/><circle cx="22" cy="22" r="5" fill="#000" opacity=".5"/>`, 1);
      },
    },
    houseDoor: {
      // Haustür eines Hauses, das man nicht betritt: Türblatt unter der Traufe mit Eisenbändern, davor die Steinstufe
      cat: 'building', label: tr('Haustür'), h: 2,
      make: (v, B) => svg(70, 30, `<rect x="4" y="12" width="62" height="15" rx="3" fill="${B.rock.top}" ${O}/><path d="M10 19 H60" stroke="${B.rock.line}" stroke-width="1" opacity=".5"/><rect x="13" y="3" width="44" height="11" rx="1.5" fill="${['#6a4e32', '#5a4030', '#7a5a3a', '#4a5a6a'][v % 4]}" ${O}/><path d="M24 4 V13 M35 4 V13 M46 4 V13" stroke="#000" stroke-width="1" opacity=".3"/><path d="M15 8 H55" stroke="${iron[2]}" stroke-width="2"/><circle cx="${v % 2 ? 50 : 20}" cy="9" r="1.8" fill="${iron[0]}"/>`, 1),
    },
    roofShade: {
      // Auf der Dachebene: Gassen und Höfe liegen tiefer und werden abgedunkelt (Größe 1–24 × 1–24 Felder)
      cat: 'building', label: tr('Tiefer liegende Fläche'), h: 0, layer: 'rug',
      make: (v) => {
        const [w, hh] = shadeDims(v);
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}"><rect width="${w}" height="${hh}" fill="rgb(12,10,18)" fill-opacity=".44"/></svg>`;
      },
    },

    // --- Markt -----------------------------------------------------------------------------------------------------
    stallTable: {
      // Bocktisch mit Waren: Brot, Tuch, Töpfe, Fisch, Obst, Gemüse, Fleisch oder abgedeckt (Variante)
      cat: 'outdoor', label: tr('Markttisch'), h: 8,
      make: (v) => {
        const r = mulberry(v * 3 + 1);
        const kind = v % 8;
        let g = '';
        const box = (x0, y0, w0, h0) => `<rect x="${x0}" y="${y0}" width="${w0}" height="${h0}" rx="3" fill="${WD.pale}" ${T}/>`;
        if (kind === 0) for (let i = 0; i < 7; i++) g += `<ellipse cx="${f1(18 + i * 17 + r() * 4)}" cy="${f1(24 + (i % 2) * 18 + r() * 4)}" rx="${f1(9 + r() * 3)}" ry="${f1(6 + r() * 2)}" fill="${['#b0804a', '#c29458', '#a06e3c'][i % 3]}" ${T} transform="rotate(${f1(r() * 50 - 25)} ${f1(18 + i * 17)} ${f1(30)})"/><path d="M${f1(14 + i * 17)} ${f1(24 + (i % 2) * 18)} l6 -2" stroke="#7a5a30" stroke-width="1"/>`;
        else if (kind === 1) for (let i = 0; i < 5; i++) g += `<rect x="${f1(10 + i * 24)}" y="${f1(12 + r() * 6)}" width="20" height="${f1(36 + r() * 8)}" rx="3" fill="${cloth[(v + i) % cloth.length]}" ${T}/><path d="M${f1(14 + i * 24)} 20 v26 M${f1(22 + i * 24)} 18 v28" stroke="#000" stroke-width=".8" opacity=".25"/>`;
        else if (kind === 2) for (let i = 0; i < 8; i++) {
          const cx = 16 + (i % 4) * 34 + r() * 6;
          const cy = 22 + Math.floor(i / 4) * 24;
          g += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(9 + r() * 3)}" fill="${['#a8603e', '#8a5a3a', '#b9a27a'][i % 3]}" ${T}/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="4.4" fill="#3a2a1e"/>`;
        }
        else if (kind === 3) {
          g += box(10, 10, 120, 46) + `<rect x="14" y="14" width="112" height="38" fill="#b8c8c8" opacity=".6"/>`;
          for (let i = 0; i < 6; i++) {
            const fx = 22 + i * 18;
            const fy = 22 + (i % 2) * 14;
            g += `<path d="M${fx - 9} ${fy} q9 -7 18 0 q-9 7 -18 0Z M${fx + 9} ${fy} l5 -4 v8Z" fill="${['#8a9a9e', '#a0a8a0', '#7a8a90'][i % 3]}" ${T}/><circle cx="${fx - 5}" cy="${fy - 1}" r="1" fill="${INK}"/>`;
          }
        } else if (kind === 4 || kind === 5) {
          g += box(8, 10, 58, 46) + box(74, 10, 58, 46);
          for (let i = 0; i < 18; i++) {
            const bx = (i < 9 ? 16 : 82) + (i % 3) * 16 + r() * 4;
            const by = 18 + Math.floor((i % 9) / 3) * 13 + r() * 3;
            g += kind === 4 ? `<circle cx="${f1(bx)}" cy="${f1(by)}" r="6.4" fill="${['#b8402e', '#c9a43a', '#8aa040', '#c86a30'][(i + v) % 4]}" ${T}/>` : i % 2 ? `<circle cx="${f1(bx)}" cy="${f1(by)}" r="7.4" fill="#7a9a4a" ${T}/><path d="M${f1(bx - 4)} ${f1(by)} q4 -4 8 0" stroke="#4a6a2a" stroke-width="1" fill="none"/>` : `<path d="M${f1(bx - 7)} ${f1(by - 2)} l14 3 l-14 3Z" fill="#d07a30" ${T}/><path d="M${f1(bx - 7)} ${f1(by - 2)} l-4 -3 M${f1(bx - 7)} ${f1(by + 4)} l-4 2" stroke="#4a7a2a" stroke-width="1.6"/>`;
          }
        } else if (kind === 6) {
          for (let i = 0; i < 4; i++) g += `<path d="${blob(v + i, 22 + i * 32, 32, 13, 17, 8, 0.25)}" fill="#a8564a" ${T}/><path d="${blob(v + i + 9, 22 + i * 32, 30, 6, 8, 7, 0.3)}" fill="#d9b0a0"/>`;
          g += `<path d="M10 52 q20 6 40 0 q20 6 40 0 q20 6 40 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M10 52 q20 6 40 0 q20 6 40 0 q20 6 40 0" fill="none" stroke="#8a4a3a" stroke-width="3.6" stroke-linecap="round"/>`;
        } else g += `<path d="M6 8 Q40 2 70 10 T134 8 L134 58 Q100 64 70 56 T6 60Z" fill="${cloth[v % cloth.length]}" ${O}/><path d="M20 12 Q30 34 22 56 M70 12 Q80 34 70 56 M114 12 Q120 34 112 56" fill="none" stroke="#000" stroke-width="1" opacity=".25"/>`;
        return svg(140, 70, `${board(3, 4, 134, 62, WD.mid, 5 + v)}<rect x="0" y="12" width="7" height="46" rx="2" fill="${WD.dark}" ${T}/><rect x="133" y="12" width="7" height="46" rx="2" fill="${WD.dark}" ${T}/>${g}`, 1.4);
      },
    },
    stallboard: {
      // Klappladen: Brett vor dem Ladenfenster, darauf die Ware des Hauses
      cat: 'outdoor', label: tr('Klappladen'), h: 5,
      make: (v) => {
        const r = mulberry(v + 5);
        let g = '';
        for (let x = 14; x < 128; x += 16 + r() * 10) {
          const k = (v + Math.round(x)) % 4;
          g += k === 0 ? `<ellipse cx="${f1(x)}" cy="18" rx="7" ry="5" fill="#b0804a" ${T}/>` : k === 1 ? `<circle cx="${f1(x)}" cy="18" r="6" fill="#a8603e" ${T}/><circle cx="${f1(x)}" cy="18" r="2.6" fill="#3a2a1e"/>` : k === 2 ? `<rect x="${f1(x - 6)}" y="11" width="12" height="15" rx="2" fill="${cloth[Math.floor(r() * cloth.length)]}" ${T}/>` : `<path d="M${f1(x - 6)} 24 v-10 h7 v6 h5 v4Z" fill="#5a3a22" ${T}/>`;
        }
        return svg(140, 36, `${board(3, 5, 134, 27, WD.top, 13 + v)}${rod('M8 5 V2 M132 5 V2', 2, iron[1], 0.8)}${g}`, 1.2);
      },
    },
    marketCross: {
      // Marktkreuz: achteckiger Stufensockel, Schaft mit Kreuzkopf
      cat: 'outdoor', label: tr('Marktkreuz'), h: 30,
      make: (v, B) => {
        const oct = (r0) => Array.from({ length: 8 }, (_, i) => [70 + Math.cos((i + 0.5) * 0.785) * r0, 70 + Math.sin((i + 0.5) * 0.785) * r0]);
        const c = B.rock;
        return svg(140, 140, `${poly(oct(66), c.side, O)}${poly(oct(52), c.top, T)}${poly(oct(38), c.side, T)}${poly(oct(26), c.top, T)}<path d="M70 44 V96 M44 70 H96" stroke="#000" stroke-width="1" opacity=".18"/><circle cx="70" cy="70" r="12" fill="${c.side}" ${O}/><rect x="52" y="64" width="36" height="12" rx="2" fill="${c.top}" ${O}/><rect x="64" y="52" width="12" height="36" rx="2" fill="${c.top}" ${O}/><circle cx="70" cy="70" r="4" fill="${c.line}" opacity=".5"/>`, 1.6);
      },
    },
    pump: {
      // Stadtpumpe: Pumpenstock mit Schwengel über einem steinernen Trog
      cat: 'outdoor', label: tr('Pumpe'), h: 14,
      make: (v, B) => svg(80, 80, `<rect x="6" y="36" width="68" height="36" rx="4" fill="${B.rock.side}" ${O}/><rect x="12" y="42" width="56" height="24" rx="3" fill="${B.water[2]}" stroke="${B.rock.line}" stroke-width="1.2"/><path d="M18 50 q8 -3 16 0 M42 56 q8 -3 14 0" stroke="${B.foam}" stroke-width="1.2" fill="none" opacity=".7"/><rect x="28" y="10" width="24" height="26" rx="4" fill="${WD.mid}" ${O}/><circle cx="40" cy="22" r="7" fill="${WD.dark}" ${T}/>${rod('M40 22 L70 10', 3, iron[1])}<rect x="36" y="34" width="8" height="12" rx="2" fill="${iron[1]}" ${T}/>`, 1.4),
    },
    crowdKnot: {
      // Menschentraube von oben (2 × 2 oder 3 × 3 Felder nach Variante): schwieriges Gelände, man kann darin verschwinden
      cat: 'outdoor', label: tr('Menschenmenge'), h: 12,
      make: (v) => {
        const [w] = crowdDims(v);
        const r = mulberry(v * 11 + 3);
        const n = w > 150 ? 7 + Math.floor(r() * 3) : 4 + Math.floor(r() * 2);
        const pts = [];
        for (let k = 0; k < 400 && pts.length < n; k++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r()) * (w / 2 - 26);
          const x = w / 2 + Math.cos(a) * d;
          const y = w / 2 + Math.sin(a) * d;
          if (pts.every(([px, py]) => Math.hypot(px - x, py - y) > 33)) pts.push([x, y]);
        }
        const a0 = r() * 360;
        const s = pts.map(([x, y]) => person(x, y, a0 + (r() - 0.5) * 140 + (r() < 0.2 ? 180 : 0), cloth[Math.floor(r() * cloth.length)], hair[Math.floor(r() * hair.length)], r() < 0.25 ? ['#5a4a38', '#6a5a3e', '#3a3a3a'][Math.floor(r() * 3)] : null)).join('');
        return svg(w, w, s, 0.8);
      },
    },
    handcart: {
      // Handkarren: Kasten mit zwei Rädern, Griffe nach unten, Ladung nach Variante
      cat: 'outdoor', label: tr('Handkarren'), h: 10,
      make: (v) => {
        const load = [
          `<path d="${blob(v, 32, 38, 16, 12, 8, 0.3)}" fill="#c9b48a" ${T}/><path d="${blob(v + 3, 30, 60, 15, 11, 8, 0.3)}" fill="#b8a27a" ${T}/>`,
          `<circle cx="32" cy="44" r="15" fill="#8a7049" ${O}/><circle cx="32" cy="44" r="11" fill="none" stroke="${iron[2]}" stroke-width="2"/>`,
          `${[[22, 30], [40, 32], [26, 50], [42, 56], [30, 66]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="7" fill="${['#7a9a4a', '#c86a30', '#b8402e'][(i + v) % 3]}" ${T}/>`).join('')}`,
          `${board(14, 26, 36, 10, WD.pale, 9)}${board(14, 40, 36, 10, WD.top, 10)}${board(14, 54, 36, 10, WD.pale, 11)}`,
        ][v % 4];
        return svg(70, 134, `${rod('M18 82 L12 128 M46 82 L52 128', 3, WD.pale)}<rect x="2" y="44" width="10" height="34" rx="4" fill="#3a3028" ${O}/><rect x="52" y="44" width="10" height="34" rx="4" fill="#3a3028" ${O}/><rect x="10" y="12" width="44" height="72" rx="3" fill="${WD.mid}" ${O}/><rect x="14" y="16" width="36" height="64" fill="${WD.dark}"/>${load}`, 1.4);
      },
    },
    tradeSign: {
      // Zunftzeichen am eisernen Ausleger: Stiefel, Schlüssel, Brezel, Schere, Hufeisen, Becher, Fisch, Hammer
      cat: 'outdoor', label: tr('Zunftzeichen'), h: 22,
      make: (v) => {
        const gold = '#c9a84a';
        const e = [
          `<path d="M31 18 h8 v12 h10 q4 0 4 5 v3 h-22Z" fill="#5a3a22" ${T}/>`,
          `<circle cx="32" cy="26" r="6" fill="none" stroke="${INK}" stroke-width="4.6"/><circle cx="32" cy="26" r="6" fill="none" stroke="${gold}" stroke-width="2.4"/>${rod('M38 26 H52 M48 26 v5 M52 26 v5', 2.2, gold, 1)}`,
          `<path d="M30 34 Q26 20 39 22 Q52 20 48 34 Q44 26 39 30 Q34 26 30 34Z M33 30 L45 30" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M30 34 Q26 20 39 22 Q52 20 48 34 Q44 26 39 30 Q34 26 30 34Z M33 30 L45 30" fill="none" stroke="#b0804a" stroke-width="3" stroke-linecap="round"/>`,
          `${rod('M30 20 L48 36 M48 20 L30 36', 2.2, iron[0], 1)}<circle cx="29" cy="19" r="4" fill="none" stroke="${INK}" stroke-width="2.4"/><circle cx="49" cy="19" r="4" fill="none" stroke="${INK}" stroke-width="2.4"/>`,
          `<path d="M31 36 Q28 18 39 18 Q50 18 47 36" fill="none" stroke="${INK}" stroke-width="6.4" stroke-linecap="round"/><path d="M31 36 Q28 18 39 18 Q50 18 47 36" fill="none" stroke="${iron[0]}" stroke-width="3.6" stroke-linecap="round"/>`,
          `<path d="M31 18 h16 l-3 10 q-5 4 -10 0Z" fill="${gold}" ${T}/><path d="M39 31 v5 M34 37 h10" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
          `<path d="M27 28 q12 -10 22 0 q-10 10 -22 0Z M49 28 l6 -5 v10Z" fill="#8a9a9e" ${T}/><circle cx="32" cy="27" r="1.2" fill="${INK}"/>`,
          `${rod('M39 22 V38', 2.6, WD.pale, 1)}<rect x="29" y="17" width="20" height="8" rx="2" fill="${iron[0]}" ${T}/>`,
        ][v % 8];
        return svg(78, 46, `${rod('M8 4 V10 H70 M14 10 L24 4', 2.6, iron[2])}${rod('M26 10 V15 M52 10 V15', 1.2, iron[1], 0.8)}<rect x="20" y="14" width="38" height="28" rx="6" fill="${['#5a4a38', '#4a3c2c', '#6a5236'][v % 3]}" ${O}/>${e}`, 1.2);
      },
    },

    // --- Dachebene und Kletterwege ---------------------------------------------------------------------------------
    wallLadder: {
      // An die Hauswand gelehnte Leiter, steil und daher von oben kurz: oben (Bildoberkante) liegt sie an der Traufe an
      cat: 'outdoor', label: tr('Angelehnte Leiter'), h: 18,
      make: () => {
        let rungs = '';
        for (let y = 12; y < 66; y += 9) rungs += `M15 ${y} H41`;
        return svg(56, 70, `${rod(rungs, 3, WD.mid, 1)}${rod('M12 3 L14 67 M44 3 L42 67', 4.6, WD.pale, 1.2)}<path d="M9 5 H47" stroke="#000" stroke-width="3" opacity=".28"/><circle cx="12" cy="4" r="3" fill="${WD.dark}"/><circle cx="44" cy="4" r="3" fill="${WD.dark}"/>`, 1);
      },
    },
    scaffold: {
      // Baugerüst an einer Hauswand (2–8 Felder lang): Stangen, Bohlen, Streben und eine Leiter am Ende
      cat: 'outdoor', label: tr('Baugerüst'), h: 26,
      make: (v) => {
        const [w] = scaffoldDims(v);
        let s = '';
        for (let x = 10; x < w - 6; x += 23) s += board(x, 12, 22, 44, ['#9a8058', '#8a7049', '#a88c62'][Math.round(x) % 3], Math.round(x) + v, true);
        let poles = '';
        let braces = '';
        for (let x = 8; x <= w - 8; x += Math.max(60, (w - 16) / Math.round((w - 16) / 70))) {
          poles += `<circle cx="${f1(x)}" cy="10" r="6" fill="${WD.dark}" ${O}/><circle cx="${f1(x)}" cy="60" r="6" fill="${WD.dark}" ${O}/>`;
          braces += `M${f1(x)} 10 L${f1(Math.min(w - 8, x + 60))} 60 `;
        }
        let lad = '';
        for (let y = 18; y < 58; y += 9) lad += `M${w - 30} ${y} H${w - 14}`;
        return svg(w, 70, `${s}${rod(braces, 2.2, WD.pale, 1)}${rod('M6 10 H' + (w - 6) + ' M6 60 H' + (w - 6), 3, WD.mid, 1)}${poles}${rod(lad, 2.2, WD.mid, 0.9)}${rod(`M${w - 32} 14 V62 M${w - 12} 14 V62`, 3, WD.pale, 1)}`, 1.2);
      },
    },
    plank: {
      // Brett über eine Lücke zwischen zwei Dächern (2–8 Felder lang)
      cat: 'outdoor', label: tr('Brett über die Lücke'), h: 3,
      make: (v) => {
        const [, hh] = plankDims(v);
        return svg(36, hh, `${board(6, 3, 24, hh - 6, ['#a88c62', '#977a54', '#8f7650'][v % 3], 31 + v, true)}${[10, hh - 10].map((y) => `<circle cx="12" cy="${y}" r="1.6" fill="${iron[2]}"/><circle cx="24" cy="${y}" r="1.6" fill="${iron[2]}"/>`).join('')}`, 1.2);
      },
    },
    laundryLine: {
      // Wäscheleine quer über eine Gasse (2–8 Felder lang), Haken an beiden Häusern
      cat: 'outdoor', label: tr('Wäscheleine'), h: 14,
      make: (v) => {
        const [w] = lineDims(v);
        const r = mulberry(v + 13);
        let s = '';
        for (let x = 18; x < w - 22; x += 18 + r() * 16) {
          const c = cloth[Math.floor(r() * cloth.length)];
          const k = r();
          const ww = 12 + r() * 12;
          s += k < 0.4 ? `<path d="M${f1(x)} 16 h${f1(ww)} l-2 18 h${f1(-ww + 4)}Z" fill="${c}" ${T}/>` : k < 0.7 ? `<path d="M${f1(x)} 16 h${f1(ww)} v8 l-4 4 v8 h${f1(-ww + 8)} v-8 l-4 -4Z" fill="${c}" ${T}/>` : `<rect x="${f1(x)}" y="16" width="${f1(ww)}" height="${f1(10 + r() * 10)}" fill="${shade(c, 1.35)}" ${T}/>`;
          s += `<circle cx="${f1(x + 2)}" cy="16" r="1.4" fill="${WD.pale}"/><circle cx="${f1(x + ww - 2)}" cy="16" r="1.4" fill="${WD.pale}"/>`;
        }
        return svg(w, 40, `<path d="M6 16 Q${w / 2} 22 ${w - 6} 16" fill="none" stroke="${INK}" stroke-width="2.4"/><path d="M6 16 Q${w / 2} 22 ${w - 6} 16" fill="none" stroke="#c9b48a" stroke-width="1"/>${s}<circle cx="6" cy="16" r="4" fill="${iron[1]}" ${T}/><circle cx="${w - 6}" cy="16" r="4" fill="${iron[1]}" ${T}/>`, 0.8);
      },
    },

    // --- Hafen und Handwerk ----------------------------------------------------------------------------------------
    quayCrane: {
      // Tretradkran am Kai: Steinsockel, Kranhaus mit Zeltdach, Ausleger mit Seil und Haken (zeigt zur Bildunterkante)
      cat: 'ship', label: tr('Tretradkran'), h: 40, lit: true,
      make: (v, B, px, rot = 0) => {
        const c = B.rock;
        const octo = (r0) => Array.from({ length: 8 }, (_, i) => [105 + Math.cos((i + 0.5) * 0.785) * r0, 90 + Math.sin((i + 0.5) * 0.785) * r0]);
        const k = (nx, ny) => lf(nx, ny, rot);
        const top = '#8a5a44';
        const roofP = `${poly([[69, 54], [141, 54], [105, 90]], shade(top, k(0, -1)))}${poly([[141, 54], [141, 126], [105, 90]], shade(top, k(1, 0)))}${poly([[141, 126], [69, 126], [105, 90]], shade(top, k(0, 1)))}${poly([[69, 126], [69, 54], [105, 90]], shade(top, k(-1, 0)))}`;
        return svg(210, 210, `${poly(octo(66), c.side, O)}${poly(octo(56), c.top, T)}${rod('M105 120 L105 196', 9, WD.mid, 1.4)}${rod('M92 182 L118 182', 4, WD.dark, 1)}<path d="M105 196 V206" stroke="#c9b48a" stroke-width="1.6"/><path d="M101 204 q4 6 8 0" fill="none" stroke="${iron[1]}" stroke-width="2.6"/>${roofP}<path d="M69 54 L141 126 M141 54 L69 126" stroke="${INK}" stroke-width="1.6"/><rect x="69" y="54" width="72" height="72" fill="none" stroke="${INK}" stroke-width="2.4"/><circle cx="105" cy="90" r="5" fill="${iron[2]}" ${T}/>`, 1.6);
      },
    },
    vats: {
      // Bottiche der Gerber und Färber: vier Fässer mit Lohe oder Farbe, ein Rührholz
      cat: 'goods', label: tr('Bottiche'), h: 10,
      make: (v) => {
        const liquids = v % 2 ? ['#3e5a8a', '#8a3a3a', '#b89a3a', '#3e5a8a'] : ['#5a4028', '#6a4a2a', '#4a3a24', '#7a5a34'];
        let s = '';
        [[38, 38], [102, 36], [36, 102], [100, 100]].forEach(([x, y], i) => {
          s += `<circle cx="${x}" cy="${y}" r="29" fill="${WD.mid}" ${O}/><circle cx="${x}" cy="${y}" r="25" fill="none" stroke="${iron[2]}" stroke-width="2.6"/><circle cx="${x}" cy="${y}" r="21" fill="${liquids[(i + v) % 4]}" ${T}/><path d="M${x - 10} ${y - 6} q8 -4 16 0" fill="none" stroke="#fff" stroke-width="1.2" opacity=".22"/>`;
        });
        return svg(140, 140, `${s}${rod('M60 74 L92 50', 3, WD.pale)}`, 1.4);
      },
    },
  };
}

