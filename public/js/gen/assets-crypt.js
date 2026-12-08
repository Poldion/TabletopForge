// Kartenbauer: Gegenstände für den Generator „crypt“ (gen/crypt.js) im Stil des Katalogs – siehe mb-assets2.js
// (Sarkophag, Altar) und mb-assets4.js (Urnen, Sarg) als Vorbild (svg(), Konturfarbe INK, gedeckte Farben, Licht von
// links oben). Grabnischen und Knochenwand gibt es in mehreren Längen; die Maße stehen auch in gen/dungeon-core.js.
import { tr } from '../i18n.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function cryptAssets(h) {
  const { svg, svgF, O, T, WD, grain, smoothPath, f1, INK, mulberry } = h;
  const C = 70;
  const STONE = ['#bdbc9d', '#a9a88a', '#8f8e74', '#5a594a'];
  const DEEP = ['#a5a488', '#939278', '#7c7b65', '#4e4d40'];
  const st = (B) => (B && B.solid ? DEEP : STONE);
  const BONE = ['#d9d3b8', '#c9c2a2', '#b3ab8a'];
  const LINEN = ['#d6ccaa', '#c4b994', '#a89c78'];
  const gold = '#b0953e';
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  const rod = (d, w, col, o = 1.1) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  /** Schädel von oben: Hirnschale mit Augenhöhlen (Blick nach a Grad). */
  const skull = (x, y, r = 5.5, a = 90) => `<g transform="rotate(${f1(a - 90)} ${f1(x)} ${f1(y)})"><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * 1.15)}" fill="${BONE[0]}" stroke="${INK}" stroke-width="1.3"/><circle cx="${f1(x - r * 0.38)}" cy="${f1(y + r * 0.45)}" r="${f1(r * 0.24)}" fill="#3a3226"/><circle cx="${f1(x + r * 0.38)}" cy="${f1(y + r * 0.45)}" r="${f1(r * 0.24)}" fill="#3a3226"/></g>`;
  /** Knochen (Röhrenknochen) von a nach b. */
  const bone = (x1, y1, x2, y2, w = 3, c = BONE[1]) => `${rod(`M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}`, w, c, 1)}<circle cx="${f1(x1)}" cy="${f1(y1)}" r="${f1(w * 0.95)}" fill="${c}" stroke="${INK}" stroke-width="1"/><circle cx="${f1(x2)}" cy="${f1(y2)}" r="${f1(w * 0.95)}" fill="${c}" stroke="${INK}" stroke-width="1"/>`;
  /** Leichentuch: länglicher, umwickelter Körper (Kopf oben). */
  const shroud = (x, y, w, hh, c = LINEN[0]) => {
    let bands = '';
    for (let yy = y + hh * 0.22; yy < y + hh - 4; yy += 7) bands += `M${f1(x + 2)} ${f1(yy)} q${f1(w / 2)} 3 ${f1(w - 4)} 0`;
    return `<path d="M${f1(x + w / 2)} ${f1(y)} q${f1(w / 2)} 0 ${f1(w / 2)} ${f1(hh * 0.18)} q0 ${f1(hh * 0.08)} ${f1(-w * 0.08)} ${f1(hh * 0.14)} L${f1(x + w - 1)} ${f1(y + hh - 6)} q${f1(-w / 2)} 8 ${f1(-w + 2)} 0 L${f1(x + w * 0.08)} ${f1(y + hh * 0.32)} q${f1(-w * 0.08)} ${f1(-hh * 0.06)} ${f1(-w * 0.08)} ${f1(-hh * 0.14)} q0 ${f1(-hh * 0.18)} ${f1(w / 2)} ${f1(-hh * 0.18)}Z" fill="${c}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/><path d="${bands}" fill="none" stroke="${LINEN[2]}" stroke-width="1" opacity=".8"/>`;
  };
  const candle = (x, y, r = 3.4) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="#e6dfc4" stroke="${INK}" stroke-width="1.6"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.45)}" fill="#ffb040"/>`;

  return {
    loculi: {
      // Grabnischen in der Wand (Katakombe): Bildoberseite = Wand; das Band überdeckt die Mauer, die Nischen
      // liegen darin – manche verschlossen, manche offen mit Leichentuch oder Knochen
      cat: 'dungeon', label: tr('Grabnischen'), h: 0,
      make: (v, B) => {
        const n = 2 + (v % 4);
        const W = n * C;
        const s = st(B);
        const r = mulberry(v + 23);
        let out = `<rect x="0" y="0" width="${W}" height="36" fill="${s[2]}" ${O}/><path d="M0 3 H${W}" stroke="${s[0]}" stroke-width="2" opacity=".5"/>`;
        for (let x = 5; x + 28 <= W - 3; x += 34) {
          const kind = r();
          out += `<rect x="${x}" y="6" width="28" height="24" rx="2" fill="#221d17" stroke="${INK}" stroke-width="1.6"/>`;
          if (kind < 0.35) out += `<rect x="${x + 1.5}" y="7.5" width="25" height="21" rx="1.5" fill="${s[1]}" stroke="${s[3]}" stroke-width="1"/><path d="M${x + 7} 14 h14 M${x + 9} 19 h10" stroke="${s[3]}" stroke-width="1" opacity=".7"/>`;
          else if (kind < 0.75) out += `<g transform="rotate(90 ${x + 14} 18)">${shroud(x + 6, 6, 16, 24, LINEN[Math.floor(r() * 2)])}</g>`;
          else out += `${bone(x + 6, 14, x + 21, 24, 2.2)}${skull(x + 19, 13, 4.4, r() * 360)}`;
          out += `<path d="M${x + 1} 29 H${x + 27}" stroke="${s[0]}" stroke-width="1.4" opacity=".6"/>`;
        }
        return svg(W, 36, out, 1.2);
      },
    },
    boneWall: {
      // Knochenwand wie im Pariser Beinhaus: Reihen von Gelenkköpfen, dazwischen ein Band aus Schädeln
      cat: 'dungeon', label: tr('Knochenwand'), h: 10,
      make: (v) => {
        const n = 2 + (v % 4);
        const W = n * C;
        const r = mulberry(v + 61);
        let out = `<rect x="1" y="2" width="${W - 2}" height="36" rx="3" fill="#8f8467" ${O}/>`;
        for (let row = 0; row < 3; row++) {
          const y = row === 1 ? 20 : row === 0 ? 8 : 31;
          if (row === 1) {
            for (let x = 8; x < W - 4; x += 11.5) out += skull(x, y, 5.2, 90 + (r() - 0.5) * 30);
          } else {
            for (let x = 4; x < W - 2; x += 6.2) out += `<circle cx="${f1(x + (r() - 0.5))}" cy="${f1(y + (r() - 0.5) * 1.4)}" r="${f1(2.6 + r() * 0.7)}" fill="${BONE[Math.floor(r() * 3)]}" stroke="${INK}" stroke-width=".9"/>`;
          }
        }
        return svg(W, 40, out, 1.2);
      },
    },
    bonePile: {
      cat: 'dungeon', label: tr('Knochenhaufen'), h: 6,
      make: (v) => {
        const r = mulberry(v + 9);
        let out = `<path d="${blob(v, 65, 55, 58, 46, 11, 0.25)}" fill="#6e6452" opacity=".6"/>`;
        const items = [];
        for (let i = 0; i < 34; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r());
          items.push([65 + Math.cos(a) * d * 52, 55 + Math.sin(a) * d * 40, d, r()]);
        }
        items.sort((p, q) => q[2] - p[2]);
        for (const [x, y, , k] of items) {
          if (k < 0.22) out += skull(x, y, 5 + r() * 1.5, r() * 360);
          else {
            const a = r() * 3.14;
            const L = 7 + r() * 9;
            out += bone(x - Math.cos(a) * L, y - Math.sin(a) * L, x + Math.cos(a) * L, y + Math.sin(a) * L, 2.4 + r(), BONE[Math.floor(r() * 3)]);
          }
        }
        return svg(130, 110, out, 1.6);
      },
    },
    burialSlab: {
      // Grabplatte im Boden: Rahmen, Inschrift, Sonnenzeichen; ein Sprung
      cat: 'dungeon', label: tr('Grabplatte'), h: 0, layer: 'rug',
      make: (v, B) => {
        const s = st(B);
        const sym = v % 3 === 0 ? `<circle cx="35" cy="42" r="11" fill="none" stroke="${s[3]}" stroke-width="2"/><path d="M35 26 V34 M35 50 V58 M19 42 H27 M43 42 H51" stroke="${s[3]}" stroke-width="2"/>` : v % 3 === 1 ? `<path d="M35 28 V62 M24 38 H46" stroke="${s[3]}" stroke-width="3.4" stroke-linecap="round"/>` : `${skull(35, 42, 9, 90)}`;
        return svg(70, 140, `<rect x="4" y="4" width="62" height="132" rx="2" fill="${s[1]}" ${O}/><rect x="10" y="10" width="50" height="120" rx="1.5" fill="none" stroke="${s[3]}" stroke-width="1.2" opacity=".7"/>${sym}<path d="M20 78 H50 M22 88 H48 M20 98 H50 M24 108 H46" stroke="${s[3]}" stroke-width="1.6" opacity=".6"/><path d="M50 4 l-6 20 l8 14 l-5 12" fill="none" stroke="${INK}" stroke-width="1" opacity="${v % 2 ? 0.7 : 0}"/>`, 1.4);
      },
    },
    embalmingTable: {
      // Einbalsamierungstisch: Steinplatte mit Abflussrinne, darauf ein halb gewickelter Leichnam, Schalen und Haken
      cat: 'dungeon', label: tr('Einbalsamierungstisch'), h: 12,
      make: (v, B) => {
        const s = st(B);
        return svg(100, 180, `<rect x="6" y="6" width="88" height="168" rx="4" fill="${s[2]}" ${O}/><rect x="12" y="12" width="76" height="156" rx="3" fill="${s[0]}" stroke="${s[3]}" stroke-width="1.2"/><path d="M14 14 H86 V166 H14Z" fill="none" stroke="${s[3]}" stroke-width="3" opacity=".35"/>
          ${shroud(32, 22, 36, 128, LINEN[1])}<path d="M36 96 q14 6 28 0 M36 112 q14 6 28 0" stroke="${LINEN[2]}" stroke-width="2" fill="none"/>
          <ellipse cx="22" cy="152" rx="8" ry="6" fill="#7a5a3a" ${T}/><ellipse cx="22" cy="152" rx="5" ry="3.6" fill="#5a2a20"/>
          <circle cx="80" cy="28" r="6" fill="#9a6a4a" ${T}/>${rod('M76 150 L84 162', 1.6, '#8a897e')}${rod('M78 132 L86 144', 1.6, '#8a897e')}`, 1.8);
      },
    },
    sarcophagusRoyal: {
      // Prunksarkophag auf einer Stufe: Deckel mit liegender Figur, Goldrand
      cat: 'dungeon', label: tr('Prunksarkophag'), h: 18,
      make: (v, B) => {
        const s = st(B);
        return svg(110, 210, `<rect x="3" y="3" width="104" height="204" rx="5" fill="${s[2]}" ${O}/><path d="M7 203 H103 V7" fill="none" stroke="#000" stroke-width="3" opacity=".18"/>
          <rect x="14" y="14" width="82" height="182" rx="7" fill="${s[1]}" ${O}/><rect x="20" y="20" width="70" height="170" rx="6" fill="${s[0]}" stroke="${gold}" stroke-width="2"/>
          <ellipse cx="55" cy="46" rx="13" ry="15" fill="${s[1]}" stroke="${s[3]}" stroke-width="1.4"/><path d="M47 40 q8 -8 16 0" fill="none" stroke="${gold}" stroke-width="2.6"/>
          <path d="M36 66 Q55 58 74 66 L70 170 Q55 178 40 170Z" fill="${s[1]}" stroke="${s[3]}" stroke-width="1.4"/>
          <path d="M40 92 L70 112 M70 92 L40 112" stroke="${s[3]}" stroke-width="4.4" stroke-linecap="round" opacity=".75"/>
          <path d="M55 112 V160" stroke="${gold}" stroke-width="3" opacity=".8"/><path d="M50 118 H60" stroke="${gold}" stroke-width="3" opacity=".8"/>
          ${[[24, 24], [86, 24], [24, 186], [86, 186]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${gold}" ${T}/>`).join('')}`, 2);
      },
    },
    sarcophagusOpen: {
      // Aufgebrochener Sarkophag: Deckel zur Seite geschoben (und gesprungen), drinnen Gebeine
      cat: 'dungeon', label: tr('Offener Sarkophag'), h: 14,
      make: (v, B) => {
        const s = st(B);
        const r = mulberry(v + 17);
        const a = 14 + r() * 16;
        return svg(150, 190, `<rect x="6" y="10" width="84" height="170" rx="5" fill="${s[2]}" ${O}/><rect x="14" y="18" width="68" height="154" rx="3" fill="#2a241c" ${T}/>
          ${skull(48, 38, 8, 90)}${bone(38, 60, 58, 60, 3)}${bone(34, 70, 40, 120, 2.6)}${bone(62, 70, 56, 120, 2.6)}${bone(42, 128, 46, 160, 2.8)}${bone(54, 128, 52, 160, 2.8)}
          <g transform="rotate(${f1(a)} 100 100)"><rect x="62" y="16" width="78" height="164" rx="5" fill="${s[0]}" ${O}/><rect x="70" y="24" width="62" height="148" rx="3" fill="none" stroke="${s[3]}" stroke-width="1.2" opacity=".6"/><path d="M101 40 V120 M86 62 H116" stroke="${s[3]}" stroke-width="5" stroke-linecap="round" opacity=".5"/><path d="M62 112 l22 6 l14 -4 l18 8 l24 -2" fill="none" stroke="${INK}" stroke-width="1.4"/></g>`, 2);
      },
    },
    canopicJars: {
      // Vier Eingeweidekrüge mit Tierkopf-Deckeln
      cat: 'dungeon', label: tr('Kanopenkrüge'), h: 8,
      make: (v) => {
        const cols = ['#b7a27a', '#9a8a6a', '#a8946a', '#8f7e5e'];
        const head = (x, y, i) => (i === 0 ? `<ellipse cx="${x}" cy="${y}" rx="5" ry="7" fill="#5a4a3a" ${T}/><path d="M${x - 4} ${y - 6} l-2 -6 l4 3 M${x + 4} ${y - 6} l2 -6 l-4 3" stroke="${INK}" stroke-width="1.4" fill="#5a4a3a"/>` : i === 1 ? `<circle cx="${x}" cy="${y}" r="6" fill="#7a6a4a" ${T}/><path d="M${x} ${y + 2} l0 6 l3 -3Z" fill="${gold}" stroke="${INK}" stroke-width=".8"/>` : i === 2 ? `<circle cx="${x}" cy="${y}" r="6" fill="#6a5a48" ${T}/><circle cx="${x}" cy="${y + 2}" r="3" fill="#8a7a62"/>` : `<circle cx="${x}" cy="${y}" r="6" fill="#c9b48a" ${T}/><path d="M${x - 5} ${y - 2} h10" stroke="#2f4a6a" stroke-width="2.4"/>`);
        return svg(80, 80, [[22, 22], [58, 22], [22, 58], [58, 58]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="15" fill="${cols[(i + v) % 4]}" ${O}/><circle cx="${x}" cy="${y}" r="11" fill="none" stroke="#000" stroke-width="1" opacity=".2"/>${head(x, y, i)}`).join(''), 1.4);
      },
    },
    offeringTable: {
      // Opfertisch: Steinplatte mit Schalen, Kerzen, Brot und Münzen
      cat: 'dungeon', label: tr('Opfertisch'), h: 10,
      make: (v, B) => {
        const s = st(B);
        return svg(130, 66, `<rect x="4" y="4" width="122" height="58" rx="3" fill="${s[2]}" ${O}/><rect x="10" y="10" width="110" height="46" rx="2" fill="${s[0]}" stroke="${s[3]}" stroke-width="1.2"/>
          <ellipse cx="36" cy="33" rx="13" ry="10" fill="#8a6a44" ${T}/><ellipse cx="36" cy="33" rx="9" ry="6.4" fill="#5a2a20"/>
          <ellipse cx="72" cy="30" rx="11" ry="8" fill="#b08f5c" ${T}/><path d="M66 28 l4 4 M72 26 l4 4" stroke="#7d6238" stroke-width="1"/>
          ${[[96, 24], [104, 40], [92, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${gold}" stroke="${INK}" stroke-width="1"/>`).join('')}
          ${candle(16, 16)}${candle(114, 16)}${candle(16, 50)}${candle(114, 50)}${v % 2 ? skull(60, 46, 5, 60) : ''}`, 1.6);
      },
    },
    lightShaft: {
      // Lichtschacht: Tageslicht fällt durch eine Öffnung in der Decke – heller Fleck mit Staub und etwas Grün
      cat: 'dungeon', label: tr('Lichtschacht'), h: 0, layer: 'rug', light: { bright: 15, dim: 15, color: '#fff1c8' },
      make: (v) => {
        const r = mulberry(v + 29);
        let motes = '';
        for (let i = 0; i < 30; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r()) * 70;
          motes += `<circle cx="${f1(105 + Math.cos(a) * d)}" cy="${f1(105 + Math.sin(a) * d)}" r="${f1(0.8 + r() * 1.2)}" fill="#fff8e0" opacity="${f1(0.4 + r() * 0.5)}"/>`;
        }
        let moss = '';
        for (let i = 0; i < 7; i++) {
          const a = r() * 6.283;
          const d = 40 + r() * 40;
          moss += `<path d="${blob(Math.floor(r() * 1e5), 105 + Math.cos(a) * d, 105 + Math.sin(a) * d, 8 + r() * 8, 6 + r() * 5, 7, 0.5)}" fill="${['#5d7440', '#6f8a4a', '#4c6236'][i % 3]}" opacity=".6"/>`;
        }
        return svgF(210, 210, `<radialGradient id="ls${v}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6d8" stop-opacity=".8"/><stop offset=".55" stop-color="#ffe9b0" stop-opacity=".45"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient>${moss}<circle cx="105" cy="105" r="102" fill="url(#ls${v})"/><rect x="62" y="62" width="86" height="86" rx="4" fill="#fff8e0" opacity=".28" transform="rotate(${f1(r() * 30 - 15)} 105 105)"/>${motes}`, 1.2);
      },
    },
    bier: {
      // Totenbahre aus Holz mit einem in Tücher gewickelten Leichnam
      cat: 'dungeon', label: tr('Totenbahre'), h: 10,
      make: (v) => svg(76, 156, `<rect x="6" y="6" width="64" height="144" rx="3" fill="${WD.dark}" ${O}/>${[[4, 18], [62, 18], [4, 130], [62, 130]].map(([x, y]) => `<rect x="${x}" y="${y}" width="10" height="10" rx="2" fill="${WD.mid}" ${T}/>`).join('')}<rect x="12" y="12" width="52" height="132" rx="2" fill="${WD.mid}" stroke="${WD.line}" stroke-width="1"/>${grain(14, 14, 48, 128, v + 3, true)}${shroud(20, 18, 36, 120, LINEN[v % 2])}`, 1.6),
    },
    ossuaryPillar: {
      // Pfeiler, mit Schädeln und Knochen verkleidet (Beinhaus)
      cat: 'dungeon', label: tr('Knochenpfeiler'), h: 26,
      make: (v) => {
        const r = mulberry(v + 47);
        let out = `<rect x="4" y="4" width="72" height="72" rx="3" fill="#8f8467" ${O}/>`;
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 4; j++) {
            const x = 14 + i * 17.3;
            const y = 14 + j * 17.3;
            out += (i + j + v) % 3 === 0 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="5" fill="${BONE[Math.floor(r() * 3)]}" stroke="${INK}" stroke-width="1"/>` : skull(x, y, 5.6, 90 + (r() - 0.5) * 40);
          }
        }
        return svg(80, 80, `${out}<path d="M6 6 H74" stroke="#fff" stroke-width="2" opacity=".25"/>`, 1.4);
      },
    },
  };
}
