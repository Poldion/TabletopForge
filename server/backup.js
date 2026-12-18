// Sicherung einer Kampagne: Export als EINE ZIP-Datei mit allen Inhalten und Dateien, Import (ZIP oder die ältere
// JSON-Sicherung ohne Dateien) als neue Kampagne und „Als Vorlage duplizieren“. Ohne zusätzliche Abhängigkeiten:
// eigener kleiner ZIP-Schreiber und -Leser (node:zlib, CRC-32), große Dateien laufen gestreamt durch, nie ganz in den
// Speicher.
//
// Aufbau einer Sicherung (Format 1):
//   manifest.json          Format, Version der App, Kampagnenname, Datum
//   campaign.json          der Kampagnenzustand (wie data/campaigns/<id>/campaign.json)
//   scenes/<Karten-ID>.json  Szenen des Kartenbauers
//   uploads/<Datei>        alle Dateien der Kampagne (Bilder, Karten, Handouts, Token, Dokumente …)
//
// Der Import legt IMMER eine neue Kampagne an (neue ID, eigener Ordner) und prüft streng: Pfade (kein „../“, keine
// absoluten Pfade), keine symbolischen Links oder Sonderdateien, keine Verschlüsselung, nur „stored“ und „deflate“,
// Grenzen für Dateizahl und entpackte Größe (auch tatsächlich beim Entpacken, nicht nur laut Verzeichnis), keine
// überlappenden Einträge, Prüfsummen, nur bekannte Dateiarten und eine grobe Prüfung des Kampagnenzustands.
// Entpackt wird in einen Arbeitsordner unter DATA_DIR/tmp, der erst ganz am Ende als Kampagnenordner übernommen wird.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { randomBytes } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import multer from 'multer';
import * as store from './store.js';
import { isObj, parseJson, readBackupJson, MAX_VALUES } from './backup-json.js';

export const FORMAT = 'tabletop-forge-campaign';
export const FORMAT_VERSION = 1;

const MB = 1024 * 1024;
const deflateRaw = promisify(zlib.deflateRaw);
const TMP = () => path.join(store.DATA_DIR, 'tmp');

// --- CRC-32 (ZIP) ------------------------------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

/** CRC-32 in JavaScript (für Node-Versionen ohne zlib.crc32); crc: Wert des vorigen Stücks. */
export function crc32js(buf, crc = 0) {
  let c = ~crc;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

/** CRC-32 eines Stücks, fortgesetzt ab crc (zlib.crc32 ab Node 20.15/22.2, sonst die Tabelle). */
export const crc32 = typeof zlib.crc32 === 'function' ? (buf, crc = 0) => zlib.crc32(buf, crc) >>> 0 : crc32js;

// --- Fehler --------------------------------------------------------------------------------------------------------------

/** Fehler, den die Person sehen soll (deutsche Meldung, die Oberfläche übersetzt sie). status: HTTP-Status. */
export class BackupError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
/** Beschädigtes Archiv: feste Meldung (übersetzbar) bzw. mit Namen des Eintrags. */
const corrupt = (msg = 'Die Sicherung ist beschädigt (ZIP-Verzeichnis nicht lesbar).') => new BackupError(msg);
const corruptEntry = (name) => new BackupError('Die Sicherung ist beschädigt: {name}'.replace('{name}', String(name).slice(0, 120)));
/** Fehler beim Entpacken: Datenfehler von zlib heißen „beschädigt“, alles andere (Platte voll …) bleibt, wie es ist. */
const unpackError = (err, name) => (err instanceof BackupError ? err : /^Z_|^ERR_ZLIB/.test(String(err?.code || '')) || err?.errno === -3 || err?.errno === -5 ? corruptEntry(name) : err);

// --- ZIP schreiben -----------------------------------------------------------------------------------------------------

const SIG = { LOCAL: 0x04034b50, CENTRAL: 0x02014b50, EOCD: 0x06054b50, EOCD64: 0x06064b50, LOC64: 0x07064b50, DESC: 0x08074b50 };
const U32 = 0xffffffff;

function dosTime(d) {
  const year = Math.min(2107, Math.max(1980, d.getFullYear()));
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/**
 * Plant ein ZIP: Lage jedes Eintrags und die genaue Gesamtgröße (für Content-Length, der Browser zeigt dann den
 * Fortschritt). Einträge: { name, data: Buffer (fertig gepackt), method, crc, size } oder { name, file, size } (wird
 * beim Schreiben unverändert gestreamt, Prüfsumme im Datendeskriptor dahinter).
 * zip64At: ab diesem Versatz ZIP64-Angaben (nur für Tests kleiner als 4 GiB).
 */
export function planZip(entries, { zip64At = U32, mtime = new Date() } = {}) {
  const { time, date } = dosTime(mtime);
  let off = 0;
  const out = entries.map((e) => {
    const nameBuf = Buffer.from(e.name, 'utf8');
    if (nameBuf.length > 0xffff) throw new BackupError('Dateiname zu lang');
    const stream = !!e.file;
    const csize = stream ? e.size : e.data.length;
    if (e.size >= U32 || csize >= U32) throw new BackupError(`Die Datei {name} ist größer als 4 GB und lässt sich nicht sichern.`.replace('{name}', e.name), 413);
    const x = { ...e, nameBuf, stream, method: stream ? 0 : e.method, csize, offset: off, time, date };
    x.z64 = off >= zip64At;
    off += 30 + nameBuf.length + csize + (stream ? 16 : 0);
    return x;
  });
  const cdOffset = off;
  let cdSize = 0;
  for (const e of out) cdSize += 46 + e.nameBuf.length + (e.z64 ? 12 : 0);
  const zip64 = out.length >= 0xffff || cdOffset >= zip64At || cdSize >= zip64At;
  return { entries: out, cdOffset, cdSize, zip64, zip64At, total: cdOffset + cdSize + (zip64 ? 56 + 20 : 0) + 22 };
}

function localHeader(e) {
  const b = Buffer.alloc(30 + e.nameBuf.length);
  b.writeUInt32LE(SIG.LOCAL, 0);
  b.writeUInt16LE(e.z64 ? 45 : 20, 4);
  b.writeUInt16LE(0x0800 | (e.stream ? 0x0008 : 0), 6); // UTF-8-Namen; Datendeskriptor bei gestreamten Dateien
  b.writeUInt16LE(e.method, 8);
  b.writeUInt16LE(e.time, 10);
  b.writeUInt16LE(e.date, 12);
  b.writeUInt32LE(e.stream ? 0 : e.crc, 14);
  b.writeUInt32LE(e.stream ? 0 : e.csize, 18);
  b.writeUInt32LE(e.stream ? 0 : e.size, 22);
  b.writeUInt16LE(e.nameBuf.length, 26);
  b.writeUInt16LE(0, 28);
  e.nameBuf.copy(b, 30);
  return b;
}

function descriptor(crc, size) {
  const b = Buffer.alloc(16);
  b.writeUInt32LE(SIG.DESC, 0);
  b.writeUInt32LE(crc, 4);
  b.writeUInt32LE(size, 8);
  b.writeUInt32LE(size, 12);
  return b;
}

function centralHeader(e) {
  const b = Buffer.alloc(46 + e.nameBuf.length + (e.z64 ? 12 : 0));
  b.writeUInt32LE(SIG.CENTRAL, 0);
  b.writeUInt16LE((3 << 8) | (e.z64 ? 45 : 20), 4); // erstellt unter Unix (Dateirechte unten)
  b.writeUInt16LE(e.z64 ? 45 : 20, 6);
  b.writeUInt16LE(0x0800 | (e.stream ? 0x0008 : 0), 8);
  b.writeUInt16LE(e.method, 10);
  b.writeUInt16LE(e.time, 12);
  b.writeUInt16LE(e.date, 14);
  b.writeUInt32LE(e.crc, 16);
  b.writeUInt32LE(e.csize, 20);
  b.writeUInt32LE(e.size, 24);
  b.writeUInt16LE(e.nameBuf.length, 28);
  b.writeUInt16LE(e.z64 ? 12 : 0, 30);
  b.writeUInt16LE(0, 32); // Kommentar
  b.writeUInt16LE(0, 34); // Datenträger
  b.writeUInt16LE(0, 36); // interne Attribute
  b.writeUInt32LE((0o100644 << 16) >>> 0, 38); // normale Datei, rw-r--r--
  b.writeUInt32LE(e.z64 ? U32 : e.offset, 42);
  e.nameBuf.copy(b, 46);
  if (e.z64) {
    const x = 46 + e.nameBuf.length;
    b.writeUInt16LE(0x0001, x);
    b.writeUInt16LE(8, x + 2);
    b.writeBigUInt64LE(BigInt(e.offset), x + 4);
  }
  return b;
}

function endRecords(plan) {
  const n = plan.entries.length;
  const parts = [];
  if (plan.zip64) {
    const z = Buffer.alloc(56);
    z.writeUInt32LE(SIG.EOCD64, 0);
    z.writeBigUInt64LE(44n, 4);
    z.writeUInt16LE((3 << 8) | 45, 12);
    z.writeUInt16LE(45, 14);
    z.writeUInt32LE(0, 16);
    z.writeUInt32LE(0, 20);
    z.writeBigUInt64LE(BigInt(n), 24);
    z.writeBigUInt64LE(BigInt(n), 32);
    z.writeBigUInt64LE(BigInt(plan.cdSize), 40);
    z.writeBigUInt64LE(BigInt(plan.cdOffset), 48);
    const l = Buffer.alloc(20);
    l.writeUInt32LE(SIG.LOC64, 0);
    l.writeUInt32LE(0, 4);
    l.writeBigUInt64LE(BigInt(plan.cdOffset + plan.cdSize), 8);
    l.writeUInt32LE(1, 16);
    parts.push(z, l);
  }
  const big = (v) => v >= plan.zip64At;
  const e = Buffer.alloc(22);
  e.writeUInt32LE(SIG.EOCD, 0);
  e.writeUInt16LE(Math.min(n, 0xffff), 8);
  e.writeUInt16LE(Math.min(n, 0xffff), 10);
  e.writeUInt32LE(big(plan.cdSize) ? U32 : plan.cdSize, 12);
  e.writeUInt32LE(big(plan.cdOffset) ? U32 : plan.cdOffset, 16);
  parts.push(e);
  return Buffer.concat(parts);
}

const aborted = () => Object.assign(new Error('download aborted'), { aborted: true });

/** Schreibt in einen Writable und wartet bei Rückstau (so bleibt höchstens ein Puffer im Speicher). */
function writerFor(out) {
  return async (buf) => {
    if (out.destroyed || out.writableEnded) throw aborted();
    if (out.write(buf)) return;
    await new Promise((resolve, reject) => {
      const done = (err) => {
        out.off('drain', ok);
        out.off('close', closed);
        out.off('error', closed);
        if (err) reject(err);
        else resolve();
      };
      const ok = () => done();
      const closed = () => done(aborted());
      out.on('drain', ok);
      out.on('close', closed);
      out.on('error', closed);
    });
  };
}

/** Schreibt das geplante ZIP in out (z.B. die HTTP-Antwort). Gestreamte Dateien werden nur so weit gelesen wie geplant. */
export async function writeZip(out, plan) {
  const write = writerFor(out);
  for (const e of plan.entries) {
    await write(localHeader(e));
    if (!e.stream) {
      await write(e.data);
      continue;
    }
    let crc = 0;
    let n = 0;
    if (e.size > 0) {
      const rs = fs.createReadStream(e.file, { start: 0, end: e.size - 1, highWaterMark: 256 * 1024 });
      try {
        for await (const chunk of rs) {
          crc = crc32(chunk, crc);
          n += chunk.length;
          await write(chunk);
        }
      } finally {
        rs.destroy();
      }
    }
    // Datei ist seit der Planung kleiner geworden: Abbruch statt eines kaputten Archivs mit falscher Länge
    if (n !== e.size) throw new Error(`File changed during export: ${e.name}`);
    e.crc = crc;
    await write(descriptor(crc, e.size));
  }
  for (const e of plan.entries) await write(centralHeader(e));
  await write(endRecords(plan));
}

// --- ZIP lesen ---------------------------------------------------------------------------------------------------------

async function readAt(fh, pos, len) {
  const b = Buffer.alloc(len);
  let got = 0;
  while (got < len) {
    const { bytesRead } = await fh.read(b, got, len - got, pos + got);
    if (!bytesRead) throw corrupt();
    got += bytesRead;
  }
  return b;
}

function u64(buf, off) {
  if (off + 8 > buf.length) throw corrupt();
  const v = buf.readBigUInt64LE(off);
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw corrupt();
  return Number(v);
}

function extraField(extra, id) {
  for (let p = 0; p + 4 <= extra.length; ) {
    const t = extra.readUInt16LE(p);
    const n = extra.readUInt16LE(p + 2);
    if (p + 4 + n > extra.length) return null;
    if (t === id) return extra.subarray(p + 4, p + 4 + n);
    p += 4 + n;
  }
  return null;
}

/**
 * Ist der Name eines Eintrags unbedenklich? Nur relative Pfade mit „/“, ohne „..“/„.“, leere Teile, Laufwerksbuchstaben,
 * Rückstriche oder Steuerzeichen.
 */
export function safeEntryName(name) {
  if (typeof name !== 'string' || !name || name.length > 400) return false;
  if (/[\\\0-\x1f\x7f]/.test(name) || name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return false;
  const parts = name.replace(/\/$/, '').split('/');
  return parts.every((p) => p && p !== '.' && p !== '..');
}

const S_IFMT = 0o170000;
const S_IFREG = 0o100000;
const S_IFDIR = 0o040000;
const S_IFLNK = 0o120000;

/**
 * Liest das Inhaltsverzeichnis eines ZIP und prüft jeden Eintrag (Pfad, Art, Verschlüsselung, Packverfahren,
 * doppelte Namen). Liefert { entries, cdOffset }. Verzeichnisse sind markiert (dir: true).
 */
export async function readZipDirectory(fh, size, { maxEntries }) {
  if (size < 22) throw corrupt();
  const tailLen = Math.min(size, 22 + 0xffff);
  const tailPos = size - tailLen;
  const tail = await readAt(fh, tailPos, tailLen);
  let e = -1;
  for (let i = tailLen - 22; i >= 0; i--) {
    if (tail.readUInt32LE(i) === SIG.EOCD && i + 22 + tail.readUInt16LE(i + 20) <= tailLen) {
      e = i;
      break;
    }
  }
  if (e < 0) throw corrupt();
  const eocdPos = tailPos + e;
  let disk = tail.readUInt16LE(e + 4);
  let cdDisk = tail.readUInt16LE(e + 6);
  let count = tail.readUInt16LE(e + 10);
  let cdSize = tail.readUInt32LE(e + 12);
  let cdOffset = tail.readUInt32LE(e + 16);
  let cdLimit = eocdPos;
  if (eocdPos >= 20) {
    const loc = await readAt(fh, eocdPos - 20, 20);
    if (loc.readUInt32LE(0) === SIG.LOC64) {
      const z64 = u64(loc, 8);
      if (z64 + 56 > eocdPos - 20) throw corrupt();
      const z = await readAt(fh, z64, 56);
      if (z.readUInt32LE(0) !== SIG.EOCD64) throw corrupt();
      disk = z.readUInt32LE(16);
      cdDisk = z.readUInt32LE(20);
      count = u64(z, 32);
      cdSize = u64(z, 40);
      cdOffset = u64(z, 48);
      cdLimit = z64;
    }
  }
  if (disk !== 0 || cdDisk !== 0) throw corrupt('Die Sicherung ist beschädigt (mehrteiliges Archiv).');
  if (count > maxEntries) throw new BackupError(`Die Sicherung enthält zu viele Dateien (höchstens {max}).`.replace('{max}', maxEntries));
  if (cdOffset + cdSize > cdLimit || cdSize > 64 * MB || cdSize < count * 46) throw corrupt();
  const cd = await readAt(fh, cdOffset, cdSize);
  const entries = [];
  const seen = new Set();
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || cd.readUInt32LE(p) !== SIG.CENTRAL) throw corrupt();
    const madeBy = cd.readUInt16LE(p + 4);
    const flags = cd.readUInt16LE(p + 8);
    const method = cd.readUInt16LE(p + 10);
    const crc = cd.readUInt32LE(p + 16);
    let csize = cd.readUInt32LE(p + 20);
    let usize = cd.readUInt32LE(p + 24);
    const n = cd.readUInt16LE(p + 28);
    const m = cd.readUInt16LE(p + 30);
    const k = cd.readUInt16LE(p + 32);
    const ext = cd.readUInt32LE(p + 38);
    let offset = cd.readUInt32LE(p + 42);
    if (p + 46 + n + m + k > cd.length) throw corrupt();
    const nameBuf = cd.subarray(p + 46, p + 46 + n);
    const extra = cd.subarray(p + 46 + n, p + 46 + n + m);
    if (usize === U32 || csize === U32 || offset === U32) {
      const z = extraField(extra, 0x0001);
      if (!z) throw corrupt();
      let q = 0;
      if (usize === U32) (usize = u64(z, q)), (q += 8);
      if (csize === U32) (csize = u64(z, q)), (q += 8);
      if (offset === U32) (offset = u64(z, q)), (q += 8);
    }
    p += 46 + n + m + k;
    const name = flags & 0x0800 ? nameBuf.toString('utf8') : nameBuf.toString('latin1');
    if (!safeEntryName(name)) throw new BackupError(`Die Sicherung enthält einen unsicheren Pfad: {name}`.replace('{name}', name.slice(0, 120)));
    const mode = madeBy >> 8 === 3 ? ext >>> 16 : 0;
    const type = mode & S_IFMT;
    if (type === S_IFLNK || (type && type !== S_IFREG && type !== S_IFDIR)) throw new BackupError(`Die Sicherung enthält einen symbolischen Link oder eine Sonderdatei: {name}`.replace('{name}', name.slice(0, 120)));
    const dir = name.endsWith('/') || type === S_IFDIR;
    if (!dir) {
      if (flags & 0x0041 || (method !== 0 && method !== 8)) throw new BackupError(`Die Sicherung ist verschlüsselt oder nutzt ein unbekanntes Packverfahren: {name}`.replace('{name}', name.slice(0, 120)));
      if (method === 0 && csize !== usize) throw corrupt();
    }
    const key = name.replace(/\/$/, '').toLowerCase();
    if (seen.has(key)) throw new BackupError(`Die Sicherung enthält doppelte Einträge: {name}`.replace('{name}', name.slice(0, 120)));
    seen.add(key);
    entries.push({ name, nameBuf, flags, method, crc, csize, usize, offset, dir });
  }
  return { entries, cdOffset };
}

/** Lage der Daten eines Eintrags (lokaler Kopf muss zum Verzeichnis passen); setzt dataStart/dataEnd. */
export async function locate(fh, e, cdOffset) {
  const head = await readAt(fh, e.offset, 30);
  if (head.readUInt32LE(0) !== SIG.LOCAL) throw corrupt();
  const n = head.readUInt16LE(26);
  const m = head.readUInt16LE(28);
  const name = await readAt(fh, e.offset + 30, n);
  if (!name.equals(e.nameBuf)) throw corrupt('Die Sicherung ist beschädigt (Namen passen nicht zusammen).');
  e.dataStart = e.offset + 30 + n + m;
  e.dataEnd = e.dataStart + e.csize;
  if (e.dataEnd > cdOffset) throw corrupt();
}

/** Keine zwei Einträge dürfen dieselben Daten teilen (bekannter Trick für ZIP-Bomben). */
export function checkOverlap(list) {
  const sorted = [...list].sort((a, b) => a.offset - b.offset);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].offset < sorted[i - 1].dataEnd) throw corrupt('Die Sicherung ist beschädigt (überlappende Einträge).');
}

/** Datenstrom eines Eintrags: entpackt, mit Grenze und Prüfsumme (Fehler, wenn mehr kommt als angegeben). */
function entryStreams(file, e, budget) {
  let n = 0;
  let crc = 0;
  const check = new Transform({
    transform(chunk, enc, cb) {
      n += chunk.length;
      if (n > e.usize || n > budget.left) return cb(new BackupError(`Die Sicherung ist entpackt zu groß (höchstens {mb} MB).`.replace('{mb}', Math.round(budget.max / MB))));
      crc = crc32(chunk, crc);
      cb(null, chunk);
    },
  });
  const parts = [];
  if (e.csize > 0) parts.push(fs.createReadStream(file, { start: e.dataStart, end: e.dataEnd - 1, highWaterMark: 256 * 1024 }));
  else parts.push(async function* () {}());
  if (e.method === 8) parts.push(zlib.createInflateRaw());
  parts.push(check);
  const verify = () => {
    if (n !== e.usize || crc !== e.crc) throw new BackupError(`Die Sicherung ist beschädigt (Prüfsumme falsch): {name}`.replace('{name}', e.name.slice(0, 120)));
    budget.left -= n;
  };
  return { parts, verify };
}

async function extractToFile(file, e, dest, budget) {
  const { parts, verify } = entryStreams(file, e, budget);
  try {
    await pipeline(...parts, fs.createWriteStream(dest, { flags: 'wx' }));
  } catch (err) {
    throw unpackError(err, e.name);
  }
  verify();
}

export async function extractToBuffer(file, e, budget, max) {
  if (e.usize > max) throw new BackupError('Eintrag {name} ist zu groß.'.replace('{name}', e.name.slice(0, 120)));
  const { parts, verify } = entryStreams(file, e, budget);
  const chunks = [];
  try {
    await pipeline(...parts, async (src) => {
      for await (const c of src) chunks.push(c);
    });
  } catch (err) {
    throw unpackError(err, e.name);
  }
  verify();
  return Buffer.concat(chunks);
}

// --- Inhalt prüfen -----------------------------------------------------------------------------------------------------

// Lesen und Prüfen von campaign.json und Szenen: backup-json.js (läuft bei großen Dateien in einem Worker-Thread)
export { parseJson, cleanCampaign, checkScene, countValues } from './backup-json.js';

/** JSON-Text aus einer Sicherung (ohne BOM) lesen; null, wenn es kein JSON ist (nur für kleine Dateien wie manifest.json). */
function jsonOrNull(buf) {
  try {
    return parseJson(buf.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

// Bis zu dieser Größe wird gleich hier gelesen (auch ganz dicht gepackt höchstens rund 0,1 s); größere Dokumente
// liest ein Worker-Thread mit eigener Speichergrenze und Zeitlimit, damit der Server weiter antwortet
const INLINE_JSON = 256 * 1024;
const WORKER_MS = 120_000;
const WORKER_MB = 1536;

/**
 * campaign.json oder eine Szene lesen und prüfen (readBackupJson in backup-json.js), große im Worker-Thread.
 * Wirft BackupError, wenn das Dokument zu dicht ist oder der Worker abbricht.
 */
export function readJsonDoc(buf, { kind, roots, name, maxValues = MAX_VALUES }) {
  if (buf.length <= INLINE_JSON) return Promise.resolve(readBackupJson(buf, { kind, roots, name, maxValues }));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./backup-worker.js', import.meta.url), {
      workerData: { buf, kind, roots: roots ? [...roots] : [], name, maxValues },
      resourceLimits: { maxOldGenerationSizeMb: WORKER_MB },
    });
    let done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      worker.terminate().catch(() => {});
      fn(v);
    };
    const tooBig = () => new BackupError('{name} ist zu groß oder zu verschachtelt, um es zu lesen.'.replace('{name}', name || 'campaign.json'));
    const timer = setTimeout(() => finish(reject, tooBig()), WORKER_MS);
    worker.once('message', (r) => finish(resolve, r));
    worker.once('error', () => finish(reject, tooBig()));
    worker.once('exit', () => finish(reject, tooBig()));
  });
}

// Dateiarten, die eine Sicherung mitbringen darf (wie sie die App anlegt: Bilder, Karten, Dokumente, Audio, Video,
// Universal-VTT). Alles andere wird beim Import übersprungen und gemeldet.
const KNOWN_EXT = new Set(
  'png jpg jpeg webp gif avif bmp svg tif tiff ico heic heif pdf txt md markdown csv json rtf odt ods odp doc docx xls xlsx ppt pptx epub mp3 ogg oga opus wav m4a aac flac weba mp4 m4v webm mov ogv dd2vtt uvtt df2vtt'.split(' '),
);
const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
/** Darf diese Datei aus einer Sicherung in den Upload-Ordner? (sicherer Name, bekannte Endung) */
export function knownUpload(name) {
  if (!SAFE_FILE.test(name) || name.includes('..')) return false;
  const ext = path.extname(name).slice(1).toLowerCase();
  return KNOWN_EXT.has(ext);
}
const isSceneId = (id) => /^[a-z0-9]{6,32}$/i.test(id);

// --- Spielstand ----------------------------------------------------------------------------------------------------------

/**
 * Für „Als Vorlage duplizieren“ ohne Spielstand: Sessions gelten als ungespielt (Status geplant, ohne Live-Notizen,
 * Skizze, Spielnotizen der Szenen, Recap, Ende, Abwesende), der Kampf ist leer, nichts wird auf Tisch und Spieler-Display gezeigt,
 * der Nebel aller Karten ist wieder zu, die Gruppe ist leer. Abenteuer, Sessions mit Szenen, Karten (mit Tokens, Türen,
 * Licht), Kreaturen, Begegnungen, Lore, Handouts, Notizblock und Dateien bleiben. Ändert st und liefert es zurück.
 */
export function stripPlayState(st) {
  const base = store.defaultCampaign('');
  st.initiative = base.initiative;
  if (!isObj(st.display)) st.display = base.display;
  const d = st.display;
  d.sessionId = null;
  d.player = { ...base.display.player };
  d.sceneSetup = null; // Überlagerung der zuletzt gespielten Szene
  d.table = { ...(isObj(d.table) ? d.table : {}), mapId: null, cx: 0, cy: 0, zoom: 1, fit: false, blackout: false, views: {} };
  // Weitergeschobene Szenen: In der Vorlage ist nichts gespielt, jede Szene gibt es genau einmal – dort, wohin sie
  // zuletzt geschoben wurde (die Fortsetzung trägt die neueste Planung). Fehlt die Fortsetzung dort (gelöscht),
  // bleibt die Szene in ihrer Session und gilt wieder als offen. Danach keine Weiterschiebe-Markierungen mehr.
  const sessions = isObj(st.sessions) ? st.sessions : {};
  const scenesIn = (s) => (isObj(s) && isObj(s.scenes) ? s.scenes : {});
  const drop = [];
  for (const s of Object.values(sessions)) {
    for (const [id, sc] of Object.entries(scenesIn(s))) {
      if (isObj(sc) && sc.carriedTo && isObj(scenesIn(sessions[sc.carriedTo])[id])) drop.push([s, id]);
    }
  }
  for (const [s, id] of drop) {
    delete s.scenes[id];
    if (s.currentSceneId === id) delete s.currentSceneId;
  }
  for (const s of Object.values(sessions)) {
    for (const sc of Object.values(scenesIn(s))) {
      if (!isObj(sc)) continue;
      delete sc.carriedTo;
      delete sc.carried;
      delete sc.carriedFrom;
    }
  }
  for (const s of Object.values(st.sessions || {})) {
    if (!isObj(s)) continue;
    if (s.status) s.status = 'planned';
    for (const k of ['endedAt', 'startedAt', 'recap', 'sentToBasalt', 'currentSceneId', 'absentIds']) delete s[k];
    if ('liveNotes' in s) s.liveNotes = '';
    if ('sketch' in s) s.sketch = {};
    for (const sc of Object.values(isObj(s.scenes) ? s.scenes : {})) {
      if (!isObj(sc)) continue;
      if (sc.status && sc.status !== 'open') sc.status = 'open';
      delete sc.playNotes;
      delete sc.fledEncounterIds;
      delete sc.playedAt;
    }
  }
  for (const m of Object.values(st.maps || {})) {
    if (!isObj(m)) continue;
    for (const f of [m, ...(Array.isArray(m.uppers) ? m.uppers : []), ...(Array.isArray(m.lowers) ? m.lowers : [])]) if (isObj(f?.fog) && Array.isArray(f.fog.ops)) f.fog.ops = [];
  }
  if (isObj(st.party) && Array.isArray(st.party.members)) {
    // Porträts und Token der Charaktere bleiben als Dateien da, erscheinen aber nicht plötzlich bei den Handouts
    for (const mem of st.party.members) {
      for (const [k, use] of [['portraitAssetId', 'portrait'], ['tokenAssetId', 'token']]) {
        const a = mem && st.assets?.[mem[k]];
        if (isObj(a) && !a.use && a.handout !== true) a.use = use;
      }
    }
    st.party.members = [];
  }
  return st;
}

// --- Kampagnen anlegen ---------------------------------------------------------------------------------------------------

/** Name, den es noch nicht gibt („Name (2)“, „Name (3)“ …). */
function freeName(name) {
  const taken = new Set(store.listCampaigns().map((c) => c.name));
  if (!taken.has(name)) return name;
  const base = name.replace(/ \(\d+\)$/, '').slice(0, 112); // „Name (2)“ nochmals → „Name (3)“, nicht „Name (2) (2)“
  for (let i = 2; ; i++) {
    const n = `${base} (${i})`;
    if (!taken.has(n)) return n;
  }
}

function freshId() {
  for (;;) {
    const id = store.newId();
    if (!fs.existsSync(store.campaignDir(id))) return id;
  }
}

async function makeStage() {
  const stage = path.join(TMP(), `stage-${randomBytes(8).toString('hex')}`);
  await fsp.mkdir(path.join(stage, 'uploads'), { recursive: true });
  await fsp.mkdir(path.join(stage, 'scenes'), { recursive: true });
  return stage;
}

/**
 * Arbeitsordner als neue Kampagne übernehmen (campaign.json mit neuer ID schreiben, Ordner umbenennen). st: Zustand
 * als Objekt – oder als { name, body } aus readBackupJson (body: JSON ohne id/name/updatedAt, so muss der Import den
 * Zustand hier nicht noch einmal ganz parsen).
 */
async function commitStage(stage, st) {
  const id = freshId();
  let text;
  if (typeof st.body === 'string') {
    const head = `{"id":${JSON.stringify(id)},"name":${JSON.stringify(st.name)},"updatedAt":${Date.now()}`;
    text = st.body === '{}' ? `${head}}` : `${head},${st.body.slice(1)}`;
  } else {
    st.id = id;
    text = JSON.stringify(st);
  }
  await fsp.writeFile(path.join(stage, 'campaign.json'), text);
  const dest = store.campaignDir(id);
  try {
    await fsp.rename(stage, dest);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    await fsp.cp(stage, dest, { recursive: true });
    await fsp.rm(stage, { recursive: true, force: true });
  }
  const loaded = store.getCampaign(id);
  if (!loaded) throw new Error('imported campaign could not be loaded');
  return loaded;
}

/** Freier Platz im Datenordner (null, wenn unbekannt). */
function freeBytes() {
  try {
    const s = fs.statfsSync(store.DATA_DIR);
    return s.bavail * s.bsize;
  } catch {
    return null;
  }
}

/** Grenzen für den Import (MAX_IMPORT_MB; ohne Angabe 4 GB bzw. mindestens die Upload-Grenze). */
export function importLimits(maxUploadMb = 200, env = process.env) {
  const archiveMb = Number(env.MAX_IMPORT_MB) > 0 ? Number(env.MAX_IMPORT_MB) : Math.max(4096, maxUploadMb);
  return {
    archiveBytes: archiveMb * MB,
    unpackedBytes: 2 * archiveMb * MB,
    maxEntries: 50000,
    // campaign.json: echte Kampagnen haben wenige MB (Dateien liegen getrennt); dazu höchstens MAX_VALUES Werte
    campaignBytes: 64 * MB,
    sceneBytes: 32 * MB,
  };
}

/** Erkennt die Art der hochgeladenen Datei: 'zip', 'json' oder null. */
async function sniff(file) {
  const fh = await fsp.open(file, 'r');
  try {
    const b = Buffer.alloc(64);
    const { bytesRead } = await fh.read(b, 0, 64, 0);
    const head = b.subarray(0, bytesRead);
    if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && [0x0304, 0x0506, 0x0708].includes(head.readUInt16BE(2))) return 'zip';
    const text = head.toString('utf8').replace(/^\uFEFF/, '').trimStart();
    return text.startsWith('{') ? 'json' : null;
  } finally {
    await fh.close();
  }
}

/** Fehlende Dateien: Einträge der Mediathek (assetFiles aus readBackupJson), deren Datei nicht im neuen Upload-Ordner liegt. */
function countMissing(assetFiles, uploads) {
  const have = new Set(fs.readdirSync(uploads));
  return assetFiles.filter((f) => !have.has(f)).length;
}

/** campaign.json einer Sicherung lesen (im Worker, wenn groß); wirft mit verständlicher Meldung. */
async function readCampaignDoc(buf, roots) {
  const r = await readJsonDoc(buf, { kind: 'campaign', roots, name: 'campaign.json' });
  if (!r.ok) throw new BackupError(r.error || 'campaign.json ist keine gültige Kampagne.');
  r.name = freeName(r.name);
  return r;
}

/**
 * Importiert eine Sicherung (Pfad zur hochgeladenen Datei) als neue Kampagne. roots: erlaubte Bereiche des Zustands.
 * Liefert { id, name, files, scenes, skipped, skippedCount, missing, legacy }.
 */
export async function importBackup(file, { roots, limits }) {
  const kind = await sniff(file);
  if (!kind) throw new BackupError('Das ist keine Sicherung von Tabletop Forge (erwartet: ZIP- oder JSON-Datei).');
  const stage = await makeStage();
  try {
    if (kind === 'json') {
      const { size } = await fsp.stat(file);
      if (size > limits.campaignBytes) throw new BackupError('campaign.json ist zu groß.');
      const doc = await readJsonDoc(await fsp.readFile(file), { kind: 'campaign', roots, name: 'campaign.json' });
      if (!doc.ok) throw new BackupError(doc.error && doc.error !== 'campaign.json ist keine gültige Kampagne.' ? doc.error : 'Die Datei enthält keine gültige Kampagne.');
      doc.name = freeName(doc.name);
      const missing = countMissing(doc.assetFiles, path.join(stage, 'uploads'));
      const done = await commitStage(stage, doc);
      return { id: done.id, name: done.name, files: 0, scenes: 0, skipped: [], skippedCount: 0, missing, legacy: true };
    }
    return await importZip(file, stage, { roots, limits });
  } catch (err) {
    await fsp.rm(stage, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}

async function importZip(file, stage, { roots, limits }) {
  const fh = await fsp.open(file, 'r');
  let st;
  const skipped = [];
  let files = 0;
  let scenes = 0;
  try {
    const { size } = await fh.stat();
    const { entries, cdOffset } = await readZipDirectory(fh, size, limits);
    // Gepackt in einem Unterordner (z.B. nach Entpacken und erneutem Packen): dessen Inhalt nehmen
    const real = entries.filter((e) => !e.dir && !e.name.startsWith('__MACOSX/'));
    let prefix = '';
    if (!real.some((e) => e.name === 'campaign.json')) {
      const nested = real.filter((e) => /^[^/]+\/campaign\.json$/.test(e.name));
      if (nested.length !== 1) throw new BackupError('In der Sicherung fehlt campaign.json.');
      prefix = nested[0].name.slice(0, -'campaign.json'.length);
    }
    const rel = (e) => (e.name.startsWith(prefix) ? e.name.slice(prefix.length) : null);
    const pick = { manifest: null, campaign: null, uploads: [], scenes: [] };
    for (const e of real) {
      const r = rel(e);
      if (r === 'manifest.json') pick.manifest = e;
      else if (r === 'campaign.json') pick.campaign = e;
      else if (r && /^uploads\/[^/]+$/.test(r) && knownUpload(r.slice(8))) pick.uploads.push(e);
      else if (r && /^scenes\/[^/]+\.json$/.test(r) && isSceneId(r.slice(7, -5))) pick.scenes.push(e);
      else skipped.push(r ?? e.name);
    }
    const used = [pick.manifest, pick.campaign, ...pick.uploads, ...pick.scenes].filter(Boolean);
    const total = used.reduce((n, e) => n + e.usize, 0);
    const budget = { left: limits.unpackedBytes, max: limits.unpackedBytes };
    if (total > budget.left) throw new BackupError(`Die Sicherung ist entpackt zu groß (höchstens {mb} MB).`.replace('{mb}', Math.round(budget.max / MB)));
    const free = freeBytes();
    if (free !== null && free < total + 64 * MB) throw new BackupError('Nicht genug freier Speicherplatz für den Import.', 507);
    for (const e of used) await locate(fh, e, cdOffset);
    checkOverlap(used);

    if (pick.manifest) {
      const man = jsonOrNull(await extractToBuffer(file, pick.manifest, budget, 64 * 1024));
      if (isObj(man) && man.format === FORMAT && Number(man.formatVersion) > FORMAT_VERSION) {
        throw new BackupError(`Die Sicherung stammt aus einer neueren Version von Tabletop Forge ({version}) – bitte erst aktualisieren.`.replace('{version}', String(man.appVersion || '?').slice(0, 20)));
      }
    }
    st = await readCampaignDoc(await extractToBuffer(file, pick.campaign, budget, limits.campaignBytes), roots);
    const mapIds = new Set(st.mapIds);

    for (const e of pick.scenes) {
      const id = rel(e).slice(7, -5);
      if (!mapIds.has(id)) {
        skipped.push(rel(e));
        continue;
      }
      const scene = await readJsonDoc(await extractToBuffer(file, e, budget, limits.sceneBytes), { kind: 'scene', name: rel(e) });
      if (!scene.ok) {
        skipped.push(rel(e));
        continue;
      }
      await fsp.writeFile(path.join(stage, 'scenes', `${id}.json`), scene.body, { flag: 'wx' });
      scenes++;
    }
    for (const e of pick.uploads) {
      await extractToFile(file, e, path.join(stage, 'uploads', rel(e).slice(8)), budget);
      files++;
    }
  } finally {
    await fh.close();
  }
  st.name = freeName(st.name); // erneut: während des Entpackens kann eine Kampagne gleichen Namens entstanden sein
  const missing = countMissing(st.assetFiles, path.join(stage, 'uploads'));
  const done = await commitStage(stage, st);
  return { id: done.id, name: done.name, files, scenes, skipped: skipped.slice(0, 20), skippedCount: skipped.length, missing, legacy: false };
}

/**
 * Kopie einer Kampagne mit allen Dateien; ohne withState als Vorlage (siehe stripPlayState).
 * Liefert die neue Kampagne.
 */
export async function duplicateCampaign(cid, { name, withState = false } = {}) {
  const src = store.getCampaign(cid);
  if (!src) throw new BackupError('Kampagne nicht gefunden', 404);
  const st = JSON.parse(JSON.stringify(src)); // Stand von jetzt – Dateien folgen gleich
  if (!withState) stripPlayState(st);
  st.name = freeName(String(name || '').trim().slice(0, 120) || src.name);
  st.createdAt = st.updatedAt = Date.now();
  const stage = await makeStage();
  try {
    for (const [sub, ok] of [
      ['uploads', () => true],
      ['scenes', (f) => /^[a-z0-9]{6,32}\.json$/i.test(f)],
    ]) {
      const from = path.join(store.campaignDir(cid), sub);
      let list = [];
      try {
        list = await fsp.readdir(from, { withFileTypes: true });
      } catch {
        /* Ordner gibt es (noch) nicht */
      }
      for (const d of list) {
        if (!d.isFile() || !ok(d.name)) continue;
        try {
          await fsp.copyFile(path.join(from, d.name), path.join(stage, sub, d.name), fs.constants.COPYFILE_FICLONE);
        } catch (err) {
          if (err.code !== 'ENOENT') throw err; // gerade gelöscht: dann eben nicht
        }
      }
    }
    return await commitStage(stage, st);
  } catch (err) {
    await fsp.rm(stage, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}

// --- Export --------------------------------------------------------------------------------------------------------------

/** Was eine Sicherung enthält: Liste der Dateien und Szenen (nur normale Dateien, keine Links). */
async function campaignFiles(cid) {
  const list = async (sub, ok) => {
    const dir = path.join(store.campaignDir(cid), sub);
    let ds = [];
    try {
      ds = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const out = [];
    for (const d of ds) {
      if (!d.isFile() || !ok(d.name)) continue;
      try {
        const { size } = await fsp.stat(path.join(dir, d.name));
        out.push({ name: d.name, file: path.join(dir, d.name), size });
      } catch {
        /* gerade gelöscht */
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  return {
    uploads: await list('uploads', (n) => !n.endsWith('.tmp')),
    scenes: await list('scenes', (n) => /^[a-z0-9]{6,32}\.json$/i.test(n)),
  };
}

const packed = async (name, buf) => {
  const data = await deflateRaw(buf);
  return { name, data, method: 8, crc: crc32(buf), size: buf.length };
};

/** Plant den Export einer Kampagne (Zustand jetzt, Dateien gestreamt). */
export async function exportPlan(cid, { appVersion = '', zip64At } = {}) {
  const st = store.getCampaign(cid);
  if (!st) throw new BackupError('Kampagne nicht gefunden', 404);
  const state = Buffer.from(JSON.stringify(st));
  const { uploads, scenes } = await campaignFiles(cid);
  const now = new Date();
  const manifest = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    app: 'Tabletop Forge',
    appVersion,
    campaign: st.name,
    exportedAt: now.toISOString(),
    files: uploads.length,
    scenes: scenes.length,
  };
  const entries = [await packed('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2))), await packed('campaign.json', state)];
  for (const s of scenes) {
    let buf;
    try {
      buf = await fsp.readFile(s.file);
    } catch {
      continue;
    }
    entries.push(await packed(`scenes/${s.name}`, buf));
  }
  for (const u of uploads) entries.push({ name: `uploads/${u.name}`, file: u.file, size: u.size });
  const plan = planZip(entries, { zip64At, mtime: now });
  plan.name = st.name;
  plan.files = uploads.length;
  plan.scenes = scenes.length;
  plan.unsupported = uploads.filter((u) => !knownUpload(u.name)).length;
  return plan;
}

/**
 * Content-Disposition mit Umlauten: ASCII-Ersatz (ü → u) plus filename* in UTF-8 (RFC 6266/5987). Express setzt bei
 * Latin-1-Namen nur filename="…" mit rohem Byte – Chromium verliert dann Teile des Namens.
 */
export function contentDisposition(name) {
  const ascii = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const utf8 = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

/** Dateiname des Downloads: Kampagnenname und Datum. */
export function exportFileName(name, d = new Date()) {
  const base = String(name || '').replace(/[\\/:*?"<>|\x00-\x1f\x7f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Tabletop Forge';
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${base} ${day}.zip`;
}

// --- HTTP ------------------------------------------------------------------------------------------------------------------

/** Liegengebliebene Arbeitsdateien (abgebrochene Importe, Absturz) aufräumen. */
function cleanTmp(maxAgeMs = 6 * 60 * 60 * 1000) {
  let list = [];
  try {
    list = fs.readdirSync(TMP());
  } catch {
    return;
  }
  const now = Date.now();
  for (const f of list) {
    if (!/^(import-|stage-)/.test(f)) continue;
    const p = path.join(TMP(), f);
    try {
      if (now - fs.statSync(p).mtimeMs > maxAgeMs) fs.rmSync(p, { recursive: true, force: true });
    } catch {
      /* schon weg */
    }
  }
}

/**
 * Schnittstellen der Sicherung einbauen. Spielleitungen und Admins (mit Konten nur angemeldet, Anzeigegeräte nie):
 *  GET  /api/campaigns/:id/export/info   Größe und Zahl der Dateien
 *  GET  /api/campaigns/:id/export        ZIP-Download (gestreamt, mit Content-Length)
 *  POST /api/campaigns/import            Sicherung hochladen (Feld „file“) → neue Kampagne
 *  POST /api/campaigns/:id/duplicate     { name, withState } → neue Kampagne
 */
export function installBackup(app, { version = '', maxUploadMb = 200, roots, maxJobs = 2 } = {}) {
  const limits = importLimits(maxUploadMb);
  let jobs = 0;
  cleanTmp(0);

  // Der Wächter (auth-routes.js) lässt Anzeigegeräte hier ohnehin nicht durch; zusätzlich an der Route
  const staff = (req, res, next) => (req.auth?.kind === 'user' || req.auth?.kind === 'open' ? next() : res.status(403).json({ error: 'Nur für die Spielleitung.' }));
  const gate = (req, res, next) => {
    if (jobs >= maxJobs) return res.status(429).json({ error: 'Gerade läuft schon ein Import oder eine Kopie – bitte gleich noch einmal versuchen.' });
    jobs++;
    let done = false;
    const release = () => {
      if (!done) (done = true), jobs--;
    };
    res.on('finish', release);
    res.on('close', release);
    next();
  };
  // Meldung für unerwartete Fehler (Platte voll, Rechte …): mit Platzhalter, damit die Oberfläche sie übersetzt
  const fail = (res, err, template) => {
    if (res.headersSent) return res.destroy();
    if (err instanceof BackupError) return res.status(err.status).json({ error: err.message });
    console.error(template.replace('{message}', ''), err);
    res.status(500).json({ error: template.replace('{message}', String(err?.message || err)) });
  };

  app.get('/api/campaigns/:id/export/info', staff, async (req, res) => {
    try {
      const plan = await exportPlan(req.params.id, { appVersion: version });
      res.json({ name: plan.name, bytes: plan.total, files: plan.files, scenes: plan.scenes, unsupported: plan.unsupported });
    } catch (err) {
      fail(res, err, 'Export fehlgeschlagen: {message}');
    }
  });

  app.get('/api/campaigns/:id/export', staff, async (req, res) => {
    let plan;
    try {
      plan = await exportPlan(req.params.id, { appVersion: version });
    } catch (err) {
      return fail(res, err, 'Export fehlgeschlagen: {message}');
    }
    res.set({ 'Content-Disposition': contentDisposition(exportFileName(plan.name)), 'Content-Type': 'application/zip', 'Content-Length': String(plan.total), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') return res.end();
    try {
      await writeZip(res, plan);
      res.end();
    } catch (err) {
      if (!err.aborted) console.warn(`Export of campaign ${req.params.id} aborted:`, err.message);
      res.destroy();
    }
  });

  const upload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        fs.mkdirSync(TMP(), { recursive: true });
        cb(null, TMP());
      },
      filename: (req, file, cb) => {
        const name = `import-${randomBytes(8).toString('hex')}.part`;
        req.importTmp = path.join(TMP(), name); // auch nach einem Abbruch mitten im Hochladen wieder löschen
        cb(null, name);
      },
    }),
    limits: { fileSize: limits.archiveBytes, files: 1, fields: 4, parts: 5 },
  });

  app.post('/api/campaigns/import', staff, gate, (req, res) => {
    cleanTmp();
    upload.single('file')(req, res, async (err) => {
      let result = null;
      let error = null;
      try {
        if (err) {
          if (err.code === 'LIMIT_FILE_SIZE') throw new BackupError(`Die Sicherung ist zu groß (höchstens {mb} MB). Die Grenze lässt sich mit MAX_IMPORT_MB erhöhen.`.replace('{mb}', Math.round(limits.archiveBytes / MB)), 413);
          throw new BackupError(err.message);
        }
        if (!req.file) throw new BackupError('Bitte eine Sicherung auswählen.');
        result = await importBackup(req.file.path, { roots, limits });
      } catch (e) {
        error = e;
      }
      // Hochgeladene Datei vor der Antwort löschen (auch nach Abbruch oder Fehler)
      const tmp = req.file?.path || req.importTmp;
      if (tmp) await fsp.rm(tmp, { force: true }).catch(() => {});
      if (error) fail(res, error, 'Import fehlgeschlagen: {message}');
      else res.status(201).json(result);
    });
  });

  app.post('/api/campaigns/:id/duplicate', staff, gate, async (req, res) => {
    try {
      const st = await duplicateCampaign(req.params.id, { name: req.body?.name, withState: req.body?.withState === true });
      res.status(201).json({ id: st.id, name: st.name });
    } catch (err) {
      fail(res, err, 'Kopieren fehlgeschlagen: {message}');
    }
  });

  return { limits };
}
