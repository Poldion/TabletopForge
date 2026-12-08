// Kartenbauer: Gegenstände für den Generator „cave“ (gen/cave.js) im Stil des Katalogs – siehe mb-assets5.js als Vorbild
// (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben). Höhlenformen: Tropfsteingruppe und -säule, Sinter
// (Sinterfahne an der Wand, Sinterbecken), Versturzblöcke, große Kristallgruppe, Leuchtpilze, Fledermauskot,
// Strickleiter, Felsbrücke über einer Felsspalte, Wasserfall aus der Wand, Lichtschacht eines Einsturzlochs, Nest,
// Knochenreste, Goblin-Totem, Tang am Strand und Stricklava. Stein nimmt die Felsfarben der Umgebung an (B.rock).
import { tr } from '../i18n.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function caveAssets(h) {
  const { svg, svgF, O, T, WD, f1, INK, smoothPath, mulberry } = h;
  const rgbOf = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  /** Farbe zwischen a und b (t = 0 … 1). */
  const mix = (a, b, t) => `rgb(${rgbOf(a).map((v, i) => Math.round(v + (rgbOf(b)[i] - v) * t)).join(',')})`;
  /** Farbe heller (k > 0) oder dunkler (k < 0). */
  const shade = (c, k) => `rgb(${rgbOf(c).map((v) => Math.max(0, Math.min(255, Math.round(v * (1 + k))))).join(',')})`;
  /** Unregelmäßige, weich gerundete Fläche. */
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  const poly = (pts) => `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L')}Z`;
  const line = (pts) => `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L')}`;
  const SINTER = '#c4b28a';
  const BONE = '#cfc8a8';
  const C = 70;
  const { grain } = h;
  /** Riesenpilze: dunkel, Grund, Licht, Glanz (und Leuchtfarbe). */
  const CAPS = [['#3a2638', '#6a4a6e', '#86668a', '#a487a4'], ['#3e2e18', '#86683a', '#a2844e', '#c0a068'], ['#262e36', '#4e5e6a', '#687a86', '#8a9ca6']];
  const GLOWCAPS = [['#1e3a36', '#2f6a62', '#47907f', '#6cc0aa', '#a8fff0'], ['#2a2440', '#4e3e7a', '#6a5aa0', '#8e7ec8', '#d8c8ff'], ['#24361e', '#4a6a32', '#62904a', '#86b864', '#e0ffb0']];

  /** Ein Tropfstein von oben: Kegel mit heller Lichtseite links oben, kleiner Spitze und einem Absatzring. */
  const cone = (r, x, y, rad, B, seed) => {
    const side = B.rock.side;
    const top = B.rock.top;
    return `<path d="${blob(seed, x, y, rad, rad * 0.94, 9, 0.24)}" fill="${side}" ${O}/>`
      + `<path d="${blob(seed + 1, x - rad * 0.12, y - rad * 0.15, rad * 0.68, rad * 0.64, 8, 0.24)}" fill="${top}" stroke="${B.rock.line}" stroke-width=".9"/>`
      + `<path d="${blob(seed + 2, x - rad * 0.2, y - rad * 0.24, rad * 0.3, rad * 0.28, 7, 0.3)}" fill="${B.rock.cell}" ${T}/>`
      + (rad > 14 ? `<path d="M${f1(x + rad * 0.62)} ${f1(y - rad * 0.2)} Q${f1(x + rad * 0.7)} ${f1(y + rad * 0.55)} ${f1(x + rad * 0.05)} ${f1(y + rad * 0.72)}" fill="none" stroke="${INK}" stroke-width="1" opacity=".35"/>` : '');
  };
  /** Röhrenknochen mit Gelenkenden. */
  const bone = (x1, y1, x2, y2, w = 3) => {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = ((y1 - y2) / L) * w * 0.55;
    const ny = ((x2 - x1) / L) * w * 0.55;
    const ends = [[x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny]];
    const knobs = (rr, fill) => ends.map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${fill}"/>`).join('');
    const shaft = (sw, col) => `<path d="M${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)}" stroke="${col}" stroke-width="${f1(sw)}" stroke-linecap="round"/>`;
    return `${shaft(w + 3.4, INK)}${knobs(w * 0.62 + 1.7, INK)}${knobs(w * 0.62, BONE)}${shaft(w, BONE)}`;
  };
  /** Sechseckiges Prisma in Schrägsicht: drei Längsflächen in drei Tönen, zugespitzt. */
  const prism = (cx, cy, a, base, len, w, [hi, mid, lo]) => {
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const nx = -uy * w;
    const ny = ux * w;
    const bx = cx + ux * base;
    const by = cy + uy * base;
    const ex = bx + ux * len;
    const ey = by + uy * len;
    const tx = ex + ux * w * 1.15;
    const ty = ey + uy * w * 1.15;
    const P = (x, y) => `${f1(x)} ${f1(y)}`;
    const hull = `M${P(bx - nx, by - ny)} L${P(ex - nx, ey - ny)} L${P(tx, ty)} L${P(ex + nx, ey + ny)} L${P(bx + nx, by + ny)}Z`;
    return [
      `<path d="${hull}" fill="${INK}" stroke="${INK}" stroke-width="4.6" stroke-linejoin="round"/>`,
      `<path d="${hull}" fill="${mid}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/><path d="M${P(bx - nx, by - ny)} L${P(ex - nx, ey - ny)} L${P(tx, ty)} L${P(ex - nx * 0.3, ey - ny * 0.3)} L${P(bx - nx * 0.3, by - ny * 0.3)}Z" fill="${hi}"/><path d="M${P(bx + nx, by + ny)} L${P(ex + nx, ey + ny)} L${P(tx, ty)} L${P(ex + nx * 0.35, ey + ny * 0.35)} L${P(bx + nx * 0.35, by + ny * 0.35)}Z" fill="${lo}"/><path d="M${P(ex - nx, ey - ny)} L${P(ex + nx, ey + ny)}" stroke="${INK}" stroke-width=".8" opacity=".5"/>`,
    ];
  };
  const GEMS = [['#d7c8dc', '#a98fb5', '#7f6a93'], ['#c8e0e6', '#8fb8c4', '#5f8a9c'], ['#cfe6c8', '#93bb8e', '#638f66'], ['#ead9b8', '#c9a46a', '#97733e']];

  return {
    caveStalagmites: {
      cat: 'dungeon', label: tr('Tropfsteingruppe'), h: 16,
      make: (v, B) => {
        const r = mulberry(v + 301);
        // Sinterfuß: ein flacher, heller Überzug verbindet die Tropfsteine
        let s = `<path d="${blob(v + 1, 76, 68, 60, 48, 11, 0.32)}" fill="${mix(B.rock.top, SINTER, 0.3)}" fill-opacity=".85" stroke="${INK}" stroke-width="1.4" stroke-opacity=".5"/>`;
        s += `<path d="${blob(v + 2, 74, 66, 47, 36, 10, 0.32)}" fill="none" stroke="${B.rock.line}" stroke-width="1" opacity=".3"/>`;
        const list = [];
        for (let k = 0, tries = 0; k < 4 + Math.floor(r() * 4) && tries < 60; tries++) {
          const rad = k === 0 ? 22 + r() * 6 : 9 + r() * 15;
          const a = r() * 6.283;
          const d = k === 0 ? r() * 10 : 14 + r() * 32;
          const x = 76 + Math.cos(a) * d * 1.15;
          const y = 66 + Math.sin(a) * d * 0.85;
          if (x - rad < 4 || y - rad < 4 || x + rad > 148 || y + rad > 128) continue;
          if (list.some((q) => Math.hypot(q[0] - x, q[1] - y) < (q[2] + rad) * 0.72)) continue;
          list.push([x, y, rad]);
          k++;
        }
        list.sort((p, q) => p[1] - q[1]);
        for (const [x, y, rad] of list) s += cone(r, x, y, rad, B, Math.floor(r() * 1e5));
        return svg(152, 132, s, 1.8);
      },
    },
    caveColumn: {
      cat: 'dungeon', label: tr('Tropfsteinsäule'), h: 26,
      make: (v, B) => {
        const r = mulberry(v + 311);
        const ph = r() * 6.28;
        // Sinterfuß mit gewelltem Rand (Sinterwülste), darin Wachstumsringe, in der Mitte die Säule
        const skirt = smoothPath(Array.from({ length: 22 }, (_, i) => {
          const a = (i / 22) * 6.283;
          const rr = 47 + 5 * Math.sin(7 * a + ph) + (r() - 0.5) * 6;
          return [57 + Math.cos(a) * rr, 57 + Math.sin(a) * rr * 0.92];
        }));
        let s = `<path d="${skirt}" fill="${mix(B.rock.top, SINTER, 0.55)}" ${O}/>`;
        for (const k of [0.78, 0.6]) s += `<path d="${blob(v + k * 10, 56, 56, 44 * k, 40 * k, 11, 0.12)}" fill="none" stroke="${B.rock.line}" stroke-width="1.1" stroke-dasharray="${f1(10 + r() * 8)} ${f1(4 + r() * 4)}" opacity=".45"/>`;
        s += `<path d="${blob(v + 5, 59, 60, 23, 22, 9, 0.12)}" fill="#000" opacity=".22"/>`;
        s += `<circle cx="56" cy="56" r="20" fill="${B.rock.side}" ${O}/><circle cx="52" cy="52" r="14" fill="${B.rock.top}" stroke="${B.rock.line}" stroke-width="1"/><circle cx="49" cy="49" r="6" fill="${B.rock.cell}" ${T}/>`;
        // Tropfrinnen am Fuß der Säule
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.283 + r() * 0.4;
          s += `<path d="M${f1(56 + Math.cos(a) * 22)} ${f1(56 + Math.sin(a) * 22)} L${f1(56 + Math.cos(a) * (32 + r() * 10))} ${f1(56 + Math.sin(a) * (30 + r() * 9))}" stroke="${B.rock.line}" stroke-width="1" opacity=".4"/>`;
        }
        return svg(114, 114, s, 1.6);
      },
    },
    flowstone: {
      cat: 'dungeon', label: tr('Sinterfahne'), h: 0, layer: 'rug',
      make: (v, B) => {
        const r = mulberry(v + 321);
        // oben liegt die Wand: die Fahne hängt in runden Zungen und Falten herab
        const pts = [[4, 8]];
        const ph = r() * 6.28;
        for (let x = 8; x <= 172; x += 6) {
          const t = (x - 8) / 164;
          const len = 14 + Math.sin(t * Math.PI) * (34 + 16 * Math.sin(x / 23 + ph)) + Math.max(0, Math.sin(x / 9 + ph * 2)) * 10 + r() * 4;
          pts.push([x, 8 + len]);
        }
        pts.push([176, 8]);
        const body = smoothPath(pts);
        let folds = '';
        for (let x = 18; x < 166; x += 9 + r() * 8) {
          const t = (x - 8) / 164;
          const len = 10 + Math.sin(t * Math.PI) * 34;
          folds += `<path d="M${f1(x)} 10 Q${f1(x + (r() - 0.5) * 8)} ${f1(10 + len * 0.5)} ${f1(x + (r() - 0.5) * 5)} ${f1(10 + len)}" fill="none" stroke="${shade(SINTER, -0.3)}" stroke-width="1.5" opacity=".55"/>`;
          folds += `<path d="M${f1(x - 3.5)} 11 Q${f1(x - 5)} ${f1(10 + len * 0.4)} ${f1(x - 3)} ${f1(10 + len * 0.75)}" fill="none" stroke="#f1e6c8" stroke-width="1.1" opacity=".45"/>`;
        }
        return svg(180, 96, `<path d="${body}" fill="${mix(SINTER, B.rock.top, 0.3)}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 9 H174 V16 Q90 21 6 16Z" fill="${B.rock.side}" opacity=".4"/>${folds}`, 2);
      },
    },
    rimstone: {
      cat: 'dungeon', label: tr('Sinterbecken'), h: 0, layer: 'rug',
      make: (v, B) => {
        const r = mulberry(v + 331);
        let s = '';
        // Becken stufen sich von links oben nach rechts unten ab; jedes wird von einem hellen Sinterwall gestaut
        const pools = [[44, 36, 34, 24], [96, 56, 40, 27], [62, 88, 32, 22], [128, 98, 30, 21]].slice(0, 3 + (v % 2));
        for (const [i, [x, y, rx, ry]] of pools.entries()) {
          s += `<path d="${blob(v * 3 + i, x, y, rx + 7, ry + 6, 11, 0.2)}" fill="${mix(SINTER, '#efe3c2', 0.35)}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
          s += `<path d="${blob(v * 3 + i + 40, x - 1, y - 1, rx, ry, 10, 0.2)}" fill="${B.water[2]}" stroke="${shade(SINTER, -0.35)}" stroke-width="1.2"/>`;
          s += `<path d="${blob(v * 3 + i + 80, x + rx * 0.12, y + ry * 0.15, rx * 0.6, ry * 0.55, 9, 0.25)}" fill="${B.water[0]}" opacity=".55"/>`;
          s += `<path d="M${f1(x - rx * 0.6)} ${f1(y - ry * 0.45)} Q${f1(x - rx * 0.1)} ${f1(y - ry * 0.85)} ${f1(x + rx * 0.45)} ${f1(y - ry * 0.55)}" fill="none" stroke="${B.foam}" stroke-width="1.4" opacity=".7"/>`;
          // Wülste am Beckenrand talwärts
          for (let k = 0; k < 5; k++) {
            const a = 0.3 + r() * 1.6;
            s += `<path d="M${f1(x + Math.cos(a) * (rx + 2))} ${f1(y + Math.sin(a) * (ry + 2))} q${f1(Math.cos(a) * 4)} ${f1(Math.sin(a) * 4)} ${f1(Math.cos(a + 0.6) * 5)} ${f1(Math.sin(a + 0.6) * 5)}" fill="none" stroke="${shade(SINTER, -0.3)}" stroke-width="1" opacity=".6"/>`;
          }
        }
        return svg(172, 134, s, 1.8);
      },
    },
    breakdownSlabs: {
      cat: 'nature', label: tr('Versturzblöcke'), h: 14,
      make: (v, B) => {
        const r = mulberry(v + 341);
        let s = '';
        const slabs = [];
        for (let k = 0, tries = 0; k < 4 + (v % 2) && tries < 60; tries++) {
          const rad = k === 0 ? 34 + r() * 8 : 14 + r() * 20;
          const x = 22 + rad * 0.6 + r() * (150 - rad * 1.2);
          const y = 20 + rad * 0.6 + r() * (110 - rad * 1.2);
          if (slabs.some((q) => Math.hypot(q[0] - x, q[1] - y) < (q[2] + rad) * 0.62)) continue;
          slabs.push([x, y, rad]);
          k++;
        }
        slabs.sort((p, q) => p[1] - q[1]);
        for (const [x, y, rad] of slabs) {
          // kantiger Block: Oberseite als Vieleck, die Flanke rechts unten dunkel darunter
          const n = 4 + Math.floor(r() * 3);
          const a0 = r() * 6.28;
          const pts = Array.from({ length: n }, (_, i) => {
            const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.5;
            const rr = rad * (0.72 + r() * 0.35);
            return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8];
          });
          const off = pts.map(([px, py]) => [px + rad * 0.14, py + rad * 0.2]);
          const all = [...pts, ...off];
          // Hülle der beiden Vielecke (Flanke)
          const hull = convex(all);
          s += `<path d="${poly(hull)}" fill="${shade(B.rock.side, -0.18)}" ${O}/>`;
          s += `<path d="${poly(pts)}" fill="${mix(B.rock.top, B.rock.side, r() * 0.35)}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
          const i0 = Math.floor(r() * n);
          s += `<path d="${line([pts[i0], [x + (r() - 0.5) * rad * 0.4, y + (r() - 0.5) * rad * 0.4], pts[(i0 + 2) % n]])}" fill="none" stroke="${B.rock.line}" stroke-width="1" opacity=".6"/>`;
          s += `<path d="${line([pts[(i0 + 1) % n], [(pts[(i0 + 1) % n][0] + x) / 2, (pts[(i0 + 1) % n][1] + y) / 2]])}" fill="none" stroke="#fff" stroke-width="1" opacity=".25"/>`;
        }
        // Splitter ringsum
        for (let i = 0; i < 9; i++) {
          const x = 10 + r() * 170;
          const y = 10 + r() * 130;
          const sz = 2.5 + r() * 4;
          s += `<path d="${poly(Array.from({ length: 4 }, (_, k) => [x + Math.cos(k * 1.57 + r()) * sz, y + Math.sin(k * 1.57 + r()) * sz * 0.8]))}" fill="${r() < 0.5 ? B.rock.top : B.rock.side}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;
        }
        return svg(190, 150, s, 1.6);
      },
    },
    crystalCluster: {
      cat: 'dungeon', label: tr('Kristallgruppe'), h: 12, light: { bright: 10, dim: 15, color: '#b8d0e8' },
      make: (v, B) => {
        const pal = GEMS[v % GEMS.length];
        const r = mulberry(v + 351);
        let s = `<radialGradient id="cg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${pal[0]}" stop-opacity=".55"/><stop offset="1" stop-color="${pal[0]}" stop-opacity="0"/></radialGradient><circle cx="75" cy="75" r="72" fill="url(#cg)"/>`;
        s += `<path d="${blob(v, 75, 78, 30, 24, 9, 0.3)}" fill="${B.rock.side}" ${O}/><path d="${blob(v + 1, 72, 74, 20, 15, 8, 0.3)}" fill="${B.rock.top}" stroke="${B.rock.line}" stroke-width="1"/>`;
        const n = 8 + Math.floor(r() * 4);
        const list = Array.from({ length: n }, (_, i) => ({ a: (i / n) * 6.283 + r() * 0.5, len: 18 + r() * 38, w: 5 + r() * 5, base: 6 + r() * 10 }))
          .sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
        const parts = list.map((q) => prism(75, 76, q.a, q.base, q.len, q.w, pal));
        // zuerst alle Konturen, dann alle Flächen: verschmilzt die Gruppe zu einer Form
        s += parts.map((p) => p[0]).join('') + parts.map((p) => p[1]).join('');
        // kurze Spitzen aus der Mitte
        for (let i = 0; i < 3; i++) s += prism(75, 76, r() * 6.283, 0, 6 + r() * 8, 4 + r() * 2, pal).join('');
        return svg(150, 150, s, 1.1);
      },
    },
    glowFungus: {
      cat: 'nature', label: tr('Leuchtpilze'), h: 0, layer: 'rug', light: { bright: 5, dim: 10, color: '#9ff5e0' },
      make: (v) => {
        const r = mulberry(v + 361);
        const pal = [['#8ff0dc', '#3fae9e', '#d8fff4'], ['#b8f08a', '#6aa848', '#efffd0'], ['#c8a8f8', '#8a62c8', '#f0e4ff'], ['#f0d878', '#b8963a', '#fff6cc']][v % 4];
        let s = `<radialGradient id="gf" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${pal[0]}" stop-opacity=".5"/><stop offset="1" stop-color="${pal[0]}" stop-opacity="0"/></radialGradient><ellipse cx="55" cy="45" rx="54" ry="44" fill="url(#gf)"/>`;
        const caps = [];
        for (let k = 0, tries = 0; k < 9 + Math.floor(r() * 7) && tries < 80; tries++) {
          const rad = 3 + r() * 7;
          const a = r() * 6.283;
          const d = Math.sqrt(r()) * 30;
          const x = 55 + Math.cos(a) * d * 1.2;
          const y = 45 + Math.sin(a) * d * 0.9;
          if (caps.some((q) => Math.hypot(q[0] - x, q[1] - y) < (q[2] + rad) * 0.8)) continue;
          caps.push([x, y, rad]);
          k++;
        }
        for (const [x, y, rad] of caps) {
          s += `<circle cx="${f1(x + rad * 0.2)}" cy="${f1(y + rad * 0.25)}" r="${f1(rad)}" fill="#000" opacity=".25"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad)}" fill="${pal[1]}" stroke="${INK}" stroke-width="1.1"/><circle cx="${f1(x - rad * 0.15)}" cy="${f1(y - rad * 0.18)}" r="${f1(rad * 0.62)}" fill="${pal[0]}"/><circle cx="${f1(x - rad * 0.3)}" cy="${f1(y - rad * 0.32)}" r="${f1(rad * 0.25)}" fill="${pal[2]}"/>`;
        }
        return svgF(110, 90, s, 1);
      },
    },
    guano: {
      cat: 'nature', label: tr('Fledermauskot'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 371);
        let s = `<path d="${blob(v, 85, 60, 80, 54, 12, 0.32)}" fill="#3e3326" opacity=".72"/><path d="${blob(v + 1, 82, 58, 60, 40, 11, 0.36)}" fill="#4d4031" opacity=".85"/>`;
        for (let i = 0; i < 16; i++) s += `<path d="${blob(v * 7 + i, 30 + r() * 110, 22 + r() * 76, 4 + r() * 8, 3 + r() * 6, 7, 0.4)}" fill="${r() < 0.5 ? '#5a4a37' : '#352b20'}" opacity=".9"/>`;
        for (let i = 0; i < 40; i++) s += `<circle cx="${f1(20 + r() * 130)}" cy="${f1(14 + r() * 92)}" r="${f1(0.6 + r() * 1.3)}" fill="#ddd5bd" opacity="${f1(0.5 + r() * 0.4)}"/>`;
        // ein paar feine Knöchelchen (Fledermäuse)
        for (let i = 0; i < 3; i++) {
          const x = 40 + r() * 90;
          const y = 30 + r() * 60;
          const a = r() * 3.14;
          s += `<path d="M${f1(x)} ${f1(y)} l${f1(Math.cos(a) * 9)} ${f1(Math.sin(a) * 9)}" stroke="${BONE}" stroke-width="1.4" stroke-linecap="round"/>`;
        }
        return svgF(170, 120, s, 1.6);
      },
    },
    ropeLadder: {
      cat: 'dungeon', label: tr('Strickleiter'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 381);
        let rungs = '';
        for (let y = 26; y < 152; y += 17) rungs += `<rect x="9" y="${f1(y + (r() - 0.5) * 2)}" width="26" height="6" rx="2.5" fill="${WD.mid}" ${T} transform="rotate(${f1((r() - 0.5) * 6)} 22 ${y + 3})"/>`;
        const rope = (x) => `M${x} 14 Q${x + (r() - 0.5) * 4} 60 ${x + (r() - 0.5) * 3} 100 T${x + (r() - 0.5) * 4} 156`;
        const ropes = [9, 35].map((x) => `<path d="${rope(x)}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="${rope(x)}" fill="none" stroke="#b5a37a" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="3 1.5"/>`).join('');
        return svg(44, 162, `<rect x="4" y="3" width="36" height="12" rx="3" fill="#6c6a62" ${O}/><circle cx="12" cy="9" r="2.4" fill="#2a2620"/><circle cx="32" cy="9" r="2.4" fill="#2a2620"/>${ropes}${rungs}`, 1.4);
      },
    },
    naturalBridge: {
      cat: 'nature', label: tr('Felsbrücke'), h: 6,
      make: (v, B) => {
        const r = mulberry(v + 391);
        // längs der Bildhöhe: in der Mitte schmal, an den Enden breit auslaufend; Kanten gebrochen
        const L = [];
        const R = [];
        for (let i = 0; i <= 22; i++) {
          const t = i / 22;
          const w = 28 + 34 * Math.abs(t - 0.5) ** 1.3 * 2.2 + (r() - 0.5) * 9;
          const y = 8 + t * 214;
          L.push([65 - w + (r() - 0.5) * 5, y + (r() - 0.5) * 3]);
          R.push([65 + w + (r() - 0.5) * 5, y + (r() - 0.5) * 3]);
        }
        // Enden gebrochen statt gerade abgeschnitten
        const cap = (a, b, y0, dir) => Array.from({ length: 4 }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 1)) / 5, y0 + dir * (2 + r() * 7)]);
        const out = poly([...L, ...cap(L[22], R[22], 222, 1), ...[...R].reverse(), ...cap(R[0], L[0], 8, -1)]);
        const inner = poly([...L.map(([x, y]) => [x + 7 + r() * 3, y]).slice(1, -1), ...[...R].reverse().map(([x, y]) => [x - 11 - r() * 3, y]).slice(1, -1)]);
        let s = `<path d="${out}" fill="${shade(B.rock.side, -0.08)}" ${O}/><path d="${inner}" fill="${B.rock.top}" stroke="${B.rock.line}" stroke-width="1" stroke-linejoin="round"/>`;
        // Facetten und Risse auf der Oberseite, dazu ein paar Brocken
        for (let i = 0; i < 6; i++) {
          const y = 20 + r() * 190;
          const x = 45 + r() * 30;
          s += `<path d="M${f1(x - 14)} ${f1(y)} l${f1(9 + r() * 6)} ${f1((r() - 0.5) * 10)} l${f1(8 + r() * 8)} ${f1((r() - 0.5) * 12)}" fill="none" stroke="${B.rock.line}" stroke-width="1" opacity=".55"/>`;
        }
        for (let i = 0; i < 4; i++) {
          const x = 40 + r() * 50;
          const y = i < 2 ? 14 + r() * 20 : 196 + r() * 20;
          s += `<path d="${blob(v * 9 + i, x, y, 5 + r() * 4, 4 + r() * 3, 6, 0.4)}" fill="${r() < 0.5 ? B.rock.top : B.rock.side}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
        }
        return svg(130, 230, s, 2.2);
      },
    },
    caveRift: {
      cat: 'dungeon', label: tr('Felsspalte'), h: 0, layer: 'rug',
      make: (v, B) => {
        const r = mulberry(v + 401);
        // lange, zackige Spalte längs der Bildbreite; Enden laufen spitz aus
        const top = [];
        const bot = [];
        for (let i = 0; i <= 16; i++) {
          const t = i / 16;
          const w = 3 + Math.sin(t * Math.PI) ** 0.6 * (42 + (r() - 0.5) * 14);
          const x = 8 + t * 304;
          const c = 70 + Math.sin(t * 5 + v) * 8;
          top.push([x, c - w + (r() - 0.5) * 8]);
          bot.push([x, c + w + (r() - 0.5) * 8]);
        }
        const rim = poly([...top, ...bot.reverse()]);
        const botF = [...bot].reverse();
        const deepT = [];
        const deepB = [];
        for (let i = 1; i < 16; i++) {
          const k = Math.sin((i / 16) * Math.PI);
          const mid = (top[i][1] + botF[i][1]) / 2;
          deepT.push([top[i][0], top[i][1] + (mid - top[i][1]) * (0.22 + 0.1 * (1 - k))]);
          deepB.push([botF[i][0], botF[i][1] - (botF[i][1] - mid) * (0.16 + 0.1 * (1 - k))]);
        }
        const hole = poly([...deepT, ...deepB.reverse()]);
        return svg(320, 140, `<linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050403"/><stop offset=".55" stop-color="#14110d"/><stop offset="1" stop-color="#2c251c"/></linearGradient><path d="${rim}" fill="${B.rock.side}" ${O}/><path d="${hole}" fill="url(#rg)" stroke="${INK}" stroke-width="1.2"/><path d="${line(deepB.slice(3, 12))}" fill="none" stroke="${B.rock.cell}" stroke-width="1.4" opacity=".3"/>`, 2.4);
      },
    },
    caveFall: {
      cat: 'nature', label: tr('Wasserfall'), h: 0, layer: 'rug',
      make: (v, B) => {
        const r = mulberry(v + 411);
        // oben die Felslippe an der Wand, darüber stürzt das Wasser in das Becken (Gischt unten)
        let streaks = '';
        for (let i = 0; i < 9; i++) {
          const x = 46 + i * 6 + (r() - 0.5) * 3;
          streaks += `<path d="M${f1(x)} ${f1(30 + r() * 6)} Q${f1(x + (r() - 0.5) * 4)} 70 ${f1(x + (x - 70) * 0.25)} ${f1(104 + r() * 10)}" fill="none" stroke="${i % 2 ? B.foam : '#e8f6f2'}" stroke-width="${f1(1.2 + r() * 1.4)}" opacity=".85"/>`;
        }
        let foam = '';
        for (let i = 0; i < 14; i++) {
          const a = r() * 6.283;
          const d = r() * 34;
          foam += `<circle cx="${f1(70 + Math.cos(a) * d * 1.3)}" cy="${f1(122 + Math.sin(a) * d * 0.7)}" r="${f1(4 + r() * 8)}" fill="#e8f6f2" opacity="${f1(0.35 + r() * 0.4)}"/>`;
        }
        const ring = (k) => `<ellipse cx="70" cy="122" rx="${44 * k}" ry="${26 * k}" fill="none" stroke="${B.foam}" stroke-width="1.4" stroke-dasharray="9 6" opacity=".7"/>`;
        // Felslippe: gebrochene Kante über die ganze Breite, an der Wand
        const lipPts = [[0, 0], [140, 0]];
        for (let x = 140; x >= 0; x -= 10) lipPts.push([x, 22 + (x > 36 && x < 104 ? 6 : 0) + (r() - 0.5) * 8]);
        const lip = `<path d="${poly(lipPts)}" fill="${B.rock.side}" ${O}/>` + Array.from({ length: 5 }, (_, i) => `<path d="M${f1(10 + i * 28 + r() * 8)} 4 l${f1(4 + r() * 6)} ${f1(8 + r() * 8)}" stroke="${B.rock.line}" stroke-width="1" opacity=".6"/>`).join('');
        return svgF(140, 170, `<path d="M36 22 Q70 26 104 22 L110 106 Q70 118 30 106Z" fill="${B.water[3]}" opacity=".9"/>${streaks}${foam}${ring(1)}${ring(1.3)}${lip}<path d="M40 30 Q70 37 100 30" fill="none" stroke="#f2fbf8" stroke-width="3" opacity=".9"/>`, 1.4);
      },
    },
    sinkholeLight: {
      cat: 'nature', label: tr('Lichtschacht'), h: 0, layer: 'rug', light: { bright: 20, dim: 20, color: '#fff2d2' },
      make: (v) => {
        const r = mulberry(v + 421);
        // Tageslicht fällt durch ein Loch in der Decke: heller Fleck, gestrichelt der Umriss der Öffnung darüber
        let motes = '';
        for (let i = 0; i < 18; i++) motes += `<circle cx="${f1(150 + (r() - 0.5) * 170)}" cy="${f1(130 + (r() - 0.5) * 140)}" r="${f1(0.8 + r() * 1.6)}" fill="#fffbe8" opacity="${f1(0.4 + r() * 0.5)}"/>`;
        return svgF(300, 260, `<radialGradient id="sl" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6dc" stop-opacity=".62"/><stop offset=".55" stop-color="#ffefc8" stop-opacity=".34"/><stop offset="1" stop-color="#ffe8b8" stop-opacity="0"/></radialGradient><ellipse cx="150" cy="130" rx="148" ry="128" fill="url(#sl)"/><path d="${blob(v, 150, 130, 92, 78, 12, 0.3)}" fill="#fff8e4" opacity=".18"/><path d="${blob(v, 150, 130, 92, 78, 12, 0.3)}" fill="none" stroke="#fff4d6" stroke-width="2.6" stroke-dasharray="14 9" opacity=".75"/>${motes}`, 0);
      },
    },
    caveNest: {
      cat: 'nature', label: tr('Nest'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 431);
        let twigs = '';
        // Ring aus Ästen, Knochen und Fellresten um eine Mulde
        for (let i = 0; i < 46; i++) {
          const a = r() * 6.283;
          const rr = 44 + r() * 16;
          const x = 80 + Math.cos(a) * rr;
          const y = 70 + Math.sin(a) * rr * 0.82;
          const t = a + 1.57 + (r() - 0.5) * 0.8;
          const L = 12 + r() * 18;
          const col = ['#6b5536', '#7d6644', '#5a4630', '#8a7350'][i % 4];
          twigs += `<path d="M${f1(x - Math.cos(t) * L / 2)} ${f1(y - Math.sin(t) * L / 2)} L${f1(x + Math.cos(t) * L / 2)} ${f1(y + Math.sin(t) * L / 2)}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M${f1(x - Math.cos(t) * L / 2)} ${f1(y - Math.sin(t) * L / 2)} L${f1(x + Math.cos(t) * L / 2)} ${f1(y + Math.sin(t) * L / 2)}" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`;
        }
        let fur = '';
        for (let i = 0; i < 9; i++) fur += `<path d="${blob(v * 5 + i, 80 + (r() - 0.5) * 50, 70 + (r() - 0.5) * 40, 6 + r() * 6, 4 + r() * 4, 7, 0.5)}" fill="${['#8a8274', '#6f685c', '#a39a88'][i % 3]}" opacity=".9"/>`;
        const bones = bone(54, 52, 76, 60, 3) + bone(96, 86, 112, 72, 2.6);
        return svg(160, 140, `<path d="${blob(v, 80, 70, 66, 54, 12, 0.18)}" fill="#4a3c2a" opacity=".55"/><path d="${blob(v + 1, 80, 70, 44, 35, 10, 0.2)}" fill="#3a2f22"/>${fur}${bones}${twigs}`, 1.6);
      },
    },
    boneScatter: {
      cat: 'dungeon', label: tr('Knochenreste'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 441);
        let s = '';
        for (let i = 0; i < 6; i++) {
          const x = 18 + r() * 84;
          const y = 16 + r() * 58;
          const a = r() * 6.283;
          const L = 8 + r() * 16;
          s += bone(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 2 + r() * 1.5);
        }
        // Rippenbogen und ein Schädelbruchstück
        s += `<path d="M30 60 q10 -14 24 -10 M34 66 q10 -12 22 -8 M38 72 q9 -10 20 -6" fill="none" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/><path d="M30 60 q10 -14 24 -10 M34 66 q10 -12 22 -8 M38 72 q9 -10 20 -6" fill="none" stroke="${BONE}" stroke-width="2" stroke-linecap="round"/>`;
        s += `<path d="M86 30 q12 -6 18 4 q2 8 -6 10 l-4 -4 l-5 3Z" fill="${BONE}" ${T}/><circle cx="95" cy="34" r="2.4" fill="#3a3226"/>`;
        return svgF(120, 90, s, 1);
      },
    },
    goblinTotem: {
      cat: 'outdoor', label: tr('Goblin-Totem'), h: 22,
      make: (v) => {
        const r = mulberry(v + 451);
        // von oben: Steinkranz am Fuß, der Pfahl, oben ein Schädel; Federn und Lumpen hängen herab
        let stones = '';
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283 + r() * 0.3;
          stones += `<path d="${blob(v * 3 + i, 40 + Math.cos(a) * 26, 40 + Math.sin(a) * 26, 7, 6, 7, 0.3)}" fill="${i % 2 ? '#8b8a6c' : '#a8a284'}" ${T}/>`;
        }
        let rags = '';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * 6.283 + r() * 0.5;
          const col = ['#8a3a30', '#b5a070', '#5e6f78', '#6d7d52'][i % 4];
          rags += `<path d="M${f1(40 + Math.cos(a) * 12)} ${f1(40 + Math.sin(a) * 12)} L${f1(40 + Math.cos(a + 0.15) * 30)} ${f1(40 + Math.sin(a + 0.15) * 30)} L${f1(40 + Math.cos(a - 0.12) * 28)} ${f1(40 + Math.sin(a - 0.12) * 28)}Z" fill="${col}" ${T}/>`;
        }
        const skull = `<path d="M30 34 C30 24 50 24 50 34 C50 40 47 42 46 46 L34 46 C33 42 30 40 30 34Z" fill="${BONE}" ${O}/><ellipse cx="36" cy="36" rx="3.4" ry="3" fill="#3a3226"/><ellipse cx="44" cy="36" rx="3.4" ry="3" fill="#3a3226"/><path d="M36 44 V47 M40 44 V47 M44 44 V47" stroke="${INK}" stroke-width="1"/>`;
        return svg(80, 80, `${stones}<circle cx="40" cy="40" r="15" fill="${WD.dark}" ${O}/>${rags}<circle cx="40" cy="40" r="11" fill="${WD.mid}" stroke="${WD.line}" stroke-width="1"/>${skull}`, 1.6);
      },
    },
    seaweed: {
      cat: 'nature', label: tr('Tang'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 461);
        let s = '';
        for (let i = 0; i < 9; i++) {
          const y = 20 + r() * 40;
          const x = 10 + r() * 40;
          const len = 60 + r() * 70;
          const d = `M${f1(x)} ${f1(y)} q${f1(len / 4)} ${f1((r() - 0.5) * 18)} ${f1(len / 2)} ${f1((r() - 0.5) * 10)} t${f1(len / 2)} ${f1((r() - 0.5) * 12)}`;
          const col = ['#4f5a2c', '#6b5a30', '#3d4a2a', '#5d6a34'][i % 4];
          s += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(5 + r() * 2)}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(3 + r() * 2)}" stroke-linecap="round"/>`;
        }
        for (let i = 0; i < 4; i++) {
          const x = 20 + r() * 120;
          const y = 15 + r() * 50;
          s += `<path d="M${f1(x)} ${f1(y)} l-5 -6 a7 7 0 0 1 10 0Z" fill="#d8cdb0" ${T}/>`;
        }
        return svgF(160, 80, s, 1.4);
      },
    },
    ropyLava: {
      cat: 'nature', label: tr('Stricklava'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 471);
        let s = `<path d="${blob(v, 100, 75, 94, 66, 12, 0.3)}" fill="#3a3530" opacity=".3"/><path d="${blob(v + 1, 100, 75, 80, 54, 11, 0.3)}" fill="#46403a" opacity=".38"/>`;
        // Seilwülste: geschachtelte Bögen in Fließrichtung
        for (let k = 0; k < 4; k++) {
          const cx = 40 + k * 38 + (r() - 0.5) * 10;
          for (let j = 0; j < 4; j++) {
            const rr = 14 + j * 7;
            s += `<path d="M${f1(cx - rr * 0.3)} ${f1(75 - rr)} Q${f1(cx + rr * 0.9)} 75 ${f1(cx - rr * 0.3)} ${f1(75 + rr)}" fill="none" stroke="${j % 2 ? '#24201b' : '#625a50'}" stroke-width="${j % 2 ? 1.6 : 1.2}" opacity=".7"/>`;
          }
        }
        return svgF(200, 150, s, 1.6);
      },
    },

    // --- Unterreich ---------------------------------------------------------------------------------------------------
    giantMushroom: {
      // Riesenpilz von oben: gelappter Hut, am Rand (Schattenseite) die Lamellen, oben Licht und Schuppen
      cat: 'nature', label: tr('Riesenpilz'), size: 240, layer: 'top',
      make: (v, B, px) => giantCap(px || 240, v, CAPS[Math.floor(v / 6) % CAPS.length], false),
    },
    giantMushroomGlow: {
      cat: 'nature', label: tr('Leuchtender Riesenpilz'), size: 240, layer: 'top', light: { bright: 5, dim: 10, color: '#8ff0dc' },
      make: (v, B, px) => giantCap(px || 240, v, GLOWCAPS[Math.floor(v / 6) % GLOWCAPS.length], true),
    },
    ropeBridge: {
      // Seilbrücke längs der Bildbreite (4–12 Felder je Variante): Pfosten an beiden Enden, zwei Halteseile, Bretter
      // quer, einige fehlen oder hängen schief; die Brücke schwingt leicht durch
      cat: 'dungeon', label: tr('Seilbrücke'), h: 5,
      make: (v) => {
        const n = 4 + (v % 9);
        const W = n * C;
        const r = mulberry(v + 481);
        const sway = (x) => Math.sin((x / W) * Math.PI) * (3 + (v % 3) * 2);
        let planks = '';
        for (let x = 22; x < W - 22; x += 10.5 + r() * 2) {
          if (r() < 0.07 && x > 40 && x < W - 40) continue;
          const tilt = (r() - 0.5) * (r() < 0.12 ? 26 : 6);
          const col = [WD.top, WD.mid, WD.pale, WD.shade][Math.floor(r() * 4)];
          const y0 = 17 + r() * 2;
          const y1 = 53 - r() * 2;
          planks += `<g transform="rotate(${f1(tilt)} ${f1(x)} ${f1(35 + sway(x))})"><rect x="${f1(x - 4.2)}" y="${f1(y0 + sway(x))}" width="8.4" height="${f1(y1 - y0)}" rx="1.4" fill="${col}" ${T}/><path d="M${f1(x - 1.5)} ${f1(y0 + 3 + sway(x))} V${f1(y1 - 3 + sway(x))}" stroke="${WD.line}" stroke-width=".7" opacity=".55"/></g>`;
        }
        const ropeLine = (y) => {
          const pts = [];
          for (let x = 10; x <= W - 10; x += 14) pts.push([x, y + sway(x)]);
          pts.push([W - 10, y + sway(W - 10)]);
          return line(pts);
        };
        const rope = (y, w) => `<path d="${ropeLine(y)}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2.4)}" stroke-linecap="round"/><path d="${ropeLine(y)}" fill="none" stroke="#b5a37a" stroke-width="${f1(w)}" stroke-linecap="round" stroke-dasharray="4 1.6"/>`;
        let hang = '';
        for (let x = 30; x < W - 30; x += 42) hang += `M${f1(x)} ${f1(13 + sway(x))} V${f1(20 + sway(x))} M${f1(x)} ${f1(50 + sway(x))} V${f1(57 + sway(x))}`;
        const post = (x, y) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${WD.dark}" ${O}/><circle cx="${x}" cy="${y}" r="4.4" fill="${WD.pale}" stroke="${WD.line}" stroke-width=".9"/><path d="M${x - 7} ${y + 2} q7 4 14 0" fill="none" stroke="#b5a37a" stroke-width="1.6"/>`;
        return svg(W, 70, `<path d="${ropeLine(23)}" fill="none" stroke="#3a3024" stroke-width="1.4" opacity=".8"/><path d="${ropeLine(47)}" fill="none" stroke="#3a3024" stroke-width="1.4" opacity=".8"/>${planks}<path d="${hang}" stroke="#8a7a58" stroke-width="1.2"/>${rope(13, 2.6)}${rope(57, 2.6)}${post(9, 12)}${post(9, 58)}${post(W - 9, 12)}${post(W - 9, 58)}`, 1.2);
      },
    },
    rollingStone: {
      // Rollstein-Tor von oben: Rille im Boden über die Türbreite, daneben die Nische; der Stein (hochkant, von oben
      // als dicke Scheibe) steht offen in der Nische (v gerade) oder quer vor der Öffnung (v ungerade)
      cat: 'dungeon', label: tr('Rollstein'), h: 14,
      make: (v, B) => {
        const closed = v % 2 === 1;
        const x0 = closed ? 6 : 72;
        const rk = B.rock || { top: '#8a887a', side: '#5e5c52', line: '#24231e', cell: '#96947f' };
        const groove = `<rect x="2" y="12" width="136" height="20" rx="4" fill="#1e1913" ${T}/><path d="M6 15 H134" stroke="#000" stroke-width="3" opacity=".35"/><path d="M6 29 H134" stroke="${rk.top}" stroke-width="1.2" opacity=".5"/>`;
        const stone = `<rect x="${x0}" y="4" width="62" height="36" rx="16" fill="${rk.side}" ${O}/><rect x="${x0 + 4}" y="7" width="54" height="22" rx="11" fill="${rk.top}" stroke="${rk.line}" stroke-width="1"/><path d="M${x0 + 12} 10 Q${x0 + 31} 6 ${x0 + 50} 10" fill="none" stroke="#fff" stroke-width="1.4" opacity=".3"/><ellipse cx="${x0 + 31}" cy="22" rx="6" ry="5" fill="#2a241c" ${T}/><path d="M${x0 + 8} 33 H${x0 + 54}" stroke="${rk.line}" stroke-width="1" opacity=".6"/>`;
        return svg(140, 44, groove + stone, 1.2);
      },
    },
    rockFacade: {
      // In den Fels gehauener Wandpfeiler vor einer Raumfront (Bildoberseite = Wand): Pfeiler mit Kapitell, als Variante
      // ein Pfeiler mit Rune oder eine flache Nische mit Spinnenrelief
      cat: 'dungeon', label: tr('Felsfassade'), h: 6,
      make: (v, B) => {
        const rk = B.rock || { top: '#8a887a', side: '#5e5c52', line: '#24231e', cell: '#96947f' };
        const k = Math.floor(v / 2) % 3;
        let s = `<rect x="2" y="0" width="66" height="9" fill="${rk.side}" ${T}/>`;
        if (k === 0) {
          s += `<rect x="22" y="4" width="26" height="22" rx="2" fill="${rk.side}" ${O}/><rect x="25" y="5" width="20" height="16" fill="${rk.top}" stroke="${rk.line}" stroke-width="1"/><path d="M19 22 H51" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M28 8 V18 M35 8 V18 M42 8 V18" stroke="${rk.line}" stroke-width="1" opacity=".55"/>`;
        } else if (k === 1) {
          s += `<path d="M14 4 H56 L50 26 H20Z" fill="${rk.side}" ${O}/><path d="M18 6 H52 L48 21 H22Z" fill="${rk.top}" stroke="${rk.line}" stroke-width="1"/><path d="M35 9 V19 M31 12 L39 17 M39 12 L31 17" stroke="#5aa894" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>`;
        } else {
          s += `<path d="M10 4 H60 V22 Q35 30 10 22Z" fill="${rk.side}" ${O}/><path d="M15 6 H55 V19 Q35 25 15 19Z" fill="#2e2820" stroke="${rk.line}" stroke-width="1"/><ellipse cx="35" cy="13" rx="4" ry="3.4" fill="${rk.top}" ${T}/>${[-1, 1].map((sg) => `<path d="M35 13 l${sg * 9} -5 M35 13 l${sg * 10} 0 M35 13 l${sg * 9} 5" stroke="${rk.top}" stroke-width="1.3" stroke-linecap="round"/>`).join('')}`;
        }
        return svg(70, 30, s, 1);
      },
    },
    glowLichen: {
      // Leuchtflechte: türkisgrüne, krustige Flecken auf dem Fels mit schwachem Schein
      cat: 'nature', label: tr('Leuchtflechte'), h: 0, layer: 'rug', light: { bright: 0, dim: 10, color: '#7ff0c8' },
      make: (v) => {
        const r = mulberry(v + 491);
        const pal = [['#7ff0c8', '#2f8a72', '#d8fff0'], ['#a8f07a', '#5a9a3a', '#eaffd0'], ['#8ad8f8', '#3a7a9a', '#e0f6ff'], ['#c8a0f8', '#7050a8', '#f2e6ff']][v % 4];
        let s = `<radialGradient id="gl" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${pal[0]}" stop-opacity=".42"/><stop offset="1" stop-color="${pal[0]}" stop-opacity="0"/></radialGradient><ellipse cx="60" cy="45" rx="59" ry="44" fill="url(#gl)"/>`;
        for (let i = 0; i < 7; i++) {
          const x = 24 + r() * 72;
          const y = 18 + r() * 54;
          s += `<path d="${blob(v * 11 + i, x, y, 6 + r() * 12, 5 + r() * 8, 9, 0.5)}" fill="${pal[1]}" opacity=".85" stroke="${INK}" stroke-width=".7" stroke-opacity=".5"/>`;
          s += `<path d="${blob(v * 11 + i + 50, x - 1, y - 1, 3 + r() * 7, 3 + r() * 5, 8, 0.5)}" fill="${pal[0]}" opacity=".9"/>`;
        }
        for (let i = 0; i < 26; i++) s += `<circle cx="${f1(18 + r() * 84)}" cy="${f1(14 + r() * 62)}" r="${f1(0.7 + r() * 1.5)}" fill="${pal[2]}" opacity="${f1(0.5 + r() * 0.5)}"/>`;
        return svgF(120, 90, s, 1);
      },
    },
    fungusBeds: {
      // Pilzbeete: angehäufte Erde in einer Einfassung aus Steinen, drei Reihen kleiner Speisepilze
      cat: 'nature', label: tr('Pilzbeete'), h: 3,
      make: (v, B) => {
        const r = mulberry(v + 501);
        const rk = B.rock || { top: '#8a887a', side: '#5e5c52', line: '#24231e', cell: '#96947f' };
        const cap = [['#c9b48a', '#8a7450'], ['#b88a9a', '#7a5060'], ['#a8b8c0', '#607078']][v % 3];
        let s = `<rect x="6" y="6" width="128" height="198" rx="10" fill="#3a2e22" ${O}/>`;
        // Einfassung aus Feldsteinen rundum
        const edge = [];
        for (let x = 12; x <= 128; x += 13) edge.push([x, 11], [x, 199]);
        for (let y = 24; y <= 186; y += 13) edge.push([11, y], [129, y]);
        edge.forEach(([x, y], i) => (s += `<path d="${blob(v * 7 + i, x + (r() - 0.5) * 2, y + (r() - 0.5) * 2, 6 + r() * 2.5, 5 + r() * 2, 6, 0.4)}" fill="${r() < 0.5 ? rk.top : rk.side}" ${T}/>`));
        for (const cx of [38, 70, 102]) {
          s += `<path d="M${cx} 22 V188" stroke="#4e3e2c" stroke-width="20" stroke-linecap="round"/><path d="M${cx - 6} 24 V186" stroke="#5e4a34" stroke-width="3" opacity=".7"/>`;
          for (let y = 28; y < 184; y += 9 + r() * 6) {
            const x = cx + (r() - 0.5) * 9;
            const rr = 3 + r() * 3;
            s += `<circle cx="${f1(x + 1)}" cy="${f1(y + 1.4)}" r="${f1(rr)}" fill="#000" opacity=".3"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${cap[1]}" stroke="${INK}" stroke-width=".8"/><circle cx="${f1(x - rr * 0.25)}" cy="${f1(y - rr * 0.25)}" r="${f1(rr * 0.6)}" fill="${cap[0]}"/>`;
          }
        }
        return svg(140, 210, s, 1.4);
      },
    },
    pulleyLift: {
      // Seilaufzug über einer Felskante (Bildoberseite = fester Boden): Winde mit Kurbel, Balken mit Seilrad, die
      // Plattform hängt unten über dem Abgrund
      cat: 'dungeon', label: tr('Seilaufzug'), h: 22,
      make: (v) => {
        const r = mulberry(v + 511);
        let plat = '';
        for (let x = 40; x < 100; x += 10) plat += `<rect x="${x}" y="86" width="9" height="40" rx="1" fill="${[WD.top, WD.mid, WD.pale][Math.floor(r() * 3)]}" ${T}/>`;
        return svg(140, 140, `<rect x="30" y="80" width="80" height="54" rx="3" fill="#120f0b" opacity=".75"/>${plat}<rect x="38" y="84" width="64" height="44" rx="2" fill="none" stroke="${INK}" stroke-width="2"/>
          <path d="M44 86 L70 52 M96 86 L70 52 M44 126 L70 52 M96 126 L70 52" stroke="#b5a37a" stroke-width="1.6"/>
          <rect x="14" y="44" width="112" height="14" rx="3" fill="${WD.mid}" ${O}/>${grain(16, 46, 108, 10, v + 3)}
          <rect x="8" y="38" width="16" height="26" rx="3" fill="${WD.dark}" ${O}/><rect x="116" y="38" width="16" height="26" rx="3" fill="${WD.dark}" ${O}/>
          <circle cx="70" cy="51" r="15" fill="${WD.pale}" ${O}/><circle cx="70" cy="51" r="4" fill="${WD.dark}" ${T}/>${[0, 1, 2, 3].map((k) => `<path d="M${f1(70 + Math.cos(k * 0.785) * 13)} ${f1(51 + Math.sin(k * 0.785) * 13)} L${f1(70 - Math.cos(k * 0.785) * 13)} ${f1(51 - Math.sin(k * 0.785) * 13)}" stroke="${WD.line}" stroke-width="1.6"/>`).join('')}
          <rect x="44" y="8" width="52" height="18" rx="8" fill="${WD.mid}" ${O}/><path d="M48 12 H92 M48 17 H92 M48 22 H92" stroke="#b5a37a" stroke-width="1.6"/><path d="M96 17 H110 V30" fill="none" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/><path d="M96 17 H110 V30" fill="none" stroke="#8a897e" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M70 26 V38" stroke="#b5a37a" stroke-width="2.4"/>`, 1.4);
      },
    },
    sporeCloud: {
      // Sporenwolke: gelbgrüner Dunst über dem Boden, darin schwebende Sporen
      cat: 'nature', label: tr('Sporenwolke'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 521);
        let s = '';
        for (let i = 0; i < 6; i++) {
          const x = 60 + r() * 90;
          const y = 60 + r() * 90;
          const rr = 45 + r() * 40;
          s += `<radialGradient id="sc${i}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${i % 2 ? '#c8d86a' : '#a8c85a'}" stop-opacity=".42"/><stop offset="1" stop-color="#a8c85a" stop-opacity="0"/></radialGradient><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="url(#sc${i})"/>`;
        }
        for (let i = 0; i < 60; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r()) * 90;
          s += `<circle cx="${f1(105 + Math.cos(a) * d)}" cy="${f1(105 + Math.sin(a) * d)}" r="${f1(0.8 + r() * 1.8)}" fill="${r() < 0.5 ? '#e8f0a0' : '#b8c870'}" opacity="${f1(0.4 + r() * 0.5)}"/>`;
        }
        return svgF(210, 210, s, 0);
      },
    },
    voidShade: {
      // Tiefe eines Abgrunds: schwarzer, weich auslaufender Fleck; längs der Schlucht aneinandergereiht verschmelzen
      // die Flecken zu bodenloser Dunkelheit (v ungerade: schwächer, für eine Schlucht mit Fluss am Grund)
      cat: 'dungeon', label: tr('Tiefe des Abgrunds'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 531);
        const a = v % 2 ? 0.55 : 0.92;
        let s = `<radialGradient id="vd" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#050404" stop-opacity="${a}"/><stop offset=".55" stop-color="#0a0807" stop-opacity="${f1(a * 0.8)}"/><stop offset="1" stop-color="#14100c" stop-opacity="0"/></radialGradient>`;
        s += `<ellipse cx="${f1(70 + (r() - 0.5) * 6)}" cy="${f1(70 + (r() - 0.5) * 6)}" rx="68" ry="${f1(60 + r() * 8)}" fill="url(#vd)"/>`;
        return svgF(140, 140, s, 0);
      },
    },
    glowWater: {
      // Leuchtendes Wasser: blaugrüner Schein im See, Schlieren und Funken leuchtender Kleinstlebewesen
      cat: 'nature', label: tr('Leuchtwasser'), h: 0, layer: 'rug', light: { bright: 5, dim: 15, color: '#7fe8f0' },
      make: (v) => {
        const r = mulberry(v + 541);
        const c = ['#7fe8f0', '#8ff0c0', '#a8b8ff', '#7fd8ff'][v % 4];
        let s = `<radialGradient id="gw" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${c}" stop-opacity=".5"/><stop offset=".6" stop-color="${c}" stop-opacity=".18"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><ellipse cx="90" cy="70" rx="88" ry="68" fill="url(#gw)"/>`;
        let swirl = '';
        for (let i = 0; i < 6; i++) {
          const x = 40 + r() * 100;
          const y = 30 + r() * 80;
          const L = 16 + r() * 26;
          swirl += `M${f1(x)} ${f1(y)} q${f1(L / 2)} ${f1(-6 - r() * 6)} ${f1(L)} ${f1((r() - 0.5) * 6)} t${f1(L * 0.8)} ${f1((r() - 0.5) * 8)}`;
        }
        s += `<path d="${swirl}" fill="none" stroke="#e8ffff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>`;
        for (let i = 0; i < 40; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r());
          s += `<circle cx="${f1(90 + Math.cos(a) * d * 76)}" cy="${f1(70 + Math.sin(a) * d * 58)}" r="${f1(0.7 + r() * 1.4)}" fill="#f0ffff" opacity="${f1(0.45 + r() * 0.5)}"/>`;
        }
        return svgF(180, 140, s, 0);
      },
    },
  };

  /**
   * Hut eines Riesenpilzes in Größe d: gelappter Umriss, Lamellen am Rand der Schattenseite (rechts unten), Licht von
   * links oben, Schuppen und ein Buckel in der Mitte; leuchtende Pilze haben einen Schein und leuchtende Flecken.
   */
  function giantCap(d, v, pal, glow) {
    const r = mulberry(v * 13 + 551);
    const c = d / 2;
    const R0 = d * (glow ? 0.4 : 0.45);
    const lobes = 5 + Math.floor(r() * 4);
    const ph = r() * 6.283;
    const ring = (k, jit, ox = 0, oy = 0) => smoothPath(Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * 6.283;
      const q = k * (1 + 0.06 * Math.sin(lobes * a + ph) + 0.035 * Math.sin(2 * lobes * a + ph * 2) + (r() - 0.5) * jit);
      return [c + ox + Math.cos(a) * R0 * q, c + oy + Math.sin(a) * R0 * q];
    }));
    const cap = ring(1, 0.03);
    // Lamellen: feine Strahlen im Randring, nur auf der Schattenseite sichtbar
    let gills = '';
    for (let i = 0, n = 70; i < n; i++) {
      const a = (i / n) * 6.283;
      const dot = Math.cos(a) * 0.62 + Math.sin(a) * 0.78;
      if (dot < -0.1) continue;
      gills += `M${f1(c + Math.cos(a) * R0 * 0.84)} ${f1(c + Math.sin(a) * R0 * 0.84)} L${f1(c + Math.cos(a) * R0 * 1.02)} ${f1(c + Math.sin(a) * R0 * 1.02)}`;
    }
    let scales = '';
    for (let i = 0, n = 8 + Math.floor(r() * 7); i < n; i++) {
      const a = r() * 6.283;
      const k = 0.2 + r() * 0.5;
      const x = c - R0 * 0.08 + Math.cos(a) * R0 * k;
      const y = c - R0 * 0.1 + Math.sin(a) * R0 * k;
      const s0 = d * (0.018 + r() * 0.03);
      scales += glow
        ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s0 * 1.6)}" fill="${pal[4]}" opacity=".35"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s0)}" fill="${pal[4]}"/>`
        : `<path d="${smoothPath(Array.from({ length: 6 }, (_, j) => [x + Math.cos(j * 1.047) * s0 * (0.7 + r() * 0.6), y + Math.sin(j * 1.047) * s0 * (0.6 + r() * 0.5)]))}" fill="${pal[3]}" stroke="${pal[0]}" stroke-width=".8" stroke-opacity=".5"/>`;
    }
    const halo = glow ? `<radialGradient id="gh" cx="50%" cy="50%" r="50%"><stop offset=".6" stop-color="${pal[4]}" stop-opacity=".45"/><stop offset="1" stop-color="${pal[4]}" stop-opacity="0"/></radialGradient><circle cx="${c}" cy="${c}" r="${f1(d * 0.5)}" fill="url(#gh)"/>` : '';
    const rim = glow ? `<path d="${gills}" stroke="${pal[4]}" stroke-width="1.3" opacity=".8"/>` : `<path d="${gills}" stroke="${pal[0]}" stroke-width="1" opacity=".55"/>`;
    return svg(d, d, `${halo}<clipPath id="gc"><path d="${cap}"/></clipPath><path d="${cap}" fill="${pal[1]}"/><g clip-path="url(#gc)"><path d="${ring(0.86, 0.04, d * 0.01, d * 0.012)}" fill="${pal[0]}" opacity=".45"/>${rim}<path d="${ring(0.8, 0.05, -d * 0.025, -d * 0.03)}" fill="${pal[2]}"/><path d="${ring(0.5, 0.1, -d * 0.06, -d * 0.07)}" fill="${pal[3]}" opacity=".75"/><path d="${ring(0.62, 0.02, -d * 0.02, -d * 0.025)}" fill="none" stroke="${pal[0]}" stroke-width="1" opacity=".3"/>${scales}<circle cx="${f1(c - R0 * 0.06)}" cy="${f1(c - R0 * 0.08)}" r="${f1(R0 * 0.13)}" fill="${pal[2]}" stroke="${pal[0]}" stroke-width="1" stroke-opacity=".5"/><circle cx="${f1(c - R0 * 0.1)}" cy="${f1(c - R0 * 0.12)}" r="${f1(R0 * 0.06)}" fill="${pal[3]}"/></g><path d="${cap}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`, 0);
  }

  /** Konvexe Hülle (Monotone Chain). */
  function convex(pts) {
    const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [];
    for (const q of p) {
      while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
      lo.push(q);
    }
    const up = [];
    for (const q of p.reverse()) {
      while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
      up.push(q);
    }
    return [...lo.slice(0, -1), ...up.slice(0, -1)];
  }
}
