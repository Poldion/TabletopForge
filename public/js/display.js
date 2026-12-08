// Gemeinsame Helfer für Vollbild-Anzeigen (Spieltisch und Spieler-Display).
import { h, param, api, goToLogin, rawHtml } from './util.js';
import { icon } from './icons.js';
import { FUN_FACTS, PAUSE_QUOTES } from './funfacts.js';
import { tr } from './i18n.js';
import { getRender } from './device-prefs.js';
import { renderFromQuery, resolveRender } from '../../shared/devices.js';

/** Zieladresse für eine Kiosk-Zuweisung oder null, wenn noch nichts zugewiesen ist. */
export function kioskTargetUrl(kioskId, info) {
  // Testmuster zum Nachmessen – braucht keine Kampagne
  if (info?.display?.mode === 'calibrate') return `/table.html?calibrate=1&kiosk=${encodeURIComponent(kioskId)}`;
  const page = info?.display?.mode === 'player' ? 'player.html' : 'table.html';
  const device = `&kiosk=${encodeURIComponent(kioskId)}&name=${encodeURIComponent(info?.name || '')}`;
  // Folgt einem Konto: dessen „folgt mir“-Link – die Anzeige wechselt dann selbst mit der Kampagne, die dort offen ist
  if (info?.follow?.token) return `/${page}?follow=${encodeURIComponent(info.follow.token)}${device}`;
  if (!info?.display?.campaignId) return null;
  return `/${page}?c=${encodeURIComponent(info.display.campaignId)}${device}`;
}

// --- Einrichtung dieses Anzeigegeräts -------------------------------------------------------------------------------
// Kiosk (?kiosk=…): Monitordaten, Hardware-Profil, Hitzeschutz und Darstellung aus /api/kiosks/<id>/display.
// Freigegebene Anzeige (angemeldetes Gerät): Darstellung und Monitordaten aus /api/devices/me. Sonst (Person, offener
// Betrieb) nichts – dann gilt, was unter Einstellungen › Dieses Gerät für diesen Browser eingestellt ist.

/** Stand einer Kiosk-Zuweisung, bei dessen Änderung die Anzeige neu lädt (Neuladen-Befehl, Monitordaten, Darstellung). */
const kioskStamp = (info) => `${info.reloadToken}|${JSON.stringify(info.calibration)}|${JSON.stringify(info.render ?? null)}`;
// Stand, mit dem die Seite gestartet ist (loadDeviceSetup) – sonst ginge eine Änderung kurz nach dem Laden verloren
let kioskBaseline = null;

/** { kind: 'kiosk'|'device'|null, calibration, hardware, hot, render } – nie ein Fehler (Server weg: nichts). */
export async function loadDeviceSetup() {
  const none = { kind: null, calibration: null, hardware: null, hot: false, render: null };
  const kiosk = param('kiosk');
  if (kiosk) {
    try {
      const res = await fetch(`/api/kiosks/${encodeURIComponent(kiosk)}/display`, { cache: 'no-store' });
      if (res.ok) {
        const info = await res.json();
        kioskBaseline = kioskStamp(info);
        return { kind: 'kiosk', calibration: info.calibration || null, hardware: info.performance || null, hot: !!info.hot, render: info.render || null };
      }
    } catch {
      return none; // Server nicht erreichbar – Spieltisch-Maße und Vorgaben
    }
  }
  try {
    // fetch statt api(): ohne Anmeldung (401) nicht zur Anmeldeseite springen – die Seite selbst regelt das
    const res = await fetch('/api/devices/me', { cache: 'no-store' });
    const d = res.ok ? await res.json() : null;
    if (d?.id) return { kind: 'device', calibration: d.calibration || null, hardware: null, hot: false, render: d.render || null };
  } catch {
    /* nicht erreichbar */
  }
  return none;
}

/**
 * Wirksame Darstellung dieser Anzeige (shared/devices.js): Adresse › Gerät (Server) › dieser Browser › Kampagne (nur
 * Spieltisch, älterer Wert) › Hardware des Kiosks › Vorgabe. page: 'table' | 'player'.
 */
export function displayRender(setup, { page = 'table', campaignPerf = null } = {}) {
  return resolveRender({ url: renderFromQuery(param), device: setup?.render, browser: getRender(), campaign: campaignPerf, hardware: setup?.hardware, page, kiosk: !!param('kiosk') });
}

/** Neu laden, wenn ein Admin Darstellung oder Monitordaten dieser freigegebenen Anzeige ändert (oder „Neu laden“). */
export const reloadOnDeviceChange = (socket) => socket?.on?.('device-reload', () => location.reload());

// --- „Folgt mir“ --------------------------------------------------------------------------------------------------
// Mit ?follow=<Kennung> statt ?c=<Kampagne> zeigt die Anzeige die Kampagne, die das Konto hinter dem Link gerade in der
// Spielleitung geöffnet hat. Öffnet es eine andere, meldet der Server das per Socket und die Seite lädt neu (nach einer
// Wiederverbindung fragt sie nach, falls sie eine Meldung verpasst hat). Die Freigabe des Geräts ersetzt der Link nicht.

/**
 * Kampagne dieser Anzeige: fest aus ?c=… oder – mit ?follow=… – die, die die Spielleitung gerade offen hat.
 * Ist dort keine offen (oder gilt der Link nicht), bleibt die Seite beim Warteschirm, bis es eine gibt, und lädt dann neu.
 */
export async function displayCampaign() {
  const token = param('follow');
  if (!token) return param('c');
  let first = null;
  try {
    first = await api('GET', `/api/follow/t/${encodeURIComponent(token)}`);
  } catch {
    /* Server nicht erreichbar (oder Anmeldung nötig – dann leitet api() zur Kopplung) */
  }
  if (first?.campaignId) return first.campaignId;
  waitForCampaign(token, first);
  return new Promise(() => {}); // kehrt nicht zurück: Neuladen, sobald eine Kampagne offen ist
}

/** Link gilt nicht mehr: Auf einem Kiosk holt dessen Startseite gleich den aktuellen (z.B. nach „Neue Links“). */
function kioskRelink(r) {
  const kiosk = param('kiosk');
  if (r?.state !== 'unknown' || !kiosk) return false;
  location.replace(`/kiosk.html?id=${encodeURIComponent(kiosk)}`);
  return true;
}

/** Warteschirm, bis die Spielleitung eine Kampagne öffnet. */
function waitForCampaign(token, first) {
  const show = waitingScreen();
  const paint = (r) =>
    show(
      tr('Warte auf die Spielleitung …'),
      !r ? tr('Server nicht erreichbar – neuer Versuch …') : r.state === 'unknown' ? tr('Dieser Link gilt nicht mehr – den aktuellen gibt es unter Einstellungen › Mein Konto oder „Anzeigen“ der Kampagne.') : r.account ? tr('folgt {name}', { name: r.account }) : '',
    );
  if (kioskRelink(first)) return;
  paint(first);
  const check = (r) => (r?.campaignId ? location.reload() : kioskRelink(r) || paint(r));
  // eslint-disable-next-line no-undef
  const socket = io({ transports: ['websocket', 'polling'] });
  reloadOnDeviceChange(socket);
  socket.on('connect', () => socket.emit('follow', token, check));
  socket.on('follow-target', check);
  socket.on('connect_error', (err) => err?.message === 'unauthorized' && goToLogin());
  socket.on('disconnect', (reason) => {
    paint(null);
    // Vom Server getrennt (z.B. Freigabe entzogen): neu laden – die Seite landet dann bei der Kopplung
    if (reason === 'io server disconnect') location.reload();
  });
}

/** Warteschirm im Stil des Ladebildschirms (Spieltisch: dessen Text zu allen vier Seiten). Liefert einen Setzer. */
function waitingScreen() {
  let el = document.getElementById('loading');
  if (!el) {
    el = h('div.loading-screen', { innerHTML: rawHtml(D20_SVG) }, h('div.quad.s-bottom', { style: { width: 'min(90vw, 120vh)' } }, h('div.boot-title', 'Tabletop Forge'), h('div.boot-sub.loading-title'), h('div.boot-fact.loading-fact')));
    document.body.append(el);
  }
  el.classList.remove('hidden', 'gone');
  // Ruhig: Der Würfel steht still (kann stundenlang so bleiben – auf dem Kiosk soll der Grafikchip nicht arbeiten)
  const dice = el.querySelector('.boot-icon');
  if (dice) dice.style.animation = 'none';
  return (title, hint) => {
    for (const e of el.querySelectorAll('.quad .loading-title')) e.textContent = title;
    for (const e of el.querySelectorAll('.quad .loading-fact')) e.textContent = hint || '';
  };
}

/**
 * Mit der Kampagne verbinden (statt sync.connect()). Bei einem „folgt mir“-Link zusätzlich: neu laden, sobald die
 * Spielleitung eine andere Kampagne öffnet; wird die gezeigte gelöscht, wartet die Anzeige auf die nächste.
 */
export async function connectDisplay(sync) {
  reloadOnDeviceChange(sync.socket);
  const token = param('follow');
  if (!token) return sync.connect();
  const check = (r) => r && r.campaignId !== sync.campaignId && !kioskRelink(r) && location.reload();
  const subscribe = () => sync.socket.emit('follow', token, check);
  sync.socket.on('connect', subscribe);
  if (sync.socket.connected) subscribe();
  sync.socket.on('follow-target', check);
  const connecting = sync.connect();
  // Statt Meldung und Startseite (fester Link): neu laden – dann wartet die Anzeige auf die nächste Kampagne
  sync.socket.off('campaign-deleted').on('campaign-deleted', () => location.reload());
  try {
    return await connecting;
  } catch {
    setTimeout(() => location.reload(), 1500); // Kampagne gerade gelöscht
    return new Promise(() => {});
  }
}

/**
 * Läuft die Anzeige auf einem Kiosk-Gerät (?kiosk=…), wird regelmäßig geprüft, ob sich die
 * Zuweisung geändert hat oder ein Neuladen angefordert wurde.
 */
function watchKiosk() {
  const kioskId = param('kiosk');
  if (!kioskId) return;
  document.body.classList.add('kiosk');
  let token = null;
  const here = location.pathname + location.search;
  setInterval(async () => {
    try {
      const res = await fetch(`/api/kiosks/${encodeURIComponent(kioskId)}/display`, { cache: 'no-store' });
      if (!res.ok) return;
      const info = await res.json();
      // Für die Seite selbst (z.B. Hitzeschutz der Tischanzeige)
      window.dispatchEvent(new CustomEvent('kiosk-info', { detail: info }));
      // Neu laden bei geänderter Zuweisung, Neuladen-Befehl, geänderten Monitordaten oder geänderter Darstellung
      const stamp = kioskStamp(info);
      if (token === null) token = kioskBaseline ?? stamp;
      const target = kioskTargetUrl(kioskId, info);
      if (target !== here || stamp !== token) location.replace(`/kiosk.html?id=${encodeURIComponent(kioskId)}`);
    } catch {
      /* Server kurz nicht erreichbar – nächster Versuch */
    }
  }, 5000);
}

export function setupDisplayChrome(extraButtons = []) {
  document.body.classList.add('display');
  watchKiosk();
  const fsBtn = h(
    'button',
    {
      onclick: () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.().catch(() => {});
      },
    },
    icon('maximize'),
    tr(' Vollbild'),
  );
  document.body.append(h('div.display-hint', ...extraButtons, fsBtn));

  let hideTimer;
  const show = () => {
    document.body.classList.add('show-cursor');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => document.body.classList.remove('show-cursor'), 2500);
  };
  window.addEventListener('mousemove', show);

  // Bildschirm nicht in den Ruhezustand gehen lassen
  let lock = null;
  const requestLock = async () => {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen');
    } catch {
      lock = null;
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !lock) requestLock();
  });
  requestLock();
}

export function connectionBadge(sync) {
  const badge = h('div', {
    style: {
      position: 'fixed',
      left: '10px',
      bottom: '10px',
      padding: '4px 10px',
      borderRadius: '12px',
      background: '#000a',
      color: '#f88',
      font: '13px sans-serif',
      zIndex: 20,
    },
  });
  document.body.append(badge);
  sync.onStatus((s) => {
    badge.textContent = s.connected ? '' : tr('Verbindung getrennt – verbinde neu …');
    badge.style.display = s.connected ? 'none' : 'block';
  });
}

/**
 * Vierseitige Anordnung der Start-/Lade-/Pausenbildschirme: den Textblock (.quad) für jede Seite des liegenden
 * TVs kopieren (unten, oben, rechts, links – je zum Rand hin lesbar). Liefert Setzer, die alle Kopien ändern.
 */
export function quadSides(screen) {
  const base = screen.querySelector('.quad');
  base.classList.add('s-bottom');
  // Seiten, die schon fest in der Seite stehen (Start ohne Zwischenbild), nicht noch einmal anlegen
  const missing = ['s-top', 's-right', 's-left'].filter((side) => !screen.querySelector(`.quad.${side}`));
  for (const side of missing) {
    const copy = base.cloneNode(true);
    copy.classList.replace('s-bottom', side);
    copy.setAttribute('aria-hidden', 'true');
    screen.append(copy);
  }
  const all = (sel) => screen.querySelectorAll(`.quad ${sel}`);
  return {
    text: (sel, text) => all(sel).forEach((e) => (e.textContent = text)),
    toggle: (sel, cls, on) => all(sel).forEach((e) => e.classList.toggle(cls, on)),
  };
}

/**
 * Ladebildschirm mit wechselnden D&D-Fakten (Element #loading aus der Seite). Er ist beim Laden der Seite
 * sofort sichtbar; set(true) zeigt ihn nach kurzer Verzögerung wieder (schnelle Kartenwechsel blitzen nicht),
 * set(false) blendet ihn aus.
 */
export function loadingScreen() {
  const el = document.getElementById('loading');
  if (!el) return { set() {} };
  const q = quadSides(el);
  const setFact = (text) => q.text('.loading-fact', text);
  let order = [];
  const next = () => {
    if (!order.length) order = FUN_FACTS.map((f) => [Math.random(), f]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    return order.pop();
  };
  setFact(next());
  let rotate = null;
  let showTimer = null;
  let goneTimer = null;
  const startRotation = () => {
    clearInterval(rotate);
    rotate = setInterval(() => {
      q.toggle('.loading-fact', 'fade', true);
      setTimeout(() => {
        setFact(next());
        q.toggle('.loading-fact', 'fade', false);
      }, 600);
    }, 7000);
  };
  startRotation();
  let shown = true;
  return {
    set(on, text) {
      if (text) q.text('.loading-title', text);
      clearTimeout(showTimer);
      clearTimeout(this.maxTimer);
      // Sicherheitsnetz: lädt eine Karte gar nicht (z.B. Datei fehlt), nicht ewig den Tisch verdecken
      if (on) this.maxTimer = setTimeout(() => this.set(false), 20000);
      if (on === shown) return;
      if (on) {
        showTimer = setTimeout(() => {
          shown = true;
          clearTimeout(goneTimer);
          setFact(next());
          el.classList.remove('gone');
          requestAnimationFrame(() => el.classList.remove('hidden'));
          startRotation();
        }, 400);
      } else {
        shown = false;
        el.classList.add('hidden');
        clearInterval(rotate);
        // Nach dem Ausblenden ganz entfernen, damit die Animation auf dem Pi keine Leistung kostet
        goneTimer = setTimeout(() => el.classList.add('gone'), 600);
      }
    },
  };
}

const D20_SVG = '<svg class="boot-icon" viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" /><polygon points="50,24 74,64 26,64" /><path d="M50,4 50,24 M90,27 74,64 M10,27 26,64 M90,73 74,64 M10,73 26,64 M50,96 50,64 M50,24 90,27 M50,24 10,27 M26,64 50,96 74,64" /></svg>';

/**
 * Pausenbildschirm, wenn die Spielleitung den Tisch verdunkelt: „Kurze Pause“ mit wechselnden Sprüchen
 * oder einer eigenen Nachricht der Spielleitung.
 */
export function pauseScreen() {
  // Auftritt: Der Würfel fällt von oben auf die Karte (Schatten wird dunkler), beim Aufprall läuft eine Druckwelle
  // nach außen und färbt den Tisch schwarz, dann erscheinen die Texte – nur Transform/Deckkraft, das rechnet der
  // Grafikchip (auch auf dem Pi)
  // Abgang: Der Würfel taucht in den Tisch ab, dann läuft wieder eine Welle nach außen – diesmal wird die Karte
  // innerhalb der Welle sichtbar (pause-reveal: Canvas, auf dem die Dunkelheit mit wachsendem Loch gezeichnet wird)
  const el = h('div.loading-screen.pause-screen.hidden.gone', {
    innerHTML: rawHtml(`<div class="pause-wave"></div><div class="pause-wave pause-wave2"></div><div class="pause-fill"></div><canvas class="pause-reveal"></canvas><div class="pause-shadow"></div>${D20_SVG}`),
  });
  const reveal = el.querySelector('.pause-reveal');
  const SINK_MS = 650; // Würfel taucht ab (siehe pause-sink in style.css)
  const REVEAL_MS = 1800; // Welle legt die Karte frei
  let revealRaf = 0;
  const stopReveal = () => {
    cancelAnimationFrame(revealRaf);
    revealRaf = 0;
    el.classList.remove('leave', 'revealing');
  };
  const leave = () => {
    stopReveal();
    el.classList.remove('enter');
    el.classList.add('leave');
    const t0 = performance.now() + SINK_MS;
    const frame = (now) => {
      if (now < t0) {
        revealRaf = requestAnimationFrame(frame);
        return;
      }
      // Halbe Auflösung (die Welle ist ohnehin weich) – ein Viertel der Pixel je Bild, der Browser skaliert hoch
      const W = Math.round(el.clientWidth / 2);
      const H = Math.round(el.clientHeight / 2);
      if (reveal.width !== W || reveal.height !== H) {
        reveal.width = W;
        reveal.height = H;
      }
      const ctx = reveal.getContext('2d');
      const p = Math.min(1, (now - t0) / REVEAL_MS);
      const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 2.2);
      const min = Math.min(W, H);
      const maxR = Math.hypot(W, H) / 2 + min * 0.12;
      const cx = W / 2;
      const cy = H / 2;
      const soft = min * 0.06;
      const rimW = min * 0.045;
      const r = ease(p) * maxR;
      // Dunkelheit mit weichem Loch in der Mitte …
      ctx.fillStyle = '#0b0a08';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'destination-out';
      const hole = ctx.createRadialGradient(cx, cy, Math.max(0, r - soft), cx, cy, Math.max(1, r));
      hole.addColorStop(0, 'rgba(0,0,0,1)');
      hole.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hole;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, r), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      // … und goldener Saum an der Welle, dahinter ein blasserer Nachhall
      const rim = (radius, alpha) => {
        if (radius <= 0) return;
        const g = ctx.createRadialGradient(cx, cy, Math.max(0, radius - rimW), cx, cy, radius + rimW * 0.6);
        g.addColorStop(0, 'rgba(201,162,74,0)');
        g.addColorStop(0.55, `rgba(230,190,95,${alpha})`);
        g.addColorStop(1, 'rgba(201,162,74,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + rimW * 0.6, 0, Math.PI * 2);
        ctx.fill();
      };
      rim(r, 0.75 * (1 - p * 0.4));
      rim(ease((now - t0 - 220) / REVEAL_MS) * maxR, 0.35 * (1 - p));
      if (!el.classList.contains('revealing')) el.classList.add('revealing');
      if (p < 1) {
        revealRaf = requestAnimationFrame(frame);
      } else {
        stopReveal();
        el.classList.add('hidden', 'gone');
      }
    };
    revealRaf = requestAnimationFrame(frame);
  };
  el.append(h('div.quad', h('div.boot-title', tr('Kurze Pause')), h('div.boot-sub', tr('Gleich geht es weiter …')), h('div.boot-fact')));
  document.body.append(el);
  const q = quadSides(el);
  const setFact = (text) => q.text('.boot-fact', text);
  let order = [];
  const next = () => {
    if (!order.length) order = PAUSE_QUOTES.map((q) => [Math.random(), q]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    return order.pop();
  };
  let rotate = null;
  let goneTimer = null;
  let shown = false;
  let custom = '';
  return {
    set(on, text = '') {
      const msg = String(text || '').trim();
      if (msg !== custom) {
        custom = msg;
        setFact(msg || next());
      }
      if (on === shown) return;
      shown = on;
      clearInterval(rotate);
      clearTimeout(goneTimer);
      if (on) {
        if (!custom) setFact(next());
        stopReveal();
        el.classList.remove('gone', 'enter');
        void el.offsetWidth; // Auftritts-Animation jedes Mal von vorn
        el.classList.add('enter');
        requestAnimationFrame(() => el.classList.remove('hidden'));
        // Eigene Nachricht bleibt stehen, sonst alle 9 s ein neuer Spruch
        rotate = setInterval(() => {
          if (custom) return;
          q.toggle('.boot-fact', 'fade', true);
          setTimeout(() => {
            setFact(next());
            q.toggle('.boot-fact', 'fade', false);
          }, 600);
        }, 9000);
      } else if (el.classList.contains('gone')) {
        el.classList.add('hidden');
      } else {
        leave();
      }
    },
  };
}
