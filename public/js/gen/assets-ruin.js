// Kartenbauer: Gegenstände für den Generator „ruin“ (gen/ruin.js) im Stil des Katalogs – Vorbild mb-assets6.js
// (Ruinenstücke): Tuschekontur, gedeckte Farben, Stein in den Felsfarben der Umgebung, Licht von links oben.
// Mauerstücke, Pfeiler, Säulentrommeln, Balken und Rundturm-Ruine sind „lit“: sie werden je Drehung gezeichnet, damit
// Lichtkante, Schattenseite und Efeu (wächst auf der Schattenseite) zur Lage auf der Karte passen.
// Mauerstücke haben eine veränderliche Länge: sie steckt mit Stärke, Enden und Efeu in v (siehe ruin-code.js).
import { tr } from '../i18n.js';
import { wallSpec, ringSpec } from './ruin-code.js';

/** h: Zeichenbausteine aus mb-assets.js ({ svg, svgF, O, T, WD, disc, planks, grain, smoothPath, f1, INK, LIGHT, mulberry }). */
export function ruinAssets(h) {
  const { svg, svgF, O, T, WD, f1, INK, mulberry, smoothPath } = h;
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const toHex = (a) => `#${a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
  /** Farbe zwischen a und b (t = 0 … 1), als #rrggbb (lässt sich weiter mischen). */
  const mixc = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
  const blob = (seed, cx, cy, rx, ry, n = 9, jit = 0.22) => {
    const r = mulberry(seed);
    return smoothPath(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283;
      const k = 1 - jit / 2 + r() * jit;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  };
  const MOSS = ['#5d7440', '#6f8a4a', '#4c6236'];
  const moss = (r, x, y, s = 1) => `<path d="${blob(Math.floor(r() * 1e5), x, y, 7 * s, 5 * s, 7, 0.5)}" fill="${MOSS[Math.floor(r() * 3)]}" opacity=".85"/>`;
  /** Richtung zur Lichtquelle im eigenen Bild, wenn es um rot Grad gedreht auf der Karte liegt. */
  const lightAt = (rot = 0) => {
    const a = (rot * Math.PI) / 180;
    const wx = -0.6;
    const wy = -0.8;
    return [wx * Math.cos(a) + wy * Math.sin(a), -wx * Math.sin(a) + wy * Math.cos(a)];
  };
  /** Steinfarben der Umgebung: [hell, mittel, dunkel, Linie]. */
  const tones = (B) => [B.rock.top, mixc(B.rock.side, B.rock.top, 0.45), B.rock.side, B.rock.line];
  /**
   * Behauener Block (achsparallel im eigenen Bild) mit Tuschekontur; die zum Licht L gewandten Kanten hell, die
   * abgewandten dunkel – so wirkt der Stein gemeißelt statt flach.
   */
  const ashlar = (x, y, w, hh, fill, L, lw = 1.6, rx = 2.4, rot = 0) => {
    if (w < 3 || hh < 3) return '';
    const hi = mixc(fill, '#ffffff', 0.3);
    const lo = mixc(fill, '#000000', 0.28);
    const e = [];
    const i = 2.1;
    if (L[1] < -0.15) e.push([`M${f1(x + i)} ${f1(y + i)} H${f1(x + w - i)}`, hi]);
    if (L[1] > 0.15) e.push([`M${f1(x + i)} ${f1(y + hh - i)} H${f1(x + w - i)}`, hi]);
    if (L[0] < -0.15) e.push([`M${f1(x + i)} ${f1(y + i)} V${f1(y + hh - i)}`, hi]);
    if (L[0] > 0.15) e.push([`M${f1(x + w - i)} ${f1(y + i)} V${f1(y + hh - i)}`, hi]);
    if (L[1] < -0.15) e.push([`M${f1(x + i)} ${f1(y + hh - i)} H${f1(x + w - i)}`, lo]);
    if (L[1] > 0.15) e.push([`M${f1(x + i)} ${f1(y + i)} H${f1(x + w - i)}`, lo]);
    if (L[0] < -0.15) e.push([`M${f1(x + w - i)} ${f1(y + i)} V${f1(y + hh - i)}`, lo]);
    if (L[0] > 0.15) e.push([`M${f1(x + i)} ${f1(y + i)} V${f1(y + hh - i)}`, lo]);
    const tf = rot ? ` transform="rotate(${f1(rot)} ${f1(x + w / 2)} ${f1(y + hh / 2)})"` : '';
    return `<g${tf}><rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(hh)}" rx="${f1(rx)}" fill="${fill}"/>${e.map(([d, c]) => `<path d="${d}" stroke="${c}" stroke-width="1.7" stroke-linecap="round" opacity=".85"/>`).join('')}<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(hh)}" rx="${f1(rx)}" fill="none" stroke="${INK}" stroke-width="${f1(lw)}" stroke-linejoin="round"/></g>`;
  };
  /** Bruchstein: unregelmäßiger Klumpen mit Kontur. */
  const chip = (r, x, y, sz, fill, lw = 1.4) => `<path d="${blob(Math.floor(r() * 1e6), x, y, sz, sz * (0.65 + r() * 0.3), 6, 0.45)}" fill="${fill}" stroke="${INK}" stroke-width="${lw}" stroke-linejoin="round"/>`;
  /** Grasbüschel (für Fugen und Mauerfüße): ein paar spitze Halme. */
  const tuft = (r, x, y, s, pal) => {
    let d = '';
    for (let i = 0, n = 4 + Math.floor(r() * 4); i < n; i++) {
      const a = -1.5708 + (r() - 0.5) * 2.4;
      const l = (5 + r() * 6) * s;
      d += `M${f1(x + (r() - 0.5) * 4 * s)} ${f1(y)} q${f1(Math.cos(a) * l * 0.3)} ${f1(Math.sin(a) * l * 0.5)} ${f1(Math.cos(a) * l)} ${f1(Math.sin(a) * l)}`;
    }
    return `<path d="${d}" fill="none" stroke="${pal[0]}" stroke-width="${f1(2.6 * s)}" stroke-linecap="round" opacity=".55"/><path d="${d}" fill="none" stroke="${pal[2]}" stroke-width="${f1(1.3 * s)}" stroke-linecap="round"/>`;
  };
  /** Blattwerk (Efeu, Ranken): Haufen kleiner Blätter um eine dunkle Unterlage. */
  const leaves = (r, x, y, rx, ry, pal) => {
    let s = `<path d="${blob(Math.floor(r() * 1e6), x, y, rx, ry, 9, 0.5)}" fill="${pal[1]}" stroke="${pal[0]}" stroke-width="1.3" stroke-linejoin="round"/>`;
    for (let i = 0, n = Math.round((rx * ry) / 9) + 3; i < n; i++) {
      const a = r() * 6.283;
      const d = Math.sqrt(r());
      const lx = x + Math.cos(a) * rx * d * 0.9;
      const ly = y + Math.sin(a) * ry * d * 0.9;
      const z = 2.2 + r() * 2;
      s += `<ellipse cx="${f1(lx)}" cy="${f1(ly)}" rx="${f1(z)}" ry="${f1(z * 0.62)}" transform="rotate(${f1(r() * 180)} ${f1(lx)} ${f1(ly)})" fill="${r() < 0.55 ? pal[2] : pal[3]}" stroke="${pal[0]}" stroke-width=".7"/>`;
    }
    return s;
  };
  /** Grünpalette der Umgebung (Wüste: dürres Gras). */
  const greens = (B) => (B.tree === 'palm' ? ['#4a4626', '#7a7440', '#9a9150', '#b8ac64'] : B.trees[0]);

  /**
   * Mauerstück von oben, längs x von x0 bis x0 + len, Mitte bei yc. kind: tall (steht hoch), low (zerbrochen), stub
   * (kniehoher Rest). Enden ausgebrochen nach ends (Bit 0 links, Bit 1 rechts). Efeu auf der Schattenseite.
   */
  const masonry = (B, spec, kind, rot, x0, yc) => {
    const { len, ends, thick: Th, ivy, seed } = spec;
    const r = mulberry(seed * 977 + Math.round(len) * 13 + Th + (kind === 'tall' ? 1 : kind === 'low' ? 2 : 3));
    const L = lightAt(rot);
    const [top, mid, side] = tones(B);
    const pal = greens(B);
    const core = mixc(side, '#2a2418', 0.35);
    const y0 = yc - Th / 2;
    let under = '';
    let s = '';
    let over = '';
    const brokenL = ends & 1;
    const brokenR = ends & 2;
    // je Lage eigenes, versetztes Ende: ausgebrochene Enden sind gestuft
    const endAt = (k) => [x0 + (brokenL ? 4 + r() * 22 * (k + 0.6) : 0), x0 + len - (brokenR ? 4 + r() * 22 * (k + 0.6) : 0)];
    const tone = () => mixc(side, top, 0.38 + r() * 0.6);
    if (kind === 'stub' && Th > 40) {
      // dicke Mauer, kniehoch: beide Schalen als Reihen halb versunkener Blöcke, dazwischen Bruchsteinkern und Gras
      const dep = Th * 0.34;
      for (const fy of [y0 + 1, y0 + Th - dep - 1]) {
        const [a, b] = endAt(fy > yc ? 1 : 0);
        let x = a;
        while (x < b - 8) {
          const w = Math.min(b - x, 16 + r() * 18);
          if (r() < 0.7) s += ashlar(x + 1, fy + (r() - 0.5) * 2, w - 2, dep, tone(), L, 1.5, 2.6, (r() - 0.5) * 6);
          x += w;
        }
      }
      const [a, b] = endAt(1.2);
      under += `<rect x="${f1(a)}" y="${f1(y0 + 3)}" width="${f1(Math.max(4, b - a))}" height="${f1(Th - 6)}" rx="4" fill="${mixc(side, B.dirt, 0.5)}" opacity=".55"/>`;
      for (let x = a + 4; x < b - 4; x += 5 + r() * 6) if (r() < 0.6) s += chip(r, x, yc + (r() - 0.5) * Th * 0.25, 2.5 + r() * 3, mixc(side, top, 0.2 + r() * 0.5), 1.1);
      for (let i = 0; i < len / 35; i++) over += tuft(r, x0 + r() * len, yc + (r() - 0.5) * Th * 0.7, 0.9 + r() * 0.3, pal);
    } else if (kind === 'stub') {
      // kniehoch: eine Lage halb versunkener Blöcke, dazwischen Lücken mit Gras
      const [a, b] = endAt(0);
      let x = a;
      while (x < b - 8) {
        const w = Math.min(b - x, 18 + r() * 22);
        if (r() < 0.72) {
          const dy = (r() - 0.5) * 4;
          s += ashlar(x + 1, y0 + 2 + dy, w - 2, Th - 4, tone(), L, 1.5, 3, (r() - 0.5) * 8);
          if (r() < 0.45) over += tuft(r, x + r() * w, y0 + (r() < 0.5 ? 3 : Th - 1), 0.9, pal);
        } else if (r() < 0.6) s += chip(r, x + w / 2, yc + (r() - 0.5) * Th * 0.5, 4 + r() * 4, tone());
        x += w;
      }
      for (let i = 0; i < len / 40; i++) over += tuft(r, x0 + r() * len, yc + (r() - 0.5) * Th, 0.8 + r() * 0.4, pal);
    } else {
      // Kern (Mörtel und Bruchstein) unter den Schalen
      const [ca, cb] = endAt(1.2);
      under += `<rect x="${f1(ca)}" y="${f1(y0 + 2)}" width="${f1(Math.max(4, cb - ca))}" height="${f1(Th - 4)}" rx="3" fill="${core}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
      const faces = Th > 34 ? 2 : 1;
      const depth = faces === 2 ? Math.max(11, Th * 0.32) : Th - 2;
      for (let k = 0; k < faces; k++) {
        const fy = faces === 2 ? (k ? y0 + Th - depth : y0) : y0 + 1;
        const [a, b] = endAt(k);
        let x = a;
        while (x < b - 6) {
          let w = Math.min(b - x, (faces === 2 ? 16 : 13) + r() * (faces === 2 ? 22 : 20));
          if (b - x - w < 8) w = b - x;
          const gone = kind === 'low' ? r() < 0.2 : r() < 0.03;
          if (!gone) {
            const dd = kind === 'low' ? depth - r() * 3 : depth;
            const dy = kind === 'low' ? (r() - 0.5) * 2.5 : (r() - 0.5) * 1;
            s += ashlar(x + 0.8, fy + (k ? Th * 0 : 0) + dy + (k && kind === 'low' ? depth - dd : 0), w - 1.6, dd, tone(), L, 1.6, 2.6, kind === 'low' ? (r() - 0.5) * 7 : (r() - 0.5) * 2);
            if (r() < 0.12) over += moss(r, x + w / 2, fy + dd / 2, 0.8);
          } else if (r() < 0.5) over += tuft(r, x + w / 2, fy + depth * 0.8, 0.9, pal);
          x += w;
        }
      }
      if (faces === 2) {
        // Mauerkrone zwischen den Schalen: Bruchsteinkern, bei hohen Mauern teils mit Decksteinen
        const [a, b] = endAt(1.4);
        let x = a + 4;
        const cy0 = y0 + depth;
        const ch = Th - 2 * depth;
        while (x < b - 6) {
          if (kind === 'tall' && r() < 0.3) {
            const w = 14 + r() * 16;
            s += ashlar(x, cy0 + 1, Math.min(w, b - x) - 1, ch - 2, tone(), L, 1.4, 2.2);
            x += w;
          } else {
            const z = 2.5 + r() * Math.min(5, ch * 0.3);
            s += chip(r, x + z, cy0 + ch * (0.25 + r() * 0.5), z, mixc(side, top, 0.2 + r() * 0.5), 1.2);
            x += z * 1.5 + r() * 3;
          }
        }
      } else if (kind === 'tall' && Th > 26) {
        // dünne Mauer: Decksteine schon als Schale gezeichnet – dazu feine Risse
        for (let i = 0; i < len / 60; i++) {
          const cx = x0 + r() * len;
          s += `<path d="M${f1(cx)} ${f1(y0 + 4)} l${f1((r() - 0.5) * 6)} ${f1(Th * 0.3)} l${f1((r() - 0.5) * 6)} ${f1(Th * 0.25)}" fill="none" stroke="${INK}" stroke-width="1" opacity=".5"/>`;
        }
      }
      // lose Blöcke an ausgebrochenen Enden und (bei zerbrochenen Mauern) längs der Mauer
      const loose = (x, y) => {
        const w = 10 + r() * 14;
        return ashlar(x - w / 2, y - 5, w, 9 + r() * 6, tone(), L, 1.4, 2.4, r() * 90 - 45);
      };
      if (brokenL) for (let i = 0; i < 2; i++) under += loose(x0 - 2 - r() * 10, yc + (r() - 0.5) * (Th + 14));
      if (brokenR) for (let i = 0; i < 2; i++) under += loose(x0 + len + 2 + r() * 10, yc + (r() - 0.5) * (Th + 14));
      if (kind === 'low') for (let i = 0; i < len / 55; i++) under += loose(x0 + r() * len, r() < 0.5 ? y0 - 6 - r() * 6 : y0 + Th + 6 + r() * 6);
      if (kind === 'low') for (let i = 0; i < len / 45; i++) over += tuft(r, x0 + r() * len, yc + (r() - 0.5) * Th * 0.8, 0.9, pal);
      else for (let i = 0; i < len / 120; i++) over += tuft(r, x0 + r() * len, yc + (r() - 0.5) * Th * 0.5, 0.7, pal);
    }
    // Efeu: auf der Schattenseite, hängt über die Mauerkrone und an der Wand herab
    if (ivy && kind !== 'stub') {
      const shadeSide = L[1] < 0 ? 1 : -1; // +1: unten im Bild
      const share = ivy === 1 ? 0.3 : 0.5;
      let x = x0 + r() * len * (1 - share) * 0.8;
      const xe = Math.min(x0 + len, x + len * share + 10);
      while (x < xe) {
        // Polster unterschiedlicher Größe über der Kante, dazwischen Lücken
        const rx = 6 + r() * 11;
        const ry = 5 + r() * 6;
        const yy = yc + shadeSide * (Th / 2 + 1 - ry * 0.25 + r() * 4);
        if (r() < 0.8) over += leaves(r, x + rx * 0.6, yy, rx, ry, pal);
        if (r() < 0.25) over += leaves(r, x + rx, yc + shadeSide * (Th * 0.15), rx * 0.55, ry * 0.6, pal);
        x += rx * (1.1 + r() * 0.9);
      }
      // Ranken über die Krone
      for (let i = 0; i < 2 + ivy * 2; i++) {
        let px = x0 + r() * len;
        let py = yc + shadeSide * Th * 0.4;
        let d = `M${f1(px)} ${f1(py)}`;
        for (let k = 0; k < 4; k++) {
          px += (r() - 0.5) * 18;
          py -= shadeSide * (4 + r() * 6);
          d += ` L${f1(px)} ${f1(py)}`;
        }
        over += `<path d="${d}" fill="none" stroke="${pal[0]}" stroke-width="1.4" stroke-linejoin="round"/>`;
        over += `<circle cx="${f1(px)}" cy="${f1(py)}" r="2.6" fill="${pal[2]}" stroke="${pal[0]}" stroke-width=".7"/>`;
      }
    }
    void mid;
    return under + s + over;
  };
  /** SVG eines Mauerstücks; der Bildmittelpunkt ist die Mitte des Stücks. */
  const wallSvg = (v, B, rot, kind) => {
    const spec = wallSpec(v);
    const pad = 18;
    const W = spec.len + 2 * pad;
    const H = spec.thick + 2 * pad;
    return svg(Math.round(W), Math.round(H), masonry(B, spec, kind, rot, pad, H / 2), kind === 'stub' ? 1.2 : 1.6);
  };

  /** Liegende Steintrommel (Säule oder Turm) längs x: Rundung durch helle Lichtseite, dunkle Schattenseite. */
  const cylinder = (x, y, len, d, L, top, side, line) => {
    const lit = L[1] < 0 ? 'top' : 'bottom';
    const hiY = lit === 'top' ? y + d * 0.22 : y + d * 0.78;
    const loY = lit === 'top' ? y + d * 0.8 : y + d * 0.2;
    return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(len)}" height="${f1(d)}" rx="${f1(Math.min(6, d / 5))}" fill="${side}"/>`
      + `<rect x="${f1(x + 1)}" y="${f1(lit === 'top' ? y + 1 : y + d * 0.3)}" width="${f1(len - 2)}" height="${f1(d * 0.69)}" rx="4" fill="${top}"/>`
      + `<path d="M${f1(x + 3)} ${f1(hiY)} H${f1(x + len - 3)}" stroke="${mixc(top, '#ffffff', 0.35)}" stroke-width="${f1(d * 0.12)}" stroke-linecap="round" opacity=".8"/>`
      + `<path d="M${f1(x + 3)} ${f1(loY)} H${f1(x + len - 3)}" stroke="${mixc(side, '#000000', 0.2)}" stroke-width="${f1(d * 0.14)}" stroke-linecap="round" opacity=".55"/>`
      + `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(len)}" height="${f1(d)}" rx="${f1(Math.min(6, d / 5))}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`
      + `<path d="M${f1(x + 2)} ${f1(y + d * 0.36)} H${f1(x + len - 2)} M${f1(x + 2)} ${f1(y + d * 0.64)} H${f1(x + len - 2)}" stroke="${line}" stroke-width=".9" opacity=".45"/>`;
  };

  /** Deckstein (Sturz): bei ungeradem v in zwei Stücke zerbrochen. */
  const lintel = (v, B) => {
    const r = mulberry(v + 97);
    const [top, , side, line] = tones(B);
    const piece = (x, w, k) => `<g transform="rotate(${f1(k)} ${f1(x + w / 2)} 28)"><rect x="${f1(x)}" y="12" width="${f1(w)}" height="34" rx="5" fill="${side}" stroke="${INK}" stroke-width="2.3" transform="translate(2 4)"/><rect x="${f1(x)}" y="12" width="${f1(w)}" height="34" rx="5" fill="${top}" ${O}/><path d="M${f1(x + 5)} 20 H${f1(x + w - 5)}" stroke="${mixc(top, '#ffffff', 0.35)}" stroke-width="2" opacity=".7"/></g>`;
    const holes = (x) => `<ellipse cx="${f1(x)}" cy="29" rx="5" ry="6" fill="${mixc(side, '#000000', 0.45)}" ${T}/>`;
    let s;
    if (v % 2) {
      const a = 56 + r() * 12;
      s = piece(6, a, -6 + r() * 4) + piece(a + 16, 130 - a, 8 + r() * 8) + holes(18) + holes(124);
      s += chip(r, a + 10, 50, 4, side) + chip(r, a + 6, 8, 3.5, top);
    } else s = piece(6, 136, 0) + holes(20) + holes(128) + `<path d="M${f1(60 + r() * 20)} 14 l-4 10 l5 8 l-3 12" fill="none" stroke="${line}" stroke-width="1.2" opacity=".6"/>`;
    return svg(154, 62, s + moss(r, 40 + r() * 60, 34, 0.9), 1.6);
  };

  return {
    rnWall: {
      cat: 'outdoor', label: tr('Hohe Ruinenmauer'), h: 32, lit: true, tags: 'ruine mauer hoch wall ruin standing',
      make: (v, B, px, rot) => wallSvg(v || 9, B, rot || 0, 'tall'),
    },
    rnWallLow: {
      cat: 'outdoor', label: tr('Zerbrochene Mauer'), h: 13, lit: true, tags: 'ruine mauer zerbrochen wall ruin broken',
      make: (v, B, px, rot) => wallSvg(v || 9, B, rot || 0, 'low'),
    },
    rnWallStub: {
      cat: 'outdoor', label: tr('Mauerstumpf'), h: 4, lit: true, tags: 'ruine mauer fundament stumpf wall ruin foundation',
      make: (v, B, px, rot) => wallSvg(v || 9, B, rot || 0, 'stub'),
    },
    rnFooting: {
      cat: 'outdoor', label: tr('Grundmauer im Gras'), h: 0, layer: 'rug', tags: 'ruine fundament grundmauer foundation trace',
      make: (v, B) => {
        const spec = wallSpec(v || 9);
        const r = mulberry(spec.seed * 31 + Math.round(spec.len));
        const pad = 12;
        const W = spec.len + 2 * pad;
        const Hh = spec.thick + 2 * pad;
        const yc = Hh / 2;
        let s = `<path d="M${pad} ${f1(yc)} H${f1(W - pad)}" stroke="${mixc(B.dirt, B.rock.side, 0.5)}" stroke-width="${f1(spec.thick * 0.7)}" stroke-linecap="round" opacity=".16"/>`;
        let x = pad;
        while (x < W - pad - 6) {
          const w = 14 + r() * 20;
          if (r() < 0.45) {
            const hh = spec.thick * (0.35 + r() * 0.35);
            s += `<rect x="${f1(x)}" y="${f1(yc - hh / 2 + (r() - 0.5) * spec.thick * 0.3)}" width="${f1(Math.min(w, W - pad - x) - 2)}" height="${f1(hh)}" rx="3" fill="${mixc(B.rock.side, B.rock.top, 0.3 + r() * 0.4)}" stroke="${INK}" stroke-width="1.1" opacity=".8"/>`;
          }
          x += w;
        }
        return svgF(Math.round(W), Math.round(Hh), s, 1.6);
      },
    },
    rnPaving: {
      cat: 'outdoor', label: tr('Altes Pflaster'), h: 0, layer: 'rug', tags: 'pflaster platten boden ruine paving flagstones',
      make: (v, B) => {
        const size = v % 3;
        const r = mulberry(Math.floor(v / 3) * 13 + 7);
        const [top, , side] = tones(B);
        const pal = greens(B);
        const [W, Hh] = [[150, 150], [220, 150], [220, 220]][size];
        const rx = W / 2 - 8;
        const ry = Hh / 2 - 8;
        let s = `<path d="${blob(v + 3, W / 2, Hh / 2, rx * 0.95, ry * 0.9, 10, 0.3)}" fill="${mixc(side, B.dirt, 0.4)}" opacity=".1"/>`;
        let tufts = '';
        // Plattenlagen (halbes Feld hoch), Platten ein bis zwei halbe Felder lang; zum Rand hin fehlen immer mehr
        for (let y = 6; y < Hh - 20; y += 35) {
          let x = 6 - r() * 30;
          while (x < W - 10) {
            const w = r() < 0.5 ? 35 : 70;
            const mx = x + w / 2;
            const my = y + 17.5;
            const e = ((mx - W / 2) / rx) ** 2 + ((my - Hh / 2) / ry) ** 2;
            if (e < 1 - r() * 0.5 && r() > 0.09) {
              const j = () => (r() - 0.5) * 3;
              const fill = mixc(side, top, 0.2 + r() * 0.5);
              const pts = [[x + 1.5 + j(), y + 1.5 + j()], [x + w - 1.5 + j(), y + 1.5 + j()], [x + w - 1.5 + j(), y + 33.5 + j()], [x + 1.5 + j(), y + 33.5 + j()]];
              // manche Platten nur als Bruchstück
              const piece = r() < 0.2 ? [pts[0], pts[1], [mx + (r() - 0.5) * 10, my], pts[3]] : pts;
              s += `<path d="M${piece.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L')}Z" fill="${fill}" stroke="${mixc(side, '#000000', 0.45)}" stroke-width="1.5" stroke-linejoin="round" opacity=".92"/>`;
              s += `<path d="M${f1(pts[0][0] + 2)} ${f1(pts[0][1] + 2)} H${f1(pts[1][0] - 2)}" stroke="${mixc(fill, '#ffffff', 0.2)}" stroke-width="1.2" opacity=".5"/>`;
              if (r() < 0.25) s += `<path d="M${f1(x + w * r())} ${f1(y + 2)} l${f1((r() - 0.5) * 10)} ${f1(10 + r() * 8)} l${f1((r() - 0.5) * 10)} ${f1(8 + r() * 8)}" fill="none" stroke="${INK}" stroke-width=".9" opacity=".6"/>`;
              if (r() < 0.15) s += moss(r, mx, my, 0.7);
            } else if (e < 1.1 && r() < 0.5) tufts += tuft(r, mx, my + 8, 1, pal);
            x += w;
          }
        }
        return svgF(W, Hh, s + tufts, 1.2);
      },
    },
    rnPier: {
      cat: 'outdoor', label: tr('Mauerpfeiler'), h: 36, lit: true, tags: 'ruine pfeiler ecke pier corner ruin',
      make: (v, B, px, rot) => {
        const spec = wallSpec(v || 0);
        const r = mulberry(spec.seed * 53 + spec.th);
        const L = lightAt(rot || 0);
        const [top, , side] = tones(B);
        const S = spec.thick + 14;
        const pad = 10;
        const W = S + 2 * pad;
        const x = pad;
        const y = pad;
        const tone = () => mixc(side, top, 0.45 + r() * 0.5);
        let s = `<rect x="${x}" y="${y}" width="${S}" height="${S}" rx="3" fill="${mixc(side, '#2a2418', 0.3)}" stroke="${INK}" stroke-width="2.4"/>`;
        // Eckquader: zwei Lagen großer Blöcke, kreuzweise versetzt
        const a = S * (0.42 + r() * 0.16);
        const b = S * (0.42 + r() * 0.16);
        if (r() < 0.5) {
          s += ashlar(x + 1, y + 1, a - 1, b - 1, tone(), L, 1.8, 2.6) + ashlar(x + a + 1, y + 1, S - a - 2, b - 1, tone(), L, 1.8, 2.6);
          s += ashlar(x + 1, y + b + 1, S * 0.5 - 1, S - b - 2, tone(), L, 1.8, 2.6) + ashlar(x + S * 0.5 + 1, y + b + 1, S * 0.5 - 2, S - b - 2, tone(), L, 1.8, 2.6);
        } else {
          s += ashlar(x + 1, y + 1, S - 2, b - 1, tone(), L, 1.8, 2.6);
          s += ashlar(x + 1, y + b + 1, a - 1, S - b - 2, tone(), L, 1.8, 2.6) + ashlar(x + a + 1, y + b + 1, S - a - 2, S - b - 2, tone(), L, 1.8, 2.6);
        }
        if (r() < 0.6) s += moss(r, x + S * r(), y + S * r(), 1);
        if (spec.ivy) s += leaves(r, x + S * (L[0] < 0 ? 0.85 : 0.15), y + S * (L[1] < 0 ? 0.85 : 0.15), 10 + spec.ivy * 3, 8 + spec.ivy * 2, greens(B));
        return svg(W, W, s, 1.6);
      },
    },
    rnRubble: {
      cat: 'outdoor', label: tr('Schuttkegel'), h: 8, lit: true, tags: 'schutt geröll trümmer ruine rubble debris',
      make: (v, B, px, rot) => {
        const size = v % 3;
        const r = mulberry(Math.floor(v / 3) * 7 + 3 + size);
        const L = lightAt(rot || 0);
        const [top, , side] = tones(B);
        const [W, Hh] = [[100, 70], [150, 100], [210, 136]][size];
        const n = [16, 30, 50][size];
        let s = `<path d="${blob(v + 1, W / 2, Hh * 0.4, W * 0.36, Hh * 0.3, 11, 0.3)}" fill="${mixc(B.rock.side, B.dirt, 0.5)}" opacity=".16"/>`;
        const pts = [];
        for (let i = 0; i < n; i++) {
          // dicht und grob an der Mauerseite (oben), nach vorn feiner und lockerer
          const t = r() ** 1.3;
          const y = 8 + t * (Hh - 18);
          const spread = (0.28 + t * 0.2) * W;
          const x = W / 2 + (r() - 0.5) * 2 * spread * (1 - r() * 0.3);
          const big = r() < 0.35 * (1 - t);
          pts.push([x, y, big, t]);
        }
        pts.sort((p, q) => p[1] - q[1]);
        for (const [x, y, big, t] of pts) {
          const fill = mixc(side, top, 0.3 + r() * 0.65);
          if (big) {
            const w = 15 + r() * 16;
            const hh = 10 + r() * 9;
            s += ashlar(x - w / 2, y - hh / 2, w, hh, fill, L, 1.7, 2.6, (r() - 0.5) * 70);
          } else s += chip(r, x, y, 3 + r() * (7 - t * 3), fill, 1.4);
        }
        for (let i = 0; i < 1 + size; i++) s += moss(r, W * (0.25 + r() * 0.5), Hh * (0.3 + r() * 0.4), 0.8);
        return svg(W, Hh, s, 1.8);
      },
    },
    rnColumn: {
      cat: 'outdoor', label: tr('Säule (Ruine)'), h: 34, tags: 'säule ruine column pillar ruin',
      make: (v, B) => {
        const r = mulberry(v + 5);
        const [top, , side, line] = tones(B);
        let flutes = '';
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * 6.283;
          flutes += `M${f1(35 + Math.cos(a) * 15)} ${f1(35 + Math.sin(a) * 15)} L${f1(35 + Math.cos(a) * 19.5)} ${f1(35 + Math.sin(a) * 19.5)}`;
        }
        return svg(70, 70, `<rect x="6" y="6" width="58" height="58" rx="3" fill="${side}" ${O}/><rect x="11" y="11" width="48" height="48" rx="2" fill="${mixc(side, top, 0.5)}" stroke="${line}" stroke-width="1.1"/>
<circle cx="35" cy="35" r="21" fill="${side}" ${O}/><circle cx="33.6" cy="33.4" r="18.6" fill="${top}"/><path d="${flutes}" stroke="${line}" stroke-width="1" opacity=".55"/>
<circle cx="35" cy="35" r="21" fill="none" ${O}/><path d="M24 28 Q30 21 39 21" fill="none" stroke="${mixc(top, '#ffffff', 0.4)}" stroke-width="3" stroke-linecap="round" opacity=".7"/>${r() < 0.5 ? moss(r, 44, 44, 0.8) : ''}`, 1.4);
      },
    },
    rnColumnStump: {
      cat: 'outdoor', label: tr('Säulenstumpf'), h: 13, tags: 'säule stumpf basis ruine column base broken ruin',
      make: (v, B) => {
        const r = mulberry(v + 17);
        const [top, , side, line] = tones(B);
        const lite = mixc(top, '#ffffff', 0.25);
        // gezackte Bruchfläche des Schafts
        const pts = Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * 6.283;
          const k = i % 2 ? 0.82 + r() * 0.12 : 0.98;
          return [35 + Math.cos(a) * 19 * k, 35 + Math.sin(a) * 19 * k];
        });
        const crack = `M${f1(26 + r() * 6)} ${f1(26 + r() * 4)} L${f1(34 + r() * 4)} ${f1(34 + r() * 4)} L${f1(40 + r() * 4)} ${f1(46 + r() * 4)}`;
        let bits = '';
        for (let i = 0; i < 3 + (v % 3); i++) bits += chip(r, 8 + r() * 54, r() < 0.5 ? 6 + r() * 8 : 58 + r() * 8, 3 + r() * 3.5, mixc(side, top, r()));
        return svg(70, 70, `<rect x="6" y="6" width="58" height="58" rx="3" fill="${side}" ${O}/><rect x="11" y="11" width="48" height="48" rx="2" fill="${mixc(side, top, 0.5)}" stroke="${line}" stroke-width="1.1"/>
<circle cx="36" cy="36.5" r="21" fill="${mixc(side, '#000000', 0.15)}"/><path d="M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L')}Z" fill="${lite}" ${O}/><path d="${crack}" fill="none" stroke="${INK}" stroke-width="1.2"/>
<path d="M28 30 L33 33 M38 28 L41 32" stroke="${line}" stroke-width="1" opacity=".5"/>${bits}${r() < 0.6 ? moss(r, 18, 52, 0.8) : ''}`, 1.4);
      },
    },
    rnDrum: {
      cat: 'outdoor', label: tr('Säulentrommel'), h: 9, lit: true, tags: 'säule trommel liegend ruine column drum fallen',
      make: (v, B, px, rot) => {
        const r = mulberry(v + 29);
        const L = lightAt(rot || 0);
        const [top, , side, line] = tones(B);
        const len = [56, 64, 74][v % 3];
        const d = 40;
        const W = len + 16;
        const Hh = d + 14;
        let s = cylinder(8, 7, len, d, L, top, side, line);
        // Stirnseite: bei jeder zweiten Trommel ausgebrochen
        if ((v >> 2) % 2) s += `<path d="M${f1(8 + len - 4)} 8 L${f1(8 + len + 3)} 16 L${f1(8 + len - 2)} 24 L${f1(8 + len + 4)} 33 L${f1(8 + len - 3)} ${f1(7 + d - 1)}" fill="none" stroke="${mixc(top, '#ffffff', 0.3)}" stroke-width="2.6"/>`;
        if (r() < 0.5) s += moss(r, 8 + len * (0.2 + r() * 0.6), 7 + d * (L[1] < 0 ? 0.75 : 0.25), 0.8);
        return svg(W, Hh, s, 1.4);
      },
    },
    rnCapital: {
      cat: 'outdoor', label: tr('Umgestürztes Kapitell'), h: 11, tags: 'kapitell säule ruine capital column fallen',
      make: (v, B) => {
        const r = mulberry(v + 41);
        const [top, , side, line] = tones(B);
        const vol = (x, y, k) => `<circle cx="${x}" cy="${y}" r="9" fill="${top}" ${T}/><path d="M${x} ${y} m-5 0 a5 5 0 1 1 5 5 a3 3 0 1 1 -3 -3" fill="none" stroke="${line}" stroke-width="1.3" transform="rotate(${k} ${x} ${y})"/>`;
        return svg(84, 84, `<g transform="rotate(${f1(-20 + r() * 40)} 42 42)"><rect x="14" y="14" width="56" height="56" rx="3" fill="${side}" ${O}/><rect x="18" y="18" width="48" height="48" rx="2" fill="${top}" stroke="${line}" stroke-width="1.1"/>
<path d="M22 32 Q42 26 62 32 M22 52 Q42 58 62 52" fill="none" stroke="${line}" stroke-width="1.2" opacity=".6"/>${vol(20, 20, 0)}${vol(64, 20, 90)}${vol(64, 64, 180)}<path d="M14 58 L22 66 L14 70Z" fill="${side}" ${T}/></g>${chip(r, 12, 74, 4, side)}${chip(r, 76, 10, 3.5, top)}`, 1.6);
      },
    },
    rnBeam: {
      cat: 'outdoor', label: tr('Verkohlter Balken'), h: 4, lit: true, tags: 'balken verkohlt dach holz beam charred burnt',
      make: (v, B, px, rot) => {
        const r = mulberry(v + 61);
        const L = lightAt(rot || 0);
        const len = [120, 160, 210][v % 3];
        const burnt = Math.floor(v / 3) % 3; // 0 ganz verkohlt, 1 halb, 2 nur angesengt (morsch)
        const d = 22 + (Math.floor(v / 9) % 2) * 5;
        const W = len + 12;
        const Hh = d + 14;
        const y = 7;
        const char = '#2c2520';
        const wood = burnt === 2 ? '#6b5638' : '#5a4633';
        const cut = burnt === 0 ? len : burnt === 1 ? len * (0.45 + r() * 0.2) : 0;
        let s = `<path d="M6 ${y + 3} L${f1(6 + len - 6)} ${y + 1} L${f1(6 + len)} ${f1(y + d / 2)} L${f1(6 + len - 8)} ${y + d - 1} L8 ${y + d} L4 ${f1(y + d / 2)}Z" fill="${wood}" ${O}/>`;
        if (cut > 0) {
          s += `<path d="M6 ${y + 3} L${f1(6 + cut)} ${y + 2} L${f1(6 + cut - 6)} ${f1(y + d * 0.4)} L${f1(6 + cut + 2)} ${f1(y + d * 0.7)} L${f1(6 + cut - 4)} ${y + d - 0.5} L8 ${y + d} L4 ${f1(y + d / 2)}Z" fill="${char}"/>`;
          // Holzkohle: Rissmuster in Blöcken
          let cr = '';
          for (let x = 10; x < cut - 4; x += 7 + r() * 6) cr += `M${f1(x)} ${f1(y + 2 + r() * 3)} l${f1((r() - 0.5) * 3)} ${f1(d - 6)}`;
          cr += `M8 ${f1(y + d * 0.5)} H${f1(cut)}`;
          s += `<path d="${cr}" stroke="#4d4238" stroke-width="1.2" opacity=".9"/>`;
          for (let i = 0; i < cut / 30; i++) s += `<circle cx="${f1(10 + r() * (cut - 14))}" cy="${f1(y + 3 + r() * (d - 6))}" r="${f1(0.8 + r())}" fill="#8a7a6a" opacity=".6"/>`;
        }
        if (burnt) s += `<path d="M${f1(8 + cut + 4)} ${f1(y + d * 0.35)} H${f1(len - 4)} M${f1(8 + cut + 10)} ${f1(y + d * 0.65)} H${f1(len - 12)}" stroke="#3e3020" stroke-width="1" opacity=".6"/>`;
        s += `<path d="M8 ${f1(L[1] < 0 ? y + 4 : y + d - 3)} H${f1(len - 2)}" stroke="#ffffff" stroke-width="1.6" opacity=".12"/>`;
        return svg(W, Hh, s, 1.8);
      },
    },
    rnMonolith: {
      cat: 'outdoor', label: tr('Stehender Stein'), h: 40, tags: 'menhir stein steinkreis standing stone monolith circle',
      make: (v, B) => {
        const r = mulberry(v + 73);
        const [top, , side, line] = tones(B);
        // grob behauener Block von oben: kantiger Umriss, helle Oberseite zum Licht versetzt, Flechten
        const w = 33 + r() * 10;
        const d = 19 + r() * 8;
        const cx = 42;
        const cy = 36;
        const n = 9;
        const outline = Array.from({ length: n }, (_, i) => {
          const a = (i / n) * 6.283 + r() * 0.35;
          const k = 0.8 + r() * 0.28;
          return [cx + Math.cos(a) * w * k, cy + Math.sin(a) * d * k];
        });
        const inner = outline.map(([x, y]) => [cx - 3 + (x - cx) * 0.72, cy - 3.5 + (y - cy) * 0.66]);
        const poly = (pts) => `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L')}Z`;
        let lich = '';
        for (let i = 0; i < 5 + (v % 4); i++) lich += `<circle cx="${f1(cx - 4 + (r() - 0.5) * w * 1.1)}" cy="${f1(cy - 3 + (r() - 0.5) * d * 1.0)}" r="${f1(1.6 + r() * 3)}" fill="${['#b9b37a', '#9aa070', '#cfc9a0'][i % 3]}" opacity=".7"/>`;
        return svg(84, 72, `<path d="${poly(outline)}" fill="${side}" ${O}/><path d="${poly(inner)}" fill="${top}" stroke="${line}" stroke-width="1.3" stroke-linejoin="round"/>
<path d="M${f1(inner[0][0])} ${f1(inner[0][1])} L${f1(outline[0][0])} ${f1(outline[0][1])} M${f1(inner[2][0])} ${f1(inner[2][1])} L${f1(outline[2][0])} ${f1(outline[2][1])} M${f1(inner[5][0])} ${f1(inner[5][1])} L${f1(outline[5][0])} ${f1(outline[5][1])}" stroke="${line}" stroke-width="1.1" opacity=".6"/>
<path d="M${f1(cx - 6 + r() * 6)} ${f1(cy - 8 + r() * 4)} l${f1(5 + r() * 4)} ${f1(5 + r() * 3)} l${f1(-2 + r() * 4)} ${f1(6 + r() * 3)}" fill="none" stroke="${INK}" stroke-width="1.1" opacity=".7"/>${lich}`, 1.8);
      },
    },
    rnMonolithFallen: {
      cat: 'outdoor', label: tr('Umgestürzter Stein'), h: 10, tags: 'menhir stein umgestürzt steinkreis fallen stone',
      make: (v, B) => {
        const r = mulberry(v + 89);
        const [top, , side, line] = tones(B);
        const pal = greens(B);
        const len = 104 + (v % 3) * 16;
        const w = 40 + r() * 8;
        const y0 = 12;
        const body = smoothPath([[10, y0 + 6], [len * 0.3, y0 + 1], [len * 0.7, y0 + 2], [len - 2, y0 + w * 0.3], [len + 2, y0 + w * 0.6], [len - 6, y0 + w], [len * 0.55, y0 + w + 3], [len * 0.2, y0 + w + 1], [6, y0 + w * 0.7], [4, y0 + w * 0.35]]);
        let s = `<path d="${body}" fill="${side}" stroke="${INK}" stroke-width="2.3" transform="translate(2 5)"/><path d="${body}" fill="${top}" ${O}/>`;
        s += `<path d="M${f1(len * 0.25)} ${y0 + 6} Q${f1(len * 0.5)} ${f1(y0 + w * 0.4)} ${f1(len * 0.85)} ${f1(y0 + w * 0.35)}" fill="none" stroke="${line}" stroke-width="1.2" opacity=".5"/>`;
        // Fußende mit Erdklumpen (dort steckte er im Boden)
        s += `<path d="${blob(v + 7, 10, y0 + w * 0.5, 10, w * 0.45, 7, 0.4)}" fill="${B.dirt}" stroke="${INK}" stroke-width="1.4"/>`;
        for (let i = 0; i < 5; i++) s += `<circle cx="${f1(20 + r() * (len - 30))}" cy="${f1(y0 + 6 + r() * (w - 12))}" r="${f1(1.5 + r() * 2.5)}" fill="${['#b9b37a', '#9aa070', '#cfc9a0'][i % 3]}" opacity=".7"/>`;
        for (let i = 0; i < 4; i++) s += tuft(r, 14 + r() * (len - 20), y0 + w + 4, 1, pal);
        return svg(len + 16, Math.round(w + 30), s, 1.8);
      },
    },
    rnLintel: {
      cat: 'outdoor', label: tr('Deckstein'), h: 9, tags: 'deckstein sturz steinkreis lintel stone',
      make: (v, B) => lintel(v, B),
    },
    rnLintelTop: {
      cat: 'outdoor', label: tr('Deckstein auf Tragsteinen'), h: 44, tags: 'deckstein trilith steinkreis lintel trilithon',
      make: (v, B) => lintel(2 * Math.floor((v | 0) / 2), B),
    },
    rnAltarBroken: {
      cat: 'outdoor', label: tr('Zerbrochener Altar'), h: 12, tags: 'altar zerbrochen ruine broken altar',
      make: (v, B) => {
        const r = mulberry(v + 103);
        const [top, , side, line] = tones(B);
        const L = lightAt(0);
        // Block in zwei Teile gebrochen: der rechte ist abgesackt und verdreht
        let s = `<rect x="8" y="10" width="76" height="66" rx="3" fill="${side}" ${O}/><rect x="13" y="15" width="66" height="56" rx="2" fill="${top}" stroke="${line}" stroke-width="1.2"/><path d="M20 24 H70 M20 62 H70" stroke="${line}" stroke-width="1" opacity=".5"/>`;
        s += `<path d="M84 10 L80 30 L86 44 L80 58 L84 76" fill="none" stroke="${mixc(top, '#ffffff', 0.3)}" stroke-width="3"/>`;
        s += `<g transform="rotate(${f1(9 + r() * 8)} 112 44)"><rect x="90" y="14" width="44" height="62" rx="3" fill="${side}" ${O}/><rect x="94" y="19" width="36" height="52" rx="2" fill="${mixc(side, top, 0.6)}" stroke="${line}" stroke-width="1.2"/><path d="M90 14 L95 30 L90 44 L95 58 L90 76" fill="none" stroke="${mixc(top, '#ffffff', 0.25)}" stroke-width="2.6"/></g>`;
        s += `<circle cx="34" cy="42" r="9" fill="none" stroke="${line}" stroke-width="1.6" opacity=".6"/><path d="M34 33 V51 M25 42 H43" stroke="${line}" stroke-width="1.2" opacity=".5"/>`;
        for (let i = 0; i < 6; i++) s += chip(r, 10 + r() * 130, r() < 0.5 ? 6 + r() * 4 : 80 + r() * 6, 3 + r() * 3.5, mixc(side, top, r()));
        void L;
        return svg(150, 92, s + moss(r, 30, 66, 0.9) + moss(r, 70, 20, 0.7), 1.8);
      },
    },
    rnOfferings: {
      cat: 'outdoor', label: tr('Altar mit Opfergaben'), h: 12, light: { bright: 5, dim: 10, color: '#ffc77a', flicker: true }, tags: 'altar opfer gaben kerzen offerings shrine',
      make: (v, B) => {
        const r = mulberry(v + 109);
        const [top, , side, line] = tones(B);
        const cand = (x, y) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="4" fill="#e2dcc0" ${T}/><circle cx="${f1(x)}" cy="${f1(y)}" r="1.9" fill="#f2b23a"/><circle cx="${f1(x)}" cy="${f1(y)}" r="7" fill="#ffd27a" opacity=".22"/>`;
        let s = `<rect x="6" y="8" width="128" height="76" rx="3" fill="${side}" ${O}/><rect x="12" y="14" width="116" height="64" rx="2" fill="${top}" stroke="${line}" stroke-width="1.2"/>`;
        // Tuch, Schale mit Münzen, Brot, Früchte, Blumen, Kerzen
        s += `<path d="M46 14 H94 V78 H46Z" fill="#7a5a3a" opacity=".0"/><rect x="50" y="14" width="40" height="64" fill="#e6dcc0" ${T}/><path d="M50 22 H90 M50 70 H90" stroke="#a8503a" stroke-width="2"/>`;
        s += `<circle cx="70" cy="44" r="12" fill="#8a7a5a" ${T}/><circle cx="70" cy="44" r="8.5" fill="#5c4a30"/>`;
        for (let i = 0; i < 6; i++) s += `<circle cx="${f1(66 + r() * 8)}" cy="${f1(40 + r() * 8)}" r="2.2" fill="#d9b44a" stroke="#8a6a20" stroke-width=".6"/>`;
        s += `<path d="M24 50 q4 -8 12 -6 q6 2 4 10 q-8 6 -16 -4Z" fill="#b08f5c" ${T}/>`;
        for (let i = 0; i < 5; i++) s += `<circle cx="${f1(104 + r() * 16)}" cy="${f1(42 + r() * 18)}" r="${f1(3.6 + r() * 1.5)}" fill="${['#a5484a', '#c9853a', '#8a9a3a', '#a5484a'][i % 4]}" ${T}/>`;
        for (let i = 0; i < 16; i++) s += `<circle cx="${f1(16 + r() * 108)}" cy="${f1(r() < 0.5 ? 9 + r() * 6 : 80 + r() * 6)}" r="${f1(1.6 + r() * 1.3)}" fill="${['#e8e4cf', '#d9c26a', '#d9a9b8', '#b9a6c9'][i % 4]}" stroke="#3f6a36" stroke-width=".5"/>`;
        s += cand(20, 22) + cand(120, 22) + cand(20, 70) + cand(120, 70) + cand(36, 30);
        return svg(140, 92, s, 1.6);
      },
    },
    rnSinkhole: {
      cat: 'outdoor', label: tr('Einbruch in eine Gruft'), h: 0, layer: 'rug', tags: 'einbruch loch gruft grube sinkhole crypt collapse',
      make: (v, B) => {
        const r = mulberry(v + 113);
        const [top, , side] = tones(B);
        const W = 230;
        const Hh = 190;
        const cx = W / 2;
        const cy = Hh / 2;
        let s = `<path d="${blob(v, cx, cy, 104, 84, 12, 0.18)}" fill="${mixc(side, '#000000', 0.35)}" ${O}/>`;
        // Blick hinab: Gewölberippen der Gruft, Bodenplatten tief unten, Dunkelheit
        s += `<path d="${blob(v + 1, cx + 3, cy + 4, 82, 64, 11, 0.2)}" fill="#1b1712"/>`;
        s += `<path d="M${f1(cx - 60)} ${f1(cy + 30)} Q${f1(cx)} ${f1(cy - 50)} ${f1(cx + 60)} ${f1(cy + 30)}" fill="none" stroke="#4a4236" stroke-width="7" opacity=".8"/><path d="M${f1(cx - 60)} ${f1(cy + 30)} Q${f1(cx)} ${f1(cy - 50)} ${f1(cx + 60)} ${f1(cy + 30)}" fill="none" stroke="${INK}" stroke-width="1.4"/>`;
        s += `<rect x="${f1(cx - 20)}" y="${f1(cy + 4)}" width="44" height="26" rx="2" fill="#3a342a" stroke="#110e0a" stroke-width="1.4" transform="rotate(-12 ${cx} ${cy + 16})"/>`;
        s += `<path d="${blob(v + 2, cx + 10, cy + 14, 46, 34, 9, 0.3)}" fill="#000" opacity=".45"/>`;
        // Rand: zerbrochene Platten kippen nach innen
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * 6.283 + r() * 0.2;
          const x = cx + Math.cos(a) * 92;
          const y = cy + Math.sin(a) * 74;
          const w = 18 + r() * 12;
          const hh = 12 + r() * 8;
          s += `<rect x="${f1(x - w / 2)}" y="${f1(y - hh / 2)}" width="${f1(w)}" height="${f1(hh)}" rx="2" fill="${mixc(side, top, 0.35 + r() * 0.5)}" stroke="${INK}" stroke-width="1.5" transform="rotate(${f1((a * 180) / Math.PI + 90 + (r() - 0.5) * 30)} ${f1(x)} ${f1(y)})"/>`;
        }
        // Wurzeln hängen hinein
        for (let i = 0; i < 4; i++) {
          const a = r() * 6.283;
          const x = cx + Math.cos(a) * 80;
          const y = cy + Math.sin(a) * 62;
          s += `<path d="M${f1(x)} ${f1(y)} q${f1(-Math.cos(a) * 14)} ${f1(-Math.sin(a) * 8 + 6)} ${f1(-Math.cos(a) * 26)} ${f1(-Math.sin(a) * 18 + 4)}" fill="none" stroke="#5a4633" stroke-width="2.4" stroke-linecap="round"/>`;
        }
        for (let i = 0; i < 6; i++) s += chip(r, cx + (r() - 0.5) * 210, r() < 0.5 ? 10 + r() * 10 : Hh - 12 - r() * 8, 3 + r() * 4, mixc(side, top, r()));
        return svg(W, Hh, s, 2);
      },
    },
    rnTowerRing: {
      cat: 'outdoor', label: tr('Rundturm-Ruine'), h: 34, lit: true, tags: 'turm rund ruine tower round ruin',
      make: (v, B, px, rot) => {
        const { r: R, gap, seed } = ringSpec(v || 40);
        const r = mulberry(seed * 37 + R);
        const L = lightAt(rot || 0);
        const [top, , side] = tones(B);
        const Th = Math.max(34, Math.min(64, R * 0.34));
        const pad = 20;
        const W = Math.round(2 * R + 2 * pad);
        const c = W / 2;
        const core = mixc(side, '#2a2418', 0.35);
        // Bresche nach rechts (im eigenen Bild): dort ist der Turm eingestürzt
        const g = [0, 0.5, 0.9, 1.4][gap];
        const a0 = g / 2 + (r() - 0.5) * 0.15;
        const a1 = 6.283 - g / 2;
        const ring = (rr) => {
          const n = 48;
          let d = '';
          for (let i = 0; i <= n; i++) {
            const a = a0 + ((a1 - a0) * i) / n;
            d += `${i ? 'L' : 'M'}${f1(c + Math.cos(a) * rr)} ${f1(c + Math.sin(a) * rr)}`;
          }
          return d;
        };
        let s = `<path d="${ring(R - Th / 2)}" fill="none" stroke="${INK}" stroke-width="${f1(Th + 4)}" stroke-linecap="${gap ? 'butt' : 'round'}"/><path d="${ring(R - Th / 2)}" fill="none" stroke="${core}" stroke-width="${f1(Th)}" stroke-linecap="butt"/>`;
        // Steinlagen außen und innen, dazwischen Bruchsteinkern
        for (const [rr, dep] of [[R - 2, Th * 0.32], [R - Th + 2 + Th * 0.3, Th * 0.3]]) {
          const circ = (a1 - a0) * rr;
          let t = gap ? r() * 6 : 0;
          while (t < circ - 6) {
            const w = 16 + r() * 16;
            const a = a0 + (t + w / 2) / rr;
            // je näher an der Bresche, desto mehr fehlt
            const near = gap ? Math.min(a - a0, a1 - a) : 9;
            if (r() > 0.08 + (near < 0.4 ? 0.5 : 0)) {
              const x = c + Math.cos(a) * (rr - dep / 2);
              const y = c + Math.sin(a) * (rr - dep / 2);
              const loc = [L[0] * Math.cos(-a) - L[1] * Math.sin(-a), L[0] * Math.sin(-a) + L[1] * Math.cos(-a)];
              s += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1((a * 180) / Math.PI + 90)})">${ashlar(-w / 2, -dep / 2, w - 1.5, dep, mixc(side, top, 0.4 + r() * 0.55), [-loc[1], loc[0]], 1.6, 2.4)}</g>`;
            }
            t += w;
          }
        }
        for (let i = 0; i < R / 3; i++) {
          const a = a0 + r() * (a1 - a0);
          const rr = R - Th / 2 + (r() - 0.5) * Th * 0.3;
          s += chip(r, c + Math.cos(a) * rr, c + Math.sin(a) * rr, 2.5 + r() * 3, mixc(side, top, 0.2 + r() * 0.5), 1.1);
        }
        for (let i = 0; i < 3; i++) s += moss(r, c + (r() - 0.5) * R * 1.6, c + (r() - 0.5) * R * 1.6, 1);
        return svg(W, W, s, 1.8);
      },
    },
    rnTowerFallen: {
      cat: 'outdoor', label: tr('Umgestürztes Turmstück'), h: 18, lit: true, tags: 'turm umgestürzt trümmer fallen tower section',
      make: (v, B, px, rot) => {
        const r = mulberry(v + 127);
        const L = lightAt(rot || 0);
        const [top, , side, line] = tones(B);
        const len = [110, 140, 170][v % 3];
        const D = 120 + ((v >> 2) % 3) * 14;
        const W = len + 30;
        const Hh = D + 24;
        const y = 12;
        let s = cylinder(15, y, len, D, L, mixc(side, top, 0.7), side, line);
        // Steinlagen als gebogene Bänder quer zur Länge (die Rundung des Turms)
        let bands = '';
        for (let x = 15 + 14 + r() * 8; x < 15 + len - 8; x += 18 + r() * 8) bands += `M${f1(x)} ${y + 2} Q${f1(x + 7)} ${f1(y + D / 2)} ${f1(x)} ${f1(y + D - 2)}`;
        s += `<path d="${bands}" fill="none" stroke="${INK}" stroke-width="1.4" opacity=".7"/>`;
        // Fugen der Blöcke zwischen den Bändern
        let joints = '';
        for (let i = 0; i < len / 6; i++) {
          const x = 15 + 6 + r() * (len - 12);
          const yy = y + 8 + r() * (D - 16);
          joints += `M${f1(x)} ${f1(yy)} v${f1(8 + r() * 6)}`;
        }
        s += `<path d="${joints}" stroke="${INK}" stroke-width="1" opacity=".35"/>`;
        // Bruchstellen an beiden Enden: zerklüftet, dunkler Kern
        for (const ex of [15, 15 + len]) {
          let d = `M${ex} ${y}`;
          for (let k = 1; k <= 8; k++) d += ` L${f1(ex + (r() - 0.5) * 14)} ${f1(y + (D * k) / 8)}`;
          s += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="3"/><path d="${d}" fill="none" stroke="${mixc(top, '#ffffff', 0.2)}" stroke-width="1.4"/>`;
          for (let i = 0; i < 5; i++) s += chip(r, ex + (r() - 0.5) * 22, y + r() * D, 3 + r() * 4, mixc(side, top, r()));
        }
        for (let i = 0; i < 2; i++) s += moss(r, 30 + r() * (len - 30), y + D * (0.2 + r() * 0.6), 1.1);
        return svg(W, Hh, s, 1.8);
      },
    },
    rnWellRuin: {
      cat: 'outdoor', label: tr('Verfallener Brunnen'), h: 10, tags: 'brunnen verfallen ruine well ruin',
      make: (v, B) => {
        const r = mulberry(v + 131);
        const [top, , side] = tones(B);
        const c = 64;
        let s = `<circle cx="${c}" cy="${c}" r="44" fill="${mixc(side, '#000000', 0.3)}" ${O}/><circle cx="${c}" cy="${c}" r="27" fill="#14110d" ${T}/><circle cx="${c + 3}" cy="${c + 4}" r="16" fill="${B.water[0]}" opacity=".55"/>`;
        const miss = Math.floor(r() * 12);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283;
          if (i === miss || i === (miss + 1) % 12) continue;
          const x = c + Math.cos(a) * 36;
          const y = c + Math.sin(a) * 36;
          s += `<rect x="${f1(x - 10)}" y="${f1(y - 7.5)}" width="20" height="15" rx="2.5" fill="${mixc(side, top, 0.4 + r() * 0.55)}" stroke="${INK}" stroke-width="1.6" transform="rotate(${f1((a * 180) / Math.PI + 90 + (r() - 0.5) * 10)} ${f1(x)} ${f1(y)})"/>`;
        }
        // herausgefallene Steine und der morsche Querbalken
        const am = ((miss + 0.5) / 12) * 6.283;
        for (let i = 0; i < 3; i++) {
          const x = c + Math.cos(am) * (52 + r() * 8) + (r() - 0.5) * 16;
          const y = c + Math.sin(am) * (52 + r() * 8) + (r() - 0.5) * 16;
          s += `<rect x="${f1(x - 9)}" y="${f1(y - 6)}" width="18" height="13" rx="2.5" fill="${mixc(side, top, r())}" stroke="${INK}" stroke-width="1.6" transform="rotate(${f1(r() * 90)} ${f1(x)} ${f1(y)})"/>`;
        }
        s += `<g transform="rotate(${f1(20 + r() * 40)} ${c} ${c})"><rect x="${c - 52}" y="${c - 5}" width="64" height="10" rx="2" fill="#6b5638" ${T}/><rect x="${c + 18}" y="${c - 3}" width="30" height="9" rx="2" fill="#5a4633" ${T} transform="rotate(14 ${c + 30} ${c})"/></g>`;
        return svg(128, 128, s + moss(r, 30, 40, 1) + moss(r, 90, 92, 0.9), 2);
      },
    },
    rnBarricade: {
      cat: 'outdoor', label: tr('Schuttbarrikade'), h: 14, tags: 'barrikade schutt steine bretter barricade rubble',
      make: (v, B) => {
        const r = mulberry(v + 137);
        const [top, , side] = tones(B);
        let s = '';
        // angespitzte Pfähle nach vorn (Feindseite unten im Bild)
        for (let i = 0; i < 5; i++) {
          const x = 24 + i * 26 + (r() - 0.5) * 8;
          s += `<path d="M${f1(x)} 34 L${f1(x + (r() - 0.5) * 10)} 70" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M${f1(x)} 34 L${f1(x + (r() - 0.5) * 10)} 70" stroke="${WD.mid}" stroke-width="3.4" stroke-linecap="round"/>`;
        }
        for (let i = 0; i < 22; i++) {
          const x = 14 + r() * 132;
          const y = 14 + r() * 26;
          const w = 12 + r() * 16;
          s += `<rect x="${f1(x - w / 2)}" y="${f1(y - 6)}" width="${f1(w)}" height="${f1(10 + r() * 6)}" rx="2.5" fill="${mixc(side, top, 0.3 + r() * 0.65)}" stroke="${INK}" stroke-width="1.6" transform="rotate(${f1((r() - 0.5) * 50)} ${f1(x)} ${f1(y)})"/>`;
        }
        s += `<rect x="20" y="22" width="90" height="10" rx="2" fill="${WD.top}" ${T} transform="rotate(-6 65 27)"/><rect x="70" y="10" width="80" height="9" rx="2" fill="${WD.dark}" ${T} transform="rotate(8 110 15)"/>`;
        return svg(160, 78, s, 1.8);
      },
    },
    rnLookout: {
      cat: 'outdoor', label: tr('Ausguck auf der Mauer'), h: 34, tags: 'ausguck wache plattform leiter lookout platform ladder',
      make: () => {
        let planks = '';
        for (let i = 0; i < 6; i++) planks += `<rect x="${8 + i * 12.5}" y="8" width="11.5" height="70" rx="1.5" fill="${[WD.top, WD.mid, '#8a7049'][i % 3]}" ${T}/>`;
        let rungs = '';
        for (let y = 86; y < 150; y += 12) rungs += `<path d="M34 ${y} H54" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M34 ${y} H54" stroke="${WD.pale}" stroke-width="2" stroke-linecap="round"/>`;
        return svg(96, 160, `<path d="M32 76 V154 M56 76 V154" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M32 76 V154 M56 76 V154" stroke="${WD.mid}" stroke-width="3.2" stroke-linecap="round"/>${rungs}${planks}<rect x="6" y="6" width="80" height="74" rx="2" fill="none" ${O}/><path d="M6 12 H86" stroke="${WD.dark}" stroke-width="4"/><rect x="62" y="16" width="16" height="16" rx="3" fill="#4a4944" ${T}/><rect x="65" y="19" width="10" height="10" rx="2" fill="#f2c24a"/><rect x="14" y="54" width="34" height="18" rx="5" fill="#6d7d52" ${T}/>`, 1.6);
      },
    },
    rnNest: {
      cat: 'outdoor', label: tr('Tierlager'), h: 3, tags: 'lager nest tier bau lair nest beast',
      make: (v) => {
        const r = mulberry(v + 151);
        let straw = '';
        for (let i = 0; i < 70; i++) {
          const a = r() * 6.283;
          const d = 30 + r() * 22;
          const x = 70 + Math.cos(a) * d * 1.1;
          const y = 54 + Math.sin(a) * d * 0.78;
          const t = a + 1.5708 + (r() - 0.5) * 0.6;
          const l = 8 + r() * 10;
          straw += `<path d="M${f1(x)} ${f1(y)} l${f1(Math.cos(t) * l)} ${f1(Math.sin(t) * l)}" stroke="${['#a08440', '#8a7038', '#b59a58', '#6f5a30'][i % 4]}" stroke-width="2" stroke-linecap="round"/>`;
        }
        let bits = '';
        for (let i = 0; i < 5; i++) {
          const x = 46 + r() * 50;
          const y = 38 + r() * 34;
          const a = r() * 180;
          bits += `<g transform="rotate(${f1(a)} ${f1(x)} ${f1(y)})"><path d="M${f1(x - 9)} ${f1(y)} H${f1(x + 9)}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M${f1(x - 9)} ${f1(y)} H${f1(x + 9)}" stroke="#e2dcc4" stroke-width="2.8" stroke-linecap="round"/></g>`;
        }
        for (let i = 0; i < 4; i++) bits += `<path d="${blob(v + i, 50 + r() * 40, 40 + r() * 30, 5, 3.5, 6, 0.5)}" fill="#7a746a" opacity=".8"/>`;
        return svgF(140, 108, `<path d="${blob(v, 70, 54, 64, 48, 12, 0.2)}" fill="#6f5a30" opacity=".45"/><path d="${blob(v + 1, 70, 54, 44, 32, 10, 0.25)}" fill="#8a7448" opacity=".75"/>${straw}${bits}`, 2);
      },
    },
    rnWeeds: {
      cat: 'nature', label: tr('Unkraut'), h: 3, tags: 'unkraut gras büschel weeds grass tuft',
      make: (v, B) => {
        const r = mulberry(v + 163);
        const pal = greens(B);
        let s = '';
        for (let k = 0; k < 3; k++) s += tuft(r, 18 + r() * 34, 26 + r() * 22, 1.6 + r() * 0.6, pal);
        if (B.tree !== 'palm' && v % 3 === 0) s += leaves(r, 40, 30, 10, 7, pal);
        if (v % 4 === 1) for (let i = 0; i < 5; i++) s += `<circle cx="${f1(16 + r() * 40)}" cy="${f1(12 + r() * 30)}" r="1.8" fill="${['#e8e4cf', '#d9c26a', '#b9a6c9'][i % 3]}"/>`;
        return svgF(72, 60, s, 1.4);
      },
    },
  };
}

