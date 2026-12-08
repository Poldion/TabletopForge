// Kartenbauer: Größen der Burg- und Turmteile, die von der Variante abhängen – gemeinsam für die Zeichnungen
// (assets-castle.js) und die Generatoren „castle“ und „tower“, damit beide dieselben Maße kennen.
const C = 70;

/** Gerade Steintreppe: Länge in Feldern je Variante (v % 3), v % 6 ≥ 3 = von oben gesehen (abwärts). */
export const FLIGHT_LEN = [3, 4, 6];
export const flightV = (len, down = false) => Math.max(0, FLIGHT_LEN.indexOf(len)) + (down ? 3 : 0);

/**
 * Dachfläche über einem Gebäude (nicht begehbar): v = ROOF_SIZED + Stoff · 10000 + Breite · 100 + Tiefe (Felder). Stoff
 * 0 Ziegel, 1 Schiefer, 2 Blei (flach mit Wasserrinne), 3 Stroh. Der First läuft längs der längeren Seite. Eine
 * Zufallsvariante (kleiner als ROOF_SIZED, etwa aus der Palette) ist ein Dach von 4 × 6 Feldern im Stoff v % 4.
 */
export const ROOF_SIZED = 1e6;
export const roofV = (wq, hq, mat = 0) => ROOF_SIZED + (((mat | 0) % 4) + 4) % 4 * 10000 + Math.max(2, Math.min(40, Math.round(wq))) * 100 + Math.max(2, Math.min(40, Math.round(hq)));
export function roofDims(v) {
  const n = Math.abs(Math.round(Number(v) || 0));
  if (n < ROOF_SIZED) return { w: 4, h: 6, mat: n % 4 };
  const k = n - ROOF_SIZED;
  const fit = (q, d) => (q >= 2 && q <= 40 ? q : d);
  return { w: fit(Math.floor(k / 100) % 100, 4), h: fit(k % 100, 6), mat: Math.floor(k / 10000) % 4 };
}
/** Andere Variante eines Dachs: Größe bleibt, der Stoff wechselt (rnd: Zufallszahl ≥ 0). */
export function roofVary(v, rnd) {
  const d = roofDims(v);
  return roofV(d.w, d.h, d.mat + 1 + (Math.abs(rnd | 0) % 3));
}

/**
 * Wehrgangpflaster auf einer schrägen oder gebogenen Mauer: v = ROOF_SIZED + Länge · 1000 + Breite (je in 7 px). Eine
 * Zufallsvariante ist ein Stück von 2 × 1 Feldern.
 */
export const walkwayV = (len, wid) => ROOF_SIZED + Math.max(4, Math.min(999, Math.round(len / 7))) * 1000 + Math.max(4, Math.min(999, Math.round(wid / 7)));
export function walkwayDims(v) {
  const n = Math.abs(Math.round(Number(v) || 0));
  if (n < ROOF_SIZED) return { w: 2 * C, h: C };
  const k = n - ROOF_SIZED;
  return { w: Math.max(28, Math.floor(k / 1000) * 7), h: Math.max(28, (k % 1000) * 7) };
}

/** Größe eines Burgteils in px bei s = 1 (null: feste Größe aus der Zeichnung). */
export function castleSize(t, v = 0) {
  if (t === 'walkway') {
    const d = walkwayDims(v);
    return [d.w, d.h];
  }
  if (t === 'stoneFlight') return [C, FLIGHT_LEN[(v | 0) % 3] * C];
  if (t === 'roofPlane') {
    const d = roofDims(v);
    return [d.w * C, d.h * C];
  }
  return null;
}
