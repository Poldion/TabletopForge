// Update-Pakete für Kiosk-Geräte (.kup aus dem Buildroot-Build): werden im DM-System hochgeladen und vom
// Kiosk-Agenten direkt in seinen freien Systemplatz geladen. Ein Paket ist ein tar-Archiv mit manifest.json
// als erstem Eintrag, danach boot.tar und rootfs.squashfs (Prüfsummen im Manifest).
//
// Signierte Pakete haben als zweiten Eintrag manifest.sig: {"format":1,"alg":"ed25519","key":"<Kennung>","sig":"<Base64>"}
// – eine Ed25519-Signatur über die Bytes von manifest.json (und damit über die Prüfsummen der übrigen Teile). Kiosks,
// deren Abbild einen Update-Schlüssel enthält, installieren nur so signierte Pakete. Ist KIOSK_UPDATE_PUBKEY gesetzt,
// nimmt auch der Server nur Pakete mit gültiger Signatur an.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.js';

export const DIR = path.join(DATA_DIR, 'kiosk-updates');
const KEEP = 3; // ältere Pakete werden beim Hochladen eines neuen gelöscht
const MAX_META = 65536; // Manifest und Signatur sind klein

export const isVersion = (v) => typeof v === 'string' && /^[0-9A-Za-z][0-9A-Za-z.+-]{0,39}$/.test(v);
const fileFor = (version) => path.join(DIR, `${version}.kup`);

// --- Schlüssel ------------------------------------------------------------------------------------------------

// Öffentlicher Ed25519-Schlüssel als SubjectPublicKeyInfo: feste 12 Bytes, dann die 32 Bytes des Schlüssels
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/** Kurze Kennung eines Schlüssels (erste 16 Hex-Zeichen von SHA-256 der 32 Schlüssel-Bytes) – wie auf dem Kiosk. */
export const keyIdOf = (raw) => crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);

/**
 * Öffentlichen Schlüssel lesen. Erlaubt: Pfad einer PEM-Datei, PEM-Text (Zeilenumbrüche auch als „\n“) oder Base64 –
 * entweder die 32 Schlüssel-Bytes oder die mittlere Zeile der PEM-Datei. Rückgabe { key, id }; Fehler wirft.
 */
export function parsePublicKey(value) {
  let text = String(value ?? '').trim();
  if (!text) throw new Error('empty');
  if (!text.includes('-----BEGIN') && !text.includes('\n') && fs.existsSync(text) && fs.statSync(text).isFile()) {
    text = fs.readFileSync(text, 'utf8').trim();
  }
  let der;
  if (text.includes('-----BEGIN')) {
    const pem = text.replace(/\\n/g, '\n');
    const m = /-----BEGIN PUBLIC KEY-----([\s\S]*?)-----END PUBLIC KEY-----/.exec(pem);
    if (!m) throw new Error('not a PEM public key');
    der = Buffer.from(m[1].replace(/\s+/g, ''), 'base64');
  } else if (/^[0-9a-fA-F]{64}$/.test(text)) {
    der = Buffer.from(text, 'hex');
  } else if (/^[A-Za-z0-9+/]+={0,2}$/.test(text)) {
    der = Buffer.from(text, 'base64');
  } else {
    throw new Error('unknown format');
  }
  if (der.length === 32) der = Buffer.concat([SPKI_PREFIX, der]);
  if (der.length !== SPKI_PREFIX.length + 32 || !der.subarray(0, SPKI_PREFIX.length).equals(SPKI_PREFIX)) throw new Error('not an Ed25519 key');
  const key = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
  return { key, id: keyIdOf(der.subarray(SPKI_PREFIX.length)) };
}

// Schlüssel des Servers aus KIOSK_UPDATE_PUBKEY (null = nicht gesetzt; { error } = gesetzt, aber unbrauchbar)
let cached = { env: undefined, value: null };
export function serverKey() {
  const env = process.env.KIOSK_UPDATE_PUBKEY;
  if (cached.env === env) return cached.value;
  let value = null;
  if (env && env.trim()) {
    try {
      value = parsePublicKey(env);
    } catch (err) {
      value = { error: err.message };
      console.error(`KIOSK_UPDATE_PUBKEY is not a valid Ed25519 public key (${err.message}) – kiosk update packages are refused until it is fixed.`);
    }
  }
  cached = { env, value };
  return value;
}

// --- Paket lesen ----------------------------------------------------------------------------------------------

const pad512 = (n) => Math.ceil(n / 512) * 512;
const MAX_ENTRIES = 64; // ein Paket hat 3–4 Einträge
const KNOWN = new Set(['manifest.json', 'manifest.sig', 'boot.tar', 'rootfs.squashfs']);

function readBody(fd, pos, size) {
  const body = Buffer.alloc(size);
  return fs.readSync(fd, body, 0, size, pos) === size ? body : null;
}

const cString = (buf, from, to) => buf.toString('utf8', from, to).replace(/\0.*$/s, '');

/** Größenfeld eines tar-Kopfs: oktal oder (GNU, große Dateien) binär mit gesetztem Höchstbit. */
function tarSize(head) {
  if (head[124] & 0x80) {
    let n = 0;
    for (let i = 125; i < 136; i++) n = n * 256 + head[i];
    return n;
  }
  const text = head.toString('ascii', 124, 136).replace(/\0.*$/s, '').trim();
  return /^[0-7]+$/.test(text) ? parseInt(text, 8) : NaN;
}

/**
 * Alle Einträge des tar-Archivs (nur die Köpfe; die Inhalte werden übersprungen). Namen wie Pythons tarfile auf dem
 * Kiosk: ustar-Präfix, GNU-Langnamen und pax-Pfade werden eingerechnet, führende „./“ entfernt (wie lstrip("./")).
 * So sieht der Server dieselben Namen wie das Gerät und lehnt dieselben Pakete ab.
 */
function readEntries(fd) {
  const entries = [];
  const st = fs.fstatSync(fd);
  let pos = 0;
  let longName = null;
  let paxPath = null;
  let paxSize = null;
  for (let guard = 0; guard < MAX_ENTRIES * 4; guard++) {
    const head = Buffer.alloc(512);
    if (fs.readSync(fd, head, 0, 512, pos) !== 512) return null; // abgeschnitten
    if (head.every((b) => b === 0)) return entries; // Ende des Archivs
    // Prüfsumme des Kopfs (wie Pythons tarfile: ohne oder mit Vorzeichen gebildet)
    let sum = 0;
    let signed = 0;
    for (let i = 0; i < 512; i++) {
      const b = i >= 148 && i < 156 ? 32 : head[i];
      sum += b;
      signed += b > 127 ? b - 256 : b;
    }
    const stored = parseInt(head.toString('ascii', 148, 156).replace(/\0.*$/s, '').trim(), 8);
    if (stored !== sum && stored !== signed) return null;
    const type = head.toString('ascii', 156, 157);
    let size = tarSize(head);
    if (!Number.isSafeInteger(size) || size < 0) return null;
    const body = pos + 512;
    if (type === 'x' || type === 'g' || type === 'L' || type === 'K') {
      // Zusatzköpfe: GNU-Langname bzw. pax-Angaben für den nächsten Eintrag
      if (size > MAX_META) return null;
      const data = readBody(fd, body, size);
      if (!data) return null;
      if (type === 'L') longName = data.toString('utf8').replace(/\0.*$/s, '');
      if (type === 'x') {
        for (const rec of data.toString('utf8').split('\n')) {
          const m = /^\d+ ([^=]+)=(.*)$/s.exec(rec);
          if (m?.[1] === 'path') paxPath = m[2];
          if (m?.[1] === 'size') paxSize = /^\d+$/.test(m[2]) ? Number(m[2]) : NaN;
        }
      }
      pos = body + pad512(size);
      continue;
    }
    let name = cString(head, 0, 100);
    const prefix = cString(head, 345, 500); // ustar-Präfix (bei GNU-Köpfen leer)
    if (prefix) name = `${prefix}/${name}`;
    if (longName !== null) name = longName;
    if (paxPath !== null) name = paxPath;
    if (paxSize !== null) size = paxSize;
    longName = paxPath = paxSize = null;
    if (!Number.isSafeInteger(size) || size < 0) return null;
    entries.push({ name: name.replace(/^[./]+/, ''), size, pos: body, regular: type === '0' || type === '\0' });
    if (entries.length > MAX_ENTRIES) return null;
    pos = body + pad512(size);
    if (pos > st.size) return null;
  }
  return null;
}

/**
 * Manifest (erster Eintrag) und Signatur (zweiter Eintrag, falls vorhanden) lesen, ohne das ganze Paket zu laden.
 * Abgelehnt (null) wird, was auch der Kiosk ablehnen würde: manifest.json nicht als erster Eintrag (auch mit
 * ustar-Präfix bzw. pax-Namen), doppelte Einträge, fehlende oder unvollständige Systemteile.
 */
function readHead(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const entries = readEntries(fd);
    if (!entries?.length) return null;
    const seen = new Set();
    for (const e of entries) {
      if (seen.has(e.name)) return null; // ein zweites manifest.json könnte das geprüfte ersetzen
      seen.add(e.name);
      if (KNOWN.has(e.name) && !e.regular) return null;
    }
    const [first, second] = entries;
    if (first.name !== 'manifest.json' || !(first.size > 0 && first.size < MAX_META)) return null;
    const raw = readBody(fd, first.pos, first.size);
    if (!raw) return null;
    const manifest = JSON.parse(raw.toString('utf8'));
    if (!manifest || typeof manifest !== 'object') return null;
    // Systemteile vorhanden und so groß wie im Manifest angegeben
    for (const [part, file] of [['boot', 'boot.tar'], ['rootfs', 'rootfs.squashfs']]) {
      const e = entries.find((x) => x.name === file);
      if (!e || (manifest[part]?.size !== undefined && manifest[part].size !== e.size)) return null;
    }
    let sig = null;
    if (second?.name === 'manifest.sig' && second.size > 0 && second.size < MAX_META) sig = readBody(fd, second.pos, second.size);
    return { manifest, raw, sig };
  } catch {
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Signatur eines Pakets: signed = es hat eine (formal) lesbare Ed25519-Signatur; keyId = Kennung des Schlüssels;
 * verified = vom Server mit KIOSK_UPDATE_PUBKEY geprüft (true/false), null = Server hat keinen Schlüssel.
 */
function signatureOf(head) {
  const sk = serverKey();
  let sig = null;
  try {
    sig = head.sig ? JSON.parse(head.sig.toString('utf8')) : null;
  } catch {
    sig = null;
  }
  const bytes = typeof sig?.sig === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(sig.sig) ? Buffer.from(sig.sig, 'base64') : null;
  const signed = sig?.alg === 'ed25519' && bytes?.length === 64;
  const claimed = signed && typeof sig.key === 'string' && /^[0-9a-f]{16}$/.test(sig.key) ? sig.key : null;
  if (!sk) return { signed, keyId: claimed, verified: null };
  let verified = false;
  if (signed && !sk.error) {
    try {
      verified = crypto.verify(null, head.raw, sk.key, bytes);
    } catch {
      verified = false;
    }
  }
  return { signed, keyId: verified ? sk.id : claimed, verified };
}

/** Neueste Version zuerst (Zahlenteile numerisch verglichen). */
const compare = (a, b) => b.localeCompare(a, undefined, { numeric: true });

export function list() {
  let names = [];
  try {
    names = fs.readdirSync(DIR).filter((n) => n.endsWith('.kup'));
  } catch {
    return [];
  }
  return names
    .map((n) => {
      const file = path.join(DIR, n);
      const head = readHead(file);
      if (!head) return null;
      const m = head.manifest;
      const st = fs.statSync(file);
      return { version: String(m.version), board: m.board, created: m.created || null, size: st.size, uploadedAt: st.mtimeMs, ...signatureOf(head) };
    })
    .filter(Boolean)
    .sort((a, b) => compare(a.version, b.version));
}

export const latest = () => list()[0] || null;
export const filePath = (version) => (isVersion(version) && fs.existsSync(fileFor(version)) ? fileFor(version) : null);

/** Hochgeladenes Paket prüfen und ablegen. Rückgabe: Eintrag oder Fehlertext. */
export function add(tmpFile) {
  const reject = (error) => {
    fs.rmSync(tmpFile, { force: true });
    return { error };
  };
  const head = readHead(tmpFile);
  const m = head?.manifest;
  if (!m || m.format !== 1 || !m.boot?.sha256 || !m.rootfs?.sha256) return reject('Kein gültiges Kiosk-Update-Paket (.kup)');
  const version = String(m.version);
  if (!isVersion(version)) return reject('Ungültige Versionsnummer im Paket');
  // Mit KIOSK_UPDATE_PUBKEY nur Pakete mit gültiger Signatur (die Kiosks prüfen sie zusätzlich selbst)
  const sk = serverKey();
  if (sk?.error) return reject('Der Update-Schlüssel des Servers (KIOSK_UPDATE_PUBKEY) ist ungültig – Paket abgelehnt');
  if (sk) {
    const s = signatureOf(head);
    if (!s.signed) return reject('Update-Paket ist nicht signiert – dieser Server nimmt nur signierte Pakete an');
    if (!s.verified) return reject(s.keyId && s.keyId !== sk.id ? 'Update-Paket ist mit einem anderen Schlüssel signiert' : 'Signatur des Update-Pakets ist ungültig');
  }
  fs.mkdirSync(DIR, { recursive: true });
  fs.renameSync(tmpFile, fileFor(version));
  // Aufräumen: das gerade hochgeladene Paket bleibt immer (auch ein älteres – das ist der Rückweg, wenn ein neues
  // Paket fehlerhaft läuft); von den übrigen bleiben die neuesten, bis KEEP erreicht ist
  const others = list().filter((u) => u.version !== version);
  for (const old of others.slice(KEEP - 1)) fs.rmSync(fileFor(old.version), { force: true });
  return list().find((u) => u.version === version) || { error: 'Kein gültiges Kiosk-Update-Paket (.kup)' };
}

export function remove(version) {
  const file = filePath(version);
  if (!file) return false;
  fs.rmSync(file, { force: true });
  return true;
}

// Fehler in KIOSK_UPDATE_PUBKEY gleich beim Start melden (nicht erst beim ersten Hochladen)
serverKey();
