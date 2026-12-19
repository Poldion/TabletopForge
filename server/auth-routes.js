// HTTP-Seite der Anmeldung: wer welche Seiten und Schnittstellen nutzen darf, Anmelden/Abmelden, Kopplung von
// Anzeigen per QR-Code und die Benutzerverwaltung. Regeln (sobald es ein Konto gibt):
//  – Seiten der Spielleitung und alle übrigen Schnittstellen: nur angemeldete Personen
//  – Anzeigeseiten (Spieltisch, Spieler-Display, Kiosk): Personen oder gekoppelte Geräte, sonst Kopplungsseite
//  – Geräte dürfen nur lesen, was eine Anzeige braucht (Einstellungen, Bilder, Kiosk-Zuweisung, Ziel eines
//    „folgt mir“-Links – der Link wählt nur die Kampagne, er ersetzt nie die Freigabe des Geräts)
//  – Regelseite für Spieler (/regeln): offen; ihre Schnittstellen prüfen selbst den Gastcode (guest.js)
//  – Benutzerverwaltung, Dienste und Technik ändern: nur Admins (siehe ADMIN_ROUTES). Bedienen dürfen alle
//    Spielleitungen: was Tisch und Spieler-Display zeigen, neu laden, LED-Stimmung, Testmuster, neuer Regel-Code.
// Ohne Konto (offener Betrieb) ist alles offen; dann gelten nur die Herkunftsprüfung und die Prüfung des Hostnamens.
import qrcode from 'qrcode-generator';
import * as auth from './auth.js';
import { createHostCheck, hostRejectedPage, hostRejectedText, parseTrustProxy, plainAddress, trustProxyWarning } from './network.js';

const DISPLAY_PAGES = new Set(['table', 'player', 'kiosk']);
const PUBLIC_PAGES = new Set(['login', 'pair', 'regeln']);
const USER_PAGES = new Set(['index', 'dm', 'prep', 'settings', 'users', 'approve', 'ai']);

// Schnittstellen ohne Anmeldung (eigene Prüfung im Handler, z.B. Geräteschlüssel des Kiosk-Agenten)
const isPublicApi = (req) =>
  req.path.startsWith('/api/auth/') ||
  req.path.startsWith('/api/guest/') || // Regelseite für Spieler: eigene Prüfung per Gastcode
  req.path === '/api/version' ||
  (req.method === 'POST' && req.path === '/api/kiosks/heartbeat') ||
  (req.method === 'GET' && /^\/api\/kiosk-updates\/[^/]+\/download$/.test(req.path)) ||
  req.path === '/auth/kiosk';

// Nur für Admins: Benutzerverwaltung, Einstellungen der Dienste (Adressen, Schlüssel). Schrägstriche am Ende zählen
// nicht – Express nimmt „/api/ai/config/“ wie „/api/ai/config“ an (die Routen prüfen zusätzlich selbst, index.js).
export const ADMIN_PATHS = ['/api/ai/config', '/api/ai/test', '/api/basalt/config', '/api/basalt/test'];
// Technik ändern (Entscheidung des Besitzers): Spieltisch-Maße, LED-Streifen einrichten und testen, Kiosk-Updates
// hochladen/löschen, Kiosks entfernen, Regelseite an/aus und Wechselrhythmus, Anzeigen umbenennen/Freigabe entziehen,
// in der offenen Phase gemeldete Kiosks freigeben. Einzelne Felder (Kiosk-Netz, WLAN, Browser, Monitor, Name) und der
// Befehl „update“ prüft die Route selbst (index.js); Anzeigen freigeben prüft /api/auth/pair/approve.
export const ADMIN_ROUTES = [
  ['PUT', /^\/api\/settings$/],
  ['PUT', /^\/api\/wled$/],
  ['GET', /^\/api\/wled\/test$/],
  ['POST', /^\/api\/kiosk-updates$/],
  ['DELETE', /^\/api\/kiosk-updates\/[^/]+$/],
  ['DELETE', /^\/api\/kiosks\/[^/]+$/],
  ['*', /^\/api\/kiosks-pending(\/[^/]+)?$/],
  ['PUT', /^\/api\/rules-access$/],
  ['PUT', /^\/api\/devices\/[^/]+$/],
  ['DELETE', /^\/api\/devices\/[^/]+$/],
  // Darstellung und Monitordaten einer freigegebenen Anzeige (Einstellungen › Anzeigen & Geräte)
  ['PUT', /^\/api\/devices\/[^/]+\/setup$/],
  // Einstellungen › System: Serverwerte (Datenordner, Proxy, Hostnamen) nur für Admins
  ['GET', /^\/api\/system\/info$/],
];
export const adminOnly = (req) => {
  const p = req.path.replace(/\/+$/, '');
  return p.startsWith('/api/users') || ADMIN_PATHS.includes(p) || ADMIN_ROUTES.some(([m, re]) => (m === '*' || m === req.method) && re.test(p));
};

// Prüfung des Hostnamens im offenen Betrieb (gegen DNS-Rebinding, siehe network.js)
const hostAllowed = createHostCheck({ warn: true });
// Der Kiosk-Agent (kein Browser, schickt keinen Origin) meldet sich unter der Adresse, die auf dem Gerät eingetragen ist –
// Lebenszeichen und Update-Download dürfen deshalb nicht am Hostnamen scheitern (sonst wechselt er in den Einrichtungsmodus)
const isKioskAgent = (req) =>
  !req.get('origin') && ((req.method === 'POST' && req.path === '/api/kiosks/heartbeat') || (req.method === 'GET' && /^\/api\/kiosk-updates\/[^/]+\/download$/.test(req.path)));
const warnedHosts = new Set();
function warnHost(host) {
  const name = String(host || '').slice(0, 100);
  if (warnedHosts.has(name) || warnedHosts.size >= 20) return;
  warnedHosts.add(name);
  console.warn(`Rejected a request for the host name "${name}": no account is set up yet, so only local names are accepted. Add it to ALLOWED_HOSTS (or set PUBLIC_URL) if this is a name of your own – or set up an account.`);
}

// Was gekoppelte Anzeigen lesen dürfen (/api/follow/t/…: welche Kampagne ein „folgt mir“-Link gerade zeigt;
// /api/devices/me: eigene Darstellung und Monitordaten; /api/packs/<id>/files/…: Bilder der Asset-Packs für die
// Belebung über der Karte – installieren und verwalten dürfen Anzeigen nicht)
const deviceAllowed = (req) =>
  (req.method === 'GET' || req.method === 'HEAD') &&
  (req.path === '/api/settings' || req.path === '/api/devices/me' || /^\/api\/kiosks\/[^/]+\/display$/.test(req.path) || /^\/api\/follow\/t\/[^/]+$/.test(req.path) || req.path.startsWith('/files/') || /^\/api\/packs\/[a-z0-9-]+\/files\//.test(req.path));

const pageName = (p) => (p === '/' ? 'index' : p.replace(/^\//, '').replace(/\.html$/, ''));
// Name wie beim Abgleich mit den Konten gekürzt – sonst füllen beliebig lange Namen die Fehlversuch-Liste
const loginKey = (req, name) => `${req.ip}|${String(name || '').trim().slice(0, 40).toLowerCase()}`;

/** Gleiche Herkunft? (Schutz gegen fremde Seiten, die Anfragen mit dem Cookie auslösen wollen) */
function sameOrigin(req, origin) {
  if (!origin) return true; // ältere Browser/Agenten ohne Origin – SameSite=Lax schützt dort
  try {
    return new URL(origin).host === req.get('host');
  } catch {
    return false;
  }
}

const fail = (res, status, error) => res.status(status).json({ error });
const errMsg = (err) => (err instanceof Error ? err.message : String(err));

/**
 * Anmeldung einbauen. Muss vor den statischen Dateien und allen anderen Routen stehen.
 * hooks.kiosks: Kiosk-Verwaltung (für Freigaben), hooks.onChange(): Oberflächen über Änderungen informieren,
 * hooks.devicePresence(): Map Geräte-ID → { online, shows } (welche Anzeige gerade verbunden ist und was sie zeigt).
 */
export function installAuth(app, { kiosks, onChange = () => {}, devicePresence = () => new Map() }) {
  // Hinter einem Reverse-Proxy (HTTPS im Internet): dessen Angaben zu Protokoll und Absender-IP nutzen – aber nur, wenn
  // er eingetragen ist (TRUST_PROXY). Sonst könnte jeder im Netz mit erfundenem X-Forwarded-For die Bremse gegen das
  // Durchprobieren von Passwörtern und Gastcodes umgehen. Ohne Eintrag gilt nur ein Proxy auf demselben Rechner.
  try {
    app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
    const warning = trustProxyWarning(process.env.TRUST_PROXY);
    if (warning) console.warn(warning);
  } catch (err) {
    console.error(`TRUST_PROXY="${process.env.TRUST_PROXY}" is not valid (${err.message}) – trusting only a proxy on this machine (loopback).`);
    app.set('trust proxy', 'loopback');
  }
  let proxyWarned = false;
  app.use((req, res, next) => {
    const hd = req.headers;
    if (!proxyWarned && (hd['x-forwarded-for'] || hd['x-forwarded-proto'] || hd['x-forwarded-host'])) {
      const from = req.socket?.remoteAddress || '';
      if (!app.get('trust proxy fn')(from, 0)) {
        proxyWarned = true;
        const addr = plainAddress(from);
        console.warn(`Ignoring X-Forwarded-For/-Proto headers from ${addr}: that address is not a trusted proxy, so login rate limits use ${addr} itself and HTTPS is not detected behind it. Set TRUST_PROXY=${addr} if this is your reverse proxy (and PUBLIC_URL if QR codes show the wrong address).`);
      }
    }
    next();
  });

  // Offener Betrieb: nur bekannte Hostnamen (DNS-Rebinding). Mit Konto entfällt die Prüfung.
  app.use((req, res, next) => {
    if (auth.active() || hostAllowed(req.headers.host) || isKioskAgent(req)) return next();
    warnHost(req.headers.host);
    const [en, de] = hostRejectedText(req.headers.host);
    res.status(403).set('X-Content-Type-Options', 'nosniff').set('Cache-Control', 'no-store');
    if (/^\/(api|files)\//i.test(req.path)) return res.json({ error: `${en}\n\n${de}` });
    // Seiten im Browser (Accept: text/html): kleine HTML-Seite in der Sprache des Browsers (Englisch, wenn er keine
    // nennt); alles andere (Skripte, Stile, Werkzeuge): nur Text
    if (!/text\/html/i.test(req.get('accept') || '')) return res.type('text/plain; charset=utf-8').send(`${en}\n\n${de}\n`);
    const lang = req.get('accept-language') && req.acceptsLanguages('en', 'de') === 'de' ? 'de' : 'en';
    res.set('Vary', 'Accept, Accept-Language').type('html').send(hostRejectedPage(req.headers.host, lang));
  });

  app.use((req, res, next) => {
    req.auth = auth.resolve(auth.tokenFromCookie(req.headers.cookie));
    next();
  });

  // --- Wächter ----------------------------------------------------------------------------
  app.use((req, res, next) => {
    const a = req.auth;
    // Auch ohne Konten: keine ändernden Anfragen fremder Webseiten (z.B. Datei-Upload per Formular)
    if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req, req.get('origin'))) return fail(res, 403, 'Anfrage von fremder Seite abgelehnt.');
    if (a?.kind === 'open') return next();

    // Ohne Rücksicht auf Groß-/Kleinschreibung (zusätzlich zu „case sensitive routing“ in index.js)
    const isApi = /^\/(api|files)\//i.test(req.path) || req.path.toLowerCase() === '/auth/kiosk';
    if (isApi) {
      if (isPublicApi(req)) return next();
      if (a?.kind === 'user') {
        if (adminOnly(req) && a.role !== 'admin') return fail(res, 403, 'Nur für Admins.');
        return next();
      }
      if (a?.kind === 'device' && deviceAllowed(req)) return next();
      return fail(res, 401, a ? 'Für dieses Gerät nicht erlaubt.' : 'Bitte anmelden.');
    }

    // HTML-Seiten (statische Skripte, Styles und Bilder der Oberfläche sind frei – sie enthalten keine Daten)
    const name = pageName(req.path);
    if (req.method !== 'GET' || (!req.path.endsWith('.html') && req.path !== '/' && !/^\/[a-z-]+$/.test(req.path))) return next();
    if (PUBLIC_PAGES.has(name)) return next();
    const next_ = encodeURIComponent(req.originalUrl);
    if (DISPLAY_PAGES.has(name)) {
      if (a) return next();
      const kiosk = name === 'kiosk' && req.query.id ? `&kiosk=${encodeURIComponent(String(req.query.id))}` : '';
      return res.redirect(`/pair.html?next=${next_}${kiosk}`);
    }
    if (USER_PAGES.has(name)) {
      if (a?.kind === 'user') return next();
      return res.redirect(`/login.html?next=${next_}`);
    }
    next();
  });

  // --- Anmelden ---------------------------------------------------------------------------
  app.get('/api/auth/state', (req, res) => {
    const a = req.auth;
    res.json({
      active: auth.active(),
      me: a ? { kind: a.kind, name: a.name, role: a.role || null } : null,
      roles: auth.ROLES,
    });
  });

  app.post('/api/auth/setup', async (req, res) => {
    let user;
    try {
      user = auth.setupFirstUser(req.body || {});
    } catch (err) {
      return fail(res, 400, errMsg(err));
    }
    onChange();
    try {
      auth.setCookie(req, res, await auth.login(user.name, req.body.password, loginKey(req, user.name)), auth.USER_COOKIE_MS);
      res.json({ ok: true });
    } catch (err) {
      // Konto ist angelegt, nur das Anmelden klappte gerade nicht (z.B. viele Anmeldungen gleichzeitig)
      fail(res, err.status || 400, errMsg(err));
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const { name, password } = req.body || {};
    try {
      auth.setCookie(req, res, await auth.login(name, password, loginKey(req, name)), auth.USER_COOKIE_MS);
      res.json({ ok: true });
    } catch (err) {
      fail(res, err.status || 401, errMsg(err));
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    auth.logout(auth.tokenFromCookie(req.headers.cookie));
    auth.clearCookie(req, res);
    onChange();
    res.json({ ok: true });
  });

  app.post('/api/auth/password', async (req, res) => {
    if (req.auth?.kind !== 'user') return fail(res, 401, 'Bitte anmelden.');
    try {
      await auth.changeOwnPassword(req.auth, req.body?.oldPassword, req.body?.newPassword);
      onChange();
      res.json({ ok: true });
    } catch (err) {
      fail(res, err.status || 400, errMsg(err));
    }
  });

  // --- API-Schlüssel für die MCP-Schnittstelle (Mein Konto) ---------------------------------
  // Nur angemeldete Personen, nur die eigenen Schlüssel. Ohne Konten gibt es keine Schlüssel (und kein /mcp).
  const ownKeys = (req, res, next) => (req.auth?.kind === 'user' ? next() : fail(res, 403, 'API-Schlüssel gibt es nur mit eingerichteter Anmeldung (Konten).'));
  app.get('/api/account/keys', ownKeys, (req, res) => res.json(auth.listApiKeys(req.auth.userId)));
  app.post('/api/account/keys', ownKeys, (req, res) => {
    try {
      res.status(201).json(auth.createApiKey(req.auth.userId, req.body?.name));
    } catch (err) {
      fail(res, 400, errMsg(err));
    }
  });
  app.delete('/api/account/keys/:id', ownKeys, (req, res) => {
    try {
      auth.revokeApiKey(req.auth.userId, req.params.id);
      res.status(204).end();
    } catch (err) {
      fail(res, 404, errMsg(err));
    }
  });

  // --- Anzeigen koppeln -------------------------------------------------------------------
  // Anzeige: Kopplung beginnen → Code + QR-Code zeigen → regelmäßig nachfragen, bis bestätigt
  app.post('/api/auth/pair/start', (req, res) => {
    const kioskId = kiosks.isKioskId(req.body?.kiosk) ? req.body.kiosk : null;
    try {
      const p = auth.startPairing({ kioskId, info: { ip: req.ip, agent: String(req.get('user-agent') || '').slice(0, 160) } });
      res.json({ ...p, approveUrl: approveUrl(req, p.code), kioskPaired: kioskId ? auth.isKioskPaired(kioskId) : false });
    } catch (err) {
      fail(res, 429, errMsg(err));
    }
  });

  app.get('/api/auth/pair/qr.svg', (req, res) => {
    const code = String(req.query.code || '').toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) return res.status(400).end();
    const qr = qrcode(0, 'M');
    qr.addData(approveUrl(req, code));
    qr.make();
    res.type('image/svg+xml').set('Cache-Control', 'no-store').send(qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true }));
  });

  app.post('/api/auth/pair/poll', (req, res) => {
    const r = auth.pollPairing(req.body?.pairId);
    if (r.state === 'approved') {
      auth.setCookie(req, res, r.token, auth.DEVICE_COOKIE_MS);
      onChange();
      return res.json({ state: 'approved' });
    }
    res.json({ state: r.state });
  });

  // Handy der Spielleitung: Code ansehen und bestätigen
  app.get('/api/auth/pair/info', (req, res) => {
    if (req.auth?.kind !== 'user') return fail(res, 401, 'Bitte anmelden.');
    const p = auth.pairingByCode(req.query.code);
    if (!p) return fail(res, 404, 'Code nicht gefunden oder abgelaufen.');
    const k = p.kioskId ? kiosks.get(p.kioskId) : null;
    res.json({ ...p, kiosk: k ? { id: k.id, name: k.name, hostname: k.info?.hostname || '', ip: k.info?.ip || '' } : null });
  });

  app.post('/api/auth/pair/approve', (req, res) => {
    if (req.auth?.kind !== 'user') return fail(res, 401, 'Bitte anmelden.');
    // Geräte freigeben ist Technik: nur Admins (Spielleitungen sehen den Code, bitten aber einen Admin)
    if (req.auth.role !== 'admin') return fail(res, 403, 'Nur Admins können Anzeigen freigeben.');
    try {
      const d = auth.approvePairing(req.body?.code, req.body?.name, req.auth);
      onChange();
      res.json(d);
    } catch (err) {
      fail(res, 400, errMsg(err));
    }
  });

  // Kiosk-Browser nach dem Start: Einmal-Anmeldung, die der Agent mit seinem Geräteschlüssel geholt hat
  app.get('/auth/kiosk', (req, res) => {
    const id = String(req.query.id || '');
    const target = `/kiosk.html?id=${encodeURIComponent(id)}`;
    if (!kiosks.isKioskId(id)) return res.redirect('/pair.html');
    const token = auth.active() ? auth.redeemKioskBrowserToken(id, req.query.token) : null;
    if (token) auth.setCookie(req, res, token, auth.DEVICE_COOKIE_MS);
    res.redirect(target);
  });

  // --- Benutzer und Geräte verwalten --------------------------------------------------------
  // Ohne Konten (offener Betrieb) lässt der Wächter alles durch – das erste Konto entsteht aber nur über
  // /api/auth/setup mit dem Einrichtungscode, sonst könnte jeder im Netz einen frischen Server übernehmen.
  const notSetUp = (req, res, next) => (auth.active() ? next() : fail(res, 403, 'Erst das erste Konto mit dem Einrichtungscode unter /login.html anlegen.'));
  app.get('/api/users', (req, res) => res.json(auth.listUsers()));
  app.post('/api/users', notSetUp, (req, res) => {
    try {
      res.status(201).json(auth.createUser(req.body || {}));
    } catch (err) {
      fail(res, 400, errMsg(err));
    }
  });
  app.put('/api/users/:id', notSetUp, (req, res) => {
    try {
      res.json(auth.updateUser(req.params.id, req.body || {}, req.auth));
      onChange();
    } catch (err) {
      fail(res, 400, errMsg(err));
    }
  });
  app.delete('/api/users/:id', notSetUp, (req, res) => {
    try {
      auth.deleteUser(req.params.id, req.auth);
      onChange();
      res.status(204).end();
    } catch (err) {
      fail(res, 400, errMsg(err));
    }
  });

  // Freigegebene Anzeigen: alle Spielleitungen sehen die Liste, umbenennen und Freigabe entziehen nur Admins
  // (Wächter und hier an der Route; ohne Konten gelten alle als Admin)
  const adminRoute = (req, res, next) => (req.auth?.role === 'admin' ? next() : fail(res, 403, 'Nur für Admins.'));
  app.get('/api/devices', (req, res) => {
    const live = devicePresence();
    res.json(auth.listDevices().map((d) => ({ ...d, online: !!live.get(d.id)?.online, shows: live.get(d.id)?.shows || [] })));
  });
  app.put('/api/devices/:id', adminRoute, (req, res) => {
    try {
      auth.renameDevice(req.params.id, req.body?.name);
      onChange();
      res.json({ ok: true });
    } catch (err) {
      fail(res, 400, errMsg(err));
    }
  });
  app.delete('/api/devices/:id', adminRoute, (req, res) => {
    try {
      auth.revokeDevice(req.params.id);
      onChange();
      res.status(204).end();
    } catch (err) {
      fail(res, 404, errMsg(err));
    }
  });
}

/** Adresse der Bestätigungsseite (für den QR-Code) – so, wie der Browser den Server erreicht. */
function approveUrl(req, code) {
  const base = process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/+$/, '') : `${req.protocol}://${req.get('host')}`;
  return `${base}/approve.html?code=${encodeURIComponent(code)}`;
}

/**
 * Socket.IO: nur angemeldete Personen und gekoppelte Geräte; Herkunft muss passen – auch ohne Konten, sonst könnte
 * jede fremde Webseite im Browser per WebSocket Kampagnen lesen und ändern. (Agenten ohne Browser senden keinen Origin.)
 * Ohne Konten zusätzlich nur bekannte Hostnamen (DNS-Rebinding, wie bei HTTP).
 */
export function socketAuth(socket, next) {
  let a = null;
  try {
    const h = socket.handshake.headers;
    a = auth.resolve(auth.tokenFromCookie(h.cookie));
    if (a && h.origin && new URL(h.origin).host !== h.host) a = null;
    if (a?.kind === 'open' && !hostAllowed(h.host)) {
      warnHost(h.host);
      a = null;
    }
  } catch {
    a = null; // Unsinniger Origin oder Cookie: ablehnen, nie den Server mitreißen (Socket.IO fängt hier keine Ausnahmen)
  }
  if (!a) return next(new Error('unauthorized'));
  socket.data.auth = a;
  next();
}
