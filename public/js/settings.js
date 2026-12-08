// Spieltisch-Maße (früher eigene Seite „TV-Kalibrierung“): Auflösung, Bildformat, Größe, Feinkorrektur und Drehung des
// liegenden TVs – Standard für alle Tische ohne eigene Monitordaten. Baustein für Einstellungen › Anzeigen & Geräte
// (settings-sections.js); das Formular ist dasselbe wie für die Monitordaten eines Geräts (calibration-form.js).
import { h, api, toast } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { techAccess, lockedNotice } from './tech-access.js';
import { calibrationForm } from './calibration-form.js';

/**
 * Formular „Spieltisch-Maße“ samt Nachmessen. Rechte: ändern nur Admins (der Server prüft es ebenso); Spielleitungen
 * sehen die Werte gesperrt, das Testmuster öffnen dürfen alle. Den Hinweis auf den offenen Betrieb zeigt der Bereich.
 */
export async function calibrationSection() {
  const [settings, access] = await Promise.all([api('GET', '/api/settings'), techAccess()]);
  const { el } = calibrationForm({
    table: settings.table,
    base: settings.table,
    title: tr('Hardware des Spieltisches'),
    intro: tr('Diese Werte bestimmen, wie groß ein Rasterfeld physisch auf dem Spieltisch dargestellt wird. Sie gelten für alle Kampagnen und alle Anzeigen ohne eigene Monitordaten.'),
    // Testmuster in diesem Browser (z.B. dem am Spieltisch) – Kiosks zeigen es über ihren Eintrag in der Geräteliste
    head: h('a.btn.small', { href: '/table.html?calibrate=1', target: '_blank', title: tr('Testmuster in diesem Browser öffnen (neuer Tab)') }, icon('external'), tr(' Testmuster auf dem Spieltisch öffnen')),
    locked: !access.admin,
    onSave: async (table) => {
      const saved = await api('PUT', '/api/settings', { table });
      toast(tr('Kalibrierung gespeichert – der Spieltisch übernimmt sie sofort.'));
      return saved.table;
    },
  });
  // Rechte: Spieltisch-Maße (Standard für alle Tische) ändern nur Admins. Spielleitungen sehen die Werte; das Testmuster
  // öffnen dürfen alle.
  if (!access.admin) el.querySelector('p')?.after(lockedNotice(tr('Nur Admins können die Spieltisch-Maße ändern – du siehst die aktuellen Werte.')));
  return h('div', el);
}
