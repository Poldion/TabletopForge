// Kartenbauer, Generator „ruin“: gemeinsame Verschlüsselung der Varianten (v) für Gegenstände mit veränderlicher
// Länge (Mauerstücke). Wird von gen/ruin.js (Platzieren) und gen/assets-ruin.js (Zeichnen) gleichermaßen benutzt.

/** Mauerstärken in px (Index th): Dorfhaus, Tempel/Kloster, Ringmauer, Bergfried. */
export const WALL_TH = [28, 38, 50, 64];
/** Längeneinheit der Mauerstücke: ein Viertelfeld. */
export const WALL_UNIT = 17.5;
const NLEN = 80;

/**
 * Variante eines Mauerstücks: Länge (px, gerundet auf WALL_UNIT, höchstens 80 Einheiten), Enden (Bit 0 links und
 * Bit 1 rechts ausgebrochen), Stärke (Index in WALL_TH), Efeu (0 kein, 1 etwas, 2 viel), Zufallswert.
 */
export function wallV({ len, ends = 0, th = 1, ivy = 0, seed = 0 }) {
  const u = Math.max(1, Math.min(NLEN, Math.round(len / WALL_UNIT)));
  return u - 1 + NLEN * ((ends & 3) + 4 * ((th & 3) + 4 * (Math.max(0, Math.min(2, ivy)) + 3 * (Math.abs(seed | 0) % 64))));
}

/** Gegenstück zu wallV. */
export function wallSpec(v) {
  v = Math.max(0, v | 0);
  const u = (v % NLEN) + 1;
  let k = Math.floor(v / NLEN);
  const ends = k % 4;
  k = Math.floor(k / 4);
  const th = k % 4;
  k = Math.floor(k / 4);
  const ivy = k % 3;
  const seed = Math.floor(k / 3);
  return { len: u * WALL_UNIT, ends, th, thick: WALL_TH[th], ivy, seed };
}

/** Rundturm-Ruine: Halbmesser (px, in Schritten von 17,5), Breite der Bresche (0 … 3), Zufallswert. */
export function ringV({ r, gap = 1, seed = 0 }) {
  const u = Math.max(4, Math.min(20, Math.round(r / WALL_UNIT)));
  return u - 4 + 17 * ((gap & 3) + 4 * (Math.abs(seed | 0) % 200));
}
export function ringSpec(v) {
  v = Math.max(0, v | 0);
  const r = ((v % 17) + 4) * WALL_UNIT;
  const k = Math.floor(v / 17);
  return { r, gap: k % 4, seed: Math.floor(k / 4) };
}
