// Kartenbauer: Gegenstände für eine Hüttenstadt (Stahlheim, Kampagne Regarion) im Stil des Katalogs –
// Vorbild gen/assets-building.js (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben).
// Hochofen (3 × 3 Felder) mit glühender Gicht, Blasebalg und Abstich; Gussbett mit Masseln (Roheisen-Barren, glühend
// oder erkaltet); Schlackenhalde (frei skalierbar wäre schöner, hier feste Größe, Varianten über v); Schlagbaum für
// Kontrollstellen am Tor; Steckbriefwand (Pfosten mit Steckbriefen und rotem Wachssiegel).
import { tr } from '../i18n.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, smoothPath, f1, INK, mulberry }). */
export function stahlheimAssets(h) {
  const { svg, O, T, WD, smoothPath, f1, INK, mulberry } = h;
  const iron = ['#8a897e', '#6c6b64', '#4a4944', '#2a2622'];
  const stone = ['#bdbc9d', '#a9a88a', '#8f8e74', '#5a594a'];
  const brick = ['#9a5a40', '#84482f', '#6a3826'];
  const rod = (d, w, col, o = 1.3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  /** Glut: drei Lagen von Dunkelrot bis Gelb. */
  const glow = (seed, cx, cy, rx, ry) => `<path d="${blob(seed, cx, cy, rx, ry, 10, 0.25)}" fill="#7a2a14"/><path d="${blob(seed + 4, cx, cy, rx * 0.7, ry * 0.7, 9, 0.3)}" fill="#c8501e"/><path d="${blob(seed + 8, cx - rx * 0.08, cy - ry * 0.08, rx * 0.38, ry * 0.38, 8, 0.35)}" fill="#f2a43a"/><path d="${blob(seed + 12, cx - rx * 0.12, cy - ry * 0.12, rx * 0.16, ry * 0.16, 7, 0.4)}" fill="#ffe08a"/>`;

  return {
    blastFurnace: {
      // Hochofen von oben: gemauerter Sockel mit Strebepfeilern, runder Schacht aus Schamotte, glühende Gicht oben,
      // Gichtbühne aus Bohlen mit Rampe (rechts), Blasebalg mit Düse (links), Abstichrinne nach unten
      cat: 'building', label: tr('Hochofen'), h: 40, tags: 'hochofen schmelzofen hütte eisen stahl blast furnace smelter',
      light: { bright: 15, dim: 30, color: '#ff8a3a', flicker: true },
      make: (v) => {
        const r = mulberry(v + 41);
        let joints = '';
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * 6.283 + r() * 0.1;
          joints += `<path d="M${f1(105 + Math.cos(a) * 46)} ${f1(105 + Math.sin(a) * 46)} L${f1(105 + Math.cos(a) * 66)} ${f1(105 + Math.sin(a) * 66)}" stroke="${brick[2]}" stroke-width="1.2"/>`;
        }
        const sparks = Array.from({ length: 9 }, () => `<circle cx="${f1(80 + r() * 50)}" cy="${f1(80 + r() * 50)}" r="${f1(1 + r() * 1.4)}" fill="#ffe7a0"/>`).join('');
        return svg(210, 210, `
          <rect x="14" y="14" width="182" height="182" rx="10" fill="${stone[1]}" ${O}/>
          <path d="M14 60 H196 M14 105 H196 M14 150 H196 M60 14 V196 M150 14 V196" stroke="${stone[3]}" stroke-width="1.1" opacity=".55"/>
          ${[[8, 8], [170, 8], [8, 170], [170, 170]].map(([x, y]) => `<rect x="${x}" y="${y}" width="32" height="32" rx="5" fill="${stone[0]}" ${O}/><path d="M${x + 6} ${y + 8} H${x + 24}" stroke="#fff" stroke-width="1.4" opacity=".3"/>`).join('')}
          <circle cx="105" cy="105" r="70" fill="${brick[1]}" ${O}/>
          <circle cx="102" cy="102" r="64" fill="${brick[0]}" opacity=".7"/>
          ${joints}
          <circle cx="105" cy="105" r="46" fill="#2a2420" ${O}/>
          ${glow(v + 3, 105, 105, 40, 40)}${sparks}
          <circle cx="105" cy="105" r="46" fill="none" stroke="#1a120c" stroke-width="3" opacity=".5"/>
          <rect x="150" y="70" width="44" height="70" rx="3" fill="${WD.top}" ${O}/><path d="M150 84 H194 M150 98 H194 M150 112 H194 M150 126 H194" stroke="${WD.line}" stroke-width="1.2"/>
          <path d="M194 78 L208 82 L208 128 L194 132Z" fill="${WD.mid}" ${T}/>
          <path d="M16 82 L48 74 L48 136 L16 128Z" fill="#7a4a2a" ${O}/><path d="M20 88 L44 82 M20 122 L44 128" stroke="#5a3418" stroke-width="1.2"/>
          ${rod('M48 105 H62', 5, iron[1])}<rect x="6" y="98" width="12" height="14" rx="2" fill="${WD.dark}" ${T}/>
          <path d="M96 172 L96 206 L114 206 L114 172Z" fill="#3a3430" ${T}/><path d="M100 174 V206 M110 174 V206" stroke="#c8501e" stroke-width="3"/><path d="M103 176 V206 M107 176 V206" stroke="#f2a43a" stroke-width="1.6"/>`, 1.6);
      },
    },
    castingBed: {
      // Gussbett: Sandbett mit Hauptrinne und seitlichen Formen (Masseln); v ungerade = glühend frisch gegossen
      cat: 'building', label: tr('Gussbett'), h: 2, layer: 'rug', tags: 'gussbett masseln roheisen gießerei sand casting bed pig iron',
      make: (v) => {
        const hot = v % 2 === 1;
        const metal = hot ? ['#c8501e', '#f2a43a'] : [iron[2], iron[1]];
        let s = `<rect x="4" y="4" width="272" height="132" rx="6" fill="#b49a72" ${O}/><rect x="10" y="10" width="260" height="120" rx="4" fill="#c4ab82" opacity=".6"/>`;
        s += `<rect x="12" y="62" width="256" height="16" rx="4" fill="${metal[0]}" ${T}/><path d="M16 70 H264" stroke="${metal[1]}" stroke-width="3"/>`;
        for (let x = 22; x < 262; x += 30) {
          for (const y of [16, 84]) s += `<rect x="${x}" y="${y}" width="18" height="40" rx="5" fill="${metal[0]}" ${T}/><rect x="${x + 4}" y="${y + 4}" width="6" height="32" rx="3" fill="${metal[1]}" opacity=".8"/><path d="M${x + 9} ${y === 16 ? 56 : 84} V${y === 16 ? 62 : 78}" stroke="${metal[0]}" stroke-width="5"/>`;
        }
        return svg(280, 140, s, 1);
      },
      // nur das frisch gegossene (glühende) Bett leuchtet
      light: (v) => (v % 2 === 1 ? { bright: 5, dim: 10, color: '#ff8a3a', flicker: true } : null),
    },
    slagHeap: {
      // Schlackenhalde: Haufen aus dunkler, blasiger Schlacke mit ein paar noch glimmenden Brocken
      cat: 'outdoor', label: tr('Schlackenhalde'), h: 18, tags: 'schlacke halde abraum schutt slag heap spoil',
      make: (v) => {
        const r = mulberry(v + 57);
        let s = `<path d="${blob(v + 1, 140, 110, 132, 100, 12, 0.22)}" fill="#3e3a38" ${O}/><path d="${blob(v + 5, 128, 98, 96, 70, 11, 0.25)}" fill="#4c4744"/><path d="${blob(v + 9, 118, 88, 52, 38, 9, 0.3)}" fill="#5a5450"/>`;
        for (let i = 0; i < 70; i++) {
          const a = r() * 6.283, d = Math.sqrt(r());
          const x = 140 + Math.cos(a) * 120 * d, y = 110 + Math.sin(a) * 88 * d;
          s += `<path d="${blob(v * 7 + i, x, y, 3 + r() * 5, 2.5 + r() * 4, 6, 0.5)}" fill="${['#2e2a28', '#56504a', '#3a3634', '#6a625a'][i % 4]}" stroke="#141210" stroke-width=".6"/>`;
        }
        for (let i = 0; i < 4; i++) s += `<circle cx="${f1(90 + r() * 110)}" cy="${f1(70 + r() * 80)}" r="${f1(2 + r() * 2)}" fill="#e8922e"/>`;
        return svg(280, 220, s, 2.2);
      },
    },
    tollBar: {
      // Schlagbaum: rot-weiß gestreifter Balken auf Drehpfosten mit Gegengewicht, Auflagegabel am anderen Ende
      cat: 'outdoor', label: tr('Schlagbaum'), h: 14, tags: 'schlagbaum schranke sperre kontrolle tor zoll toll bar barrier checkpoint',
      make: () => {
        let stripes = '';
        for (let x = 40; x < 196; x += 24) stripes += `<rect x="${x}" y="17" width="12" height="10" fill="#b2402c"/>`;
        return svg(220, 44, `<rect x="6" y="8" width="26" height="28" rx="3" fill="${WD.dark}" ${O}/><rect x="2" y="14" width="22" height="16" rx="3" fill="${iron[2]}" ${T}/>
          <rect x="22" y="16" width="176" height="12" rx="5" fill="#e6dfc8" ${O}/>${stripes}<circle cx="28" cy="22" r="5" fill="${iron[1]}" ${T}/>
          <path d="M196 10 L212 10 L212 34 L196 34 L196 30 L206 30 L206 14 L196 14Z" fill="${WD.mid}" ${T}/>`, 1);
      },
    },
    wantedPost: {
      // Steckbriefwand: zwei Pfosten mit Brett, darauf Steckbriefe mit rotem Wachssiegel (Raben-Steckbriefe von Stahlheim)
      cat: 'outdoor', label: tr('Steckbriefwand'), h: 16, tags: 'steckbrief aushang anschlag kopfgeld wanted poster notice',
      make: (v) => {
        const r = mulberry(v + 71);
        let s = `<rect x="6" y="10" width="12" height="20" rx="2" fill="${WD.dark}" ${O}/><rect x="122" y="10" width="12" height="20" rx="2" fill="${WD.dark}" ${O}/><rect x="2" y="14" width="136" height="12" rx="2" fill="${WD.mid}" ${O}/>`;
        for (let x = 10; x < 124; x += 20 + r() * 6) {
          const a = r() * 14 - 7;
          s += `<g transform="rotate(${f1(a)} ${f1(x + 8)} 20)"><rect x="${f1(x)}" y="6" width="16" height="22" fill="#e6dfc8" stroke="${INK}" stroke-width=".9"/><path d="M${f1(x + 3)} 12 H${f1(x + 13)} M${f1(x + 3)} 16 H${f1(x + 11)}" stroke="#6a5a48" stroke-width=".9"/><circle cx="${f1(x + 8)}" cy="23" r="2.6" fill="#a8281e" stroke="#5a120c" stroke-width=".7"/></g>`;
        }
        return svg(140, 36, s, 0.8);
      },
    },
  };
}
