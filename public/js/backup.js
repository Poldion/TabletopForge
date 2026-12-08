// Sicherung einer Kampagne: Export als ZIP mit allen Dateien, Import einer Sicherung als neue Kampagne und „Als Vorlage
// duplizieren“. Eigenständiger Baustein – die Kampagnen-Einstellungen zeigen backupCard(), die Startseite nur
// importControl(); so lässt er sich später in eine eigene Einstellungen-Seite verschieben. Server: server/backup.js.
import { h, api, fill, goToLogin } from './util.js';
import { icon } from './icons.js';
import { tr, lang, locale } from './i18n.js';

/** Größe lesbar, z.B. „1,4 MB“. */
export function fmtSize(bytes) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = Math.max(0, Number(bytes) || 0);
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: i && v < 10 ? 1 : 0 }).format(v)} ${units[i]}`;
}

/** Datei per POST hochladen und den Fortschritt melden (fetch kann das beim Hochladen nicht). */
function sendFile(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('x-lang', lang); // Fehlermeldungen des Servers in dieser Sprache
    xhr.upload.addEventListener('progress', (e) => e.lengthComputable && onProgress(e.loaded / e.total));
    xhr.upload.addEventListener('load', () => onProgress(1));
    xhr.addEventListener('load', () => {
      let body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* keine JSON-Antwort */
      }
      if (xhr.status === 401) goToLogin();
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body?.error || `${xhr.status} ${xhr.statusText}`.trim()));
    });
    xhr.addEventListener('error', () => reject(new Error(tr('Verbindung unterbrochen – bitte noch einmal versuchen.'))));
    const fd = new FormData();
    fd.append('file', file);
    xhr.send(fd);
  });
}

/** Anzeige für Fortschritt, Ergebnis oder Fehler (unter einem Knopf). */
function statusBox() {
  const bar = h('i');
  const track = h('div.backup-bar', bar);
  const text = h('div.backup-text');
  const el = h('div.backup-status.hidden', { role: 'status', 'aria-live': 'polite' }, text, track);
  const show = (cls) => {
    const was = el.className;
    el.classList.remove('hidden', 'error', 'busy', 'done');
    if (cls) el.classList.add(cls);
    // Am Handy liegt die Anzeige oft unter dem Bildrand: bei jedem Wechsel (Hochladen → Prüfen → Ergebnis) zeigen
    if (el.className !== was) requestAnimationFrame(() => el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
  };
  return {
    el,
    progress(frac, label) {
      show();
      track.classList.remove('hidden', 'indeterminate');
      bar.style.width = `${Math.round(Math.min(1, Math.max(0, frac)) * 100)}%`;
      text.textContent = label;
    },
    busy(label) {
      show('busy');
      track.classList.remove('hidden');
      track.classList.add('indeterminate');
      text.textContent = label;
    },
    done(...children) {
      show('done');
      track.classList.add('hidden');
      fill(text, ...children);
    },
    error(msg) {
      show('error');
      track.classList.add('hidden');
      fill(text, h('div', icon('alert'), ' ', msg));
    },
  };
}

const openButton = (id) => h('a.btn.small.primary', { href: `/dm.html?c=${encodeURIComponent(id)}` }, icon('play'), tr(' Öffnen'));

/** Ergebnis eines Imports: was angekommen ist, was fehlt oder übersprungen wurde, „Öffnen“. */
function importResult(r) {
  const out = [h('div', icon('check'), ' ', r.legacy ? tr('„{name}“ importiert (ältere Sicherung ohne Dateien).', { name: r.name }) : tr('„{name}“ importiert – {files} Dateien.', { name: r.name, files: r.files }))];
  if (r.missing) out.push(h('div.muted', r.legacy ? tr('{n} Bilder bzw. Dokumente fehlen und müssen neu hochgeladen werden.', { n: r.missing }) : tr('{n} Dateien fehlen in der Sicherung.', { n: r.missing })));
  if (r.skippedCount) out.push(h('div.muted', tr('{n} Einträge übersprungen (unbekannte Art): {names}', { n: r.skippedCount, names: r.skipped.join(', ') + (r.skippedCount > r.skipped.length ? ' …' : '') })));
  out.push(h('div', openButton(r.id)));
  return out;
}

/**
 * Knopf „Kampagne importieren“ samt Statusanzeige (getrennt, damit die Startseite den Knopf neben „Kampagne anlegen“
 * und die Anzeige darunter setzen kann). Eine Sicherung legt immer eine NEUE Kampagne an.
 * onDone(result): nach erfolgreichem Import (z.B. Liste neu laden).
 */
export function importControl({ onDone = null } = {}) {
  const status = statusBox();
  const input = h('input', { type: 'file', accept: '.zip,.json,application/zip,application/json', class: 'hidden' });
  const button = h('button', { type: 'button', onclick: () => input.click() }, icon('upload'), tr(' Kampagne importieren'));
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    button.disabled = true;
    const upLabel = (f) => tr('„{file}“ wird hochgeladen … {pct} % von {size}', { file: file.name, pct: Math.floor(f * 100), size: fmtSize(file.size) });
    status.progress(0, upLabel(0));
    try {
      const r = await sendFile('/api/campaigns/import', file, (f) => (f < 1 ? status.progress(f, upLabel(f)) : status.busy(tr('Wird entpackt und geprüft …'))));
      status.done(...importResult(r));
      onDone?.(r);
    } catch (err) {
      status.error(err.message);
    } finally {
      button.disabled = false;
    }
  });
  return { button: h('span.backup-import', button, input), status: status.el };
}

/**
 * Dialog „Als Vorlage duplizieren“: Name und „Mit Spielstand“. Liefert { id, name } der neuen Kampagne oder null.
 */
export function duplicateDialog({ cid, name }) {
  return new Promise((resolve) => {
    let result = null;
    let edited = false;
    const nameFor = (withState) => (withState ? tr('{name} (Kopie)', { name }) : tr('{name} (Vorlage)', { name }));
    const input = h('input', { type: 'text', maxlength: 120, value: nameFor(false), oninput: () => (edited = true) });
    const about = h('p.small.muted');
    const withState = h('input', { type: 'checkbox' });
    const describe = () => {
      about.textContent = withState.checked
        ? tr('Eine vollständige Kopie, wie die Kampagne gerade ist – mit Sessions-Verlauf, laufendem Kampf, aufgedecktem Nebel und der Gruppe.')
        : tr('Ohne Spielstand: Sessions gelten als ungespielt (ohne Live-Notizen, Spielnotizen und Recap), Kampf und aufgedeckter Nebel sind zurückgesetzt, Spieltisch und Spieler-Display zeigen nichts, die Gruppe ist leer. Abenteuer, Sessions mit Szenen, Karten, Kreaturen, Begegnungen, Lore, Handouts und alle Dateien kommen mit.');
      if (!edited) input.value = nameFor(withState.checked);
    };
    withState.addEventListener('change', describe);
    describe();
    const msg = h('div.small', { role: 'status', 'aria-live': 'polite' });
    const go = h('button.primary', { type: 'submit' }, icon('copy'), tr(' Duplizieren'));
    const cancel = h('button', { type: 'button', onclick: () => dlg.close() }, tr('Abbrechen'));
    const dlg = h(
      'dialog.modal.backup-dialog',
      h(
        'form',
        {
          onsubmit: async (e) => {
            e.preventDefault();
            go.disabled = cancel.disabled = true;
            msg.className = 'small muted';
            msg.textContent = tr('Wird kopiert … (bei vielen Dateien kann das dauern)');
            try {
              result = await api('POST', `/api/campaigns/${encodeURIComponent(cid)}/duplicate`, { name: input.value.trim(), withState: withState.checked });
              dlg.close();
            } catch (err) {
              msg.className = 'small backup-error';
              msg.textContent = err.message;
              go.disabled = cancel.disabled = false;
            }
          },
        },
        h('h3', tr('Als Vorlage duplizieren')),
        h('div', h('label', tr('Name der neuen Kampagne')), input),
        h('label.inline', withState, tr('Mit Spielstand')),
        about,
        msg,
        h('div.row.end', cancel, go),
      ),
    );
    dlg.addEventListener('close', () => {
      dlg.remove();
      resolve(result);
    });
    document.body.append(dlg);
    dlg.showModal();
    input.select();
  });
}

/**
 * Bereich „Sicherung“ der Kampagnen-Einstellungen: herunterladen (ZIP mit allen Dateien, Größe vorab), als Vorlage
 * duplizieren, Sicherung importieren. name(): aktueller Name der Kampagne.
 */
export function backupCard({ cid, name }) {
  const size = h('span.small.muted', tr('Größe wird ermittelt …'));
  const note = h('p.small.muted.hidden'); // nach dem Klick: Download läuft im Browser
  const unsupported = h('p.small.muted.hidden'); // Dateien, die ein Import überspringen würde
  const download = h('a.btn.primary', { href: `/api/campaigns/${encodeURIComponent(cid)}/export`, download: '' }, icon('download'), tr(' Sicherung herunterladen'));
  download.addEventListener('click', () => {
    note.textContent = tr('Der Download läuft im Browser – bei großen Kampagnen kann er etwas dauern.');
    note.classList.remove('hidden');
  });
  api('GET', `/api/campaigns/${encodeURIComponent(cid)}/export/info`)
    .then((i) => {
      size.textContent = tr('ZIP, {size} · {files} Dateien', { size: fmtSize(i.bytes), files: i.files });
      if (i.unsupported) {
        unsupported.textContent = tr('{n} Dateien unbekannter Art sind enthalten, ein Import überspringt sie aber.', { n: i.unsupported });
        unsupported.classList.remove('hidden');
      }
    })
    .catch((err) => (size.textContent = err.message));

  const dupStatus = statusBox();
  const dupButton = h('button', { type: 'button' }, icon('copy'), tr(' Als Vorlage duplizieren …'));
  dupButton.addEventListener('click', async () => {
    const r = await duplicateDialog({ cid, name: name() });
    if (r) dupStatus.done(h('div', icon('check'), ' ', tr('„{name}“ angelegt.', { name: r.name })), h('div', openButton(r.id)));
  });
  const imp = importControl();

  return h(
    'div.card.backup-card',
    h('h3', icon('download'), ' ', tr('Sicherung')),
    h('p.small.muted', tr('Eine ZIP-Datei mit allen Inhalten und Dateien dieser Kampagne: Abenteuer, Sessions, Karten, Bilder, Handouts, Token und Szenen des Kartenbauers. Sie lässt sich hier oder auf einem anderen Server als neue Kampagne importieren.')),
    h('div.row', download, size),
    note,
    unsupported,
    h('div.section-title', tr('Als Vorlage duplizieren')),
    h('p.small.muted', tr('Neue Kampagne mit allen Inhalten und Dateien – zum Beispiel, um dasselbe Abenteuer mit einer anderen Gruppe zu spielen. Den Spielstand kannst du mitnehmen oder weglassen.')),
    h('div.row', dupButton),
    dupStatus.el,
    h('div.section-title', tr('Kampagne importieren')),
    h('p.small.muted', tr('Legt immer eine neue Kampagne an – nichts Bestehendes wird überschrieben. Auch ältere JSON-Sicherungen (ohne Dateien) lassen sich importieren.')),
    h('div.row', imp.button),
    imp.status,
  );
}
