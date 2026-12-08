// „Anzeigen festhalten“ (Frage 9) in der Oberfläche – ohne DOM, damit es sich testen lässt (test/ablauf-b2.test.js).
// Der Zustand liegt auf dem Server beim Folge-Ziel des Kontos (server/follow.js): GET /api/follow liefert ihn, POST
// /api/follow/hold ändert ihn, und alle offenen Seiten des Kontos bekommen die Meldung „follow-state“.
import { api } from './util.js';

/**
 * Zustand für Chip und Menü. f: Antwort von GET /api/follow bzw. Meldung „follow-state“ ({ held, state, campaignId,
 * campaign }), cid: Kampagne dieser Seite (oder null). held: festgehalten; shows: Name der gezeigten Kampagne (leer =
 * die Anzeigen warten); here: sie zeigen diese Kampagne; pull: festgehalten bei einer anderen – „Hierher holen“.
 */
export function holdState(f, cid = null) {
  const held = !!f?.held;
  const ok = f?.state === 'ok';
  const shows = ok ? f.campaign || '' : '';
  const here = ok && !!cid && f.campaignId === cid;
  return { held, shows, here, pull: held && !!cid && !here };
}

/**
 * Festhalten ein- oder ausschalten. campaignId (optional): zugleich diese Kampagne zeigen – „Hierher holen“, bzw. beim
 * Ausschalten in einer Kampagne: die Anzeigen folgen sofort wieder dorthin. Liefert den neuen Zustand (wie GET).
 */
export const setHold = (held, campaignId = null) => api('POST', '/api/follow/hold', { held: !!held, ...(campaignId ? { campaignId } : {}) });
