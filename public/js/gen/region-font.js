// Schrift der Spruchbänder im Stil „Bemalt“: IM FELL English SC von Igino Marini (SIL Open Font License 1.1, Lizenztext
// in public/fonts/OFL.txt). Die Datei liegt im Repo und wird vom eigenen Server geladen (Heimnetz und Kiosk ohne
// Internet). Sie bleibt unverändert (kein Teilsatz), weil der Schriftname reserviert ist.
// Kleinbuchstaben sind in dieser Schrift Kapitälchen; Umlaute und ß sind enthalten (das große ẞ nicht).

export const BANNER_FONT_FAMILY = 'IM Fell English SC';
export const BANNER_FONT_URL = new URL('../../fonts/IMFeENsc28P.ttf', import.meta.url).href;
/** Tinte der Bandschrift (dunkles Braun). */
export const BANNER_INK = '#2b2516';

/** Schriftangabe für Canvas: ohne geladene Schrift springt Georgia bzw. eine andere Serifenschrift ein. */
export const bannerFont = (px) => `${Math.round(px)}px '${BANNER_FONT_FAMILY}', Georgia, 'Times New Roman', serif`;

let loading = null;
let ready = false;

/**
 * Schrift einmal je Seite laden (FontFace-API, auch in WebKit/cog). Liefert true, sobald sie bereitsteht; ohne Browser
 * oder bei einem Fehler false (dann bleibt die Ersatzschrift).
 */
export function loadBannerFont() {
  if (loading) return loading;
  const doc = typeof document !== 'undefined' ? document : null;
  if (!doc?.fonts || typeof FontFace === 'undefined') return (loading = Promise.resolve(false));
  const face = new FontFace(BANNER_FONT_FAMILY, `url(${BANNER_FONT_URL}) format('truetype')`, { display: 'block' });
  loading = face.load().then(
    (f) => {
      doc.fonts.add(f);
      ready = true;
      return true;
    },
    () => false,
  );
  return loading;
}

/** Steht die Schrift schon bereit (dann zeichnet ein Canvas sie sofort)? */
export const bannerFontReady = () => ready;
