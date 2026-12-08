// Einstellungen dieses Geräts (Browser, localStorage) – gelten für alle Kampagnen auf diesem Gerät:
// Aufteilung beim Spielen, Werkzeugleiste kompakt, Lineal den Spielern zeigen, Setz-Optionen des Kartenbauers,
// Darstellung als Anzeige (flüssig/sparsam und Expertenwerte, wenn dieser Browser Spieltisch oder Spieler-Display zeigt).
// Bedient unter Einstellungen › Dieses Gerät; die Werkzeugleiste und der Kartenbauer lesen dieselben Schlüssel.
// Ohne Speicher (privates Fenster, gesperrt) gelten die Vorgaben.
import { tr } from './i18n.js';
import { cleanRender } from '../../shared/devices.js';

/** Aufteilungen beim Spielen. */
export const LAYOUTS = {
  full: tr('Karte + Seitenpanel (ein Gerät)'),
  map: tr('Nur Karte (z.B. kleines Tablet)'),
  panel: tr('Nur Panel – reine DM-Anzeige (Initiative, Kreaturen, Notizen …)'),
  panels: tr('Begleit-Instanz: zwei Panels nebeneinander (zweites Gerät)'),
};

export const LAYOUT_KEY = 'dm:layout';
export const TOOLS_COMPACT_KEY = 'dm:toolsCompact'; // dm-map.js
export const RULER_SHARE_KEY = 'dm:rulerShare'; // dm-map.js
export const PLACE_KEY = 'mb:place'; // mb-editor.js
export const RENDER_KEY = 'display:render'; // table.js, player.js (über display.js)
export const ROT_MODES = ['off', 'slight', 'quarter', 'free'];

/** Wird ausgelöst, wenn sich eine Einstellung dieses Geräts ändert (die Spielansicht baut sich dann neu auf). */
export const PREFS_EVENT = 'tf:device-prefs';

const local = () => {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
};
const get = (s, k) => {
  try {
    return s ? s.getItem(k) : null;
  } catch {
    return null;
  }
};
const put = (s, k, v) => {
  try {
    s?.setItem(k, v);
  } catch {
    /* Speicher nicht verfügbar */
  }
};
const valid = (l) => Object.hasOwn(LAYOUTS, l);

/**
 * Früher wurde die Aufteilung je Kampagne gemerkt (dm:<Kampagne>:layout). Jetzt gilt ein Wert für alle Kampagnen
 * (dm:layout). Einmalige Übernahme des zuletzt benutzten Werts: Wer eine Kampagne öffnet, hat dort zuletzt mit ihrer
 * Aufteilung gespielt – die gilt dann für alle. Ohne Wert dieser Kampagne (oder ohne Kampagne, z.B. auf der
 * Einstellungen-Seite) der häufigste gemerkte Wert, bei Gleichstand „Karte + Seitenpanel“ bzw. der erste in LAYOUTS.
 * Die alten Einträge bleiben stehen (falls jemand zu einer älteren Fassung zurückkehrt). Liefert den Wert oder null.
 */
export function migrateLayout(storage = local(), cid = null) {
  const cur = get(storage, LAYOUT_KEY);
  if (valid(cur)) return cur;
  if (!storage) return null;
  let pick = null;
  const own = cid ? get(storage, `dm:${cid}:layout`) : null;
  if (valid(own)) pick = own;
  else {
    const counts = {};
    let n = 0;
    try {
      n = storage.length;
    } catch {
      n = 0;
    }
    for (let i = 0; i < n; i++) {
      const m = /^dm:(.+):layout$/.exec(storage.key(i) || '');
      const v = m ? get(storage, storage.key(i)) : null;
      if (valid(v)) counts[v] = (counts[v] || 0) + 1;
    }
    const best = Math.max(0, ...Object.values(counts));
    if (best) {
      const top = Object.keys(LAYOUTS).filter((l) => counts[l] === best);
      pick = top.includes('full') ? 'full' : top[0];
    }
  }
  if (pick) put(storage, LAYOUT_KEY, pick);
  return pick;
}

/** Aufteilung beim Spielen auf diesem Gerät (mit einmaliger Übernahme des alten Werts der Kampagne). */
export const readLayout = (cid = null, storage = local()) => migrateLayout(storage, cid) || 'full';

export function saveLayout(l, storage = local()) {
  if (valid(l)) put(storage, LAYOUT_KEY, l);
}

/** Schalter dieses Geräts ('1' = an). */
export const getFlag = (key, storage = local()) => get(storage, key) === '1';
export const setFlag = (key, on, storage = local()) => put(storage, key, on ? '1' : '0');

/** Setz-Optionen des Kartenbauers: { vary, rotMode, flipRand } (Vorgaben wie im Kartenbauer). */
export function getPlace(storage = local()) {
  const out = { vary: true, rotMode: 'off', flipRand: false };
  try {
    const p = JSON.parse(get(storage, PLACE_KEY) || '{}');
    if (typeof p.vary === 'boolean') out.vary = p.vary;
    if (ROT_MODES.includes(p.rotMode)) out.rotMode = p.rotMode;
    if (typeof p.flipRand === 'boolean') out.flipRand = p.flipRand;
  } catch {
    /* unlesbar: Vorgaben */
  }
  return out;
}
export const setPlace = (p, storage = local()) => put(storage, PLACE_KEY, JSON.stringify({ ...getPlace(storage), ...p }));

/**
 * Darstellung, wenn dieser Browser Spieltisch oder Spieler-Display zeigt: { perf, anim, maxFps, scale } (shared/devices.js)
 * oder null (Automatisch). Freigegebene Anzeigen und Kiosks haben ihre eigene auf dem Server – die gilt dann vorrangig.
 */
export function getRender(storage = local()) {
  try {
    return cleanRender(JSON.parse(get(storage, RENDER_KEY) || 'null'));
  } catch {
    return null; // unlesbar: Automatisch
  }
}
export function setRender(r, storage = local()) {
  const clean = cleanRender(r);
  if (clean) put(storage, RENDER_KEY, JSON.stringify(clean));
  else {
    try {
      storage?.removeItem(RENDER_KEY);
    } catch {
      /* Speicher nicht verfügbar */
    }
  }
  return clean;
}

/** Offene Ansichten (Spielleitung) über eine Änderung informieren. */
export function announcePrefs(detail = {}) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail }));
}
