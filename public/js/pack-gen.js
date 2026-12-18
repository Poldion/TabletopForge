// Kartengeneratoren aus Asset-Packs im Dialog „Karte erzeugen“. Ein Pack-Generator ist fremder Code (nur Admins
// installieren solche Packs): er läuft nie in der Seite, sondern in einem eigenen Web Worker aus /js/pack-sandbox.js
// (server/pack-sandbox.js) – ohne Netz, ohne DOM, ohne Anmeldung, mit Zeitgrenze. Ablauf:
//   1. Skripttext vom Server holen (/api/packs/<id>/scripts/…, reiner Text, höchstens 1 MB)
//   2. Worker starten, { code, input: { params, seed, catalog, lang } } schicken
//   3. erste Antwort annehmen, Worker sofort beenden; nach 20 s ohne Antwort ebenfalls beenden
//   4. Ergebnis mit shared/gen-result.js prüfen und neu aufbauen – erst dann geht es in den Kartenbauer
// Die Generatoren stehen unter der Kennung „pack:<Pack>/<Generator>“ in GENERATORS (gen/index.js), damit Dialog,
// generateScene() und Stegreif › Karte erzeugen sie wie eingebaute Arten behandeln (nicht aber die KI).
import { GENERATORS } from './gen/index.js';
import { tr, tMsg, lang } from './i18n.js';
import { CATALOG } from './mb-assets.js';
import { THEMES } from './mb-themes.js';
import { checkGenResult } from '../../shared/gen-result.js';

export const GEN_TIME_LIMIT_MS = 20000;
const SCRIPT_MAX = 1024 * 1024;
const PREFIX = 'pack:';
const L = (t) => (t ? t[lang] || t.en || t.de || '' : '');

export const isPackGen = (kind) => typeof kind === 'string' && kind.startsWith(PREFIX);

/** Fehler eines Pack-Generators (Meldung schon übersetzt). */
export class PackGenError extends Error {}

const scripts = new Map(); // Adresse → Text
async function loadScript(pack, gen) {
  const url = `${pack.scriptBase}${gen.script.split('/').map(encodeURIComponent).join('/')}?v=${encodeURIComponent(pack.rev)}`;
  if (scripts.has(url)) return scripts.get(url);
  let res;
  try {
    res = await fetch(url, { credentials: 'same-origin' });
  } catch {
    throw new PackGenError(tr('Das Skript des Generators konnte nicht geladen werden.'));
  }
  if (!res.ok) throw new PackGenError(tr('Das Skript des Generators konnte nicht geladen werden.'));
  const text = await res.text();
  if (text.length > SCRIPT_MAX) throw new PackGenError(tr('Das Skript des Generators ist zu groß.'));
  scripts.set(url, text);
  return text;
}

/**
 * Generator im Worker ausführen. Liefert den JSON-Text des Ergebnisses; wirft PackGenError (Zeitgrenze, Skriptfehler,
 * Worker nicht startbar). timeLimit nur für Tests anders.
 */
export function runInSandbox(code, input, { name = 'generator.js', timeLimit = GEN_TIME_LIMIT_MS } = {}) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = new Worker('/js/pack-sandbox.js', { name: 'tf-pack-generator' });
    } catch {
      return reject(new PackGenError(tr('Der Generator konnte nicht gestartet werden.')));
    }
    let done = false;
    const finish = (err, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      worker.terminate();
      if (err) reject(err);
      else resolve(value);
    };
    const timer = setTimeout(() => finish(new PackGenError(tr('Der Generator hat nach {s} Sekunden nicht geantwortet und wurde abgebrochen.', { s: Math.round(timeLimit / 1000) }))), timeLimit);
    worker.onmessage = (ev) => {
      const d = ev.data;
      if (d && d.type === 'done' && typeof d.json === 'string') return finish(null, d.json);
      // Meldungen der Sandbox sind deutsche Schlüssel (en.js); Meldungen des Generators selbst bleiben, wie sie sind
      const msg = d && d.type === 'error' ? tMsg(String(d.message || '').slice(0, 300)) : tr('unbekannte Antwort');
      finish(new PackGenError(tr('Fehler im Generator: {msg}', { msg: d?.where ? `${msg} (${d.where})` : msg })));
    };
    worker.onerror = (ev) => {
      ev.preventDefault?.();
      finish(new PackGenError(tr('Fehler im Generator: {msg}', { msg: String(ev.message || tr('Skript nicht ausführbar')).slice(0, 300) })));
    };
    worker.onmessageerror = () => finish(new PackGenError(tr('Fehler im Generator: {msg}', { msg: tr('unbekannte Antwort') })));
    worker.postMessage({ code, input, name });
  });
}

/**
 * Katalog für den Generator: alle Teile-Kennungen, dazu die Größe (px bei Maßstab 1) der Teile dieses Packs und der
 * in „uses“ genannten. size(t): Größe aus dem Kartenbauer (generateScene).
 */
function catalogFor(pack, gen, size) {
  const keys = Object.keys(CATALOG).filter((t) => !CATALOG[t]?.missing);
  const want = new Set([...(gen.uses || []), ...(pack.pieces || []).map((p) => `${PREFIX}${pack.id}/${p.id}`)]);
  const sizes = {};
  for (const t of want) {
    if (!Object.hasOwn(CATALOG, t)) continue;
    try {
      const s = size(t);
      if (Array.isArray(s) && Number.isFinite(s[0]) && Number.isFinite(s[1])) sizes[t] = [Math.round(s[0]), Math.round(s[1])];
    } catch {
      /* ohne Größe: Vorgabe 70 × 70 im Worker */
    }
  }
  return { keys, sizes };
}

/** Eckdaten eines Pack-Generators im Format von gen/index.js (choice, range, text). */
function toParams(params = []) {
  return params.map((p) => {
    const label = () => L(p.label);
    if (p.type === 'select') return { key: p.id, label, type: 'choice', def: p.default, options: () => p.options.map((o) => [o.value, L(o.label)]) };
    if (p.type === 'bool') return { key: p.id, label, type: 'choice', def: p.default, options: () => [[false, tr('Nein')], [true, tr('Ja')]] };
    if (p.type === 'number') return { key: p.id, label, type: 'range', def: p.default, min: p.min, max: p.max, step: p.step, showValue: true };
    return { key: p.id, label, type: 'text', def: p.default };
  });
}

/** Generator eines Packs ausführen und das Ergebnis prüfen (für generateScene in mb-templates.js). */
async function generateWith(pack, gen, params, o) {
  const code = await loadScript(pack, gen);
  const input = { apiVersion: 1, params, seed: o.seed >>> 0, lang, packId: pack.id, catalog: catalogFor(pack, gen, o.size) };
  const json = await runInSandbox(code, input, { name: gen.script.split('/').pop() });
  const r = checkGenResult(json, { known: (t) => Object.hasOwn(CATALOG, t) && !CATALOG[t]?.missing, uid: o.uid });
  if (!r.ok) throw new PackGenError(tMsg(r.error));
  // Räume einrichten nur mit Themen, die es gibt
  const rooms = r.rooms.filter((x) => Object.hasOwn(THEMES, x.theme));
  return { scene: r.scene, rooms, warnings: r.warnings.map(tMsg) };
}

/** Generatoren der eingeschalteten Packs in GENERATORS eintragen (vorherige Pack-Einträge ersetzen). */
export function registerPackGenerators(packs = []) {
  for (const k of Object.keys(GENERATORS)) if (isPackGen(k)) delete GENERATORS[k];
  let n = 0;
  for (const pack of packs) {
    if (!pack.scriptBase) continue;
    for (const gen of pack.generators || []) {
      const kind = `${PREFIX}${pack.id}/${gen.id}`;
      GENERATORS[kind] = {
        pack: { id: pack.id, name: L(pack.name), version: pack.version },
        label: () => L(gen.name),
        hint: () => [L(gen.description), tr('Aus dem Pack „{name}“ ({version}) – eigener Programmcode, läuft abgeschottet ohne Netz und Anmeldung.', { name: L(pack.name), version: pack.version })].filter(Boolean).join(' '),
        params: toParams(gen.params),
        load: async () => ({ generate: (p, o) => generateWith(pack, gen, p, o) }),
      };
      n++;
    }
  }
  return n;
}
