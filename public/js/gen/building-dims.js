// Kartenbauer, Generator „building“: Maße von Gegenständen, deren Größe von der Variante abhängt. Gemeinsam für den
// Generator (building*.js) und die Zeichnungen (assets-building.js); reine Rechnung.

/** Theke „counter“: 2 + v % 6 Felder lang, ein Feld tief. */
export const counterDims = (v) => [(2 + (v % 6)) * 70 - 4, 66];
/** Dach eines Nachbarhauses „roofBlock“: Breite 3 + v % 6, Tiefe 3 + ⌊v / 6⌋ % 6 Felder, Dachart ⌊v / 36⌋ % 4. */
export const roofDims = (v) => [(3 + (v % 6)) * 70, (3 + (Math.floor(v / 6) % 6)) * 70];
/** Variante eines Nachbardachs aus Breite und Tiefe (Felder, je 3…8) und Dachart (0…3). */
export const roofV = (w, h, style) => Math.max(0, Math.min(5, w - 3)) + Math.max(0, Math.min(5, h - 3)) * 6 + (style % 4) * 36;
