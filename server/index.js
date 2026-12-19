import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { Server } from 'socket.io';
import * as store from './store.js';
import * as kiosks from './kiosks.js';
import * as kioskUpdates from './kiosk-updates.js';
import * as wled from './wled.js';
import * as ai from './ai.js';
import * as basalt from './basalt.js';
import * as guest from './guest.js';
import * as follow from './follow.js';
import qrcode from 'qrcode-generator';
import * as auth from './auth.js';
import { installAuth, socketAuth } from './auth-routes.js';
import * as i18n from './i18n.js';
import { validPath } from '../shared/ops.js';
import { checkTable, sanitizeTable } from '../shared/calibration.js';
import { cleanRender } from '../shared/devices.js';
import { RULES_VERSIONS } from '../shared/rules-version.js';
import { createDemoCampaign } from './demo/demo.js';
import { installBackup, importLimits } from './backup.js';
import { installPacks } from './packs.js';
import { installSandbox } from './pack-sandbox.js';
import { installMcp } from './mcp.js';
import { parseTrustProxy, trustProxyWarning, parseHostList, hostEntry } from './network.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || 200;
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

// Top-Level-Schlüssel, die Clients per Op verändern dürfen.
const WRITABLE_ROOTS = new Set([
  'name',
  'description',
  'adventures',
  'sessions',
  'assets',
  'maps',
  'lore',
  'creatures',
  'encounters',
  'party',
  'notepad',
  'notepadSketch',
  'initiative',
  'display',
  'units',
  'basalt',
  'rulesVersion', // Regelversion 2014/2024 der Kampagne (shared/rules-version.js)
]);

const app = express();
// Groß-/Kleinschreibung zählt: sonst träfe /API/… die Routen von /api/…, ohne dass der Anmelde-Wächter (der /api/
// erwartet) sie als Schnittstelle erkennt. Muss vor dem ersten app.use stehen (Express legt dann den Router an).
app.set('case sensitive routing', true);
app.disable('x-powered-by');
const server = http.createServer(app);
// Große Uploads (Kampagnen-Import, Kiosk-Updates) über langsames WLAN dürfen länger dauern als die 5 Minuten, die Node
// sonst für eine ganze Anfrage erlaubt (die Kopfzeilen müssen weiter nach 60 s da sein)
server.requestTimeout = 2 * 60 * 60 * 1000;
const io = new Server(server, { maxHttpBufferSize: 5e6 });

// Fehlermeldungen in der Sprache des Browsers (vor dem JSON-Parser, damit auch dessen Fehler übersetzt werden)
app.use(i18n.middleware);
// Heartbeats der Kiosk-Agenten kommen ohne Anmeldung – nur kleine Meldungen annehmen
app.use('/api/kiosks/heartbeat', express.json({ limit: '64kb' }));
app.use(express.json({ limit: '5mb' }));
// Anmeldung: vor allen Seiten und Schnittstellen. Nach jeder Änderung (Freigabe entzogen, Konto gelöscht, neues
// Passwort …) offene Verbindungen neu prüfen – ungültige werden getrennt, die Seite landet dann bei Anmeldung/Kopplung.
function recheckSockets() {
  for (const s of io.sockets.sockets.values()) {
    if (!auth.resolve(auth.tokenFromCookie(s.handshake.headers.cookie))) s.disconnect(true);
  }
}
installAuth(app, {
  kiosks,
  devicePresence: () => devicePresence(),
  onChange: () => {
    io.to('staff').emit('kiosks');
    recheckSockets();
    // Konto gelöscht: Anzeigen, die ihm folgten, zeigen den Warteschirm
    for (const token of follow.prune()) dropFollow(token);
  },
});
// Oberfläche immer neu validieren, damit nach Updates keine alten Skripte aus dem Cache laufen
const noCache = { setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') };
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'], ...noCache }));
app.use('/shared', express.static(path.join(ROOT, 'shared'), noCache));

app.get('/api/version', (req, res) => res.json({ version: VERSION }));

// Einstellungen › System: Version und Serverwerte nur zum Ansehen (nur Admins – Datenordner und Netzwerte gehen
// Spielleitungen nichts an). Geheimnisse (SETUP_CODE, Schlüssel) stehen nie darin; geändert wird über die Umgebung.
app.get('/api/system/info', techRoute, (req, res) => {
  const env = process.env;
  const trust = String(env.TRUST_PROXY ?? '').trim();
  const allowed = String(env.ALLOWED_HOSTS ?? '').trim();
  res.json({
    version: VERSION,
    node: process.version,
    port: PORT,
    dataDir: store.DATA_DIR,
    maxUploadMb: MAX_UPLOAD_MB,
    maxImportMb: Math.round(importLimits(MAX_UPLOAD_MB).archiveBytes / (1024 * 1024)),
    trustProxy: { value: trust, effective: String(parseTrustProxy(trust)), warning: !!trustProxyWarning(trust) },
    // Die Hostprüfung gilt nur, solange es noch kein Konto gibt (offener Betrieb)
    allowedHosts: { value: allowed, hosts: parseHostList(allowed).map(hostEntry).filter(Boolean), active: !auth.active() },
    publicUrl: String(env.PUBLIC_URL ?? '').trim(),
    accounts: auth.active(),
    kioskUpdateKey: !!String(env.KIOSK_UPDATE_PUBKEY ?? '').trim(),
  });
});

function campaignOr404(req, res) {
  const st = store.getCampaign(req.params.id);
  if (!st) res.status(404).json({ error: 'Kampagne nicht gefunden' });
  return st;
}

/**
 * Abenteuer, in dem die Oberfläche gerade arbeitet (Kopfzeile X-Adventure): neu angelegte Dateien gehören dazu.
 * Liefert { adventureIds } zum Einmischen oder ein leeres Objekt.
 */
function adventureOf(req, st) {
  const a = String(req.get('x-adventure') || '');
  return a && st?.adventures?.[a] ? { adventureIds: [a] } : {};
}

/**
 * LED-Stimmung nachziehen – nur für die Kampagne, die gerade am Tisch läuft: Hängen Anzeigegeräte an einer Kampagne,
 * zählen nur deren Änderungen (sonst sprängen die LEDs, wenn nebenher eine andere Kampagne vorbereitet wird). Ohne
 * verbundene Anzeigen gilt wie bisher die zuletzt geänderte.
 */
function ledUpdate(id) {
  const rooms = io.sockets.adapter.rooms;
  if (!rooms.get(devRoom(id))?.size) {
    for (const [name, members] of rooms) if (name.endsWith(':dev') && members.size) return;
  }
  wled.update(store.getCampaign(id));
}

/** Wendet serverseitig erzeugte Ops an und verteilt sie an alle Clients der Kampagne. */
function broadcast(id, ops) {
  if (store.commit(id, ops)) {
    io.to(id).emit('ops', ops);
    emitToDevices(id, ops);
    ledUpdate(id);
  }
}

// --- Anzeigegeräte: nur, was eine Anzeige zum Darstellen braucht ------------------------------
// Gekoppelte Geräte (Spieltisch, Spieler-Display, Kiosk) bekommen eine gekürzte Sicht auf die Kampagne: Karten, Bilder,
// Anzeige-Einstellungen und Initiative ganz; von Sessions und Lore nur den Eintrag, den die Anzeige gerade zeigt
// (und davon nur die Felder, die table.js/player.js und die Szenen-Überlagerung – activeSceneOverlay – lesen). Notizblock, Encounter, Kreaturen, Gruppe usw. fehlen.
// Geräte sitzen dafür in einem eigenen Raum (<Kampagne>:dev) und bekommen Ops gefiltert.
const devRoom = (id) => `${id}:dev`;
const DEVICE_ROOTS = new Set(['name', 'units', 'display', 'maps', 'assets', 'initiative']);
const DEVICE_META = ['id', 'createdAt', 'updatedAt', 'scopeVersion'];
// Leere Platzhalter für den Rest – Anzeigecode, der darüber läuft, findet dieselbe Form wie sonst
const DEVICE_BLANK = () => ({ description: '', adventures: {}, creatures: {}, encounters: {}, party: { members: [] }, notepad: '', notepadSketch: {} });

/**
 * Gezeigte Session und gezeigter Lore-Eintrag, auf die gelesenen Felder gekürzt. Dazu die Spieler, die in der Session
 * fehlen – nur ID, Name und Token-Bild, damit die Anzeigen deren Figuren ausblenden können (absentTokenIds).
 */
function deviceShown(st) {
  const sid = st.display?.sessionId;
  const s = sid != null ? st.sessions?.[sid] : null;
  const lid = st.display?.player?.loreId;
  const l = lid != null ? st.lore?.[lid] : null;
  const ok = s && typeof s === 'object';
  const gone = new Set(ok && Array.isArray(s.absentIds) ? s.absentIds.filter((id) => typeof id === 'string') : []);
  const members = Array.isArray(st.party?.members) ? st.party.members : [];
  const away = gone.size ? members.filter((m) => m && typeof m === 'object' && gone.has(m.id)).map((m) => ({ id: m.id, name: typeof m.name === 'string' ? m.name : '', tokenAssetId: m.tokenAssetId ?? null })) : [];
  return {
    sessions: ok ? { [sid]: { id: s.id, mapIds: s.mapIds || [], assetIds: s.assetIds || [], currentSceneId: s.currentSceneId ?? null, ...(away.length ? { absentIds: away.map((m) => m.id) } : {}) } } : {},
    lore: l && typeof l === 'object' ? { [lid]: { id: l.id, title: l.title, content: l.content } } : {},
    party: { members: away },
  };
}

/** Kampagnenzustand für ein Anzeigegerät. */
function deviceState(st) {
  const out = DEVICE_BLANK();
  for (const k of DEVICE_META) if (st[k] !== undefined) out[k] = st[k];
  for (const k of DEVICE_ROOTS) if (st[k] !== undefined) out[k] = st[k];
  return Object.assign(out, deviceShown(st));
}

const deviceShownSent = new Map(); // Kampagne → { sessions, lore, party } (JSON) – was die Geräte zuletzt bekommen haben

/** Ops für Geräte: erlaubte Bereiche unverändert; ändert sich der gezeigte Lore-/Session-Eintrag, kommt er neu. */
function opsForDevices(id, ops) {
  const out = ops.filter((op) => DEVICE_ROOTS.has(op.p[0]));
  if (ops.some((op) => op.p[0] === 'display' || op.p[0] === 'sessions' || op.p[0] === 'lore' || op.p[0] === 'party')) {
    const st = store.getCampaign(id);
    if (st) {
      const shown = deviceShown(st);
      const sent = deviceShownSent.get(id) || {};
      const now = {};
      for (const key of ['sessions', 'lore', 'party']) {
        now[key] = JSON.stringify(shown[key]);
        if (now[key] !== sent[key]) out.push({ t: 'set', p: [key], v: shown[key] });
      }
      deviceShownSent.set(id, now);
    }
  }
  return out;
}

/** Geänderte Ops an die Anzeigegeräte der Kampagne (except: Socket, der sie selbst geschickt hat). */
function emitToDevices(id, ops, except = null) {
  if (!io.sockets.adapter.rooms.get(devRoom(id))?.size) return;
  const out = opsForDevices(id, ops);
  if (!out.length) return;
  (except ? except.to(devRoom(id)) : io.to(devRoom(id))).emit('ops', out);
}

/** Serialisierte Größe eines Ops; Binärdaten (Buffer, ArrayBuffer) gelten als unzulässig (Infinity). */
function plainSize(v) {
  try {
    return (
      JSON.stringify(v, function (k, x) {
        const raw = this[k];
        if (raw instanceof ArrayBuffer || ArrayBuffer.isView(raw)) throw new TypeError('binary');
        return x;
      })?.length ?? 0
    );
  } catch {
    return Infinity;
  }
}
const MAX_OP_CHARS = 5e6;

// Was eine Tischanzeige melden darf: ihren eigenen sichtbaren Ausschnitt (Rahmen in der DM-Ansicht), sonst nichts
const isView = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Number.isFinite(v.w) && Number.isFinite(v.h) && Math.abs(v.w) <= 1e5 && Math.abs(v.h) <= 1e5 && (v.label == null || typeof v.label === 'string');
const cleanView = (v) => ({ w: v.w, h: v.h, label: String(v.label || '').slice(0, 80) });

/** Op eines Anzeigegeräts prüfen und auf das Erlaubte zurechtschneiden (null = verwerfen). */
function deviceOp(socket, st, op) {
  const p = op?.p;
  if (!Array.isArray(p) || p[0] !== 'display' || p[1] !== 'table' || p[2] !== 'views') return null;
  const views = ['display', 'table', 'views'];
  if (p.length === 4 && p[3] === socket.id) {
    if (op.t === 'del') return { t: 'del', p: [...views, socket.id] };
    if (op.t === 'set' && isView(op.v)) return { t: 'set', p: [...views, socket.id], v: cleanView(op.v) };
    return null;
  }
  // table.js legt „views“ als Ganzes an, wenn es fehlt – dann nur mit dem eigenen Eintrag
  if (p.length === 3 && op.t === 'set' && op.v && typeof op.v === 'object' && Object.keys(op.v).length === 1 && isView(op.v[socket.id])) {
    const cur = st?.display?.table?.views;
    const own = cleanView(op.v[socket.id]);
    if (cur && typeof cur === 'object' && !Array.isArray(cur)) return { t: 'set', p: [...views, socket.id], v: own };
    return { t: 'set', p: views, v: { [socket.id]: own } };
  }
  return null;
}

// Texte der Kampagne selbst (Startseite zeigt sie) – nur als Text, nie als Objekt
const TEXT_ROOTS = new Set(['name', 'description']);

/** Op einer Person prüfen: erlaubter Bereich, Name/Beschreibung nur als Text, begrenzte Größe, keine Binärdaten. */
function personOpOk(op) {
  if (!op || typeof op !== 'object' || !validPath(op.p) || !WRITABLE_ROOTS.has(op.p[0])) return false;
  if (op.p.length === 1 && TEXT_ROOTS.has(op.p[0]) && !(op.t === 'set' && typeof op.v === 'string')) return false;
  // Regelversion nur als ganzer Wert 2014/2024 (Reise-Routen und Regeln lesen sie)
  if (op.p[0] === 'rulesVersion' && !(op.p.length === 1 && op.t === 'set' && RULES_VERSIONS.includes(op.v))) return false;
  return plainSize(op) <= MAX_OP_CHARS;
}

// --- Kampagnen ---------------------------------------------------------------

app.get('/api/campaigns', (req, res) => res.json(store.listCampaigns()));

app.post('/api/campaigns', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 120);
  const st = store.createCampaign(name || 'Neue Kampagne');
  // Neue Kampagne: Einheiten und Anzeigesprache passend zur Sprache der Person, die sie anlegt
  const lang = i18n.langOf(req);
  const units = ['metric', 'imperial'].includes(req.body?.units) ? req.body.units : lang === 'de' ? 'metric' : 'imperial';
  store.commit(st.id, [{ t: 'set', p: ['units'], v: units }, { t: 'set', p: ['display', 'lang'], v: lang }]);
  res.status(201).json({ id: st.id, name: st.name });
});

app.get('/api/campaigns/:id', (req, res) => {
  const st = campaignOr404(req, res);
  if (st) res.json(st);
});

app.delete('/api/campaigns/:id', (req, res) => {
  if (!store.deleteCampaign(req.params.id)) return res.status(404).end();
  fs.rmSync(path.join(store.DATA_DIR, 'cache', path.basename(req.params.id)), { recursive: true, force: true });
  io.to([req.params.id, devRoom(req.params.id)]).emit('campaign-deleted');
  deviceShownSent.delete(req.params.id);
  // Kiosks, die einer Spielleitung folgen, zeigten evtl. diese Kampagne: Verwaltung auffrischen
  if (kiosks.all().some((k) => k.display.follow)) io.to('staff').emit('kiosks');
  res.status(204).end();
});

// Sicherung: Export als ZIP mit allen Dateien, Import als neue Kampagne, „Als Vorlage duplizieren“ (server/backup.js)
installBackup(app, { version: VERSION, maxUploadMb: MAX_UPLOAD_MB, roots: WRITABLE_ROOTS });

// Asset-Packs für den Kartenbauer (server/packs.js): gelten für alle Kampagnen; offene Kartenbauer laden sie neu
installPacks(app, { onChange: () => io.to('staff').emit('packs') });
// Worker-Skript, in dem der Kartenbauer Generatoren aus Packs abgeschottet ausführt (server/pack-sandbox.js)
installSandbox(app);
// MCP-Schnittstelle für Sprachmodelle: Karten lesen und bauen per API-Schlüssel (server/mcp.js). Offene Kartenbauer
// laden den Bauplan neu, wenn er von dort geändert wurde (Ereignis „scene“).
installMcp(app, {
  version: VERSION,
  sceneFile: (cid, mapId) => sceneFile(cid, mapId),
  broadcast: (cid, ops) => broadcast(cid, ops),
  notifyScene: (cid, mapId) => io.to(cid).emit('scene', { mapId }),
});

// --- Dateien -----------------------------------------------------------------

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = store.uploadsDir(req.params.id);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path
        .extname(file.originalname)
        .toLowerCase()
        .replace(/[^.a-z0-9]/g, '')
        .slice(0, 10);
      cb(null, store.newId() + ext);
    },
  }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

app.post('/api/campaigns/:id/assets', (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  const scope = adventureOf(req, st);
  upload.array('files', 50)(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const ops = [];
    const created = [];
    for (const f of req.files || []) {
      // multer liefert die Originalnamen latin1-kodiert
      const original = Buffer.from(f.originalname, 'latin1').toString('utf8');
      const asset = {
        id: path.parse(f.filename).name,
        name: path.parse(original).name.slice(0, 120),
        file: f.filename,
        mime: f.mimetype,
        size: f.size,
        kind: f.mimetype.startsWith('image/') ? 'image' : 'document',
        createdAt: Date.now(),
        ...scope,
      };
      created.push(asset);
      ops.push({ t: 'set', p: ['assets', asset.id], v: asset });
    }
    broadcast(req.params.id, ops);
    res.status(201).json(created);
  });
});

// Bild aus der Monster-Datenbank (Open5e) übernehmen – nur von dort, damit der Server keine beliebigen
// Adressen abruft. Wird beim Import einer Kreatur als Porträt/Token-Bild genutzt.
const IMAGE_HOSTS = new Set(['api.open5e.com', 'open5e.com', 'www.open5e.com']);
const IMAGE_EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };

app.post('/api/campaigns/:id/assets/from-url', async (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  let url;
  try {
    url = new URL(String(req.body?.url || '').replace(/^http:\/\//, 'https://'));
  } catch {
    return res.status(400).json({ error: 'Ungültige Bild-Adresse' });
  }
  if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) return res.status(400).json({ error: 'Nur Bilder aus der Monster-Datenbank (Open5e) möglich' });
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const mime = String(r.headers.get('content-type') || '').split(';')[0].trim();
    if (!r.ok || !IMAGE_EXT[mime]) return res.status(502).json({ error: `Bild nicht abrufbar (${r.status})` });
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 15 * 1024 * 1024) return res.status(400).json({ error: 'Bild zu groß' });
    const dir = store.uploadsDir(st.id);
    fs.mkdirSync(dir, { recursive: true });
    const file = store.newId() + IMAGE_EXT[mime];
    fs.writeFileSync(path.join(dir, file), buf);
    const asset = {
      id: path.parse(file).name,
      name: String(req.body?.name || path.parse(url.pathname).name).slice(0, 120),
      file,
      mime,
      size: buf.length,
      kind: 'image',
      createdAt: Date.now(),
      ...adventureOf(req, st),
    };
    broadcast(st.id, [{ t: 'set', p: ['assets', asset.id], v: asset }]);
    res.status(201).json(asset);
  } catch (err) {
    res.status(502).json({ error: `Bild nicht abrufbar (${err.message})` });
  }
});

app.delete('/api/campaigns/:id/assets/:assetId', (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  const asset = st.assets[req.params.assetId];
  if (!asset) return res.status(404).end();
  fs.rmSync(path.join(store.uploadsDir(st.id), path.basename(asset.file)), { force: true });
  removeVariants(st.id, path.basename(asset.file));
  broadcast(st.id, [{ t: 'del', p: ['assets', asset.id] }]);
  res.status(204).end();
});

// Verkleinerte Fassungen großer Bilder (?w=2048): schwache Anzeigegeräte (Pi Zero) laden nur so viel,
// wie sie wirklich darstellen – eine 4096er-Karte belegt entpackt sonst ~48 MB Arbeitsspeicher.
// Erlaubt: Breiten in 128er-Schritten – so kann die Anzeige genau die Auflösung anfordern, die sie braucht
const isVariantWidth = (w) => Number.isInteger(w) && w >= 256 && w <= 4096 && w % 128 === 0;
const variantJobs = new Map(); // Ziel-Datei -> laufende Erzeugung

function removeVariants(campaignId, fileName) {
  const dir = path.join(store.DATA_DIR, 'cache', campaignId);
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) if (f.startsWith(`${fileName}.w`)) fs.rmSync(path.join(dir, f), { force: true });
}

async function imageVariant(campaignId, fileName, width) {
  const src = path.join(store.uploadsDir(campaignId), fileName);
  const dir = path.join(store.DATA_DIR, 'cache', campaignId);
  // JPEG für Karten ohne Transparenz (dekodiert auf dem Pi deutlich schneller), sonst WebP
  for (const ext of ['jpg', 'webp']) {
    const done = path.join(dir, `${fileName}.w${width}.${ext}`);
    if (fs.existsSync(done)) return done;
  }
  const key = path.join(dir, `${fileName}.w${width}`);
  if (!variantJobs.has(key)) {
    const job = (async () => {
      const { default: sharp } = await import('sharp');
      const meta = await sharp(src).metadata();
      if (!meta.width || meta.width <= width) return src; // Original ist schon klein genug
      fs.mkdirSync(dir, { recursive: true });
      // Viele PNG-Karten haben einen Alphakanal, ohne transparent zu sein – dann ebenfalls JPEG
      const transparent = meta.hasAlpha && !(await sharp(src).stats()).isOpaque;
      const out = `${key}.${transparent ? 'webp' : 'jpg'}`;
      const tmp = `${out}.${process.pid}.tmp`;
      const img = sharp(src).resize({ width, withoutEnlargement: true });
      await (transparent ? img.webp({ quality: 88 }) : img.flatten({ background: '#000' }).jpeg({ quality: 88, mozjpeg: true })).toFile(tmp);
      fs.renameSync(tmp, out);
      return out;
    })().finally(() => variantJobs.delete(key));
    variantJobs.set(key, job);
  }
  return variantJobs.get(key);
}

// Hochgeladene Dateien und Anhänge liegen auf derselben Herkunft wie die App: Was ein Browser als Dokument öffnen und
// darin Skripte ausführen könnte (HTML, SVG, XML …), läuft nur in einer Sandbox ohne Skripte (eigene, leere Herkunft).
// Bilder, PDFs, Audio, Video und Text bleiben unverändert (als <img> eingebundene SVGs ebenso).
const SAFE_INLINE = /^(png|jpe?g|webp|gif|avif|bmp|ico|pdf|txt|mp3|ogg|oga|opus|wav|m4a|aac|flac|mp4|m4v|webm|mov)$/;
const SANDBOX_CSP = "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'";
function uploadHeaders(res, fileName) {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  res.set('X-Content-Type-Options', 'nosniff');
  if (SAFE_INLINE.test(ext)) return;
  res.set('Content-Security-Policy', SANDBOX_CSP);
  // Skripte und Stylesheets nie als solche ausliefern (sonst ließen sie sich in eine Seite dieser Herkunft laden)
  if (/^(js|mjs|cjs|css|wasm)$/.test(ext)) res.attachment().type('application/octet-stream');
}

app.get('/files/:id/:file', async (req, res) => {
  if (!store.getCampaign(req.params.id)) return res.status(404).end();
  const name = path.basename(req.params.file);
  uploadHeaders(res, name);
  let file = path.join(store.uploadsDir(req.params.id), name);
  const w = Number(req.query.w);
  if (isVariantWidth(w) && /\.(jpe?g|png|webp)$/i.test(name) && fs.existsSync(file)) {
    try {
      file = await imageVariant(req.params.id, name, w);
    } catch (err) {
      console.warn('Image variant failed:', name, w, err.message); // dann eben das Original
    }
  }
  res.sendFile(file, { maxAge: '7d', immutable: true }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

// --- Kartenbauer: Szenen ------------------------------------------------------
// Die Szene einer gebauten Karte (Gelände, Räume, Gegenstände) liegt als eigene Datei neben der Kampagne – nicht im
// laufend abgeglichenen Zustand: Spieltisch und Spieler-Display brauchen nur das fertige Kartenbild.

const isSceneId = (id) => /^[a-z0-9]{6,32}$/i.test(id);
const sceneFile = (cid, mapId) => path.join(store.campaignDir(cid), 'scenes', `${mapId}.json`);

app.get('/api/campaigns/:id/scenes/:mapId', (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  const file = isSceneId(req.params.mapId) ? sceneFile(st.id, req.params.mapId) : null;
  if (!file || !fs.existsSync(file)) {
    // Noch kein Bauplan (neue Karte im Kartenbauer): kein Fehler, sondern „leer“ – der Kartenbauer beginnt dann mit
    // Vorlage oder leerer Szene (sonst stünde bei jeder neuen Karte ein 404 in der Konsole). Nicht an die Karte im
    // Zustand gebunden: die eben angelegte Karte kann den Server noch nicht erreicht haben (Speichern prüft sie).
    if (file) return res.status(204).end();
    return res.status(404).json({ error: 'Szene nicht gefunden' });
  }
  res.type('json').send(fs.readFileSync(file));
});

app.put('/api/campaigns/:id/scenes/:mapId', (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  const scene = req.body;
  if (!isSceneId(req.params.mapId) || !st.maps[req.params.mapId]) return res.status(404).json({ error: 'Karte nicht gefunden' });
  if (!scene || typeof scene !== 'object' || Array.isArray(scene) || !Number.isInteger(scene.cols) || !Number.isInteger(scene.rows)) return res.status(400).json({ error: 'Ungültige Szene' });
  const file = sceneFile(st.id, req.params.mapId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(scene));
  fs.renameSync(tmp, file);
  res.status(204).end();
});

app.delete('/api/campaigns/:id/scenes/:mapId', (req, res) => {
  if (!campaignOr404(req, res)) return;
  if (isSceneId(req.params.mapId)) fs.rmSync(sceneFile(req.params.id, req.params.mapId), { force: true });
  res.status(204).end();
});

// --- SRD-Monster über Open5e (frei lizenzierte 5e-Daten) ---------------------

const OPEN5E = 'https://api.open5e.com/v1/monsters/';
const PAGE_SIZE = 30;
const srdCache = new Map(); // URL -> { at, data }

async function open5e(params) {
  const url = `${OPEN5E}?${new URLSearchParams(params)}`;
  const hit = srdCache.get(url);
  if (hit && Date.now() - hit.at < 60 * 60 * 1000) return hit.data;
  const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`Open5e antwortet mit ${r.status}`);
  const data = await r.json();
  srdCache.set(url, { at: Date.now(), data });
  if (srdCache.size > 300) srdCache.delete(srdCache.keys().next().value);
  return data;
}

const srdError = (res, err) => res.status(502).json({ error: `Monster-Datenbank nicht erreichbar (${err.message}). Hat der Server Internetzugang?` });

/**
 * Suche mit Filtern: q (Name, englisch), source (srd|all), type, crMin, crMax, sort (name|cr), page.
 * Ohne Suchbegriff wird nach Filtern geblättert.
 */
app.get('/api/srd/monsters', async (req, res) => {
  const q = String(req.query.q ?? req.query.search ?? '').trim().slice(0, 80);
  const page = Math.max(0, Number(req.query.page) || 0);
  const params = { limit: PAGE_SIZE, offset: page * PAGE_SIZE, ordering: req.query.sort === 'cr' ? 'cr' : 'name' };
  if (req.query.source !== 'all') params.document__slug = 'wotc-srd';
  if (req.query.type) params.type = String(req.query.type).slice(0, 40);
  if (req.query.crMin !== undefined && req.query.crMin !== '') params.cr__gte = Number(req.query.crMin);
  if (req.query.crMax !== undefined && req.query.crMax !== '') params.cr__lte = Number(req.query.crMax);
  try {
    let data;
    if (q) {
      // Zuerst im Namen suchen (präzise), sonst Volltextsuche als Rückfall
      data = await open5e({ ...params, name__icontains: q });
      if (!data.count) data = await open5e({ ...params, search: q });
    } else {
      data = await open5e(params);
    }
    res.json({ results: data.results || [], count: data.count || 0, hasMore: !!data.next });
  } catch (err) {
    srdError(res, err);
  }
});

app.get('/api/srd/monster/:slug', async (req, res) => {
  try {
    const r = await fetch(`${OPEN5E}${encodeURIComponent(req.params.slug)}/`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return res.status(r.status === 404 ? 404 : 502).json({ error: 'Nicht gefunden' });
    res.json(await r.json());
  } catch (err) {
    srdError(res, err);
  }
});

// --- „Folgt mir“: Anzeigen zeigen die Kampagne, die die Spielleitung gerade offen hat -------------------------------
// Link je Konto: /table.html?follow=<Kennung> bzw. /player.html?follow=<Kennung>. Die Anzeige fragt beim Start, welche
// Kampagne dahintersteht, und meldet sich per Socket für Änderungen an (Raum follow:<Kennung>).

const followRoom = (token) => `follow:${token}`;
/** Anzeigen dieser Kennung über ihr (neues) Ziel informieren. */
const pushFollow = (token) => io.to(followRoom(token)).emit('follow-target', follow.resolve(token));
/** Kennung gilt nicht mehr (erneuert, Konto gelöscht): Anzeigen zeigen den Warteschirm. */
function dropFollow(token) {
  io.to(followRoom(token)).emit('follow-target', { state: 'unknown', campaignId: null, campaign: null, account: null });
  io.in(followRoom(token)).socketsLeave(followRoom(token));
}
/** Kiosk-Verwaltung auffrischen, wenn ein Kiosk diesem Besitzer folgt (sie zeigt, was dort gerade läuft). */
function kiosksFollowing(owner) {
  if (kiosks.all().some((k) => k.display.follow === owner)) io.to('staff').emit('kiosks');
}

/** Eigener Link der angemeldeten Person (offener Betrieb: der gemeinsame). */
function ownFollow(req, res) {
  const owner = follow.ownerOf(req.auth);
  const link = owner ? follow.linkFor(owner) : null;
  if (!link) res.status(403).json({ error: 'Nur für die Spielleitung.' });
  return link && { owner, link };
}
const followJson = (link) => ({ ...link, open: !auth.active() });

app.get('/api/follow', (req, res) => {
  const f = ownFollow(req, res);
  if (f) res.json(followJson(f.link));
});

// Neue Kennung: alte Links (und Anzeigen, die sie nutzen) gelten nicht mehr
app.post('/api/follow/renew', (req, res) => {
  const f = ownFollow(req, res);
  if (!f) return;
  const r = follow.renew(f.owner);
  dropFollow(r.oldToken);
  res.json(followJson(follow.linkFor(f.owner)));
});

/**
 * Alle offenen Seiten dieses Besitzers (Spielleitung, Einstellungen; ohne Konten alle) über Ziel und „Anzeigen
 * festhalten“ informieren – das Schloss am Chip „Anzeigen“ und das Schnellmenü stimmen so auf allen Geräten des Kontos.
 */
function emitFollowState(owner) {
  const link = follow.linkFor(owner);
  if (!link) return;
  // ohne die Kennung (die kennen die Seiten schon über GET /api/follow)
  const state = { state: link.state, campaignId: link.campaignId, campaign: link.campaign, account: link.account, held: link.held };
  for (const s of io.sockets.sockets.values()) {
    const a = s.data.auth;
    if (a && a.kind !== 'device' && follow.ownerOf(a) === owner) s.emit('follow-state', state);
  }
}

// dm.html meldet die geöffnete Kampagne (beim Öffnen und wenn ihr Tab wieder nach vorn kommt). Bei festgehaltenen
// Anzeigen ändert das nichts (follow.opened).
app.post('/api/follow/opened', (req, res) => {
  const f = ownFollow(req, res);
  if (!f) return;
  const token = follow.opened(f.owner, String(req.body?.campaignId || ''));
  if (token) {
    pushFollow(token);
    kiosksFollowing(f.owner);
    emitFollowState(f.owner);
  }
  res.status(204).end();
});

// „Anzeigen festhalten“ (Frage 9): { held: true|false, campaignId?: zugleich diese Kampagne zeigen }. Gilt für das
// Konto (ohne Konten für das gemeinsame Ziel) und damit auch für Kiosks, die ihm folgen.
app.post('/api/follow/hold', (req, res) => {
  const f = ownFollow(req, res);
  if (!f) return;
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (typeof b.held !== 'boolean') return res.status(400).json({ error: 'Ungültige Anfrage' });
  const r = follow.setHeld(f.owner, b.held, b.campaignId ? String(b.campaignId) : null);
  if (r.changed) {
    pushFollow(r.token);
    kiosksFollowing(f.owner);
  }
  emitFollowState(f.owner);
  res.json(followJson(follow.linkFor(f.owner)));
});

app.get('/api/follow/qr.svg', (req, res) => {
  const f = ownFollow(req, res);
  if (!f) return;
  const page = req.query.page === 'player' ? 'player' : 'table';
  const qr = qrcode(0, 'M');
  qr.addData(`${publicBase(req)}/${page}.html?follow=${encodeURIComponent(f.link.token)}`);
  qr.make();
  res.type('image/svg+xml').set('Cache-Control', 'no-store').send(qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true }));
});

// Wem ein Kiosk folgen kann (Konten; ohne Konten das gemeinsame Ziel)
app.get('/api/follow/targets', (req, res) => res.json(follow.targets()));

// Anzeige: Wohin führt dieser Link gerade? (auch für freigegebene Anzeigegeräte)
app.get('/api/follow/t/:token', (req, res) => res.json(follow.resolve(req.params.token)));

// --- Kiosk-Geräte (z.B. Raspberry Pi am Spieltisch) ----------------------------

// Technik ändern nur Admins (der Wächter in auth-routes.js prüft die Pfade, hier zusätzlich an der Route). Ohne Konten
// gelten alle als Admin. Bedienen – was ein Kiosk zeigt, Testmuster, neu laden, neu starten – dürfen alle Spielleitungen.
const isAdmin = (req) => req.auth?.role === 'admin';
function techRoute(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(403).json({ error: 'Nur für Admins.' });
}

const kioskOr404 = (req, res) => {
  if (!kiosks.isKioskId(req.params.id) || !kiosks.get(req.params.id)) {
    res.status(404).json({ error: 'Gerät nicht gefunden' });
    return null;
  }
  return kiosks.get(req.params.id);
};

// Agent auf dem Gerät: meldet sich und holt Änderungen/Befehle ab
// Jeder Agent hat einen eigenen geheimen Geräteschlüssel (X-Kiosk-Key); der Server merkt sich beim ersten Kontakt
// dessen Hash. Mit eingerichteter Anmeldung bekommt ein Gerät Einstellungen (inkl. WLAN-Passwörtern) und Befehle nur,
// wenn der Schlüssel passt und es per QR-Code freigegeben wurde.
app.post('/api/kiosks/heartbeat', (req, res) => {
  const id = String(req.body?.id || '');
  if (!kiosks.isKioskId(id)) return res.status(400).json({ error: 'Ungültige Geräte-ID' });
  const key = String(req.get('x-kiosk-key') || '');
  const known = kiosks.get(id);
  // Ältere Kiosk-Software ohne Geräteschlüssel: nichts preisgeben, aber auch kein Fehler – sonst wechselt
  // sie nach einigen Minuten in den Einrichtungsmodus. Ihr Browser kann per QR-Code gekoppelt werden.
  const legacy = () => res.json({ desired: null, commands: [], pairing: true });
  if (known?.keyHash) {
    if (!auth.keyMatches(key, known.keyHash)) return res.status(401).json({ error: 'Geräteschlüssel passt nicht – Gerät unter „Kiosk-Geräte“ entfernen und neu koppeln.' });
  } else if (key.length >= 20) {
    if (auth.active()) {
      // Schon freigegeben (Browser per QR-Code gekoppelt), aber noch ohne Schlüssel: keinen fremden Schlüssel
      // übernehmen – sonst bekäme jeder, der nur die Geräte-ID kennt, WLAN-Passwörter und eine Gerätesitzung.
      // Zum Übernehmen den Kiosk unter „Kiosk-Geräte“ entfernen und neu koppeln.
      if (auth.isKioskPaired(id)) {
        console.warn(`Kiosk ${id} sent a new device key but is already paired without one – remove it under "Kiosk devices" and pair it again to use the key.`);
        return legacy();
      }
      // Neue Geräte begrenzen, solange sie nicht freigegeben sind (sonst ließe sich die Liste vollschreiben):
      // verwaiste nicht freigegebene Einträge räumen und bei Bedarf den ältesten länger stillen verdrängen
      // (Geräte auf der Liste aus der Zeit ohne Anmeldung bleiben stehen, bis ein Admin über sie entschieden hat)
      if (!known && !kiosks.makeRoom((k) => auth.isKioskPaired(k) || auth.pendingKiosks().includes(k))) return res.status(429).json({ error: 'Zu viele nicht freigegebene Geräte.' });
    }
    kiosks.setKeyHash(id, auth.hashKey(key));
  } else if (auth.active()) {
    return legacy();
  }
  const isNew = !known;
  const wasOnline = kiosks.list().find((k) => k.id === id)?.online;
  // Nicht freigegeben: nur die Geräteangaben merken – Einstellungen des Geräts erst nach der Freigabe übernehmen
  const unpaired = auth.active() && !auth.isKioskPaired(id);
  // req.ip: Absenderadresse, wie der Server sie sieht (die IP im Body meldet das Gerät selbst)
  const result = kiosks.heartbeat(id, unpaired ? { ...req.body, config: undefined, localChange: undefined } : req.body, { from: req.ip });
  if (isNew || !wasOnline) io.to('staff').emit('kiosks');
  if (auth.active()) {
    // Noch nicht freigegeben: nichts preisgeben, die Anzeige zeigt den QR-Code zum Koppeln
    if (!auth.isKioskPaired(id)) return res.json({ desired: null, commands: [], ack: result.ack, pairing: true });
    result.browserToken = auth.issueKioskBrowserToken(id);
  }
  res.json(result);
});

app.get('/api/kiosks', (req, res) =>
  res.json(
    kiosks.list().map((k) => {
      // Folgt der Kiosk einem Konto: wem und was dort gerade offen ist (ohne die Link-Kennung)
      const f = k.display.follow ? follow.linkFor(k.display.follow) : null;
      const following = k.display.follow ? { account: f?.account ?? null, state: f?.state || 'unknown', campaign: f?.campaign ?? null } : null;
      const paired = !auth.active() || auth.isKioskPaired(k.id);
      // Hat sich vor dem ersten Konto gemeldet und wartet auf die Bestätigung eines Admins (siehe /api/kiosks-pending)
      const pendingApproval = !paired && auth.pendingFor(k.id, kiosks.get(k.id)?.keyHash);
      // performance: Profil der Hardware („low“ für Pi Zero) – gilt auf dem Spieltisch, solange „Darstellung“ Automatisch ist
      return { ...k, paired, pendingApproval, following, performance: kiosks.performanceFor(k) };
    }),
  ),
);

// Kiosks aus der Zeit ohne Anmeldung, die noch auf die Bestätigung warten: Liste, einzeln freigeben, Rest verwerfen.
// Nur Admins (Wächter und techRoute). Nicht freigegebene zeigen weiter ihren QR-Code zum Koppeln.
function pendingList() {
  return auth
    .pendingKiosks()
    .map((id) => kiosks.get(id))
    .filter((k) => k && !auth.isKioskPaired(k.id) && auth.pendingFor(k.id, k.keyHash))
    .map((k) => {
      const v = kiosks.publicView(k);
      // ip/hostname meldet das Gerät selbst; from ist die Absenderadresse, die der Server gesehen hat
      return { id: v.id, name: v.name, ip: v.info?.ip || '', hostname: v.info?.hostname || '', from: v.info?.from || '', model: v.info?.model || '', lastSeen: v.lastSeen || null, online: v.online };
    });
}
app.get('/api/kiosks-pending', techRoute, (req, res) => res.json(auth.active() ? pendingList() : []));
app.post('/api/kiosks-pending/:id', techRoute, (req, res) => {
  const id = String(req.params.id);
  const k = kiosks.get(id);
  // Nur das Gerät mit dem Schlüssel, den es beim Anlegen des Kontos hatte (sonst wieder QR-Code am Gerät)
  if (!auth.active() || !k || auth.isKioskPaired(id) || !auth.pendingFor(id, k.keyHash)) return res.status(404).json({ error: 'Gerät nicht gefunden' });
  auth.pairKiosk(id, k.name, req.auth);
  auth.dropPendingKiosk(id);
  io.to('staff').emit('kiosks');
  res.json({ ok: true, pending: pendingList() });
});
app.delete('/api/kiosks-pending', techRoute, (req, res) => {
  auth.clearPendingKiosks();
  io.to('staff').emit('kiosks');
  res.status(204).end();
});

// Kiosk-Seite im Browser: was soll angezeigt werden?
app.get('/api/kiosks/:id/display', (req, res) => {
  const k = kioskOr404(req, res);
  if (!k) return;
  // Folgt der Kiosk einem Konto: Link mit dessen Kennung – die Anzeige wechselt dann selbst mit der Kampagne, die dort
  // gerade offen ist (token null: das Konto gibt es nicht mehr → Warteschirm)
  const f = k.display.follow ? follow.linkFor(k.display.follow) : null;
  const shown = k.display.follow ? f?.campaignId : k.display.campaignId;
  // Die Link-Kennung bekommt nur der Kiosk selbst (bzw. eine Person) – nicht jede andere freigegebene Anzeige
  const ownKiosk = req.auth?.kind !== 'device' || req.auth.kioskId === k.id;
  res.json({
    name: k.name,
    display: { campaignId: k.display.campaignId, mode: k.display.mode },
    follow: k.display.follow ? { token: ownKiosk ? f?.token ?? null : null, account: f?.account ?? null, state: f?.state || 'unknown' } : null,
    reloadToken: k.reloadToken,
    campaign: shown ? store.getCampaign(shown)?.name || null : null,
    // Eigene Monitordaten des Geräts (sonst null = globale Kalibrierung)
    calibration: kiosks.calibrationFor(k),
    // Leistungsprofil der Tischanzeige (flüssiger Nebel nur auf Geräten, die es schaffen)
    performance: kiosks.performanceFor(k),
    // Zu heiß: die Tischanzeige pausiert die Belebung der Karte, bis das Gerät abgekühlt ist
    hot: kiosks.hotFor(k),
    // Darstellung je Gerät (flüssig/sparsam, Expertenwerte; null = Automatisch) – siehe shared/devices.js
    render: k.render || null,
  });
});

app.put('/api/kiosks/:id', (req, res) => {
  if (!kioskOr404(req, res)) return;
  // Was der Kiosk zeigt (display) dürfen alle Spielleitungen wählen; Name und Geräte-Einstellungen (Server-Adresse,
  // WLAN, Browser, Bildrate, Monitordaten, Darstellung) nur Admins
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (!isAdmin(req) && (b.desired !== undefined || b.name !== undefined || b.render !== undefined)) return res.status(403).json({ error: 'Nur Admins dürfen Kiosk-Geräte einrichten.' });
  const f = req.body?.display?.follow;
  if (f && !follow.isOwner(f)) return res.status(400).json({ error: 'Konto nicht gefunden.' });
  const view = kiosks.update(req.params.id, req.body || {});
  io.to('staff').emit('kiosks');
  res.json(view);
});

app.post('/api/kiosks/:id/command', (req, res) => {
  if (!kioskOr404(req, res)) return;
  let cmd = String(req.body?.cmd || '');
  if (cmd === 'update') {
    // Systemupdate einspielen ist Technik: nur Admins (neu laden und neu starten dürfen alle Spielleitungen)
    if (!isAdmin(req)) return res.status(403).json({ error: 'Nur Admins dürfen Kiosk-Updates installieren.' });
    // Update über das Netz: der Agent lädt das Paket selbst über /api/kiosk-updates/<version>/download
    const version = String(req.body?.version || '');
    if (!kioskUpdates.filePath(version)) return res.status(404).json({ error: 'Update-Paket nicht gefunden' });
    // Nie ein Paket für ein anderes Gerät bzw. eine andere Systemvariante (z.B. Pi-Update auf dem Orange Pi)
    const pkg = kioskUpdates.list().find((u) => u.version === version);
    if (!kiosks.acceptsUpdate(kiosks.get(req.params.id), pkg)) return res.status(400).json({ error: 'Das Update-Paket passt nicht zu diesem Gerät' });
    // Signatur: Geräte mit Update-Schlüssel nehmen nur damit signierte Pakete (sie prüfen selbst noch einmal)
    const unsigned = kiosks.updateSignatureProblem(kiosks.get(req.params.id), pkg);
    if (unsigned) return res.status(400).json({ error: unsigned });
    cmd = `update:${version}`;
  } else if (!['reload', 'reboot', 'restart-browser'].includes(cmd)) {
    return res.status(400).json({ error: 'Unbekannter Befehl' });
  }
  kiosks.command(req.params.id, cmd);
  io.to('staff').emit('kiosks');
  res.json({ ok: true });
});

// --- Kiosk-Updates (Systemabbild für Geräte mit Systemplätzen A/B) -------------------

const kupUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(kioskUpdates.DIR, { recursive: true });
      cb(null, kioskUpdates.DIR);
    },
    filename: (req, file, cb) => cb(null, `.upload-${store.newId()}`),
  }),
  limits: { fileSize: 1024 * 1024 * 1024 },
});

app.get('/api/kiosk-updates', (req, res) => res.json(kioskUpdates.list()));

// Pakete hochladen und löschen: nur Admins (ein Paket landet als System auf den Geräten)
app.post('/api/kiosk-updates', techRoute, (req, res) => {
  kupUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Keine Datei' });
    const result = kioskUpdates.add(req.file.path);
    if (!result || result.error) return res.status(400).json(result?.error ? result : { error: 'Kein gültiges Kiosk-Update-Paket (.kup)' });
    io.to('staff').emit('kiosks');
    res.status(201).json(result);
  });
});

app.get('/api/kiosk-updates/:version/download', (req, res) => {
  if (auth.active() && req.auth?.kind !== 'user') {
    const k = kiosks.get(String(req.get('x-kiosk-id') || ''));
    if (!k || !auth.keyMatches(req.get('x-kiosk-key'), k.keyHash) || !auth.isKioskPaired(k.id)) return res.status(401).json({ error: 'Nicht erlaubt' });
  }
  const file = kioskUpdates.filePath(req.params.version);
  if (!file) return res.status(404).json({ error: 'Update-Paket nicht gefunden' });
  res.sendFile(file, { headers: { 'Content-Type': 'application/x-tar' } });
});

app.delete('/api/kiosk-updates/:version', techRoute, (req, res) => {
  if (!kioskUpdates.remove(req.params.version)) return res.status(404).end();
  io.to('staff').emit('kiosks');
  res.status(204).end();
});

// --- Freigegebene Anzeigen (Browser): Darstellung, Monitordaten, neu laden --------------------------------------------

/** Alle Verbindungen einer freigegebenen Anzeige. */
const deviceSockets = (deviceId) => [...io.sockets.sockets.values()].filter((s) => s.data.auth?.kind === 'device' && s.data.auth.deviceId === deviceId);

/**
 * Welche freigegebenen Anzeigen gerade verbunden sind und was sie zeigen (Geräteliste in den Einstellungen):
 * Map Geräte-ID → { online: true, shows: [{ page: 'table'|'player'|null, campaign, follow }] }. Eine „folgt mir“-Anzeige
 * ohne offene Kampagne wartet (page/campaign null, follow = Konto).
 */
function devicePresence() {
  const out = new Map();
  for (const s of io.sockets.sockets.values()) {
    const a = s.data.auth;
    if (a?.kind !== 'device') continue;
    const e = out.get(a.deviceId) || { online: true, shows: [] };
    let followed = null;
    for (const room of s.rooms) if (room.startsWith('follow:')) followed = follow.resolve(room.slice(7)).account ?? null;
    const page = ['table', 'player'].includes(s.data.role) && s.data.campaignId ? s.data.role : null;
    if (page || followed) {
      const item = { page, campaign: page ? store.getCampaign(s.data.campaignId)?.name || null : null, follow: followed };
      if (!e.shows.some((x) => JSON.stringify(x) === JSON.stringify(item))) e.shows.push(item);
    }
    out.set(a.deviceId, e);
  }
  return out;
}

// Geräteliste der Einstellungen aktuell halten, wenn sich eine Anzeige verbindet, etwas anderes zeigt oder geht
let devicesTimer = null;
const devicesChanged = () => {
  clearTimeout(devicesTimer);
  devicesTimer = setTimeout(() => io.to('staff').emit('kiosks'), 300);
};

// Eigene Einrichtung einer freigegebenen Anzeige: Darstellung und Monitordaten (sonst gelten die Spieltisch-Maße).
// Personen und der offene Betrieb bekommen { id: null } – sie stellen ihren Browser unter „Dieses Gerät“ ein.
app.get('/api/devices/me', (req, res) => {
  const d = req.auth?.kind === 'device' ? auth.getDevice(req.auth.deviceId) : null;
  if (!d) return res.json({ id: null });
  res.json({ id: d.id, name: d.name, kioskId: d.kioskId, render: d.render, calibration: d.monitor ? sanitizeTable(d.monitor, store.getSettings().table) : null });
});

// Einrichten (Darstellung, Monitordaten): nur Admins. Die Anzeige lädt danach neu und übernimmt es.
app.put('/api/devices/:id/setup', techRoute, (req, res) => {
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const patch = {};
  if (b.render !== undefined) patch.render = cleanRender(b.render);
  if (b.monitor !== undefined) {
    if (b.monitor === null) patch.monitor = null;
    else {
      const checked = checkTable(b.monitor, store.getSettings().table);
      if (checked.error) return res.status(400).json({ error: checked.error, field: checked.field });
      patch.monitor = sanitizeTable(checked.table, store.getSettings().table);
    }
  }
  try {
    const d = auth.setDeviceSetup(String(req.params.id), patch);
    for (const s of deviceSockets(d.id)) s.emit('device-reload');
    io.to('staff').emit('kiosks');
    res.json(d);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// Neu laden: Bedienen – alle Spielleitungen (gekoppelte Anzeigen selbst dürfen nur lesen, siehe auth-routes.js)
app.post('/api/devices/:id/reload', (req, res) => {
  const d = auth.getDevice(String(req.params.id));
  if (!d) return res.status(404).json({ error: 'Gerät nicht gefunden.' });
  const sockets = deviceSockets(d.id);
  for (const s of sockets) s.emit('device-reload');
  res.json({ ok: true, reached: sockets.length });
});

// Aus der Liste entfernen entzieht auch die Freigabe: nur Admins
app.delete('/api/kiosks/:id', techRoute, (req, res) => {
  if (!kioskOr404(req, res)) return;
  kiosks.remove(req.params.id);
  auth.revokeKiosk(req.params.id);
  auth.dropPendingKiosk(req.params.id);
  io.to('staff').emit('kiosks');
  recheckSockets();
  res.status(204).end();
});

// --- WLED (LED-Streifen am Spieltisch) ---------------------------------------------

wled.setStatusListener((st) => io.to('staff').emit('wled', st));

app.get('/api/wled', (req, res) => res.json(wled.status()));

// Einrichten (Adressen, Segmente) und Verbindungstest: nur Admins; die Stimmung wählen alle Spielleitungen (/api/wled/mood)
app.put('/api/wled', techRoute, (req, res) => {
  const st = wled.saveConfig(req.body || {});
  io.to('staff').emit('wled', st);
  res.json(st);
});

app.get('/api/wled/test', techRoute, async (req, res) => {
  try {
    res.json(await wled.info(req.query.host));
  } catch (err) {
    res.status(502).json({ error: `WLED nicht erreichbar: ${err.message}` });
  }
});

// Stimmung von Hand wählen (mood: null = zurück zur Automatik). campaignId: für die Automatik danach.
app.post('/api/wled/mood', async (req, res) => {
  const mood = req.body?.mood ? String(req.body.mood) : null;
  if (mood && !wled.MOODS[mood]) return res.status(400).json({ error: 'Unbekannte Stimmung' });
  const campaign = req.body?.campaignId ? store.getCampaign(String(req.body.campaignId)) : null;
  await wled.setManual(mood, campaign);
  res.json(wled.status());
});

// --- KI-Dienste (optional: Sprachmodell und Bildgenerator) -------------------------------

app.get('/api/ai', (req, res) => res.json(ai.status()));

// Einstellungen und Verbindungstest: nur Admins (prüft auch der Wächter in auth-routes.js; hier zusätzlich an der
// Route, damit kein anders geschriebener Pfad daran vorbeiführt). Ohne Konten gelten alle als Admin.
const adminRoute = (req, res, next) => (req.auth?.role === 'admin' ? next() : res.status(403).json({ error: 'Nur für Admins.' }));

app.get('/api/ai/config', adminRoute, (req, res) => res.json(ai.getConfig()));

app.put('/api/ai/config', adminRoute, (req, res) => {
  try {
    const c = ai.saveConfig(req.body || {});
    io.emit('ai', ai.status());
    res.json(c);
  } catch (err) {
    res.status(400).json({ error: `Ungültige Adresse: ${err.message}` });
  }
});

app.post('/api/ai/test', adminRoute, async (req, res) => {
  const b = req.body || {};
  try {
    res.json(b.kind === 'image' ? await ai.testImage(b) : await ai.testText(b));
  } catch (err) {
    res.status(502).json({ error: `KI-Dienst: ${err.message}` });
  }
});

app.post('/api/ai/text', async (req, res) => {
  const b = req.body || {};
  const messages = (Array.isArray(b.messages) ? b.messages : [])
    .slice(-20)
    .map((m) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: String(m?.content || '').slice(0, 60000) }))
    .filter((m) => m.content.trim());
  if (!messages.length) return res.status(400).json({ error: 'Kein Text angegeben' });
  try {
    res.json({ text: await ai.chat({ system: String(b.system || '').slice(0, 8000), messages, json: b.json === true, long: b.long === true }) });
  } catch (err) {
    res.status(502).json({ error: `KI-Dienst: ${err.message}` });
  }
});

app.get('/api/ai/workflows', async (req, res) => {
  try {
    const lang = i18n.langOf(req);
    res.json((await ai.workflows()).map((w) => ({ ...w, title: i18n.translate(w.title, lang), summary: i18n.translate(w.summary, lang), sizes: w.sizes?.map(([l, ...s]) => [i18n.translate(l, lang), ...s]) ?? w.sizes })));
  } catch (err) {
    res.status(502).json({ error: `KI-Dienst: ${err.message}` });
  }
});

app.get('/api/ai/jobs/:id', (req, res) => {
  const j = ai.job(req.params.id);
  if (!j) return res.status(404).json({ error: 'Nicht gefunden' });
  res.json(j);
});

// Bild erzeugen: läuft im Hintergrund, das fertige Bild landet als Datei in der Kampagne (Abfrage über /api/ai/jobs/:id)
app.post('/api/campaigns/:id/ai/image', async (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  const b = req.body || {};
  let wf;
  try {
    wf = (await ai.workflows()).find((w) => w.file === b.workflow);
  } catch (err) {
    return res.status(502).json({ error: `KI-Dienst: ${err.message}` });
  }
  if (!wf) return res.status(400).json({ error: 'Unbekannter Workflow' });
  let image = null;
  if (wf.mode === 'edit') {
    const a = st.assets[String(b.sourceAssetId || '')];
    if (!a || a.kind !== 'image') return res.status(400).json({ error: 'Dieser Workflow braucht ein Ausgangsbild' });
    // Dateiname kommt aus dem Kampagnenzustand (per Op änderbar): nur Dateien im Upload-Ordner der Kampagne
    try {
      image = fs.readFileSync(path.join(store.uploadsDir(st.id), path.basename(String(a.file || ''))));
    } catch {
      return res.status(400).json({ error: 'Ausgangsbild nicht gefunden' });
    }
  }
  const prompt = String(b.prompt || wf.defaultPrompt || '').slice(0, 4000);
  if (!prompt.trim()) return res.status(400).json({ error: 'Bitte beschreiben, was zu sehen sein soll.' });
  const size = (v) => (Number.isInteger(v) && v >= 256 && v <= 4096 ? v : null);
  const name = String(b.name || wf.title).slice(0, 120);
  const scope = adventureOf(req, st); // beim Start merken – das Bild kommt erst später
  // Porträt/Token einer Figur: erscheint nicht automatisch bei den Handouts
  const use = ['portrait', 'token'].includes(b.use) ? { use: b.use } : {};
  try {
    const j = ai.startImage(st.id, { workflow: wf.file, prompt, enhance: b.enhance !== false, width: size(b.width), height: size(b.height), image, estimate: wf.seconds }, async (buf, mime, job) => {
      if (!store.getCampaign(st.id)) throw new Error('Kampagne nicht gefunden');
      const dir = store.uploadsDir(st.id);
      fs.mkdirSync(dir, { recursive: true });
      const file = store.newId() + (IMAGE_EXT[mime] || '.png');
      fs.writeFileSync(path.join(dir, file), buf);
      const asset = { id: path.parse(file).name, name, file, mime: IMAGE_EXT[mime] ? mime : 'image/png', size: buf.length, kind: 'image', createdAt: Date.now(), ai: { workflow: wf.title, prompt: job.prompt || prompt }, ...scope, ...use };
      broadcast(st.id, [{ t: 'set', p: ['assets', asset.id], v: asset }]);
      return asset;
    });
    res.status(202).json(j);
  } catch (err) {
    res.status(502).json({ error: `KI-Dienst: ${err.message}` });
  }
});

// --- BasaltNotes (optional: Hintergründe der Charaktere und Lore) ------------------------

const basaltError = (res, err) => (err.noVault ? res.status(400).json({ error: err.message }) : res.status(502).json({ error: `BasaltNotes: ${err.message}` }));

app.get('/api/basalt', (req, res) => res.json(basalt.status()));

// Einstellungen und Verbindungstest: nur Admins (Wächter in auth-routes.js und hier an der Route)
app.get('/api/basalt/config', adminRoute, (req, res) => res.json(basalt.getConfig()));

app.put('/api/basalt/config', adminRoute, (req, res) => {
  try {
    const c = basalt.saveConfig(req.body || {});
    io.emit('basalt', basalt.status());
    res.json(c);
  } catch (err) {
    res.status(400).json({ error: `Ungültige Adresse: ${err.message}` });
  }
});

app.post('/api/basalt/test', adminRoute, async (req, res) => {
  try {
    res.json(await basalt.test(req.body || {}));
  } catch (err) {
    basaltError(res, err);
  }
});

app.get('/api/basalt/vaults', async (req, res) => {
  if (!basalt.on()) return res.json([]);
  try {
    res.json(await basalt.vaults());
  } catch (err) {
    basaltError(res, err);
  }
});

app.get('/api/basalt/campaigns', async (req, res) => {
  if (!basalt.on()) return res.json([]);
  try {
    res.json(await basalt.campaigns(req.query.vault));
  } catch (err) {
    basaltError(res, err);
  }
});

app.get('/api/basalt/characters', async (req, res) => {
  if (!basalt.on()) return res.json([]);
  try {
    res.json(await basalt.characters(String(req.query.campaign || '').slice(0, 200), req.query.vault));
  } catch (err) {
    basaltError(res, err);
  }
});

app.get('/api/basalt/notes/:id', async (req, res) => {
  if (!basalt.on()) return res.status(404).json({ error: 'Nicht gefunden' });
  try {
    res.json(await basalt.note(req.params.id, req.query.vault));
  } catch (err) {
    basaltError(res, err);
  }
});

app.get('/api/basalt/attachments/:name', async (req, res) => {
  if (!basalt.on()) return res.status(404).end();
  try {
    const a = await basalt.attachment(req.params.name, req.query.vault);
    // Anhänge kommen von einem anderen Dienst, laufen aber über diese Herkunft: nur Rasterbilder direkt anzeigen,
    // alles andere (auch SVG, HTML) beim Öffnen herunterladen; nie Skripte ausführen (vgl. uploadHeaders). Als <img>
    // eingebundene SVGs zeigt der Browser weiter an (Content-Disposition gilt dort nicht).
    const mime = String(a.mime || '').toLowerCase() || 'application/octet-stream';
    res.set('X-Content-Type-Options', 'nosniff').set('Content-Security-Policy', SANDBOX_CSP);
    if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(mime)) res.attachment(path.basename(String(req.params.name)));
    res.type(mime).set('Cache-Control', 'private, max-age=300').send(a.buffer);
  } catch (err) {
    basaltError(res, err);
  }
});

// Regelwerk (optional): ein Vault mit den Regeln in BasaltNotes – Suche, Regeltext und Fragen an dessen KI-Chat
const noRules = (res) => res.status(404).json({ error: 'Kein Regelwerk eingerichtet' });

app.get('/api/basalt/rules', async (req, res) => {
  if (!basalt.rulesOn()) return res.json({ enabled: false });
  res.json({ enabled: true, chat: await basalt.chatEnabled() });
});

// Suche, Regeltext und KI-Frage – für die Spielleitung und (über /api/guest/rules/…) für Gäste mit Code
async function rulesSearch(req, res) {
  if (!basalt.rulesOn()) return noRules(res);
  const q = String(req.query.q || '').trim();
  if (!q) return res.json([]);
  try {
    res.json(await basalt.searchRules(q));
  } catch (err) {
    basaltError(res, err);
  }
}
async function rulesNote(req, res) {
  if (!basalt.rulesOn()) return noRules(res);
  try {
    res.json(await basalt.note(req.params.id, basalt.status().rulesVault));
  } catch (err) {
    basaltError(res, err);
  }
}
// Antwort kommt als Server-Sent Events von BasaltNotes und wird unverändert durchgereicht
async function rulesChat(req, res) {
  if (!basalt.rulesOn()) return noRules(res);
  if (!String(req.body?.question || '').trim()) return res.status(400).json({ error: 'Frage fehlt' });
  const ctrl = new AbortController();
  res.on('close', () => ctrl.abort());
  let up;
  try {
    up = await basalt.askRules(req.body, ctrl.signal, i18n.langOf(req));
  } catch (err) {
    return basaltError(res, err);
  }
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' });
  try {
    for await (const chunk of up.body) res.write(chunk);
  } catch {
    /* abgebrochen */
  } finally {
    res.end();
  }
}
app.get('/api/basalt/rules/search', rulesSearch);
app.get('/api/basalt/rules/notes/:id', rulesNote);
app.post('/api/basalt/rules/chat', rulesChat);

// --- Regelseite für Spieler (/regeln): Zugang per vierstelligem Code, den die Spielleitung herausgibt ---------------
// Verwaltung (angemeldete Personen): Code ansehen, neu würfeln, Wechselrhythmus, Zugang an/aus, QR-Code der Seite
/** Adresse des Servers, wie Browser ihn erreichen (PUBLIC_URL hinter einem Reverse-Proxy). */
function publicBase(req) {
  return process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/+$/, '') : `${req.protocol}://${req.get('host')}`;
}
const rulesPageUrl = (req) => `${publicBase(req)}/regeln`;
app.get('/api/rules-access', (req, res) => res.json({ ...guest.config(), url: rulesPageUrl(req), rules: basalt.rulesOn() }));
// Einrichten (an/aus, Wechselrhythmus) nur Admins; Code und QR-Code zeigen und „Neuer Code“ alle Spielleitungen
app.put('/api/rules-access', techRoute, (req, res) => {
  res.json({ ...guest.setConfig(req.body || {}), url: rulesPageUrl(req), rules: basalt.rulesOn() });
});
app.post('/api/rules-access/new', (req, res) => res.json({ ...guest.rotate(), url: rulesPageUrl(req), rules: basalt.rulesOn() }));
app.get('/api/rules-access/qr.svg', (req, res) => {
  const qr = qrcode(0, 'M');
  qr.addData(rulesPageUrl(req));
  qr.make();
  res.type('image/svg+xml').set('Cache-Control', 'no-store').send(qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true }));
});

// Gäste: Wer als Person angemeldet ist, darf immer; sonst gilt der Gast-Cookie – auch ohne eingerichtete Anmeldung,
// damit die Seite überall gleich funktioniert (Code von der Spielleitung)
const isGuest = (req) => req.auth?.kind === 'user' || guest.valid(guest.fromCookie(req.headers.cookie));
const guestKey = (req) => `guest|${req.ip}`;
const setGuestCookie = (req, res, value, ms) => {
  const parts = [`${guest.COOKIE}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${Math.floor(ms / 1000)}`];
  if (req.secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
};
app.get('/api/guest/state', async (req, res) => {
  const c = guest.config();
  const ok = c.enabled && isGuest(req);
  res.json({ enabled: c.enabled, ok, rules: ok && basalt.rulesOn(), chat: ok && basalt.rulesOn() ? await basalt.chatEnabled() : false, vault: ok ? basalt.status().rulesVault || '' : '' });
});
app.post('/api/guest/login', (req, res) => {
  const key = guestKey(req);
  const wait = auth.loginBlocked(key);
  if (wait) return res.status(429).json({ error: `Zu viele Fehlversuche – bitte in ${wait} s erneut versuchen.` });
  if (!guest.config().enabled) return res.status(403).json({ error: 'Die Regelseite ist gerade nicht freigegeben.' });
  if (!guest.check(req.body?.code)) {
    auth.loginFailed(key);
    return res.status(401).json({ error: 'Der Code stimmt nicht.' });
  }
  auth.loginOk(key);
  setGuestCookie(req, res, guest.token(), guest.cookieMs());
  res.json({ ok: true });
});
app.post('/api/guest/logout', (req, res) => {
  setGuestCookie(req, res, '', 0);
  res.json({ ok: true });
});
const guestOnly = (req, res, next) => (guest.config().enabled && isGuest(req) ? next() : res.status(401).json({ error: 'Bitte den Code eingeben.' }));
app.get('/api/guest/rules/search', guestOnly, rulesSearch);
app.get('/api/guest/rules/notes/:id', guestOnly, rulesNote);
app.post(
  '/api/guest/rules/chat',
  guestOnly,
  (req, res, next) => {
    // Gäste: höchstens 20 Fragen in 10 Minuten je Gerät – die KI rechnet auf dem eigenen Rechner
    if (req.auth?.kind === 'user') return next();
    const wait = guest.askAllowed(guestKey(req));
    if (wait) return res.status(429).json({ error: `Gerade zu viele Fragen – bitte in ${wait} s noch einmal.` });
    next();
  },
  rulesChat,
);

// Nachbereitung einer Session als Session-Notiz an BasaltNotes (Recap, Szenen, Stichworte)
app.post('/api/campaigns/:id/basalt/session', async (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  if (!basalt.on()) return res.status(400).json({ error: 'BasaltNotes ist nicht eingerichtet' });
  const s = st.sessions[String(req.body?.sessionId || '')];
  if (!s) return res.status(404).json({ error: 'Nicht gefunden' });
  const b = req.body || {};
  try {
    const r = await basalt.sendSession({ vault: b.vault, key: `tabletop-forge:${st.id}:${s.id}`, title: b.title || s.name, campaign: b.campaign || st.name, date: s.date || undefined, body: b.body, attachments: Array.isArray(b.attachments) ? b.attachments : [] });
    res.json({ ok: true, noteId: r.note_id || null });
  } catch (err) {
    basaltError(res, err);
  }
});

// Bild aus einer Basalt-Notiz in die Kampagne übernehmen (z.B. als Porträt eines Charakters)
app.post('/api/campaigns/:id/basalt/image', async (req, res) => {
  const st = campaignOr404(req, res);
  if (!st) return;
  if (!basalt.on()) return res.status(400).json({ error: 'BasaltNotes ist nicht eingerichtet' });
  try {
    const a = await basalt.attachment(String(req.body?.name || ''), req.body?.vault);
    if (!IMAGE_EXT[a.mime]) return res.status(400).json({ error: 'Kein Bild' });
    const dir = store.uploadsDir(st.id);
    fs.mkdirSync(dir, { recursive: true });
    const file = store.newId() + IMAGE_EXT[a.mime];
    fs.writeFileSync(path.join(dir, file), a.buffer);
    const asset = { id: path.parse(file).name, name: String(req.body?.title || req.body?.name).slice(0, 120), file, mime: a.mime, size: a.buffer.length, kind: 'image', createdAt: Date.now(), ...adventureOf(req, st) };
    broadcast(st.id, [{ t: 'set', p: ['assets', asset.id], v: asset }]);
    res.status(201).json(asset);
  } catch (err) {
    basaltError(res, err);
  }
});

// --- Hardware-Einstellungen --------------------------------------------------

app.get('/api/settings', (req, res) => res.json(store.getSettings()));

// Spieltisch-Maße (Standard für alle Tische) ändern: nur Admins; lesen dürfen alle (auch Anzeigegeräte)
// Unsinnige Werte (Text, außerhalb der Grenzen, unbekannte Felder) werden mit klarer Meldung abgewiesen – sonst gingen
// sie an alle Anzeigen und legten die Tische lahm (shared/calibration.js: checkTable)
app.put('/api/settings', techRoute, (req, res) => {
  const checked = checkTable(req.body?.table, store.getSettings().table);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const s = store.saveSettings({ table: checked.table });
  io.emit('settings', s);
  res.json(s);
});

// Fehler, die bis hierher durchschlagen (z.B. ungültiges JSON, zu große Anfrage): kurze Meldung statt Stacktrace
// mit Dateipfaden (Express zeigt den ohne NODE_ENV=production sonst an)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number(err?.status || err?.statusCode) || 500;
  const code = status >= 400 && status < 600 ? status : 500;
  if (code >= 500) console.error('Request failed:', req.method, req.path, err);
  const error = err?.type === 'entity.parse.failed' ? 'Ungültiges JSON' : code === 413 ? 'Anfrage zu groß' : code < 500 ? 'Ungültige Anfrage' : 'Interner Fehler';
  res.status(code).json({ error });
});

// --- Echtzeit-Synchronisation ------------------------------------------------

io.use(socketAuth);

/** Socket-Ereignis: Fehler im Handler nur protokollieren – Socket.IO fängt sie nicht, der Server würde enden. */
const safe = (name, fn) => (...args) => {
  try {
    fn(...args);
  } catch (err) {
    console.error(`Socket event "${name}" failed:`, err);
  }
};
const FX_TYPES = new Set(['ping', 'spell', 'ruler']);

io.on('connection', (socket) => {
  const isDevice = socket.data.auth?.kind === 'device';
  // Meldungen für die Spielleitung (Kiosk-Liste, LED-Status) nur an Personen
  if (!isDevice) socket.join('staff');
  // Geräteliste: online und was die Anzeige zeigt (verbunden, Kampagne gewählt, „folgt mir“, getrennt)
  if (isDevice) {
    devicesChanged();
    socket.on('disconnect', devicesChanged);
  }
  socket.on(
    'join',
    safe('join', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const { campaignId, role } = payload && typeof payload === 'object' ? payload : {};
      const st = store.getCampaign(campaignId);
      if (!st) return ack({ error: 'Kampagne nicht gefunden' });
      if (isDevice && !['table', 'player'].includes(role)) return ack({ error: 'Dieses Gerät ist nur als Anzeige freigegeben.' });
      for (const room of socket.rooms) if (room !== socket.id && room !== 'staff' && !room.startsWith('follow:')) socket.leave(room);
      // Anzeigegeräte: eigener Raum und gekürzte Sicht (siehe deviceState)
      socket.join(isDevice ? devRoom(campaignId) : campaignId);
      socket.data.campaignId = campaignId;
      socket.data.role = String(role || 'dm').slice(0, 20);
      let state = st;
      if (isDevice) {
        state = deviceState(st);
        deviceShownSent.set(campaignId, { sessions: JSON.stringify(state.sessions), lore: JSON.stringify(state.lore), party: JSON.stringify(state.party) });
      }
      ack({ state, settings: store.getSettings(), version: VERSION });
      emitPresence(campaignId);
      if (isDevice) devicesChanged();
    }),
  );

  socket.on(
    'ops',
    safe('ops', (ops) => {
      const id = socket.data.campaignId;
      if (!id || !Array.isArray(ops)) return;
      if (isDevice) {
        // Anzeigen dürfen nur ihren sichtbaren Ausschnitt melden (Rahmen in der DM-Ansicht)
        const st = store.getCampaign(id);
        const valid = ops.map((op) => deviceOp(socket, st, op)).filter(Boolean);
        if (valid.length && store.commit(id, valid)) socket.to([id, devRoom(id)]).emit('ops', valid);
        return;
      }
      const valid = ops.filter(personOpOk);
      if (valid.length && store.commit(id, valid)) {
        socket.to(id).emit('ops', valid);
        emitToDevices(id, valid);
        // LED-Stimmung folgt dem Spiel (Kampf, Verdunkeln, Karte)
        ledUpdate(id);
      }
    }),
  );

  // „Folgt mir“-Anzeige: für Wechsel des Ziels anmelden; die Antwort ist das aktuelle Ziel (auch nach Wiederverbindung)
  socket.on(
    'follow',
    safe('follow', (token, ack) => {
      if (typeof ack !== 'function') return;
      for (const room of socket.rooms) if (room.startsWith('follow:')) socket.leave(room);
      const t = typeof token === 'string' ? token.slice(0, 64) : '';
      const r = follow.resolve(t);
      if (r.state !== 'unknown') socket.join(followRoom(t));
      ack(r);
      if (isDevice) devicesChanged();
    }),
  );

  // Flüchtige Ereignisse (Ping, Zauber, Lineal auf der Karte) werden nur weitergereicht – von Personen (Anzeigen senden
  // keine), nur die Arten, die die Anzeigen kennen, und in vernünftiger Größe.
  socket.on(
    'fx',
    safe('fx', (fx) => {
      const id = socket.data.campaignId;
      if (isDevice || !id || !fx || typeof fx !== 'object' || Array.isArray(fx) || !FX_TYPES.has(fx.type) || plainSize(fx) > 4000) return;
      socket.to([id, devRoom(id)]).emit('fx', fx);
    }),
  );

  socket.on(
    'disconnect',
    safe('disconnect', () => {
      const id = socket.data.campaignId;
      if (!id) return;
      // Rahmen einer geschlossenen Tischanzeige entfernen
      if (store.getCampaign(id)?.display?.table?.views?.[socket.id]) {
        broadcast(id, [{ t: 'del', p: ['display', 'table', 'views', socket.id] }]);
      }
      emitPresence(id);
    }),
  );
});

/** Wer ist mit der Kampagne verbunden (Rollen, auch Anzeigegeräte) – an alle Beteiligten. */
async function emitPresence(id) {
  try {
    const rooms = [id, devRoom(id)];
    const sockets = await io.in(rooms).fetchSockets();
    const roles = {};
    for (const s of sockets) roles[s.data.role] = (roles[s.data.role] || 0) + 1;
    io.to(rooms).emit('presence', roles);
  } catch (err) {
    console.error('Presence update failed:', err);
  }
}

// Sicherheitsnetz: Fehler in asynchronen Routen ohne eigenes try/catch nur protokollieren (Express 4 fängt sie nicht)
process.on('unhandledRejection', (err) => console.error('Unhandled error:', err));

function shutdown() {
  store.flushAll();
  auth.flush();
  follow.flush();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Beim Einschalten der Anmeldung: Kiosks, die sich vorher mit Geräteschlüssel gemeldet haben, werden NICHT still
// freigegeben – in der offenen Phase konnte sich jeder im Netz als Kiosk eintragen. Sie kommen auf eine Liste, die der
// erste Admin einmal bestätigt (/api/kiosks-pending; Anmeldeseite und Startseite fragen nach). Bis dahin zeigen sie
// wie gewohnt ihren QR-Code. Ältere Kiosks ohne Schlüssel müssen ohnehin per QR-Code gekoppelt werden.
// Das erste Konto übernimmt das gemeinsame „folgt mir“-Ziel: bisherige Links und Kiosk-Zuweisungen gelten weiter.
auth.setActivateListener(() => {
  auth.setPendingKiosks(kiosks.all().filter((k) => k.keyHash && !auth.isKioskPaired(k.id)).map((k) => ({ id: k.id, keyHash: k.keyHash })));
  const first = auth.listUsers()[0];
  if (first) {
    follow.adoptOpen(first.id);
    kiosks.moveFollow(follow.OPEN, first.id);
  }
});

try {
  if (createDemoCampaign(store)) console.log('Example campaign created (turn off with DEMO_CAMPAIGN=0)');
} catch (err) {
  console.error('Example campaign could not be created:', err.message);
}

server.listen(PORT, () => {
  console.log(`Tabletop Forge is running on http://0.0.0.0:${PORT} (data: ${store.DATA_DIR})`);
  auth.announceSetup();
});
