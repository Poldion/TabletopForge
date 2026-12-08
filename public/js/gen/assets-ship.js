// Kartenbauer: Gegenstände für den Generator „ship“ (gen/ship.js) und den Schiffs-Baukasten im Stil des Katalogs –
// siehe mb-assets5.js als Vorbild (svg(), Konturfarbe INK, gedeckte Farben, Licht von links oben).
// Alles von oben gesehen. Schiffsteile sind so gezeichnet, dass die Bildoberseite nach vorn (zum Bug) zeigt; Teile an
// der Reling (Kanone, Wanten, Fender …) zeigen mit der Oberseite nach außen, Heckteile mit der Oberseite zum Schiff.
// Wie sie am Rumpf einrasten, steht in MODULES (mb-assets.js). Größen, die von der Variante abhängen, in ship-dims.js.
import { tr } from '../i18n.js';
import { shipSize, mastInfo, HATCHES, BOATS } from './ship-dims.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function shipAssets(h) {
  const { svg, svgF, O, T, WD, disc, grain, smoothPath, f1, INK, mulberry } = h;
  const iron = ['#8a897e', '#6c6b64', '#4a4944', '#2a2622'];
  const rope = '#b5aa85';
  const ropeDark = '#8f8462';
  const canvasCol = ['#ddd5b8', '#cfc6a4', '#b9af8c']; // Segeltuch hell … Schatten
  const brick = ['#a5563e', '#954b36', '#b0644a'];
  const fire = { bright: 20, dim: 20, color: '#ff9a4a', flicker: true };
  const lamp = { bright: 15, dim: 15, color: '#ffd9a0' };
  /** Linie mit dunkler Kontur (Rundholz, Tau, Kette). */
  const rod = (d, w, col, o = 1.3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const P = (pts, close = true) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') + (close ? 'Z' : '');
  const box = (x, y, w, hh, fill, rx = 2.5, line = O) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(hh)}" rx="${rx}" fill="${fill}" ${line}/>`;
  /** Brett mit Maserung. */
  const board = (x, y, w, hh, fill = WD.top, seed = 3, vertical = false) => `${box(x, y, w, hh, fill)}${grain(x + 2, y + 2, w - 4, hh - 4, seed, vertical)}`;
  /** Fass von oben (Deckel mit Dauben). */
  const cask = (x, y, r, k = 0) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="#6b5a40" ${O}/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.86)}" fill="none" stroke="#55544a" stroke-width="2"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.72)}" fill="${['#8a7049', '#83693f', '#8f7650'][k % 3]}" ${T}/><path d="M${f1(x - r * 0.5)} ${f1(y - r * 0.5)} L${f1(x + r * 0.5)} ${f1(y + r * 0.5)}" stroke="${WD.line}" stroke-width="1" opacity=".7"/>`;
  /** Aufgeschossenes Tau. */
  const coil = (x, y, r) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${rope}" ${O}/>${[0.75, 0.5].map((k) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * k)}" fill="none" stroke="${ropeDark}" stroke-width="1.2"/>`).join('')}<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.25)}" fill="#3a3226"/>`;
  /** Gerolltes Segel entlang einer Strecke (mit Zeisingen). */
  const furled = (x1, y1, x2, y2, th = 11, seed = 1) => {
    const r = mulberry(seed);
    const L = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / L;
    const uy = (y2 - y1) / L;
    const nx = -uy;
    const ny = ux;
    const top = [];
    const bot = [];
    for (let s = 0; s <= L; s += 9) {
      const k = Math.min(1, s / 14, (L - s) / 14) * (0.85 + r() * 0.3);
      top.push([x1 + ux * s + nx * (th / 2) * k, y1 + uy * s + ny * (th / 2) * k]);
      bot.push([x1 + ux * s - nx * (th / 2) * k * 0.8, y1 + uy * s - ny * (th / 2) * k * 0.8]);
    }
    let ties = '';
    for (let s = 14; s < L - 8; s += 22) ties += `M${f1(x1 + ux * s + nx * th * 0.55)} ${f1(y1 + uy * s + ny * th * 0.55)} L${f1(x1 + ux * s - nx * th * 0.5)} ${f1(y1 + uy * s - ny * th * 0.5)}`;
    return `<path d="${P([...top, ...bot.reverse()])}" fill="${canvasCol[0]}" ${T}/><path d="${P(top, false)}" fill="none" stroke="${canvasCol[2]}" stroke-width="2.4" opacity=".6"/><path d="${ties}" stroke="${ropeDark}" stroke-width="1.6"/>`;
  };
  /** Mast von oben: Stamm mit Eisenband und Kappe. */
  const trunk = (x, y, r = 12) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${WD.dark}" ${O}/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.68)}" fill="${WD.top}" ${T}/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.86)}" fill="none" stroke="${iron[1]}" stroke-width="1.8"/><circle cx="${f1(x - r * 0.2)}" cy="${f1(y - r * 0.2)}" r="${f1(r * 0.25)}" fill="none" stroke="${WD.line}" stroke-width=".9"/>`;
  /** Kanonenrohr von oben (Mündung oben). */
  const barrel = (cx, y0, y1, w0, w1) => `<path d="M${f1(cx - w0 / 2)} ${y0} H${f1(cx + w0 / 2)} L${f1(cx + w1 / 2)} ${y1} Q${cx} ${y1 + 8} ${f1(cx - w1 / 2)} ${y1}Z" fill="${iron[2]}" ${O}/><path d="M${f1(cx - w0 / 2 + 3)} ${y0 + 4} L${f1(cx - w1 / 2 + 3)} ${y1 - 4}" stroke="${iron[0]}" stroke-width="1.8" opacity=".6"/><rect x="${f1(cx - w0 / 2 - 1)}" y="${y0 - 2}" width="${f1(w0 + 2)}" height="5" rx="1.4" fill="${iron[1]}" ${T}/>`;
  const flame = (x, y, s = 1) => `<path d="M${f1(x - 7 * s)} ${f1(y + 4 * s)} Q${f1(x - 9 * s)} ${f1(y - 5 * s)} ${f1(x - 2 * s)} ${f1(y - 8 * s)} Q${f1(x - 1 * s)} ${f1(y - 2 * s)} ${f1(x + 3 * s)} ${f1(y - 7 * s)} Q${f1(x + 9 * s)} ${f1(y - 2 * s)} ${f1(x + 7 * s)} ${f1(y + 5 * s)}Z" fill="#e8922e" stroke="#a8501e" stroke-width="1.1"/><path d="M${f1(x - 3 * s)} ${f1(y + 3 * s)} Q${f1(x - 3 * s)} ${f1(y - 2 * s)} ${f1(x)} ${f1(y - 3 * s)} Q${f1(x + 4 * s)} ${f1(y)} ${f1(x + 3 * s)} ${f1(y + 3 * s)}Z" fill="#f2c24a"/>`;
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  const size = (t, v) => shipSize(t, v);

  const items = {
    // --- Masten und Takelage --------------------------------------------------------------------------------------------
    shipMast: {
      // Rah mit festgemachtem Segel quer zum Schiff (Lateinrah: lang und schräg, längs des Schiffs)
      cat: 'ship', label: tr('Mast mit Rah'), h: 40,
      make: (v) => {
        const [w, hh] = size('shipMast', v);
        const { lateen } = mastInfo(v);
        const r = mulberry(v + 3);
        if (lateen) {
          const a = [w - 8, 6];
          const b = [8, hh - 6];
          return svg(w, hh, `${furled(a[0] - 6, a[1] + 10, b[0] - 6, b[1] - 6, 11, v)}${rod(`M${f1(a[0])} ${f1(a[1])} L${f1(b[0])} ${f1(b[1])}`, 4.2, WD.mid)}${rod(`M${f1(w / 2)} ${f1(hh / 2)} L${f1(a[0] - 6)} ${f1(hh * 0.18)} M${f1(w / 2)} ${f1(hh / 2)} L${f1(b[0] + 4)} ${f1(hh * 0.86)}`, 1.1, rope, 0.6)}${trunk(w / 2, hh / 2, 11)}`, 1.4);
        }
        const cy = 26;
        const lines = `${rod(`M${f1(w / 2)} ${cy + 2} L10 ${hh - 4} M${f1(w / 2)} ${cy + 2} L${w - 10} ${hh - 4}`, 1, rope, 0.6)}`;
        return svg(w, hh, `${lines}${furled(10, cy + 11, w - 10, cy + 11, 16, v)}${rod(`M5 ${cy} Q${f1(w / 2)} ${f1(cy - 3 - r())} ${w - 5} ${cy}`, 6, WD.mid)}${rod(`M${f1(w / 2 - 20)} ${cy - 1} H${f1(w / 2 + 20)}`, 7, WD.dark, 1)}${trunk(w / 2, cy + 3, 13)}`, 1.4);
      },
    },
    mastFish: {
      // Mastfisch eines Langschiffs: schwerer Block auf der Mittellinie, der Mast steckt darin
      cat: 'ship', label: tr('Mastfisch'), h: 30,
      make: () => svg(70, 150, `<path d="M35 4 Q58 30 54 75 Q58 120 35 146 Q12 120 16 75 Q12 30 35 4Z" fill="${WD.mid}" ${O}/>${grain(20, 12, 30, 126, 17, true)}${trunk(35, 70, 14)}`, 1.6),
    },
    mastTrunk: {
      // Mast, der durch ein Deck läuft (ohne Rah – die hängt weiter oben), mit Keilen im Deck
      cat: 'ship', label: tr('Mast (durchs Deck)'), h: 40,
      make: () => svg(54, 54, `<circle cx="27" cy="27" r="23" fill="${WD.dark}" ${O}/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M${f1(27 + Math.cos(i * 0.785) * 15)} ${f1(27 + Math.sin(i * 0.785) * 15)} L${f1(27 + Math.cos(i * 0.785) * 22)} ${f1(27 + Math.sin(i * 0.785) * 22)}" stroke="${WD.line}" stroke-width="1.4"/>`).join('')}${trunk(27, 27, 15)}`, 1.2),
    },
    fifeRail: {
      // Nagelbank rund um den Mastfuß mit Belegnägeln und aufgeschossenen Enden (niedriges Hindernis)
      cat: 'ship', label: tr('Nagelbank'), h: 7,
      make: (v) => {
        const s = (v | 0) % 2 ? 105 : 140;
        const m = s / 2;
        let pins = '';
        for (let x = 18; x <= s - 18; x += 12) pins += `<circle cx="${x}" cy="13" r="2.6" fill="${WD.pale}" stroke="${INK}" stroke-width=".9"/>`;
        for (let y = 26; y <= s - 26; y += 12) pins += `<circle cx="13" cy="${y}" r="2.6" fill="${WD.pale}" stroke="${INK}" stroke-width=".9"/><circle cx="${s - 13}" cy="${y}" r="2.6" fill="${WD.pale}" stroke="${INK}" stroke-width=".9"/>`;
        return svg(s, s, `${box(5, 5, s - 10, 16, WD.mid)}${box(5, 5, 16, s - 18, WD.mid)}${box(s - 21, 5, 16, s - 18, WD.mid)}${pins}${coil(24, s - 22, 11)}${coil(s - 24, s - 24, 10)}<circle cx="${m}" cy="${m}" r="${f1(s * 0.2)}" fill="#000" opacity=".12"/>`, 1.6);
      },
    },
    shrouds: {
      // Wanten an der Rüste außen an der Bordwand: Juffern, nach innen zum Mast laufende Taue mit Webeleinen
      cat: 'ship', label: tr('Wanten'), h: 10,
      make: (v) => {
        const [w, hh] = size('shrouds', v);
        let lines = '';
        let rat = '';
        const n = Math.max(3, Math.round(w / 22));
        const xs = Array.from({ length: n }, (_, i) => 14 + ((w - 28) * i) / (n - 1));
        for (const x of xs) lines += `M${f1(x)} 16 L${f1(w / 2 + (x - w / 2) * 0.55)} ${hh - 2}`;
        for (let y = 26; y < hh - 4; y += 9) rat += `M${f1(14 + ((w / 2 - 14) * 0.45 * (y - 16)) / (hh - 18))} ${y} L${f1(w - 14 - ((w / 2 - 14) * 0.45 * (y - 16)) / (hh - 18))} ${y}`;
        return svg(w, hh, `<path d="${lines}" fill="none" stroke="${INK}" stroke-width="2.4"/><path d="${lines}" fill="none" stroke="${rope}" stroke-width="1.2"/><path d="${rat}" fill="none" stroke="${ropeDark}" stroke-width=".9" opacity=".85"/>${box(4, 6, w - 8, 12, WD.dark, 2)}${xs.map((x) => `<circle cx="${f1(x)}" cy="12" r="4.2" fill="${WD.mid}" ${T}/><circle cx="${f1(x)}" cy="12" r="1.3" fill="${INK}"/>`).join('')}`, 1.2);
      },
    },
    fightingTop: {
      // Mars: runde Plattform am Mast mit Geländer, nur über die Wanten zu erreichen (Obergeschoss)
      cat: 'ship', label: tr('Mars (Mastkorb)'), h: 8,
      make: (v) => {
        const [d] = size('fightingTop', v);
        const c = d / 2;
        let spokes = '';
        for (let i = 0; i < 12; i++) spokes += `M${f1(c + Math.cos((i / 12) * 6.283) * (c * 0.32))} ${f1(c + Math.sin((i / 12) * 6.283) * (c * 0.32))} L${f1(c + Math.cos((i / 12) * 6.283) * (c - 8))} ${f1(c + Math.sin((i / 12) * 6.283) * (c - 8))}`;
        return svg(d, d, `<circle cx="${c}" cy="${c}" r="${c - 3}" fill="${WD.dark}" ${O}/><circle cx="${c}" cy="${c}" r="${c - 9}" fill="${WD.top}" ${T}/><path d="${spokes}" stroke="${WD.line}" stroke-width="1.1"/>${trunk(c, c, Math.max(9, c * 0.22))}<circle cx="${c}" cy="${c}" r="${c - 5}" fill="none" stroke="${WD.pale}" stroke-width="1.4" stroke-dasharray="3 6"/>`, 1.4);
      },
    },
    crowsNest: {
      cat: 'ship', label: tr('Krähennest'), h: 10,
      make: () => svg(70, 70, `${disc(35, 35, 30, '#7d6542', '#5f4c33')}<circle cx="35" cy="35" r="22" fill="#4a3c29" ${T}/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${f1(35 + Math.cos(i * 1.047) * 23)} ${f1(35 + Math.sin(i * 1.047) * 23)} L${f1(35 + Math.cos(i * 1.047) * 30)} ${f1(35 + Math.sin(i * 1.047) * 30)}" stroke="${iron[1]}" stroke-width="2.4"/>`).join('')}${trunk(35, 35, 9)}`, 1.4),
    },
    swingLine: {
      // Schwingtau von einer Rah: lose hängendes Tauende mit Knoten
      cat: 'ship', label: tr('Schwingtau'), h: 2, layer: 'rug',
      make: (v) => svg(30, 140, `${rod(`M15 6 Q${8 + (v % 3) * 4} 60 15 118`, 2.6, rope, 0.9)}<circle cx="15" cy="124" r="6" fill="${rope}" ${T}/><path d="M11 122 Q15 128 19 122" fill="none" stroke="${ropeDark}" stroke-width="1"/>`, 1),
    },

    // --- Luken, Gräting, Leitern ----------------------------------------------------------------------------------------
    cargoHatch: {
      // Luke mit Süll: geschlossen mit Lukendeckeln, offen mit dem Niedergang nach unten
      cat: 'ship', label: tr('Luke (mit Süll)'), h: 3, layer: 'rug',
      make: (v) => {
        const k = v >= 0 && v <= 4 ? v | 0 : 1;
        const [w, hh] = HATCHES[k];
        const open = k >= 3;
        let s = `${box(3, 3, w - 6, hh - 6, WD.dark, 3)}`;
        if (open) {
          s += `<rect x="11" y="11" width="${w - 22}" height="${hh - 22}" fill="#211a14"/>`;
          const lx0 = w / 2 - 14;
          const lx1 = w / 2 + 14;
          s += `<path d="M${lx0} 14 V${hh - 12} M${lx1} 14 V${hh - 12}" stroke="${WD.mid}" stroke-width="4"/>`;
          for (let y = 22; y < hh - 14; y += 12) s += `<path d="M${lx0} ${y} H${lx1}" stroke="${WD.top}" stroke-width="3.4" opacity="${f1(1 - (y / hh) * 0.6)}"/>`;
          s += `<rect x="11" y="11" width="${w - 22}" height="${hh - 22}" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
        } else {
          const n = Math.max(2, Math.round((hh - 18) / 22));
          for (let i = 0; i < n; i++) s += board(10, 10 + ((hh - 20) * i) / n, w - 20, (hh - 20) / n - 1.5, i % 2 ? WD.mid : WD.top, 7 + i);
          s += `<path d="M${f1(w * 0.3)} 10 V${hh - 10} M${f1(w * 0.7)} 10 V${hh - 10}" stroke="${WD.dark}" stroke-width="3.2"/>`;
          s += `<circle cx="${f1(w / 2)}" cy="${f1(hh / 2)}" r="5" fill="none" stroke="${iron[2]}" stroke-width="2.4"/>`;
        }
        return svg(w, hh, s, 1.4);
      },
    },
    grating: {
      // Gräting: Gitterdeckel über dem Mitteldeck, Licht und Luft fürs Deck darunter
      cat: 'ship', label: tr('Gräting'), h: 2, layer: 'rug',
      make: () => {
        let s = `${box(4, 4, 132, 132, WD.dark, 3)}<rect x="12" y="12" width="116" height="116" fill="#2a2420"/>`;
        for (let p = 12; p <= 128; p += 11.6) s += `<path d="M${f1(p)} 12 V128" stroke="${WD.mid}" stroke-width="4"/>`;
        for (let p = 12; p <= 128; p += 11.6) s += `<path d="M12 ${f1(p)} H128" stroke="${WD.top}" stroke-width="3.4"/>`;
        return svg(140, 140, `${s}<rect x="12" y="12" width="116" height="116" fill="none" stroke="${INK}" stroke-width="1.6"/>`, 1.2);
      },
    },
    shipLadder: {
      // steile Treppe (Niedergang) zum nächsten Deck: oben liegt das höhere Ende
      cat: 'ship', label: tr('Schiffsleiter'), h: 0, layer: 'rug',
      make: () => {
        let s = `${box(8, 4, 54, 132, '#3a2e22', 2)}`;
        for (let i = 0; i < 9; i++) s += board(12, 8 + i * 14.2, 46, 9.4, i % 2 ? WD.mid : WD.top, 40 + i);
        s += `${rod('M6 6 V134', 3.2, WD.dark, 1)}${rod('M64 6 V134', 3.2, WD.dark, 1)}${rod('M3 10 Q2 70 4 132 M67 10 Q68 70 66 132', 1.2, rope, 0.6)}`;
        return svg(70, 140, s, 1.2);
      },
    },

    // --- Decksmaschinen ---------------------------------------------------------------------------------------------------
    capstan: {
      // Gangspill: Trommel mit Klampen; mit eingesteckten Spaken drei Felder weit
      cat: 'ship', label: tr('Gangspill'), h: 12,
      make: (v) => {
        const bars = (v | 0) % 2 === 1;
        const s = bars ? 210 : 70;
        const c = s / 2;
        let b = '';
        if (bars) for (let i = 0; i < 6; i++) b += rod(`M${f1(c + Math.cos((i / 6) * 6.283 + 0.3) * 30)} ${f1(c + Math.sin((i / 6) * 6.283 + 0.3) * 30)} L${f1(c + Math.cos((i / 6) * 6.283 + 0.3) * (c - 6))} ${f1(c + Math.sin((i / 6) * 6.283 + 0.3) * (c - 6))}`, 5, WD.pale, 1.3);
        let whelps = '';
        for (let i = 0; i < 8; i++) whelps += `<path d="M${f1(c + Math.cos((i / 8) * 6.283) * 18)} ${f1(c + Math.sin((i / 8) * 6.283) * 18)} L${f1(c + Math.cos((i / 8) * 6.283) * 30)} ${f1(c + Math.sin((i / 8) * 6.283) * 30)}" stroke="${WD.dark}" stroke-width="4.4"/>`;
        return svg(s, s, `${b}<circle cx="${c}" cy="${c}" r="31" fill="${WD.mid}" ${O}/>${whelps}<circle cx="${c}" cy="${c}" r="19" fill="${WD.top}" ${O}/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${f1(c + Math.cos(i * 1.047 + 0.3) * 12 - 3)}" y="${f1(c + Math.sin(i * 1.047 + 0.3) * 12 - 3)}" width="6" height="6" fill="#2a2420"/>`).join('')}<circle cx="${c}" cy="${c}" r="5" fill="${iron[1]}" ${T}/>`, 1.4);
      },
    },
    windlass: {
      // Ankerwinde quer zum Schiff: Walze zwischen zwei Betingen, Pallen in der Mitte
      cat: 'ship', label: tr('Ankerwinde'), h: 10,
      make: () => svg(210, 64, `${box(6, 18, 198, 28, WD.mid, 12)}${grain(10, 22, 190, 20, 51)}${[40, 80, 130, 170].map((x) => `<rect x="${x - 3}" y="18" width="6" height="28" fill="#2a2420" opacity=".75"/>`).join('')}${box(92, 10, 26, 44, WD.dark)}${box(4, 4, 22, 56, WD.dark)}${box(184, 4, 22, 56, WD.dark)}${rod('M100 32 H110', 3, iron[1], 1)}`, 1.4),
    },
    shipPumps: {
      // Lenzpumpen: zwei Rohre am Großmast mit dem Pumpenschwengel dazwischen
      cat: 'ship', label: tr('Lenzpumpen'), h: 12,
      make: () => svg(110, 70, `${rod('M18 35 H92', 5, WD.pale, 1.3)}${disc(22, 35, 17, WD.mid, WD.dark, `<circle cx="22" cy="35" r="8" fill="#2a2420"/>`, 'pa')}${disc(88, 35, 17, WD.mid, WD.dark, `<circle cx="88" cy="35" r="8" fill="#2a2420"/>`, 'pb')}${box(48, 26, 14, 18, iron[1], 2)}`, 1.4),
    },
    belfry: {
      cat: 'ship', label: tr('Schiffsglocke'), h: 16,
      make: () => svg(70, 70, `${box(6, 14, 58, 12, WD.dark)}${box(6, 44, 58, 12, WD.dark)}${box(6, 10, 10, 50, WD.mid)}${box(54, 10, 10, 50, WD.mid)}<circle cx="35" cy="35" r="13" fill="#a58f4e" ${O}/><circle cx="35" cy="35" r="8" fill="#7a6a3a" ${T}/><circle cx="35" cy="35" r="3" fill="${INK}"/>`, 1.4),
    },

    // --- Steuer ----------------------------------------------------------------------------------------------------------
    rudder: {
      // Ruderblatt hinter Achtersteven oder Spiegel (Oberseite zum Schiff)
      cat: 'ship', label: tr('Ruder'), h: 6,
      make: () => svg(40, 140, `<path d="M14 6 H26 L30 40 Q33 100 26 134 H14 Q7 100 10 40Z" fill="${WD.mid}" ${O}/>${grain(13, 12, 14, 116, 61, true)}${[30, 70, 110].map((y) => `<path d="M10 ${y} H30" stroke="${iron[2]}" stroke-width="3"/>`).join('')}${box(12, 2, 16, 12, WD.dark, 2)}`, 1.3),
    },
    tiller: {
      // Pinne: lange Stange vom Ruderkopf nach vorn (Oberseite = vorn)
      cat: 'ship', label: tr('Pinne'), h: 6,
      make: () => svg(36, 210, `${rod('M18 10 Q20 110 18 196', 7, WD.top, 1.5)}${box(8, 186, 20, 20, WD.dark, 3)}<circle cx="18" cy="10" r="5" fill="${WD.pale}" ${T}/>${rod('M6 150 Q18 160 30 150', 1.3, rope, 0.6)}`, 1.2),
    },
    whipstaff: {
      // Kolderstock: senkrechter Hebel in einer geschlitzten Platte
      cat: 'ship', label: tr('Kolderstock'), h: 16,
      make: () => svg(70, 70, `${box(6, 6, 58, 58, WD.dark, 3)}${box(12, 12, 46, 46, WD.mid, 2)}<rect x="31" y="14" width="8" height="42" rx="3" fill="#2a2420"/>${rod('M35 35 L35 18', 6, WD.pale, 1.4)}<circle cx="35" cy="17" r="5" fill="${WD.top}" ${T}/>`, 1.4),
    },
    shipWheel: {
      // Doppeltes Steuerrad (von oben schmal, mit Speichen), dazwischen die Trommel
      cat: 'ship', label: tr('Steuerrad'), h: 22,
      make: () => {
        const wheel = (y) => {
          let sp = '';
          for (let x = 14; x <= 126; x += 14) sp += `M${x} ${y - 9} V${y + 9}`;
          return `${rod(sp, 3, WD.pale, 1)}${box(18, y - 4, 104, 8, WD.mid, 4)}`;
        };
        return svg(140, 60, `${box(56, 14, 28, 32, WD.dark, 3)}${rod('M10 30 H130', 4, iron[1], 1)}${wheel(18)}${wheel(42)}`, 1.3);
      },
    },
    binnacle: {
      cat: 'ship', label: tr('Kompasshaus'), h: 12, light: { bright: 5, dim: 5, color: '#ffd9a0' },
      make: () => svg(52, 52, `${box(4, 4, 44, 44, WD.mid, 4)}<circle cx="26" cy="26" r="14" fill="#a58f4e" ${O}/><circle cx="26" cy="26" r="10" fill="#e6dcc0" ${T}/><path d="M26 17 L29 26 L26 35 L23 26Z" fill="#7a4038"/><circle cx="26" cy="26" r="1.6" fill="${INK}"/>`, 1.2),
    },
    steeringOar: {
      // Seitenruder eines Langschiffs: breites Blatt, oben die Querpinne
      cat: 'ship', label: tr('Seitenruder'), h: 6,
      make: () => svg(70, 210, `<path d="M35 70 Q54 110 50 170 Q46 204 35 206 Q24 204 20 170 Q16 110 35 70Z" fill="${WD.mid}" ${O}/>${grain(24, 90, 22, 104, 71, true)}${rod('M35 10 V90', 7, WD.top, 1.5)}${rod('M35 22 L64 14', 4, WD.pale, 1.2)}`, 1.4),
    },

    // --- Waffen ----------------------------------------------------------------------------------------------------------
    carronade: {
      cat: 'ship', label: tr('Karronade'), h: 9,
      make: () => svg(60, 100, `${box(10, 30, 40, 64, WD.dark)}${rod('M16 36 V90 M44 36 V90', 3, WD.mid, 1)}${barrel(30, 8, 74, 24, 18)}<circle cx="30" cy="84" r="5.4" fill="${iron[1]}" ${T}/>`, 1.4),
    },
    swivelGun: {
      // Drehbasse auf einem Pfosten an der Reling (Mündung nach außen)
      cat: 'ship', label: tr('Drehbasse'), h: 8,
      make: () => svg(36, 76, `${barrel(18, 4, 52, 10, 9)}${rod('M18 52 V68', 3, iron[1], 1)}<circle cx="18" cy="40" r="6" fill="none" stroke="${iron[1]}" stroke-width="2.6"/><circle cx="18" cy="40" r="3" fill="${WD.dark}" ${T}/>`, 1),
    },
    galleyGun: {
      // schweres Buggeschütz einer Galeere auf seinem Schlitten, feuert nach vorn
      cat: 'ship', label: tr('Buggeschütz'), h: 12,
      make: () => svg(110, 180, `${box(20, 58, 70, 116, WD.dark)}${grain(24, 62, 62, 108, 91, true)}${rod('M30 64 V168 M80 64 V168', 4, WD.mid, 1.2)}${barrel(55, 8, 150, 40, 30)}<circle cx="55" cy="160" r="8" fill="${iron[1]}" ${T}/>`, 1.6),
    },
    shotRack: {
      cat: 'ship', label: tr('Kugelgestell'), h: 6,
      make: () => {
        let s = box(4, 18, 62, 34, WD.mid);
        for (let i = 0; i < 4; i++) s += `<circle cx="${14 + i * 14}" cy="35" r="6" fill="${iron[3]}" ${T}/><circle cx="${12.5 + i * 14}" cy="33.5" r="1.6" fill="${iron[0]}"/>`;
        return svg(70, 70, s, 1.2);
      },
    },
    powderKegs: {
      cat: 'ship', label: tr('Pulverfässchen'), h: 10,
      make: (v) => svg(76, 70, `${cask(22, 22, 16, v)}${cask(52, 26, 15, v + 1)}${cask(34, 50, 15, v + 2)}<path d="M28 44 L40 56" stroke="#2a2420" stroke-width="2"/>`, 1.4),
    },

    // --- Mannschaft und Kajüten -----------------------------------------------------------------------------------------
    hammock: {
      cat: 'ship', label: tr('Hängematte'), h: 5,
      make: (v) => svg(54, 150, `${rod('M27 4 L14 26 M27 4 L40 26 M27 146 L14 124 M27 146 L40 124', 1, rope, 0.6)}<path d="M14 24 Q4 75 14 126 H40 Q50 75 40 24Z" fill="${['#c9bf9c', '#b9b08e', '#a8a088'][v % 3]}" ${O}/><path d="M18 40 Q12 75 18 110 M36 40 Q42 75 36 110" fill="none" stroke="#000" stroke-width="1" opacity=".2"/><path d="M22 34 Q27 30 32 34 L30 46 Q27 49 24 46Z" fill="#7d7a6a" opacity=".55"/>`, 1.2),
    },
    cot: {
      cat: 'ship', label: tr('Koje'), h: 8,
      make: (v) => svg(66, 140, `${box(4, 4, 58, 132, WD.dark)}${box(9, 9, 48, 122, ['#7a6a4a', '#5a6a70', '#6f4a44'][v % 3], 4)}<rect x="13" y="13" width="40" height="22" rx="6" fill="#d9d3b8" ${T}/><path d="M13 60 Q33 66 53 58" fill="none" stroke="#000" stroke-width="1" opacity=".25"/>`, 1.3),
    },
    seaChest: {
      // Seekiste (beim Langschiff zugleich Ruderbank)
      cat: 'ship', label: tr('Seekiste'), h: 8,
      make: (v) => svg(70, 38, `${box(3, 3, 64, 32, ['#7a6040', '#6f5a3c', '#806848'][v % 3], 3)}<path d="M3 13 H67" stroke="${INK}" stroke-width="1.2"/>${box(12, 3, 6, 32, iron[1], 1, T)}${box(52, 3, 6, 32, iron[1], 1, T)}${box(31, 10, 8, 7, '#b0a060', 1.5, T)}`, 1.2),
    },
    rowingBench: {
      // Ruderbank einer Galeere: Bank, Fußstütze und der Riemen darüber (Oberseite nach außen)
      cat: 'ship', label: tr('Ruderbank'), h: 6,
      make: () => svg(60, 175, `${board(16, 10, 20, 158, WD.mid, 81, true)}${box(40, 18, 10, 146, WD.dark, 3)}${rod('M28 2 L30 172', 3.6, WD.pale, 1.1)}`, 1.3),
    },
    sternBench: {
      // Bank mit Staukästen unter den Heckfenstern der Kajüte
      cat: 'ship', label: tr('Heckbank'), h: 9,
      make: (v) => {
        const [w, hh] = size('sternBench', v);
        let lids = '';
        for (let x = 10; x < w - 20; x += 46) lids += `<rect x="${x}" y="12" width="40" height="28" rx="2" fill="none" stroke="${WD.line}" stroke-width="1.2"/><circle cx="${x + 20}" cy="26" r="2" fill="#b0a060"/>`;
        return svg(w, hh, `${board(4, 4, w - 8, hh - 8, WD.top, 91)}${lids}<rect x="6" y="6" width="${w - 12}" height="8" fill="#7a4038" opacity=".55"/>`, 1.4);
      },
    },
    shieldRow: {
      // Schilde außen an der Reling eines Langschiffs
      cat: 'ship', label: tr('Schildreihe'), h: 4,
      make: (v) => {
        const cols = ['#8a3a2e', '#c2a24a', '#3e5a6a', '#d6cfb4', '#5a6a3e'];
        let s = '';
        for (let i = 0; i < 4; i++) s += `<circle cx="${20 + i * 33}" cy="20" r="16" fill="${cols[(v + i) % 5]}" ${O}/><circle cx="${20 + i * 33}" cy="20" r="5" fill="${iron[1]}" ${T}/><path d="M${20 + i * 33} 5 V35" stroke="#000" stroke-width="1" opacity=".18"/>`;
        return svg(140, 40, s, 1.2);
      },
    },

    // --- Kochstelle und Licht -----------------------------------------------------------------------------------------
    firebox: {
      // Feuerkiste: sandgefüllter Kasten mit Dreibein und Kessel
      cat: 'ship', label: tr('Feuerkiste'), h: 9, light: fire,
      make: () => svg(76, 76, `${box(4, 4, 68, 68, WD.dark)}<rect x="11" y="11" width="54" height="54" fill="#cbb88a"/><path d="M14 20 l6 2 M50 18 l5 3 M18 56 l4 -3 M52 54 l6 2" stroke="#a08f68" stroke-width="1.4"/>${disc(38, 38, 15, '#4a4944', '#34332f', '', 'fb')}${flame(38, 50, 0.8)}${rod('M20 22 L38 38 L56 22 M38 38 V60', 1.6, iron[2], 0.7)}`, 1.4),
    },
    brickHearth: {
      // gemauerter Herd im Laderaum (Vasa, Mary Rose)
      cat: 'ship', label: tr('Gemauerter Schiffsherd'), h: 16, light: fire,
      make: () => {
        let bricks = '';
        for (let y = 6, row = 0; y < 132; y += 9, row++) for (let x = 6 + (row % 2) * 9; x < 132; x += 18) bricks += `<rect x="${x}" y="${y}" width="17" height="8" fill="${brick[(x + y) % 3]}" stroke="#5a2e1e" stroke-width=".7"/>`;
        return svg(140, 140, `<rect x="4" y="4" width="132" height="132" rx="3" fill="${brick[1]}" ${O}/>${bricks}<rect x="30" y="30" width="80" height="60" rx="3" fill="#2a2420" ${T}/>${flame(52, 66, 1.1)}${flame(84, 64, 1)}${disc(70, 108, 18, '#4a4944', '#34332f', '', 'bh')}<rect x="4" y="4" width="132" height="132" rx="3" fill="none" ${O}/>`, 1.6);
      },
    },
    galleyStove: {
      // eiserner Kombüsenherd mit Schornstein (18. Jh., unter der Back)
      cat: 'ship', label: tr('Kombüsenherd'), h: 18, light: fire,
      make: () => svg(140, 106, `${box(4, 14, 132, 88, iron[2], 4)}${box(12, 22, 116, 72, iron[1], 3, T)}${disc(42, 58, 18, '#4a4944', '#2e2d2a', `<circle cx="42" cy="58" r="10" fill="#6e5236"/>`, 'gs1')}${disc(90, 58, 18, '#4a4944', '#2e2d2a', `<circle cx="90" cy="58" r="10" fill="#8a7a50"/>`, 'gs2')}${box(108, 4, 22, 22, iron[3], 2)}<rect x="60" y="88" width="20" height="10" fill="#e8922e" opacity=".8"/>`, 1.4),
    },
    shipLantern: {
      // Hecklaterne auf einem Ausleger (Oberseite zum Schiff)
      cat: 'ship', label: tr('Hecklaterne'), h: 14, light: { bright: 20, dim: 20, color: '#ffd9a0' },
      make: () => svg(64, 76, `${rod('M32 4 V30', 5, iron[2], 1.3)}<path d="M14 34 H50 L44 70 H20Z" fill="${iron[2]}" ${O}/><path d="M20 40 H44 L40 64 H24Z" fill="#f2c24a" ${T}/><circle cx="32" cy="52" r="5" fill="#fff3c4"/><path d="M32 34 V70 M14 34 L20 70 M50 34 L44 70" stroke="${INK}" stroke-width="1.2"/>`, 1),
    },
    hangingLantern: {
      cat: 'ship', label: tr('Hängelaterne'), h: 4, light: lamp,
      make: () => svg(32, 32, `<circle cx="16" cy="16" r="12" fill="${iron[2]}" ${O}/><circle cx="16" cy="16" r="7.5" fill="#f2c24a" ${T}/><circle cx="16" cy="16" r="3" fill="#fff3c4"/><path d="M16 4 V9 M16 23 V28 M4 16 H9 M23 16 H28" stroke="${INK}" stroke-width="1.2"/>`, 0.8),
    },

    deckFire: {
      // Brand auf dem Deck: angekohlte Planken, Flammen (Licht)
      cat: 'ship', label: tr('Feuer an Deck'), h: 6, light: { bright: 20, dim: 30, color: '#ff8a3a', flicker: true },
      make: (v) => svgF(140, 140, `<path d="${blob(v + 5, 70, 70, 62, 54, 11, 0.4)}" fill="#2a1e14" opacity=".85"/><path d="${blob(v + 6, 70, 72, 44, 38, 10, 0.45)}" fill="#4a2e1a" opacity=".9"/>${flame(52, 70, 2)}${flame(84, 62, 1.7)}${flame(74, 92, 1.4)}${flame(96, 88, 1.1)}`, 1.6),
    },
    // --- Bug und Heck ----------------------------------------------------------------------------------------------------
    bowsprit: {
      // Bugspriet mit Blinderah (Oberseite nach vorn), hinten liegt es auf dem Vorsteven
      cat: 'ship', label: tr('Bugspriet'), h: 14,
      make: (v) => {
        const [w, hh] = size('bowsprit', v);
        const c = w / 2;
        const ry = Math.max(30, hh * 0.32);
        return svg(w, hh, `${rod(`M${c} ${hh - 4} L${f1(c - 30)} ${f1(hh * 0.62)} M${c} ${hh - 4} L${f1(c + 30)} ${f1(hh * 0.62)}`, 1, rope, 0.6)}<path d="M${f1(c - 2.5)} 6 L${f1(c + 2.5)} 6 L${f1(c + 8)} ${hh - 4} L${f1(c - 8)} ${hh - 4}Z" fill="${WD.mid}" ${O}/>${furled(8, ry + 8, w - 8, ry + 8, 9, v)}${rod(`M6 ${f1(ry)} H${w - 6}`, 3.6, WD.mid, 1.1)}<path d="M${f1(c - 6)} ${f1(hh * 0.8)} H${f1(c + 6)}" stroke="${iron[2]}" stroke-width="3"/>`, 1.2);
      },
    },
    figurehead: {
      // Galionsfigur (stilisiert, von oben): Kopf und Schultern auf dem Galion
      cat: 'ship', label: tr('Galionsfigur'), h: 10,
      make: (v) => {
        const col = ['#c2a24a', '#8a3a2e', '#d6cfb4'][v % 3];
        return svg(64, 110, `<path d="M32 104 Q8 80 18 46 Q24 30 32 26 Q40 30 46 46 Q56 80 32 104Z" fill="${WD.mid}" ${O}/><ellipse cx="32" cy="50" rx="14" ry="10" fill="${col}" ${O}/><circle cx="32" cy="30" r="11" fill="${col}" ${O}/><path d="M24 26 Q32 16 40 26" fill="none" stroke="${INK}" stroke-width="1.4"/><path d="M32 6 L28 20 H36Z" fill="${col}" ${T}/>`, 1.2);
      },
    },
    stemPost: {
      // Vorsteven eines Langschiffs mit geschnitztem Drachenkopf
      cat: 'ship', label: tr('Drachensteven'), h: 18,
      make: () => svg(56, 110, `<path d="M28 106 Q20 70 24 40 Q26 20 34 12 Q44 6 46 16 Q48 26 38 28 Q32 30 33 44 Q36 76 32 106Z" fill="${WD.mid}" ${O}/><circle cx="40" cy="16" r="2.4" fill="#e8c04a" stroke="${INK}" stroke-width=".8"/><path d="M34 12 L30 4 M44 10 L48 3" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><path d="M28 60 Q30 80 30 100" fill="none" stroke="${WD.line}" stroke-width="1.2"/>`, 1.2),
    },
    sternPost: {
      // Achtersteven eines Langschiffs: eingerollter Schwanz (Oberseite zum Schiff)
      cat: 'ship', label: tr('Eingerollter Achtersteven'), h: 18,
      make: () => svg(56, 110, `<path d="M28 4 Q36 40 32 70 Q30 92 22 98 Q12 104 10 94 Q8 84 18 82 Q24 80 23 66 Q20 34 24 4Z" fill="${WD.mid}" ${O}/><path d="M16 92 Q14 88 18 87" fill="none" stroke="${INK}" stroke-width="1.4"/><path d="M27 10 Q28 30 27 50" fill="none" stroke="${WD.line}" stroke-width="1.2"/>`, 1.2),
    },
    beakhead: {
      // Galion: niedriges Dreieck vor dem Bug mit Gräting und zwei Sitzkästen (Abort der Mannschaft)
      cat: 'ship', label: tr('Galion'), h: 4,
      make: (v) => {
        const [w, hh] = size('beakhead', v);
        let lat = '';
        for (let y = 30; y < hh - 10; y += 10) lat += `M${f1(w / 2 - ((y - 10) / (hh - 10)) * (w / 2 - 8))} ${y} H${f1(w / 2 + ((y - 10) / (hh - 10)) * (w / 2 - 8))}`;
        return svg(w, hh, `<path d="M${f1(w / 2)} 6 L${w - 4} ${hh - 4} H4Z" fill="${WD.dark}" ${O}/><path d="M${f1(w / 2)} 18 L${w - 14} ${hh - 10} H14Z" fill="#2a2420"/><path d="${lat}" stroke="${WD.top}" stroke-width="3.4"/>${box(10, hh - 30, 22, 24, WD.mid)}${box(w - 32, hh - 30, 22, 24, WD.mid)}<circle cx="21" cy="${hh - 18}" r="5" fill="#2a2420"/><circle cx="${w - 21}" cy="${hh - 18}" r="5" fill="#2a2420"/>`, 1.3);
      },
    },
    galleySpur: {
      // Sporn einer Galeere: langer Schnabel vor dem Bug, als Enterbrücke nutzbar
      cat: 'ship', label: tr('Sporn'), h: 6,
      make: (v) => {
        const [w, hh] = size('galleySpur', v);
        return svg(w, hh, `<path d="M${w / 2} 4 L${w - 4} ${f1(hh * 0.3)} L${w - 6} ${hh - 4} H6 L4 ${f1(hh * 0.3)}Z" fill="${WD.mid}" ${O}/>${grain(8, hh * 0.3, w - 16, hh * 0.65, 33, true)}<path d="M${w / 2} 4 L${w - 9} 22 H9Z" fill="${iron[1]}" ${T}/>`, 1.2);
      },
    },
    sternGallery: {
      // Heckgalerie mit Balustern (Oberseite an der Bordwand)
      cat: 'ship', label: tr('Heckgalerie'), h: 6,
      make: (v) => {
        const [w, hh] = size('sternGallery', v);
        let bal = '';
        for (let x = 12; x < w - 8; x += 10) bal += `<circle cx="${x}" cy="32" r="2.6" fill="${WD.pale}" stroke="${INK}" stroke-width=".8"/>`;
        return svg(w, hh, `<path d="M4 4 H${w - 4} Q${w - 6} ${hh - 4} ${w - 20} ${hh - 4} H20 Q6 ${hh - 4} 4 4Z" fill="${WD.top}" ${O}/>${grain(10, 6, w - 20, 22, 44)}<path d="M8 32 Q${w / 2} 38 ${w - 8} 32" fill="none" stroke="${WD.dark}" stroke-width="5"/>${bal}`, 1.2);
      },
    },
    propeller: {
      // Luftschraube eines Luftschiffs am Heck (Nabe oben am Schiff)
      cat: 'ship', label: tr('Luftschraube'), h: 12,
      make: () => svg(140, 80, `${rod('M70 4 V40', 6, iron[2], 1.3)}<path d="M70 40 Q30 20 8 36 Q30 56 70 40Z" fill="${WD.top}" ${O}/><path d="M70 40 Q110 60 132 44 Q110 24 70 40Z" fill="${WD.top}" ${O}/><circle cx="70" cy="40" r="10" fill="#a58f4e" ${O}/><circle cx="70" cy="40" r="3" fill="${INK}"/>`, 1.2),
    },
    fin: {
      // Steuerflosse eines Luftschiffs außen an der Bordwand
      cat: 'ship', label: tr('Steuerflosse'), h: 8,
      make: () => svg(140, 60, `<path d="M6 56 L30 8 Q70 2 112 14 L134 56Z" fill="#7a4038" ${O}/>${[40, 70, 100].map((x) => `<path d="M${x} 10 L${x + 6} 54" stroke="#000" stroke-width="1.2" opacity=".3"/>`).join('')}<path d="M30 8 Q70 2 112 14" fill="none" stroke="#c2a24a" stroke-width="2"/>`, 1.2),
    },
    arcaneCore: {
      // Antrieb eines Luftschiffs: leuchtender Kristall in einem Messinggehäuse
      cat: 'ship', label: tr('Arkaner Antrieb'), h: 18, light: { bright: 15, dim: 20, color: '#8fd0ff' },
      make: () => svg(140, 140, `<rect x="6" y="6" width="128" height="128" rx="16" fill="#a58f4e" ${O}/><rect x="16" y="16" width="108" height="108" rx="10" fill="#4a4944" ${T}/>${[[16, 16], [124, 16], [16, 124], [124, 124]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#c2a86a" ${T}/>`).join('')}<circle cx="70" cy="70" r="40" fill="#1e3a52" ${T}/><path d="M70 36 L92 70 L70 104 L48 70Z" fill="#8fd0ff" ${O}/><path d="M70 36 L80 70 L70 104" fill="none" stroke="#e6f6ff" stroke-width="2"/><circle cx="70" cy="70" r="46" fill="none" stroke="#8fd0ff" stroke-width="2" stroke-dasharray="6 8" opacity=".8"/>`, 1.4),
    },

    // --- Stauung und Ladung --------------------------------------------------------------------------------------------
    caskTier: {
      cat: 'ship', label: tr('Fässer in Lagen'), h: 16,
      make: (v) => {
        let s = `${box(4, 4, 132, 202, '#3a2e22', 2)}${box(4, 70, 132, 8, WD.dark, 2)}${box(4, 140, 132, 8, WD.dark, 2)}`;
        let k = v;
        for (let y = 38; y < 210; y += 70) for (const x of [36, 104]) s += cask(x, y, 30, k++);
        return svg(140, 210, s, 1.6);
      },
    },
    bales: {
      cat: 'ship', label: tr('Warenballen'), h: 12,
      make: (v) => {
        const bale = (x, y, w, hh, rot, c) => `<g transform="rotate(${rot} ${x + w / 2} ${y + hh / 2})">${box(x, y, w, hh, c, 8)}<path d="M${x + w * 0.33} ${y} V${y + hh} M${x + w * 0.66} ${y} V${y + hh}" stroke="${ropeDark}" stroke-width="2.4"/><path d="M${x + 6} ${y + hh / 2} H${x + w - 6}" stroke="#000" stroke-width="1" opacity=".2"/></g>`;
        const c = ['#b5a27a', '#a89870', '#9c8f6c', '#b9a884'];
        return svg(140, 140, `${bale(6, 8, 62, 58, -4, c[v % 4])}${bale(72, 6, 62, 60, 3, c[(v + 1) % 4])}${bale(8, 74, 64, 58, 2, c[(v + 2) % 4])}${bale(74, 72, 60, 60, -3, c[(v + 3) % 4])}`, 1.6);
      },
    },
    ballast: {
      // Ballaststeine im Kielraum (flach)
      cat: 'ship', label: tr('Ballaststeine'), h: 0, layer: 'rug',
      make: (v) => {
        const r = mulberry(v + 77);
        let s = '';
        for (let i = 0; i < 46; i++) {
          const x = 14 + r() * 112;
          const y = 14 + r() * 182;
          s += `<path d="${blob(v * 7 + i, x, y, 7 + r() * 6, 6 + r() * 5, 7, 0.3)}" fill="${['#8f8e74', '#a9a88a', '#7d7c66'][i % 3]}" ${T}/>`;
        }
        return svgF(140, 210, s, 1.4);
      },
    },
    tarpCargo: {
      cat: 'ship', label: tr('Ladung unter Persenning'), h: 14,
      make: (v) => svg(140, 210, `<path d="M8 10 Q70 2 132 10 Q138 105 132 200 Q70 208 8 200 Q2 105 8 10Z" fill="${['#8f9078', '#7d8a6a', '#9a8f6a'][v % 3]}" ${O}/><path d="M20 40 Q70 30 120 44 M18 110 Q70 100 122 112 M22 170 Q70 162 118 172" fill="none" stroke="#000" stroke-width="1.2" opacity=".22"/>${rod('M4 60 H136 M4 150 H136 M50 4 V206 M92 4 V206', 2, rope, 0.8)}`, 1.6),
    },
    cableCoil: {
      // aufgeschossene Ankertrosse (Kabelgatt)
      cat: 'ship', label: tr('Ankertrosse'), h: 6,
      make: () => {
        let s = `<circle cx="70" cy="70" r="64" fill="${rope}" ${O}/>`;
        for (let r = 56; r > 14; r -= 7.5) s += `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${ropeDark}" stroke-width="2.2"/>`;
        return svg(140, 140, `${s}<circle cx="70" cy="70" r="12" fill="#3a3226" ${T}/>${rod('M70 6 Q90 2 112 10', 7, rope, 1.2)}`, 1.6);
      },
    },
    henCoop: {
      cat: 'ship', label: tr('Hühnerkäfig'), h: 10,
      make: (v) => {
        let s = `${box(4, 4, 62, 132, WD.dark)}<rect x="10" y="10" width="50" height="120" fill="#c9b88a"/>`;
        const r = mulberry(v + 5);
        for (let i = 0; i < 4; i++) {
          const x = 20 + r() * 30;
          const y = 22 + i * 28 + r() * 8;
          s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="8" ry="6" fill="${['#e6dcc0', '#a8683e', '#5a4a3a'][i % 3]}" ${T}/><circle cx="${f1(x + 6)}" cy="${f1(y - 3)}" r="3" fill="#b83a2a"/>`;
        }
        for (let x = 10; x <= 60; x += 7) s += `<path d="M${x} 10 V130" stroke="${WD.mid}" stroke-width="2.4"/>`;
        return svg(70, 140, s, 1.4);
      },
    },
    waterButt: {
      cat: 'ship', label: tr('Wasserfass'), h: 14,
      make: () => svg(64, 64, `<circle cx="32" cy="32" r="28" fill="#6b5a40" ${O}/><circle cx="32" cy="32" r="24" fill="none" stroke="#55544a" stroke-width="2.6"/>${disc(32, 32, 20, '#8a7049', '#6f5a3b', '', 'wb')}<rect x="22" y="28" width="20" height="8" rx="2" fill="${WD.dark}" ${T}/>${rod('M32 32 L48 16', 2, iron[1], 0.8)}`, 1.4),
    },

    // --- Boote, Entern, Hafen ------------------------------------------------------------------------------------------
    shipBoat: {
      // Beiboot: Jolle oder Großboot mit Duchten und eingelegten Riemen
      cat: 'ship', label: tr('Beiboot'), h: 7,
      make: (v) => {
        const k = v === 1 ? 1 : 0;
        const [w, hh] = BOATS[k];
        const c = w / 2;
        let thw = '';
        for (let y = hh * 0.28; y < hh * 0.85; y += k ? 52 : 40) thw += box(c - w * 0.36, y, w * 0.72, 9, WD.mid, 2, T);
        return svg(w, hh, `<path d="M${c} 4 Q${w - 3} ${f1(hh * 0.25)} ${w - 6} ${f1(hh * 0.7)} Q${w - 8} ${hh - 5} ${c} ${hh - 4} Q8 ${hh - 5} 6 ${f1(hh * 0.7)} Q3 ${f1(hh * 0.25)} ${c} 4Z" fill="${WD.dark}" ${O}/><path d="M${c} 14 Q${w - 11} ${f1(hh * 0.28)} ${w - 13} ${f1(hh * 0.7)} Q${w - 15} ${hh - 12} ${c} ${hh - 11} Q15 ${hh - 12} 13 ${f1(hh * 0.7)} Q11 ${f1(hh * 0.28)} ${c} 14Z" fill="${WD.top}" ${T}/><path d="M${c} 16 V${hh - 12}" stroke="${WD.line}" stroke-width="1"/>${thw}${rod(`M${f1(c - 6)} ${f1(hh * 0.18)} L${f1(c - 8)} ${f1(hh * 0.9)} M${f1(c + 6)} ${f1(hh * 0.18)} L${f1(c + 8)} ${f1(hh * 0.9)}`, 3, WD.pale, 1)}`, 1.4);
      },
    },
    davits: {
      // Davits am Heck: zwei gebogene Ausleger mit Taljen (Oberseite nach außen)
      cat: 'ship', label: tr('Davits'), h: 12,
      make: () => svg(140, 60, `${rod('M20 56 Q18 20 34 8 M120 56 Q122 20 106 8', 6, WD.mid, 1.4)}<circle cx="34" cy="8" r="4.4" fill="${iron[1]}" ${T}/><circle cx="106" cy="8" r="4.4" fill="${iron[1]}" ${T}/>${rod('M34 8 V30 M106 8 V30', 1.2, rope, 0.6)}`, 1.2),
    },
    oar: {
      // Riemen: Blatt außen (Oberseite), Griff innen
      cat: 'ship', label: tr('Riemen'), h: 3,
      make: (v) => {
        const [w, hh] = size('oar', v);
        return svg(w, hh, `${rod(`M${w / 2} ${f1(hh * 0.22)} V${hh - 4}`, 3.4, WD.pale, 1.1)}<path d="M${w / 2} 4 Q${w - 2} ${f1(hh * 0.1)} ${w / 2 + 2} ${f1(hh * 0.25)} Q2 ${f1(hh * 0.1)} ${w / 2} 4Z" fill="${WD.mid}" ${T}/><rect x="${w / 2 - 3}" y="${hh - 18}" width="6" height="14" rx="2" fill="${WD.dark}" ${T}/>`, 0.8);
      },
    },
    gangplank: {
      // Laufplanke mit Trittleisten und Handtau (Oberseite = Ende an Land)
      cat: 'ship', label: tr('Laufplanke'), h: 3, layer: 'rug',
      make: (v) => {
        const [w, hh] = size('gangplank', v);
        let s = `${board(8, 4, w - 16, hh - 8, WD.top, v + 2, true)}`;
        for (let y = 18; y < hh - 10; y += 16) s += `<rect x="12" y="${y}" width="${w - 24}" height="4" rx="1" fill="${WD.dark}"/>`;
        s += rod(`M4 4 V${hh - 4} M${w - 4} 4 V${hh - 4}`, 1.4, rope, 0.6);
        return svg(w, hh, s, 1);
      },
    },
    boardingBridge: {
      // Enterbrücke mit Eisendorn am Ende (Oberseite = Dorn)
      cat: 'ship', label: tr('Enterbrücke'), h: 4, layer: 'rug',
      make: () => {
        let s = board(10, 10, 50, 330, WD.top, 21, true);
        for (let y = 30; y < 330; y += 22) s += `<rect x="14" y="${y}" width="42" height="4" rx="1" fill="${WD.dark}"/>`;
        return svg(70, 350, `${s}${rod('M6 10 V340 M64 10 V340', 2.4, WD.dark, 1)}<path d="M35 2 L44 22 H26Z" fill="${iron[1]}" ${O}/>`, 1.2);
      },
    },
    grapple: {
      // Enterhaken mit straffem Tau (Haken oben)
      cat: 'ship', label: tr('Enterhaken'), h: 2,
      make: (v) => {
        const [w, hh] = size('grapple', v);
        return svg(w, hh, `${rod(`M${w / 2} 16 L${w / 2} ${hh - 4}`, 2.2, rope, 0.8)}${rod(`M${w / 2} 16 Q${w / 2 - 12} 6 ${w / 2 - 8} 2 M${w / 2} 16 Q${w / 2 + 12} 6 ${w / 2 + 8} 2 M${w / 2} 16 V2`, 2.6, iron[1], 1)}`, 0.8);
      },
    },
    boardingNet: {
      // Enternetz über dem Mitteldeck (schwieriges Gelände, bis es durchgeschnitten ist)
      cat: 'ship', label: tr('Enternetz'), h: 1, layer: 'rug',
      make: () => {
        let d = '';
        for (let i = -10; i <= 24; i++) d += `M${i * 14} 0 L${i * 14 + 280} 280 M${i * 14 + 280} 0 L${i * 14} 280`;
        return svgF(210, 280, `<clipPath id="bn"><rect x="6" y="6" width="198" height="268" rx="6"/></clipPath><g clip-path="url(#bn)"><path d="${d}" fill="none" stroke="${rope}" stroke-width="1.6" opacity=".9"/></g>${rod('M6 6 H204 V274 H6Z', 2.4, ropeDark, 1)}`, 1);
      },
    },
    fender: {
      // Fender: tauumwickelter Holzklotz außen an der Bordwand
      cat: 'ship', label: tr('Fender'), h: 4,
      make: () => svg(36, 64, `${rod('M18 2 V12', 1.6, rope, 0.7)}<rect x="6" y="10" width="24" height="50" rx="11" fill="${rope}" ${O}/>${[20, 30, 40, 50].map((y) => `<path d="M7 ${y} H29" stroke="${ropeDark}" stroke-width="1.4"/>`).join('')}`, 1),
    },
    mooringLine: {
      // Festmacherleine (straff), zum Poller oder Ring
      cat: 'ship', label: tr('Festmacherleine'), h: 1, layer: 'rug',
      make: (v) => {
        const [w, hh] = size('mooringLine', v);
        return svgF(w, hh, `${rod(`M${w / 2} 3 Q${w / 2 + 2} ${hh / 2} ${w / 2} ${hh - 3}`, 3, rope, 1)}`, 0.6);
      },
    },
    privy: {
      // Abortkasten außen an der Bordwand (Bremer Kogge)
      cat: 'ship', label: tr('Abortkasten'), h: 12,
      make: () => svg(70, 70, `${box(6, 6, 58, 58, WD.mid)}${grain(10, 10, 50, 50, 99)}${box(18, 18, 34, 30, WD.top, 4)}<ellipse cx="35" cy="32" rx="9" ry="7" fill="#2a2420"/>`, 1.4),
    },
    treadCrane: {
      // Tretradkran am Kai: Rad, Mast und Ausleger mit Haken
      cat: 'ship', label: tr('Tretradkran'), h: 26,
      make: () => {
        let sp = '';
        for (let i = 0; i < 8; i++) sp += `M${f1(105 + Math.cos(i * 0.785) * 12)} ${f1(80 + Math.sin(i * 0.785) * 12)} L${f1(105 + Math.cos(i * 0.785) * 52)} ${f1(80 + Math.sin(i * 0.785) * 52)}`;
        return svg(210, 210, `${box(40, 120, 130, 80, WD.dark, 4)}${grain(44, 124, 122, 72, 12)}<circle cx="105" cy="80" r="56" fill="none" stroke="${INK}" stroke-width="12"/><circle cx="105" cy="80" r="56" fill="none" stroke="${WD.mid}" stroke-width="8"/><path d="${sp}" stroke="${WD.top}" stroke-width="3"/>${rod('M105 150 L188 26', 8, WD.mid, 1.5)}${rod('M188 26 V64', 1.4, rope, 0.6)}<path d="M184 64 q4 8 8 0" fill="none" stroke="${iron[1]}" stroke-width="3"/>`, 1.6);
      },
    },

    // --- Wrack ------------------------------------------------------------------------------------------------------------
    hullRibs: {
      // Spanten eines alten Wracks, die aus dem Sand ragen
      cat: 'ship', label: tr('Wrackspanten'), h: 14,
      make: (v) => {
        const [w, hh] = size('hullRibs', v);
        const r = mulberry(v + 13);
        let s = rod(`M${w / 2} 4 Q${w / 2 + 6} ${hh / 2} ${w / 2} ${hh - 4}`, 8, '#5a4a36', 1.6);
        for (let y = 18; y < hh - 10; y += 26 + r() * 10) s += rod(`M${w / 2} ${f1(y)} Q${f1(w * 0.15)} ${f1(y - 6)} ${f1(6 + r() * 6)} ${f1(y - 14 - r() * 8)}`, 6, '#6b5a42', 1.4);
        return svg(w, hh, s, 1.8);
      },
    },
    fallenMast: {
      // umgestürzter Mast mit zerrissenem Segel und Tauwerk (Brücke oder Hindernis)
      cat: 'ship', label: tr('Umgestürzter Mast'), h: 12,
      make: (v) => {
        const [w, hh] = size('fallenMast', v);
        const r = mulberry(v + 21);
        let ropes = '';
        for (let i = 0; i < 5; i++) ropes += `M${f1(w / 2)} ${f1(hh * (0.15 + i * 0.16))} Q${f1(r() * w)} ${f1(hh * (0.2 + i * 0.16))} ${f1(r() < 0.5 ? 2 : w - 2)} ${f1(hh * (0.22 + i * 0.16) + r() * 20)}`;
        return svg(w, hh, `<path d="${blob(v, w * 0.38, hh * 0.45, w * 0.36, hh * 0.18, 11, 0.5)}" fill="${canvasCol[1]}" ${T}/><path d="${ropes}" fill="none" stroke="${rope}" stroke-width="1.4"/><path d="M${f1(w / 2 - 6)} 6 L${f1(w / 2 + 6)} 6 L${f1(w / 2 + 11)} ${hh - 6} L${f1(w / 2 - 11)} ${hh - 6}Z" fill="${WD.mid}" ${O}/>${grain(w / 2 - 8, 10, 16, hh - 20, v, true)}${rod(`M${f1(w * 0.1)} ${f1(hh * 0.3)} L${f1(w * 0.9)} ${f1(hh * 0.36)}`, 4, WD.mid, 1.2)}<path d="M${f1(w / 2 - 10)} ${hh - 6} l5 -9 l5 7 l5 -8 l5 10" fill="${WD.pale}" ${T}/>`, 1.6);
      },
    },
    tornSail: {
      // zerrissenes Segel auf dem Deck (schwieriges Gelände, Deckung)
      cat: 'ship', label: tr('Zerrissenes Segel'), h: 3, layer: 'rug',
      make: (v) => svgF(210, 210, `<path d="${blob(v + 3, 105, 105, 94, 86, 13, 0.55)}" fill="${canvasCol[0]}" ${O}/><path d="M40 70 Q90 90 120 60 M60 140 Q110 120 160 150 M90 40 Q100 110 80 180" fill="none" stroke="${canvasCol[2]}" stroke-width="2.4"/><path d="M120 96 l18 -6 l-6 18 l14 6 l-20 4Z" fill="#2a2420" opacity=".55"/>${rod('M20 30 Q60 50 70 90', 1.4, rope, 0.6)}`, 1.6),
    },
    flotsam: {
      // Treibgut: Planken, ein Fass und eine Kiste im Wasser
      cat: 'ship', label: tr('Treibgut'), h: 2,
      make: (v) => svg(140, 140, `<g transform="rotate(${(v % 5) * 17} 70 70)">${board(18, 30, 90, 16, '#7a6242', 5)}${board(30, 70, 100, 14, '#6f5a3c', 6)}${board(8, 100, 70, 13, '#836a48', 7)}</g>${cask(104, 34, 17, v)}<g transform="rotate(14 50 60)">${box(36, 46, 30, 30, '#77633f')}<path d="M36 46 L66 76" stroke="${WD.dark}" stroke-width="3"/></g>`, 1.6),
    },
    brokenEdge: {
      // gebrochene Plankenenden am Rand eines Lochs oder Bruchs
      cat: 'ship', label: tr('Gebrochene Planken'), h: 3,
      make: (v) => {
        const r = mulberry(v + 41);
        let s = '';
        for (let x = 4; x < 66; x += 11) {
          const len = 60 + r() * 70;
          s += `<path d="M${x} 4 H${x + 10} V${f1(len)} l-3 ${f1(6 + r() * 8)} l-3 ${f1(-5 - r() * 6)} l-4 ${f1(8 + r() * 6)}Z" fill="${['#7a6242', '#836a48', '#6f5a3c'][Math.floor(r() * 3)]}" ${T}/>`;
        }
        return svg(70, 140, s, 1.2);
      },
    },
    shotHole: {
      // Loch im Deck mit Splittern (Blick ins Deck darunter)
      cat: 'ship', label: tr('Loch im Deck'), h: 0, layer: 'rug',
      make: (v) => {
        const s = (v | 0) % 2 ? 140 : 70;
        const c = s / 2;
        const r = mulberry(v + 17);
        let spl = '';
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.283 + r() * 0.4;
          spl += `<path d="M${f1(c + Math.cos(a) * c * 0.55)} ${f1(c + Math.sin(a) * c * 0.55)} L${f1(c + Math.cos(a + 0.12) * c * 0.92)} ${f1(c + Math.sin(a + 0.12) * c * 0.92)} L${f1(c + Math.cos(a + 0.3) * c * 0.6)} ${f1(c + Math.sin(a + 0.3) * c * 0.6)}Z" fill="${WD.pale}" ${T}/>`;
        }
        return svg(s, s, `${spl}<path d="${blob(v, c, c, c * 0.62, c * 0.58, 9, 0.4)}" fill="#1a1410" ${O}/><path d="${blob(v + 1, c + 3, c + 4, c * 0.4, c * 0.35, 8, 0.4)}" fill="#3a2e22" opacity=".6"/>`, 1.6);
      },
    },
    tentacle: {
      // Fangarm eines Kraken, über die Reling geschlungen
      cat: 'ship', label: tr('Krakenarm'), h: 10,
      make: (v) => {
        const [w, hh] = size('tentacle', v);
        const r = mulberry(v + 29);
        const pts = [];
        for (let i = 0; i <= 8; i++) pts.push([w / 2 + Math.sin(i * 0.9 + r() * 0.5) * w * 0.28, 4 + ((hh - 8) * i) / 8]);
        const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('');
        let sk = '';
        for (let i = 1; i < 8; i++) sk += `<circle cx="${f1(pts[i][0] + 6)}" cy="${f1(pts[i][1])}" r="${f1(4.5 - i * 0.35)}" fill="#d8a6a0" ${T}/>`;
        return svg(w, hh, `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f1(w * 0.42)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#7a3e52" stroke-width="${f1(w * 0.36)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#a5566e" stroke-width="${f1(w * 0.14)}" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>${sk}`, 1.6);
      },
    },
  };
  // Variante immer als ganze Zahl ≥ 0 (aus Dateien kommen auch −1 oder 2,5): sonst fehlen Farben aus den Listen
  for (const d of Object.values(items)) {
    const make = d.make;
    d.make = Object.defineProperty((v, ...rest) => make(Math.abs(Math.round(Number(v) || 0)), ...rest), 'length', { value: make.length });
  }
  return items;
}
