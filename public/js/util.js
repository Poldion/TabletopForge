// Kleine DOM- und Hilfsfunktionen ohne Abhängigkeiten.
import { tr, lang } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2) + Date.now().toString(16))
    .replace(/-/g, '')
    .slice(0, 12);

export const param = (name) => new URLSearchParams(location.search).get(name);

/**
 * Ziel aus ?next= – nur Adressen auf diesem Server (auch „/\host“ oder „/<Tab>/host“, die der Browser zu einer fremden
 * Adresse macht, führen zum Standardziel).
 */
export function safeNext(fallback) {
  try {
    const u = new URL(param('next') || fallback, location.origin);
    if (u.origin === location.origin) return u.pathname + u.search + u.hash;
  } catch {
    /* unbrauchbar */
  }
  return fallback;
}

// HTML, das h() als innerHTML einsetzen darf, muss mit rawHtml() markiert sein. So wird ein Objekt aus dem
// Kampagnenzustand (z.B. ein per Op als { innerHTML: … } gesetzter Name) nie zu Markup – ein Symbol lässt sich
// per JSON nicht erzeugen.
const RAW_HTML = Symbol('rawHtml');
/** Vertrauenswürdiges (selbst erzeugtes bzw. bereinigtes) HTML für h(tag, { innerHTML: rawHtml(…) }). */
export const rawHtml = (html) => ({ [RAW_HTML]: String(html ?? '') });

// Attribute mit Adressen: nur http(s), mailto, tel, blob, data:image und relative Adressen (kein javascript: usw.)
const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'data', 'background', 'cite', 'ping']);
const safeUrl = (v) => {
  const u = String(v).replace(/[\u0000- \u007f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(u)?.[1]?.toLowerCase();
  return !scheme || ['http', 'https', 'mailto', 'tel', 'blob'].includes(scheme) || (scheme === 'data' && /^data:image\//i.test(u));
};
// Eigenschaften, die Markup erzeugen, nie direkt setzen
const HTML_PROPS = new Set(['innerHTML', 'outerHTML', 'srcdoc']);

/**
 * Erzeugt ein Element: h('button.primary', { onclick }, 'Text', kind...)
 * Attribute mit "on" werden als Event-Listener gesetzt (nur Funktionen), "style" darf ein Objekt sein,
 * innerHTML nur mit rawHtml(…).
 */
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    const key = k.toLowerCase();
    if (key.startsWith('on')) {
      // Ereignisse nur als Funktion – ein Text würde zum Inline-Skript
      if (typeof v === 'function') el.addEventListener(k.slice(2), v);
    } else if (k === 'innerHTML') {
      if (typeof v === 'object' && RAW_HTML in v) el.innerHTML = v[RAW_HTML];
    } else if (HTML_PROPS.has(k) || key === 'srcdoc') continue;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'textContent') el.textContent = v;
    else if (URL_ATTRS.has(key) && !safeUrl(v)) continue;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  appendChildren(el, children);
  return el;
}

function appendChildren(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Ersetzt den Inhalt eines Elements; null/false-Einträge werden übersprungen. */
export function fill(el, ...children) {
  clear(el);
  appendChildren(el, children);
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export function escapeHtml(s) {
  return String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

/** Sehr kleines, sicheres Markdown: Überschriften, Listen, fett, kursiv, Code, Links. */
export function markdown(src) {
  const inline = (s) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = [];
  let list = null;
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const raw of String(src || '').split(/\r?\n/)) {
    const line = raw.trimEnd();
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      closeList();
      const n = m[1].length + 1;
      out.push(`<h${n}>${inline(m[2])}</h${n}>`);
    } else if ((m = line.match(/^\s*[-*]\s+(.*)$/))) {
      if (list !== 'ul') {
        closeList();
        out.push('<ul>');
        list = 'ul';
      }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (list !== 'ol') {
        closeList();
        out.push('<ol>');
        list = 'ol';
      }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      closeList();
      out.push(`<blockquote>${inline(m[1])}</blockquote>`);
    } else if (line === '---') {
      closeList();
      out.push('<hr>');
    } else if (line === '') {
      closeList();
    } else {
      closeList();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return out.join('\n');
}

export const fileUrl = (campaignId, asset) => (asset ? `/files/${campaignId}/${encodeURIComponent(asset.file)}` : '');

const imageCache = new Map();

/**
 * Liefert ein geladenes Bild oder null; ruft onLoad auf, sobald es verfügbar ist.
 * Bilder bleiben im Cache, damit Kartenwechsel ohne Verzögerung möglich sind.
 */
export function getImage(url, onLoad) {
  if (!url) return null;
  let entry = imageCache.get(url);
  if (!entry) {
    const img = new Image();
    img.decoding = 'async';
    entry = { img, loaded: false, waiting: new Set() };
    imageCache.set(url, entry);
    img.onload = () => {
      entry.loaded = true;
      entry.waiting.forEach((fn) => fn(img));
      entry.waiting.clear();
    };
    img.onerror = () => entry.waiting.clear();
    img.src = url;
  }
  if (entry.loaded) return entry.img;
  if (onLoad) entry.waiting.add(onLoad);
  return null;
}

export const preloadImage = (url) => getImage(url);

/** Bild aus dem Cache werfen und seinen Speicher freigeben (schwache Geräte: Karten nicht ansammeln). */
export function forgetImage(url) {
  const entry = imageCache.get(url);
  if (!entry) return;
  imageCache.delete(url);
  entry.waiting.clear();
  entry.img.onload = entry.img.onerror = null;
  entry.img.removeAttribute('src');
}

export function debounce(fn, ms) {
  let t;
  const d = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
  /** Ausstehenden Aufruf verwerfen. */
  d.cancel = () => clearTimeout(t);
  return d;
}

export const sortBy = (arr, key) =>
  [...arr].sort((a, b) => {
    const va = typeof key === 'function' ? key(a) : a[key];
    const vb = typeof key === 'function' ? key(b) : b[key];
    return va < vb ? -1 : va > vb ? 1 : 0;
  });

export const byOrder = (obj) => sortBy(Object.values(obj || {}), (x) => x.order ?? x.createdAt ?? 0);

/** Bindet ein Eingabefeld an einen Wert, ohne das Feld während der Eingabe zu überschreiben. */
export function bindInput(el, get, set, { debounceMs = 250, event = 'input' } = {}) {
  const push = debounceMs ? debounce(set, debounceMs) : set;
  el.addEventListener(event, () => push(el.type === 'checkbox' ? el.checked : el.value));
  const refresh = () => {
    if (document.activeElement === el) return;
    const v = get();
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.value !== String(v ?? '')) el.value = v ?? '';
  };
  refresh();
  return refresh;
}

/** Kurze Meldung. key: ersetzt eine noch sichtbare Meldung mit demselben Schlüssel (statt sie zu stapeln). */
export function toast(msg, ms = 2200, { key = null } = {}) {
  let box = $('#toasts');
  if (!box) {
    box = h('div', { id: 'toasts' });
    document.body.append(box);
  }
  if (key) for (const old of box.querySelectorAll('.toast')) if (old.dataset.key === key) old.remove();
  const t = h('div.toast', msg);
  if (key) t.dataset.key = key;
  box.append(t);
  setTimeout(() => t.remove(), ms);
}

/**
 * Nicht (mehr) angemeldet: Anzeigen (Spieltisch, Spieler-Display, Kiosk) zur Kopplung per QR-Code, alle anderen
 * Seiten zur Anmeldung – danach geht es zur aktuellen Seite zurück.
 */
export function goToLogin() {
  const page = location.pathname.replace(/^\//, '').replace(/\.html$/, '');
  if (page === 'login' || page === 'pair') return;
  const next = encodeURIComponent(location.pathname + location.search + location.hash);
  const kiosk = page === 'kiosk' && param('id') ? `&kiosk=${encodeURIComponent(param('id'))}` : '';
  location.href = ['table', 'player', 'kiosk'].includes(page) ? `/pair.html?next=${next}${kiosk}` : `/login.html?next=${next}`;
}

/** Arbeitskontext der Oberfläche: aktuelles Abenteuer (neue Dateien gehören dazu). Setzt die DM-Seite. */
export const apiContext = { adventure: () => null };

export async function api(method, url, body) {
  const opts = { method, headers: { 'x-lang': lang } }; // Server antwortet mit Meldungen in dieser Sprache
  const adv = apiContext.adventure();
  if (adv) opts.headers['x-adventure'] = adv;
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  // Die Regelseite für Spieler zeigt bei 401 ihr Code-Feld selbst – dort nicht zur Anmeldung springen
  if (res.status === 401 && !url.startsWith('/api/auth/') && !url.startsWith('/api/guest/')) goToLogin();
  if (!res.ok) {
    let msg = res.statusText;
    try {
      msg = (await res.json()).error || msg;
    } catch {
      /* kein JSON */
    }
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

export function uploadFiles(campaignId, files) {
  const fd = new FormData();
  for (const f of files) fd.append('files', f);
  return api('POST', `/api/campaigns/${campaignId}/assets`, fd);
}

// --- Eigene Rückfragen der App (statt alert/confirm/prompt des Browsers) ---------------------------------------------
// Browser-Fenster sehen am Handy und in eingebetteten Ansichten anders aus, werden teils unterdrückt und halten die ganze
// Seite an (auch Meldungen anderer Geräte). Die App-Dialoge sind asynchron (await) und überall gleich bedienbar:
// Esc = Abbrechen, Enter = Bestätigen. Gefährliche Aktionen haben einen Knopf in Gefahrenfarbe mit deutlicher
// Beschriftung („Löschen“ statt „OK“). Tasten im Dialog erreichen die Karte bzw. den Kartenbauer dahinter nicht.

/**
 * Grundbaustein. opts: title (Überschrift), message (Text; Zeilenumbrüche bleiben), field (Element im Formular, z.B.
 * Eingabefeld), ok (Beschriftung des Bestätigens), cancel (Beschriftung des Abbrechens oder null = nur ein Knopf),
 * danger (Gefahrenfarbe), focus (Element, das zuerst den Fokus bekommt; sonst der Bestätigen-Knopf), setup(okBtn)
 * (vor dem Öffnen, z.B. um den Knopf erst bei passender Eingabe freizugeben). Liefert Promise<boolean> (true = bestätigt).
 */
function appDialog({ title = '', message = '', field = null, ok = 'OK', cancel = null, danger = false, focus = null, setup = null } = {}) {
  return new Promise((resolve) => {
    const okBtn = h(danger ? 'button.danger.app-dialog-ok' : 'button.primary.app-dialog-ok', { value: 'ok', type: 'submit' }, ok);
    const dlg = h(
      'dialog.modal.app-dialog',
      { role: cancel ? 'alertdialog' : 'dialog', 'aria-label': title || message || null },
      h(
        'form',
        { method: 'dialog' },
        title ? h('h3.app-dialog-title', title) : null,
        message ? h('p.app-dialog-text', message) : null,
        field,
        // „Abbrechen“ ist kein Absende-Knopf: Enter in einem Feld löst immer das Bestätigen aus
        h('div.row.end.app-dialog-buttons', cancel ? h('button.app-dialog-cancel', { type: 'button', onclick: () => dlg.close('cancel') }, cancel) : null, okBtn),
      ),
    );
    setup?.(okBtn);
    dlg.addEventListener('keydown', (e) => {
      // Tasten gehören dem Dialog (sonst setzte Esc das Werkzeug der Karte zurück, Enter beendete eine Wand im Kartenbauer)
      e.stopPropagation();
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      // Auf einem anderen Knopf bzw. in einem mehrzeiligen Feld gilt Enter dort; in einem Feld sendet das Formular selbst ab
      if (t.closest?.('button, textarea, select, a, input')) return;
      e.preventDefault();
      if (!okBtn.disabled) dlg.close('ok');
    });
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok');
      dlg.remove();
    });
    document.body.append(dlg);
    dlg.showModal();
    (focus || okBtn).focus();
  });
}

/**
 * Rückfrage mit Ja/Nein. Liefert Promise<boolean>. opts: title (kurze Überschrift über dem Text), ok (Beschriftung,
 * z.B. „Löschen“), cancel (Standard „Abbrechen“), danger (Gefahrenfarbe – für alles, was sich nicht rückgängig
 * machen lässt).
 */
export function confirm2(message, { title = '', ok = '', cancel = '', danger = false } = {}) {
  return appDialog({ title, message, ok: ok || tr('OK'), cancel: cancel || tr('Abbrechen'), danger });
}

/** Hinweis mit einem Knopf (statt alert). Liefert Promise<void>, sobald er geschlossen ist. */
export async function alert2(message, { title = '', ok = '' } = {}) {
  await appDialog({ title, message, ok: ok || tr('OK') });
}

/**
 * Öffnet einen einfachen modalen Dialog mit einem Eingabefeld und liefert den eingegebenen Text (null bei Abbrechen).
 * opts (für Rückfragen wie „Kampagne löschen“): ok = Beschriftung des Bestätigens, danger = in Gefahrenfarbe,
 * label/placeholder fürs Feld, match = erst aktiv, wenn genau dieser Text eingetippt ist.
 */
export async function prompt2(title, value = '', { ok = '', danger = false, label = '', placeholder = '', match = null } = {}) {
  const input = h('input', { type: 'text', value, placeholder: placeholder || null, 'aria-label': label || title, autocomplete: 'off' });
  const field = label ? h('label.prompt-field', h('span.small.muted', label), input) : input;
  const done = await appDialog({
    title,
    field,
    ok: ok || tr('OK'),
    cancel: tr('Abbrechen'),
    danger,
    focus: input,
    setup: (okBtn) => {
      const check = () => {
        if (match != null) okBtn.disabled = input.value.trim() !== match;
      };
      input.addEventListener('input', check);
      check();
      // Vorgabe markieren: Tippen ersetzt sie
      requestAnimationFrame(() => input.isConnected && input.select());
    },
  });
  return done ? input.value.trim() : null;
}

/**
 * Auswahl aus einer Liste (Klappliste im App-Dialog). options: [[wert, beschriftung], …] oder Gruppen
 * [beschriftung, [[wert, beschriftung], …]]. Liefert den gewählten Wert oder null (abgebrochen).
 */
export async function choose2(title, options, { message = '', value = null, ok = '', label = '' } = {}) {
  const opt = ([v, l]) => h('option', { value: v, selected: v === value }, l);
  const sel = h('select', { 'aria-label': label || title }, options.map((o) => (Array.isArray(o[1]) ? (o[1].length ? h('optgroup', { label: o[0] }, o[1].map(opt)) : null) : opt(o))));
  const field = label ? h('label.prompt-field', h('span.small.muted', label), sel) : sel;
  const done = await appDialog({ title, message, field, ok: ok || tr('OK'), cancel: tr('Abbrechen'), focus: sel });
  return done ? sel.value : null;
}

/** Text zum Kopieren zeigen (z.B. wenn der Browser das Kopieren nicht erlaubt): markiert in einem Feld, ein Knopf. */
export async function copyText(title, text) {
  const input = h('input.app-dialog-copy', { type: 'text', value: text, readOnly: true, 'aria-label': title, autocomplete: 'off' });
  input.addEventListener('focus', () => input.select());
  await appDialog({ title, field: input, ok: tr('Schließen'), focus: input });
}

export const TOKEN_COLORS = ['#e05252', '#e0a030', '#d8d040', '#4caf50', '#3fa7d6', '#6a5acd', '#c060c0', '#9e9e9e', '#f5f5f5', '#222222'];
