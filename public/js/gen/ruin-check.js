// Kartenbauer, Generator „ruin“: Prüfung der Spielbarkeit auf einem groben Raster (ein Feld je Zelle).
// - Zugänge: vom Mittelpunkt der Anlage aus erreichbare Kartenränder (stehende Mauern, Wasser und Löcher sperren);
//   gefordert sind mindestens zwei Seiten.
// - Deckung: Anteil der begehbaren Felder mit Deckung (Mauerrest, Schutt, Busch, Baum, Fels …) in höchstens drei Feldern
//   Entfernung; Ziel 85 %.
// - Freifläche: Anteil der Felder ohne Hindernis und ohne Gegenstand (Richtwert 40–65 %).
import { CELL } from '../mb-geom.js';

const COVER = ['wall', 'low', 'stub', 'rubble', 'veg', 'tree', 'prop', 'debris', 'mound'];
const SOLID = ['wall', 'water', 'hole'];

export function checkSite(site) {
  const { cols, rows, occ } = site;
  const n = cols * rows;
  const solid = new Uint8Array(n);
  const cover = new Uint8Array(n);
  const busy = new Uint8Array(n);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * CELL;
      const y = (j + 0.5) * CELL;
      const k = j * cols + i;
      solid[k] = occ.hit(x, y, 22, SOLID) ? 1 : 0;
      cover[k] = occ.hit(x, y, 38, COVER) ? 1 : 0;
      busy[k] = solid[k] || occ.hit(x, y, 26, [...COVER, 'stairs', 'ritual']) ? 1 : 0;
    }
  }
  // Abstand zur nächsten Deckung (Schritte in acht Richtungen)
  const dist = new Int16Array(n).fill(999);
  const q = [];
  for (let k = 0; k < n; k++) if (cover[k]) (dist[k] = 0, q.push(k));
  for (let h = 0; h < q.length; h++) {
    const k = q[h];
    const i = k % cols;
    const j = (k - i) / cols;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
        const kk = jj * cols + ii;
        if (dist[kk] > dist[k] + 1) (dist[kk] = dist[k] + 1, q.push(kk));
      }
    }
  }
  let walk = 0;
  let covered = 0;
  let open = 0;
  const far = [];
  for (let k = 0; k < n; k++) {
    if (solid[k]) continue;
    walk++;
    if (dist[k] <= 3) covered++;
    else far.push([(k % cols) + 0.5, Math.floor(k / cols) + 0.5, dist[k]]);
    if (!busy[k]) open++;
  }
  // Zugänge: Flutfüllung vom Mittelpunkt
  const c = site.center || [cols / 2, rows / 2];
  let start = -1;
  let best = 1e9;
  for (let k = 0; k < n; k++) {
    if (solid[k]) continue;
    const d = Math.hypot((k % cols) + 0.5 - c[0], Math.floor(k / cols) + 0.5 - c[1]);
    if (d < best) (best = d, start = k);
  }
  const seen = new Uint8Array(n);
  const sides = new Set();
  let edgeCells = 0;
  if (start >= 0) {
    const st = [start];
    seen[start] = 1;
    while (st.length) {
      const k = st.pop();
      const i = k % cols;
      const j = (k - i) / cols;
      if (i === 0) sides.add('w');
      if (j === 0) sides.add('n');
      if (i === cols - 1) sides.add('e');
      if (j === rows - 1) sides.add('s');
      if (i === 0 || j === 0 || i === cols - 1 || j === rows - 1) edgeCells++;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
        const kk = jj * cols + ii;
        if (seen[kk] || solid[kk]) continue;
        seen[kk] = 1;
        st.push(kk);
      }
    }
  }
  const coverShare = walk ? covered / walk : 0;
  const openShare = open / n;
  const ok = sides.size >= 2 && coverShare >= 0.85;
  return {
    ok,
    score: (sides.size >= 2 ? 2 : 0) + coverShare + (openShare > 0.3 && openShare < 0.75 ? 0.3 : 0),
    approaches: sides.size,
    edgeCells,
    coverShare,
    openShare,
    far,
    solid,
    seen,
  };
}

/** Freie Stellen ohne Deckung als Kandidaten zum Nachrüsten: weit entfernte zuerst, mit Abstand zueinander. */
export function coverGaps(check, minGap = 4) {
  const out = [];
  for (const p of [...check.far].sort((a, b) => b[2] - a[2])) {
    if (out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < minGap)) continue;
    out.push(p);
  }
  return out;
}
