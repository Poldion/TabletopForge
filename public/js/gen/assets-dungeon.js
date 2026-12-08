// Kartenbauer: Gegenstände für den Generator „dungeon“ (gen/dungeon.js) im Stil des Katalogs – siehe mb-assets2.js
// (Dungeon) und mb-assets5.js als Vorbild (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben).
// Stücke mit Varianten in der Größe (Podest, Becken, Überflutung, Rinne, Spalte, Schacht, Gleise): die Maße je
// Variante stehen auch in gen/dungeon-core.js (VSIZE, VLEN, ownSize) – beide Listen müssen zusammenpassen.
import { tr } from '../i18n.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function dungeonAssets(h) {
  const { svg, svgF, O, T, WD, grain, smoothPath, f1, INK, LIGHT, mulberry } = h;
  const C = 70;
  // Stein: hell, mittel, dunkel, Linie – unter der Erde etwas gedämpft wie die übrigen Steinstücke dort
  const STONE = ['#bdbc9d', '#a9a88a', '#8f8e74', '#5a594a'];
  const DEEP = ['#a5a488', '#939278', '#7c7b65', '#4e4d40'];
  const st = (B) => (B && B.solid ? DEEP : STONE);
  const iron = ['#8a897e', '#6c6b64', '#4a4944', '#2a2622'];
  const DAIS = [[3, 2], [4, 2], [5, 3], [4, 3], [6, 3], [7, 3], [8, 4], [3, 3]];
  const BASIN = [[4, 3], [5, 4], [6, 4], [7, 5], [8, 5], [9, 6], [10, 6], [6, 6]];
  const FLOOD = [[3, 3], [4, 3], [5, 4], [6, 5], [8, 5], [9, 7], [11, 8], [13, 9]];
  const SHAFT = [[2, 3], [2, 2], [3, 3], [2, 4]];
  // Kanalisation: Abwasser (dunkel … hell), Schaum, Schlamm (dunkel … hell)
  const SEW = ['#222e27', '#2c3a30', '#3a4a3b', '#5a6a52'];
  const SFOAM = '#9aa486';
  const MUD = ['#4e4536', '#5f5443', '#776a52', '#8c7e62'];
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  /** Linie mit dunkler Kontur (Stange, Kette, Balken). */
  const rod = (d, w, col, o = 1.3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  /**
   * Welche Bildseiten liegen im Schatten? rot = Drehung auf der Karte. Liefert für oben, rechts, unten, links einen
   * Wert −1 (im Licht) … 1 (abgewandt).
   */
  const shade = (rot) => {
    const a = ((rot || 0) * Math.PI) / 180;
    return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([nx, ny]) => (nx * Math.cos(a) - ny * Math.sin(a)) * LIGHT[0] + (nx * Math.sin(a) + ny * Math.cos(a)) * LIGHT[1]);
  };
  /** Fugen eines Plattenbodens im Rechteck (versetzte Reihen). */
  const flags = (x, y, w, hh, size, col, seed) => {
    const r = mulberry(seed);
    let d = '';
    for (let yy = y + size; yy < y + hh - 4; yy += size) d += `M${f1(x + 2)} ${f1(yy)} H${f1(x + w - 2)}`;
    let row = 0;
    for (let yy = y; yy < y + hh - 4; yy += size, row++) {
      for (let xx = x + (row % 2 ? size * 0.5 : size) + r() * 6; xx < x + w - 6; xx += size * (0.9 + r() * 0.5)) d += `M${f1(xx)} ${f1(yy + 1)} V${f1(Math.min(y + hh - 1, yy + size - 1))}`;
    }
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="1" opacity=".55"/>`;
  };
  /** Unregelmäßige Kante längs einer Strecke (für Spalte, Bruchkanten): Punkte von (x0, y) nach (x1, y). */
  const ragged = (r, x0, x1, y, amp, step = 9) => {
    const pts = [];
    for (let x = x0; x <= x1 + 0.1; x += step * (0.7 + r() * 0.6)) pts.push([Math.min(x, x1), y + (r() - 0.5) * 2 * amp]);
    return pts;
  };
  const poly = (pts) => `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L')}Z`;

  return {
    // --- Höhenstufen -----------------------------------------------------------------------------------------------
    dais: {
      // Podest an der Wand: Bildoberseite = Wand, vorn zwei Stufen; Schlagschatten auf der Seite vom Licht weg
      cat: 'dungeon', label: tr('Podest'), h: 0, layer: 'rug', lit: true,
      make: (v, B, px, rot) => {
        const [a, b] = DAIS[v % DAIS.length];
        const W = a * C;
        const H = b * C;
        const s = st(B);
        const sh = shade(rot);
        const m = 7; // Rand für den Schatten
        let out = '';
        // Schlagschatten auf den Boden (Seiten vom Licht weg)
        const shadowSides = [[m, 0, W - 2 * m, m], [W - m, m, m, H - 2 * m], [m, H - m, W - 2 * m, m], [0, m, m, H - 2 * m]];
        sh.forEach((k, i) => {
          if (k > 0.15) out += `<rect x="${shadowSides[i][0] + (i % 2 ? 0 : 4)}" y="${shadowSides[i][1] + (i % 2 ? 4 : 0)}" width="${shadowSides[i][2]}" height="${shadowSides[i][3]}" fill="#000" opacity="${f1(0.12 + k * 0.16)}"/>`;
        });
        const top = H - m - 30;
        // Stufen vorn (unten), über die ganze Breite, nach vorn breiter
        out += `<rect x="${m}" y="${H - m - 30}" width="${W - 2 * m}" height="30" rx="2" fill="${s[2]}" ${O}/>`;
        out += `<rect x="${m + 3}" y="${H - m - 30}" width="${W - 2 * m - 6}" height="15" fill="${s[1]}" stroke="${s[3]}" stroke-width="1.2"/>`;
        out += `<path d="M${m + 3} ${H - m - 15} H${W - m - 3}" stroke="${s[0]}" stroke-width="1.6" opacity=".8"/>`;
        out += `<path d="M${m + 3} ${H - m - 2} H${W - m - 3}" stroke="${s[0]}" stroke-width="1.4" opacity=".6"/>`;
        // Fläche
        out += `<rect x="${m}" y="${m}" width="${W - 2 * m}" height="${top - m}" rx="2" fill="${s[0]}" ${O}/>`;
        out += flags(m + 4, m + 4, W - 2 * m - 8, top - m - 8, 35, s[3], v + 3);
        out += `<rect x="${m + 9}" y="${m + 9}" width="${W - 2 * m - 18}" height="${Math.max(6, top - m - 18)}" rx="1.5" fill="none" stroke="${s[3]}" stroke-width="1.4" opacity=".55"/>`;
        // Kanten im Licht hell, abgewandte Kanten dunkel
        const edges = [[m + 2, m + 2, W - m - 2, m + 2], [W - m - 2, m + 2, W - m - 2, H - m - 2], [m + 2, H - m - 2, W - m - 2, H - m - 2], [m + 2, m + 2, m + 2, H - m - 2]];
        sh.forEach((k, i) => {
          const [x1, y1, x2, y2] = edges[i];
          out += `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${k > 0 ? '#000' : '#fff'}" stroke-width="3" opacity="${f1(Math.min(0.3, Math.abs(k) * 0.3))}"/>`;
        });
        return svg(W, H, out, 1.6);
      },
    },
    steps: {
      cat: 'dungeon', label: tr('Stufen'), h: 0, layer: 'rug',
      make: (v, B) => {
        const W = (1 + (v % 3)) * C;
        const s = st(B);
        let out = `<rect x="2" y="2" width="${W - 4}" height="66" rx="2" fill="${s[2]}" ${O}/>`;
        for (let i = 0; i < 4; i++) {
          const y = 4 + i * 15.5;
          out += `<rect x="4" y="${f1(y)}" width="${W - 8}" height="13" rx="1.5" fill="${s[i % 2 ? 1 : 0]}" stroke="${s[3]}" stroke-width="1" opacity="${f1(1 - i * 0.1)}"/>`;
          out += `<path d="M5 ${f1(y + 13)} H${W - 5}" stroke="#000" stroke-width="2.4" opacity=".22"/>`;
        }
        return svg(W, 70, out, 1.4);
      },
    },

    // --- Wasser, Lava, Abgrund -------------------------------------------------------------------------------------
    basin: {
      // Becken einer Zisterne oder eines Bades: Steinrand, tiefes Wasser, am Rand Schatten der Einfassung
      cat: 'dungeon', label: tr('Wasserbecken'), h: 0, layer: 'rug',
      make: (v, B) => {
        const [a, b] = BASIN[v % BASIN.length];
        const W = a * C;
        const H = b * C;
        const s = st(B);
        const w = B.water || ['#143c44', '#1a4c54', '#235e66', '#2f747a'];
        const r = mulberry(v + 41);
        const id = `bs${v}`;
        let ripples = '';
        for (let i = 0; i < (a * b) / 3; i++) {
          const x = 30 + r() * (W - 60);
          const y = 30 + r() * (H - 60);
          const L = 10 + r() * 22;
          ripples += `M${f1(x)} ${f1(y)} q${f1(L / 2)} ${f1(-3 - r() * 2)} ${f1(L)} 0`;
        }
        let blocks = '';
        for (let x = 6; x < W - 10; x += 34 + r() * 10) blocks += `M${f1(x)} 4 V16 M${f1(x + 12)} ${H - 16} V${H - 4}`;
        for (let y = 6; y < H - 10; y += 34 + r() * 10) blocks += `M4 ${f1(y)} H16 M${W - 16} ${f1(y + 12)} H${W - 4}`;
        return svg(W, H, `<radialGradient id="${id}" cx="50%" cy="50%" r="65%"><stop offset="0" stop-color="${w[0]}"/><stop offset=".75" stop-color="${w[1]}"/><stop offset="1" stop-color="${w[2]}"/></radialGradient>
          <rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="4" fill="${s[1]}" ${O}/>
          <path d="${blocks}" stroke="${s[3]}" stroke-width="1.1" opacity=".6"/>
          <rect x="17" y="17" width="${W - 34}" height="${H - 34}" rx="2" fill="url(#${id})" ${T}/>
          <path d="M18 ${H - 18} V18 H${W - 18}" fill="none" stroke="#000" stroke-width="9" opacity=".28"/>
          <path d="${ripples}" fill="none" stroke="${B.foam || '#8fc0c0'}" stroke-width="1.2" stroke-linecap="round" opacity=".45"/>
          <path d="M20 ${H - 20} H${W - 20} V20" fill="none" stroke="${w[3]}" stroke-width="2" opacity=".5"/>
          <path d="M6 6 H${W - 6}" stroke="${s[0]}" stroke-width="2" opacity=".7"/>`, 2);
      },
    },
    floodWater: {
      // Flaches, stehendes Wasser über dem Boden: halb durchsichtig, die Fliesen scheinen durch
      cat: 'dungeon', label: tr('Überflutung'), h: 0, layer: 'rug',
      make: (v, B) => {
        const [a, b] = FLOOD[v % FLOOD.length];
        const W = a * C;
        const H = b * C;
        const w = B.water || ['#143c44', '#1a4c54', '#235e66', '#2f747a'];
        const r = mulberry(v + 77);
        // Rand: abgerundetes Rechteck mit unruhiger Uferlinie
        const pts = [];
        const n = Math.round((W + H) / 18);
        for (let i = 0; i < n; i++) {
          const t = i / n;
          const ang = t * 6.283;
          const cx = W / 2 + Math.cos(ang) * (W / 2 - 6);
          const cy = H / 2 + Math.sin(ang) * (H / 2 - 6);
          // zum Rechteck hin ziehen
          const k = 0.55 + r() * 0.12;
          const ex = W / 2 + Math.sign(Math.cos(ang)) * Math.min(Math.abs(Math.cos(ang)) * 2.2, 1) * (W / 2 - 8);
          const ey = H / 2 + Math.sign(Math.sin(ang)) * Math.min(Math.abs(Math.sin(ang)) * 2.2, 1) * (H / 2 - 8);
          pts.push([cx * (1 - k) + ex * k + (r() - 0.5) * 10, cy * (1 - k) + ey * k + (r() - 0.5) * 10]);
        }
        const edge = smoothPath(pts);
        let ripples = '';
        for (let i = 0; i < (a * b) / 2; i++) {
          const x = 20 + r() * (W - 40);
          const y = 20 + r() * (H - 40);
          ripples += `M${f1(x)} ${f1(y)} q7 -3 ${f1(12 + r() * 14)} 0`;
        }
        return svgF(W, H, `<path d="${edge}" fill="${w[1]}" opacity=".5"/><path d="${edge}" fill="none" stroke="${w[0]}" stroke-width="7" opacity=".35"/><path d="${edge}" fill="none" stroke="${B.foam || '#8fc0c0'}" stroke-width="1.6" opacity=".55"/><path d="${ripples}" fill="none" stroke="${B.foam || '#8fc0c0'}" stroke-width="1.1" stroke-linecap="round" opacity=".4"/>`, 2.4);
      },
    },
    channel: {
      // Gemauerte Wasserrinne, an beiden Enden ein Gitter im Mauerwerk
      cat: 'dungeon', label: tr('Wasserrinne'), h: 0, layer: 'rug',
      make: (v, B) => channelSvg(v, B, false),
    },
    lavaChannel: {
      cat: 'dungeon', label: tr('Lavarinne'), h: 0, layer: 'rug', light: { bright: 10, dim: 15, color: '#ff7a3a', flicker: true },
      make: (v, B) => channelSvg(v, B, true),
    },
    chasm: {
      // Erdspalte: unregelmäßiger Riss ins Dunkle, Länge und Breite je Variante
      cat: 'dungeon', label: tr('Erdspalte'), h: 0, layer: 'rug',
      make: (v, B) => {
        const len = 4 + (v % 13);
        const wid = 2 + (Math.floor(v / 13) % 3);
        const W = len * C;
        const H = wid * C;
        const r = mulberry(v + 7);
        const rock = B.rock || { top: '#8a887a', side: '#5e5c52', line: '#24231e' };
        // Kanten: oben und unten zackig, an den Enden spitz zulaufend
        const topE = ragged(r, 6, W - 6, 0, 1).map(([x]) => [x, H * 0.12 + r() * H * 0.12 + Math.pow(Math.abs(x - W / 2) / (W / 2), 6) * H * 0.33]);
        const botE = ragged(r, 6, W - 6, 0, 1).map(([x]) => [x, H * 0.88 - r() * H * 0.12 - Math.pow(Math.abs(x - W / 2) / (W / 2), 6) * H * 0.33]).reverse();
        const outer = [...topE, ...botE];
        const inner = outer.map(([x, y]) => [x + (W / 2 - x) * 0.02, y + (H / 2 - y) * 0.22]);
        const id = `ch${v}`;
        let cracks = '';
        for (let i = 0; i < len; i++) {
          const x = 20 + r() * (W - 40);
          const up = r() < 0.5;
          const y0 = up ? H * 0.16 : H * 0.84;
          cracks += `M${f1(x)} ${f1(y0)} l${f1((r() - 0.5) * 20)} ${f1(up ? -8 - r() * 10 : 8 + r() * 10)} l${f1((r() - 0.5) * 14)} ${f1(up ? -6 : 6)}`;
        }
        return svgF(W, H, `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".9"/><stop offset=".45" stop-color="#06050a"/><stop offset="1" stop-color="#1a1714"/></linearGradient>
          <path d="${poly(outer)}" fill="${rock.side}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="${poly(inner)}" fill="url(#${id})" stroke="${rock.line}" stroke-width="1.4"/>
          <path d="${poly(inner.map(([x, y]) => [x, y + (y < H / 2 ? 6 : 0)]))}" fill="none" stroke="${rock.top}" stroke-width="1.2" opacity=".35"/>
          <path d="${cracks}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity=".8"/>`, 1.4);
      },
    },
    shaft: {
      // Schacht (Brunnenschacht-Falle, Grubenschacht): rechteckige Öffnung, Steinkante, Tiefe als Verlauf
      cat: 'dungeon', label: tr('Schacht'), h: 0, layer: 'rug',
      make: (v, B) => {
        const [a, b] = SHAFT[v % SHAFT.length];
        const W = a * C;
        const H = b * C;
        const s = st(B);
        const r = mulberry(v + 19);
        const id = `sf${v}`;
        let rungs = '';
        for (let y = 26; y < H - 26; y += 16) rungs += `M${W / 2 - 9} ${y} h18`;
        const lip = ragged(r, 10, W - 10, 10, 2.4, 8);
        return svg(W, H, `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".6" stop-color="#0b0a09"/><stop offset="1" stop-color="#2a2620"/></linearGradient>
          <rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="3" fill="${s[2]}" ${O}/>
          <rect x="13" y="13" width="${W - 26}" height="${H - 26}" fill="url(#${id})" ${T}/>
          <path d="M14 ${H - 14} V14 H${W - 14}" fill="none" stroke="#000" stroke-width="8" opacity=".5"/>
          <path d="M${lip.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L')}" fill="none" stroke="${s[0]}" stroke-width="2" opacity=".7"/>
          ${v % 2 ? '' : `<path d="M${W / 2 - 9} 16 V${H - 16} M${W / 2 + 9} 16 V${H - 16}" stroke="${WD.dark}" stroke-width="2.4" opacity=".7"/><path d="${rungs}" stroke="${WD.dark}" stroke-width="2" opacity=".7"/>`}`, 1.4);
      },
    },

    // --- Verfall ---------------------------------------------------------------------------------------------------
    rubbleHeap: {
      // Schuttkegel eines eingestürzten Gangs: Quader, Brocken und ein Balken – sperrt zwei Felder
      cat: 'dungeon', label: tr('Schuttkegel'), h: 14,
      make: (v, B) => {
        const r = mulberry(v + 3);
        const s = st(B);
        const rock = B.rock || { top: '#8a887a', side: '#5e5c52' };
        let out = `<path d="${blob(v, 75, 65, 70, 58, 12, 0.18)}" fill="${rock.side}" opacity=".55"/>`;
        const parts = [];
        for (let i = 0; i < 26; i++) {
          const ang = r() * 6.283;
          const d = Math.sqrt(r()) * 0.9;
          parts.push([75 + Math.cos(ang) * d * 62, 65 + Math.sin(ang) * d * 50, 5 + (1 - d) * 11 + r() * 5, r() < 0.45]);
        }
        parts.sort((p, q) => Math.hypot(q[0] - 75, q[1] - 65) - Math.hypot(p[0] - 75, p[1] - 65));
        if (v % 2 === 0) out += rod(`M${30 + r() * 20} ${30 + r() * 20} L${110 + r() * 20} ${80 + r() * 30}`, 8, WD.dark, 1.4);
        for (const [x, y, sz, block] of parts) {
          const fill = [s[0], s[1], rock.top, rock.side][Math.floor(r() * 4)];
          if (block) out += `<rect x="${f1(x - sz)}" y="${f1(y - sz * 0.7)}" width="${f1(sz * 2)}" height="${f1(sz * 1.4)}" rx="2" transform="rotate(${f1(r() * 90 - 45)} ${f1(x)} ${f1(y)})" fill="${fill}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
          else out += `<path d="${blob(Math.floor(r() * 1e5), x, y, sz, sz * 0.8, 7, 0.4)}" fill="${fill}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
        }
        return svg(150, 130, out, 2);
      },
    },
    brokenDoor: {
      cat: 'dungeon', label: tr('Zerbrochene Tür'), h: 2, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 11);
        let out = '';
        const plank = (x, y, w, a, c) => `<g transform="rotate(${f1(a)} ${f1(x + w / 2)} ${f1(y + 6)})"><path d="M${f1(x)} ${f1(y)} H${f1(x + w)} l-4 6 l4 6 H${f1(x)}Z" fill="${c}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M${f1(x + 4)} ${f1(y + 5)} H${f1(x + w - 6)}" stroke="${WD.line}" stroke-width=".8" opacity=".6"/></g>`;
        out += `<g transform="rotate(${f1(-10 + r() * 20)} 40 32)"><rect x="12" y="14" width="52" height="34" rx="2" fill="${WD.mid}" ${O}/>${grain(14, 16, 48, 30, v + 5)}<path d="M12 22 H64 M12 40 H64" stroke="${iron[2]}" stroke-width="3.4"/><path d="M30 14 V48 M47 14 V48" stroke="${WD.line}" stroke-width="1"/></g>`;
        out += plank(48 + r() * 6, 6, 30, 20 + r() * 30, WD.top);
        out += plank(4, 46 + r() * 4, 26, -20 - r() * 20, WD.pale);
        return svg(84, 64, out, 1.6);
      },
    },

    // --- Einrichtung -----------------------------------------------------------------------------------------------
    runner: {
      // Läufer: langer Teppich (Thronsaal, Schiff, Audienzsaal), Länge je Variante
      cat: 'dungeon', label: tr('Läufer'), h: 0, layer: 'rug',
      make: (v) => {
        const n = 3 + (v % 12);
        const W = n * C;
        const cols = [['#7a2d32', '#b98f5a', '#5a1e24'], ['#2f4a6a', '#c9b06a', '#1f3048'], ['#3f5a36', '#c9b98f', '#2a3e24']][Math.floor(v / 12) % 3];
        let dia = '';
        for (let x = 40; x < W - 30; x += 46) dia += `M${x} 50 l14 -14 l14 14 l-14 14Z`;
        let fringe = '';
        for (let y = 14; y < 88; y += 6) fringe += `M2 ${y} h6 M${W - 8} ${y} h6`;
        return svg(W, 100, `<path d="${fringe}" stroke="#d9cfa8" stroke-width="2"/><rect x="8" y="8" width="${W - 16}" height="84" rx="2" fill="${cols[0]}" ${O}/><rect x="16" y="16" width="${W - 32}" height="68" fill="none" stroke="${cols[1]}" stroke-width="2.4"/><rect x="21" y="21" width="${W - 42}" height="58" fill="none" stroke="${cols[2]}" stroke-width="1.4"/><path d="${dia}" fill="none" stroke="${cols[1]}" stroke-width="1.6" opacity=".8"/>`, 1.2);
      },
    },
    wallBanner: {
      // Wandbehang: Bildoberseite = Wand (Stange), darunter das Tuch mit Wappen und Quasten
      cat: 'dungeon', label: tr('Wandbehang'), h: 4, wallMount: 9,
      make: (v) => {
        const cols = [['#7a2d32', '#b98f5a'], ['#2f4a6a', '#c9b06a'], ['#3f5a36', '#c9b98f'], ['#4a3060', '#c9a35a'], ['#2a2622', '#a33a2a']];
        const [c, trim] = cols[v % cols.length];
        return svg(70, 24, `${rod('M6 5 H64', 2.6, iron[1], 1)}<circle cx="6" cy="5" r="3" fill="${iron[0]}" ${T}/><circle cx="64" cy="5" r="3" fill="${iron[0]}" ${T}/><path d="M12 6 H58 V17 L53 21 L48 17 L43 21 L38 17 L35 21 L32 17 L27 21 L22 17 L17 21 L12 17Z" fill="${c}" ${O}/><path d="M13 10 H57" stroke="${trim}" stroke-width="1.6"/><circle cx="35" cy="13" r="3.4" fill="${trim}" ${T}/>`, 1);
      },
    },
    nest: {
      // Nest einer Bestie: Ring aus Ästen, Stroh und Knochen, in der Mulde Eier oder Federn
      cat: 'dungeon', label: tr('Nest'), h: 6,
      make: (v) => {
        const r = mulberry(v + 31);
        let twigs = '';
        for (let i = 0; i < 70; i++) {
          const a = r() * 6.283;
          const d = 34 + r() * 26;
          const x = 75 + Math.cos(a) * d * 1.05;
          const y = 65 + Math.sin(a) * d * 0.85;
          const ta = a + 1.57 + (r() - 0.5) * 0.9;
          const L = 12 + r() * 16;
          twigs += `<path d="M${f1(x - Math.cos(ta) * L / 2)} ${f1(y - Math.sin(ta) * L / 2)} L${f1(x + Math.cos(ta) * L / 2)} ${f1(y + Math.sin(ta) * L / 2)}" stroke="${['#6f5a3c', '#8a7049', '#a08a5a', '#5a4a32'][i % 4]}" stroke-width="${f1(2 + r() * 2)}" stroke-linecap="round"/>`;
        }
        let bones = '';
        for (let i = 0; i < 4; i++) {
          const a = r() * 6.283;
          const x = 75 + Math.cos(a) * 52;
          const y = 65 + Math.sin(a) * 44;
          bones += `<g transform="rotate(${f1(r() * 180)} ${f1(x)} ${f1(y)})">${rod(`M${f1(x - 9)} ${f1(y)} H${f1(x + 9)}`, 3, '#d9d3b8', 1)}<circle cx="${f1(x - 10)}" cy="${f1(y)}" r="3" fill="#d9d3b8" ${T}/><circle cx="${f1(x + 10)}" cy="${f1(y)}" r="3" fill="#d9d3b8" ${T}/></g>`;
        }
        const eggs = v % 2 ? [[66, 60], [82, 66], [72, 74]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="10" fill="#cfc6a6" ${T}/><ellipse cx="${x - 2}" cy="${y - 3}" rx="3" ry="4" fill="#fff" opacity=".35"/>`).join('') : `<path d="M60 58 q12 -8 24 4 M64 72 q10 6 22 -2" stroke="#9a8a6a" stroke-width="3" fill="none" stroke-linecap="round"/>`;
        return svg(150, 130, `<ellipse cx="75" cy="65" rx="68" ry="56" fill="#5a4a32" ${O}/><ellipse cx="75" cy="65" rx="38" ry="30" fill="#3a3024" ${T}/>${twigs}<ellipse cx="75" cy="65" rx="32" ry="25" fill="#4a3e2c" opacity=".9"/>${eggs}${bones}`, 2);
      },
    },
    mineProps: {
      // Grubenausbau quer über einen Stollen: zwei Stempel an den Wänden, darüber die Kappe
      cat: 'dungeon', label: tr('Grubenausbau'), h: 10,
      make: (v) => svg(160, 30, `<rect x="16" y="9" width="128" height="12" rx="2" fill="${WD.mid}" ${O}/>${grain(18, 10, 124, 10, v + 2)}${[[3, 2], [131, 2]].map(([x, y]) => `<rect x="${x}" y="${y}" width="26" height="26" rx="3" fill="${WD.dark}" ${O}/><circle cx="${x + 13}" cy="${y + 13}" r="7" fill="none" stroke="${WD.line}" stroke-width="1"/><circle cx="${x + 13}" cy="${y + 13}" r="2.4" fill="${WD.line}"/>`).join('')}<path d="M30 15 H130" stroke="${WD.pale}" stroke-width="1" opacity=".5"/>`, 1.6),
    },
    rails: {
      cat: 'dungeon', label: tr('Gleise'), h: 0, layer: 'rug',
      make: (v) => {
        const n = 2 + (v % 8);
        const W = n * C;
        let s = '';
        for (let x = 8; x < W - 4; x += 17) s += `<rect x="${x}" y="11" width="10" height="48" rx="1.5" fill="${x % 2 ? WD.dark : '#5e4a32'}" ${T}/>`;
        return svg(W, 70, `${s}${rod(`M2 23 H${W - 2} M2 47 H${W - 2}`, 3, iron[0], 1.1)}`, 1.2);
      },
    },
    forge: {
      // Zwergenesse: gemauerter Herd mit glühender Kohle, Rauchfang hinten (Bildoberseite), Blasebalg seitlich
      cat: 'dungeon', label: tr('Zwergenesse'), h: 18, light: { bright: 15, dim: 15, color: '#ff8a3a', flicker: true },
      make: (v, B) => {
        const s = st(B);
        const r = mulberry(v + 5);
        let coals = '';
        for (let i = 0; i < 16; i++) coals += `<path d="${blob(v + i, 46 + r() * 48, 50 + r() * 26, 4 + r() * 4, 3 + r() * 3, 6, 0.5)}" fill="${['#2a2420', '#4a2a1a', '#e8922e', '#f2c24a'][i % 4]}" stroke="#1a120c" stroke-width=".6"/>`;
        return svg(140, 104, `<rect x="4" y="4" width="132" height="34" rx="3" fill="${s[2]}" ${O}/><path d="M10 12 H130 M10 24 H130" stroke="${s[3]}" stroke-width="1" opacity=".5"/>
          <rect x="22" y="30" width="96" height="66" rx="5" fill="${s[1]}" ${O}/><rect x="34" y="42" width="72" height="44" rx="4" fill="#1a120c" ${T}/>
          <radialGradient id="fg${v}" cx="50%" cy="55%" r="55%"><stop offset="0" stop-color="#ffcf6a" stop-opacity=".9"/><stop offset=".5" stop-color="#e8622e" stop-opacity=".6"/><stop offset="1" stop-color="#e8622e" stop-opacity="0"/></radialGradient>
          ${coals}<rect x="34" y="42" width="72" height="44" rx="4" fill="url(#fg${v})"/>
          <path d="M120 58 L136 50 L136 84 L120 76Z" fill="${WD.dark}" ${O}/><path d="M124 60 L132 57 M124 74 L132 77" stroke="${WD.pale}" stroke-width="1" opacity=".6"/>
          ${rod('M10 70 L30 92', 2.4, iron[1], 1)}${rod('M14 66 L34 90', 2.4, iron[1], 1)}`, 1.8);
      },
    },
    // --- Kanalisation ------------------------------------------------------------------------------------------------
    sewerWater: {
      // Abwasserrinne zwischen den Gehwegen: Bordsteine an den Längsseiten, trübes Wasser, Strömung nach rechts (Bild);
      // Länge 2–16 und Breite 1–4 Felder je Variante, dazu der Wasserstand (trocken, wenig, normal, hoch)
      cat: 'dungeon', label: tr('Abwasserrinne'), h: 0, layer: 'rug',
      make: (v, B) => {
        const n = 2 + (v % 15);
        const wd = 1 + (Math.floor(v / 15) % 4);
        const lv = Math.floor(v / 60) % 4;
        const W = n * C;
        const H = wd * C;
        const s = st(B);
        const r = mulberry(v + 601);
        const k = 7;
        let out = `<rect x="0" y="${k}" width="${W}" height="${H - 2 * k}" fill="${lv ? SEW[0] : MUD[0]}"/>`;
        if (!lv) {
          // trockenes Bett: rissiger Schlamm, in der Mitte ein Rinnsal, etwas Unrat
          out += `<rect x="0" y="${k + 3}" width="${W}" height="${H - 2 * k - 6}" fill="${MUD[1]}"/>`;
          let cr = '';
          for (let i = 0; i < n * wd * 3; i++) cr += `M${f1(r() * W)} ${f1(k + 5 + r() * (H - 2 * k - 10))} l${f1((r() - 0.5) * 14)} ${f1((r() - 0.5) * 8)} l${f1((r() - 0.5) * 10)} ${f1((r() - 0.5) * 8)}`;
          out += `<path d="${cr}" fill="none" stroke="${MUD[0]}" stroke-width="1.2" opacity=".75"/>`;
          const ph = r() * 6;
          const pts = [];
          for (let x = 0; x <= W + 7; x += 14) pts.push(`${f1(Math.min(W, x))} ${f1(H / 2 + Math.sin(x / 37 + ph) * (H / 2 - k - 12) * 0.5)}`);
          out += `<path d="M${pts.join(' L')}" fill="none" stroke="${SEW[1]}" stroke-width="${Math.min(12, 5 + wd * 2)}" stroke-linecap="round" opacity=".9"/><path d="M${pts.join(' L')}" fill="none" stroke="${SEW[3]}" stroke-width="1.3" opacity=".55"/>`;
          for (let i = 0; i < n * wd * 0.6; i++) out += `<path d="${blob(Math.floor(r() * 1e5), 8 + r() * (W - 16), k + 8 + r() * (H - 2 * k - 16), 3 + r() * 4, 2 + r() * 3, 6, 0.5)}" fill="${MUD[2 + (i % 2)]}" stroke="${INK}" stroke-width=".7" opacity=".9"/>`;
        } else {
          // Wasserstand: wenig Wasser lässt einen Schlammsaum an den Rändern frei, hohes reicht bis an den Bordstein
          const m = lv === 1 ? 9 : lv === 2 ? 3 : 0;
          if (m) out += `<rect x="0" y="${k}" width="${W}" height="${H - 2 * k}" fill="${MUD[1]}"/>`;
          out += `<rect x="0" y="${k + m}" width="${W}" height="${H - 2 * k - 2 * m}" fill="${SEW[1]}"/>`;
          // breite Rinne: im mittleren Drittel tief (dunkler)
          if (wd >= 3) out += `<rect x="0" y="${f1(H / 3)}" width="${W}" height="${f1(H / 3)}" fill="${SEW[0]}" opacity=".75"/>`;
          let fl = '';
          let fo = '';
          let ch = '';
          const top = k + m + 5;
          const span = H - 2 * k - 2 * m - 10;
          for (let i = 0; i < n * wd * 2.2; i++) {
            const L = 14 + r() * 22;
            fl += `M${f1(r() * (W - 30))} ${f1(top + r() * span)} q${f1(L * 0.5)} ${f1(-2.5 - r() * 2)} ${f1(L)} 0`;
          }
          for (let i = 0; i < n * 1.4; i++) fo += `M${f1(r() * W)} ${f1(r() < 0.5 ? k + m + 3 + r() * 4 : H - k - m - 3 - r() * 4)} h${f1(10 + r() * 26)}`;
          // flache Winkel zeigen die Fließrichtung
          for (let i = 0; i < n * wd * 0.6; i++) {
            const x = 12 + r() * (W - 24);
            const y = top + 3 + r() * Math.max(1, span - 6);
            ch += `M${f1(x - 6)} ${f1(y - 4)} L${f1(x)} ${f1(y)} L${f1(x - 6)} ${f1(y + 4)}`;
          }
          out += `<path d="${fl}" fill="none" stroke="${SEW[3]}" stroke-width="1.3" stroke-linecap="round" opacity=".55"/><path d="${ch}" fill="none" stroke="${SEW[3]}" stroke-width="1.2" stroke-linecap="round" opacity=".5"/><path d="${fo}" fill="none" stroke="${SFOAM}" stroke-width="1.8" stroke-linecap="round" opacity="${lv === 3 ? 0.75 : 0.45}"/>`;
          for (let i = 0; i < n * wd * 0.5; i++) out += `<path d="${blob(Math.floor(r() * 1e5), 8 + r() * (W - 16), top + 2 + r() * Math.max(1, span - 4), 2.5 + r() * 3, 1.8 + r() * 2, 6, 0.5)}" fill="${['#6a5a3a', '#7a7058', '#4a4032', '#8a8266'][i % 4]}" opacity=".85"/>`;
        }
        // Schatten unter dem oberen Bordstein (Licht von links oben), Bordsteine mit Fugen
        let j = '';
        for (let x = r() * 20; x < W; x += 26 + r() * 12) j += `M${f1(x)} 0 V${k} M${f1(Math.min(W, x + 11))} ${H - k} V${H}`;
        out += `<rect x="0" y="${k}" width="${W}" height="5" fill="#000" opacity=".32"/><rect x="0" y="0" width="${W}" height="${k}" fill="${s[1]}"/><rect x="0" y="${H - k}" width="${W}" height="${k}" fill="${s[1]}"/><path d="${j}" stroke="${s[3]}" stroke-width="1" opacity=".6"/><path d="M0 ${k} H${W} M0 ${H - k} H${W}" stroke="${INK}" stroke-width="1.8"/><path d="M0 1.5 H${W}" stroke="${s[0]}" stroke-width="1.5" opacity=".6"/>`;
        return svgF(W, H, out, 0.8);
      },
    },
    deepPool: {
      // Tiefes Becken mit Steinkante: Zisterne (klares, dunkles Wasser) oder Kreuzungs- und Absetzbecken (Abwasser,
      // Schaum und Unrat); w × h Felder je Variante
      cat: 'dungeon', label: tr('Tiefes Becken'), h: 0, layer: 'rug',
      make: (v, B) => {
        const a = 3 + (v % 14);
        const b = 3 + (Math.floor(v / 14) % 10);
        const foul = Math.floor(v / 140) % 2;
        const W = a * C;
        const H = b * C;
        const s = st(B);
        const r = mulberry(v + 611);
        const w = foul ? SEW : B.water || ['#143c44', '#1a4c54', '#235e66', '#2f747a'];
        const id = `dp${v}`;
        const k = foul ? 6 : 9;
        let j = '';
        for (let x = 4 + r() * 20; x < W - 6; x += 28 + r() * 12) j += `M${f1(x)} 0 V${k} M${f1(x + 13)} ${H - k} V${H}`;
        for (let y = 4 + r() * 20; y < H - 6; y += 28 + r() * 12) j += `M0 ${f1(y)} H${k} M${W - k} ${f1(y + 13)} H${W}`;
        let rip = '';
        for (let i = 0; i < (a * b) / 2; i++) {
          const L = 10 + r() * 24;
          rip += `M${f1(k + 10 + r() * (W - 2 * k - 40))} ${f1(k + 10 + r() * (H - 2 * k - 20))} q${f1(L / 2)} ${f1(-3 - r() * 2)} ${f1(L)} 0`;
        }
        let extra = '';
        if (foul) {
          // Schaumfladen und treibender Unrat
          for (let i = 0; i < (a * b) / 3; i++) extra += `<path d="${blob(Math.floor(r() * 1e5), k + 12 + r() * (W - 2 * k - 24), k + 12 + r() * (H - 2 * k - 24), 6 + r() * 12, 4 + r() * 7, 8, 0.5)}" fill="${SFOAM}" opacity="${f1(0.18 + r() * 0.2)}"/>`;
          for (let i = 0; i < (a * b) / 4; i++) extra += `<path d="${blob(Math.floor(r() * 1e5), k + 10 + r() * (W - 2 * k - 20), k + 10 + r() * (H - 2 * k - 20), 3 + r() * 3, 2 + r() * 2, 6, 0.5)}" fill="${['#6a5a3a', '#7a7058', '#4a4032'][i % 3]}" opacity=".85"/>`;
        } else for (let i = 0; i < 3; i++) extra += `<path d="M${f1(W * (0.2 + r() * 0.5))} ${f1(H * (0.25 + r() * 0.5))} l${f1(30 + r() * 40)} ${f1(10 + r() * 10)}" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".12"/>`;
        return svg(W, H, `<radialGradient id="${id}" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="${w[0]}"/><stop offset=".7" stop-color="${w[1]}"/><stop offset="1" stop-color="${w[2]}"/></radialGradient>
          <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="3" fill="${s[1]}" ${O}/><path d="${j}" stroke="${s[3]}" stroke-width="1" opacity=".55"/>
          <rect x="${k}" y="${k}" width="${W - 2 * k}" height="${H - 2 * k}" fill="url(#${id})" stroke="${INK}" stroke-width="1.6"/>
          <path d="M${k + 1} ${H - k - 1} V${k + 1} H${W - k - 1}" fill="none" stroke="#000" stroke-width="9" opacity=".3"/>
          <path d="${rip}" fill="none" stroke="${foul ? SEW[3] : B.foam || '#8fc0c0'}" stroke-width="1.2" stroke-linecap="round" opacity=".45"/>${extra}
          <path d="M${k + 3} ${H - k - 3} H${W - k - 3} V${k + 3}" fill="none" stroke="${w[3]}" stroke-width="2" opacity=".45"/><path d="M4 3.5 H${W - 4}" stroke="${s[0]}" stroke-width="1.6" opacity=".6"/>`, 1.4);
      },
    },
    sewerFlood: {
      // Hochwasser in der Kanalisation: trübes, halb durchsichtiges Abwasser steht über den Gehwegen (Sturm, Rückstau);
      // w × h Felder je Variante wie das tiefe Becken
      cat: 'dungeon', label: tr('Abwasser-Hochwasser'), h: 0, layer: 'rug',
      make: (v) => {
        const a = 3 + (v % 14);
        const b = 3 + (Math.floor(v / 14) % 10);
        const W = a * C;
        const H = b * C;
        const r = mulberry(v + 711);
        // Lache: unregelmäßiges Oval, das die Fläche fast füllt, dazu ein, zwei Ausläufer
        const pts = [];
        const n = Math.max(9, Math.round((W + H) / 30));
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * 6.283;
          const k = 0.35 + r() * 0.2;
          const ex = W / 2 + Math.sign(Math.cos(ang)) * Math.min(Math.abs(Math.cos(ang)) * 1.6, 1) * (W / 2 - 8);
          const ey = H / 2 + Math.sign(Math.sin(ang)) * Math.min(Math.abs(Math.sin(ang)) * 1.6, 1) * (H / 2 - 8);
          const cx = W / 2 + Math.cos(ang) * (W / 2 - 8);
          const cy = H / 2 + Math.sin(ang) * (H / 2 - 8);
          const j = 0.9 + r() * 0.1;
          pts.push([W / 2 + (cx * (1 - k) + ex * k - W / 2) * j, H / 2 + (cy * (1 - k) + ey * k - H / 2) * j]);
        }
        const edge = smoothPath(pts);
        let rip = '';
        for (let i = 0; i < (a * b) / 2; i++) rip += `M${f1(16 + r() * (W - 40))} ${f1(16 + r() * (H - 32))} q7 -3 ${f1(12 + r() * 14)} 0`;
        let scum = '';
        for (let i = 0; i < (a * b) / 5; i++) scum += `<path d="${blob(Math.floor(r() * 1e5), 16 + r() * (W - 32), 16 + r() * (H - 32), 5 + r() * 10, 3 + r() * 6, 7, 0.5)}" fill="${SFOAM}" opacity="${f1(0.12 + r() * 0.15)}"/>`;
        return svgF(W, H, `<path d="${edge}" fill="${SEW[1]}" opacity=".55"/><path d="${edge}" fill="none" stroke="${SEW[0]}" stroke-width="7" opacity=".4"/><path d="${edge}" fill="none" stroke="${SFOAM}" stroke-width="1.6" opacity=".5"/>${scum}<path d="${rip}" fill="none" stroke="${SEW[3]}" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>`, 2.4);
      },
    },
    plankBridge: {
      // Bohlensteg: zwei oder drei lose Bohlen über eine Rinne, an den Enden genagelt
      cat: 'dungeon', label: tr('Bohlensteg'), h: 2, layer: 'rug',
      make: (v) => {
        const n = 1 + (v % 4);
        const W = n * C + 28;
        const H = 50;
        const r = mulberry(v + 511);
        const np = Math.floor(v / 4) % 2 ? 2 : 3;
        const ph = (H - 6) / np;
        let out = '';
        for (let i = 0; i < np; i++) {
          const y = 3 + i * ph;
          const dx = (r() - 0.5) * 8;
          out += `<g transform="rotate(${f1((r() - 0.5) * 3)} ${W / 2} ${f1(y + ph / 2)})"><rect x="${f1(3 + dx)}" y="${f1(y + 1)}" width="${f1(W - 6)}" height="${f1(ph - 2)}" rx="2" fill="${[WD.top, WD.mid, WD.pale][i % 3]}" ${O}/>${grain(5 + dx, y + 2, W - 10, ph - 4, v + i)}<circle cx="${f1(10 + dx)}" cy="${f1(y + ph / 2)}" r="1.7" fill="${iron[3]}"/><circle cx="${f1(W - 10 + dx)}" cy="${f1(y + ph / 2)}" r="1.7" fill="${iron[3]}"/></g>`;
        }
        return svg(W, H, out, 1.2);
      },
    },
    sewerGrate: {
      // Gitter in der Rinne: Stabgitter quer über die Rinne (flussaufwärts – Bildunterseite – hängt angeschwemmter
      // Unrat), Gitterrost im Gehweg über einer Rinne (begehbar) oder verbogenes Gitter; 1–4 Felder breit
      cat: 'dungeon', label: tr('Kanalgitter'), h: 0, layer: 'rug',
      make: (v, B) => {
        const kind = v % 3;
        const n = 1 + (Math.floor(v / 3) % 4);
        const W = n * C;
        const s = st(B);
        const r = mulberry(v + 621);
        if (kind === 1) {
          let bars = '';
          for (let x = 11; x < W - 6; x += 9) bars += `M${x} 7 V63`;
          for (let y = 18; y < 60; y += 17) bars += `M5 ${y} H${W - 5}`;
          return svg(W, C, `<rect x="2" y="2" width="${W - 4}" height="66" rx="2" fill="${iron[2]}" ${O}/><rect x="6" y="6" width="${W - 12}" height="58" fill="${SEW[0]}"/><path d="M6 8 H${W - 6}" stroke="#000" stroke-width="5" opacity=".35"/><path d="${bars}" stroke="${INK}" stroke-width="4.4"/><path d="${bars}" stroke="${iron[1]}" stroke-width="2.6"/><path d="${bars}" stroke="${iron[0]}" stroke-width=".9" opacity=".6" transform="translate(-.7 -.7)"/>`, 0.8);
        }
        let junk = '';
        for (let i = 0; i < n * 7; i++) {
          const x = 10 + r() * (W - 20);
          if (kind === 2 && Math.abs(x - W / 2) < W * 0.16) continue;
          junk += `<path d="${blob(Math.floor(r() * 1e5), x, 42 + r() * 14, 4 + r() * 6, 2.5 + r() * 3, 7, 0.5)}" fill="${['#6a5a3a', '#7a7058', '#4a4032', '#8a8266', '#5e6a4a'][i % 5]}" stroke="${INK}" stroke-width=".8"/>`;
        }
        for (let i = 0; i < n; i++) junk += rod(`M${f1(12 + r() * (W - 40))} ${f1(44 + r() * 10)} l${f1(16 + r() * 14)} ${f1((r() - 0.5) * 8)}`, 2.2, WD.dark, 1);
        let bars = '';
        if (kind === 0) {
          bars = rod(`M8 34 H${W - 8}`, 4.2, iron[1]);
          for (let x = 13; x < W - 10; x += 9) bars += `<circle cx="${x}" cy="34" r="2.7" fill="${iron[0]}" ${T}/>`;
        } else {
          // verbogen: Schiene in der Mitte gebrochen, Stäbe ragen schräg heraus, einer liegt im Wasser
          const g = W * 0.14;
          bars = rod(`M8 34 H${f1(W / 2 - g)}`, 4.2, iron[1]) + rod(`M${f1(W / 2 + g)} 37 L${W - 8} 34`, 4.2, iron[1]);
          for (let x = 13; x < W / 2 - g; x += 9) bars += `<circle cx="${x}" cy="34" r="2.7" fill="${iron[0]}" ${T}/>`;
          bars += rod(`M${f1(W / 2 - g)} 34 l${f1(10 + r() * 8)} ${f1(-14 - r() * 8)}`, 2.6, iron[1], 1) + rod(`M${f1(W / 2 + g)} 37 l${f1(-8 - r() * 8)} ${f1(14 + r() * 8)}`, 2.6, iron[1], 1);
          bars += rod(`M${f1(W / 2 - 18)} 58 l36 ${f1((r() - 0.5) * 10)}`, 2.6, iron[0], 1);
        }
        const groove = (x) => `<rect x="${x}" y="22" width="10" height="24" rx="1.5" fill="${s[2]}" ${O}/><rect x="${x + 3.5}" y="24" width="3" height="20" fill="#14100c"/>`;
        return svg(W, C, `<path d="M8 38 H${W - 8}" stroke="#000" stroke-width="6" opacity=".25"/>${junk}${bars}${groove(0)}${groove(W - 10)}`, 1.2);
      },
    },
    streetGrate: {
      // Straßengitter von unten: Tageslicht fällt durch ein vergittertes Loch im Gewölbe, die Stäbe werfen Schatten
      cat: 'dungeon', label: tr('Straßengitter'), h: 0, layer: 'rug', light: { bright: 5, dim: 10, color: '#eef0e0' },
      make: (v) => {
        const r = mulberry(v + 631);
        const a = (r() - 0.5) * 20;
        let bars = '';
        for (let i = 0; i < 6; i++) bars += `<rect x="${44 + i * 10}" y="40" width="4" height="60" fill="#1e1a14" opacity=".3"/>`;
        let motes = '';
        for (let i = 0; i < 16; i++) motes += `<circle cx="${f1(70 + (r() - 0.5) * 80)}" cy="${f1(70 + (r() - 0.5) * 80)}" r="${f1(0.8 + r() * 1.2)}" fill="#fffbe8" opacity="${f1(0.4 + r() * 0.5)}"/>`;
        let leaves = '';
        for (let i = 0; i < 3; i++) leaves += `<path d="${blob(Math.floor(r() * 1e5), 50 + r() * 40, 50 + r() * 40, 5, 3, 6, 0.4)}" fill="${['#8a6a3a', '#6f7a3e', '#9a7a44'][i]}" ${T}/>`;
        return svgF(140, 140, `<radialGradient id="sg${v}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#f6f2e0" stop-opacity=".6"/><stop offset=".55" stop-color="#ece4c6" stop-opacity=".28"/><stop offset="1" stop-color="#e8e0c0" stop-opacity="0"/></radialGradient><circle cx="70" cy="70" r="69" fill="url(#sg${v})"/><g transform="rotate(${f1(a)} 70 70)"><rect x="40" y="40" width="60" height="60" fill="#fbf8ea" opacity=".3"/>${bars}<rect x="37" y="37" width="66" height="66" fill="none" stroke="#f4efd8" stroke-width="2.4" stroke-dasharray="9 6" opacity=".75"/></g>${leaves}${motes}`, 0);
      },
    },
    manhole: {
      // Einstiegsschacht: v gerade – Schacht nach oben (Steigeisen an der Wand oben im Bild, darüber gestrichelt die
      // runde Öffnung, etwas Licht von oben); v ungerade – offener Schacht im Boden mit Steigeisen nach unten
      cat: 'dungeon', label: tr('Einstiegsschacht'), h: 0, layer: 'rug',
      make: (v, B) => {
        const s = st(B);
        const rung = (y) => `<path d="M25 ${y} V${y + 5} H45 V${y}" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linejoin="round"/><path d="M25 ${y} V${y + 5} H45 V${y}" fill="none" stroke="${iron[0]}" stroke-width="2" stroke-linejoin="round"/>`;
        if (v % 2) {
          return svg(C, C, `<radialGradient id="mh${v}" cx="45%" cy="40%" r="60%"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#2a2620"/></radialGradient><circle cx="35" cy="35" r="32" fill="${s[1]}" ${O}/><circle cx="35" cy="35" r="23" fill="url(#mh${v})" ${T}/>${rung(14)}${rung(24)}<path d="M15 50 A23 23 0 0 1 13 30" fill="none" stroke="#000" stroke-width="6" opacity=".4"/><path d="M10 26 A28 28 0 0 1 30 8" fill="none" stroke="${s[0]}" stroke-width="2" opacity=".7"/>`, 1);
        }
        return svgF(C, C, `<circle cx="35" cy="35" r="30" fill="#efe9d0" opacity=".14"/><circle cx="35" cy="35" r="28" fill="none" stroke="#e4dcbc" stroke-width="2.2" stroke-dasharray="7 5" opacity=".75"/><path d="M21 2 V34 M49 2 V34" stroke="#000" stroke-width="2" opacity=".25"/>${rung(4)}${rung(14)}${rung(24)}`, 0.8);
      },
    },
    sluiceGate: {
      // Schütz: Tafel aus Bohlen in Steinfalzen quer über die Rinne, Zahnstange und Kurbelrad am rechten Pfeiler;
      // n = 1–3 Felder Rinne, geschlossen oder hochgezogen (das Wasser schäumt darunter durch)
      cat: 'dungeon', label: tr('Schütz'), h: 12,
      make: (v, B) => {
        const n = 1 + (v % 3);
        const open = Math.floor(v / 3) % 2;
        const W = n * C + 40;
        const s = st(B);
        const r = mulberry(v + 651);
        const pier = (x) => `<rect x="${x}" y="6" width="22" height="52" rx="2" fill="${s[1]}" ${O}/><path d="M${x + 3} 20 H${x + 19} M${x + 3} 38 H${x + 19}" stroke="${s[3]}" stroke-width="1" opacity=".6"/>`;
        let foam = '';
        if (open) for (let i = 0; i < n * 6; i++) foam += `M${f1(26 + r() * (W - 52))} ${f1(44 + r() * 12)} h${f1(6 + r() * 12)}`;
        let planks = '';
        for (let x = 30; x < W - 26; x += 16) planks += `M${x} ${open ? 21 : 25} V${open ? 35 : 39}`;
        const gy = open ? 20 : 24;
        let teeth = '';
        for (let y = 6; y < gy; y += 4) teeth += `M${W / 2 + 4} ${y} h3`;
        return svg(W, 64, `${open ? `<path d="${foam}" stroke="${SFOAM}" stroke-width="2" stroke-linecap="round" opacity=".7"/>` : ''}<rect x="18" y="${gy + 3}" width="${W - 36}" height="16" fill="#000" opacity=".25"/>
          ${pier(0)}${pier(W - 22)}<rect x="15" y="${gy - 2}" width="5" height="20" fill="#14100c"/><rect x="${W - 20}" y="${gy - 2}" width="5" height="20" fill="#14100c"/>
          <rect x="16" y="${gy}" width="${W - 32}" height="16" rx="1.5" fill="${open ? WD.pale : WD.mid}" ${O}/><path d="${planks}" stroke="${WD.line}" stroke-width="1"/><path d="M18 ${gy + 4} H${W - 18} M18 ${gy + 12} H${W - 18}" stroke="${iron[2]}" stroke-width="2.2"/>
          <rect x="${W / 2 - 4}" y="2" width="8" height="${gy}" fill="${iron[1]}" ${T}/><path d="${teeth}" stroke="${iron[3]}" stroke-width="1.4"/>
          ${rod(`M${W / 2 + 4} 10 H${W - 11}`, 2.4, iron[2], 1)}<circle cx="${W - 11}" cy="12" r="9" fill="none" stroke="${INK}" stroke-width="4"/><circle cx="${W - 11}" cy="12" r="9" fill="none" stroke="${iron[1]}" stroke-width="2"/><path d="M${W - 20} 12 H${W - 2} M${W - 11} 3 V21" stroke="${iron[1]}" stroke-width="1.6"/>${rod(`M${W - 11} 12 l7 9`, 2.2, WD.dark, 1)}`, 1.2);
      },
    },
    weir: {
      // Überlaufwehr: oben (Bild) die volle Rinne, darunter die Steinkante, über die das Wasser schäumend eine Stufe tiefer
      // in den Entlastungskanal fällt
      cat: 'dungeon', label: tr('Überlaufwehr'), h: 0, layer: 'rug',
      make: (v, B) => {
        const s = st(B);
        const r = mulberry(v + 641);
        let rip = '';
        for (let i = 0; i < 14; i++) rip += `M${f1(16 + r() * 100)} ${f1(10 + r() * 70)} q6 ${f1(4 + r() * 3)} ${f1(12 + r() * 10)} ${f1(2 + r() * 2)}`;
        let fall = '';
        for (let x = 12; x < 128; x += 5 + r() * 4) fall += `M${f1(x)} 112 q${f1((r() - 0.5) * 4)} 12 ${f1((r() - 0.5) * 3)} ${f1(18 + r() * 8)}`;
        let foam = '';
        for (let i = 0; i < 22; i++) foam += `<circle cx="${f1(12 + r() * 116)}" cy="${f1(138 + r() * 40)}" r="${f1(2 + r() * 5)}" fill="none" stroke="${SFOAM}" stroke-width="1.3" opacity="${f1(0.4 + r() * 0.4)}"/>`;
        return svg(140, 210, `<rect x="0" y="0" width="140" height="92" fill="${SEW[1]}"/><path d="${rip}" fill="none" stroke="${SEW[3]}" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>
          <rect x="0" y="108" width="140" height="102" fill="${SEW[0]}"/><rect x="0" y="108" width="140" height="30" fill="${SEW[2]}" opacity=".8"/><path d="${fall}" fill="none" stroke="${SFOAM}" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>${foam}
          <rect x="0" y="112" width="140" height="7" fill="#000" opacity=".35"/>
          <rect x="-2" y="90" width="144" height="20" rx="2" fill="${s[0]}" ${O}/><path d="M30 92 V108 M66 92 V108 M101 92 V108" stroke="${s[3]}" stroke-width="1.1" opacity=".6"/><path d="M0 93 H140" stroke="#fff" stroke-width="1.6" opacity=".3"/>`, 1.2);
      },
    },
    silt: {
      // Schlammbank: grau-brauner Schlick mit nassem Rand, darin Unrat – ein Knochen, ein Stiefel, Zweige, ein Lumpen
      cat: 'dungeon', label: tr('Schlammbank'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 681);
        let out = `<path d="${blob(v, 75, 50, 72, 44, 12, 0.3)}" fill="${MUD[0]}" opacity=".85"/><path d="${blob(v + 1, 74, 48, 62, 36, 11, 0.3)}" fill="${MUD[1]}"/><path d="${blob(v + 2, 70, 44, 38, 20, 9, 0.4)}" fill="${MUD[2]}" opacity=".8"/>`;
        let cr = '';
        for (let i = 0; i < 8; i++) cr += `M${f1(40 + r() * 70)} ${f1(30 + r() * 40)} l${f1((r() - 0.5) * 16)} ${f1((r() - 0.5) * 10)}`;
        out += `<path d="${cr}" stroke="${MUD[0]}" stroke-width="1.1" opacity=".7"/>`;
        const k = v % 4;
        if (k === 0 || k === 2) out += `<g transform="rotate(${f1(r() * 180)} 60 52)">${rod('M48 52 H72', 3.6, '#d9d3b8', 1)}<circle cx="47" cy="52" r="3.4" fill="#d9d3b8" ${T}/><circle cx="73" cy="52" r="3.4" fill="#d9d3b8" ${T}/></g>`;
        if (k === 1 || k === 2) out += `<path d="M92 34 l10 0 l2 14 l10 3 l0 6 l-20 0Z" fill="#3e3024" ${T} transform="rotate(${f1(r() * 60 - 30)} 100 46)"/>`;
        if (k === 3) out += `<path d="${blob(v + 9, 96, 54, 14, 8, 8, 0.5)}" fill="#8a7e64" ${T}/><path d="M86 52 q10 -4 20 2" stroke="#6a604c" stroke-width="1" fill="none"/>`;
        for (let i = 0; i < 3; i++) out += rod(`M${f1(30 + r() * 80)} ${f1(30 + r() * 40)} l${f1(12 + r() * 12)} ${f1((r() - 0.5) * 10)}`, 2, WD.dark, 0.9);
        return svg(150, 100, out, 1.8);
      },
    },
    pipeMouth: {
      // Rohrmündung in der Wand (Bildoberseite): Ton- oder Eisenrohr, darunter ein grünlicher Rinnsalfleck
      cat: 'dungeon', label: tr('Rohrmündung'), h: 4,
      make: (v) => {
        const r = mulberry(v + 691);
        const col = v % 2 ? ['#9a6a4a', '#7a4e34'] : [iron[1], iron[2]];
        const dx = (r() - 0.5) * 10;
        return svg(C, 56, `<path d="M28 22 Q${f1(26 + dx)} 40 ${f1(24 + dx)} 56 L${f1(46 + dx)} 56 Q${f1(44 + dx)} 40 42 22Z" fill="#4a5a40" opacity=".5"/><path d="M33 24 Q${f1(33 + dx * 0.6)} 40 ${f1(34 + dx)} 54" stroke="${SFOAM}" stroke-width="1.4" fill="none" opacity=".5"/>
          <rect x="19" y="0" width="32" height="22" rx="3" fill="${col[0]}" ${O}/><path d="M21 6 H49" stroke="${col[1]}" stroke-width="2"/><ellipse cx="35" cy="22" rx="13" ry="6" fill="${col[1]}" ${T}/><ellipse cx="35" cy="22.5" rx="9" ry="4" fill="#14100c"/>`, 1);
      },
    },
    outfall: {
      // Auslassbogen am Ende des Hauptsammlers: Pfeiler und gemauerter Bogen über der Öffnung, Gitter über der Rinne,
      // draußen (Bildunterseite) Tageslicht über dem Fluss; n Felder breit, Gitter über c Felder
      cat: 'dungeon', label: tr('Auslassbogen'), h: 0, layer: 'rug', light: { bright: 10, dim: 20, color: '#fff2d2' },
      make: (v, B) => {
        const n = 3 + (v % 4);
        const c = 1 + (Math.floor(v / 4) % 4);
        const W = n * C;
        const s = st(B);
        const r = mulberry(v + 661);
        let vous = '';
        for (let x = 22; x < W - 22; x += 13 + r() * 4) vous += `M${f1(x)} 45 l${f1((x - W / 2) * 0.03)} 18`;
        const g0 = (W - c * C) / 2;
        let heads = '';
        for (let x = g0 + 5; x < g0 + c * C - 3; x += 9) heads += `<circle cx="${f1(x)}" cy="53" r="2.8" fill="${iron[0]}" ${T}/>`;
        let moss = '';
        for (let i = 0; i < n * 2; i++) moss += `<path d="${blob(Math.floor(r() * 1e5), 10 + r() * (W - 20), 66 + r() * 6, 6 + r() * 6, 3 + r() * 2, 7, 0.5)}" fill="${['#5d7440', '#4c6236', '#6f8a4a'][i % 3]}" opacity=".8"/>`;
        return svg(W, 110, `<linearGradient id="of${v}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6dc" stop-opacity="0"/><stop offset=".5" stop-color="#fff2d0" stop-opacity=".45"/><stop offset="1" stop-color="#ffefc8" stop-opacity=".75"/></linearGradient><rect x="0" y="52" width="${W}" height="58" fill="url(#of${v})"/>
          <rect x="${g0}" y="50" width="${c * C}" height="12" fill="#000" opacity=".3"/>
          <rect x="0" y="42" width="${W}" height="22" fill="${s[2]}" ${O}/><path d="${vous}" stroke="${s[3]}" stroke-width="1.4"/><path d="M2 44.5 H${W - 2}" stroke="${s[0]}" stroke-width="2" opacity=".8"/><path d="M2 61 H${W - 2}" stroke="#000" stroke-width="2" opacity=".3"/>
          ${rod(`M${f1(g0)} 53 H${f1(g0 + c * C)}`, 4.4, iron[1])}${heads}${moss}
          <rect x="-2" y="26" width="24" height="54" rx="2" fill="${s[1]}" ${O}/><rect x="${W - 22}" y="26" width="24" height="54" rx="2" fill="${s[1]}" ${O}/><path d="M2 40 H18 M2 56 H18 M2 70 H18 M${W - 18} 40 H${W - 2} M${W - 18} 56 H${W - 2} M${W - 18} 70 H${W - 2}" stroke="${s[3]}" stroke-width="1.1" opacity=".7"/>`, 1.4);
      },
    },
    fightPit: {
      // Kampfgrube: zwei Stufen tief in den Boden gesenkt, Sand mit Blutflecken, Holzgeländer am Rand, eine Rampe mit
      // Fallgitter an der Bildunterseite, eine Falltür im Grubenboden; 8–12 Felder, eckig oder rund
      cat: 'dungeon', label: tr('Kampfgrube'), h: 0, layer: 'rug',
      make: (v, B) => {
        const n = 8 + (v % 5);
        const round = Math.floor(v / 5) % 2;
        const W = n * C;
        const s = st(B);
        const r = mulberry(v + 671);
        const rim = 16;
        const fl = rim + 30;
        const R0 = W / 2;
        const sand = ['#a88d62', '#b89c6c', '#c6ab7a', '#8c7450'];
        let out = '';
        let floorClip;
        if (round) {
          out += `<circle cx="${R0}" cy="${R0}" r="${R0 - 2}" fill="${s[1]}" ${O}/><linearGradient id="fpw${v}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s[3]}"/><stop offset=".55" stop-color="${s[2]}"/><stop offset="1" stop-color="${s[0]}"/></linearGradient><circle cx="${R0}" cy="${R0}" r="${R0 - rim}" fill="url(#fpw${v})" ${T}/>`;
          for (let i = 0; i < 3; i++) out += `<circle cx="${R0}" cy="${R0}" r="${f1(R0 - rim - 8 - i * 8)}" fill="none" stroke="${s[3]}" stroke-width="1" opacity=".5"/>`;
          floorClip = `<clipPath id="fpc${v}"><circle cx="${R0}" cy="${R0}" r="${R0 - fl}"/></clipPath>`;
          out += `${floorClip}<circle cx="${R0}" cy="${R0}" r="${R0 - fl}" fill="${sand[1]}" ${T}/>`;
        } else {
          out += `<rect x="2" y="2" width="${W - 4}" height="${W - 4}" rx="3" fill="${s[1]}" ${O}/>`;
          const q = (pts, c) => `<path d="M${pts.map(([x, y]) => `${x} ${y}`).join(' L')}Z" fill="${c}" ${T}/>`;
          out += q([[rim, rim], [W - rim, rim], [W - fl, fl], [fl, fl]], s[3]) + q([[rim, rim], [fl, fl], [fl, W - fl], [rim, W - rim]], s[3]);
          out += q([[W - rim, rim], [W - rim, W - rim], [W - fl, W - fl], [W - fl, fl]], s[0]) + q([[rim, W - rim], [W - rim, W - rim], [W - fl, W - fl], [fl, W - fl]], s[2]);
          let co = '';
          for (let k = 1; k < 3; k++) {
            const a = rim + ((fl - rim) * k) / 3;
            co += `M${a} ${a} H${W - a} V${W - a} H${a}Z`;
          }
          out += `<path d="${co}" fill="none" stroke="${INK}" stroke-width=".8" opacity=".45"/>`;
          floorClip = `<clipPath id="fpc${v}"><rect x="${fl}" y="${fl}" width="${W - 2 * fl}" height="${W - 2 * fl}"/></clipPath>`;
          out += `${floorClip}<rect x="${fl}" y="${fl}" width="${W - 2 * fl}" height="${W - 2 * fl}" fill="${sand[1]}" ${T}/>`;
        }
        // Sand: Harkspuren, hellere und dunklere Flecken, Blut, Schatten der Grubenwand oben und links
        let rake = '';
        for (let i = 0; i < n * 3; i++) {
          const x = fl + r() * (W - 2 * fl);
          const y = fl + r() * (W - 2 * fl);
          rake += `M${f1(x)} ${f1(y)} q${f1(12 + r() * 10)} ${f1(-4 - r() * 3)} ${f1(26 + r() * 18)} 0`;
        }
        let spots = '';
        for (let i = 0; i < n * 2; i++) spots += `<path d="${blob(Math.floor(r() * 1e5), fl + r() * (W - 2 * fl), fl + r() * (W - 2 * fl), 10 + r() * 22, 8 + r() * 14, 8, 0.4)}" fill="${sand[i % 2 ? 2 : 3]}" opacity=".35"/>`;
        for (let i = 0; i < 4 + (n >> 1); i++) spots += `<path d="${blob(Math.floor(r() * 1e5), W * (0.25 + r() * 0.5), W * (0.25 + r() * 0.5), 5 + r() * 9, 4 + r() * 6, 8, 0.6)}" fill="#6a2620" opacity="${f1(0.35 + r() * 0.3)}"/>`;
        const hx = W * (r() < 0.5 ? 0.3 : 0.62);
        const hy = W * (r() < 0.5 ? 0.3 : 0.55);
        const hatch = `<rect x="${f1(hx)}" y="${f1(hy)}" width="56" height="56" rx="2" fill="${WD.mid}" ${O}/>${grain(hx + 2, hy + 2, 52, 52, v + 3, true)}<path d="M${f1(hx)} ${f1(hy + 14)} h56 M${f1(hx)} ${f1(hy + 42)} h56" stroke="${iron[2]}" stroke-width="3"/><circle cx="${f1(hx + 28)}" cy="${f1(hy + 28)}" r="4" fill="none" stroke="${iron[1]}" stroke-width="2"/>`;
        out += `<g clip-path="url(#fpc${v})">${spots}<path d="${rake}" fill="none" stroke="${sand[3]}" stroke-width="1.2" stroke-linecap="round" opacity=".45"/>${hatch}<rect x="0" y="0" width="${W}" height="${fl + 16}" fill="#000" opacity=".22"/><rect x="0" y="0" width="${fl + 16}" height="${W}" fill="#000" opacity=".22"/></g>`;
        // Rampe mit Fallgitter (Bildunterseite)
        const rx0 = W / 2 - 70;
        let tread = '';
        for (let y = W - fl + 4; y < W - 4; y += 8) tread += `M${rx0 + 3} ${y} H${rx0 + 137}`;
        out += `<rect x="${rx0}" y="${W - fl - 2}" width="140" height="${fl}" fill="${s[0]}" ${O}/><path d="${tread}" stroke="${s[3]}" stroke-width="1.1" opacity=".7"/><path d="M${rx0} ${W - fl - 2} V${W - 4} M${rx0 + 140} ${W - fl - 2} V${W - 4}" stroke="#000" stroke-width="5" opacity=".25"/>`;
        let heads = '';
        for (let x = rx0 + 8; x < rx0 + 136; x += 9) heads += `<circle cx="${x}" cy="${W - fl}" r="2.5" fill="${iron[0]}" ${T}/>`;
        out += rod(`M${rx0 + 2} ${W - fl} H${rx0 + 138}`, 4, iron[1]) + heads;
        // Geländer auf der Kante: Pfosten und Holm, an der Rampe offen
        const posts = [];
        let rail = '';
        if (round) {
          const rr = R0 - rim / 2;
          const gap = Math.asin(Math.min(1, 80 / rr));
          const a0 = Math.PI / 2 + gap;
          const a1 = Math.PI / 2 - gap + 2 * Math.PI;
          rail = `M${f1(R0 + Math.cos(a0) * rr)} ${f1(R0 + Math.sin(a0) * rr)} A${f1(rr)} ${f1(rr)} 0 1 1 ${f1(R0 + Math.cos(a1) * rr)} ${f1(R0 + Math.sin(a1) * rr)}`;
          const m = Math.round(((a1 - a0) * rr) / 36);
          for (let i = 0; i <= m; i++) posts.push([R0 + Math.cos(a0 + ((a1 - a0) * i) / m) * rr, R0 + Math.sin(a0 + ((a1 - a0) * i) / m) * rr]);
        } else {
          const e = rim / 2;
          rail = `M${rx0 - 6} ${W - e} H${e} V${e} H${W - e} V${W - e} H${rx0 + 146}`;
          for (let x = e; x <= W - e; x += 35) posts.push([x, e]);
          for (let y = e + 35; y <= W - e; y += 35) posts.push([e, y], [W - e, y]);
          for (let x = e + 35; x < W - e; x += 35) if (x < rx0 - 8 || x > rx0 + 148) posts.push([x, W - e]);
        }
        out += rod(rail, 3.2, WD.mid, 1.1);
        for (const [x, y] of posts) out += `<rect x="${f1(x - 3.5)}" y="${f1(y - 3.5)}" width="7" height="7" rx="1" fill="${WD.dark}" ${T}/>`;
        return svg(W, W, out, 2);
      },
    },
  };

  /** Rinne: Steinkanten oben und unten, Wasser oder Lava dazwischen, Gitter an den Enden. */
  function channelSvg(v, B, lava) {
    const n = 2 + (v % 12);
    const W = n * C;
    const s = st(B);
    const r = mulberry(v + (lava ? 91 : 13));
    const w = B.water || ['#143c44', '#1a4c54', '#235e66', '#2f747a'];
    let flow = '';
    for (let i = 0; i < n * 3; i++) {
      const x = 14 + r() * (W - 40);
      const y = 26 + r() * 18;
      flow += `M${f1(x)} ${f1(y)} q8 ${f1(-2 + r() * 4)} ${f1(14 + r() * 16)} 0`;
    }
    let joints = '';
    for (let x = 10 + r() * 20; x < W - 6; x += 30 + r() * 14) joints += `M${f1(x)} 3 V14 M${f1(x + 14)} 56 V67`;
    const inner = lava
      ? `<rect x="2" y="15" width="${W - 4}" height="40" fill="#4a1a0e"/><rect x="2" y="19" width="${W - 4}" height="32" fill="#e8622e"/><path d="${flow}" fill="none" stroke="#ffcf6a" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>${Array.from({ length: n * 2 }, () => `<path d="${blob(Math.floor(r() * 1e5), 10 + r() * (W - 20), 25 + r() * 20, 6 + r() * 6, 3 + r() * 2, 6, 0.5)}" fill="#3a1c12" opacity=".85"/>`).join('')}`
      : `<rect x="2" y="15" width="${W - 4}" height="40" fill="${w[1]}"/><path d="M2 18 H${W - 2}" stroke="#000" stroke-width="6" opacity=".3"/><path d="${flow}" fill="none" stroke="${B.foam || '#8fc0c0'}" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>`;
    const grate = (x) => `<rect x="${x}" y="14" width="10" height="42" fill="#1a1714" ${T}/>${[18, 26, 34, 42, 50].map((y) => `<path d="M${x} ${y} h10" stroke="${iron[0]}" stroke-width="1.8"/>`).join('')}`;
    return svg(W, 70, `<rect x="0" y="2" width="${W}" height="66" fill="${s[1]}" ${O}/>${inner}<path d="M0 15 H${W} M0 55 H${W}" stroke="${INK}" stroke-width="2"/><path d="${joints}" stroke="${s[3]}" stroke-width="1" opacity=".6"/><path d="M0 5 H${W}" stroke="${s[0]}" stroke-width="2" opacity=".6"/>${lava ? '' : grate(2) + grate(W - 12)}`, 1.4);
  }
}
