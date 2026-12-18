// Zentrale Einstellungen – Einstieg und Adressen. Es gibt EINE Seite (settings.html) mit Bereichen; aus einer Kampagne
// heraus (dm.html, auch beim Spielen) öffnet sich derselbe Inhalt als Blatt über der aktuellen Ansicht – Schließen führt
// genau dorthin zurück. Von der Startseite und anderen Seiten aus ist es eine normale Seite.
//
// Schnittstelle für andere Teile der Oberfläche (z.B. Kopfzeile mit Zahnrad-Menü):
//   openSettings(section, { campaignId, sub })  öffnet einen Bereich (in dm.html als Blatt, sonst als Seite)
//   settingsHref(section, { campaignId, sub })  Adresse für Links (immer die Seite)
//   useSettingsSheet({ campaignId, sync })      in dm.html einmal aufrufen: dann öffnet openSettings das Blatt
// Bereiche (section): 'device' · 'account' · 'campaign' · 'packs' (Asset-Packs, sub assets) · 'displays' · 'services' · 'system' (null/'overview' = Übersicht,
// am Handy die Liste). Unterpunkte (sub) springen zu einem Abschnitt, z.B. displays/table (Spieltisch-Maße),
// displays/devices (Geräteliste; displays/kiosks springt ebenfalls dorthin), displays/updates, displays/led,
// device/display (Darstellung dieses Browsers als Anzeige), campaign/<id>/displays, campaign/<id>/rules,
// campaign/<id>/backup, campaign/<id>/danger, system/users, system/rules, system/login, system/server.
// Adressen: /settings.html#device, #account, #campaign/<Kampagnen-ID>[/<sub>], #displays[/<sub>], #services, #system[/<sub>],
// #overview. /settings.html ohne Bereich öffnet wie früher die Spieltisch-Maße (alte Lesezeichen der TV-Kalibrierung).

export const SECTION_IDS = ['device', 'account', 'campaign', 'packs', 'displays', 'services', 'system'];
export const LEGACY_DEFAULT = { section: 'displays', sub: 'table' };

/** Welche Bereiche zu sehen sind: Konto nur mit Anmeldung, Kampagne nur mit gewählter Kampagne, der Rest immer. */
export function visibleSections({ accounts = false, campaignId = null } = {}) {
  return SECTION_IDS.filter((s) => (s === 'account' ? accounts : s === 'campaign' ? !!campaignId : true));
}

/** Hash → { section, campaignId, sub }. Leer → null (die Seite nimmt dann LEGACY_DEFAULT). */
export function parseSettingsHash(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return null;
  const parts = raw.split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const [section, ...rest] = parts;
  if (section === 'campaign') return { section, campaignId: rest[0] || null, sub: rest[1] || null };
  if (SECTION_IDS.includes(section)) return { section, campaignId: null, sub: rest[0] || null };
  return { section: null, campaignId: null, sub: null }; // Übersicht (auch #overview und Unbekanntes)
}

/** { section, campaignId, sub } → Hash. */
export function settingsHash({ section = null, campaignId = null, sub = null } = {}) {
  if (!section || !SECTION_IDS.includes(section)) return '#overview';
  const enc = encodeURIComponent;
  if (section === 'campaign') return campaignId ? `#campaign/${enc(campaignId)}${sub ? `/${enc(sub)}` : ''}` : '#overview';
  return `#${section}${sub ? `/${enc(sub)}` : ''}`;
}

/** Adresse der Einstellungen-Seite für einen Bereich. */
export const settingsHref = (section = null, { campaignId = null, sub = null } = {}) => `/settings.html${settingsHash({ section, campaignId, sub })}`;

let host = null;
/** dm.html: Einstellungen als Blatt über der aktuellen Ansicht öffnen (mit der offenen Kampagne und ihrer Verbindung). */
export function useSettingsSheet(ctx) {
  host = ctx;
}

/**
 * Bereich öffnen. In dm.html (nach useSettingsSheet) als Blatt – für die offene Kampagne, wenn keine andere genannt ist;
 * sonst als Seite. campaign ohne campaignId meint die offene Kampagne.
 */
export async function openSettings(section = null, { campaignId = null, sub = null } = {}) {
  if (!host || (campaignId && campaignId !== host.campaignId)) {
    location.href = settingsHref(section, { campaignId: campaignId || host?.campaignId || null, sub });
    return null;
  }
  const { openSheet } = await import('./settings-ui.js');
  return openSheet({ ...host, section, sub });
}
