// Kartenbauer: Gegenstände für den Generator „outdoor“ (gen/outdoor.js) im Stil des Katalogs – siehe mb-assets5.js als Vorbild
// (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben). Neue Kennungen bitte mit eindeutigem Namen.
// Hier: umgestürzter Baum mit Wurzelteller, Holzstoß, Rundzelt, Unterstand, Pferd und Pferdeleine, umgestürzter Wagen,
// Wagenrad, Bohlenweg, Furt, Geröllhalde, Steinmann, Opfergaben, Röhricht, Unterholz, hohes Gras, Wasserfall,
// Stammbarrikade, Senkloch, kalte Feuerstelle, Irrlichter, Pfeile im Boden, Hochsitz, Pilze.
import { tr } from '../i18n.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function outdoorGenAssets(h) {
  const { svg, svgF, O, T, WD, grain, smoothPath, f1, INK, mulberry } = h;
  const hex = (c) => (c.startsWith('#') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).slice(0, 3).map(Number));
  /** Farbe zwischen a und b (t = 0 … 1). */
  const mixc = (a, b, t) => `rgb(${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t)).join(',')})`;
  const P = (x, y) => `${f1(x)} ${f1(y)}`;
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  /** Linie mit dunkler Kontur (Ast, Seil, Stange). */
  const rod = (d, w, col, o = 1.3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  /** Äste oder Wurzeln: verjüngen sich in Stücken und gabeln sich; liefert [Kontur, Holz] als Pfadbündel. */
  const limbs = (r, x, y, a, len, w, depth, bend = 0.6) => {
    let dark = '';
    let wood = '';
    const go = (x1, y1, a1, l1, w1, d1) => {
      for (let i = 0; i < 3; i++) {
        const step = (l1 / 3) * (0.8 + r() * 0.4);
        a1 += (r() - 0.5) * bend;
        const nx = x1 + Math.cos(a1) * step;
        const ny = y1 + Math.sin(a1) * step;
        const ww = Math.max(0.9, w1 * (1 - i * 0.3));
        dark += `<path d="M${P(x1, y1)} L${P(nx, ny)}" stroke-width="${f1(ww + 2.2)}"/>`;
        wood += `<path d="M${P(x1, y1)} L${P(nx, ny)}" stroke-width="${f1(ww)}"/>`;
        x1 = nx;
        y1 = ny;
        if (d1 && i > 0 && r() < 0.7) go(x1, y1, a1 + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.6), l1 * (0.35 + r() * 0.25), ww * 0.65, d1 - 1);
      }
      return [x1, y1];
    };
    const tip = go(x, y, a, len, w, depth);
    return { dark, wood, tip };
  };
  const BARK = ['#6e5a40', '#665238', '#735e44'];
  const CANVAS = ['#c9bc94', '#b9ac88', '#a99f86', '#bdb08e'];
  const COATS = [['#7a5236', '#3a2a1e'], ['#8c5a34', '#5a3a22'], ['#9a958a', '#5c5850'], ['#3e3632', '#1e1a18'], ['#a8875a', '#5e4a30'], ['#d9d3c2', '#8a867a']];

  return {
    // --- Natur ----------------------------------------------------------------------------------------------------------
    fallenTree: {
      // Windwurf von oben: Grube, aufgestellter Wurzelteller mit Erde und Wurzeln, Stamm mit Rinde und Aststümpfen,
      // am anderen Ende die zerbrochene Krone (mit welkem Laub oder kahl). Bildrechts = Fallrichtung.
      cat: 'nature', label: tr('Umgestürzter Baum'), h: 10, tags: 'baum stamm windwurf wurzel fallen tree log roots',
      make: (v, B) => {
        const r = mulberry(v + 211);
        const bark = BARK[v % 3];
        const pal = B.trees[v % B.trees.length];
        const leafy = v % 3 !== 2;
        // Grube links hinter dem Teller
        let s = `<path d="${blob(v + 3, 40, 85, 32, 58, 10, 0.25)}" fill="#3e3222" stroke="${INK}" stroke-width="1.6" stroke-opacity=".7"/><path d="${blob(v + 4, 46, 88, 20, 42, 8, 0.3)}" fill="#2a2218" opacity=".75"/>`;
        // Krone: Äste nach rechts gefächert, an den Spitzen welkes oder grünes Laub
        let cd = '';
        let cw = '';
        let leaves = '';
        const tips = [];
        for (let i = 0; i < 9; i++) {
          const a = -1.25 + (i / 8) * 2.5 + (r() - 0.5) * 0.25;
          const L = limbs(r, 330, 85 + (r() - 0.5) * 12, a, 60 + r() * 50, 8 + r() * 3, 2, 0.45);
          cd += L.dark;
          cw += L.wood;
          tips.push(L.tip);
        }
        if (leafy) {
          for (const [tx, ty] of tips) {
            for (let k = 0; k < 4; k++) {
              const x = tx + (r() - 0.6) * 34;
              const y = ty + (r() - 0.5) * 28;
              const seed = Math.floor(r() * 1e5);
              const c = v % 3 === 0 ? ['#7d6a3a', '#8a7440', '#6a6a38', '#94784a'][k] : pal[1 + (k % 3)];
              leaves += `<path d="${blob(seed, x, y, 11 + r() * 8, 9 + r() * 6, 8, 0.45)}" fill="${c}" stroke="${v % 3 === 0 ? INK : pal[0]}" stroke-width="1.1"/>`;
            }
          }
        }
        s += `<g fill="none" stroke="${INK}" stroke-linecap="round">${cd}</g><g fill="none" stroke="${mixc(bark, '#9a8462', 0.35)}" stroke-linecap="round">${cw}</g>${leaves}`;
        // Stamm: verjüngt, mit hellem Streifen oben und Schatten unten
        const trunk = 'M96 60 C180 63 260 68 338 73 Q350 85 338 97 C260 101 180 106 96 110Z';
        s += `<path d="${trunk}" fill="${bark}" ${O}/><path d="M102 66 C180 69 260 73 332 77 L332 82 C260 79 180 77 102 76Z" fill="#fff" opacity=".17"/><path d="M102 100 C180 97 260 93 332 90 L334 94 C260 98 180 102 102 106Z" fill="#000" opacity=".24"/>`;
        let lines = '';
        for (let i = 0; i < 12; i++) {
          const y0 = 70 + r() * 32;
          const x0 = 110 + r() * 180;
          lines += `M${P(x0, y0)} q${f1(18 + r() * 20)} ${f1((r() - 0.5) * 2)} ${f1(36 + r() * 34)} ${f1((r() - 0.5) * 3)}`;
        }
        s += `<path d="${lines}" fill="none" stroke="#3e3224" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>`;
        for (let i = 0; i < 3; i++) {
          const x = 160 + i * 58 + r() * 20;
          const up = r() < 0.5;
          s += rod(`M${P(x, up ? 66 : 102)} l${f1(12 + r() * 8)} ${f1((up ? -1 : 1) * (12 + r() * 8))}`, 5, mixc(bark, '#9a8462', 0.3));
        }
        // Wurzelteller: Erdwand mit Wurzeln ringsum, Steine darin
        let rd = '';
        let rw = '';
        for (let i = 0; i < 14; i++) {
          const a = Math.PI * 0.35 + (i / 13) * Math.PI * 1.3 + (r() - 0.5) * 0.3;
          const L = limbs(r, 82, 85, a, 34 + r() * 34, 5 + r() * 3, 1, 0.8);
          rd += L.dark;
          rw += L.wood;
        }
        s += `<g fill="none" stroke="${INK}" stroke-linecap="round">${rd}</g><g fill="none" stroke="#7a6446" stroke-linecap="round">${rw}</g>`;
        s += `<path d="${blob(v + 7, 86, 85, 30, 70, 12, 0.22)}" fill="#5e4a32" ${O}/><path d="${blob(v + 8, 80, 78, 18, 52, 9, 0.25)}" fill="#7a6340" opacity=".85"/>`;
        for (let i = 0; i < 6; i++) s += `<path d="${blob(Math.floor(r() * 1e5), 82 + (r() - 0.5) * 26, 34 + r() * 100, 4 + r() * 5, 3 + r() * 4, 6, 0.4)}" fill="${['#9a9580', '#86826e', '#aaa690'][i % 3]}" stroke="${INK}" stroke-width="1.1"/>`;
        let fine = '';
        for (let i = 0; i < 10; i++) fine += `M${P(72 + r() * 24, 30 + r() * 110)} q${f1((r() - 0.5) * 12)} ${f1((r() - 0.5) * 8)} ${f1((r() - 0.5) * 16)} ${f1((r() - 0.5) * 12)}`;
        s += `<path d="${fine}" fill="none" stroke="#3a2e1e" stroke-width="1.3" stroke-linecap="round" opacity=".7"/>`;
        return svg(460, 170, s, 2);
      },
    },
    reedBed: {
      // Röhricht: mehrere Horste aus langen, schmalen Blättern, dazwischen braune Rohrkolben, darunter feuchter Grund
      cat: 'nature', label: tr('Röhricht'), h: 5, tags: 'schilf röhricht rohrkolben reeds cattail',
      make: (v) => {
        const r = mulberry(v + 223);
        let s = `<path d="${blob(v, 95, 70, 86, 60, 11, 0.3)}" fill="#2e3a24" opacity=".3"/>`;
        let cats = '';
        const greens = ['#667a3e', '#81934b', '#4f6332', '#738a44'];
        for (let c = 0; c < 8; c++) {
          const cx = 34 + r() * 122;
          const cy = 28 + r() * 84;
          const n = 12 + Math.floor(r() * 7);
          for (let i = 0; i < n; i++) {
            const a = (i / n) * 6.283 + r() * 0.5;
            const len = 22 + r() * 24;
            const w = 3.3;
            const bx = cx + Math.cos(a) * len;
            const by = cy + Math.sin(a) * len;
            const mx = cx + Math.cos(a + 0.2) * len * 0.55;
            const my = cy + Math.sin(a + 0.2) * len * 0.55;
            s += `<path d="M${P(cx - Math.sin(a) * w, cy + Math.cos(a) * w)} Q${P(mx, my)} ${P(bx, by)} Q${P(mx - Math.sin(a) * 2, my + Math.cos(a) * 2)} ${P(cx + Math.sin(a) * w, cy - Math.cos(a) * w)}Z" fill="${greens[(i + c) % 4]}" stroke="#2e3a1c" stroke-width=".8" stroke-linejoin="round"/>`;
            if (r() < 0.1) {
              const tx = cx + Math.cos(a) * len * 0.7;
              const ty = cy + Math.sin(a) * len * 0.7;
              cats += `<ellipse cx="${f1(tx)}" cy="${f1(ty)}" rx="2.8" ry="6.5" transform="rotate(${f1((a * 180) / Math.PI + 90)} ${f1(tx)} ${f1(ty)})" fill="#6b4a2e" stroke="${INK}" stroke-width="1"/><circle cx="${f1(tx - 0.8)}" cy="${f1(ty - 0.8)}" r="1.2" fill="#9a7450"/>`;
            }
          }
          s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="2.6" fill="#2e3a1c"/>`;
        }
        return svgF(190, 140, s + cats, 0.8);
      },
    },
    undergrowth: {
      // Unterholz: dichter, niedriger Teppich aus Blattbüscheln, Farnwedeln und Zweigen in den Baumfarben der Umgebung
      cat: 'nature', label: tr('Unterholz'), h: 5, tags: 'unterholz gestrüpp gebüsch undergrowth brush shrubs',
      make: (v, B) => {
        const r = mulberry(v + 227);
        const pal = B.trees[v % B.trees.length];
        let s = `<path d="${blob(v + 2, 85, 70, 78, 60, 12, 0.35)}" fill="${pal[0]}" opacity=".35"/>`;
        // Zweige
        let tw = '';
        for (let i = 0; i < 8; i++) tw += `M${P(30 + r() * 110, 25 + r() * 90)} l${f1((r() - 0.5) * 30)} ${f1((r() - 0.5) * 30)}`;
        s += `<path d="${tw}" stroke="#4a3a26" stroke-width="1.6" stroke-linecap="round" fill="none"/>`;
        // Blattbüschel von hinten (dunkel) nach vorn (hell)
        const tufts = [];
        for (let i = 0; i < 34; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r());
          tufts.push([85 + Math.cos(a) * d * 64, 70 + Math.sin(a) * d * 50, 8 + r() * 8]);
        }
        tufts.sort((p, q) => p[1] + p[0] * 0.3 - (q[1] + q[0] * 0.3)).reverse();
        // Blattbüschel: gezackter Umriss (Blätter), helle Seite oben links
        const leafy = (x, y, rr) => {
          const n = 9 + Math.floor(r() * 4);
          const a0 = r() * 6.283;
          const pts = [];
          for (let k = 0; k < n * 2; k++) {
            const a = a0 + (k / (n * 2)) * 6.283;
            const q = k % 2 ? 0.62 + r() * 0.12 : 0.95 + r() * 0.15;
            pts.push([x + Math.cos(a) * rr * q, y + Math.sin(a) * rr * q * 0.9]);
          }
          return smoothPath(pts);
        };
        tufts.forEach(([x, y, rr], i) => {
          s += `<path d="${leafy(x, y, rr)}" fill="${pal[1 + (i % 3)]}" stroke="${pal[0]}" stroke-width="1.2" stroke-linejoin="round"/><path d="${leafy(x - rr * 0.22, y - rr * 0.25, rr * 0.45)}" fill="${pal[3]}" opacity=".5"/><path d="M${P(x - rr * 0.4, y + rr * 0.1)} L${P(x + rr * 0.3, y - rr * 0.2)}" stroke="${pal[0]}" stroke-width=".9" opacity=".5"/>`;
        });
        // ein paar Farnwedel obenauf
        for (let i = 0; i < 4; i++) {
          const x = 30 + r() * 110;
          const y = 25 + r() * 90;
          const a = r() * 6.283;
          const L = 16 + r() * 10;
          s += `<path d="M${P(x, y)} Q${P(x + Math.cos(a + 0.4) * L * 0.6, y + Math.sin(a + 0.4) * L * 0.6)} ${P(x + Math.cos(a) * L, y + Math.sin(a) * L)} Q${P(x + Math.cos(a - 0.4) * L * 0.6, y + Math.sin(a - 0.4) * L * 0.6)} ${P(x, y)}Z" fill="${pal[2]}" stroke="${pal[0]}" stroke-width="1"/>`;
        }
        return svg(170, 140, s, 1.4);
      },
    },
    tallGrass: {
      // Hohes Gras: zwei, drei Büschel langer Halme, dunkler als die Wiese, mit hellen Spitzen und ein paar Rispen
      cat: 'nature', label: tr('Hohes Gras'), h: 2, tags: 'gras halme büschel grass tuft',
      make: (v, B) => {
        const r = mulberry(v + 229);
        const dry = B.ground[0].startsWith('#d') || B.ground[0].startsWith('#c4');
        const base = mixc(B.ground[0], '#1e2a10', dry ? 0.35 : 0.55);
        const mid = mixc(B.ground[1], '#2a3a14', 0.38);
        const tip = mixc(B.ground[3], '#fff8d0', 0.3);
        let s = '';
        const n = 2 + (v % 2);
        for (let c = 0; c < n; c++) {
          const cx = 28 + r() * 34;
          const cy = 40 + r() * 20;
          s += `<ellipse cx="${f1(cx)}" cy="${f1(cy + 2)}" rx="12" ry="7" fill="#1e2a10" opacity=".18"/>`;
          const m = 16 + Math.floor(r() * 8);
          for (let i = 0; i < m; i++) {
            const a = -Math.PI / 2 + (r() - 0.5) * 2.8 + (i % 2 ? 0.3 : -0.3);
            const L = 22 + r() * 18;
            const ex = cx + Math.cos(a) * L;
            const ey = cy + Math.sin(a) * L * 0.8;
            const qx = cx + Math.cos(a + (r() - 0.5)) * L * 0.6;
            const qy = cy + Math.sin(a) * L * 0.45;
            const col = i % 3 === 0 ? base : i % 3 === 1 ? mid : tip;
            const sx = cx + (r() - 0.5) * 7;
            const sy = cy + (r() - 0.5) * 3;
            s += `<path d="M${P(sx, sy)} Q${P(qx, qy)} ${P(ex, ey)}" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round" opacity=".4"/><path d="M${P(sx, sy)} Q${P(qx, qy)} ${P(ex, ey)}" fill="none" stroke="${col}" stroke-width="${f1(1.8 + r() * 0.9)}" stroke-linecap="round"/>`;
            if (r() < 0.15) s += `<ellipse cx="${f1(ex)}" cy="${f1(ey)}" rx="1.8" ry="3.4" transform="rotate(${f1((a * 180) / Math.PI + 90)} ${f1(ex)} ${f1(ey)})" fill="${mixc(tip, '#c9a866', 0.5)}"/>`;
          }
        }
        return svgF(90, 80, s, 0.6);
      },
    },
    scree: {
      // Geröllhalde: kantige Steine in einem Fächer, viele kleine, ein paar größere, dazwischen Grus
      cat: 'nature', label: tr('Geröllhalde'), h: 0, layer: 'rug', tags: 'geröll schotter steine scree rubble gravel',
      make: (v, B) => {
        const r = mulberry(v + 233);
        let s = `<path d="${blob(v + 1, 110, 85, 100, 74, 12, 0.3)}" fill="${B.rock.side}" opacity=".4"/><path d="${blob(v + 2, 106, 80, 70, 50, 10, 0.3)}" fill="${B.rock.top}" opacity=".25"/>`;
        for (let i = 0; i < 160; i++) s += `<circle cx="${f1(15 + r() * 190)}" cy="${f1(15 + r() * 140)}" r="${f1(0.8 + r() * 1.4)}" fill="${mixc(B.rock.side, B.rock.line, r() * 0.6)}" opacity=".6"/>`;
        const stones = [];
        for (let i = 0; i < 64; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r());
          const big = r() < 0.16;
          stones.push([110 + Math.cos(a) * d * 92, 85 + Math.sin(a) * d * 64, big ? 10 + r() * 7 : 4 + r() * 5]);
        }
        stones.sort((p, q) => p[1] - q[1]);
        for (const [x, y, sz] of stones) {
          const n = 5 + Math.floor(r() * 2);
          const a0 = r() * 6.283;
          const pts = Array.from({ length: n }, (_, k) => {
            const a = a0 + (k / n) * 6.283 + (r() - 0.5) * 0.5;
            const rr = sz * (0.65 + r() * 0.45);
            return `${f1(x + Math.cos(a) * rr)},${f1(y + Math.sin(a) * rr * 0.8)}`;
          });
          s += `<polygon points="${pts.join(' ')}" fill="${mixc(B.rock.side, B.rock.top, 0.3 + r() * 0.7)}" stroke="${INK}" stroke-width="${sz > 8 ? 1.5 : 1.1}" stroke-linejoin="round"/>`;
          if (sz > 7) s += `<path d="M${P(x - sz * 0.4, y - sz * 0.2)} L${P(x + sz * 0.1, y - sz * 0.45)}" stroke="${B.rock.cell}" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>`;
        }
        return svg(220, 170, s, 1.4);
      },
    },
    sinkhole: {
      // Senkloch: ein Kreis aus nassem Schlamm um ein glänzend schwarzes Loch, Blasen, versinkende Zweige
      cat: 'nature', label: tr('Senkloch'), h: 0, layer: 'rug', tags: 'sumpf senkloch moor schlamm sinkhole bog mud',
      make: (v) => {
        const r = mulberry(v + 239);
        let s = `<path d="${blob(v, 75, 65, 70, 58, 11, 0.24)}" fill="#4a3e2a" stroke="${INK}" stroke-width="1.6" stroke-opacity=".6"/><path d="${blob(v + 1, 73, 62, 58, 46, 10, 0.24)}" fill="#3a3122"/><path d="${blob(v + 2, 76, 66, 40, 31, 9, 0.22)}" fill="#1f1a12" stroke="${INK}" stroke-width="1.4"/>`;
        for (const [k, o] of [[0.75, 0.25], [0.5, 0.18], [0.28, 0.14]]) s += `<path d="${blob(v + 2, 76, 66, 40 * k, 31 * k, 9, 0.22)}" fill="none" stroke="#8a7a5a" stroke-width="1.2" opacity="${o}"/>`;
        for (let i = 0; i < 6; i++) {
          const x = 52 + r() * 48;
          const y = 46 + r() * 38;
          const rr = 1.6 + r() * 2.8;
          s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="#2e271b" stroke="#8a7a5a" stroke-width=".8"/><circle cx="${f1(x - rr * 0.35)}" cy="${f1(y - rr * 0.35)}" r="${f1(rr * 0.3)}" fill="#c9c0a0" opacity=".7"/>`;
        }
        s += rod(`M${P(30 + r() * 20, 40 + r() * 20)} l${f1(26 + r() * 10)} ${f1(10 + r() * 8)}`, 2.6, '#5a4a32', 1);
        s += `<path d="M100 92 q6 -4 12 0 M40 80 q5 3 10 0" fill="none" stroke="#6a5a3e" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>`;
        return svgF(150, 130, s, 1.6);
      },
    },
    mushrooms: {
      cat: 'nature', label: tr('Pilze'), h: 2, tags: 'pilze pilz schwamm mushrooms fungi',
      make: (v) => {
        const r = mulberry(v + 241);
        const [cap, dot] = [['#9a6a3e', '#d9c9a0'], ['#a8483a', '#f2ead2'], ['#c9b48a', '#8a6a44'], ['#7a5a4a', '#d6c6a6']][v % 4];
        let s = '';
        const n = 5 + Math.floor(r() * 4);
        const pts = [];
        for (let i = 0; i < n; i++) pts.push([16 + r() * 48, 14 + r() * 42, 6 + r() * 6]);
        pts.sort((a, b) => a[1] - b[1]);
        for (const [x, y, sz] of pts) {
          s += `<ellipse cx="${f1(x + 1.4)}" cy="${f1(y + 2)}" rx="${f1(sz)}" ry="${f1(sz * 0.85)}" fill="#000" opacity=".22"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(sz)}" fill="${cap}" stroke="${INK}" stroke-width="1.2"/><path d="M${P(x - sz * 0.6, y - sz * 0.1)} A${f1(sz * 0.7)} ${f1(sz * 0.7)} 0 0 1 ${P(x + sz * 0.2, y - sz * 0.65)}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".3"/>`;
          if (sz > 7) s += `<circle cx="${f1(x + sz * 0.25)}" cy="${f1(y + sz * 0.1)}" r="${f1(sz * 0.16)}" fill="${dot}"/><circle cx="${f1(x - sz * 0.3)}" cy="${f1(y + sz * 0.3)}" r="${f1(sz * 0.12)}" fill="${dot}"/>`;
        }
        return svg(80, 70, s, 1);
      },
    },
    fordShallows: {
      // Furt: helle Kiesbank unter flachem Wasser, Steine schimmern durch, quer zur Strömung kleine Wellen und Schaum.
      // Liegt über dem Fluss (Bildbreite längs des Flusses, Höhe quer).
      cat: 'nature', label: tr('Furt'), h: 0, layer: 'rug', tags: 'furt flach fluss kies ford shallows river',
      make: (v, B) => {
        const r = mulberry(v + 251);
        let s = `<radialGradient id="fg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${B.sand}" stop-opacity=".62"/><stop offset=".7" stop-color="${B.sand}" stop-opacity=".42"/><stop offset="1" stop-color="${B.sand}" stop-opacity="0"/></radialGradient><path d="${blob(v, 120, 100, 112, 96, 12, 0.18)}" fill="url(#fg)"/>`;
        for (let i = 0; i < 70; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r()) * 0.85;
          const x = 120 + Math.cos(a) * d * 105;
          const y = 100 + Math.sin(a) * d * 88;
          const sz = 2 + r() * 5;
          s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(sz)}" ry="${f1(sz * 0.72)}" transform="rotate(${Math.floor(r() * 180)} ${f1(x)} ${f1(y)})" fill="${mixc(B.rock.side, B.rock.top, r())}" stroke="${B.rock.line}" stroke-width=".7" opacity="${f1(0.45 + (1 - d) * 0.45)}"/>`;
        }
        // Wellen quer zur Strömung (Strömung längs der Bildbreite)
        let wv = '';
        for (let i = 0; i < 9; i++) {
          const x = 30 + i * 22 + (r() - 0.5) * 10;
          const y0 = 30 + r() * 30;
          const y1 = 140 + r() * 30;
          wv += `M${P(x, y0)} Q${P(x + 6, (y0 + y1) / 2 - 20)} ${P(x - 2, (y0 + y1) / 2)} T${P(x + 3, y1)}`;
        }
        s += `<path d="${wv}" fill="none" stroke="${B.foam}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="14 9" opacity=".75"/>`;
        for (let i = 0; i < 16; i++) s += `<path d="M${P(40 + r() * 160, 30 + r() * 140)} l${f1(6 + r() * 8)} ${f1((r() - 0.5) * 3)}" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>`;
        return svgF(240, 200, s, 0);
      },
    },
    waterfall: {
      // Wasserfall von oben: oben der Bach zwischen Felsen, die Kante mit Schaum, darunter fallendes Wasser in Strähnen
      // und unten die schäumende Gischt. Bildunten = talwärts.
      cat: 'nature', label: tr('Wasserfall'), h: 4, tags: 'wasserfall kaskade bach waterfall cascade',
      make: (v, B) => {
        const r = mulberry(v + 257);
        let s = '';
        // Felsen beiderseits des Bachs oben
        for (const [x, y, rx, ry] of [[22, 40, 22, 30], [128, 46, 22, 32], [16, 92, 16, 14], [134, 96, 16, 14]]) s += `<path d="${blob(Math.floor(r() * 1e5), x, y, rx, ry, 9, 0.26)}" fill="${B.rock.side}" ${O}/><path d="${blob(Math.floor(r() * 1e5), x - rx * 0.15, y - ry * 0.15, rx * 0.65, ry * 0.6, 8, 0.3)}" fill="${B.rock.top}"/>`;
        // Bach
        s += `<path d="M42 0 C40 30 46 60 44 96 L106 96 C104 60 110 30 108 0Z" fill="${B.water[2]}" stroke="${B.shoreLine}" stroke-width="1.6"/><path d="M58 0 C56 30 62 60 60 96 L90 96 C88 60 94 30 92 0Z" fill="${B.water[1]}" opacity=".6"/>`;
        let fl = '';
        for (let i = 0; i < 8; i++) {
          const x = 50 + r() * 50;
          const y = r() * 70;
          fl += `M${P(x, y)} q${f1((r() - 0.5) * 3)} 8 ${f1((r() - 0.5) * 2)} ${f1(12 + r() * 8)}`;
        }
        s += `<path d="${fl}" stroke="${B.foam}" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".8"/>`;
        // Kante und Fall
        s += `<path d="M38 96 Q75 88 112 96 L118 206 Q75 214 32 206Z" fill="${B.water[3]}" stroke="${B.shoreLine}" stroke-width="1.4"/>`;
        let st = '';
        for (let i = 0; i < 16; i++) {
          const x = 40 + (i / 15) * 70 + (r() - 0.5) * 6;
          st += `M${P(x, 96 + r() * 6)} C${P(x + (r() - 0.5) * 6, 130)} ${P(x + (x - 75) * 0.1 + (r() - 0.5) * 6, 170)} ${P(x + (x - 75) * 0.12, 204)}`;
        }
        s += `<path d="${st}" stroke="#eef6f4" stroke-width="3" stroke-linecap="round" fill="none" opacity=".75"/><path d="${st}" stroke="${B.foam}" stroke-width="1.2" fill="none" opacity=".9"/>`;
        s += `<path d="M36 98 Q75 90 114 98" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;
        // Gischt unten
        for (let i = 0; i < 18; i++) {
          const a = r() * 6.283;
          const d = r();
          s += `<path d="${blob(Math.floor(r() * 1e5), 75 + Math.cos(a) * d * 52, 222 + Math.sin(a) * d * 26, 7 + r() * 8, 5 + r() * 6, 7, 0.4)}" fill="#f2f8f6" opacity="${f1(0.55 + r() * 0.35)}"/>`;
        }
        for (let i = 0; i < 26; i++) s += `<circle cx="${f1(30 + r() * 90)}" cy="${f1(200 + r() * 55)}" r="${f1(0.8 + r() * 1.6)}" fill="#fff" opacity=".8"/>`;
        return svgF(150, 260, s, 1.2);
      },
    },
    wisps: {
      // Irrlichter: ein paar schwebende, leuchtende Kugeln (geben schwaches Licht)
      cat: 'nature', label: tr('Irrlichter'), h: 0, light: { bright: 5, dim: 10, color: '#9ff5e0', flicker: true }, tags: 'irrlicht sumpf licht wisp will-o-wisp light',
      make: (v) => {
        const r = mulberry(v + 263);
        const c = ['#9ff5e0', '#b6f09a', '#a8d8ff'][v % 3];
        let s = `<radialGradient id="wg"><stop offset="0" stop-color="#ffffff"/><stop offset=".25" stop-color="${c}" stop-opacity=".95"/><stop offset=".6" stop-color="${c}" stop-opacity=".3"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
        for (let i = 0; i < 3 + (v % 2); i++) {
          const x = 20 + r() * 80;
          const y = 18 + r() * 64;
          const rr = 8 + r() * 9;
          s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="url(#wg)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr * 0.18)}" fill="#fff"/>`;
        }
        return svgF(120, 100, s, 0);
      },
    },

    // --- Draußen: Lager, Straße, Wege -------------------------------------------------------------------------------------
    logPile: {
      // Holzstoß: gefällte Stämme in zwei Lagen, Schnittflächen mit Jahresringen links, Haltepflöcke an den Enden
      cat: 'outdoor', label: tr('Holzstoß'), h: 12, tags: 'holz stämme stapel holzstoß log pile timber',
      make: (v) => {
        const r = mulberry(v + 269);
        let s = '';
        const log = (x0, y, len, th, col) => {
          const x1 = x0 + len;
          return `<rect x="${f1(x0)}" y="${f1(y - th / 2)}" width="${f1(len)}" height="${f1(th)}" rx="${f1(th / 2)}" fill="${col}" ${O}/><path d="M${P(x0 + 14, y - th * 0.22)} H${f1(x1 - 10)}" stroke="#fff" stroke-width="2" opacity=".14"/><path d="M${P(x0 + 14, y + th * 0.25)} H${f1(x1 - 10)}" stroke="#000" stroke-width="2.4" opacity=".16"/><path d="M${P(x0 + 30 + r() * 40, y - 2)} h${f1(30 + r() * 40)} M${P(x0 + 60 + r() * 50, y + 4)} h${f1(25 + r() * 30)}" stroke="#3e3224" stroke-width="1" opacity=".5"/><ellipse cx="${f1(x0 + th * 0.42)}" cy="${f1(y)}" rx="${f1(th * 0.36)}" ry="${f1(th * 0.46)}" fill="#c2ad7c" ${T}/><ellipse cx="${f1(x0 + th * 0.42)}" cy="${f1(y)}" rx="${f1(th * 0.18)}" ry="${f1(th * 0.24)}" fill="none" stroke="${WD.line}" stroke-width="1"/>`;
        };
        const lower = [24, 51, 78, 105];
        lower.forEach((y, i) => (s += log(12 + r() * 10, y, 170 - r() * 16, 26, BARK[i % 3])));
        [37.5, 64.5, 91.5].forEach((y, i) => (s += log(20 + r() * 10, y, 160 - r() * 20, 27, mixc(BARK[(i + 1) % 3], '#9a8462', 0.18))));
        for (const [x, y] of [[8, 12], [8, 118], [192, 12], [192, 118]]) s += `<circle cx="${x}" cy="${y}" r="6" fill="${WD.dark}" ${O}/><circle cx="${x - 1.5}" cy="${y - 1.5}" r="2" fill="${WD.pale}"/>`;
        return svg(200, 130, s, 1.8);
      },
    },
    tentRound: {
      // Rundzelt von oben: kegelförmiges Dach aus Bahnen um den Mittelmast, gezackter Saum, Abspannleinen, Eingang unten
      cat: 'outdoor', label: tr('Rundzelt'), h: 22, tags: 'zelt rundzelt lager tent bell yurt camp',
      make: (v) => {
        const c1 = CANVAS[v % CANVAS.length];
        const c = 85;
        const R = 62;
        let ropes = '';
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283 + 0.39;
          const px = c + Math.cos(a) * 80;
          const py = c + Math.sin(a) * 80;
          ropes += `<path d="M${P(c + Math.cos(a) * (R - 2), c + Math.sin(a) * (R - 2))} L${P(px, py)}" stroke="${INK}" stroke-width="2"/><path d="M${P(c + Math.cos(a) * (R - 2), c + Math.sin(a) * (R - 2))} L${P(px, py)}" stroke="#b5aa85" stroke-width=".9"/><circle cx="${f1(px)}" cy="${f1(py)}" r="2.6" fill="${WD.dark}" ${T}/>`;
        }
        let sect = '';
        const n = 12;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * 6.283;
          const a1 = ((i + 1) / n) * 6.283;
          const am = (a0 + a1) / 2;
          // Licht von links oben: Bahnen zur Lichtseite heller
          const lit = -(Math.cos(am) * 0.6 + Math.sin(am) * 0.8);
          const col = lit > 0 ? mixc(c1, '#fffbe8', lit * 0.22) : mixc(c1, '#2a2418', -lit * 0.28);
          sect += `<path d="M${c} ${c} L${P(c + Math.cos(a0) * R, c + Math.sin(a0) * R)} A${R} ${R} 0 0 1 ${P(c + Math.cos(a1) * R, c + Math.sin(a1) * R)}Z" fill="${col}"/>`;
        }
        let seams = '';
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283;
          seams += `M${c} ${c} L${P(c + Math.cos(a) * R, c + Math.sin(a) * R)}`;
        }
        let hem = '';
        for (let i = 0; i < 24; i++) {
          const a0 = (i / 24) * 6.283;
          const a1 = ((i + 1) / 24) * 6.283;
          hem += `${i ? '' : `M${P(c + Math.cos(a0) * R, c + Math.sin(a0) * R)}`} Q${P(c + Math.cos((a0 + a1) / 2) * (R + 5), c + Math.sin((a0 + a1) / 2) * (R + 5))} ${P(c + Math.cos(a1) * R, c + Math.sin(a1) * R)}`;
        }
        // Eingang unten: aufgeschlagene Plane
        const door = `<path d="M${c} ${c + 22} L${c - 13} ${c + R - 1} Q${c} ${c + R + 3} ${c + 13} ${c + R - 1}Z" fill="#3a3328" ${T}/><path d="M${c} ${c + 22} L${c - 13} ${c + R - 1} L${c - 24} ${c + R - 6} Q${c - 14} ${c + 40} ${c} ${c + 22}Z" fill="${c1}" ${T}/>`;
        return svg(170, 170, `${ropes}<path d="${hem}Z" fill="${c1}" ${O}/>${sect}<path d="${seams}" stroke="#000" stroke-width="1" opacity=".25"/>${door}<circle cx="${c}" cy="${c}" r="62" fill="none" stroke="${INK}" stroke-width="1.6"/><circle cx="${c}" cy="${c}" r="6.5" fill="${WD.dark}" ${O}/><circle cx="${c - 1.5}" cy="${c - 1.5}" r="2.2" fill="${WD.pale}"/>`, 2.2);
      },
    },
    leanTo: {
      // Unterstand: schräges Dach aus Stangen mit Laub und Fellen darauf, offene Seite unten (zum Feuer) mit Schlafplatz
      cat: 'outdoor', label: tr('Unterstand'), h: 16, tags: 'unterstand schutzdach lager lean-to shelter camp',
      make: (v, B) => {
        const r = mulberry(v + 271);
        const pal = B.trees[v % B.trees.length];
        let s = `<rect x="14" y="78" width="132" height="44" rx="6" fill="#2e2820" opacity=".75"/><rect x="40" y="86" width="40" height="30" rx="8" fill="${['#6d7d52', '#7a5a44', '#5e6f78'][v % 3]}" ${T}/><rect x="44" y="89" width="14" height="10" rx="4" fill="#d9d3b8" ${T}/>`;
        // Stangen
        for (let i = 0; i < 8; i++) {
          const y = 14 + i * 9;
          s += `<rect x="${f1(6 + r() * 6)}" y="${f1(y)}" width="${f1(146 - r() * 10)}" height="9" rx="4.5" fill="${mixc(BARK[i % 3], '#9a8462', 0.1 + (8 - i) * 0.02)}" stroke="${INK}" stroke-width="1.5"/>`;
        }
        // Laub und ein Fell obenauf
        for (let i = 0; i < 14; i++) s += `<path d="${blob(Math.floor(r() * 1e5), 16 + r() * 128, 18 + r() * 58, 9 + r() * 8, 7 + r() * 5, 7, 0.45)}" fill="${pal[1 + (i % 3)]}" stroke="${pal[0]}" stroke-width="1.1"/>`;
        s += `<path d="${blob(v + 9, 100, 44, 30, 20, 9, 0.3)}" fill="#8a6a4a" ${T}/><path d="${blob(v + 10, 96, 40, 18, 11, 8, 0.3)}" fill="#a8885e" opacity=".7"/>`;
        // vordere Kante (niedrig) und Pfosten
        s += rod('M8 80 H152', 5, WD.dark, 1.4);
        for (const x of [10, 150]) s += `<circle cx="${x}" cy="80" r="6" fill="${WD.mid}" ${O}/>`;
        return svg(160, 130, s, 1.8);
      },
    },
    horse: {
      // Pferd von oben: Kopf oben mit Ohren, Mähne längs des Halses, Rumpf, Schweif unten; Licht von links oben
      cat: 'outdoor', label: tr('Pferd'), h: 14, tags: 'pferd reittier tier horse animal mount',
      make: (v) => {
        const [coat, dark] = COATS[v % COATS.length];
        const saddle = v % 3 === 1;
        const body = 'M35 40 C44 40 47 50 48 62 C60 70 61 92 60 112 C59 132 52 146 35 148 C18 146 11 132 10 112 C9 92 10 70 22 62 C23 50 26 40 35 40Z';
        const head = 'M35 6 C41 6 43 12 43 20 C43 30 41 38 40 46 L30 46 C29 38 27 30 27 20 C27 12 29 6 35 6Z';
        let s = `<path d="M35 146 C33 152 31 158 34 164 M35 146 C37 153 40 158 38 164 M35 146 C35 153 35 158 36 165" stroke="${dark}" stroke-width="4.5" stroke-linecap="round" fill="none"/><path d="M35 146 C33 152 31 158 34 164 M35 146 C37 153 40 158 38 164" stroke="${INK}" stroke-width="1" fill="none" opacity=".6"/>`;
        s += `<path d="${body}" fill="${coat}" ${O}/><path d="M22 66 C14 80 14 104 17 124 C24 96 26 80 30 66Z" fill="#fff" opacity=".14"/><path d="M50 70 C58 88 58 114 52 136 C52 112 50 90 44 70Z" fill="#000" opacity=".18"/>`;
        s += `<path d="${head}" fill="${coat}" ${O}/><path d="M30 12 C29 20 30 30 32 40" stroke="#fff" stroke-width="2.4" fill="none" opacity=".16"/><ellipse cx="35" cy="10" rx="5" ry="3.4" fill="${mixc(coat, '#1e1a18', 0.4)}"/>`;
        s += `<path d="M28 24 L24 16 L31 21Z M42 24 L46 16 L39 21Z" fill="${coat}" ${T}/>`;
        s += `<path d="M35 26 C36 38 36 50 35 66" stroke="${dark}" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M34 28 C35 40 35 52 34 64" stroke="#fff" stroke-width="1" fill="none" opacity=".18"/>`;
        if (saddle) s += `<rect x="16" y="78" width="38" height="36" rx="6" fill="#7a3a34" ${T}/><path d="M24 82 C24 96 24 104 26 110 L44 110 C46 104 46 96 46 82Z" fill="${WD.dark}" ${T}/><path d="M35 84 V108" stroke="#000" stroke-width="1" opacity=".3"/>`;
        return svg(70, 168, s, 1.6);
      },
    },
    picketLine: {
      // Pferdeleine: Seil zwischen zwei Pflöcken, ein paar Führstricke hängen daran
      cat: 'outdoor', label: tr('Pferdeleine'), h: 3, tags: 'pferd seil leine pflock picket line rope horse',
      make: () => svg(300, 40, `${rod('M14 20 Q150 28 286 20', 2.2, '#b5aa85', 1)}${rod('M80 23 q4 8 -2 14 M150 24 q-4 8 2 13 M220 23 q4 8 -1 14', 1.4, '#a89a72', 0.8)}<circle cx="14" cy="20" r="8" fill="${WD.mid}" ${O}/><circle cx="12.5" cy="18.5" r="3" fill="${WD.pale}"/><circle cx="286" cy="20" r="8" fill="${WD.mid}" ${O}/><circle cx="284.5" cy="18.5" r="3" fill="${WD.pale}"/>`, 1.2),
    },
    wagonWreck: {
      // Umgestürzter Wagen: liegt auf der Seite – die Seitenwand zeigt nach oben, die Räder der oberen Achse stehen als
      // Scheiben ab, die Plane ist aufgerissen, Ladung quillt heraus, die Deichsel ragt schräg hinaus
      cat: 'outdoor', label: tr('Umgestürzter Wagen'), h: 16, tags: 'wagen wrack umgestürzt karren wagon wreck cart',
      make: (v) => {
        const r = mulberry(v + 277);
        const cloth = CANVAS[v % CANVAS.length];
        const wheel = (x, y, R, broken) => {
          let sp = '';
          for (let i = 0; i < 10; i++) {
            if (broken && (i === 2 || i === 3)) continue;
            const a = (i / 10) * 6.283;
            sp += `M${P(x + Math.cos(a) * 5, y + Math.sin(a) * 5)} L${P(x + Math.cos(a) * (R - 4), y + Math.sin(a) * (R - 4))}`;
          }
          const rim = broken ? `<path d="M${P(x + Math.cos(0.9) * R, y + Math.sin(0.9) * R)} A${R} ${R} 0 1 1 ${P(x + Math.cos(0.35) * R, y + Math.sin(0.35) * R)}" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M${P(x + Math.cos(0.9) * R, y + Math.sin(0.9) * R)} A${R} ${R} 0 1 1 ${P(x + Math.cos(0.35) * R, y + Math.sin(0.35) * R)}" fill="none" stroke="${WD.dark}" stroke-width="5" stroke-linecap="round"/>` : `<circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="${INK}" stroke-width="8"/><circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="${WD.dark}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="#6c6b64" stroke-width="1.2" opacity=".8"/>`;
          return `<path d="${sp}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="${sp}" stroke="${WD.mid}" stroke-width="2.8" stroke-linecap="round"/>${rim}<circle cx="${x}" cy="${y}" r="7" fill="${WD.mid}" ${O}/><circle cx="${x}" cy="${y}" r="2.6" fill="#4a4944"/>`;
        };
        // Plane und Ladung (unten, aus der offenen Seite gequollen)
        let s = `<path d="M30 104 C60 118 70 150 104 152 C130 154 150 136 176 146 C196 154 212 132 214 106Z" fill="${cloth}" ${O}/><path d="M60 112 Q78 134 98 140 M130 112 Q146 130 168 134 M188 110 Q196 124 204 126" fill="none" stroke="#000" stroke-width="1.2" opacity=".3"/>`;
        s += rod('M70 104 Q66 130 84 142', 3, WD.mid) + rod('M150 104 Q156 128 142 140', 3, WD.mid);
        s += `<path d="${blob(v + 3, 104, 140, 13, 10, 8, 0.3)}" fill="#b5aa85" ${T}/><rect x="160" y="128" width="26" height="24" rx="2" fill="#86704c" ${O} transform="rotate(${f1(12 + r() * 20)} 173 140)"/><path d="${blob(v + 4, 122, 158, 11, 8, 8, 0.3)}" fill="#a89c78" ${T}/>`;
        // Seitenwand (oben liegend)
        s += `<rect x="22" y="58" width="196" height="50" rx="3" fill="${WD.top}" ${O}/>${grain(24, 60, 192, 46, v + 5)}<path d="M24 74 H216 M24 91 H216" stroke="${WD.line}" stroke-width="1.2"/><path d="M60 58 V108 M120 58 V108 M180 58 V108" stroke="#55544a" stroke-width="4"/><path d="M22 106 H218" stroke="#000" stroke-width="3" opacity=".2"/>`;
        // gebrochenes Brett
        s += `<path d="M130 74 L146 74 L140 84 L128 82Z" fill="#3a3226" ${T}/>`;
        // Räder der oberen Achse und Deichsel
        s += wheel(62, 44, 30, false) + wheel(180, 44, 30, v % 2 === 0);
        s += rod(`M218 82 L${f1(252 - r() * 8)} ${f1(40 + r() * 20)}`, 5, WD.mid, 1.5);
        return svg(260, 170, s, 2);
      },
    },
    wagonWheel: {
      cat: 'outdoor', label: tr('Wagenrad'), h: 3, tags: 'rad wagenrad wheel',
      make: (v) => {
        let sp = '';
        for (let i = 0; i < 10; i++) {
          if (i === v % 10) continue;
          const a = (i / 10) * 6.283;
          sp += `M${P(40 + Math.cos(a) * 6, 40 + Math.sin(a) * 6)} L${P(40 + Math.cos(a) * 30, 40 + Math.sin(a) * 30)}`;
        }
        return svg(80, 80, `<path d="${sp}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="${sp}" stroke="${WD.mid}" stroke-width="2.8" stroke-linecap="round"/><circle cx="40" cy="40" r="33" fill="none" stroke="${INK}" stroke-width="9"/><circle cx="40" cy="40" r="33" fill="none" stroke="${WD.dark}" stroke-width="6"/><path d="M14 22 A33 33 0 0 1 40 7" fill="none" stroke="${WD.pale}" stroke-width="1.6" opacity=".6"/><circle cx="40" cy="40" r="8" fill="${WD.mid}" ${O}/><circle cx="40" cy="40" r="3" fill="#4a4944"/>`, 1.4);
      },
    },
    boardwalk: {
      // Bohlenweg: quer liegende Bohlen auf zwei Längsträgern, Pfähle an den Ecken, ein paar Bohlen fehlen oder sind
      // vermoost. Lauf längs der Bildhöhe (wie die Brücke).
      cat: 'outdoor', label: tr('Bohlenweg'), h: 0, layer: 'rug', tags: 'bohlen steg sumpf weg boardwalk planks swamp',
      make: (v) => {
        const r = mulberry(v + 281);
        let s = rod('M18 4 V208', 5, '#3e3224', 1.2) + rod('M62 4 V208', 5, '#3e3224', 1.2);
        const miss = new Set([Math.floor(r() * 14), r() < 0.5 ? Math.floor(r() * 14) : -1]);
        for (let i = 0; i < 14; i++) {
          if (miss.has(i)) continue;
          const y = 6 + i * 14.4;
          const x0 = 6 + (r() - 0.5) * 6;
          const w = 68 + (r() - 0.5) * 8;
          const moss = r() < 0.2;
          const col = moss ? '#7d7a52' : [WD.top, WD.mid, '#8a7049', '#8f7650'][i % 4];
          s += `<rect x="${f1(x0)}" y="${f1(y)}" width="${f1(w)}" height="12.6" rx="1.6" fill="${col}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" transform="rotate(${f1((r() - 0.5) * 4)} 40 ${f1(y + 6)})"/>`;
          if (r() < 0.4) s += `<path d="M${P(x0 + 8 + r() * 20, y + 5)} h${f1(14 + r() * 20)}" stroke="${WD.line}" stroke-width="1" opacity=".7"/>`;
        }
        for (const [x, y] of [[7, 8], [73, 8], [7, 204], [73, 204]]) s += `<circle cx="${x}" cy="${y}" r="6.5" fill="${WD.dark}" ${O}/><circle cx="${x - 1.4}" cy="${y - 1.4}" r="2.4" fill="none" stroke="${WD.line}" stroke-width="1"/>`;
        return svg(80, 212, s, 1.6);
      },
    },
    cairn: {
      // Steinmann: aufgeschichtete Steine – große unten im Kreis, kleinere darüber, ein flacher oben
      cat: 'outdoor', label: tr('Steinmann'), h: 12, tags: 'steinmann steinhaufen wegzeichen cairn stones marker',
      make: (v, B) => {
        const r = mulberry(v + 283);
        let s = '';
        const ring = (n, d, sz, k) => {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * 6.283 + r() * 0.5;
            const x = 42 + Math.cos(a) * d;
            const y = 42 + Math.sin(a) * d;
            const seed = Math.floor(r() * 1e5);
            s += `<path d="${blob(seed, x, y, sz, sz * 0.82, 8, 0.3)}" fill="${mixc(B.rock.side, B.rock.top, k)}" stroke="${INK}" stroke-width="1.6"/><path d="${blob(seed + 1, x - sz * 0.2, y - sz * 0.22, sz * 0.5, sz * 0.4, 7, 0.3)}" fill="${B.rock.cell}" opacity=".45"/>`;
          }
        };
        ring(8, 28, 11, 0.25);
        ring(5, 15, 10, 0.55);
        s += `<path d="${blob(v + 7, 41, 41, 11, 9.5, 8, 0.25)}" fill="${B.rock.top}" ${O}/><path d="${blob(v + 8, 39, 39, 5, 4, 7, 0.3)}" fill="${B.rock.cell}" opacity=".6"/>`;
        return svg(84, 84, s, 1.6);
      },
    },
    offerings: {
      // Opfergaben: Tuch mit Schalen (Korn, Früchte), Kerzenstummeln, Münzen, Blüten und einer kleinen Figur
      cat: 'outdoor', label: tr('Opfergaben'), h: 0, layer: 'rug', tags: 'opfer gaben schrein kerzen offerings shrine candles',
      make: (v) => {
        const r = mulberry(v + 293);
        let s = `<rect x="10" y="12" width="90" height="56" rx="3" fill="${['#7a3a34', '#3e5a7a', '#5a4a6a'][v % 3]}" ${O} transform="rotate(${f1((r() - 0.5) * 10)} 55 40)"/><rect x="15" y="17" width="80" height="46" rx="2" fill="none" stroke="#c2a04a" stroke-width="1.4" stroke-dasharray="5 3" opacity=".7" transform="rotate(${f1((r() - 0.5) * 10)} 55 40)"/>`;
        const bowl = (x, y, fill) => `<circle cx="${x}" cy="${y}" r="9" fill="#a8885e" ${T}/><circle cx="${x}" cy="${y}" r="6.5" fill="${fill}"/>`;
        s += bowl(30, 32, '#d9c26a') + bowl(78, 48, '#a5484a');
        for (const [x, y] of [[58, 26], [44, 54], [88, 28]]) s += `<circle cx="${x}" cy="${y}" r="3.4" fill="#d9d3b8" ${T}/><circle cx="${x}" cy="${y}" r="1.6" fill="#e8922e"/>`;
        for (let i = 0; i < 6; i++) s += `<circle cx="${f1(52 + r() * 18)}" cy="${f1(40 + r() * 10)}" r="2" fill="#d9b84a" stroke="#7a6428" stroke-width=".6"/>`;
        for (let i = 0; i < 10; i++) s += `<circle cx="${f1(14 + r() * 82)}" cy="${f1(14 + r() * 52)}" r="${f1(1.6 + r())}" fill="${['#e8e4cf', '#d9a9b8', '#d9c26a'][i % 3]}"/>`;
        s += `<path d="M64 52 q3 -10 7 0 q2 6 -3.5 8 q-5.5 -2 -3.5 -8Z" fill="#5a5850" ${T}/>`;
        return svg(110, 80, s, 1.4);
      },
    },
    logBarricade: {
      // Barrikade aus Stämmen: drei liegende Stämme, mit Seilen gebunden, angespitzte Pfähle nach vorn (Bildoben)
      cat: 'outdoor', label: tr('Barrikade aus Stämmen'), h: 12, tags: 'barrikade stämme sperre verhau barricade logs',
      make: (v) => {
        const r = mulberry(v + 307);
        let s = '';
        // Pfähle nach vorn
        for (let x = 22; x <= 218; x += 24 + r() * 6) {
          const a = -Math.PI / 2 + (r() - 0.5) * 0.6;
          const L = 22 + r() * 10;
          const tx = x + Math.cos(a) * L;
          const ty = 30 + Math.sin(a) * L;
          s += rod(`M${P(x, 34)} L${P(tx, ty)}`, 4.4, WD.pale, 1.4) + `<circle cx="${f1(tx)}" cy="${f1(ty)}" r="1.6" fill="#d6c79a"/>`;
        }
        [[34, 0], [54, 6], [74, 2]].forEach(([y, dx], i) => {
          const x0 = 8 + dx + r() * 6;
          const len = 222 - dx - r() * 10;
          s += `<rect x="${f1(x0)}" y="${f1(y - 11)}" width="${f1(len)}" height="22" rx="11" fill="${BARK[i % 3]}" ${O}/><path d="M${P(x0 + 14, y - 5)} H${f1(x0 + len - 10)}" stroke="#fff" stroke-width="2" opacity=".14"/><ellipse cx="${f1(x0 + 9)}" cy="${y}" rx="7" ry="9.5" fill="#c2ad7c" ${T}/><ellipse cx="${f1(x0 + 9)}" cy="${y}" rx="3.4" ry="4.6" fill="none" stroke="${WD.line}" stroke-width="1"/>`;
        });
        for (const x of [62, 122, 182]) s += rod(`M${x} 22 Q${x + 3} 54 ${x} 86`, 2.4, '#b5aa85', 1);
        return svg(240, 92, s, 1.8);
      },
    },
    firePit: {
      // Kalte Feuerstelle: Steinring, Asche, verkohlte Scheite (ohne Flamme und Licht)
      cat: 'outdoor', label: tr('Feuerstelle'), h: 3, tags: 'feuerstelle asche lager fire pit ashes camp',
      make: (v, B) => {
        const r = mulberry(v + 311);
        let s = `<circle cx="40" cy="40" r="23" fill="#5a5650"/><circle cx="40" cy="40" r="17" fill="#77736a" opacity=".7"/>`;
        for (let i = 0; i < 18; i++) s += `<circle cx="${f1(26 + r() * 28)}" cy="${f1(26 + r() * 28)}" r="${f1(1 + r() * 2.4)}" fill="${['#9a968c', '#3a3633', '#c9c4b8'][i % 3]}" opacity=".8"/>`;
        s += `<rect x="24" y="36" width="34" height="8" rx="4" fill="#2a2420" ${T} transform="rotate(24 40 40)"/><rect x="24" y="36" width="30" height="7" rx="3.5" fill="#3a3028" ${T} transform="rotate(-38 40 40)"/><path d="M32 38 l6 2 M44 34 l5 4" stroke="#7a3a24" stroke-width="1.4" opacity=".7"/>`;
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.283;
          const x = 40 + Math.cos(a) * 28;
          const y = 40 + Math.sin(a) * 28;
          s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="8" ry="6.5" transform="rotate(${Math.round((a * 180) / Math.PI)} ${f1(x)} ${f1(y)})" fill="${i % 2 ? B.rock.top : B.rock.side}" ${T}/>`;
        }
        return svg(80, 80, s, 2);
      },
    },
    arrows: {
      // Pfeile im Boden: schräg steckende Schäfte mit Federn, kleiner Erdaufwurf an der Spitze
      cat: 'outdoor', label: tr('Pfeile'), h: 3, tags: 'pfeile pfeil hinterhalt arrows ambush',
      make: (v) => {
        const r = mulberry(v + 313);
        let s = '';
        for (let i = 0; i < 3 + (v % 2); i++) {
          const x = 18 + r() * 44;
          const y = 18 + r() * 34;
          const a = r() * 6.283;
          const L = 22 + r() * 9;
          const ex = x + Math.cos(a) * L;
          const ey = y + Math.sin(a) * L;
          const fx = Math.cos(a + 2.6) * 7;
          const fy = Math.sin(a + 2.6) * 7;
          const gx = Math.cos(a - 2.6) * 7;
          const gy = Math.sin(a - 2.6) * 7;
          const fl = ['#d9d3b8', '#8a3a34', '#4a4944'][(i + v) % 3];
          s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="3.2" fill="#4a3c28" opacity=".7"/>${rod(`M${P(x, y)} L${P(ex, ey)}`, 2.2, WD.pale, 1)}<path d="M${P(ex, ey)} l${f1(fx)} ${f1(fy)} M${P(ex, ey)} l${f1(gx)} ${f1(gy)} M${P(ex - Math.cos(a) * 4, ey - Math.sin(a) * 4)} l${f1(fx)} ${f1(fy)} M${P(ex - Math.cos(a) * 4, ey - Math.sin(a) * 4)} l${f1(gx)} ${f1(gy)}" stroke="${fl}" stroke-width="2.6" stroke-linecap="round"/>`;
        }
        return svg(80, 70, s, 0.8);
      },
    },
    lookout: {
      // Hochsitz: Plattform aus Brettern auf vier Pfosten mit Geländer, Leiter an einer Seite
      cat: 'outdoor', label: tr('Hochsitz'), h: 32, tags: 'hochsitz ausguck wache plattform lookout watch platform',
      make: (v) => {
        let s = `${rod('M58 118 V150 M92 118 V150', 3.4, WD.mid, 1.3)}${[124, 132, 140].map((y) => rod(`M58 ${y} H92`, 2.4, WD.pale, 1)).join('')}`;
        s += `<rect x="20" y="16" width="110" height="104" rx="3" fill="${WD.mid}" ${O}/>`;
        for (let i = 0; i < 7; i++) s += `<rect x="${24 + i * 14.6}" y="20" width="13.4" height="96" rx="1.5" fill="${[WD.top, WD.mid, '#8a7049', '#8f7650'][(i + v) % 4]}" ${T}/>`;
        s += grain(24, 20, 102, 96, v + 17, true);
        s += `<rect x="20" y="16" width="110" height="104" rx="3" fill="none" stroke="${INK}" stroke-width="7.4"/><rect x="20" y="16" width="110" height="104" rx="3" fill="none" stroke="${WD.dark}" stroke-width="4.6"/><path d="M58 120 H92" stroke="${WD.mid}" stroke-width="5"/>`;
        for (const [x, y] of [[20, 16], [130, 16], [20, 120], [130, 120]]) s += `<circle cx="${x}" cy="${y}" r="7.5" fill="${WD.dark}" ${O}/><circle cx="${x - 1.5}" cy="${y - 1.5}" r="2.6" fill="${WD.pale}"/>`;
        s += `<path d="M34 30 L60 52" stroke="#000" stroke-width="6" opacity=".08"/>`;
        return svg(150, 152, s, 1.6);
      },
    },
    // Friedhof, Heer- und Belagerungslager, Arena (gen/outdoor-graveyard.js, outdoor-camps.js, outdoor-arena.js)
    ...worksAssets(h, { blob, rod, mixc, P }),
  };
}

/**
 * Gebaute Anlagen im Freien: Friedhof (Grabhügel, Tischgrab, offenes Grab, Grabgitter, Mausoleum, Friedhofstor, Eibe,
 * Beinhaus, Wachhäuschen, Totengräberhütte, Kalvarienkreuz, Mauerstiege, niedrige Mauer), Heer- und
 * Belagerungslager (Mannschaftszelt, Pavillon, Feldherrenzelt, Feldzeichen, Tribok, Setzschild, Spanischer Reiter,
 * Fallgrube, Steinkugeln, Latrine) und Arena (Sitzstufen, Ehrenloge, Tierkäfig, Aufzugsfalltür).
 * k: Hilfen aus outdoorGenAssets ({ blob, rod, mixc, P }).
 */
function worksAssets(h, k) {
  const { svg, svgF, O, T, WD, grain, f1, INK, LIGHT, mulberry } = h;
  const { blob, rod, mixc, P } = k;
  const STONE = ['#bdbc9d', '#a9a88a', '#8f8e74', '#5a594a'];
  const IRON = ['#8a897e', '#6c6b64', '#4a4944', '#2a2622'];
  const CANVAS = ['#c9bc94', '#b9ac88', '#a99f86', '#bdb08e'];
  const LEATHER = ['#8a6a48', '#7a5c3e', '#94744e', '#6e5236'];
  /** Helligkeit einer Fläche mit Normale (nx, ny) im Bild bei Drehung rot: −1 (abgewandt) … 1 (zum Licht). */
  const lf = (nx, ny, rot = 0) => {
    const a = ((rot || 0) * Math.PI) / 180;
    return -((nx * Math.cos(a) - ny * Math.sin(a)) * LIGHT[0] + (nx * Math.sin(a) + ny * Math.cos(a)) * LIGHT[1]);
  };
  const shadeC = (c, t) => (t >= 0 ? mixc(c, '#fffbe8', t * 0.28) : mixc(c, '#1e1a14', -t * 0.36));
  const poly = (pts, fill, extra = O) => `<path d="M${pts.map(([x, y]) => P(x, y)).join(' L')}Z" fill="${fill}" ${extra}/>`;
  /** Satteldach W × H (First längs der langen Seite), Licht nach Drehung; tiles: Reihenabstand. */
  const gable = (x, y, w, d, col, rot, tiles = 11, ridge = INK) => {
    let s = '';
    if (w >= d) {
      const m = y + d / 2;
      s += poly([[x, y], [x + w, y], [x + w, m], [x, m]], shadeC(col, lf(0, -1, rot))) + poly([[x, m], [x + w, m], [x + w, y + d], [x, y + d]], shadeC(col, lf(0, 1, rot)));
      let r = '';
      for (let t = tiles; t < d / 2 - 2; t += tiles) r += `M${f1(x + 2)} ${f1(y + t)} H${f1(x + w - 2)} M${f1(x + 2)} ${f1(y + d - t)} H${f1(x + w - 2)}`;
      s += `<path d="${r}" stroke="#000" stroke-width="1" opacity=".2"/><path d="M${f1(x)} ${f1(m)} H${f1(x + w)}" stroke="${ridge}" stroke-width="2.4"/>`;
    } else {
      const m = x + w / 2;
      s += poly([[x, y], [m, y], [m, y + d], [x, y + d]], shadeC(col, lf(-1, 0, rot))) + poly([[m, y], [x + w, y], [x + w, y + d], [m, y + d]], shadeC(col, lf(1, 0, rot)));
      let r = '';
      for (let t = tiles; t < w / 2 - 2; t += tiles) r += `M${f1(x + t)} ${f1(y + 2)} V${f1(y + d - 2)} M${f1(x + w - t)} ${f1(y + 2)} V${f1(y + d - 2)}`;
      s += `<path d="${r}" stroke="#000" stroke-width="1" opacity=".2"/><path d="M${f1(m)} ${f1(y)} V${f1(y + d)}" stroke="${ridge}" stroke-width="2.4"/>`;
    }
    return s + `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(d)}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
  };
  /** Gras-Büschel am Rand eines Hügels. */
  const tufts = (r, x0, y0, w, h, n, col) => {
    let s = '';
    for (let i = 0; i < n; i++) s += `M${f1(x0 + r() * w)} ${f1(y0 + r() * h)} l${f1((r() - 0.5) * 4)} -6 m3 6 l${f1((r() - 0.5) * 4)} -5`;
    return `<path d="${s}" stroke="${col}" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>`;
  };
  /** Flechten auf Stein. */
  const lichen = (r, x0, y0, w, h, n) => {
    let s = '';
    for (let i = 0; i < n; i++) s += `<path d="${blob(Math.floor(r() * 1e5), x0 + r() * w, y0 + r() * h, 2.5 + r() * 3, 2 + r() * 2.5, 6, 0.5)}" fill="${['#9aa36a', '#c2b46a', '#7e8a5a'][i % 3]}" opacity=".7"/>`;
    return s;
  };

  return {
    // --- Friedhof -----------------------------------------------------------------------------------------------------
    graveMound: {
      // Grabhügel von oben, Kopf oben (Westen): Grabstein, schiefer Stein, Steinkreuz, Holztafel oder namenlos eingesunken
      cat: 'outdoor', label: tr('Grabhügel'), h: 7, tags: 'grab hügel grabstein kreuz friedhof grave mound headstone cross cemetery',
      make: (v, B) => {
        const kind = v % 5;
        const r = mulberry(v * 7 + 3);
        const earth = kind === 4 ? mixc(B.dirt, '#3a3024', 0.25) : B.dirt;
        let s = `<path d="${blob(v + 1, 35, 80, 25, 52, 10, 0.14)}" fill="${earth}" stroke="${INK}" stroke-width="1.8" stroke-opacity=".75"/>`;
        s += kind === 4 ? `<path d="${blob(v + 2, 35, 82, 15, 38, 9, 0.2)}" fill="#000" opacity=".12"/>` : `<path d="${blob(v + 4, 32, 76, 15, 38, 9, 0.2)}" fill="#fff" opacity=".12"/>`;
        s += tufts(r, 12, 40, 46, 80, 8, B.ground[0]);
        const sc = STONE[Math.floor(v / 5) % 3];
        if (kind === 0) s += `<path d="M18 24 H54 L54 12 Q36 3 18 12Z" fill="#000" opacity=".22" transform="translate(5 4)"/><path d="M14 20 H50 V10 Q32 1 14 10Z" fill="${sc}" ${O}/><path d="M18 11 Q32 5 46 11" fill="none" stroke="#fff" stroke-width="1.6" opacity=".45"/><path d="M22 15 H42" stroke="${STONE[3]}" stroke-width="1" opacity=".6"/>${lichen(r, 16, 9, 32, 9, 2)}`;
        else if (kind === 1) s += `<g transform="rotate(${f1(-16 + r() * 8)} 32 16)"><rect x="17" y="10" width="36" height="17" rx="4" fill="#000" opacity=".22" transform="translate(4 4)"/><path d="M14 22 H48 V12 Q31 2 14 12Z" fill="${sc}" ${O}/><path d="M18 13 Q31 7 44 13" fill="none" stroke="#fff" stroke-width="1.4" opacity=".4"/>${lichen(r, 16, 10, 30, 10, 3)}</g>`;
        else if (kind === 2) s += `<path d="M28 4 H40 V12 H54 V22 H40 V27 H28 V22 H14 V12 H28Z" fill="#000" opacity=".22" transform="translate(5 4)"/><path d="M27 3 H37 V11 H50 V20 H37 V25 H27 V20 H14 V11 H27Z" fill="${sc}" ${O}/><path d="M29 5 V11 M16 13 H27" stroke="#fff" stroke-width="1.4" opacity=".45"/>`;
        else if (kind === 3) s += `${rod('M32 10 V30', 4, WD.dark, 1.2)}<rect x="15" y="9" width="34" height="9" rx="1.5" fill="#000" opacity=".2" transform="translate(4 4)"/><rect x="14" y="8" width="34" height="9" rx="1.5" fill="${WD.mid}" ${O}/><path d="M17 12 H44" stroke="${WD.line}" stroke-width=".9"/>`;
        else s += `<path d="${blob(v + 7, 34, 22, 8, 6, 7, 0.4)}" fill="${STONE[2]}" ${T}/>`;
        // ein Strauß oder Kranz auf manchen Gräbern
        if (kind < 3 && Math.floor(v / 5) % 4 === 1) s += `<circle cx="34" cy="70" r="7" fill="none" stroke="#4f6a3a" stroke-width="4"/><circle cx="31" cy="67" r="2" fill="#b04a4a"/><circle cx="37" cy="72" r="2" fill="#d9c25a"/>`;
        return svg(70, 140, s, 1.8);
      },
    },
    tableTomb: {
      // Tischgrab: Steinkiste mit überstehender Deckplatte, Inschrift, Flechten; Kopf oben
      cat: 'outdoor', label: tr('Tischgrab'), h: 14, tags: 'tischgrab grabkiste grab friedhof table tomb chest tomb grave',
      make: (v) => {
        const r = mulberry(v * 11 + 5);
        const sc = STONE[v % 3];
        let s = `<rect x="11" y="13" width="56" height="128" rx="3" fill="#000" opacity=".25"/>`;
        s += `<rect x="8" y="8" width="56" height="128" rx="2" fill="${STONE[2]}" ${O}/>`;
        s += `<rect x="4" y="4" width="64" height="136" rx="3" fill="${sc}" ${O}/><rect x="10" y="10" width="52" height="124" rx="2" fill="none" stroke="${STONE[3]}" stroke-width="1.2" opacity=".6"/>`;
        s += `<path d="M6 6 H66 M6 6 V136" stroke="#fff" stroke-width="2" opacity=".35"/><path d="M68 6 V138 H6" stroke="#000" stroke-width="2" opacity=".2"/>`;
        s += `<path d="M22 30 H50 M20 40 H52 M24 50 H48" stroke="${STONE[3]}" stroke-width="1.4" opacity=".55"/>`;
        if (v % 2) s += `<path d="M36 68 V112 M24 82 H48" stroke="${STONE[3]}" stroke-width="3" opacity=".5"/>`;
        s += lichen(r, 8, 8, 56, 126, 7);
        return svg(72, 144, s, 1.6);
      },
    },
    openGrave: {
      // Offenes Grab: dunkle Grube (Kopf oben), daneben der Aushub mit Schaufel
      cat: 'outdoor', label: tr('Offenes Grab'), h: 4, tags: 'offenes grab grube aushub schaufel open grave pit spoil spade',
      make: (v, B) => {
        const r = mulberry(v * 13 + 9);
        let s = `<path d="${blob(v + 3, 96, 76, 22, 58, 11, 0.22)}" fill="${mixc(B.dirt, '#6a5434', 0.3)}" ${O}/>`;
        for (let i = 0; i < 10; i++) s += `<path d="${blob(Math.floor(r() * 1e5), 86 + r() * 22, 30 + r() * 92, 4 + r() * 4, 3 + r() * 3, 6, 0.4)}" fill="${mixc(B.dirt, '#4a3a26', r() * 0.5)}" ${T}/>`;
        s += `<rect x="8" y="6" width="62" height="138" rx="4" fill="${mixc(B.dirt, '#3a2e1e', 0.4)}" ${O}/><rect x="14" y="12" width="50" height="126" rx="3" fill="#2a2016"/>`;
        s += `<path d="M15 13 V136 M15 13 H62" stroke="#000" stroke-width="9" opacity=".45"/><path d="M60 16 V134" stroke="#6a5434" stroke-width="2" opacity=".6"/>`;
        s += `${rod('M98 120 L112 40', 3.4, WD.pale, 1.2)}<path d="M108 30 L120 34 L116 52 L104 48Z" fill="${IRON[1]}" ${O}/>`;
        if (v % 2) s += `${rod('M30 140 V112 M48 140 V112', 2.2, WD.mid, 1)}${[118, 126, 134].map((y) => rod(`M30 ${y} H48`, 1.8, WD.pale, 0.8)).join('')}`;
        return svg(126, 150, s, 1.6);
      },
    },
    mortsafe: {
      // Grabgitter: eiserner Käfig über einem frischen Grab (gegen Grabräuber)
      cat: 'outdoor', label: tr('Grabgitter'), h: 16, tags: 'grabgitter käfig grab mortsafe cage grave',
      make: (v, B) => {
        let s = `<path d="${blob(v + 1, 36, 74, 26, 60, 10, 0.12)}" fill="${B.dirt}" stroke="${INK}" stroke-width="1.6" stroke-opacity=".7"/>`;
        s += `<rect x="9" y="9" width="58" height="130" rx="2" fill="none" stroke="#000" stroke-width="5" opacity=".18" transform="translate(4 4)"/>`;
        let bars = '';
        for (let x = 14; x <= 58; x += 8.8) bars += `M${f1(x)} 8 V140`;
        for (let y = 20; y < 136; y += 30) bars += `M8 ${y} H64`;
        s += `<path d="${bars}" stroke="${INK}" stroke-width="4"/><path d="${bars}" stroke="${IRON[1]}" stroke-width="2"/>`;
        s += `<rect x="6" y="6" width="60" height="134" rx="2" fill="none" stroke="${INK}" stroke-width="6"/><rect x="6" y="6" width="60" height="134" rx="2" fill="none" stroke="${IRON[0]}" stroke-width="3"/>`;
        for (const [x, y] of [[6, 6], [66, 6], [6, 140], [66, 140]]) s += `<circle cx="${x}" cy="${y}" r="4.5" fill="${IRON[2]}" ${T}/>`;
        return svg(72, 146, s, 1.2);
      },
    },
    mausoleum: {
      // Mausoleum von oben: Dach (Licht nach Drehung), vorn (unten) Säulenvorhalle mit Stufen; v: klassisch, gotisch, ägyptisch
      cat: 'outdoor', label: tr('Mausoleum'), h: 34, lit: true, block: true, tags: 'mausoleum gruft grabmal friedhof tomb crypt cemetery',
      make: (v, B, px, rot = 0) => {
        const st = v % 3;
        const col = st === 1 ? '#7b8088' : st === 2 ? '#c2b38a' : '#a9a690';
        let s = `<rect x="16" y="246" width="178" height="30" rx="2" fill="${STONE[1]}" ${O}/><path d="M20 254 H190 M24 264 H186" stroke="${STONE[3]}" stroke-width="1.2" opacity=".6"/>`;
        if (st === 2) {
          // Pylon: schräg zulaufendes Dach, Hohlkehle, geflügelte Sonne über der Tür
          s += poly([[14, 12], [196, 12], [186, 236], [24, 236]], shadeC(col, 0));
          s += poly([[14, 12], [196, 12], [176, 32], [34, 32]], shadeC(col, lf(0, -1, rot))) + poly([[186, 236], [24, 236], [40, 214], [170, 214]], shadeC(col, lf(0, 1, rot)));
          s += poly([[14, 12], [34, 32], [40, 214], [24, 236]], shadeC(col, lf(-1, 0, rot))) + poly([[196, 12], [176, 32], [170, 214], [186, 236]], shadeC(col, lf(1, 0, rot)));
          s += `<rect x="34" y="32" width="142" height="182" fill="${shadeC(col, 0.15)}" ${T}/><path d="M80 226 Q105 214 130 226" fill="none" stroke="#8a6a34" stroke-width="3"/><circle cx="105" cy="222" r="5" fill="#c9a24a" ${T}/>`;
        } else {
          s += gable(12, 10, 186, 220, col, rot, st === 1 ? 9 : 13);
          if (st === 1) for (const x of [12, 198]) for (const y of [40, 110, 180]) s += `<rect x="${x - 7}" y="${y}" width="14" height="22" rx="2" fill="${STONE[2]}" ${O}/>`;
          // Giebel vorn (Dreieck über der Vorhalle) und Akroter
          s += poly([[12, 230], [198, 230], [105, 204]], shadeC(col, 0.1 + lf(0, 1, rot) * 0.3)) + `<circle cx="105" cy="214" r="6" fill="${STONE[0]}" ${T}/>`;
        }
        for (const x of [36, 74, 136, 174]) s += `<circle cx="${x}" cy="240" r="9" fill="${STONE[0]}" ${O}/><circle cx="${x - 2}" cy="238" r="3.5" fill="#fff" opacity=".35"/>`;
        s += `<rect x="90" y="230" width="30" height="12" fill="#2a2420" ${T}/>`;
        return svg(210, 280, s, 1.4);
      },
    },
    lychgate: {
      // Friedhofstor mit Dach: Satteldach auf vier Pfosten (First längs der Mauer), Mauerstümpfe an den Enden, Sargstein
      cat: 'outdoor', label: tr('Friedhofstor'), h: 30, lit: true, tags: 'friedhofstor lychgate tor dach friedhof gate roof cemetery',
      make: (v, B, px, rot = 0) => {
        const col = ['#7a5a40', '#6c7175', '#b49a5a'][v % 3];
        let s = '';
        for (const x of [4, 178]) s += `<rect x="${x}" y="54" width="28" height="32" rx="2" fill="${STONE[1]}" ${O}/><path d="M${x + 2} 58 H${x + 26}" stroke="#fff" stroke-width="1.5" opacity=".35"/>`;
        s += `<rect x="70" y="58" width="70" height="24" rx="2" fill="${STONE[0]}" ${O}/>`;
        s += gable(28, 22, 154, 96, col, rot, v % 3 === 2 ? 15 : 10, WD.dark);
        // Bargeboards (Ortgang) und Pfostenköpfe
        s += `<path d="M28 22 V118 M182 22 V118" stroke="${WD.dark}" stroke-width="5"/>`;
        for (const [x, y] of [[36, 30], [174, 30], [36, 110], [174, 110]]) s += `<circle cx="${x}" cy="${y}" r="5" fill="${WD.dark}" ${O}/>`;
        return svg(210, 140, s, 1.4);
      },
    },
    yew: {
      // Eibe: sehr dunkle, dichte Krone in überlappenden Lappen, rotbrauner Stamm schimmert in der Mitte durch
      cat: 'nature', label: tr('Eibe'), size: 200, layer: 'top', tags: 'eibe baum friedhof yew tree churchyard',
      make: (v, B, px) => {
        const r = mulberry(v * 17 + 23);
        const pal = ['#132619', '#1d3523', '#28442d', '#355638'];
        let s = `<path d="${blob(v + 1, 100, 100, 92, 88, 14, 0.18)}" fill="${pal[0]}" ${O}/>`;
        for (let i = 0; i < 26; i++) {
          const a = r() * 6.283;
          const d = Math.sqrt(r()) * 70;
          const x = 100 + Math.cos(a) * d;
          const y = 100 + Math.sin(a) * d;
          const lit = -(Math.cos(a) * 0.6 + Math.sin(a) * 0.8) * (d / 70);
          s += `<path d="${blob(Math.floor(r() * 1e5), x, y, 18 + r() * 12, 15 + r() * 10, 9, 0.35)}" fill="${pal[lit > 0.2 ? 3 : lit > -0.2 ? 2 : 1]}" stroke="${pal[0]}" stroke-width="1.4"/>`;
        }
        let needles = '';
        for (let i = 0; i < 60; i++) {
          const x = 20 + r() * 160;
          const y = 20 + r() * 160;
          if (Math.hypot(x - 100, y - 100) > 84) continue;
          needles += `M${f1(x)} ${f1(y)} l${f1(4 + r() * 4)} ${f1((r() - 0.5) * 3)}`;
        }
        s += `<path d="${needles}" stroke="#5a7a4a" stroke-width="1" opacity=".45"/>`;
        s += `<path d="${blob(v + 9, 104, 106, 9, 7, 7, 0.4)}" fill="#7a4a34" stroke="${INK}" stroke-width="1.3" opacity=".85"/>`;
        return svg(px, px, `<g transform="scale(${f1(px / 200)})">${s}</g>`, 1.6);
      },
    },
    charnelHouse: {
      // Beinhaus: kleines Steinhaus mit Dach (Licht nach Drehung), vorn ein vergittertes Fenster mit Schädeln; v ungerade: Rundbau (Karner)
      cat: 'outdoor', label: tr('Beinhaus'), h: 30, lit: true, block: true, tags: 'beinhaus karner gebeine schädel ossuary charnel house bones skulls',
      make: (v, B, px, rot = 0) => {
        let s = '';
        if (v % 2) {
          // Rundbau mit Kegeldach aus Schiefer
          const c = 105;
          const R = 92;
          for (let i = 0; i < 16; i++) {
            const a0 = (i / 16) * 6.283;
            const a1 = ((i + 1) / 16) * 6.283;
            const am = (a0 + a1) / 2;
            s += `<path d="M${c} ${c} L${P(c + Math.cos(a0) * R, c + Math.sin(a0) * R)} A${R} ${R} 0 0 1 ${P(c + Math.cos(a1) * R, c + Math.sin(a1) * R)}Z" fill="${shadeC('#6c7175', lf(Math.cos(am), Math.sin(am), rot))}"/>`;
          }
          s += `<circle cx="${c}" cy="${c}" r="${R}" fill="none" ${O}/><circle cx="${c}" cy="${c}" r="9" fill="${STONE[1]}" ${O}/>`;
          s += `<rect x="80" y="190" width="50" height="18" rx="2" fill="#2a2420" ${O}/>${[90, 105, 120].map((x) => `<circle cx="${x}" cy="199" r="5" fill="#d9d3b8" ${T}/>`).join('')}<path d="M84 190 V208 M96 190 V208 M108 190 V208 M120 190 V208" stroke="${IRON[1]}" stroke-width="1.6"/>`;
          return svg(210, 214, s, 1.4);
        }
        s += gable(8, 8, 194, 186, '#7a6a5a', rot, 11);
        s += `<rect x="70" y="194" width="70" height="22" rx="2" fill="#2a2420" ${O}/>${[80, 94, 108, 122].map((x) => `<circle cx="${x + 4}" cy="205" r="5.4" fill="#d9d3b8" ${T}/><circle cx="${x + 2.5}" cy="204" r="1.2" fill="#2a2420"/><circle cx="${x + 5.5}" cy="204" r="1.2" fill="#2a2420"/>`).join('')}<path d="M74 194 V216 M88 194 V216 M102 194 V216 M116 194 V216 M130 194 V216" stroke="${IRON[1]}" stroke-width="1.8"/>`;
        return svg(210, 218, s, 1.4);
      },
    },
    watchHouse: {
      // Wachhäuschen: kleines Steinhaus mit Schieferdach und Schornstein, Fenster nach vorn (zu den Gräbern)
      cat: 'outdoor', label: tr('Wachhäuschen'), h: 26, lit: true, block: true, tags: 'wachhaus wachhäuschen friedhof grabräuber watch house',
      make: (v, B, px, rot = 0) => {
        let s = `<rect x="6" y="6" width="198" height="120" rx="3" fill="${STONE[2]}" ${O}/>`;
        s += gable(10, 10, 190, 112, ['#6c7175', '#7a5a40'][v % 2], rot, 10);
        s += `<rect x="150" y="26" width="18" height="18" fill="${STONE[1]}" ${O}/><rect x="155" y="31" width="8" height="8" fill="#2a2420"/>`;
        s += `<rect x="84" y="124" width="42" height="10" rx="2" fill="#3a3a44" ${O}/><path d="M98 124 V134 M112 124 V134" stroke="${WD.dark}" stroke-width="1.5"/>`;
        return svg(210, 140, s, 1.4);
      },
    },
    gravediggerHut: {
      // Totengräberhütte: Bretterschuppen mit Pultdach, angelehnte Werkzeuge, Schubkarre
      cat: 'outdoor', label: tr('Totengräberhütte'), h: 24, lit: true, block: true, tags: 'totengräber hütte schuppen werkzeug gravedigger hut shed tools',
      make: (v, B, px, rot = 0) => {
        const r = mulberry(v + 61);
        let s = '';
        const roofC = ['#7a6448', '#6a5a46'][v % 2];
        s += poly([[6, 8], [118, 8], [118, 170], [6, 170]], shadeC(roofC, lf(-1, 0, rot) * 0.6));
        for (let x = 12; x < 116; x += 13) s += `<path d="M${x} 10 V168" stroke="${WD.line}" stroke-width="1.2" opacity=".7"/>`;
        s += `<path d="M6 8 H118 V170 H6Z" fill="none" stroke="${INK}" stroke-width="2.4"/><path d="M118 8 V170" stroke="${WD.dark}" stroke-width="6"/>`;
        s += grain(10, 12, 104, 154, v + 9, true);
        // Werkzeug an der Wand (Schaufeln, Hacke), Schubkarre davor
        s += `${rod('M126 30 L136 100', 3, WD.pale, 1.1)}<path d="M132 92 L144 96 L140 112 L128 108Z" fill="${IRON[1]}" ${T}/>${rod('M126 118 L134 168', 3, WD.pale, 1.1)}${rod('M128 124 L118 120', 3, IRON[1], 1)}`;
        s += `<g transform="translate(30 176) rotate(${f1(-8 + r() * 16)})"><rect x="0" y="0" width="44" height="30" rx="5" fill="${WD.mid}" ${O}/><path d="M4 8 H40" stroke="${WD.line}" stroke-width="1"/>${rod('M44 8 L66 4 M44 22 L66 26', 2.6, WD.pale, 1)}<circle cx="-4" cy="15" r="7" fill="${WD.dark}" ${O}/></g>`;
        return svg(150, 210, s, 1.4);
      },
    },
    calvary: {
      // Kalvarienkreuz: gestufter Sockel, darauf das Kreuz mit langem Schatten
      cat: 'outdoor', label: tr('Kalvarienkreuz'), h: 40, tags: 'kalvarienkreuz kreuz friedhof sockel calvary cross churchyard',
      make: (v) => {
        let s = `<rect x="6" y="6" width="128" height="128" rx="3" fill="${STONE[2]}" ${O}/><rect x="22" y="22" width="96" height="96" rx="2" fill="${STONE[1]}" ${O}/><rect x="40" y="40" width="60" height="60" rx="2" fill="${STONE[0]}" ${O}/>`;
        s += `<path d="M8 8 H132 M24 24 H116 M42 42 H98" stroke="#fff" stroke-width="2" opacity=".35"/><path d="M132 8 V132 H8 M116 24 V116 H24" stroke="#000" stroke-width="2" opacity=".2"/>`;
        s += `<path d="M64 12 H76 V58 H108 V70 H76 V116 H64 V70 H32 V58 H64Z" fill="#000" opacity=".25" transform="translate(7 9)"/><path d="M64 14 H76 V58 H106 V70 H76 V114 H64 V70 H34 V58 H64Z" fill="${v % 2 ? WD.dark : STONE[0]}" ${O}/><path d="M66 16 V58 M36 60 H64" stroke="#fff" stroke-width="1.6" opacity=".4"/>`;
        return svg(140, 140, s, 1.6);
      },
    },
    stile: {
      // Mauerstiege: drei Steinplatten über die Mauer
      cat: 'outdoor', label: tr('Mauerstiege'), h: 6, tags: 'mauerstiege stiege überstieg stile steps wall',
      make: () => {
        let s = '';
        for (const [y, c] of [[4, 2], [24, 1], [44, 0]]) s += `<rect x="12" y="${y}" width="46" height="22" rx="3" fill="${STONE[c]}" ${O}/><path d="M14 ${y + 20} H56" stroke="#000" stroke-width="3" opacity=".2"/>`;
        return svg(70, 70, s, 1.4);
      },
    },
    lowWall: {
      // Niedrige Mauer (Stück von zwei Feldern, Länge frei skalierbar): v % 3 Bruchstein, gemauert mit Deckplatten, bemoost
      cat: 'outdoor', label: tr('Niedrige Mauer'), h: 9, tags: 'mauer niedrig bruchstein friedhofsmauer low wall stone wall drystone',
      make: (v) => {
        const st = v % 3;
        const r = mulberry(v * 5 + 17);
        let s = `<rect x="1" y="4" width="138" height="20" rx="4" fill="${STONE[3]}" ${O}/>`;
        if (st === 1) {
          for (let x = 2; x < 138; x += 23) s += `<rect x="${f1(x)}" y="3" width="22" height="22" rx="2" fill="${STONE[(x / 23) % 2 ? 0 : 1]}" ${T}/>`;
          s += `<path d="M2 6 H138" stroke="#fff" stroke-width="1.6" opacity=".35"/>`;
        } else {
          for (let x = 2; x < 136; ) {
            const w = 9 + r() * 11;
            for (const y of [5, 14]) s += `<rect x="${f1(x + (y === 14 ? w * 0.4 : 0))}" y="${y}" width="${f1(Math.min(w, 137 - x))}" height="${f1(7 + r() * 2)}" rx="2.5" fill="${STONE[Math.floor(r() * 3)]}" ${T}/>`;
            x += w + 0.5;
          }
          if (st === 2) for (let i = 0; i < 6; i++) s += `<path d="${blob(Math.floor(r() * 1e5), 8 + r() * 124, 8 + r() * 12, 6 + r() * 6, 3 + r() * 3, 6, 0.5)}" fill="#5f7a3e" opacity=".75"/>`;
        }
        return svg(140, 28, s, 1.2);
      },
    },

    // --- Heer- und Belagerungslager -----------------------------------------------------------------------------------
    tentSquare: {
      // Mannschaftszelt (acht Mann): niedriges Firstzelt aus Leder, Eingang unten; v gerade: Klappe offen
      cat: 'outdoor', label: tr('Mannschaftszelt'), h: 16, tags: 'zelt mannschaftszelt lederzelt lager tent contubernium camp',
      make: (v) => {
        const c = LEATHER[Math.floor(v / 2) % LEATHER.length];
        let s = '';
        for (const [x, y] of [[8, 14], [132, 14], [8, 126], [132, 126], [70, 4], [70, 136]]) s += `<path d="M${x} ${y} L${70 + (x - 70) * 0.7} ${70 + (y - 70) * 0.72}" stroke="${INK}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="2.6" fill="${WD.dark}" ${T}/>`;
        s += poly([[22, 16], [70, 16], [70, 124], [22, 124]], mixc(c, '#fffbe8', 0.16)) + poly([[70, 16], [118, 16], [118, 124], [70, 124]], mixc(c, '#1e1a14', 0.22));
        s += `<path d="M22 16 H118 V124 H22Z" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M70 14 V126" stroke="${INK}" stroke-width="3"/>`;
        // Nähte der Lederbahnen
        s += `<path d="M22 44 H118 M22 72 H118 M22 100 H118" stroke="#000" stroke-width="1" opacity=".22"/>`;
        s += v % 2 ? `<path d="M58 124 L70 112 L82 124" fill="${mixc(c, '#1e1a14', 0.35)}" ${T}/>` : `<path d="M56 124 L70 104 L84 124Z" fill="#2a2016" ${T}/>`;
        return svg(140, 140, s, 1.4);
      },
    },
    pavilion: {
      // Pavillon eines Herrn: gestreiftes Tuch, gezackter Behang, Wimpel; v gerade rund (3 × 3), ungerade länglich (3 × 4)
      cat: 'outdoor', label: tr('Pavillon'), h: 28, tags: 'pavillon zelt prunkzelt banner lager pavilion tent camp',
      make: (v) => {
        const [c1, c2] = [['#d9d0b4', '#8a3a34'], ['#d9d0b4', '#3e5a7a'], ['#c9b06a', '#4f6a4a'], ['#d9d0b4', '#6a4a7a']][Math.floor(v / 2) % 4];
        const round = v % 2 === 0;
        const W = 210;
        const H = round ? 210 : 280;
        const cx = W / 2;
        const cy = H / 2;
        const rx = 92;
        const ry = round ? 92 : 126;
        let s = '';
        // Behang (Zacken) und Abspannleinen
        let sc = '';
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * 6.283;
          const x = cx + Math.cos(a) * (rx + 6);
          const y = cy + Math.sin(a) * (ry + 6);
          sc += `<circle cx="${f1(x)}" cy="${f1(y)}" r="7" fill="${i % 2 ? c1 : c2}" ${T}/>`;
          if (i % 3 === 0) s += `<path d="M${P(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)} L${P(cx + Math.cos(a) * (rx + 16), cy + Math.sin(a) * (ry + 16))}" stroke="${INK}" stroke-width="1.4"/>`;
        }
        s += sc;
        const n = 16;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * 6.283;
          const a1 = ((i + 1) / n) * 6.283;
          const am = (a0 + a1) / 2;
          const lit = -(Math.cos(am) * 0.6 + Math.sin(am) * 0.8);
          const base = i % 2 ? c1 : c2;
          const col = lit > 0 ? mixc(base, '#fffbe8', lit * 0.2) : mixc(base, '#1e1a14', -lit * 0.25);
          s += `<path d="M${cx} ${cy - (round ? 0 : 30)} L${P(cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry)} A${rx} ${ry} 0 0 1 ${P(cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry)}Z" fill="${col}"/>`;
          if (!round) s += `<path d="M${cx} ${cy + 30} L${P(cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry)} A${rx} ${ry} 0 0 1 ${P(cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry)}Z" fill="${col}" opacity=".5"/>`;
        }
        s += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" ${O}/>`;
        if (!round) s += `<path d="M${cx} ${cy - 30} V${cy + 30}" stroke="${INK}" stroke-width="2.4"/>`;
        s += `<circle cx="${cx}" cy="${cy - (round ? 0 : 30)}" r="7" fill="#c9a24a" ${O}/>${round ? '' : `<circle cx="${cx}" cy="${cy + 30}" r="6" fill="#c9a24a" ${O}/>`}`;
        s += `<path d="M${cx} ${cy - (round ? 0 : 30)} q14 -6 28 0 q-14 6 -28 10Z" fill="${c2}" ${T}/>`;
        return svg(W, H, s, 1.6);
      },
    },
    commandTent: {
      // Feldherrenzelt (6 × 4): großes Firstzelt mit Vordach, vorn offen – darunter Kartentisch und Stühle
      cat: 'outdoor', label: tr('Feldherrenzelt'), h: 30, tags: 'feldherrenzelt kommandozelt hauptquartier zelt praetorium command tent headquarters',
      make: (v) => {
        const c = ['#d9d0b4', '#c9bc94', '#bdb08e'][v % 3];
        const trim = ['#8a3a34', '#3e5a7a', '#6a4a7a'][v % 3];
        let s = '';
        for (const x of [20, 120, 220, 320, 400]) for (const y of [8, 272]) s += `<path d="M${x} ${y} L${70 + (x - 70) * 0.85} ${y === 8 ? 26 : 250}" stroke="${INK}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="3" fill="${WD.dark}" ${T}/>`;
        // Zeltdach (hinten zwei Drittel), First quer
        s += poly([[24, 24], [396, 24], [396, 102], [24, 102]], mixc(c, '#fffbe8', 0.14)) + poly([[24, 102], [396, 102], [396, 180], [24, 180]], mixc(c, '#1e1a14', 0.2));
        s += `<path d="M24 24 H396 V180 H24Z" fill="none" stroke="${INK}" stroke-width="2.6"/><path d="M20 102 H400" stroke="${INK}" stroke-width="3"/>`;
        s += `<path d="M24 34 H396 M24 170 H396" stroke="${trim}" stroke-width="5"/>`;
        // Vordach vorn offen: Stangen, Teppich, Kartentisch, Stühle
        s += `<rect x="60" y="180" width="300" height="78" fill="${mixc(c, '#1e1a14', 0.08)}" opacity=".45" ${T}/>`;
        s += `<rect x="150" y="194" width="120" height="54" rx="2" fill="#7a2d32" ${T}/><rect x="158" y="200" width="104" height="42" fill="none" stroke="#c9a24a" stroke-width="1.6"/>`;
        s += `<rect x="168" y="200" width="84" height="40" rx="3" fill="${WD.mid}" ${O}/><path d="M176 206 H244 V234 H176Z" fill="#d9cfa8" ${T}/><path d="M184 214 Q200 208 214 220 T238 222" fill="none" stroke="#7a5a3a" stroke-width="1.4"/>`;
        for (const [x, y] of [[156, 220], [264, 220], [210, 252]]) s += `<rect x="${x - 10}" y="${y - 10}" width="20" height="20" rx="3" fill="${WD.dark}" ${O}/>`;
        for (const x of [60, 160, 260, 360]) s += `<circle cx="${x}" cy="258" r="6" fill="${WD.dark}" ${O}/>`;
        s += `<path d="M60 258 H360" stroke="${INK}" stroke-width="1.4"/>`;
        return svg(420, 280, s, 1.6);
      },
    },
    standards: {
      // Feldzeichen: Adler und Feldzeichen auf einem kleinen Altarsockel
      cat: 'outdoor', label: tr('Feldzeichen'), h: 40, tags: 'feldzeichen standarte adler legion standards eagle',
      make: () => {
        let s = `<rect x="10" y="12" width="50" height="46" rx="3" fill="${STONE[1]}" ${O}/><path d="M12 14 H58" stroke="#fff" stroke-width="2" opacity=".35"/>`;
        s += `<path d="M35 20 l-22 -8 l8 14 l-8 8 l22 -4 l22 4 l-8 -8 l8 -14Z" fill="#c9a24a" ${O}/><circle cx="35" cy="26" r="5" fill="#e0c060" ${T}/>`;
        for (const x of [16, 54]) s += `<circle cx="${x}" cy="50" r="6" fill="#a8483a" ${O}/><circle cx="${x}" cy="50" r="2.5" fill="#c9a24a"/>`;
        return svg(70, 70, s, 1.2);
      },
    },
    trebuchet: {
      // Tribok von oben (Wurfrichtung oben): Bockgestell, langer Wurfarm, Gegengewichtskasten, Schlinge mit Stein;
      // v gerade gespannt (Arm nach hinten am Boden), ungerade abgeschossen (Arm nach vorn)
      cat: 'outdoor', label: tr('Tribok'), h: 46, tags: 'tribok blide trebuchet katapult belagerung siege engine',
      make: (v) => {
        const cocked = v % 2 === 0;
        let s = '';
        // Grundrahmen (Kreuzschwellen) und Böcke
        s += `<rect x="40" y="200" width="200" height="300" rx="4" fill="none" stroke="${INK}" stroke-width="20"/><rect x="40" y="200" width="200" height="300" rx="4" fill="none" stroke="${WD.dark}" stroke-width="14"/>`;
        s += `${rod('M40 350 H240', 12, WD.mid, 2)}${rod('M140 200 V500', 12, WD.mid, 2)}`;
        s += `${rod('M60 220 L130 350 M220 220 L150 350 M60 480 L130 350 M220 480 L150 350', 9, WD.pale, 1.8)}`;
        s += `<rect x="22" y="336" width="236" height="28" rx="4" fill="${WD.dark}" ${O}/>`;
        // Wurfarm mit Gegengewicht
        if (cocked) {
          s += `<rect x="86" y="236" width="108" height="96" rx="4" fill="${WD.mid}" ${O}/>${[256, 280, 304].map((y) => `<path d="M90 ${y} H190" stroke="${WD.line}" stroke-width="1.5"/>`).join('')}<path d="${blob(9, 140, 284, 36, 28, 9, 0.3)}" fill="${STONE[2]}" ${T}/>`;
          s += rod('M140 300 L140 670', 11, WD.top, 2);
          s += `${rod('M140 670 Q120 690 140 694 Q160 690 140 670', 2, '#b5aa85', 1)}<circle cx="140" cy="688" r="9" fill="${STONE[1]}" ${O}/>`;
        } else {
          s += `<rect x="86" y="370" width="108" height="96" rx="4" fill="${WD.mid}" ${O}/>${[390, 414, 438].map((y) => `<path d="M90 ${y} H190" stroke="${WD.line}" stroke-width="1.5"/>`).join('')}`;
          s += rod('M140 420 L140 20', 11, WD.top, 2);
          s += rod('M140 20 Q160 40 150 70', 2, '#b5aa85', 1);
        }
        s += `<circle cx="140" cy="350" r="12" fill="${IRON[1]}" ${O}/>`;
        // Winde am hinteren Ende
        s += `<rect x="96" y="508" width="88" height="22" rx="4" fill="${WD.dark}" ${O}/>${rod('M92 519 H70 M188 519 H210', 5, WD.pale, 1.4)}`;
        return svg(280, 700, s, 2);
      },
    },
    mantlet: {
      // Setzschild: Bohlenwand, nach hinten abgestützt, kleine Räder
      cat: 'outdoor', label: tr('Setzschild'), h: 22, tags: 'setzschild pavese schutzwand belagerung mantlet pavise shield wall',
      make: (v) => {
        let s = `${rod('M30 22 L22 50 M110 22 L118 50 M70 22 V48', 4, WD.dark, 1.4)}`;
        for (const x of [14, 126]) s += `<rect x="${x - 6}" y="2" width="12" height="20" rx="3" fill="${WD.dark}" ${O}/>`;
        s += `<rect x="4" y="8" width="132" height="16" rx="2" fill="${WD.mid}" ${O}/>`;
        for (let x = 4; x < 136; x += 16.5) s += `<path d="M${f1(x)} 9 V23" stroke="${WD.line}" stroke-width="1.2"/>`;
        s += `<path d="M6 10 H134" stroke="${WD.pale}" stroke-width="1.6" opacity=".6"/><path d="M40 8 V24 M100 8 V24" stroke="${IRON[1]}" stroke-width="2.6"/>`;
        if (v % 2) s += `<path d="M60 9 L66 23 M84 9 L78 23" stroke="${IRON[2]}" stroke-width="1.4"/>`;
        return svg(140, 56, s, 1.2);
      },
    },
    chevalDeFrise: {
      // Spanischer Reiter: Stamm mit gekreuzten, angespitzten Pfählen
      cat: 'outdoor', label: tr('Spanischer Reiter'), h: 16, tags: 'spanischer reiter pfähle sperre hindernis cheval de frise stakes obstacle',
      make: (v) => {
        const r = mulberry(v + 29);
        let s = '';
        for (let x = 18; x <= 194; x += 22) {
          const a = (r() - 0.5) * 0.3;
          for (const sg of [-1, 1]) {
            const tx = x + Math.sin(a) * 26 * sg + sg * 6;
            const ty = 35 - Math.cos(a) * 30 * sg;
            s += `<path d="M${x} 35 L${f1(tx)} ${f1(ty)}" stroke="${INK}" stroke-width="7.6" stroke-linecap="round"/><path d="M${x} 35 L${f1(tx)} ${f1(ty)}" stroke="${sg > 0 ? WD.pale : WD.mid}" stroke-width="4.8" stroke-linecap="round"/><circle cx="${f1(tx)}" cy="${f1(ty)}" r="1.8" fill="#e0d4a8"/>`;
          }
        }
        s += `<rect x="4" y="28" width="202" height="14" rx="7" fill="${WD.dark}" ${O}/><path d="M12 33 H198" stroke="${WD.pale}" stroke-width="1" opacity=".5"/>`;
        return svg(210, 70, s, 1.6);
      },
    },
    stakePit: {
      // Fallgrube: Grube mit angespitzten Pfählen; v ungerade mit Zweigen abgedeckt
      cat: 'outdoor', label: tr('Fallgrube'), h: 0, layer: 'rug', tags: 'fallgrube grube pfahl lilien falle pit trap stake lilia',
      make: (v, B) => {
        const r = mulberry(v + 37);
        let s = `<path d="${blob(v + 2, 35, 35, 28, 28, 10, 0.2)}" fill="${mixc(B.dirt, '#3a2e1e', 0.35)}" ${O}/><path d="${blob(v + 3, 35, 36, 20, 20, 9, 0.25)}" fill="#1e1810"/>`;
        if (v % 2) {
          for (let i = 0; i < 12; i++) {
            const a = r() * 3.14;
            s += rod(`M${P(35 - Math.cos(a) * 26, 35 - Math.sin(a) * 26)} L${P(35 + Math.cos(a) * 26, 35 + Math.sin(a) * 26)}`, 2, ['#7a6446', '#8a7049', '#5f6a3e'][i % 3], 0.8);
          }
        } else s += `<circle cx="35" cy="36" r="5" fill="${WD.pale}" ${O}/><circle cx="35" cy="36" r="1.8" fill="#e0d4a8"/>`;
        return svg(70, 70, s, 1.2);
      },
    },
    ammoPile: {
      // Steinkugeln: Haufen behauener Kugeln für Tribok oder Blide
      cat: 'outdoor', label: tr('Steinkugeln'), h: 12, tags: 'steinkugeln munition kugeln tribok ammunition stone balls',
      make: (v) => {
        const r = mulberry(v + 43);
        let s = `<path d="${blob(v, 35, 37, 30, 26, 9, 0.2)}" fill="#000" opacity=".15"/>`;
        const balls = [[24, 28], [40, 24], [52, 38], [30, 44], [46, 50], [20, 46], [36, 34]];
        for (const [x, y] of balls) {
          const c = STONE[Math.floor(r() * 3)];
          s += `<circle cx="${x}" cy="${y}" r="9.5" fill="${c}" ${O}/><circle cx="${x - 3}" cy="${y - 3}" r="3.2" fill="#fff" opacity=".35"/>`;
        }
        return svg(70, 70, s, 1.2);
      },
    },
    latrine: {
      // Latrine: Graben mit Sitzbohle, dahinter ein Flechtzaun
      cat: 'outdoor', label: tr('Latrine'), h: 10, tags: 'latrine abort graben toilette latrine trench privy',
      make: (v, B) => {
        let s = `<rect x="8" y="22" width="264" height="30" rx="8" fill="${mixc(B.dirt, '#3a2e1e', 0.4)}" ${O}/><rect x="16" y="28" width="248" height="18" rx="5" fill="#2a2016"/>`;
        s += `<rect x="10" y="30" width="260" height="10" rx="2" fill="${WD.mid}" ${O}/>${[50, 110, 170, 230].map((x) => `<ellipse cx="${x}" cy="35" rx="7" ry="3.5" fill="#1e1810"/>`).join('')}`;
        // Flechtzaun
        s += `<path d="M6 10 H274" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M6 10 H274" stroke="#8a7049" stroke-width="5" stroke-linecap="round"/>`;
        let wv = '';
        for (let x = 10; x < 272; x += 10) wv += `M${x} 7 q5 3 10 0`;
        s += `<path d="${wv}" fill="none" stroke="${WD.dark}" stroke-width="1.2"/>`;
        for (let x = 10; x < 276; x += 44) s += `<circle cx="${x}" cy="10" r="4" fill="${WD.dark}" ${T}/>`;
        if (v % 2) s += `<rect x="232" y="54" width="34" height="12" rx="2" fill="${WD.pale}" ${T}/>`;
        return svg(280, 70, s, 1.2);
      },
    },

    // --- Arena --------------------------------------------------------------------------------------------------------
    seatRows: {
      // Sitzstufen: zwei steinerne Reihen (oben die höhere), als Ringstück (oben breiter); v % 8 Verjüngung, ⌊v / 8⌋ Ton
      cat: 'outdoor', label: tr('Sitzstufen'), h: 0, layer: 'rug', tags: 'sitzstufen ränge tribüne arena amphitheater seats tiers stands',
      make: (v) => {
        const taper = 1 + (v % 8) * 0.04;
        const tone = Math.floor(v / 8) % 2;
        const W = 140;
        const inner = W / taper;
        const xi = (W - inner) / 2;
        const lerpX = (t, side) => (side ? W - xi * t : xi * t);
        // t = 1 unten (innen), 0 oben (außen)
        const row = (y0, y1, c) => poly([[lerpX(y0 / 70, 0), y0], [lerpX(y0 / 70, 1), y0], [lerpX(y1 / 70, 1), y1], [lerpX(y1 / 70, 0), y1]], c, 'stroke="none"');
        const c0 = tone ? '#c4bfa4' : '#bab59a';
        let s = row(0, 35, mixc(c0, '#fffbe8', 0.1)) + row(35, 70, c0);
        // Stufenkanten: Schatten unter jeder Sitzkante, helle Oberkante
        for (const y of [4, 39]) s += `<path d="M${f1(lerpX(y / 70, 0))} ${y} H${f1(lerpX(y / 70, 1))}" stroke="#fff" stroke-width="1.6" opacity=".45"/>`;
        for (const y of [33, 68]) s += `<path d="M${f1(lerpX(y / 70, 0))} ${y} H${f1(lerpX(y / 70, 1))}" stroke="#000" stroke-width="5" opacity=".28"/>`;
        // Fugen zwischen den Steinblöcken
        let j = '';
        for (const [y0, y1, off] of [[2, 32, 0], [37, 67, 0.5]]) for (let i = 1; i < 4; i++) {
          const t = (i - off * (i % 2)) / 4;
          j += `M${f1(lerpX(y0 / 70, 0) + (lerpX(y0 / 70, 1) - lerpX(y0 / 70, 0)) * t)} ${y0} L${f1(lerpX(y1 / 70, 0) + (lerpX(y1 / 70, 1) - lerpX(y1 / 70, 0)) * t)} ${y1}`;
        }
        s += `<path d="${j}" stroke="${STONE[3]}" stroke-width="1" opacity=".55"/>`;
        return svgF(W, 70, s, 0.8);
      },
    },
    imperialBox: {
      // Ehrenloge: Baldachin (gestreift, Fransen) über einer Plattform, vorn Brüstung mit Tuchbehang, Sessel
      cat: 'outdoor', label: tr('Ehrenloge'), h: 26, tags: 'ehrenloge loge kaiserloge baldachin arena imperial box canopy',
      make: (v) => {
        const [c1, c2] = [['#6a2a4a', '#c9a24a'], ['#7a2d32', '#d9c690'], ['#2f4a6a', '#c9a24a']][v % 3];
        let s = `<rect x="8" y="8" width="264" height="194" rx="3" fill="${STONE[1]}" ${O}/><rect x="20" y="150" width="240" height="30" fill="${STONE[0]}" ${T}/>`;
        for (const x of [80, 140, 200]) s += `<rect x="${x - 16}" y="152" width="32" height="26" rx="5" fill="${WD.dark}" ${O}/><rect x="${x - 11}" y="156" width="22" height="16" rx="3" fill="${c1}"/>`;
        // Baldachin
        s += `<rect x="16" y="14" width="248" height="128" rx="2" fill="${c1}" ${O}/>`;
        for (let x = 16; x < 264; x += 31) s += `<rect x="${x}" y="14" width="15.5" height="128" fill="${c2}" opacity=".55"/>`;
        s += `<path d="M16 78 H264" stroke="#000" stroke-width="2" opacity=".25"/><rect x="16" y="14" width="248" height="64" fill="#fff" opacity=".08"/>`;
        let fr = '';
        for (let x = 20; x < 262; x += 12) fr += `<path d="M${x} 142 l6 9 l6 -9Z" fill="${c2}" ${T}/>`;
        s += fr;
        for (const [x, y] of [[16, 14], [264, 14], [16, 142], [264, 142]]) s += `<circle cx="${x}" cy="${y}" r="6" fill="#c9a24a" ${O}/>`;
        // Brüstung mit Behang vorn
        s += `<rect x="8" y="190" width="264" height="14" rx="2" fill="${STONE[2]}" ${O}/><path d="M60 204 h50 l-6 6 h-38Z M170 204 h50 l-6 6 h-38Z" fill="${c1}" ${T}/>`;
        return svg(280, 214, s, 1.4);
      },
    },
    beastCage: {
      // Tierkäfig: schwerer Holzwagen mit Eisengitter, Räder an den Seiten, Schiebetür vorn (unten)
      cat: 'outdoor', label: tr('Tierkäfig'), h: 26, tags: 'tierkäfig käfigwagen raubtier arena beast cage wagon',
      make: (v) => {
        let s = '';
        for (const [x, y] of [[2, 28], [124, 28], [2, 88], [124, 88]]) s += `<rect x="${x}" y="${y}" width="14" height="30" rx="4" fill="${WD.dark}" ${O}/>`;
        s += `<rect x="14" y="10" width="112" height="120" rx="3" fill="${WD.mid}" ${O}/><rect x="24" y="20" width="92" height="100" fill="#2a2016"/>`;
        s += `<path d="${blob(v + 5, 70, 74, 26, 20, 9, 0.3)}" fill="${['#8a6a3a', '#5a5048', '#a8875a'][v % 3]}" opacity=".85"/>`;
        let bars = '';
        for (let x = 30; x <= 112; x += 10) bars += `M${x} 20 V120`;
        s += `<path d="${bars}" stroke="${INK}" stroke-width="4"/><path d="${bars}" stroke="${IRON[0]}" stroke-width="2"/><path d="M24 46 H116 M24 94 H116" stroke="${IRON[1]}" stroke-width="3"/>`;
        s += `<rect x="40" y="120" width="60" height="14" rx="2" fill="${IRON[1]}" ${O}/>${rod('M70 134 V150', 3, IRON[2], 1)}`;
        s += `<path d="M16 12 H124" stroke="${WD.pale}" stroke-width="2" opacity=".6"/>`;
        return svg(140, 150, s, 1.4);
      },
    },
    liftTrapdoor: {
      // Aufzugsfalltür im Sand: bündige Bohlenklappe mit Eisenbändern; v ungerade offen – dunkler Schacht, Käfig steigt herauf
      cat: 'outdoor', label: tr('Aufzugsfalltür'), h: 0, layer: 'rug', tags: 'falltür aufzug hypogäum arena trapdoor lift hatch',
      make: (v) => {
        let s = `<rect x="4" y="4" width="132" height="132" rx="3" fill="${STONE[2]}" ${O}/>`;
        if (v % 2) {
          s += `<rect x="14" y="14" width="112" height="112" fill="#120e0a" ${T}/><path d="M15 125 V15 H125" stroke="#000" stroke-width="10" opacity=".5"/>`;
          let bars = '';
          for (let x = 34; x <= 106; x += 12) bars += `M${x} 34 V106`;
          s += `<rect x="30" y="30" width="80" height="80" fill="none" stroke="${IRON[1]}" stroke-width="4"/><path d="${bars}" stroke="${IRON[2]}" stroke-width="2.4"/>${rod('M20 20 L30 30 M120 20 L110 30', 1.6, '#b5aa85', 0.8)}`;
        } else {
          for (let x = 14; x < 126; x += 22.4) s += `<rect x="${f1(x)}" y="14" width="21.4" height="112" fill="${[WD.top, WD.mid, '#8a7049'][Math.round(x) % 3]}" ${T}/>`;
          s += grain(14, 14, 112, 112, v + 3, true);
          s += `<path d="M14 36 H126 M14 104 H126" stroke="${IRON[1]}" stroke-width="5"/><circle cx="70" cy="70" r="7" fill="none" stroke="${IRON[2]}" stroke-width="3"/>`;
        }
        return svg(140, 140, s, 1.2);
      },
    },
  };
}
