// Einstellungen › Anzeigen & Geräte › Geräte: EINE Liste aller Anzeigegeräte – Kiosks (mit Agent) und freigegebene
// Browser-Anzeigen. Ein Kiosk, der zugleich als Anzeige freigegeben ist, erscheint nur einmal (shared/devices.js).
// Je Gerät: Name · was es zeigt · Monitor (eigene Maße oder Standard) · Darstellung (flüssig/sparsam, Experten) · Netz
// und WLAN (nur Kiosk) · Neu laden / Neustart / Update · Freigabe entziehen · zuletzt gesehen bzw. online.
// Dazu „Code eingeben“ (neue Anzeige freigeben) und die Kiosk-Updates (eigener Abschnitt).
// Rechte (Runde 1): ändern nur Admins (der Server prüft es ebenso); bedienen – was ein Kiosk zeigt, neu laden, neu
// starten, Testmuster – alle Spielleitungen. Ohne Konten darf jeder alles (den Hinweis zeigt der Bereich oben).
// Die kompakte Bedienung unter „Anzeigen“ der Kampagne steht in kiosk-admin.js und nutzt die Helfer von hier.
import { h, fill, api, toast, confirm2 } from './util.js';
import { icon } from './icons.js';
import { sanitizeTable } from '/shared/calibration.js';
import { mergeDevices, cleanRender } from '/shared/devices.js';
import { tr, locale, tLegacy } from './i18n.js';
import { techAccess, adminOnlyNote, lockInputs } from './tech-access.js';
import { calibrationForm, tableSummaryText } from './calibration-form.js';
import { renderForm, renderSummary } from './render-form.js';

// Agent-Versionen vor 1.7.0 haben keinen Geräteschlüssel (Anmeldung)
export const agentTooOld = (v) => {
  const [a = 0, b = 0] = String(v).split('.').map(Number);
  return a < 1 || (a === 1 && b < 7);
};

// Systemvariante des Geräts und Gerät eines Update-Pakets (Eigennamen, nicht übersetzt)
export const OS_LABEL = { buildroot: 'Buildroot', raspios: 'Raspberry Pi OS', armbian: 'Armbian' };
export const BOARD_LABEL = { zero2w: 'Raspberry Pi Zero 2 W', opizero2w: 'Orange Pi Zero 2W' };

export const ago = (ts) => {
  if (!ts) return tr('nie');
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return tr('vor {s} s', { s: Math.max(0, s) });
  if (s < 3600) return tr('vor {round} min', { round: Math.round(s / 60) });
  return new Date(ts).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
};
const when = (t) => (t ? new Date(t).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : '–');

/**
 * Meldungen, die Kiosks selbst schicken (Update-Stand aus ota.py, deutsch, z.B. „Update fehlgeschlagen: Prüfsumme von …
 * stimmt nicht – Download beschädigt“), in der Sprache der Ansicht – Muster mit eingesetzten Werten, auch verschachtelt.
 * Die Kiosk-Software bleibt unverändert (kein neues Image nötig); Unbekanntes bleibt, wie es ist.
 */
export const deviceMessage = (s) => tLegacy(s);

/** Ausstehende Befehle eines Kiosks lesbar („Neu laden“, „Update 3.1.0“). */
export function commandLabel(cmd) {
  const c = String(cmd || '');
  if (c.startsWith('update:')) return tr('Update {version} installieren', { version: c.slice(7) });
  return { reload: tr('Neu laden'), 'restart-browser': tr('Browser neu starten'), reboot: tr('Gerät neu starten') }[c] || c;
}

/** Befehl an einen Kiosk (neu laden, Browser/Gerät neu starten). */
export async function kioskCommand(id, cmd, msg) {
  try {
    await api('POST', `/api/kiosks/${id}/command`, { cmd });
    toast(msg);
  } catch (err) {
    toast(err.message);
  }
}

/** Was ein Kiosk zeigt (kurz): „Spieltisch“, „Spieler-Display“ oder „Testmuster“. */
const modeLabel = (mode) => (mode === 'player' ? tr('Spieler-Display') : mode === 'calibrate' ? tr('Testmuster (Kalibrierung)') : tr('Spieltisch'));

/**
 * Auswahl, was ein Kiosk zeigt (feste Kampagne oder „folgt <Konto>“, Spieltisch/Spieler-Display/Testmuster) – Bedienen,
 * also für alle Spielleitungen. ctx: { campaigns, followTargets, cid (offene Kampagne für „Diese Kampagne“), put(id, body) }.
 * Liefert { row, info } (info: was ein folgender Kiosk gerade zeigt).
 */
export function showsControls(k, { campaigns = [], followTargets = [], cid = null, put }) {
  const following = k.display.follow || null;
  const followOption = (owner, account) =>
    h('option', { value: `follow:${owner}`, selected: owner === following }, account ? tr('folgt {name}', { name: account }) : tr('folgt der Spielleitung (zuletzt geöffnete Kampagne)'));
  const campSel = h(
    'select',
    { 'aria-label': tr('Kampagne'), dataset: { fk: `${k.id}:camp` } },
    h('option', { value: '' }, tr('– keine Kampagne –')),
    h(
      'optgroup',
      { label: tr('Folgt der Spielleitung') },
      followTargets.map((f) => followOption(f.owner, f.account)),
      // Konto inzwischen gelöscht: Zuweisung sichtbar lassen, bis sie geändert wird
      following && !followTargets.some((f) => f.owner === following) ? h('option', { value: `follow:${following}`, selected: true }, tr('folgt einem gelöschten Konto')) : null,
    ),
    h('optgroup', { label: tr('Feste Kampagne') }, campaigns.map((c) => h('option', { value: c.id, selected: !following && c.id === k.display.campaignId }, c.name))),
  );
  const modeSel = h(
    'select',
    { 'aria-label': tr('Anzeige'), dataset: { fk: `${k.id}:mode` } },
    ['table', 'player', 'calibrate'].map((m) => h('option', { value: m, selected: k.display.mode === m }, modeLabel(m))),
  );
  const saveDisplay = () => {
    const f = campSel.value.startsWith('follow:') ? campSel.value.slice(7) : null;
    put(k.id, { display: { campaignId: f ? null : campSel.value || null, follow: f, mode: modeSel.value } });
  };
  campSel.addEventListener('change', saveDisplay);
  modeSel.addEventListener('change', saveDisplay);
  const row = h(
    'div.row.device-shows',
    h('span.small.muted', tr('Zeigt')),
    h('div.device-shows-campaign', campSel),
    h('div.device-shows-mode', modeSel),
    cid && k.display.campaignId !== cid ? h('button.small', { type: 'button', onclick: () => put(k.id, { display: { campaignId: cid, mode: modeSel.value } }), title: tr('Die aktuell geöffnete Kampagne zuweisen') }, tr('Diese Kampagne')) : null,
  );
  const info = k.following
    ? h(
        'div.small.muted',
        { style: { marginTop: '4px' } },
        k.following.state === 'ok'
          ? tr('Zeigt gerade: {campaign}', { campaign: k.following.campaign })
          : k.following.state === 'waiting'
            ? tr('Wartet, bis dort eine Kampagne geöffnet wird.')
            : tr('Dieses Konto gibt es nicht mehr – bitte neu zuweisen.'),
      )
    : null;
  return { row, info };
}

/** Was eine freigegebene Browser-Anzeige gerade zeigt (vom Server aus ihren Verbindungen). */
function browserShows(d) {
  if (!d.online) return tr('nicht verbunden');
  if (!d.shows?.length) return tr('verbunden');
  return d.shows
    .map((s) => {
      const page = s.page === 'player' ? tr('Spieler-Display') : s.page === 'table' ? tr('Spieltisch') : null;
      const camp = s.campaign ? tr('„{name}“', { name: s.campaign }) : null; // Anführungszeichen der Sprache
      if (s.follow) return [tr('folgt {name}', { name: s.follow }), page, camp || tr('wartet')].filter(Boolean).join(' · ');
      return [page, camp].filter(Boolean).join(' · ');
    })
    .join(' / ');
}

/** Signatur eines Pakets: vom Server geprüft (KIOSK_UPDATE_PUBKEY), signiert, ungültig oder keine. */
function signatureBadge(u) {
  if (u.verified === true) {
    return h('span.small', { style: { color: 'var(--ok)' }, title: tr('Signatur vom Server geprüft (Schlüssel {key})', { key: u.keyId }) }, icon('check'), tr(' signiert'));
  }
  if (u.signed && u.verified !== false) {
    return h('span.small', { title: tr('Signiert mit Schlüssel {key} – Geräte mit Update-Schlüssel prüfen die Signatur selbst.', { key: u.keyId || '?' }) }, tr('signiert'));
  }
  if (u.signed) {
    return h('span.small', { style: { color: '#e05050' }, title: tr('Die Signatur passt nicht zum Update-Schlüssel des Servers (KIOSK_UPDATE_PUBKEY).') }, tr('Signatur ungültig'));
  }
  return h('span.small', { style: { color: '#e0a030' }, title: tr('Geräte mit Update-Schlüssel installieren dieses Paket nicht.') }, tr('nicht signiert'));
}

/**
 * Geräteliste. live: Verbindung mit .socket (Meldung „kiosks“: Kiosk oder Anzeige geändert, verbunden, getrennt),
 * cid: offene Kampagne (für „Diese Kampagne“, sonst null), accounts: Anmeldung eingerichtet (freigegebene Anzeigen,
 * „Code eingeben“). Liefert { el, updatesEl } – updatesEl: Kiosk-Updates als eigener Abschnitt.
 */
export function createDeviceList(live, cid = null, { accounts = false } = {}) {
  const el = h('div.device-list');
  const updatesEl = h('div');
  let kiosks = [];
  let devices = [];
  let campaigns = [];
  let followTargets = []; // wem ein Kiosk folgen kann: Konten (ohne Konten: das gemeinsame Ziel „*“)
  let updates = []; // hochgeladene Update-Pakete (neueste zuerst)
  let uploading = null; // Fortschritt beim Hochladen eines Pakets (0–100)
  let globalTable = null; // Spieltisch-Maße: Standard und Vorlage für eigene Monitordaten
  let loaded = false;
  let failed = null;
  const openPanel = new Map(); // Geräteschlüssel → offener Bereich (monitor | render | net)
  const ownMonitor = new Map(); // Geräteschlüssel → „Eigene Monitordaten“ gewählt, aber noch nicht gespeichert
  const keep = new Map(); // offene Formulare (Monitor, Netz) bleiben beim Neuaufbau erhalten, bis gespeichert
  const netDrafts = new Map();
  const expertsOpen = new Set(); // Geräteschlüssel mit aufgeklappten Expertenwerten
  const renderDrafts = new Map(); // Darstellung: geänderte, noch nicht übernommene Werte je Gerät (bleiben beim Neuaufbau)
  let access = { open: false, admin: false };
  techAccess().then((a) => {
    access = a;
    keep.clear(); // vorher gebaute Formulare kannten die Rechte noch nicht
    render();
  });

  // Nach eigenen Änderungen sofort neu aufbauen (auch wenn die eben benutzte Auswahl den Fokus hat – er bleibt dort)
  const guarded = async (fn, ok) => {
    try {
      await fn();
      if (ok) toast(ok);
    } catch (err) {
      toast(err.message);
    }
    load(true);
  };
  const putKiosk = (id, body, ok) => guarded(() => api('PUT', `/api/kiosks/${id}`, body), ok);
  const putSetup = (id, body, ok) => guarded(() => api('PUT', `/api/devices/${id}/setup`, body), ok);

  // --- Monitor: eigene Maße oder Spieltisch-Maße (Standard) – dasselbe Formular wie die Spieltisch-Maße -----------
  function monitorPanel(e) {
    const isKiosk = e.kind === 'kiosk';
    const saved = isKiosk ? e.kiosk.desired?.monitor || null : e.device.monitor || null;
    const own = ownMonitor.has(e.key) ? ownMonitor.get(e.key) : !!saved;
    const std = globalTable ? tableSummaryText(sanitizeTable(globalTable)) : '';
    const choose = async (wantOwn) => {
      if (wantOwn === own) return;
      if (!wantOwn && saved) {
        if (!(await confirm2(tr('Eigene Monitordaten von „{name}“ verwerfen? Es gelten dann die Spieltisch-Maße.', { name: e.name }), { ok: tr('Verwerfen') }))) return;
        ownMonitor.delete(e.key);
        keep.delete(`${e.key}:monitor`);
        if (isKiosk) putKiosk(e.kiosk.id, { desired: { monitor: null } }, tr('Es gelten wieder die Spieltisch-Maße.'));
        else putSetup(e.device.id, { monitor: null }, tr('Es gelten wieder die Spieltisch-Maße.'));
        return;
      }
      ownMonitor.set(e.key, wantOwn);
      render();
    };
    const seg = h(
      'div.seg.device-seg',
      { role: 'group', 'aria-label': tr('Monitor') },
      h('button', { type: 'button', class: own ? '' : 'active', 'aria-pressed': own ? 'false' : 'true', disabled: !access.admin, onclick: () => choose(false) }, tr('Spieltisch-Maße (Standard)')),
      h('button', { type: 'button', class: own ? 'active' : '', 'aria-pressed': own ? 'true' : 'false', disabled: !access.admin, onclick: () => choose(true) }, tr('Eigene Monitordaten')),
    );
    // Testmuster auf genau diesem Gerät: Kiosk wechselt in den Modus „Testmuster“ (Bedienen – alle Spielleitungen)
    let test = null;
    if (isKiosk) {
      const k = e.kiosk;
      const testing = k.display.mode === 'calibrate';
      test = h('button.small', {
        type: 'button',
        class: testing ? 'active' : '',
        title: tr('Testmuster mit 10-Felder-Linie auf diesem Gerät anzeigen'),
        onclick: () => {
          // Zuweisung bleibt erhalten (folgt sie nachweislich einem gelöschten Konto, fällt sie weg)
          const gone = k.display.follow && followTargets.length && !followTargets.some((f) => f.owner === k.display.follow);
          putKiosk(k.id, { display: { campaignId: k.display.campaignId, follow: gone ? null : k.display.follow || null, mode: testing ? 'table' : 'calibrate' } });
        },
      }, icon('ruler'), testing ? tr(' Testmuster beenden') : tr(' Testmuster zeigen'));
    }
    let body;
    if (!own) {
      body = h('p.small.muted', tr('Es gelten die Spieltisch-Maße: {x}', { x: std }));
    } else {
      const cacheKey = `${e.key}:monitor`;
      if (!keep.has(cacheKey)) {
        const start = sanitizeTable(saved || globalTable || {}, globalTable || undefined);
        const { el: form } = calibrationForm({
          table: start,
          base: sanitizeTable(globalTable || {}),
          output: isKiosk,
          card: false,
          locked: !access.admin,
          saveLabel: isKiosk ? tr('Speichern & übertragen') : tr('Speichern'),
          onSave: async (table) => {
            if (isKiosk) await api('PUT', `/api/kiosks/${e.kiosk.id}`, { desired: { monitor: table } });
            else await api('PUT', `/api/devices/${e.device.id}/setup`, { monitor: table });
            keep.delete(cacheKey);
            ownMonitor.delete(e.key);
            toast(isKiosk ? tr('Gespeichert – die Anzeige übernimmt die Monitordaten gleich, einen neuen HDMI-Modus beim nächsten Kontakt.') : tr('Gespeichert – die Anzeige lädt neu und übernimmt die Monitordaten.'));
            load();
            return null;
          },
        });
        keep.set(cacheKey, form);
      }
      body = h('div', saved ? null : h('p.small.device-unsaved', icon('alert'), tr(' Noch nicht gespeichert – bis dahin gelten die Spieltisch-Maße.')), keep.get(cacheKey));
    }
    return h(
      'div.device-panel',
      h('div.row.device-panel-head', seg, h('span.spacer'), test),
      isKiosk ? null : h('p.small.muted', tr('Das Testmuster zeigst du am Gerät selbst mit der Adresse /table.html?calibrate=1.')),
      body,
    );
  }

  // --- Darstellung: flüssig/sparsam und Expertenwerte je Gerät (Frage 3) ------------------------------------------
  function renderPanel(e) {
    const isKiosk = e.kind === 'kiosk';
    const value = isKiosk ? e.kiosk.render : e.device.render;
    let auto;
    if (isKiosk && e.kiosk.display.mode === 'player') auto = tr('sparsam');
    else if (isKiosk) auto = e.kiosk.performance === 'low' ? tr('sparsam, passend zur Hardware') : tr('flüssig, passend zur Hardware');
    else auto = tr('Spieltisch flüssig, Spieler-Display sparsam');
    // Wie Monitor und Netz: erst sammeln, dann „Übernehmen“ – jede Übernahme lädt die laufende Anzeige einmal neu
    // (vorher speicherte jede einzelne Auswahl sofort, drei Expertenwerte bedeuteten drei Neuladungen)
    const saved = cleanRender(value) || null;
    const same = (r) => JSON.stringify(cleanRender(r) || null) === JSON.stringify(saved);
    const draft = renderDrafts.has(e.key) ? renderDrafts.get(e.key) : saved;
    const applyBtn = h('button.primary', { type: 'button', disabled: same(draft), dataset: { fk: `${e.key}:render:apply` } }, icon('check'), tr(' Übernehmen'));
    const note = h('span.small');
    const paintState = (r) => {
      const dirty = !same(r);
      applyBtn.disabled = !dirty;
      note.className = dirty ? 'small device-unsaved' : 'small muted';
      note.textContent = dirty ? tr('Noch nicht übernommen.') : tr('Übernehmen lädt die Anzeige einmal neu.');
    };
    applyBtn.addEventListener('click', async () => {
      const r = renderDrafts.has(e.key) ? renderDrafts.get(e.key) : saved;
      applyBtn.disabled = true;
      try {
        await api('PUT', isKiosk ? `/api/kiosks/${e.kiosk.id}` : `/api/devices/${e.device.id}/setup`, { render: cleanRender(r) || null });
        renderDrafts.delete(e.key);
        toast(tr('Übernommen – die Anzeige lädt neu und übernimmt die Darstellung.'));
      } catch (err) {
        toast(err.message);
      }
      load(true);
    });
    const form = renderForm({
      value: draft,
      auto,
      locked: !access.admin,
      expertsOpen: expertsOpen.has(e.key),
      onChange: (r) => {
        if (same(r)) renderDrafts.delete(e.key);
        else renderDrafts.set(e.key, r);
        paintState(r);
      },
    });
    paintState(draft);
    form.querySelectorAll('select').forEach((sel, i) => (sel.dataset.fk = `${e.key}:render:${i}`));
    form.querySelector('details')?.addEventListener('toggle', (ev) => (ev.target.open ? expertsOpen.add(e.key) : expertsOpen.delete(e.key)));
    return h(
      'div.device-panel',
      form,
      access.admin ? h('div.row.end.device-apply', note, applyBtn) : null,
      h('p.small.muted', isKiosk ? tr('Automatisch: eine ältere Vorgabe der Kampagne (falls gesetzt), sonst passend zur Hardware des Geräts.') : tr('Automatisch: was im Browser des Geräts unter Einstellungen › Dieses Gerät steht, sonst eine ältere Vorgabe der Kampagne bzw. die Vorgabe.')),
    );
  }

  // --- Netz und WLAN, Browser (nur Kiosk) -------------------------------------------------------------------------
  function netPanel(e) {
    const k = e.kiosk;
    const cacheKey = `${e.key}:net`;
    if (keep.has(cacheKey)) return keep.get(cacheKey);
    if (!netDrafts.has(k.id)) {
      netDrafts.set(k.id, {
        serverUrl: k.desired.serverUrl || location.origin,
        hostname: k.desired.hostname || k.info.hostname || '',
        country: k.desired.country || 'DE',
        wifi: (k.desired.wifi || []).map((w) => ({ ssid: w.ssid, psk: '', hasPsk: w.hasPsk })),
        engine: k.desired.browser?.engine || 'cog',
        gpu: k.desired.browser?.gpu || 'auto',
        fps: String(k.desired.browser?.fps || 'auto'),
      });
    }
    const d = netDrafts.get(k.id);
    const input = (key, attrs = {}) => {
      const i = h('input', { value: d[key] ?? '', ...attrs });
      i.addEventListener('input', () => (d[key] = i.value));
      return i;
    };
    const select = (key, label, options) => {
      const sel = h('select', Object.entries(options).map(([v, l]) => h('option', { value: v, selected: d[key] === v }, l)));
      sel.addEventListener('change', () => (d[key] = sel.value));
      return h('div', h('label', label), sel);
    };
    const wifiRows = h('div.list');
    const renderWifi = () =>
      fill(
        wifiRows,
        d.wifi.map((w, idx) => {
          const ssid = h('input', { value: w.ssid, placeholder: tr('WLAN-Name (SSID)'), 'aria-label': tr('WLAN-Name (SSID)') });
          ssid.addEventListener('input', () => (w.ssid = ssid.value));
          const psk = h('input', { type: 'password', value: w.psk, placeholder: w.hasPsk ? tr('•••••• gespeichert – leer lassen zum Behalten') : tr('Passwort'), 'aria-label': tr('Passwort'), autocomplete: 'new-password' });
          psk.addEventListener('input', () => (w.psk = psk.value));
          return h('div.kiosk-wifi', ssid, psk, h('button.small', { type: 'button', title: tr('Netz entfernen'), 'aria-label': tr('Netz entfernen'), onclick: () => (d.wifi.splice(idx, 1), renderWifi()) }, icon('trash')));
        }),
        d.wifi.length ? null : h('p.small.muted', tr('Keine WLAN-Netze hinterlegt (z.B. bei LAN-Kabel).')),
      );
    renderWifi();
    const engines = Object.entries({ cog: tr('cog / WPE WebKit (schlank, empfohlen für Pi Zero 2 W)'), chromium: tr('Chromium (mehr Speicherbedarf)') })
      // Nur Browser anbieten, die auf dem Gerät vorhanden sind (Buildroot-Image: nur cog)
      .filter(([v]) => !k.info.engines?.length || k.info.engines.includes(v) || d.engine === v);
    const pending = k.desired.rev > k.reportedRev;
    const panel = h(
      'div.device-panel.kiosk-settings',
      h('div.grid3', h('div', h('label', tr('Server-Adresse')), input('serverUrl', { placeholder: 'http://192.168.x.x:4300' })), h('div', h('label', tr('Hostname')), input('hostname', { placeholder: tr('dnd-tisch') })), h('div', h('label', tr('WLAN-Land')), input('country', { maxlength: 2, placeholder: 'DE' }))),
      h('label', tr('WLAN-Netze (das Gerät verbindet sich mit dem ersten erreichbaren)')),
      wifiRows,
      h('div.row', { style: { marginTop: '8px' } }, h('button.small', { type: 'button', onclick: () => (d.wifi.push({ ssid: '', psk: '', hasPsk: false }), renderWifi()) }, icon('plus'), tr(' WLAN hinzufügen'))),
      h('div.section-title', tr('Browser auf dem Gerät')),
      h(
        'div.grid3',
        select('engine', tr('Browser auf dem Gerät'), Object.fromEntries(engines)),
        select('gpu', tr('Grafikbeschleunigung im Browser (bei weißem oder flackerndem Bild ausschalten)'), { auto: tr('Automatisch (an; nur Chromium auf Pi Zero 2 W / Pi 3: aus)'), on: tr('An'), off: tr('Aus (Software-Darstellung)') }),
        select('fps', tr('Bildrate (wirkt auf Geräten, deren Browser im Wayland-Kiosk läuft – z.B. Orange Pi)'), { auto: tr('Automatisch (Orange Pi: 30 Bilder pro Sekunde)'), 30: tr('30 Bilder pro Sekunde (kühler)'), 60: tr('60 Bilder pro Sekunde (flüssiger, wärmer)') }),
      ),
      h(
        'div.row',
        { style: { marginTop: '10px' } },
        pending ? h('span.small', { style: { color: '#e0a030' } }, tr('Wird beim nächsten Kontakt übertragen …')) : k.desired.rev ? h('span.small', { style: { color: 'var(--ok)' } }, icon('check'), tr(' Auf dem Gerät gespeichert (Stand {reportedRev})', { reportedRev: k.reportedRev })) : null,
        h('span.spacer'),
        access.admin
          ? h('button.primary.small', {
              type: 'button',
              onclick: async () => {
                try {
                  await api('PUT', `/api/kiosks/${k.id}`, { desired: { serverUrl: d.serverUrl, hostname: d.hostname, country: d.country, wifi: d.wifi.map((w) => ({ ssid: w.ssid, psk: w.psk })), browser: { engine: d.engine, gpu: d.gpu, fps: d.fps, flags: k.desired.browser?.flags || '' } } });
                  netDrafts.delete(k.id);
                  keep.delete(cacheKey);
                  toast(tr('Gespeichert – das Gerät übernimmt die Einstellungen beim nächsten Kontakt.'));
                } catch (err) {
                  toast(err.message);
                }
                load();
              },
            }, icon('check'), tr(' Speichern & übertragen'))
          : null,
      ),
      h('p.small.muted', tr('Das Gerät schaltet seine Boot-Partition dafür kurz auf Schreiben, speichert und schaltet sofort wieder auf schreibgeschützt. Eine geänderte Server-Adresse wirkt nach einem Neustart des Browsers.')),
    );
    if (!access.admin) lockInputs(panel);
    keep.set(cacheKey, panel);
    return panel;
  }

  // --- Systemversion, Stromversorgung, Wärme und Update eines Kiosks ----------------------------------------------
  function systemRow(k) {
    const u = k.info.update;
    // Nur Pakete für genau dieses Gerät und diese Systemvariante (nie ein Pi-Update auf dem Orange Pi)
    const channel = k.info.platform?.updates || (k.info.slot ? 'zero2w' : null);
    // Signatur: Geräte mit Update-Schlüssel installieren nur damit signierte Pakete; hat der Server einen Schlüssel
    // (KIOSK_UPDATE_PUBKEY), nur von ihm bestätigte (wie updateSignatureProblem im Server)
    const needKey = k.info.platform?.updateKey || null;
    const fits = (x) => x.verified !== false && (!needKey || x.keyId === needKey);
    const newest = channel ? updates.find((x) => x.board === channel) : null;
    const latest = channel ? updates.find((x) => x.board === channel && fits(x)) : null;
    const p = k.info.power;
    const parts = [];
    const warn = (text) => h('div.small.device-warn', text);
    if (p?.undervoltage || p?.undervoltageSeen) {
      parts.push(warn(p.undervoltage ? tr('⚠ Unterspannung – die Stromversorgung reicht gerade nicht (stärkeres Netzteil bzw. anderen USB-Anschluss verwenden).') : tr('⚠ Seit dem Start kurzzeitig Unterspannung – die Stromversorgung ist knapp.')));
    }
    // Hitzeschutz: Die Tischanzeige pausiert die Belebung, bis das Gerät abgekühlt ist; ab 90 °C drosselt es seinen Prozessor
    if (k.hot || p?.throttle > 0) {
      parts.push(warn(tr('⚠ Hitzeschutz aktiv (jetzt {t} °C): Die belebte Karte pausiert{cpu}, bis das Gerät auf {to} °C abgekühlt ist. Für Luft am Gerät sorgen oder die Auflösung senken.', { t: Math.round(p?.temp ?? 0), to: k.hotUntil, cpu: p?.throttle > 0 ? tr(' und der Prozessor ist gedrosselt') : '' })));
    }
    const busy = u && ['download', 'install', 'reboot', 'trial'].includes(u.state);
    if (busy) {
      const label = {
        download: tr('Lade Update {version} … {progress} %', { version: u.version, progress: u.progress }),
        install: tr('Installiere …'),
        reboot: tr('Startet neu ins neue System …'),
        trial: tr('Neues System läuft zur Probe – wird gleich übernommen'),
      }[u.state];
      parts.push(h('div.small', { style: { color: '#e0a030', margin: '4px 0' } }, icon('download'), ` ${label}`));
    } else if (u?.state === 'error') {
      parts.push(h('div.small.device-warn', deviceMessage(u.message)));
    } else if (u?.state === 'done') {
      parts.push(h('div.small', { style: { color: 'var(--ok)', margin: '4px 0' } }, icon('check'), ` ${deviceMessage(u.message)}`));
    }
    const board = k.info.platform?.board || '';
    const piPackage = updates.find((x) => x.board === 'zero2w');
    if (!channel && piPackage && k.info.system && piPackage.version !== k.info.system && !busy && (board.includes('zero-2-w') || (!board && k.info.platform?.os !== 'armbian'))) {
      // Pi Zero 2 W ohne Systemplätze (Raspberry Pi OS oder älteres Buildroot-Image): Updates erst nach neuem Image
      parts.push(h('div.small.muted', { style: { margin: '4px 0' } }, tr('System {system} – für Updates über das Netz einmal das aktuelle Image flashen.', { system: k.info.system })));
    }
    if (newest && newest !== latest && k.info.system && newest.version !== k.info.system && !busy) {
      // Neueres Paket, das dieses Gerät wegen der Signatur nicht installieren würde – sagen, warum es fehlt
      parts.push(
        h(
          'div.small.muted',
          { style: { margin: '4px 0' } },
          newest.verified === false
            ? tr('Update {version} wird nicht angeboten: Der Server konnte seine Signatur nicht bestätigen.', { version: newest.version })
            : tr('Update {version} wird nicht angeboten: Dieses Gerät installiert nur Pakete, die mit seinem Update-Schlüssel signiert sind.', { version: newest.version }),
        ),
      );
    }
    if (latest && k.info.system && latest.version !== k.info.system && !busy) {
      const install = async () => {
        const mb = Math.round(latest.size / 1048576);
        const question = tr('„{name}“ auf {version} aktualisieren? Das Gerät lädt das Update ({mb} MB), startet neu und ist dabei einige Minuten nicht verfügbar. Startet das neue System nicht, kehrt es von selbst zur bisherigen Version zurück.', { name: k.name, version: latest.version, mb });
        if (!(await confirm2(question, { ok: tr('Aktualisieren') }))) return;
        try {
          await api('POST', `/api/kiosks/${k.id}/command`, { cmd: 'update', version: latest.version });
          toast(tr('Update wird beim nächsten Kontakt gestartet'));
        } catch (err) {
          toast(err.message);
        }
      };
      parts.push(
        h(
          'div.row',
          { style: { margin: '4px 0' } },
          h('span.small', tr('System {system} – Update {version} verfügbar', { system: k.info.system, version: latest.version })),
          access.admin
            ? h('button.small.primary', { type: 'button', disabled: !k.online, title: k.online ? '' : tr('Gerät ist offline'), onclick: install }, icon('download'), tr(' Update installieren'))
            : adminOnlyNote(tr('Installieren: nur Admins')),
        ),
      );
    }
    return parts;
  }

  /** Kiosk aus der Zeit ohne Anmeldung freigeben (Admin; vgl. Rückfrage nach dem ersten Konto). */
  const approvePending = async (k) => {
    if (!(await confirm2(tr('„{name}“ freigeben? Nur freigeben, wenn du dieses Gerät kennst – vor dem ersten Konto konnte sich jeder im Netz als Kiosk eintragen.', { name: k.name }), { ok: tr('Freigeben') }))) return;
    guarded(() => api('POST', `/api/kiosks-pending/${encodeURIComponent(k.id)}`), tr('Freigegeben – das Gerät meldet sich gleich an.'));
  };

  const revoke = async (e) => {
    const d = e.device;
    if (!(await confirm2(tr('Freigabe für „{name}“ entziehen? Die Anzeige muss danach neu gekoppelt werden.', { name: e.name }), { ok: tr('Entziehen'), danger: true }))) return;
    guarded(async () => {
      for (const x of e.devices.length ? e.devices : [d]) await api('DELETE', `/api/devices/${x.id}`);
    }, tr('Freigabe entzogen'));
  };
  const removeKiosk = async (e) => {
    if (!(await confirm2(tr('„{name}“ aus der Liste entfernen?', { name: e.name }), { ok: tr('Entfernen'), danger: true }))) return;
    guarded(() => api('DELETE', `/api/kiosks/${e.kiosk.id}`));
  };

  // --- Eine Karte je Gerät ------------------------------------------------------------------------------------------
  function card(e) {
    const isKiosk = e.kind === 'kiosk';
    const k = e.kiosk;
    const d = e.device;
    const online = isKiosk ? k.online : d.online;
    const seen = isKiosk ? k.lastSeen : d.lastSeen;
    // Name: ändern nur Admins (Einrichtung)
    let name;
    if (access.admin) {
      name = h('input.device-name', { value: e.name, maxlength: 60, 'aria-label': tr('Name des Geräts'), dataset: { fk: `${e.key}:name` } });
      name.addEventListener('change', () => {
        const v = name.value.trim();
        if (!v || v === e.name) return;
        if (isKiosk) putKiosk(k.id, { name: v });
        else guarded(() => api('PUT', `/api/devices/${d.id}`, { name: v }));
      });
    } else name = h('b.device-name', e.name);
    const kind = h('span.device-kind', { title: isKiosk ? tr('Kiosk-Gerät mit eigener Software (Raspberry Pi o.ä.)') : tr('Browser, der als Anzeige freigegeben ist') }, isKiosk ? tr('Kiosk') : tr('Browser'));
    const status = h('span.small.muted.device-status', online ? tr('online') : tr('offline · {ago}', { ago: ago(seen) }));
    const monitor = isKiosk ? k.desired?.monitor : d.monitor;
    const look = isKiosk ? k.render : d.render;
    const facts = [
      isKiosk ? null : h('span', tr('zeigt: {x}', { x: browserShows(d) })),
      h('span', tr('Monitor: {x}', { x: monitor ? tr('eigene Maße ({x})', { x: tableSummaryText(sanitizeTable(monitor, globalTable || undefined)) }) : tr('Spieltisch-Maße') })),
      h('span', tr('Darstellung: {x}', { x: renderSummary(look) || tr('Automatisch') })),
    ];
    const infoLine = isKiosk
      ? [k.info.ip && tr('IP {ip}', { ip: k.info.ip }), k.info.ssid && tr('WLAN „{ssid}“', { ssid: k.info.ssid }), k.info.model, OS_LABEL[k.info.platform?.os], k.info.system && tr('System {system}{x}', { system: k.info.system, x: k.info.slot ? tr(' (Platz {toUpperCase})', { toUpperCase: k.info.slot.toUpperCase() }) : '' }), k.info.agent && tr('Agent {agent}', { agent: k.info.agent }), Number.isFinite(k.info.power?.temp) && `${Math.round(k.info.power.temp)} °C`, tr('ID {id}', { id: k.id }), d ? tr('freigegeben {when}{by}', { when: when(d.createdAt), by: d.approvedBy ? tr(' von {approvedBy}', { approvedBy: d.approvedBy }) : '' }) : null]
      : [tr('freigegeben {when}{by}', { when: when(d.createdAt), by: d.approvedBy ? tr(' von {approvedBy}', { approvedBy: d.approvedBy }) : '' }), tr('zuletzt aktiv {when}', { when: when(d.lastSeen) }), d.kioskId ? tr('Kiosk-ID {kioskId}', { kioskId: d.kioskId }) : null];

    let operate;
    let shows = null;
    if (isKiosk) {
      shows = showsControls(k, { campaigns, followTargets, cid, put: (id, body) => putKiosk(id, body) });
      operate = h(
        'div.row.device-actions',
        h('button.small', { type: 'button', onclick: () => kioskCommand(k.id, 'reload', tr('Anzeige wird neu geladen')) }, icon('rotateRight'), tr(' Neu laden')),
        h('button.small', { type: 'button', onclick: () => kioskCommand(k.id, 'restart-browser', tr('Browser wird neu gestartet')) }, icon('monitor'), tr(' Browser neu starten')),
        h('button.small', { type: 'button', onclick: async () => (await confirm2(tr('„{name}“ neu starten?', { name: k.name }), { ok: tr('Neu starten') })) && kioskCommand(k.id, 'reboot', tr('Gerät startet neu')) }, icon('rotateLeft'), tr(' Gerät neu starten')),
      );
    } else {
      operate = h(
        'div.row.device-actions',
        h('button.small', {
          type: 'button',
          disabled: !d.online,
          title: d.online ? '' : tr('Die Anzeige ist gerade nicht verbunden.'),
          onclick: async () => {
            try {
              const r = await api('POST', `/api/devices/${d.id}/reload`);
              toast(r.reached ? tr('Anzeige wird neu geladen') : tr('Die Anzeige ist gerade nicht verbunden.'));
            } catch (err) {
              toast(err.message);
            }
          },
        }, icon('rotateRight'), tr(' Neu laden')),
      );
    }

    // Bereiche zum Einrichten (einer zur Zeit offen); Spielleitungen sehen die Werte gesperrt
    const tabs = [
      ['monitor', tr('Monitor'), 'ruler'],
      ['render', tr('Darstellung'), 'sparkles'],
      isKiosk ? ['net', tr('Netz und WLAN'), 'settings'] : null,
    ].filter(Boolean);
    const open = openPanel.get(e.key) || null;
    // Freigabe entziehen und Entfernen (nur Admins): abgesetzt ganz unten in der Karte, nicht zwischen den Reitern
    const adminButtons = access.admin
      ? [
          d ? h('button.small', { type: 'button', onclick: () => revoke(e), title: tr('Die Anzeige muss danach neu gekoppelt werden') }, icon('lock'), tr(' Freigabe entziehen')) : null,
          isKiosk ? h('button.small', { type: 'button', title: tr('Gerät aus der Liste entfernen (meldet es sich wieder, erscheint es erneut)'), onclick: () => removeKiosk(e) }, icon('trash'), tr(' Aus der Liste entfernen')) : null,
        ]
      : [];
    const tabRow = h(
      'div.device-tabs',
      h(
        'div.device-tab-group',
        { role: 'group', 'aria-label': tr('Einrichten') },
        tabs.map(([id, label, ic]) =>
        h('button.small.device-tab', {
          type: 'button',
          dataset: { fk: `${e.key}:tab:${id}` },
          class: open === id ? 'active' : '',
          'aria-expanded': open === id ? 'true' : 'false',
          onclick: () => {
            if (open === id) openPanel.delete(e.key);
            else openPanel.set(e.key, id);
            render(true);
          },
        }, icon(ic), ` ${label}`, icon(open === id ? 'chevronDown' : 'chevronRight', { className: 'device-tab-chev' })),
        ),
      ),
    );
    const panel = open === 'monitor' ? monitorPanel(e) : open === 'render' ? renderPanel(e) : open === 'net' && isKiosk ? netPanel(e) : null;

    return h(
      'div.card.device-card',
      { dataset: { device: e.key } },
      h('div.row.device-head', h('span.status-dot', { class: online ? 'on' : '' }), name, kind, h('span.spacer'), status),
      h('div.small.device-facts', facts),
      isKiosk && k.paired === false
        ? h(
            'div.row.device-pairing',
            h(
              'span.small',
              k.pendingApproval
                ? tr('Hat sich gemeldet, bevor es ein Konto gab – noch nicht freigegeben. Am Gerät erscheint ein QR-Code; ein Admin kann es auch hier freigeben.')
                : tr('Noch nicht freigegeben – am Bildschirm des Geräts erscheint ein QR-Code: mit dem Handy scannen und bestätigen.'),
            ),
            !access.admin ? adminOnlyNote(tr('Freigeben: nur Admins')) : k.pendingApproval ? h('button.small.primary', { type: 'button', onclick: () => approvePending(k) }, icon('check'), tr(' Freigeben')) : null,
          )
        : null,
      isKiosk && k.info?.agent && agentTooOld(k.info.agent)
        ? h('div.small', { style: { color: 'var(--danger)', margin: '4px 0' } }, tr('Kiosk-Software {agent} kennt die Anmeldung noch nicht – bitte aktualisieren, bevor du unter Einstellungen › System das erste Konto anlegst (danach kann sie keine Updates mehr laden).', { agent: k.info.agent }))
        : null,
      h('div.small.muted.device-info', infoLine.filter(Boolean).join(' · ')),
      isKiosk ? systemRow(k) : null,
      shows?.row,
      shows?.info,
      operate,
      isKiosk && k.pendingCommands.length ? h('div.small.muted', tr('Ausstehend: {join}', { join: k.pendingCommands.map(commandLabel).join(', ') })) : null,
      tabRow,
      panel,
      adminButtons.some(Boolean) ? h('div.device-admin.device-danger', { role: 'group', 'aria-label': tr('Gerät entfernen') }, adminButtons) : null,
    );
  }

  // --- Kiosk-Updates (eigener Abschnitt) ------------------------------------------------------------------------
  const uploadPackage = (file) => {
    const form = new FormData();
    form.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/kiosk-updates');
    xhr.setRequestHeader('x-lang', document.documentElement.lang || 'de');
    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable) return;
      uploading = Math.round((ev.loaded * 100) / ev.total);
      renderUpdates();
    };
    xhr.onloadend = () => {
      uploading = null;
      let msg = '';
      try {
        msg = JSON.parse(xhr.responseText).error || '';
      } catch {
        /* keine JSON-Antwort */
      }
      toast(xhr.status === 201 ? tr('Update-Paket hochgeladen') : tr('Hochladen fehlgeschlagen{x}', { x: msg ? `: ${msg}` : '' }));
      load();
    };
    uploading = 0;
    renderUpdates();
    xhr.send(form);
  };

  function updatesSection() {
    const input = h('input', { type: 'file', accept: '.kup', class: 'hidden' });
    input.addEventListener('change', () => input.files[0] && uploadPackage(input.files[0]));
    const remove = async (u) => {
      if (!(await confirm2(tr('Update-Paket {version} löschen?', { version: u.version }), { ok: tr('Löschen'), danger: true }))) return;
      guarded(() => api('DELETE', `/api/kiosk-updates/${encodeURIComponent(u.version)}`));
    };
    return h(
      'div.card',
      h(
        'div.row',
        h('div.section-title', icon('download'), tr(' Kiosk-Updates')),
        h('span.spacer'),
        !access.admin
          ? adminOnlyNote(tr('Hochladen und Löschen: nur Admins'))
          : uploading !== null
            ? h('span.small', tr('Lade hoch … {uploading} %', { uploading }))
            : h('button.small', { type: 'button', onclick: () => input.click() }, icon('upload'), tr(' Update-Paket hochladen')),
        input,
      ),
      updates.length
        ? h(
            // Jedes Paket als eigener Block (Version und Signatur in einer Zeile)
            'div.small.kup-list',
            ...updates.map((u, i) =>
              h(
                'div.kup-item',
                h(
                  'div.kup-head',
                  h('span.kup-version', i === 0 ? h('b', u.version) : u.version),
                  h('span.kup-badge', signatureBadge(u)),
                  h('span.spacer'),
                  access.admin ? h('button.small', { type: 'button', title: tr('Paket löschen'), 'aria-label': tr('Paket löschen'), onclick: () => remove(u) }, icon('trash')) : null,
                ),
                h('div.muted', [BOARD_LABEL[u.board] || u.board, tr('{round} MB · hochgeladen {ago}', { round: Math.round(u.size / 1048576), ago: ago(u.uploadedAt) })].filter(Boolean).join(' · ')),
              ),
            ),
          )
        : h('p.small.muted', tr('Noch kein Update-Paket. Die Datei tabletop-forge-kiosk-<Version>.kup entsteht beim Bauen des Kiosk-Images (kiosk/dist) und enthält keine privaten Daten.')),
    );
  }
  const renderUpdates = () => {
    if (updatesEl.contains(document.activeElement) && document.activeElement.matches('input, select')) return;
    fill(updatesEl, updatesSection());
  };

  // --- Liste ----------------------------------------------------------------------------------------------------
  function header() {
    let action;
    if (!accounts) action = null;
    else if (access.admin) action = h('a.btn.small', { href: '/approve.html' }, icon('check'), tr(' Code eingeben'));
    else action = adminOnlyNote(tr('Anzeigen freigeben, umbenennen und entziehen: nur Admins'));
    return h(
      'div.device-list-head',
      h(
        'p.small.muted',
        accounts
          ? tr('Kiosk-Geräte melden sich von selbst. Öffnet ein Browser den Spieltisch oder das Spieler-Display, zeigt er einen Code und QR-Code – mit dem Handy scannen oder hier „Code eingeben“.')
          : tr('Kiosk-Geräte melden sich von selbst. Browser-Anzeigen zeigen ohne Anmeldung sofort an und erscheinen hier erst mit Konten; ihre Darstellung stellst du im jeweiligen Browser unter Einstellungen › Dieses Gerät ein.'),
      ),
      action ? h('div.row', action) : null,
    );
  }

  /**
   * Neu aufbauen. Meldungen von außen (Socket, alle 15 s) warten, solange ein Feld oder eine Auswahl den Fokus hat;
   * force (eigene Änderung, Klick auf einen Bereich) baut sofort auf und gibt der eben benutzten Auswahl den Fokus zurück.
   */
  function render(force = false) {
    const active = el.contains(document.activeElement) ? document.activeElement : null;
    if (!force && active?.matches('input, select, textarea')) return;
    const fk = active?.dataset?.fk || null;
    const list = mergeDevices(kiosks, devices);
    fill(
      el,
      header(),
      failed && !loaded ? h('p.small.device-warn', tr('Konnte nicht geladen werden.'), ' ', failed) : null,
      !loaded && !failed ? h('p.small.muted', tr('Lädt …')) : null,
      loaded && !list.length ? h('p.small.muted', tr('Noch keine Geräte. Ein Raspberry Pi mit dem Kiosk-Image meldet sich, sobald er die Server-Adresse kennt und im Netz ist; Browser-Anzeigen erscheinen nach der Freigabe.')) : null,
      list.map(card),
    );
    if (fk) el.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
    renderUpdates();
  }

  async function load(force = false) {
    try {
      let settings;
      [kiosks, devices, campaigns, settings, updates, followTargets] = await Promise.all([
        api('GET', '/api/kiosks'),
        accounts ? api('GET', '/api/devices') : Promise.resolve([]),
        api('GET', '/api/campaigns'),
        api('GET', '/api/settings'),
        api('GET', '/api/kiosk-updates'),
        api('GET', '/api/follow/targets').catch(() => []),
      ]);
      globalTable = settings.table;
      loaded = true;
      failed = null;
      render(force);
    } catch (err) {
      failed = err.message;
      render(force);
    }
  }

  live?.socket?.on?.('kiosks', () => el.isConnected && load());
  const timer = setInterval(() => (el.isConnected ? load() : clearInterval(timer)), 15000);
  load();
  return { el, updatesEl, refresh: render };
}
