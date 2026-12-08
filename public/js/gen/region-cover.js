// Regionalkarte: Bodenbedeckung – Wald, wo niemand ackert (Hänge, nasse und arme Böden, zwischen den Siedlungs-
// gruppen, nicht im Rodungsring der Orte), Sumpf nur auf flachem nassem Grund, Wüste im Trockenen über Steppe,
// Tundra im Kalten; dazu Farbzonen (Fels, Schnee, Hochland, Steppe, Sand, Marsch) und Äcker um die Orte.
import { marchingSquares, simplify, polyArea, chamfer } from '../mb-geom.js';
import { clamp, sstep, fbm } from './region-util.js';
import { MOUNT_H, HILL_H } from './region-people.js';

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];

/** Rodungsring um einen Ort in km (Dorf 1–2 km Feldflur, Markt 3–6, Stadt bis 15). */
export const CLEAR_KM = { village: 1.6, market: 4, town: 6, city: 11, castle: 1, monastery: 1.4 };
const CLEAR_MIN = { village: 50, market: 80, town: 110, city: 150, castle: 40, monastery: 45 };

function blur3(F, gw, gh, passes = 1) {
  let a = F;
  for (let p = 0; p < passes; p++) {
    const b = new Float32Array(a.length);
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        let s = 0;
        let m = 0;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const ni = i + di;
            const nj = j + dj;
            if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
            const w = di || dj ? 1 : 2;
            s += a[nj * gw + ni] * w;
            m += w;
          }
        }
        b[j * gw + i] = s / m;
      }
    }
    a = b;
  }
  return a;
}

/** Zusammenhängende Flächen einer Maske (8er-Nachbarschaft): [[Zellen …] …]. */
export function components(mask, gw, gh, min = 1) {
  const seen = new Uint8Array(mask.length);
  const out = [];
  for (let c0 = 0; c0 < mask.length; c0++) {
    if (!mask[c0] || seen[c0]) continue;
    const cells = [];
    const st = [c0];
    seen[c0] = 1;
    while (st.length) {
      const c = st.pop();
      cells.push(c);
      const i = c % gw;
      const j = (c - i) / gw;
      for (let k = 0; k < 8; k++) {
        const ni = i + DX[k];
        const nj = j + DY[k];
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        const nc = nj * gw + ni;
        if (mask[nc] && !seen[nc]) (seen[nc] = 1), st.push(nc);
      }
    }
    if (cells.length >= min) out.push(cells);
  }
  return out;
}

/** Umriss einer Zellmenge als geglättetes Vieleck in Kartenpixeln (größte Kontur). */
export function cellsPoly(cells, gw, gh, G, smooth = 2, tol = 2.5) {
  let i0 = Infinity;
  let j0 = Infinity;
  let i1 = -Infinity;
  let j1 = -Infinity;
  for (const c of cells) {
    const i = c % gw;
    const j = (c - i) / gw;
    i0 = Math.min(i0, i);
    j0 = Math.min(j0, j);
    i1 = Math.max(i1, i);
    j1 = Math.max(j1, j);
  }
  const bw = i1 - i0 + 5;
  const bh = j1 - j0 + 5;
  const F = new Float32Array(bw * bh);
  for (const c of cells) {
    const i = c % gw;
    const j = (c - i) / gw;
    F[(j - j0 + 2) * bw + (i - i0 + 2)] = 1;
  }
  const Fb = new Float32Array(F);
  for (let j = 1; j < bh - 1; j++) for (let i = 1; i < bw - 1; i++) Fb[j * bw + i] = (F[j * bw + i] * 4 + F[j * bw + i - 1] + F[j * bw + i + 1] + F[(j - 1) * bw + i] + F[(j + 1) * bw + i]) / 8;
  const loops = marchingSquares(Fb, bw, bh, 0.42).sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)));
  if (!loops.length) return null;
  let pts = loops[0].map(([x, y]) => [(x + i0 - 2 + 0.5) * G, (y + j0 - 2 + 0.5) * G]);
  for (let k = 0; k < smooth; k++) {
    const q = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = q;
  }
  pts = simplify(pts, tol).map((p) => [Math.round(p[0]), Math.round(p[1])]);
  return pts.length >= 4 ? pts : null;
}

/**
 * Bodenbedeckung je Rasterzelle. Liefert { forest (0 nein, 1 Laub, 2 Nadel), swamp, desert, tundra, steppe, snow,
 * mountain, hill } als Uint8Array-Masken.
 */
export function landCover(L, people, places, cfg, P) {
  const { gw, gh, n, G, h, sea, lake, slope, wet, temp, X, Y } = L;
  const land = (c) => !sea[c] && lake[c] < 0;
  const pxKm = cfg.pxPerMile / 1.609;
  // Rodungsringe
  const clear = new Uint8Array(n);
  for (const t of places) {
    const kind = t.rank || t.kind;
    // Elfenstädte liegen im Wald: kaum Rodung
    const R = t.culture === 'elf' ? 70 : Math.max(CLEAR_MIN[kind] ?? 40, (CLEAR_KM[kind] ?? 1) * pxKm) * (cfg.density === 'wild' ? 0.6 : 1);
    const ri = Math.ceil(R / G) + 1;
    const ci = t.c % gw;
    const cj = Math.floor(t.c / gw);
    for (let dj = -ri; dj <= ri; dj++) {
      for (let di = -ri; di <= ri; di++) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        if (Math.hypot(di, dj) * G <= R) clear[nj * gw + ni] = 1;
      }
    }
  }
  const mountain = new Uint8Array(n);
  const hill = new Uint8Array(n);
  const snow = new Uint8Array(n);
  const swamp = new Uint8Array(n);
  const desert = new Uint8Array(n);
  const tundra = new Uint8Array(n);
  const steppe = new Uint8Array(n);
  const cold = cfg.climate === 'cold';
  const dry = cfg.climate === 'dry';
  const wetC = cfg.climate === 'wet';
  const dL = people.dLk;
  for (let c = 0; c < n; c++) {
    if (!land(c)) continue;
    // Berge nur im Gebirge (oder sehr hoch), sonst bleibt es Hügelland
    if (h[c] > MOUNT_H && (L.rangeMask[c] > 0.22 || h[c] > 0.5)) mountain[c] = 1;
    else if (h[c] > HILL_H) hill[c] = 1;
    if (h[c] > (cold ? 0.46 : 0.6) || temp[c] < 0.06) snow[c] = 1;
    if (!mountain[c] && temp[c] < 0.2) tundra[c] = 1;
    if (!mountain[c] && !dry && slope[c] < 0.0045 && h[c] < 0.15 && (wet[c] > (wetC ? 0.85 : 1.0) || (dL[c] <= 2 && wet[c] > 0.65) || (people.riverCell[c] >= 2 && wet[c] > 0.75))) swamp[c] = 1;
    if (dry && wet[c] < 0.34 && temp[c] > 0.42 && h[c] < MOUNT_H) desert[c] = 1;
    if (!desert[c] && wet[c] < (dry ? 0.55 : cfg.climate === 'temperate' ? 0.2 : 0.26)) steppe[c] = 1;
  }
  // Sumpf nur in Flecken, nicht als dünne Säume
  const sw = blur3(Float32Array.from(swamp), gw, gh, 1);
  for (let c = 0; c < n; c++) swamp[c] = sw[c] > 0.5 && land(c) && !clear[c] ? 1 : 0;
  for (const cells of components(swamp, gw, gh)) if (cells.length < 6) for (const c of cells) swamp[c] = 0;
  const ds = blur3(Float32Array.from(desert), gw, gh, 2);
  for (let c = 0; c < n; c++) desert[c] = ds[c] > 0.5 && land(c) ? 1 : 0;
  for (const cells of components(desert, gw, gh)) if (cells.length < 10) for (const c of cells) desert[c] = 0;

  // Wald: Eignung (Hang, Höhe, Feuchte, großräumige Verteilung), Anteil nach Siedlungsdichte und Wildheit
  const big = fbm(P.int(1e9), 3);
  const mid = fbm(P.int(1e9), 3);
  const pot = new Float32Array(n).fill(-9);
  const elig = [];
  for (let c = 0; c < n; c++) {
    if (!land(c) || clear[c] || swamp[c] || desert[c] || snow[c]) continue;
    if (h[c] > MOUNT_H + 0.07) continue; // über der Baumgrenze
    if (temp[c] < 0.12) continue;
    const x = X(c % gw);
    const y = Y(Math.floor(c / gw));
    let v = big(x / 1300, y / 1300) * 1.6 + mid(x / 420, y / 420) * 0.7;
    v += sstep(0.004, 0.022, slope[c]) * 0.55 + (h[c] > 0.22 ? 0.25 : 0);
    v += wet[c] < 0.22 ? -0.9 : wet[c] < 0.35 ? -0.35 : wet[c] > 0.9 ? 0.2 : 0;
    // Abstand zu Orten: weiter weg eher Wald (zwischen den Siedlungsgruppen)
    pot[c] = v;
    elig.push(c);
  }
  // Abstand zum nächsten Ort (Zellen) einrechnen
  const seed = new Uint8Array(n).fill(1);
  for (const t of places) seed[t.c] = 0;
  const dT = chamfer(seed, gw, gh);
  for (const c of elig) pot[c] += sstep(3, 22, dT[c]) * 0.7;
  // rings um eine Elfenstadt alter Wald
  for (const t of places.filter((q) => q.culture === 'elf')) {
    for (const c of elig) {
      const d = Math.hypot((c % gw) - (t.c % gw), Math.floor(c / gw) - Math.floor(t.c / gw));
      if (d < 16) pot[c] += 2.5 * (1 - d / 16);
    }
  }
  let share = { settled: 0.2, frontier: 0.45, wild: 0.66 }[cfg.density] ?? 0.3;
  share += (cfg.wildness - 0.5) * 0.3;
  share *= dry ? 0.55 : wetC ? 1.15 : cold ? 1.1 : 1;
  share = clamp(share, 0.05, 0.85);
  const vals = elig.map((c) => pot[c]).sort((a, b) => a - b);
  const thr = vals.length ? vals[Math.floor(clamp(1 - share, 0, 0.999) * vals.length)] : 0;
  const fm = new Float32Array(n);
  for (const c of elig) fm[c] = pot[c] > thr ? 1 : 0;
  const fb = blur3(fm, gw, gh, 2);
  const forest = new Uint8Array(n);
  const coniN = fbm(P.int(1e9), 2);
  for (let c = 0; c < n; c++) {
    if (fb[c] <= 0.5 || !land(c) || clear[c] || swamp[c] || desert[c] || h[c] > MOUNT_H + 0.07) continue;
    const x = X(c % gw);
    const y = Y(Math.floor(c / gw));
    const conifer = temp[c] + coniN(x / 900, y / 900) * 0.12 < (cold ? 0.42 : 0.33) || h[c] > 0.3;
    forest[c] = conifer ? 2 : 1;
  }
  for (const cells of components(forest, gw, gh)) if (cells.length < 5) for (const c of cells) forest[c] = 0;
  return { forest, swamp, desert, tundra, steppe, snow, mountain, hill, clear };
}

/** Farbzonen als Bodenflächen (grounds) – Vielecke mit Bodenart g. */
export function groundZones(L, cov, cfg) {
  const { gw, gh, n, G, h, sea, lake } = L;
  const out = [];
  const add = (mask, g, min = 8, smooth = 1) => {
    const F = blur3(Float32Array.from(mask), gw, gh, smooth);
    const m = new Uint8Array(n);
    for (let c = 0; c < n; c++) m[c] = F[c] > 0.45 && !sea[c] && lake[c] < 0 ? 1 : 0;
    for (const cells of components(m, gw, gh, min)) {
      const pts = cellsPoly(cells, gw, gh, G, 2, 4);
      if (pts) out.push({ k: 'poly', g, pts });
    }
  };
  const rock = Uint8Array.from(cov.mountain, (v, c) => (v && h[c] > MOUNT_H + 0.04 ? 1 : 0));
  add(cov.hill.map((v, c) => (v && h[c] > HILL_H + 0.04) || cov.mountain[c]), 'gravel', 10, 2);
  add(rock, 'ash', 6, 1);
  add(cov.steppe, 'leaves', 14, 2);
  add(cov.desert, 'ruin', 10, 2);
  add(cov.swamp, 'mud', 6, 1);
  add(cov.snow.map((v, c) => v || (cfg.climate === 'cold' && cov.tundra[c])), 'snow', 4, 1);
  // bemalt: Ödnis (Tundra ohne Schnee) ocker wie die Wüste
  if (cfg.ill && cfg.climate !== 'cold') add(cov.tundra.map((v, c) => v && !cov.snow[c] && !cov.mountain[c]), 'ruin', 10, 2);
  return out;
}
