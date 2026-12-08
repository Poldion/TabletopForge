// Kartenbauer, Generator „town“: Maße von Gegenständen, deren Größe von der Variante abhängt. Gemeinsam für den
// Generator (town*.js) und die Zeichnungen (assets-town.js); reine Rechnung.

/** Dachdeckungen der Stadthäuser: 0 Ziegel rot, 1 Ziegel braun, 2 Stroh, 3 Schiefer, 4 Schindeln. */
export const ROOF_STYLES = 5;
/**
 * Dachformen: 0 Satteldach, First längs der Bildbreite; 1 Satteldach, First längs der Bildhöhe; 2 Walmdach (First
 * längs der längeren Seite, quadratisch: Zeltdach); 3 Pultdach (fällt zur Bildunterkante ab).
 */
export const ROOF_FORMS = 4;

/** Variante eines Stadtdachs aus Breite und Tiefe (Felder, in halben Feldern, je 2…26), Deckung, Form und Muster. */
export function townRoofV(w, d, style = 0, form = 0, seed = 0) {
  const a = Math.max(4, Math.min(52, Math.round(w * 2))) - 4;
  const b = Math.max(4, Math.min(52, Math.round(d * 2))) - 4;
  return a + 49 * b + 2401 * (((style % ROOF_STYLES) + ROOF_STYLES) % ROOF_STYLES) + 12005 * (((form % ROOF_FORMS) + ROOF_FORMS) % ROOF_FORMS) + 48020 * (Math.abs(Math.round(seed)) % 20);
}

/** Bestandteile einer Dachvariante: { w, d (Felder), style, form, seed }. */
export function townRoofParts(v) {
  const q = Math.max(0, Math.floor(v || 0));
  return { w: ((q % 49) + 4) / 2, d: ((Math.floor(q / 49) % 49) + 4) / 2, style: Math.floor(q / 2401) % ROOF_STYLES, form: Math.floor(q / 12005) % ROOF_FORMS, seed: Math.floor(q / 48020) % 20 };
}

/** Zeichengröße eines Stadtdachs (px). */
export const townRoofDims = (v) => {
  const p = townRoofParts(v);
  return [p.w * 70, p.d * 70];
};

/** Länge in Feldern (2…8) aus der Variante von Brett, Gerüst und Wäscheleine (0…6; 0…4 wie früher 2…6). */
export const spanLen = (v) => 2 + (Math.max(0, Math.floor(v || 0)) % 7);
/** Brett über eine Lücke zwischen Dächern: ein halbes Feld breit, 2…8 Felder lang (Bildhöhe). */
export const plankDims = (v) => [36, spanLen(v) * 70];
/** Gerüst an einer Hauswand: 2…8 Felder lang, ein Feld tief. */
export const scaffoldDims = (v) => [spanLen(v) * 70, 70];
/** Wäscheleine quer über eine Gasse: 2…8 Felder lang, ein halbes Feld breit. */
export const lineDims = (v) => [spanLen(v) * 70, 40];

/** Fläche, die auf der Dachebene tiefer liegt (Gassen, Höfe): Breite und Höhe in Feldern je 1…24. */
export const shadeV = (w, h) => (Math.max(1, Math.min(24, w)) - 1) + (Math.max(1, Math.min(24, h)) - 1) * 24;
export const shadeDims = (v) => {
  const q = Math.max(0, Math.floor(v || 0));
  return [((q % 24) + 1) * 70, ((Math.floor(q / 24) % 24) + 1) * 70];
};

/** Menschenmenge: Variante gerade = 2 × 2 Felder, ungerade = 3 × 3 Felder. */
export const crowdDims = (v) => (Math.max(0, Math.floor(v || 0)) % 2 ? [210, 210] : [140, 140]);
