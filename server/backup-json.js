// JSON aus Sicherungen lesen und prüfen (campaign.json, Szenen des Kartenbauers). Ohne Abhängigkeit vom Speicher,
// damit es auch in einem Worker-Thread läuft (backup-worker.js): Eine kleine, aber sehr dichte Datei (z.B. 20 MB
// „{},{},…“ = Millionen Werte) würde den Server sonst beim Parsen minutenlang blockieren und Gigabytes belegen.
// Deshalb zuerst die Zahl der Werte grob zählen (countValues) und erst dann parsen.

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/** JSON lesen, ohne Schlüssel, mit denen sich Prototypen verbiegen ließen. */
export function parseJson(text) {
  return JSON.parse(text, (k, v) => (FORBIDDEN.has(k) ? undefined : v));
}

export const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Obergrenze für die Zahl der Werte in einem JSON-Dokument einer Sicherung. Echte Kampagnen haben einige zehntausend
 * (große mit viel Nebel und Skizzen einige hunderttausend); mehr als 2 Millionen deutet auf eine präparierte Datei.
 */
export const MAX_VALUES = 2_000_000;

/**
 * Werte im JSON-Text grob zählen, ohne zu parsen: jedes „{“, „[“ und „,“ außerhalb von Zeichenketten (dazu 1).
 * Bricht ab, sobald max überschritten ist (liefert dann max + 1). buf: Buffer oder Uint8Array (UTF-8).
 */
export function countValues(buf, max = MAX_VALUES) {
  let n = 1;
  let inString = false;
  for (let i = 0; i < buf.length; i++) {
    const c = buf[i];
    if (inString) {
      if (c === 0x5c) i++; // \x – nächstes Zeichen überspringen
      else if (c === 0x22) inString = false;
    } else if (c === 0x22) inString = true;
    else if (c === 0x2c || c === 0x7b || c === 0x5b) {
      if (++n > max) return n;
    }
  }
  return n;
}

/** Verschachtelungstiefe begrenzen (sehr tiefe Strukturen könnten später beim Kopieren den Stapel sprengen). */
export function depthOk(v, max = 100) {
  const stack = [[v, 0]];
  while (stack.length) {
    const [x, d] = stack.pop();
    if (d > max) return false;
    if (x && typeof x === 'object') for (const c of Object.values(x)) if (c && typeof c === 'object') stack.push([c, d + 1]);
  }
  return true;
}

const COLLECTIONS = ['adventures', 'sessions', 'assets', 'maps', 'lore', 'creatures', 'encounters'];
const META = ['createdAt', 'updatedAt', 'scopeVersion'];

/**
 * Kampagnenzustand aus einer Sicherung grob prüfen und bereinigen: nur bekannte Bereiche (roots), Sammlungen als
 * Objekte mit Objekt-Einträgen, Name und Texte als Text. Liefert den bereinigten Zustand oder null.
 */
export function cleanCampaign(raw, roots) {
  if (!isObj(raw) || !depthOk(raw)) return null;
  const st = {};
  for (const k of Object.keys(raw)) if (roots.has(k) || META.includes(k)) st[k] = raw[k];
  st.name = typeof st.name === 'string' && st.name.trim() ? st.name.trim().slice(0, 120) : 'Importierte Kampagne';
  st.description = typeof st.description === 'string' ? st.description : '';
  for (const c of COLLECTIONS) {
    if (!isObj(st[c])) st[c] = {};
    for (const [id, v] of Object.entries(st[c])) if (!isObj(v)) delete st[c][id];
  }
  if (!isObj(st.party) || !Array.isArray(st.party.members)) st.party = { ...(isObj(st.party) ? st.party : {}), members: [] };
  st.party.members = st.party.members.filter(isObj);
  if (!isObj(st.initiative) || !isObj(st.initiative.entries)) delete st.initiative;
  if (!isObj(st.display)) delete st.display;
  else for (const k of ['table', 'player']) if (k in st.display && !isObj(st.display[k])) delete st.display[k];
  if (typeof st.notepad !== 'string') delete st.notepad;
  if (!isObj(st.notepadSketch)) delete st.notepadSketch;
  if (st.units !== undefined && !['metric', 'imperial'].includes(st.units)) delete st.units;
  // Regelversion: nur 2014/2024 (fehlt sie, trägt das Laden 2014 ein – shared/rules-version.js)
  if (st.rulesVersion !== undefined && !['2014', '2024'].includes(st.rulesVersion)) delete st.rulesVersion;
  if (st.basalt !== undefined && st.basalt !== null && !isObj(st.basalt)) delete st.basalt;
  for (const k of ['createdAt', 'updatedAt']) if (!Number.isFinite(st[k])) delete st[k];
  if (!Number.isInteger(st.scopeVersion)) delete st.scopeVersion;
  return st;
}

/**
 * Szene des Kartenbauers grob prüfen – wie PUT /api/campaigns/:id/scenes/:mapId (Objekt mit ganzzahligem Raster) plus
 * Tiefe. Bewusst nicht cleanScene (mb-geom.js): das begrenzt Größen und lässt unbekannte Gegenstände weg, die Rundreise
 * Export → Import soll aber genau dieselbe Szene ergeben. Der Kartenbauer ergänzt beim Laden fehlende Listen selbst.
 */
export function checkScene(raw) {
  if (!isObj(raw) || !Number.isInteger(raw.cols) || !Number.isInteger(raw.rows) || raw.cols < 1 || raw.rows < 1 || raw.cols > 10000 || raw.rows > 10000) return false;
  return depthOk(raw);
}

// Meldungen (deutsch; die Oberfläche bzw. der Server übersetzen sie)
export const TOO_DENSE = '{name} enthält zu viele Werte (höchstens {max} Millionen) – keine gültige Sicherung.';
export const NOT_A_CAMPAIGN = 'campaign.json ist keine gültige Kampagne.';

/**
 * Ein JSON-Dokument einer Sicherung lesen und prüfen. kind: 'campaign' (bereinigt mit cleanCampaign; roots: Set der
 * erlaubten Bereiche) oder 'scene' (checkScene). Liefert:
 *   campaign: { ok, error?, body, name, mapIds, assetFiles } – body: JSON ohne id/name/updatedAt (die setzt der Import)
 *   scene:    { ok, error?, body }
 * Wirft nie; Fehler stehen in error.
 */
export function readBackupJson(buf, { kind, roots, name = kind === 'scene' ? 'Szene' : 'campaign.json', maxValues = MAX_VALUES }) {
  if (countValues(buf, maxValues) > maxValues) {
    return { ok: false, error: TOO_DENSE.replace('{name}', name).replace('{max}', String(maxValues / 1e6)) };
  }
  let raw = null;
  try {
    raw = parseJson(Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength).toString('utf8').replace(/^﻿/, ''));
  } catch {
    raw = null;
  }
  if (kind === 'scene') return checkScene(raw) ? { ok: true, body: JSON.stringify(raw) } : { ok: false };
  const st = cleanCampaign(raw, roots);
  if (!st) return { ok: false, error: NOT_A_CAMPAIGN };
  const out = { ok: true, name: st.name, mapIds: Object.keys(st.maps), assetFiles: [] };
  for (const a of Object.values(st.assets)) if (typeof a.file === 'string' && a.file) out.assetFiles.push(a.file.split(/[\\/]/).pop());
  delete st.id;
  delete st.name;
  delete st.updatedAt;
  out.body = JSON.stringify(st);
  return out;
}
