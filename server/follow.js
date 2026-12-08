// „Folgt mir“-Anzeigen: Ein Link je Konto, der auf Spieltisch, Spieler-Display oder Kiosk immer die Kampagne zeigt,
// die dieses Konto gerade in der Spielleitung (dm.html) geöffnet hat – statt eines festen Links je Kampagne.
//
// – Je Konto gibt es eine zufällige Link-Kennung (nicht die interne Konto-ID; erneuerbar – alte Links gelten dann
//   nicht mehr) und die zuletzt geöffnete Kampagne. Gespeichert in follow.json, übersteht also einen Neustart.
// – Ohne Konten (offener Betrieb) gibt es genau ein gemeinsames Ziel: die Kampagne, die zuletzt jemand geöffnet hat.
//   Mit dem ersten Konto übernimmt dieses Konto das Ziel samt Kennung (bisherige Links gelten weiter).
// – Die Kennung wählt nur aus, WELCHE Kampagne gezeigt wird. Zugang gibt sie nicht: Mit Konten muss eine Anzeige
//   weiterhin per QR-Code freigegeben sein (auth-routes.js) – wie bei den festen Links.
// – „Anzeigen festhalten“ (held, Frage 9): Solange es an ist, ändert Öffnen bzw. Anklicken einer anderen Kampagne das
//   Ziel nicht – die Anzeigen (auch Kiosks, die diesem Konto folgen) bleiben bei der aktuellen. Gilt für das Konto, also
//   auf allen seinen Geräten. Nur ein ausdrückliches „hierher holen“ (setHeld mit campaignId) wechselt dann noch. Gibt
//   es die festgehaltene Kampagne nicht mehr (oder war noch keine offen), wechselt das nächste Öffnen wie bisher.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, getCampaign } from './store.js';
import * as auth from './auth.js';

const FILE = path.join(DATA_DIR, 'follow.json');
/** Besitzer des gemeinsamen Ziels im offenen Betrieb (ohne Konten). */
export const OPEN = '*';

let db = { owners: {} }; // Besitzer (Konto-ID oder OPEN) → { token, campaignId, at, held }
try {
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (saved?.owners && typeof saved.owners === 'object') db = { owners: saved.owners };
} catch {
  /* noch nichts gespeichert */
}

let saveTimer = null;
let dirty = false;
function save() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
/** Sofort speichern (beim Beenden des Servers). */
export function flush() {
  clearTimeout(saveTimer);
  if (!dirty) return;
  dirty = false;
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE);
}

const newToken = () => crypto.randomBytes(16).toString('base64url');
const accountName = (id) => auth.listUsers().find((u) => u.id === id)?.name ?? null;

/** Gilt dieser Besitzer gerade? Ohne Konten nur das gemeinsame Ziel, mit Konten nur bestehende Konten. */
export function isOwner(owner) {
  if (typeof owner !== 'string' || !owner) return false;
  if (!auth.active()) return owner === OPEN;
  return owner !== OPEN && accountName(owner) !== null;
}

/** Wessen Ziel setzt bzw. liest eine angemeldete Person? (Anzeigegeräte: niemandes) */
export function ownerOf(actor) {
  if (actor?.kind === 'open') return OPEN;
  if (actor?.kind === 'user') return actor.userId;
  return null;
}

function entry(owner) {
  let e = db.owners[owner];
  if (!e) {
    e = db.owners[owner] = { token: newToken(), campaignId: null, at: 0 };
    save();
  }
  return e;
}

function ownerOfToken(token) {
  if (typeof token !== 'string' || !token) return null;
  for (const [owner, e] of Object.entries(db.owners)) if (e.token === token && isOwner(owner)) return owner;
  return null;
}

/**
 * Wohin führt ein Link? state: 'ok' (Kampagne offen), 'waiting' (noch keine geöffnet oder sie wurde gelöscht) oder
 * 'unknown' (Link erneuert, Konto gelöscht oder nie gültig). account: Name des Kontos (offener Betrieb: null).
 */
export function resolve(token) {
  const owner = ownerOfToken(token);
  if (!owner) return { state: 'unknown', campaignId: null, campaign: null, account: null };
  const e = db.owners[owner];
  const st = e.campaignId ? getCampaign(e.campaignId) : null;
  return { state: st ? 'ok' : 'waiting', campaignId: st ? st.id : null, campaign: st ? st.name : null, account: owner === OPEN ? null : accountName(owner) };
}

/**
 * Die Spielleitung hat eine Kampagne geöffnet (bzw. ihren Tab wieder nach vorn geholt).
 * Liefert die Link-Kennung, wenn sich das Ziel dadurch geändert hat – sonst null.
 */
export function opened(owner, campaignId) {
  if (!isOwner(owner) || !getCampaign(campaignId)) return null;
  const e = entry(owner);
  if (e.campaignId === campaignId) return null;
  // Festgehalten: die Anzeigen bleiben bei der aktuellen Kampagne (solange es sie gibt)
  if (isHeld(e)) return null;
  e.campaignId = campaignId;
  e.at = Date.now();
  save();
  return e.token;
}

/** Hält das Ziel gerade fest? (nur wenn es die festgehaltene Kampagne noch gibt) */
const isHeld = (e) => !!e?.held && !!e.campaignId && !!getCampaign(e.campaignId);

/**
 * „Anzeigen festhalten“ ein- oder ausschalten. campaignId (optional): zugleich ausdrücklich diese Kampagne zeigen – z.B.
 * „hierher holen“ bei festgehaltenen Anzeigen, oder beim Ausschalten in einer Kampagne, damit die Anzeigen sofort wieder
 * dorthin folgen (wie es das nächste Anklicken ohnehin täte). Liefert { token, changed } (changed: das Ziel hat sich
 * geändert) oder null ohne gültigen Besitzer.
 */
export function setHeld(owner, held, campaignId = null) {
  if (!isOwner(owner)) return null;
  const e = entry(owner);
  let changed = false;
  if (campaignId && getCampaign(campaignId) && e.campaignId !== campaignId) {
    e.campaignId = campaignId;
    e.at = Date.now();
    changed = true;
  }
  e.held = !!held;
  save();
  return { token: e.token, changed };
}

/**
 * Link eines Besitzers für die Oberfläche: Kennung, aktuelles Ziel und ob es festgehalten ist (null, wenn es den
 * Besitzer nicht gibt). held steht bewusst nicht in resolve(): Anzeigen brauchen es nicht.
 */
export function linkFor(owner) {
  if (!isOwner(owner)) return null;
  const e = entry(owner);
  return { token: e.token, ...resolve(e.token), held: !!e.held };
}

/** Neue Kennung: bisherige Links gelten nicht mehr. Liefert { oldToken, token } (null ohne gültigen Besitzer). */
export function renew(owner) {
  if (!isOwner(owner)) return null;
  const e = entry(owner);
  const oldToken = e.token;
  e.token = newToken();
  save();
  return { oldToken, token: e.token };
}

/** Wem kann ein Kiosk folgen? Ohne Konten dem gemeinsamen Ziel, sonst jedem Konto. */
export function targets() {
  if (!auth.active()) return [{ owner: OPEN, account: null }];
  return auth.listUsers().map((u) => ({ owner: u.id, account: u.name }));
}

/** Einträge, deren Besitzer es nicht mehr gibt (Konto gelöscht), entfernen. Liefert deren Kennungen. */
export function prune() {
  const gone = [];
  for (const [owner, e] of Object.entries(db.owners)) {
    if (isOwner(owner)) continue;
    gone.push(e.token);
    delete db.owners[owner];
  }
  if (gone.length) save();
  return gone;
}

/** Erstes Konto angelegt: Es übernimmt das gemeinsame Ziel samt Kennung – bisherige Links bleiben gültig. */
export function adoptOpen(userId) {
  const e = db.owners[OPEN];
  if (!e || !userId || db.owners[userId]) return false;
  db.owners[userId] = e;
  delete db.owners[OPEN];
  save();
  return true;
}
