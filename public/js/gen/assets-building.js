// Kartenbauer: Gegenstände für den Generator „building“ (gen/building.js) im Stil des Katalogs – siehe mb-assets5.js als Vorbild
// (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben). Neue Kennungen bitte mit eindeutigem Namen.
// Schenke: Thekenstück (Länge nach Variante), Holztreppe, Fässchen auf dem Bock, Krüge, Mahlzeit, Karten und Würfel,
// verschüttetes Bier, Mantelhaken, Aushang, Wirtshausschild, Vorhang, umgekippter Stuhl, Weinregal. Zimmer: Doppelbett,
// Waschtisch, Kleiderhaufen, Reisegepäck. Hof und Stall: Pferd, Boxentrennwand, Sattelbock, Abort, Hackklotz, Hühner,
// Misthaufen, Stroh, Blumenkasten, Kellerluke, Leiter mit Luke, zerbrochene Kiste, schlafender Hund, Nachbardach.
// Kapelle: Glocke im Glockenstuhl. Werkstatt und Hof: Esse, Werkzeugleiste, Schleifstein, Kohlehaufen, Pranger, Rüstungsständer, Zielscheibe, Kuh,
// Schweine, Butterfass, Spinnrad, offene Feuerstelle.
import { tr } from '../i18n.js';
import { counterDims, roofDims } from './building-dims.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function buildingAssets(h) {
  const { svg, svgF, O, T, WD, grain, smoothPath, f1, INK, LIGHT, mulberry } = h;
  const iron = ['#8a897e', '#6c6b64', '#4a4944', '#2a2622'];
  const stone = ['#bdbc9d', '#a9a88a', '#8f8e74', '#5a594a'];
  const brass = '#a58f4e';
  const cloth = ['#7a4038', '#4f6a4a', '#5a5068', '#6f6a5a', '#4e5a66', '#8a6a3e'];
  const rod = (d, w, col, o = 1.3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  /** Krug von oben: Zinnrand, Bier, Henkel. */
  const mug = (x, y, a = 0) => `<g transform="rotate(${f1(a)} ${f1(x)} ${f1(y)})"><path d="M${f1(x + 3.8)} ${f1(y - 2.4)} q5.4 2.4 0 4.8" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M${f1(x + 3.8)} ${f1(y - 2.4)} q5.4 2.4 0 4.8" fill="none" stroke="#a8a288" stroke-width="1.2" stroke-linecap="round"/><circle cx="${f1(x)}" cy="${f1(y)}" r="4.8" fill="#b9b39a" ${T}/><circle cx="${f1(x)}" cy="${f1(y)}" r="3" fill="#8a6a34"/><path d="M${f1(x - 1.8)} ${f1(y - 1)} q1.6 -1.4 3 -0.4" fill="none" stroke="#e6d6a0" stroke-width=".9"/></g>`;
  const bottle = (x, y, c) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="4.4" fill="${c}" ${T}/><circle cx="${f1(x - 1.2)}" cy="${f1(y - 1.2)}" r="1.3" fill="#fff" opacity=".35"/>`;
  const candle = (x, y) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="3.6" fill="#d9d3b8" ${T}/><circle cx="${f1(x)}" cy="${f1(y)}" r="1.6" fill="#e8922e"/>`;
  const board = (x, y, w, hh, fill = WD.top, seed = 3, vertical = false) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(hh)}" rx="2.5" fill="${fill}" ${O}/>${grain(x + 2, y + 2, w - 4, hh - 4, seed, vertical)}`;
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const shade = (c, k) => `rgb(${hex(c).map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;
  const mix = (a, b, t) => `rgb(${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t)).join(',')})`;

  // --- Dach eines Nachbarhauses (Größe nach Variante, Licht nach Drehung) ----------------------------------------------
  const TONES = ['#9c6f5f', '#ab7d5c', '#8b6152', '#b08e6a', '#867759', '#7a8086', '#a89c75'];
  const lf = (nx, ny, rot) => {
    const a = (rot * Math.PI) / 180;
    const l = -((nx * Math.cos(a) - ny * Math.sin(a)) * LIGHT[0] + (nx * Math.sin(a) + ny * Math.cos(a)) * LIGHT[1]);
    return 0.855 + 0.18 * l;
  };
  const poly = (pts, fill, extra = '') => `<path d="${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('')}Z" fill="${fill}" ${extra}/>`;
  const roof = (v, rot) => {
    const [W, H] = roofDims(v);
    const style = Math.floor(v / 36) % 4;
    const r = mulberry(v * 13 + 7);
    const col = style === 1 ? '#b49a5a' : style === 2 ? '#6c7175' : TONES[Math.floor(r() * TONES.length)];
    const k = 0.94 + r() * 0.12;
    const p = 4;
    const [x, y, w, d] = [p, p, W - 2 * p, H - 2 * p];
    let s = '';
    const hip = r() < 0.35;
    // First längs der längeren Seite
    if (w >= d) {
      const m = y + d / 2;
      const a = [x + (hip ? d / 2 : 0), m];
      const b = [x + w - (hip ? d / 2 : 0), m];
      s += poly([[x, y], [x + w, y], b, a], shade(col, lf(0, -1, rot) * k)) + poly([a, b, [x + w, y + d], [x, y + d]], shade(col, lf(0, 1, rot) * k));
      if (hip) s += poly([[x, y], a, [x, y + d]], shade(col, lf(-1, 0, rot) * k)) + poly([[x + w, y], b, [x + w, y + d]], shade(col, lf(1, 0, rot) * k));
      // Ziegel-, Schindel- oder Strohreihen parallel zum First
      const n = Math.max(3, Math.round(d / 2 / (style === 1 ? 16 : 11)));
      let rows = '';
      for (let i = 1; i < n; i++) {
        const t = (i / n) * (d / 2);
        rows += `M${f1(x + (hip ? t : 0))} ${f1(y + t)} H${f1(x + w - (hip ? t : 0))} M${f1(x + (hip ? t : 0))} ${f1(y + d - t)} H${f1(x + w - (hip ? t : 0))}`;
      }
      s += `<path d="${rows}" fill="none" stroke="#000" stroke-width="${style === 1 ? 1.6 : 1}" opacity="${style === 1 ? 0.18 : 0.22}"/>`;
      if (style !== 1) {
        // versetzte Fugen
        let j = '';
        for (let i = 0; i < n; i++) for (let q = x + 8 + (i % 2) * 9; q < x + w - 6; q += 18) j += `M${f1(q)} ${f1(y + (i / n) * (d / 2))} v${f1(d / 2 / n)} M${f1(q)} ${f1(y + d - ((i + 1) / n) * (d / 2))} v${f1(d / 2 / n)}`;
        s += `<path d="${j}" stroke="#000" stroke-width=".8" opacity=".14"/>`;
      }
      s += `<path d="M${f1(a[0])} ${f1(m)} H${f1(b[0])}${hip ? ` M${x} ${y} L${f1(a[0])} ${f1(m)} L${x} ${y + d} M${x + w} ${y} L${f1(b[0])} ${f1(m)} L${x + w} ${y + d}` : ''}" stroke="${INK}" stroke-width="${style === 1 ? 2.6 : 1.8}" fill="none"/>`;
    } else {
      const m = x + w / 2;
      const a = [m, y + (hip ? w / 2 : 0)];
      const b = [m, y + d - (hip ? w / 2 : 0)];
      s += poly([[x, y], a, b, [x, y + d]], shade(col, lf(-1, 0, rot) * k)) + poly([a, [x + w, y], [x + w, y + d], b], shade(col, lf(1, 0, rot) * k));
      if (hip) s += poly([[x, y], [x + w, y], a], shade(col, lf(0, -1, rot) * k)) + poly([[x, y + d], [x + w, y + d], b], shade(col, lf(0, 1, rot) * k));
      const n = Math.max(3, Math.round(w / 2 / (style === 1 ? 16 : 11)));
      let rows = '';
      for (let i = 1; i < n; i++) {
        const t = (i / n) * (w / 2);
        rows += `M${f1(x + t)} ${f1(y + (hip ? t : 0))} V${f1(y + d - (hip ? t : 0))} M${f1(x + w - t)} ${f1(y + (hip ? t : 0))} V${f1(y + d - (hip ? t : 0))}`;
      }
      s += `<path d="${rows}" fill="none" stroke="#000" stroke-width="${style === 1 ? 1.6 : 1}" opacity="${style === 1 ? 0.18 : 0.22}"/>`;
      s += `<path d="M${f1(m)} ${f1(a[1])} V${f1(b[1])}${hip ? ` M${x} ${y} L${f1(m)} ${f1(a[1])} L${x + w} ${y} M${x} ${y + d} L${f1(m)} ${f1(b[1])} L${x + w} ${y + d}` : ''}" stroke="${INK}" stroke-width="${style === 1 ? 2.6 : 1.8}" fill="none"/>`;
    }
    // Schornsteine
    for (let i = 0, n = Math.floor(r() * 2.4); i < n; i++) {
      const cx = x + 18 + r() * (w - 36);
      const cy = y + 18 + r() * (d - 36);
      s += `<rect x="${f1(cx - 7)}" y="${f1(cy - 7)}" width="14" height="14" fill="#8a887a" stroke="${INK}" stroke-width="1.4"/><rect x="${f1(cx - 3.5)}" y="${f1(cy - 3.5)}" width="7" height="7" fill="#2a2420"/>`;
    }
    s += `<rect x="${x}" y="${y}" width="${w}" height="${d}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
    return svg(W, H, s, 1.4, true);
  };

  /** Thekenstück: dunkler Sockel, helle Platte, darauf Krüge, Flaschen, ein Lappen, Kerze; Länge aus der Variante. */
  const counter = (v) => {
    const [w, hh] = counterDims(v);
    const r = mulberry(v * 7 + 3);
    let items = '';
    for (let x = 26; x < w - 20; x += 34 + r() * 30) {
      const k = r();
      const y = 22 + r() * 16;
      items += k < 0.45 ? mug(x, y, r() * 360) : k < 0.7 ? bottle(x, y, ['#4f6a4a', '#7a4038', '#4e5a66', '#6a5a3a'][Math.floor(r() * 4)]) : k < 0.82 ? `<path d="${blob(Math.floor(r() * 99), x, y, 9, 6, 7, 0.5)}" fill="#d6d0b6" ${T}/><path d="M${f1(x - 5)} ${f1(y)} q5 -3 9 1" fill="none" stroke="#a8a288" stroke-width="1"/>` : candle(x, y);
    }
    return svg(w, hh, `<rect x="3" y="3" width="${w - 6}" height="60" rx="3" fill="${WD.dark}" ${O}/><rect x="8" y="8" width="${w - 16}" height="42" rx="2" fill="${WD.top}" stroke="${WD.line}" stroke-width="1.4"/><path d="M8 22 Q${w / 2} 24 ${w - 8} 21 M8 36 Q${w / 2} 34 ${w - 8} 37" fill="none" stroke="${WD.line}" stroke-width="1"/>${Array.from({ length: Math.floor(w / 70) }, (_, i) => `<path d="M${f1(40 + i * 70 + (i % 2) * 22)} ${i % 2 ? 22 : 8} V${i % 2 ? 36 : 22}" stroke="${WD.line}" stroke-width="1"/>`).join('')}${grain(10, 10, w - 20, 38, 7 + v)}<path d="M8 50 H${w - 8}" stroke="#000" stroke-width="2" opacity=".25"/>${items}`);
  };

  /** Holztreppe, ein Feld breit, drei lang; oben (Bildoberkante) liegt das obere Ende. v ungerade: Treppe nach unten (mit Geländer, unten dunkel). */
  const stairsWood = (v) => {
    const down = v % 2 === 1;
    const n = 10;
    let s = `<rect x="3" y="3" width="64" height="204" rx="2" fill="${WD.dark}" ${O}/>`;
    for (let i = 0; i < n; i++) {
      const y = 6 + i * 20;
      const t = i / (n - 1);
      const c = down ? mix('#a88c62', '#3d3222', t) : mix('#a88c62', '#7c6343', t * 0.8);
      s += `<rect x="12" y="${y}" width="46" height="18" rx="1.2" fill="${c}" stroke="${INK}" stroke-width="1.1"/><path d="M13 ${y + 15.5} H57" stroke="#000" stroke-width="2.2" opacity=".22"/><path d="M15 ${y + 4} q12 1 20 -0.5 M38 ${y + 9} q8 1 16 0" fill="none" stroke="${WD.line}" stroke-width=".7" opacity=".6"/>`;
    }
    s += `<rect x="3" y="3" width="10" height="204" rx="2" fill="${WD.mid}" ${T}/><rect x="57" y="3" width="10" height="204" rx="2" fill="${WD.mid}" ${T}/>`;
    if (down) s += `${rod('M8 6 V204 M62 6 V204', 2.6, WD.pale)}${[8, 62].map((x) => [10, 70, 130, 196].map((y) => `<circle cx="${x}" cy="${y}" r="3.6" fill="${WD.dark}" ${T}/>`).join('')).join('')}`;
    else s += `<path d="M35 196 V150 M27 160 L35 150 L43 160" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".45"/>`;
    return svg(70, 210, s, 1.6);
  };

  /** Pferd von oben: Rumpf, Hals, Kopf (oben), Ohren, Mähne, Schweif; Fellfarbe aus der Variante. */
  const horse = (v) => {
    const [coat, mane] = [['#7a5034', '#2e2018'], ['#8f5f38', '#5a3418'], ['#9a978a', '#5a5850'], ['#3a3430', '#1c1814'], ['#a88a5a', '#4a3a24'], ['#c9c2b0', '#8a8478']][v % 6];
    const blaze = v % 3 === 0;
    return svg(66, 150, `<path d="M33 128 Q24 136 27 148 Q34 142 33 148 Q38 140 39 128Z" fill="${mane}" ${T}/>
      <ellipse cx="33" cy="90" rx="21" ry="40" fill="${coat}" ${O}/>
      <ellipse cx="29" cy="86" rx="14" ry="31" fill="#fff" opacity=".12"/><path d="M50 70 Q54 92 46 118" fill="none" stroke="#000" stroke-width="5" opacity=".14"/>
      <path d="M24 56 Q26 40 28 30 L38 30 Q40 40 42 56Z" fill="${coat}" ${O}/>
      <path d="M33 30 Q31 44 33 60" fill="none" stroke="${mane}" stroke-width="4.4" stroke-linecap="round"/>
      <ellipse cx="33" cy="20" rx="8.6" ry="16" fill="${coat}" ${O}/><path d="M28 31 l-3 5 l5 -2Z M38 31 l3 5 l-5 -2Z" fill="${coat}" ${T}/>
      ${blaze ? '<path d="M33 8 Q31 18 33 28 Q35 18 33 8Z" fill="#e6dfc8"/>' : ''}<ellipse cx="33" cy="6.5" rx="5" ry="3" fill="#000" opacity=".25"/>
      <path d="M26 64 Q33 60 40 64" fill="none" stroke="#000" stroke-width="1" opacity=".3"/>`, 1.6);
  };

  /** Kuh von oben: breiter Rumpf, Flecken, Kopf mit Hörnern. */
  const cow = (v) => {
    const [coat, spot] = [['#d9d3c0', '#3a3430'], ['#8a5a38', '#d9d3c0'], ['#a8744a', '#6a4428']][v % 3];
    const r = mulberry(v + 41);
    let spots = '';
    for (let i = 0; i < 4; i++) spots += `<path d="${blob(v * 5 + i, 22 + r() * 24, 64 + r() * 56, 7 + r() * 5, 6 + r() * 7, 7, 0.5)}" fill="${spot}" opacity=".85"/>`;
    return svg(70, 150, `<path d="M35 132 Q33 142 35 148" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/><path d="M35 132 Q33 142 35 148" fill="none" stroke="${coat}" stroke-width="1.6" stroke-linecap="round"/>
      <clipPath id="cw"><ellipse cx="35" cy="92" rx="25" ry="42"/></clipPath><ellipse cx="35" cy="92" rx="25" ry="42" fill="${coat}"/><g clip-path="url(#cw)">${spots}</g><ellipse cx="35" cy="92" rx="25" ry="42" fill="none" ${O}/>
      <path d="M55 74 Q58 96 50 122" fill="none" stroke="#000" stroke-width="5" opacity=".13"/>
      <path d="M25 54 Q27 44 29 38 L41 38 Q43 44 45 54Z" fill="${coat}" ${O}/>
      <path d="M20 30 Q14 24 12 18 M50 30 Q56 24 58 18" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M20 30 Q14 24 12 18 M50 30 Q56 24 58 18" fill="none" stroke="#e6dfc8" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="35" cy="24" rx="11" ry="16" fill="${coat}" ${O}/><ellipse cx="35" cy="11" rx="8" ry="5.4" fill="#c9a08a" ${T}/><circle cx="32" cy="11" r="1.2" fill="${INK}"/><circle cx="38" cy="11" r="1.2" fill="${INK}"/>`, 1.6);
  };

  return {
    // --- Schenke ---------------------------------------------------------------------------------------------------
    counter: {
      // Die Variante bestimmt die Länge (2–7 Felder) – so passt die Theke in jeden Schankraum
      cat: 'furniture', label: tr('Thekenstück'), h: 15,
      make: (v) => counter(v),
    },
    stairsWood: {
      cat: 'furniture', label: tr('Holztreppe'), h: 0, layer: 'rug',
      make: (v) => stairsWood(v),
    },
    kegRack: {
      // Von oben: drei liegende Fässchen auf einem Bock, Zapfhähne nach vorn (Bildunterkante)
      cat: 'goods', label: tr('Fässchen auf dem Bock'), h: 13,
      make: (v) => {
        const keg = (x, c) => `<rect x="${x}" y="6" width="34" height="40" rx="10" fill="${c}" ${O}/><path d="M${x + 2} 14 H${x + 32} M${x + 2} 38 H${x + 32}" stroke="${iron[2]}" stroke-width="3"/><path d="M${x + 11} 7 V45 M${x + 22} 7 V45" stroke="${WD.line}" stroke-width="1" opacity=".7"/><path d="M${x + 6} 10 q11 -3 22 0" fill="none" stroke="#fff" stroke-width="1.6" opacity=".15"/><rect x="${x + 13}" y="45" width="8" height="7" rx="1.5" fill="${brass}" ${T}/>`;
        const c = ['#8a7049', '#7d6440', '#94784e'];
        return svg(140, 56, `${rod('M6 14 H134 M6 38 H134', 4, WD.dark)}${keg(10, c[v % 3])}${keg(53, c[(v + 1) % 3])}${keg(96, c[(v + 2) % 3])}`, 1.6);
      },
    },
    tankards: {
      cat: 'goods', label: tr('Krüge'), h: 2,
      make: (v) => {
        const r = mulberry(v + 5);
        const n = 2 + (v % 2);
        let s = '';
        for (let i = 0; i < n; i++) s += mug(10 + i * 12 + r() * 4, 12 + (i % 2) * 9 + r() * 3, r() * 360);
        return svg(48, 34, s, 0.8);
      },
    },
    platter: {
      // Holzbrett mit angegessener Mahlzeit: Brot, Käse, Keule, Messer
      cat: 'goods', label: tr('Mahlzeit'), h: 2,
      make: (v) => svg(58, 42, `<ellipse cx="29" cy="21" rx="25" ry="17" fill="${WD.pale}" ${O}/><ellipse cx="29" cy="21" rx="20" ry="13" fill="none" stroke="${WD.line}" stroke-width=".8" opacity=".7"/>
        <path d="M12 18 q0 -8 9 -8 q9 0 9 7 q-8 5 -18 1Z" fill="#b08f5c" ${T}/><path d="M16 13 l2 3 M21 11 l2 3" stroke="#7d6238" stroke-width=".8"/>
        <path d="M33 14 l12 -3 l-2 10Z" fill="#d9c070" ${T}/><circle cx="38" cy="15" r="1" fill="#b8a050"/>
        ${v % 2 ? '<path d="M24 26 q6 -6 12 0 q-2 6 -10 5Z" fill="#8a5a48" stroke="#2a1e10" stroke-width="1"/><path d="M35 28 l7 4" stroke="#2a1e10" stroke-width="2.6" stroke-linecap="round"/><path d="M35 28 l7 4" stroke="#d9d3b8" stroke-width="1.2" stroke-linecap="round"/>' : '<circle cx="30" cy="28" r="3" fill="#a5484a" stroke="#2a1e10" stroke-width=".8"/><circle cx="36" cy="27" r="2.6" fill="#6f8a4a" stroke="#2a1e10" stroke-width=".8"/>'}
        ${rod('M14 30 L26 34', 1.6, iron[0], 0.8)}`, 1),
    },
    cardsDice: {
      cat: 'goods', label: tr('Karten und Würfel'), h: 1,
      make: (v) => {
        const r = mulberry(v + 77);
        let s = '';
        for (let i = 0; i < 5; i++) {
          const x = 10 + r() * 24;
          const y = 8 + r() * 14;
          s += `<rect x="${f1(x)}" y="${f1(y)}" width="11" height="15" rx="1.4" fill="${i % 3 ? '#e6dfc8' : '#7a4038'}" stroke="${INK}" stroke-width=".9" transform="rotate(${f1(r() * 90 - 45)} ${f1(x + 5.5)} ${f1(y + 7.5)})"/>`;
        }
        const die = (x, y, n) => `<rect x="${x}" y="${y}" width="9" height="9" rx="1.6" fill="#e6dfc8" stroke="${INK}" stroke-width="1"/>${[[2.4, 2.4], [6.6, 6.6], [4.5, 4.5], [6.6, 2.4], [2.4, 6.6]].slice(0, n).map(([a, b]) => `<circle cx="${f1(x + a)}" cy="${f1(y + b)}" r=".9" fill="${INK}"/>`).join('')}`;
        const coins = [0, 1, 2].map((i) => `<circle cx="${f1(42 + r() * 10)}" cy="${f1(28 + i * 4 + r() * 2)}" r="3.4" fill="#c9a84a" stroke="#6a5420" stroke-width=".8"/>`).join('');
        return svg(60, 44, `${s}${die(8, 30, 1 + (v % 5))}${die(20, 32, 1 + ((v + 2) % 5))}${coins}`, 0.6);
      },
    },
    spill: {
      cat: 'goods', label: tr('Verschüttetes Bier'), h: 0, layer: 'rug',
      make: (v) => svgF(70, 52, `<path d="${blob(v + 3, 35, 26, 28, 18, 9, 0.45)}" fill="#8a6a34" opacity=".45"/><path d="${blob(v + 8, 32, 24, 16, 10, 8, 0.4)}" fill="#a8843e" opacity=".4"/><circle cx="${12 + (v % 5)}" cy="10" r="3" fill="#8a6a34" opacity=".4"/><circle cx="60" cy="${40 - (v % 7)}" r="2.2" fill="#8a6a34" opacity=".4"/>`, 1),
    },
    coatPegs: {
      // An der Wand: Leiste mit Haken, daran 1–3 Mäntel (Variante), Hut
      cat: 'furniture', label: tr('Mantelhaken'), h: 6, wallMount: 10,
      make: (v) => {
        const n = 1 + (v % 3);
        let s = `<rect x="4" y="3" width="112" height="7" rx="2" fill="${WD.dark}" ${O}/>${[16, 44, 72, 100].map((x) => `<circle cx="${x}" cy="10" r="2.6" fill="${iron[1]}" ${T}/>`).join('')}`;
        for (let i = 0; i < n; i++) {
          const x = [16, 72, 44][i];
          const c = cloth[(v + i * 2) % cloth.length];
          s += `<path d="M${x - 9} 10 Q${x - 13} 22 ${x - 10} 30 Q${x} 34 ${x + 10} 30 Q${x + 13} 22 ${x + 9} 10 Q${x} 6 ${x - 9} 10Z" fill="${c}" ${O}/><path d="M${x - 4} 13 Q${x - 5} 22 ${x - 3} 29 M${x + 4} 13 Q${x + 5} 22 ${x + 3} 29" fill="none" stroke="#000" stroke-width="1" opacity=".3"/>`;
        }
        if (v % 2) s += `<ellipse cx="100" cy="17" rx="10" ry="8" fill="#5a4a38" ${O}/><ellipse cx="100" cy="16" rx="5.4" ry="4.4" fill="#4a3c2c" ${T}/>`;
        return svg(120, 36, s, 1.2);
      },
    },
    noticeBoard: {
      cat: 'furniture', label: tr('Aushang'), h: 5, wallMount: 9,
      make: (v) => {
        const r = mulberry(v + 31);
        let s = `<rect x="4" y="3" width="92" height="10" rx="2" fill="${WD.mid}" ${O}/>`;
        for (let x = 10; x < 88; x += 14 + r() * 8) s += `<rect x="${f1(x)}" y="${f1(5 + r() * 3)}" width="${f1(10 + r() * 5)}" height="${f1(9 + r() * 6)}" fill="#e6dfc8" stroke="${INK}" stroke-width=".8" transform="rotate(${f1(r() * 16 - 8)} ${f1(x + 6)} 12)"/><circle cx="${f1(x + 5)}" cy="7" r="1.1" fill="#8a3a34"/>`;
        return svg(100, 24, s, 0.8);
      },
    },
    innSign: {
      // Wirtshausschild: eiserner Ausleger von der Wand (Bildoberkante), daran das bemalte Brett
      cat: 'outdoor', label: tr('Wirtshausschild'), h: 26,
      make: (v) => {
        const c = ['#7a4038', '#3e5a7a', '#4f6a4a', '#5a5068'][v % 4];
        const emblem = [
          `<path d="M34 22 h10 v12 q0 4 -4 4 h-2 q-4 0 -4 -4Z" fill="#d9c070" ${T}/><path d="M44 25 q5 1 0 7" fill="none" stroke="${INK}" stroke-width="1.6"/>`,
          `<path d="M30 30 Q39 16 48 30 Q39 26 30 30Z" fill="#d9c070" ${T}/><circle cx="39" cy="32" r="3" fill="#d9c070" ${T}/>`,
          `<path d="M33 34 L39 20 L45 34Z" fill="#d9c070" ${T}/><path d="M36 28 H42" stroke="${INK}" stroke-width="1"/>`,
          `<circle cx="39" cy="29" r="7" fill="#d9c070" ${T}/><circle cx="39" cy="29" r="3" fill="${c}"/>`,
        ][v % 4];
        return svg(78, 46, `${rod('M8 4 V10 H70 M14 10 L24 4', 2.6, iron[2])}${rod('M26 10 V16 M52 10 V16', 1.2, iron[1], 0.8)}<rect x="20" y="15" width="38" height="27" rx="4" fill="${WD.mid}" ${O}/><rect x="24" y="18" width="30" height="21" rx="3" fill="${c}" ${T}/>${emblem}`, 1.2);
      },
    },
    curtain: {
      cat: 'furniture', label: tr('Vorhang'), h: 12,
      make: (v) => {
        const c = ['#7a4038', '#4f5f4a', '#5a5068'][v % 3];
        let folds = 'M6 8';
        for (let x = 6; x < 146; x += 10) folds += ` q2.5 ${x % 20 ? 6 : -4} 5 0 q2.5 ${x % 20 ? -5 : 5} 5 0`;
        return svg(152, 18, `<path d="M4 6 Q40 2 76 7 T148 6 L148 12 Q112 16 76 11 T4 13Z" fill="${c}" ${O}/><path d="${folds}" fill="none" stroke="#000" stroke-width="1" opacity=".3"/>${rod('M3 4 H149', 1.6, iron[1], 0.8)}`, 1);
      },
    },
    chairTipped: {
      // Umgekippter Stuhl: Lehne flach am Boden, Sitzfläche hochkant, Beine zur Seite
      cat: 'furniture', label: tr('Umgekippter Stuhl'), h: 7,
      make: () => svg(54, 46, `${rod('M18 30 L46 36 M20 14 L48 18', 3, WD.mid, 1.2)}<rect x="6" y="8" width="11" height="34" rx="3" fill="${WD.dark}" ${O}/><rect x="15" y="10" width="9" height="30" rx="2" fill="${WD.mid}" ${O}/><path d="M19 14 V36" stroke="${WD.line}" stroke-width="1"/>`, 1.4),
    },
    wineRack: {
      cat: 'goods', label: tr('Weinregal'), h: 16,
      make: () => {
        let s = `<rect x="3" y="3" width="144" height="38" rx="2" fill="${WD.dark}" ${O}/><rect x="7" y="7" width="136" height="30" fill="#3a2e20"/>`;
        let lat = '';
        for (let x = -30; x < 150; x += 17) lat += `M${x} 7 L${x + 30} 37 M${x + 30} 7 L${x} 37`;
        s += `<path d="${lat}" stroke="${WD.mid}" stroke-width="2.2"/>`;
        for (let x = 15.5; x < 140; x += 17) for (const y of [13, 31]) s += `<circle cx="${f1(x)}" cy="${y}" r="3.6" fill="${['#2f3a2a', '#4a2a2a', '#2a3036'][Math.round(x) % 3]}" stroke="${INK}" stroke-width=".8"/><circle cx="${f1(x - 0.8)}" cy="${y - 0.8}" r="1" fill="#fff" opacity=".3"/>`;
        return svg(150, 44, `${s}<rect x="3" y="3" width="144" height="38" rx="2" fill="none" ${O}/>`, 1.2);
      },
    },

    // --- Zimmer ----------------------------------------------------------------------------------------------------
    bedDouble: {
      cat: 'furniture', label: tr('Doppelbett'), h: 10,
      make: (v) => {
        const bl = ['#90373c', '#4e575c', '#5a6a4a', '#6a5670'][v % 4];
        return svg(150, 164, `<rect x="3" y="3" width="144" height="158" rx="4" fill="#6f5838" ${O}/><rect x="3" y="3" width="144" height="11" rx="3" fill="${WD.dark}" ${T}/>${[[8, 8], [142, 8], [8, 156], [142, 156]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${WD.mid}" ${O}/>`).join('')}
          <rect x="11" y="14" width="128" height="140" rx="3" fill="#d6d0b6" ${T}/>
          <rect x="20" y="20" width="50" height="28" rx="8" fill="#e3ddc4" ${T}/><rect x="80" y="20" width="50" height="28" rx="8" fill="#e3ddc4" ${T}/><path d="M28 32 Q44 38 62 30 M88 32 Q104 38 122 30" fill="none" stroke="#a8a288" stroke-width="1"/>
          <path d="M11 62 Q34 55 60 61 T110 59 T139 63 V148 Q139 152 135 152 H15 Q11 152 11 148Z" fill="${bl}" ${T}/><path d="M11 62 Q34 55 60 61 T110 59 T139 63 V72 Q100 66 60 71 T11 72Z" fill="#fff" opacity=".14"/>
          <path d="M30 84 Q38 110 28 146 M70 80 Q78 112 68 150 M112 86 Q120 116 110 148" fill="none" stroke="#000" stroke-width="8" opacity=".07"/><path d="M30 84 Q38 110 28 146 M70 80 Q78 112 68 150 M112 86 Q120 116 110 148" fill="none" stroke="#000" stroke-width="1" opacity=".3"/>
          <path d="M14 130 Q75 136 136 129 M14 137 Q75 143 136 136" fill="none" stroke="#d9c070" stroke-width="1.8" opacity=".55"/>`);
      },
    },
    washstand: {
      cat: 'furniture', label: tr('Waschtisch'), h: 11,
      make: (v, B) => svg(62, 44, `${board(3, 3, 56, 38, WD.mid, 17)}<circle cx="24" cy="22" r="13" fill="#bdbaa4" ${T}/><circle cx="24" cy="22" r="9.6" fill="${B.water[3]}" stroke="#9a977f" stroke-width=".8"/><path d="M19 20 q4 -3 8 0" fill="none" stroke="${B.foam}" stroke-width="1" opacity=".8"/><circle cx="47" cy="16" r="6.4" fill="#b0764a" ${T}/><circle cx="47" cy="16" r="3" fill="#5a3a22"/><path d="M52 12 l4 -3" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><path d="M40 30 q6 2 12 0 l2 8 q-8 2 -15 0Z" fill="#e6dfc8" ${T}/>`, 1.4),
    },
    clothesPile: {
      cat: 'goods', label: tr('Kleiderhaufen'), h: 4,
      make: (v) => svg(62, 48, `<path d="${blob(v + 1, 28, 22, 22, 15, 9, 0.35)}" fill="${cloth[v % cloth.length]}" ${O}/><path d="${blob(v + 5, 34, 26, 13, 9, 8, 0.4)}" fill="${cloth[(v + 3) % cloth.length]}" ${T}/><path d="M14 18 q8 6 16 2 M30 30 q6 -4 12 2" fill="none" stroke="#000" stroke-width="1" opacity=".3"/><path d="M46 34 q8 -2 10 4 q0 6 -6 6 h-6 q-3 0 -3 -4Z" fill="#4a3a28" ${O}/>`, 1.4),
    },
    luggage: {
      // Reisegepäck: Tasche mit Klappe und Riemen, daneben eine verschnürte Deckenrolle
      cat: 'goods', label: tr('Reisegepäck'), h: 8,
      make: (v) => svg(76, 52, `<rect x="4" y="6" width="38" height="40" rx="8" fill="${['#6a5236', '#5a4a38', '#7a5a3a'][v % 3]}" ${O}/><path d="M6 20 Q23 30 40 20 V10 Q23 4 6 10Z" fill="#000" opacity=".15"/><path d="M6 20 Q23 30 40 20" fill="none" stroke="${INK}" stroke-width="1.4"/><rect x="20" y="22" width="6" height="7" rx="1" fill="${brass}" ${T}/>
        <rect x="46" y="4" width="26" height="44" rx="12" fill="${cloth[(v + 1) % cloth.length]}" ${O}/><path d="M48 14 H70 M48 38 H70" stroke="#3a2e20" stroke-width="3"/><path d="M52 8 Q59 26 52 44 M64 8 Q58 26 64 44" fill="none" stroke="#000" stroke-width="1" opacity=".25"/>`, 1.4),
    },

    // --- Hof und Stall --------------------------------------------------------------------------------------------------
    stableHorse: { cat: 'outdoor', label: tr('Pferd'), h: 16, make: (v) => horse(v) },
    cow: { cat: 'outdoor', label: tr('Kuh'), h: 15, make: (v) => cow(v) },
    stallDivider: {
      cat: 'outdoor', label: tr('Boxentrennwand'), h: 12,
      make: () => svg(140, 18, `<rect x="6" y="5" width="128" height="9" rx="1.5" fill="${WD.mid}" ${O}/><path d="M38 6 V13 M70 6 V13 M102 6 V13" stroke="${WD.line}" stroke-width="1"/>${grain(8, 6, 124, 7, 41)}<rect x="2" y="2" width="12" height="14" rx="2" fill="${WD.dark}" ${O}/><rect x="126" y="2" width="12" height="14" rx="2" fill="${WD.dark}" ${O}/>`, 1.2),
    },
    saddleRack: {
      cat: 'furniture', label: tr('Sattelbock'), h: 12,
      make: () => {
        const saddle = (x) => `<path d="M${x - 16} 12 Q${x - 18} 26 ${x - 10} 36 Q${x} 40 ${x + 10} 36 Q${x + 18} 26 ${x + 16} 12 Q${x} 6 ${x - 16} 12Z" fill="#7a4a2a" ${O}/><path d="M${x - 9} 14 Q${x} 10 ${x + 9} 14 Q${x + 10} 24 ${x} 26 Q${x - 10} 24 ${x - 9} 14Z" fill="#5a3418" ${T}/><path d="M${x - 14} 30 Q${x} 36 ${x + 14} 30" fill="none" stroke="#c9a060" stroke-width="1.2" opacity=".6"/>`;
        return svg(140, 44, `<rect x="4" y="3" width="132" height="7" rx="2" fill="${WD.dark}" ${O}/>${saddle(34)}${saddle(80)}${rod('M108 10 Q104 26 112 34 Q122 38 126 26 Q128 16 122 10', 1.8, '#4a2e18', 0.8)}<circle cx="112" cy="34" r="3.4" fill="none" stroke="${iron[1]}" stroke-width="1.6"/>`, 1.2);
      },
    },
    privy: {
      // Abort von oben: Pultdach aus Brettern, Tür an der unteren Kante, Lüftungsmond im Dach
      cat: 'outdoor', label: tr('Abort'), h: 24,
      make: () => svg(80, 96, `<rect x="6" y="10" width="68" height="82" rx="2" fill="${WD.dark}" ${O}/><rect x="3" y="4" width="74" height="80" rx="2" fill="${WD.mid}" ${O}/>${[16, 28, 40, 52, 64].map((x) => `<path d="M${x} 6 V82" stroke="${WD.line}" stroke-width="1.1"/>`).join('')}${grain(5, 6, 70, 76, 23, true)}<rect x="3" y="4" width="74" height="10" fill="#fff" opacity=".1"/><path d="M3 82 H77" stroke="#000" stroke-width="3" opacity=".25"/><path d="M36 30 q8 4 8 10 q-6 -2 -8 -10Z" fill="#2a2420"/><rect x="24" y="84" width="32" height="8" rx="1" fill="${WD.pale}" ${T}/>`, 1.6),
    },
    choppingBlock: {
      cat: 'outdoor', label: tr('Hackklotz'), h: 8,
      make: (v) => {
        const r = mulberry(v + 61);
        let chips = '';
        for (let i = 0; i < 9; i++) chips += `<rect x="${f1(4 + r() * 50)}" y="${f1(4 + r() * 50)}" width="${f1(4 + r() * 5)}" height="2.4" fill="#c2ad7c" stroke="${INK}" stroke-width=".5" transform="rotate(${f1(r() * 180)} 30 30)"/>`;
        return svg(60, 60, `${chips}<circle cx="30" cy="30" r="18" fill="${WD.dark}" ${O}/><circle cx="29" cy="29" r="14" fill="#c2ad7c" ${T}/>${[10, 6, 2.5].map((rr) => `<circle cx="29" cy="29" r="${rr}" fill="none" stroke="#9a8458" stroke-width=".9"/>`).join('')}${rod('M30 27 L52 12', 2.6, WD.pale)}<path d="M24 22 L33 32 L28 36 Q21 32 20 26Z" fill="${iron[0]}" ${O}/>`, 1.4);
      },
    },
    chickens: {
      cat: 'outdoor', label: tr('Hühner'), h: 4,
      make: (v) => {
        const r = mulberry(v + 87);
        const hen = (x, y, a, c) => `<g transform="rotate(${f1(a)} ${x} ${y})"><path d="M${x - 9} ${y + 2} q-5 2 -6 -3 q3 -1 6 0Z" fill="${shade(c, 0.7)}" stroke="${INK}" stroke-width=".9"/><ellipse cx="${x}" cy="${y}" rx="9" ry="6.5" fill="${c}" stroke="${INK}" stroke-width="1.3"/><circle cx="${x + 8}" cy="${y - 1}" r="3.8" fill="${c}" stroke="${INK}" stroke-width="1.1"/><path d="M${x + 7} ${y - 4.6} q1.6 -2 3 0" fill="#b8302a" stroke="${INK}" stroke-width=".5"/><path d="M${x + 11.5} ${y - 1.6} l3 1 l-3 1Z" fill="#d9a040"/></g>`;
        let s = '';
        for (let i = 0; i < 14; i++) s += `<circle cx="${f1(8 + r() * 64)}" cy="${f1(8 + r() * 40)}" r="1" fill="#c9ad5c"/>`;
        const cols = ['#e6dfc8', '#a8744a', '#d9d3c0', '#6a4a30'];
        for (let i = 0; i < 3; i++) s += hen(18 + i * 22 + r() * 6, 16 + (i % 2) * 18 + r() * 6, r() * 360, cols[(v + i) % 4]);
        return svg(80, 56, s, 0.8);
      },
    },
    dungHeap: {
      cat: 'outdoor', label: tr('Misthaufen'), h: 9,
      make: (v) => {
        const r = mulberry(v + 15);
        let straw = '';
        for (let i = 0; i < 22; i++) {
          const x = 18 + r() * 74;
          const y = 14 + r() * 54;
          straw += `M${f1(x)} ${f1(y)} l${f1((r() - 0.5) * 12)} ${f1((r() - 0.5) * 8)}`;
        }
        return svg(110, 84, `<path d="${blob(v + 2, 55, 42, 48, 34, 11, 0.25)}" fill="#5a4630" ${O}/><path d="${blob(v + 6, 50, 38, 32, 22, 9, 0.3)}" fill="#6f5a3a"/><path d="${straw}" stroke="#c9ad5c" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>${rod('M84 22 L104 6', 2.4, WD.pale)}<path d="M78 30 L84 22 M82 32 L88 24 M86 34 L91 27" stroke="${iron[1]}" stroke-width="2" stroke-linecap="round"/>`, 1.6);
      },
    },
    strawFloor: {
      cat: 'nature', label: tr('Stroh'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 3);
        let s = '';
        for (let i = 0; i < 70; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r());
          const x = 48 + Math.cos(a) * d * 42;
          const y = 36 + Math.sin(a) * d * 30;
          const b = r() * 3.14;
          s += `M${f1(x)} ${f1(y)} l${f1(Math.cos(b) * (5 + r() * 6))} ${f1(Math.sin(b) * (5 + r() * 6))}`;
        }
        return svgF(96, 72, `<path d="${s}" stroke="#7a6436" stroke-width="2.6" stroke-linecap="round" opacity=".5"/><path d="${s}" stroke="#d6bd6c" stroke-width="1.3" stroke-linecap="round"/>`, 0.6);
      },
    },
    planter: {
      cat: 'outdoor', label: tr('Blumenkasten'), h: 7,
      make: (v) => {
        const r = mulberry(v + 9);
        let s = '';
        for (let i = 0; i < 8; i++) s += `<path d="${blob(v + i, 10 + i * 7.5, 13 + r() * 4, 5, 4, 6, 0.5)}" fill="#4f6a3a" stroke="${INK}" stroke-width=".7"/>`;
        for (let i = 0; i < 7; i++) s += `<circle cx="${f1(10 + r() * 52)}" cy="${f1(10 + r() * 9)}" r="2.6" fill="${['#c84a4a', '#e0c040', '#9a6ac0', '#f0e0d0'][Math.floor(r() * 4)]}" stroke="${INK}" stroke-width=".6"/>`;
        return svg(72, 30, `<rect x="3" y="5" width="66" height="22" rx="2" fill="${WD.mid}" ${O}/><rect x="6" y="8" width="60" height="14" fill="#4a3a28"/>${s}`, 1.2);
      },
    },
    cellarDoors: {
      // Kellerluke: zwei schräge Bohlentüren in einem Steinrahmen, Eisenbänder und Ringe
      cat: 'outdoor', label: tr('Kellerluke'), h: 4,
      make: () => svg(100, 86, `<rect x="3" y="3" width="94" height="80" rx="3" fill="${stone[1]}" ${O}/><path d="M3 20 H14 M86 20 H97 M3 50 H14 M86 50 H97" stroke="${stone[3]}" stroke-width="1.2"/>${board(14, 10, 35, 66, WD.mid, 51, true)}${board(51, 10, 35, 66, WD.top, 53, true)}<path d="M14 26 H86 M14 60 H86" stroke="${iron[2]}" stroke-width="3.4"/><circle cx="44" cy="43" r="4" fill="none" stroke="${iron[1]}" stroke-width="2"/><circle cx="56" cy="43" r="4" fill="none" stroke="${iron[1]}" stroke-width="2"/><rect x="14" y="10" width="35" height="66" fill="#000" opacity=".08"/>`, 1.6),
    },
    ladder: {
      // Luke im Boden mit der Leiter, die nach unten führt
      cat: 'furniture', label: tr('Leiter mit Luke'), h: 0, layer: 'rug',
      make: () => svg(70, 70, `<rect x="4" y="4" width="62" height="62" rx="2" fill="${WD.dark}" ${O}/><rect x="11" y="11" width="48" height="48" fill="#1c1814"/><rect x="11" y="11" width="48" height="10" fill="#000" opacity=".35"/>${rod('M24 14 V58 M46 14 V58', 3.6, WD.pale)}${rod('M24 22 H46 M24 36 H46 M24 50 H46', 2.4, WD.mid)}`, 1.2),
    },
    brokenCrate: {
      cat: 'goods', label: tr('Zerbrochene Kiste'), h: 6,
      make: (v) => {
        const r = mulberry(v + 19);
        let s = '';
        for (let i = 0; i < 6; i++) {
          const x = 10 + r() * 46;
          const y = 8 + r() * 40;
          s += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(18 + r() * 14)}" height="7" rx="1" fill="${['#86704c', '#77633f', '#6f5c3a'][i % 3]}" stroke="${INK}" stroke-width="1.4" transform="rotate(${f1(r() * 180)} ${f1(x + 10)} ${f1(y + 3)})"/>`;
        }
        return svg(72, 62, `<path d="M8 30 L8 8 L36 8 L30 18 L22 14 L18 30Z" fill="#77633f" ${O}/><path d="M10 10 L30 26" stroke="${WD.dark}" stroke-width="3"/>${s}`, 1.4);
      },
    },
    sleepingDog: {
      cat: 'outdoor', label: tr('Schlafender Hund'), h: 6,
      make: (v) => {
        const [c, c2] = [['#8a6a44', '#b8956a'], ['#5a5048', '#8a8070'], ['#2e2824', '#d9d3c0'], ['#a8804a', '#d6b88a']][v % 4];
        return svg(76, 62, `<path d="M58 44 Q68 50 60 56 Q48 58 40 52" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M58 44 Q68 50 60 56 Q48 58 40 52" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>
          <path d="${blob(v + 4, 38, 32, 30, 22, 10, 0.12)}" fill="${c}" ${O}/><path d="M18 34 Q30 48 50 44 Q40 38 34 28Z" fill="${c2}" opacity=".7"/>
          <path d="M20 22 Q14 30 22 38 Q32 42 36 32 Q36 22 28 18Z" fill="${c}" ${O}/><path d="M22 20 q-6 -6 -10 2 q2 6 8 6Z" fill="${shade(c, 0.7)}" ${T}/><ellipse cx="18" cy="35" rx="4" ry="3" fill="${INK}"/><path d="M26 28 q3 1.6 5 0" fill="none" stroke="${INK}" stroke-width="1"/>`, 1.2);
      },
    },
    // --- Werkstatt, Wache, Bauernhof ------------------------------------------------------------------------------
    smithyForge: {
      // Esse von oben: gemauerter Herd mit Glut, Rauchfang (dunkel) hinten, Blasebalg an der Seite
      cat: 'furniture', label: tr('Esse'), h: 22, light: { bright: 15, dim: 20, color: '#ff8a3a', flicker: true },
      make: () => svg(150, 140, `<rect x="4" y="4" width="118" height="132" rx="4" fill="${stone[1]}" ${O}/><path d="M4 30 H122 M4 70 H20 M106 70 H122 M4 104 H20 M106 104 H122 M40 4 V30 M80 4 V30" stroke="${stone[3]}" stroke-width="1.2"/>
        <rect x="10" y="6" width="106" height="24" fill="#3a3632" ${T}/><path d="M16 12 H110 M16 20 H110" stroke="#000" stroke-width="1" opacity=".3"/>
        <rect x="22" y="38" width="82" height="90" rx="6" fill="#2a2420" ${T}/><path d="${blob(5, 63, 84, 32, 36, 10, 0.3)}" fill="#7a2a14"/><path d="${blob(9, 62, 84, 22, 26, 9, 0.35)}" fill="#c8501e"/><path d="${blob(13, 60, 82, 12, 14, 8, 0.4)}" fill="#f2a43a"/>${[[44, 62], [78, 70], [52, 104], [84, 100], [62, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#2a2420"/>`).join('')}
        <path d="M120 56 L146 48 L146 96 L120 88Z" fill="#7a4a2a" ${O}/><path d="M124 60 L142 56 M124 84 L142 88" stroke="#5a3418" stroke-width="1.2"/>${rod('M120 72 H106', 3, iron[1])}<rect x="138" y="66" width="10" height="12" rx="2" fill="${WD.dark}" ${T}/>`),
    },
    smithTools: {
      // Werkzeugleiste an der Wand (Bildoberkante): Zangen, Hämmer und ein Schürhaken hängen an Haken
      cat: 'furniture', label: tr('Werkzeugleiste'), h: 8, wallMount: 10,
      make: (v) => {
        const tongs = (x) => `${rod(`M${x - 3} 9 L${x - 1} 22 L${x - 6} 36 M${x + 3} 9 L${x + 1} 22 L${x + 6} 36`, 2, iron[1], 1)}<circle cx="${x}" cy="22" r="2.3" fill="${iron[2]}" ${T}/>`;
        const hammer = (x, k = 1) => `${rod(`M${x} 9 V${f1(8 + 22 * k)}`, 3, WD.pale, 1.1)}<rect x="${f1(x - 8 * k)}" y="${f1(6 + 22 * k)}" width="${f1(16 * k)}" height="${f1(8 * k)}" rx="1.5" fill="${iron[0]}" ${T}/>`;
        const poker = (x) => `${rod(`M${x} 9 V33 l5 4`, 1.8, iron[2], 1)}<circle cx="${x}" cy="9" r="3" fill="none" stroke="${INK}" stroke-width="2.4"/><circle cx="${x}" cy="9" r="3" fill="none" stroke="${iron[1]}" stroke-width="1.2"/>`;
        const tools = [tongs, hammer, tongs, (x) => hammer(x, 0.8), poker, hammer];
        let s = '';
        for (let i = 0; i < 5; i++) s += tools[(i + v) % tools.length](18 + i * 24);
        return svg(130, 40, `<rect x="4" y="3" width="122" height="8" rx="2" fill="${WD.dark}" ${O}/>${[18, 42, 66, 90, 114].map((x) => `<circle cx="${x}" cy="7" r="1.8" fill="${iron[1]}"/>`).join('')}${s}`, 1.2);
      },
    },
    bell: {
      // Glocke von oben im Glockenstuhl: Joch aus Holz quer, darunter die Bronzeglocke mit Ringen und Klöppel
      cat: 'furniture', label: tr('Glocke'), h: 20,
      make: () => svg(110, 110, `${board(4, 47, 102, 16, WD.dark, 97)}<circle cx="55" cy="55" r="36" fill="#8a6a34" ${O}/><circle cx="51" cy="51" r="28" fill="#a8843e" ${T}/><circle cx="55" cy="55" r="20" fill="none" stroke="#5a4420" stroke-width="2"/><circle cx="55" cy="55" r="11" fill="#c9a654" ${T}/><path d="M40 38 Q50 32 62 36" fill="none" stroke="#e6d6a0" stroke-width="2.4" opacity=".5"/><circle cx="55" cy="55" r="4" fill="${iron[2]}" ${T}/>${rod('M55 55 L84 92', 1.4, '#c9b98f', 0.8)}`, 1.4),
    },
    grindstone: {
      cat: 'furniture', label: tr('Schleifstein'), h: 12,
      make: () => svg(84, 60, `${board(4, 18, 76, 26, WD.mid, 71)}<rect x="30" y="6" width="22" height="48" rx="5" fill="${stone[1]}" ${O}/><path d="M30 18 H52 M30 30 H52 M30 42 H52" stroke="${stone[3]}" stroke-width="1"/>${rod('M52 30 H72 M72 30 V20', 2.4, iron[1])}<circle cx="12" cy="31" r="4" fill="${WD.dark}" ${T}/>`, 1.4),
    },
    coalPile: {
      cat: 'goods', label: tr('Kohlehaufen'), h: 7,
      make: (v) => {
        const r = mulberry(v + 23);
        let s = `<path d="${blob(v + 2, 40, 34, 34, 27, 10, 0.25)}" fill="#2e2a28" ${O}/>`;
        for (let i = 0; i < 26; i++) s += `<path d="${blob(v * 3 + i, 14 + r() * 52, 12 + r() * 44, 3 + r() * 3, 2.4 + r() * 2.4, 5, 0.6)}" fill="${['#3a3634', '#4a4644', '#22201e'][i % 3]}" stroke="#141210" stroke-width=".6"/>`;
        return svg(80, 68, `${s}${rod('M60 20 L74 8', 2, WD.pale, 1)}<path d="M54 28 L62 18 L68 24 L60 32Z" fill="${iron[1]}" ${T}/>`, 1.4);
      },
    },
    stocks: {
      // Pranger: Balken mit drei Löchern auf zwei Pfosten
      cat: 'outdoor', label: tr('Pranger'), h: 16,
      make: () => svg(140, 46, `<rect x="8" y="8" width="14" height="30" rx="2" fill="${WD.dark}" ${O}/><rect x="118" y="8" width="14" height="30" rx="2" fill="${WD.dark}" ${O}/>${board(4, 14, 132, 18, WD.mid, 81)}<path d="M4 23 H136" stroke="${INK}" stroke-width="1.4"/>${[44, 70, 96].map((x, i) => `<circle cx="${x}" cy="23" r="${i === 1 ? 7 : 4.6}" fill="#2a2420" ${T}/>`).join('')}${[[30, 18], [110, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${iron[0]}"/>`).join('')}`, 1.4),
    },
    armorStand: {
      cat: 'furniture', label: tr('Rüstungsständer'), h: 18,
      make: (v) => svg(62, 56, `<rect x="8" y="22" width="46" height="10" rx="3" fill="${WD.dark}" ${O}/><path d="M16 14 Q31 6 46 14 L48 42 Q31 50 14 42Z" fill="${['#8a897e', '#7a6a4a', '#6c6b64'][v % 3]}" ${O}/><path d="M31 10 V46 M18 26 Q31 30 44 26" fill="none" stroke="${INK}" stroke-width="1" opacity=".5"/><circle cx="31" cy="20" r="9" fill="${iron[0]}" ${O}/><path d="M24 20 H38" stroke="${INK}" stroke-width="2"/><circle cx="31" cy="20" r="3" fill="${iron[2]}"/>`, 1.4),
    },
    targetButt: {
      cat: 'outdoor', label: tr('Zielscheibe'), h: 16,
      make: () => svg(80, 40, `${rod('M10 30 L22 20 M70 30 L58 20', 3, WD.dark)}<rect x="8" y="8" width="64" height="16" rx="8" fill="#c9ad5c" ${O}/><path d="M16 10 V22 M26 9 V23 M36 9 V23 M46 9 V23 M56 9 V23 M64 10 V22" stroke="#a08440" stroke-width="1"/><rect x="34" y="8" width="12" height="16" fill="#a8483a" ${T}/><rect x="38" y="8" width="4" height="16" fill="#e6dfc8"/>${rod('M50 14 L60 4 M28 18 L20 8', 1.2, WD.pale, 0.7)}`, 1.2),
    },
    pigs: {
      cat: 'outdoor', label: tr('Schweine'), h: 6,
      make: (v) => {
        const r = mulberry(v + 51);
        const pig = (x, y, a) => `<g transform="rotate(${f1(a)} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="17" ry="11" fill="#d9a08a" ${O}/><ellipse cx="${x + 15}" cy="${y}" rx="7" ry="6.5" fill="#d9a08a" ${T}/><ellipse cx="${x + 21}" cy="${y}" rx="3" ry="3.6" fill="#c08070" stroke="${INK}" stroke-width=".8"/><path d="M${x + 12} ${y - 6} l-2 -4 l4 2Z M${x + 12} ${y + 6} l-2 4 l4 -2Z" fill="#c08070" stroke="${INK}" stroke-width=".7"/><path d="M${x - 17} ${y} q-4 -3 -2 -5" fill="none" stroke="${INK}" stroke-width="1"/><path d="${blob(v + Math.round(x), x - 4, y + 2, 6, 4, 6, 0.6)}" fill="#6a4a30" opacity=".5"/></g>`;
        return svg(120, 110, `<path d="${blob(v + 3, 60, 56, 52, 46, 10, 0.25)}" fill="#6a5236" opacity=".55"/>${pig(40, 40, r() * 360)}${pig(78, 66, r() * 360)}${v % 2 ? pig(46, 82, r() * 360) : ''}`, 1.2);
      },
    },
    butterChurn: {
      cat: 'furniture', label: tr('Butterfass'), h: 14,
      make: () => svg(44, 44, `<circle cx="22" cy="22" r="17" fill="${WD.mid}" ${O}/><circle cx="22" cy="22" r="13" fill="none" stroke="${iron[2]}" stroke-width="2.4"/><circle cx="22" cy="22" r="10" fill="${WD.top}" ${T}/>${rod('M22 22 L36 8', 2.4, WD.pale, 1)}<circle cx="22" cy="22" r="3" fill="${WD.dark}" ${T}/>`, 1.2),
    },
    spinningWheel: {
      cat: 'furniture', label: tr('Spinnrad'), h: 14,
      make: () => svg(80, 50, `${board(6, 30, 68, 12, WD.mid, 91)}<rect x="34" y="6" width="8" height="38" rx="3" fill="${WD.dark}" ${O}/><path d="M38 8 V44" stroke="${WD.pale}" stroke-width="1"/>${rod('M60 20 V40 M14 26 V42', 2.2, WD.dark)}<circle cx="60" cy="18" r="5" fill="#d9c9a0" ${T}/><path d="M60 18 L38 24" stroke="#d9c9a0" stroke-width="1"/>`, 1.2),
    },
    hearthPit: {
      // offene Feuerstelle mitten im Raum: Steinkranz, Glut, Kessel am Dreibein
      cat: 'furniture', label: tr('Offene Feuerstelle'), h: 6, light: { bright: 15, dim: 20, color: '#ff9a4a', flicker: true },
      make: (v, B) => {
        let ring = '';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283;
          const x = 50 + Math.cos(a) * 38;
          const y = 50 + Math.sin(a) * 38;
          ring += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="9" ry="7" transform="rotate(${Math.round((a * 180) / Math.PI)} ${f1(x)} ${f1(y)})" fill="${i % 2 ? B.rock.top : B.rock.side}" ${T}/>`;
        }
        return svg(100, 100, `<circle cx="50" cy="50" r="34" fill="#2a2420"/><path d="${blob(v + 1, 50, 52, 22, 20, 9, 0.3)}" fill="#a8401a"/><path d="${blob(v + 4, 48, 50, 13, 12, 8, 0.4)}" fill="#e8922e"/><path d="${blob(v + 7, 47, 49, 6, 6, 7, 0.4)}" fill="#f2c24a"/>${ring}${rod('M24 26 L50 50 L78 28 M50 50 L50 86', 2.2, iron[1], 1)}<circle cx="50" cy="50" r="10" fill="${iron[2]}" ${O}/><circle cx="50" cy="50" r="6.4" fill="#5c7a4a"/>`, 1.4);
      },
    },
    roofBlock: {
      // Dach eines Nachbarhauses: Größe aus der Variante (3–8 × 3–8 Felder), Ziegel, Stroh, Schiefer oder Schindeln
      cat: 'building', label: tr('Nachbarhaus'), h: 30, lit: true, block: true,
      make: (v, B, px, rot = 0) => roof(v, rot),
    },
  };
}
