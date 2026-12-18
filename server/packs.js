// Asset-Packs für den Kartenbauer: installieren (ZIP mit pack.json und Bildern), aktualisieren, an/aus, entfernen und
// die Bilder ausliefern. Packs gelten für alle Kampagnen. Ablage:
//   DATA_DIR/packs.json            Verzeichnis { packs: { <id>: { enabled, rev, installedAt, updatedAt } } }
//   DATA_DIR/packs/<id>/pack.json  Normalform (shared/pack-schema.js), daneben die Bilder unter ihren Pfaden
// Bilder sind nur Daten: pack.json wird geprüft, SVG neu aufgebaut (svg-clean.js), PNG/WebP mit sharp gelesen. Das ZIP
// liest derselbe Leser wie der Kampagnen-Import (backup.js: sichere Namen, Budget, keine Überlappung, Prüfsummen).
// Generator-Packs enthalten zusätzlich JavaScript (generators[].script): nur Admins installieren sie (allowCode), die
// Skripte liefert /api/packs/<id>/scripts/… als Text aus – ausgeführt werden sie nur im abgeschotteten Web Worker des
// Kartenbauers (public/js/pack-gen.js), nie auf dem Server und nie in der Seite selbst.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import multer from 'multer';
import * as store from './store.js';
import { readZipDirectory, locate, checkOverlap, extractToBuffer, BackupError } from './backup.js';
import { validatePack, trimErrors, MSG, OWN_PACK, compareVersions, bumpPatch, extOf, isPackId, isPackFile, isPackScript, BUILTIN_CATEGORIES, LIMITS as SCHEMA, PACK_FORMAT } from '../shared/pack-schema.js';
import { cleanSvg, USE_MAX, MAX_ELEMENTS } from './svg-clean.js';
import { translate, langOf } from './i18n.js';

const MB = 1024 * 1024;
export const PACK_LIMITS = { archiveBytes: 50 * MB, maxEntries: 1000, unpackedBytes: 250 * MB, jsonBytes: 1 * MB, svgBytes: 2 * MB, imageBytes: 10 * MB, animBytes: 20 * MB, maxSide: 4096, scriptBytes: 1 * MB, totalBytes: 1024 * MB, maxPacks: 100 };
// wie /files/ (index.js): was ein Browser als Dokument öffnen könnte, läuft nur in einer Sandbox ohne Skripte
const SANDBOX_CSP = "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'";
const TYPES = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp' };

export const packsDir = () => path.join(store.DATA_DIR, 'packs');
const indexFile = () => path.join(store.DATA_DIR, 'packs.json');
const fmt = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));

export class PackError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
// Meldungen des ZIP-Lesers (backup.js) sprechen von „der Sicherung“ – hier geht es um ein Pack
const zipError = (err) => (err instanceof BackupError ? new PackError(err.message.replace(/^Die Sicherung/, 'Das Pack'), err.status) : err);

// --- Verzeichnis ------------------------------------------------------------------------------------------------------

let index = null;
function readIndex() {
  if (index) return index;
  try {
    const raw = JSON.parse(fs.readFileSync(indexFile(), 'utf8'));
    // Objekt ohne Prototyp: Kennungen wie „__proto__“ oder „constructor“ können nie Object.prototype treffen
    index = { packs: Object.assign(Object.create(null), raw && typeof raw.packs === 'object' && raw.packs ? raw.packs : {}) };
  } catch {
    index = { packs: Object.create(null) };
  }
  // Einträge ohne Ordner (von Hand gelöscht) fallen weg
  for (const id of Object.keys(index.packs)) if (!isPackId(id) || !index.packs[id] || typeof index.packs[id] !== 'object' || !fs.existsSync(path.join(packsDir(), id, 'pack.json'))) delete index.packs[id];
  // Reste eines abgebrochenen Installierens (Absturz mittendrin) aufräumen
  try {
    for (const f of fs.readdirSync(packsDir())) if (/^\.(stage|old)-/.test(f)) fs.rmSync(path.join(packsDir(), f), { recursive: true, force: true });
  } catch {
    /* noch kein Ordner */
  }
  return index;
}
function writeIndex() {
  fs.mkdirSync(store.DATA_DIR, { recursive: true });
  store.writeAtomic(indexFile(), JSON.stringify(index, null, 1));
}
/** Eintrag eines installierten Packs (nur gültige Kennungen, nur eigene Einträge) oder null. */
function metaOf(id) {
  const packs = readIndex().packs;
  return isPackId(id) && Object.hasOwn(packs, id) ? packs[id] : null;
}
/**
 * Wer ein Pack verwalten darf: Packs, die ein Admin installiert hat oder die Generatoren (Code) enthalten, nur Admins;
 * „Eigene Teile“ und Packs von Spielleitungen jede Spielleitung. Ältere Einträge ohne installedBy: mit Generatoren
 * gelten sie als Admin-Packs.
 */
function adminOnly(id) {
  if (id === OWN_PACK) return false;
  const meta = metaOf(id);
  if (!meta) return false;
  if (meta.installedBy === 'admin') return true;
  return !!loadPack(id)?.generators?.length;
}
/** Belegter Platz eines Pack-Ordners in Bytes (für das Gesamtlimit). */
function dirBytes(dir) {
  let n = 0;
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? dirBytes(path.join(dir, e.name)) : e.isFile() ? fs.statSync(path.join(dir, e.name)).size : 0;
  } catch {
    /* fehlt */
  }
  return n;
}
const packBytes = (id) => {
  const meta = metaOf(id);
  if (!meta) return 0;
  if (!Number.isFinite(meta.bytes)) meta.bytes = dirBytes(path.join(packsDir(), id));
  return meta.bytes;
};
/** Passt das Pack (ersetzt ggf. dasselbe) noch in den Gesamtspeicher aller Packs? Wirft 413. */
function checkTotal(pack, images, limits) {
  let size = Buffer.byteLength(JSON.stringify(pack, null, 1));
  for (const buf of images.values()) size += buf.length;
  const used = Object.keys(readIndex().packs).filter((id) => id !== pack.id).reduce((a, id) => a + packBytes(id), 0);
  if (used + size > limits.totalBytes) throw new PackError(fmt(MSG.storageFull, { mb: Math.round(limits.totalBytes / MB) }), 413);
}
/** Nur für Tests: Verzeichnis neu von der Platte lesen. */
export const _reset = () => (index = null, cache.clear());

const cache = new Map(); // id → { rev, pack }
function loadPack(id) {
  const meta = metaOf(id);
  if (!meta) return null;
  const hit = cache.get(id);
  if (hit && hit.rev === meta.rev) return hit.pack;
  try {
    const pack = JSON.parse(fs.readFileSync(path.join(packsDir(), id, 'pack.json'), 'utf8'));
    cache.set(id, { rev: meta.rev, pack });
    return pack;
  } catch {
    return null;
  }
}

const newRev = (version) => `${version}-${randomBytes(3).toString('hex')}`;
/** Adresse eines Pack-Bilds (mit Stand fürs Zwischenspeichern). */
export const fileUrl = (id, rev, file) => `/api/packs/${id}/files/${file.split('/').map(encodeURIComponent).join('/')}?v=${encodeURIComponent(rev)}`;

/** Kurzfassung für die Verwaltung: Name, Version, Autor, Zahl der Teile, Vorschau einiger Teile. */
function summary(id) {
  const meta = metaOf(id);
  const p = loadPack(id);
  if (!meta || !p) return null;
  return {
    id,
    name: p.name,
    version: p.version,
    author: p.author,
    description: p.description || null,
    license: p.license || null,
    enabled: !!meta.enabled,
    own: id === OWN_PACK,
    // nur Admins dürfen es aktualisieren, ab- und einschalten oder entfernen
    adminOnly: adminOnly(id),
    rev: meta.rev,
    pieces: p.pieces.length,
    // Kartengeneratoren (Programmcode): Name und Beschreibung für die Verwaltung
    generators: (p.generators || []).map((g) => ({ id: g.id, name: g.name, description: g.description || null })),
    preview: p.pieces.slice(0, 8).map((q) => ({ id: q.id, name: q.name, url: fileUrl(id, meta.rev, q.variants[0].image) })),
    installedAt: meta.installedAt,
    updatedAt: meta.updatedAt,
  };
}

export function listPacks() {
  return Object.keys(readIndex().packs)
    .map(summary)
    .filter(Boolean)
    .sort((a, b) => (a.own === b.own ? a.name.en.localeCompare(b.name.en) : a.own ? -1 : 1));
}

/** Eingeschaltete Packs vollständig (für den Katalog des Kartenbauers). */
export function activePacks() {
  const out = [];
  for (const [id, meta] of Object.entries(readIndex().packs)) {
    if (!meta.enabled) continue;
    const p = loadPack(id);
    if (p) out.push({ ...p, rev: meta.rev, base: `/api/packs/${id}/files/`, ...(p.generators?.length ? { scriptBase: `/api/packs/${id}/scripts/` } : {}) });
  }
  return out;
}

/** Darf diese Person das Pack verwalten? Wirft 404 (unbekannt) bzw. 403 (nur Admins). */
export function checkManage(id, admin) {
  if (!metaOf(id)) throw new PackError('Pack nicht gefunden.', 404);
  if (!admin && adminOnly(id)) throw new PackError(MSG.adminPack, 403, { code: 'admin' });
}

export function setEnabled(id, enabled, { admin = true } = {}) {
  checkManage(id, admin);
  const meta = metaOf(id);
  meta.enabled = !!enabled;
  writeIndex();
  return summary(id);
}

export async function removePack(id, { admin = true } = {}) {
  checkManage(id, admin);
  delete index.packs[id];
  cache.delete(id);
  writeIndex();
  const target = path.join(packsDir(), id);
  const gone = path.join(packsDir(), `.old-${randomBytes(4).toString('hex')}`);
  await fsp.rename(target, gone).catch(() => {});
  await fsp.rm(gone, { recursive: true, force: true });
}

// --- Bilder prüfen -----------------------------------------------------------------------------------------------------

/**
 * Ein Bild prüfen und (bei SVG) bereinigen. Liefert { buf, warnings? } oder { error }. anim: Bild einer eigenen
 * Animation (animiertes WebP/PNG, darf größer sein).
 */
export async function checkImage(file, buf, { anim = false } = {}) {
  const ext = extOf(file);
  const max = ext === 'svg' ? PACK_LIMITS.svgBytes : anim ? PACK_LIMITS.animBytes : PACK_LIMITS.imageBytes;
  if (buf.length > max) return { error: fmt(MSG.tooBig, { file, mb: Math.round(max / MB) }) };
  if (ext === 'svg') {
    try {
      const { svg, removed, useRemoved } = cleanSvg(buf.toString('utf8'));
      const notes = [removed ? fmt(MSG.cleaned, { file, n: removed }) : null, useRemoved ? fmt(MSG.svgUse, { file, n: useRemoved, max: USE_MAX }) : null].filter(Boolean);
      return { buf: Buffer.from(svg, 'utf8'), warnings: notes };
    } catch (err) {
      if (err?.message === 'tooComplex') return { error: fmt(MSG.svgComplex, { file, max: MAX_ELEMENTS }) };
      return { error: fmt(MSG.badImage, { file, kind: 'SVG' }) };
    }
  }
  const png = buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP';
  const kind = ext === 'png' ? 'PNG' : 'WebP';
  if ((ext === 'png' && !png) || (ext === 'webp' && !webp)) return { error: fmt(MSG.badImage, { file, kind }) };
  try {
    const { default: sharp } = await import('sharp');
    const meta = await sharp(buf, { animated: true, limitInputPixels: 64e6 }).metadata();
    const w = meta.width || 0;
    const h = meta.pageHeight || meta.height || 0;
    if (!w || !h) return { error: fmt(MSG.badImage, { file, kind }) };
    if (w > PACK_LIMITS.maxSide || h > PACK_LIMITS.maxSide) return { error: fmt(MSG.tooManyPx, { file, w, h, max: PACK_LIMITS.maxSide }) };
  } catch {
    return { error: fmt(MSG.badImage, { file, kind }) };
  }
  return { buf };
}

// --- Installieren ------------------------------------------------------------------------------------------------------

/** Pack aus Normalform und Bildern ablegen (über einen Zwischenordner, dann umbenennen). */
async function writePack(pack, images, { enabled, installedBy = 'dm' } = {}) {
  const root = packsDir();
  await fsp.mkdir(root, { recursive: true });
  const stage = path.join(root, `.stage-${randomBytes(4).toString('hex')}`);
  try {
    await fsp.mkdir(stage);
    await fsp.writeFile(path.join(stage, 'pack.json'), JSON.stringify(pack, null, 1));
    for (const [file, buf] of images) {
      const dest = path.join(stage, ...file.split('/'));
      if (!dest.startsWith(stage + path.sep)) throw new PackError(fmt(MSG.file, { piece: '?', file }));
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.writeFile(dest, buf, { flag: 'wx' });
    }
    const target = path.join(root, pack.id);
    const old = path.join(root, `.old-${randomBytes(4).toString('hex')}`);
    const had = fs.existsSync(target);
    if (had) await fsp.rename(target, old);
    await fsp.rename(stage, target);
    if (had) await fsp.rm(old, { recursive: true, force: true });
  } catch (err) {
    await fsp.rm(stage, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
  const idx = readIndex();
  const prev = idx.packs[pack.id];
  const now = Date.now();
  let bytes = Buffer.byteLength(JSON.stringify(pack, null, 1));
  for (const buf of images.values()) bytes += buf.length;
  idx.packs[pack.id] = { enabled: enabled ?? (prev ? prev.enabled : true), rev: newRev(pack.version), installedAt: prev?.installedAt || now, updatedAt: now, installedBy: pack.id === OWN_PACK ? 'dm' : installedBy, bytes };
  cache.delete(pack.id);
  writeIndex();
}

/** Skript eines Generators prüfen: Größe, UTF-8-Text ohne Nullbytes. Liefert { buf } oder { error }. */
export function checkScript(file, buf, limits = PACK_LIMITS) {
  if (buf.length > limits.scriptBytes) return { error: fmt(MSG.genScriptBig, { file, kb: Math.round(limits.scriptBytes / 1024) }) };
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    if (text.includes('\0')) throw new Error('nul');
  } catch {
    return { error: fmt(MSG.genScriptText, { file }) };
  }
  return { buf };
}

/**
 * Pack aus einer ZIP-Datei installieren oder aktualisieren (gleiche Kennung). force: auch eine ältere Version
 * installieren; allowCode: Generatoren (Programmcode) erlaubt – nur für Admins. Liefert { pack (Kurzfassung), updated,
 * previous, warnings }; wirft PackError (extra.errors: Liste, extra.code 'downgrade' bei älterer Version, 'code' bei
 * Generatoren ohne Admin-Recht).
 */
export async function installZip(file, { force = false, limits = PACK_LIMITS, allowCode = false, admin = allowCode } = {}) {
  let fh;
  try {
    fh = await fsp.open(file, 'r');
    const { size } = await fh.stat();
    if (size > limits.archiveBytes) throw new PackError(fmt('Das Pack ist zu groß (höchstens {mb} MB).', { mb: Math.round(limits.archiveBytes / MB) }), 413);
    const head = Buffer.alloc(4);
    await fh.read(head, 0, 4, 0);
    if (head[0] !== 0x50 || head[1] !== 0x4b) throw new PackError('Das ist keine ZIP-Datei.');
    const { entries, cdOffset } = await readZipDirectory(fh, size, { maxEntries: limits.maxEntries });
    const plain = entries.filter((e) => !e.dir);
    for (const e of plain) await locate(fh, e, cdOffset);
    checkOverlap(plain);
    // pack.json im Wurzelordner oder in genau einem Ordner darüber (ZIP eines ganzen Ordners)
    let pj = plain.find((e) => e.name === 'pack.json');
    let prefix = '';
    if (!pj) {
      const inner = plain.filter((e) => /^[^/]+\/pack\.json$/.test(e.name));
      if (inner.length === 1) [pj, prefix] = [inner[0], inner[0].name.slice(0, -'pack.json'.length)];
    }
    if (!pj) throw new PackError('pack.json fehlt im Archiv.');
    const budget = { left: limits.unpackedBytes, max: limits.unpackedBytes };
    let raw;
    try {
      raw = JSON.parse((await extractToBuffer(file, pj, budget, limits.jsonBytes)).toString('utf8').replace(/^﻿/, ''));
    } catch (err) {
      if (err instanceof BackupError) throw err;
      throw new PackError(fmt('pack.json ist kein gültiges JSON: {detail}', { detail: String(err.message).slice(0, 160) }));
    }
    // Programmcode nur von Admins – vor allen anderen Prüfungen, mit eigenem Status
    if (raw && typeof raw === 'object' && raw.generators !== undefined && !allowCode) throw new PackError(MSG.generators, 403, { code: 'code' });
    const v = validatePack(raw, { reserved: [OWN_PACK], allowGenerators: allowCode });
    if (!v.ok) throw new PackError(v.errors[0], 400, { errors: trimErrors(v.errors) });
    const byName = new Map(plain.map((e) => [e.name, e]));
    const images = new Map();
    const errors = [];
    const warnings = [];
    for (const { piece, file: f, anim } of v.files) {
      if (images.has(f)) continue;
      const e = byName.get(prefix + f);
      if (!e) {
        errors.push(fmt(MSG.missing, { piece, file: f }));
        continue;
      }
      const max = extOf(f) === 'svg' ? limits.svgBytes : anim ? limits.animBytes : limits.imageBytes;
      if (e.usize > max) {
        errors.push(fmt(MSG.tooBig, { file: f, mb: Math.round(max / MB) }));
        continue;
      }
      const r = await checkImage(f, await extractToBuffer(file, e, budget, max), { anim });
      if (r.error) errors.push(r.error);
      else {
        images.set(f, r.buf);
        warnings.push(...(r.warnings || []));
      }
    }
    for (const { gen, file: f } of v.scripts) {
      if (images.has(f)) continue;
      const e = byName.get(prefix + f);
      if (!e) {
        errors.push(fmt(MSG.genScriptMissing, { gen, file: f }));
        continue;
      }
      if (e.usize > limits.scriptBytes) {
        errors.push(fmt(MSG.genScriptBig, { file: f, kb: Math.round(limits.scriptBytes / 1024) }));
        continue;
      }
      const r = checkScript(f, await extractToBuffer(file, e, budget, limits.scriptBytes), limits);
      if (r.error) errors.push(r.error);
      else images.set(f, r.buf);
    }
    if (errors.length) throw new PackError(errors[0], 400, { errors: trimErrors(errors) });
    const pack = v.pack;
    const old = metaOf(pack.id) ? loadPack(pack.id) : null;
    // Packs eines Admins (oder mit Code) ersetzen nur Admins
    if (old && !admin) checkManage(pack.id, false);
    if (old && compareVersions(pack.version, old.version) < 0) {
      // ältere Version nur erzwungen und nur von Admins
      if (!force || !admin) throw new PackError(fmt('Installiert ist schon Version {installed} – die hochgeladene ({version}) ist älter.', { installed: old.version, version: pack.version }), 409, { code: 'downgrade', installed: old.version, uploaded: pack.version, canForce: admin });
    }
    // Gesamtgrenzen für alle Packs zusammen
    if (!old && Object.keys(readIndex().packs).length >= limits.maxPacks) throw new PackError(fmt(MSG.tooManyPacks, { max: limits.maxPacks }), 413);
    checkTotal(pack, images, limits);
    await writePack(pack, images, { installedBy: admin ? 'admin' : 'dm' });
    return { pack: summary(pack.id), updated: !!old, previous: old?.version || null, warnings };
  } catch (err) {
    throw zipError(err);
  } finally {
    await fh?.close();
  }
}

// --- Eigene Teile (Einzelteil aus dem Kartenbauer) ---------------------------------------------------------------------

const ownBase = (author) => ({ packFormat: PACK_FORMAT, id: OWN_PACK, name: { de: 'Eigene Teile', en: 'Own pieces' }, version: '1.0.0', author: author || 'Tabletop Forge', categories: [], pieces: [] });
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const numIn = (v, lo, hi) => {
  const n = Number(v);
  return v !== '' && v != null && Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

/**
 * Ein Teil zu „Eigene Teile“ hinzufügen. fields: name, category, w, h (Felder), layer, light (bright, dim, color,
 * flicker). Liefert die Kurzfassung des Packs und die Kennung des Teils.
 */
export async function addOwnPiece({ buf, fileName, fields = {}, author = '', limits = PACK_LIMITS }) {
  const ext = extOf(fileName || '');
  if (!buf?.length || !['svg', 'png', 'webp'].includes(ext)) throw new PackError('Bitte ein Bild auswählen (SVG, PNG oder WebP).');
  const cur = metaOf(OWN_PACK) ? loadPack(OWN_PACK) : null;
  const pack = cur ? structuredClone(cur) : ownBase(str(author, 80));
  if (pack.pieces.length >= SCHEMA.pieces) throw new PackError(fmt('„Eigene Teile“ ist voll (höchstens {max} Teile).', { max: SCHEMA.pieces }));
  const id = `t${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
  const image = `${id}.${ext}`;
  const checked = await checkImage(image, buf);
  if (checked.error) throw new PackError(checked.error);
  const piece = {
    id,
    name: str(fields.name, 60) || 'Teil',
    category: BUILTIN_CATEGORIES.includes(fields.category) ? fields.category : 'furniture',
    size: [numIn(fields.w, 0.1, 40) ?? 1, numIn(fields.h, 0.1, 40) ?? 1],
    images: [image],
    layer: ['rug', 'normal', 'roof'].includes(fields.layer) ? fields.layer : 'normal',
  };
  const bright = numIn(fields.bright, 0, 200);
  const dim = numIn(fields.dim, 0, 200);
  if (bright || dim) piece.light = { bright: bright || 0, dim: dim || 0, color: /^#[0-9a-f]{6}$/i.test(fields.color || '') ? fields.color : '#ffd9a0', flicker: fields.flicker === 'true' || fields.flicker === true };
  pack.pieces.push(piece);
  pack.version = cur ? bumpPatch(cur.version) : '1.0.0';
  const v = validatePack(pack);
  if (!v.ok) throw new PackError(v.errors[0], 400, { errors: trimErrors(v.errors) });
  // vorhandene Bilder übernehmen, das neue dazu
  const images = await ownImages(v.pack, cur);
  images.set(image, checked.buf);
  if (!cur && Object.keys(readIndex().packs).length >= limits.maxPacks) throw new PackError(fmt(MSG.tooManyPacks, { max: limits.maxPacks }), 413);
  checkTotal(v.pack, images, limits);
  await writePack(v.pack, images);
  return { pack: summary(OWN_PACK), piece: id, warnings: checked.warnings || [] };
}

async function ownImages(pack, cur) {
  const images = new Map();
  if (!cur) return images;
  for (const p of pack.pieces) {
    for (const vv of p.variants) {
      const f = path.join(packsDir(), OWN_PACK, ...vv.image.split('/'));
      if (fs.existsSync(f)) images.set(vv.image, await fsp.readFile(f));
    }
  }
  return images;
}

export async function removeOwnPiece(pieceId) {
  const cur = loadPack(OWN_PACK);
  if (!cur || !cur.pieces.some((p) => p.id === pieceId)) throw new PackError('Teil nicht gefunden.', 404);
  const pack = { ...structuredClone(cur), pieces: cur.pieces.filter((p) => p.id !== pieceId), version: bumpPatch(cur.version) };
  if (!pack.pieces.length) return removePack(OWN_PACK).then(() => ({ pack: null }));
  await writePack(pack, await ownImages(pack, cur));
  return { pack: summary(OWN_PACK) };
}

// --- Routen ------------------------------------------------------------------------------------------------------------

/**
 * REST-Schnittstelle. Lesen und Verwalten: angemeldete Personen (Spielleitung und Admin; der Wächter in auth-routes.js
 * lässt Anzeigegeräte nur an die Bilder). onChange(): offene Oberflächen benachrichtigen.
 */
export function installPacks(app, { onChange = () => {}, limits = PACK_LIMITS } = {}) {
  const staff = (req, res, next) => (req.auth?.kind === 'user' || req.auth?.kind === 'open' ? next() : res.status(403).json({ error: 'Nur für die Spielleitung.' }));
  let busy = false;
  const fail = (req, res, err) => {
    if (res.headersSent) return res.destroy();
    if (err instanceof PackError) {
      const lang = langOf(req);
      const errors = err.extra.errors?.map((m) => translate(m, lang));
      return res.status(err.status).json({ error: err.message, ...err.extra, ...(errors ? { errors } : {}) });
    }
    console.error('Asset pack operation failed:', err);
    res.status(500).json({ error: fmt('Pack-Vorgang fehlgeschlagen: {message}', { message: String(err?.message || err) }) });
  };
  const tmpDir = () => path.join(store.DATA_DIR, 'tmp');
  const zipUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        fs.mkdirSync(tmpDir(), { recursive: true });
        cb(null, tmpDir());
      },
      filename: (req, file, cb) => {
        const name = `pack-${randomBytes(8).toString('hex')}.part`;
        req.packTmp = path.join(tmpDir(), name);
        cb(null, name);
      },
    }),
    limits: { fileSize: limits.archiveBytes, files: 1, fields: 4, parts: 5 },
  });
  const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: Math.max(limits.svgBytes, limits.imageBytes), files: 1, fields: 20, parts: 21 } });
  const uploadError = (err, max) => (err.code === 'LIMIT_FILE_SIZE' ? new PackError(fmt('Das Pack ist zu groß (höchstens {mb} MB).', { mb: Math.round(max / MB) }), 413) : new PackError(err.message));
  const lang = (req) => langOf(req);

  app.get('/api/packs', staff, (req, res) => res.json({ packs: listPacks(), limits: { archiveMb: Math.round(limits.archiveBytes / MB) } }));
  app.get('/api/packs/active', staff, (req, res) => res.json({ packs: activePacks() }));

  app.post('/api/packs', staff, (req, res) => {
    if (busy) return res.status(429).json({ error: 'Gerade wird schon ein Pack installiert – bitte gleich noch einmal versuchen.' });
    busy = true;
    zipUpload.single('file')(req, res, async (err) => {
      let result = null;
      let error = null;
      try {
        if (err) throw uploadError(err, limits.archiveBytes);
        if (!req.file) throw new PackError('Bitte eine ZIP-Datei mit pack.json auswählen.');
        // Generatoren (Programmcode) nur von Admins (ohne Konten gilt jeder als Admin, siehe server/auth.js)
        const admin = req.auth?.role === 'admin';
        result = await installZip(req.file.path, { force: req.body?.force === '1' || req.body?.force === 'true', limits, allowCode: admin, admin });
      } catch (e) {
        error = e;
      }
      const tmp = req.file?.path || req.packTmp;
      if (tmp) await fsp.rm(tmp, { force: true }).catch(() => {});
      busy = false;
      if (error) return fail(req, res, error);
      onChange();
      res.status(result.updated ? 200 : 201).json({ ...result, warnings: result.warnings.map((w) => translate(w, lang(req))) });
    });
  });

  app.put('/api/packs/:id', staff, (req, res) => {
    try {
      if (!isPackId(req.params.id)) throw new PackError('Pack nicht gefunden.', 404);
      if (typeof req.body?.enabled !== 'boolean') throw new PackError('Ungültige Anfrage.');
      const pack = setEnabled(req.params.id, req.body.enabled, { admin: req.auth?.role === 'admin' });
      onChange();
      res.json(pack);
    } catch (err) {
      fail(req, res, err);
    }
  });

  app.delete('/api/packs/:id', staff, async (req, res) => {
    try {
      if (!isPackId(req.params.id)) throw new PackError('Pack nicht gefunden.', 404);
      await removePack(req.params.id, { admin: req.auth?.role === 'admin' });
      onChange();
      res.status(204).end();
    } catch (err) {
      fail(req, res, err);
    }
  });

  app.post(`/api/packs/${OWN_PACK}/pieces`, staff, (req, res) => {
    if (busy) return res.status(429).json({ error: 'Gerade wird schon ein Pack installiert – bitte gleich noch einmal versuchen.' });
    busy = true;
    imageUpload.single('image')(req, res, async (err) => {
      try {
        if (err) throw uploadError(err, Math.max(limits.svgBytes, limits.imageBytes));
        const name = req.file ? Buffer.from(req.file.originalname, 'latin1').toString('utf8') : '';
        const result = await addOwnPiece({ buf: req.file?.buffer, fileName: name, fields: req.body || {}, author: req.auth?.name || '', limits });
        onChange();
        res.status(201).json({ ...result, warnings: result.warnings.map((w) => translate(w, lang(req))) });
      } catch (e) {
        fail(req, res, e);
      } finally {
        busy = false;
      }
    });
  });

  app.delete(`/api/packs/${OWN_PACK}/pieces/:pieceId`, staff, async (req, res) => {
    try {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(req.params.pieceId)) throw new PackError('Teil nicht gefunden.', 404);
      const r = await removeOwnPiece(req.params.pieceId);
      onChange();
      res.json(r);
    } catch (err) {
      fail(req, res, err);
    }
  });

  // Skripte der Generatoren: nur die in pack.json genannten, nur für die Spielleitung, als reiner Text (text/plain mit
  // nosniff – kein Browser führt das als Skript oder Seite aus). Der Kartenbauer holt den Text und startet ihn im
  // abgeschotteten Worker (public/js/pack-gen.js).
  app.get('/api/packs/:id/scripts/*', staff, (req, res) => {
    const id = req.params.id;
    const file = req.params[0];
    const meta = metaOf(id);
    const p = meta ? loadPack(id) : null;
    if (!p || !isPackScript(file) || !(p.generators || []).some((g) => g.script === file)) return res.status(404).end();
    const root = path.join(packsDir(), id);
    const full = path.join(root, ...file.split('/'));
    if (!full.startsWith(root + path.sep)) return res.status(404).end();
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', SANDBOX_CSP);
    res.set('Cache-Control', req.query.v === meta.rev ? 'private, max-age=31536000, immutable' : 'no-cache');
    res.type('text/plain; charset=utf-8');
    res.sendFile(full, { dotfiles: 'deny', headers: { 'Content-Type': 'text/plain; charset=utf-8' } }, (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  });

  // Bilder: auch für Anzeigegeräte (Belebung über der Karte), nie als Dokument mit Skripten
  app.get('/api/packs/:id/files/*', (req, res) => {
    const id = req.params.id;
    const file = req.params[0];
    const meta = metaOf(id);
    if (!meta || !isPackFile(file)) return res.status(404).end();
    const root = path.join(packsDir(), id);
    const full = path.join(root, ...file.split('/'));
    if (!full.startsWith(root + path.sep)) return res.status(404).end();
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', SANDBOX_CSP);
    res.set('Cache-Control', req.query.v === meta.rev ? 'private, max-age=31536000, immutable' : 'no-cache');
    res.type(TYPES[extOf(file)]);
    res.sendFile(full, { dotfiles: 'deny' }, (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  });
}
