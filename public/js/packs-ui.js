// Asset-Packs in der Oberfläche: Verwaltung in den Einstellungen (Bereich „Asset-Packs“: Liste, An/Aus, Installieren
// und Aktualisieren per ZIP, Entfernen, Fehlerliste) und der Dialog „Eigenes Teil …“ im Kartenbauer. Server:
// server/packs.js, Schema: shared/pack-schema.js.
import { h, fill, api, toast, confirm2 } from './util.js';
import { icon } from './icons.js';
import { tr, tMsg, lang } from './i18n.js';

/** Anleitung „Eigene Packs bauen“ (Schema und Beispiel-Pack). */
export const PACK_GUIDE = lang === 'de' ? 'https://github.com/Poldion/TabletopForge/blob/main/docs/asset-packs.de.md' : 'https://github.com/Poldion/TabletopForge/blob/main/docs/asset-packs.md';
const L = (t) => (t ? t[lang] || t.en || t.de || '' : '');

/** Hochladen mit Formular; liefert { ok, status, json } (auch bei Fehlern – die Liste der Fehler steht in json.errors). */
async function send(method, url, fd) {
  const res = await fetch(url, { method, body: fd, headers: { 'x-lang': lang } });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* keine Antwort */
  }
  return { ok: res.ok, status: res.status, json: json || { error: res.statusText } };
}

/** Fehler- und Hinweisliste nach dem Hochladen. */
function report(box, json, warnings = []) {
  const errors = json?.errors?.length ? json.errors : json?.error ? [json.error] : [];
  fill(
    box,
    errors.length ? h('div.pack-errors', h('b', tr('Das Pack wurde nicht installiert:')), h('ul', errors.map((e) => h('li', tMsg(e))))) : null,
    warnings.length ? h('div.small.muted', h('ul', warnings.map((w) => h('li', w)))) : null,
  );
}

/**
 * ZIP installieren oder aktualisieren. Ist die hochgeladene Version älter als die installierte, wird nachgefragt.
 * Liefert die Antwort des Servers oder null.
 */
export async function uploadPack(file, box) {
  const go = async (force) => {
    const fd = new FormData();
    if (force) fd.append('force', '1');
    fd.append('file', file);
    return send('POST', '/api/packs', fd);
  };
  fill(box, h('p.small.muted', tr('Pack wird geprüft und installiert …')));
  let r = await go(false);
  // ältere Version erzwingen dürfen nur Admins
  if (r.status === 409 && r.json?.code === 'downgrade' && r.json.canForce === false) {
    report(box, { errors: [r.json.error, tr('Nur Admins dürfen eine ältere Version installieren.')] });
    return null;
  }
  if (r.status === 409 && r.json?.code === 'downgrade') {
    const ok = await confirm2(tr('Installiert ist Version {installed}, die hochgeladene Datei hat die ältere Version {version}. Trotzdem installieren?', { installed: r.json.installed, version: r.json.uploaded }), { ok: tr('Ältere Version installieren'), danger: true });
    if (!ok) return fill(box), null;
    r = await go(true);
  }
  if (!r.ok) {
    report(box, r.json);
    return null;
  }
  report(box, null, r.json.warnings || []);
  const p = r.json.pack;
  toast(r.json.updated ? tr('„{name}“ aktualisiert: {from} → {to}', { name: L(p.name), from: r.json.previous, to: p.version }) : tr('„{name}“ {version} installiert', { name: L(p.name), version: p.version }), 4000);
  return r.json;
}

// --- Einstellungen › Asset-Packs ----------------------------------------------------------------------------------------

/** Inhalt des Bereichs „Asset-Packs“ (ctx wie in settings-sections.js). */
export function packsSection(ctx) {
  const list = h('div.pack-list', h('p.small.muted', tr('Lädt …')));
  const box = h('div.pack-report');
  const picker = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true });
  picker.addEventListener('change', async () => {
    const f = picker.files?.[0];
    picker.value = '';
    if (!f) return;
    if (await uploadPack(f, box)) load();
  });
  let packs = [];
  const toggle = async (p, on) => {
    try {
      await api('PUT', `/api/packs/${p.id}`, { enabled: on });
      toast(on ? tr('„{name}“ eingeschaltet', { name: L(p.name) }) : tr('„{name}“ ausgeschaltet – gesetzte Teile zeigt der Kartenbauer als Platzhalter', { name: L(p.name) }), 3500);
    } catch (err) {
      toast(err.message, 4000);
    }
    load();
  };
  const remove = async (p) => {
    const ok = await confirm2(tr('„{name}“ entfernen? Gesetzte Teile zeigt der Kartenbauer danach als Platzhalter; bereits übernommene Kartenbilder bleiben, wie sie sind.', { name: L(p.name) }), { ok: tr('Entfernen'), danger: true });
    if (!ok) return;
    try {
      await api('DELETE', `/api/packs/${p.id}`);
      toast(tr('„{name}“ entfernt', { name: L(p.name) }));
    } catch (err) {
      toast(err.message, 4000);
    }
    load();
  };
  const removePiece = async (p, q) => {
    if (!(await confirm2(tr('Teil „{name}“ aus „Eigene Teile“ entfernen?', { name: L(q.name) }), { ok: tr('Entfernen'), danger: true }))) return;
    try {
      await api('DELETE', `/api/packs/${p.id}/pieces/${encodeURIComponent(q.id)}`);
    } catch (err) {
      toast(err.message, 4000);
    }
    load();
  };
  const row = (p) => {
    // Packs eines Admins (oder mit Code) verwalten nur Admins: für alle anderen ausgegraut, mit Hinweis
    const locked = !!p.adminOnly && role !== 'admin';
    const lockTitle = locked ? tr('Von einem Admin installiert oder mit Programmcode – nur Admins können es ändern.') : null;
    const on = h('input', { type: 'checkbox', checked: p.enabled, disabled: locked });
    on.addEventListener('change', () => toggle(p, on.checked));
    const desc = L(p.description);
    return h(
      'div.pack-row',
      { class: p.enabled ? '' : 'off', dataset: { pack: p.id } },
      h('div.pack-preview', p.preview.slice(0, 6).map((q) => h('img', { src: q.url, alt: '', title: L(q.name), loading: 'lazy' }))),
      h(
        'div.pack-info',
        h('div', h('b', L(p.name)), ' ', h('span.small.muted', `v${p.version}`)),
        h('div.small.muted', [tr('{n} Teile', { n: p.pieces }), p.author ? tr('von {author}', { author: p.author }) : null, p.license].filter(Boolean).join(' · ')),
        desc ? h('div.small', desc) : null,
        // Kartengeneratoren: Programmcode – sichtbar kennzeichnen
        p.generators?.length
          ? h('div.small.pack-gens', h('span.pack-code', { title: tr('Läuft im Kartenbauer abgeschottet: ohne Netz, ohne Zugriff auf Seite und Anmeldung') }, tr('enthält Code')), ' ', tr('Kartengeneratoren: {list}', { list: p.generators.map((g) => L(g.name)).join(', ') }))
          : null,
        // eigene Teile einzeln entfernen
        p.own ? h('details.small', h('summary', tr('Teile bearbeiten')), h('div.pack-own', p.preview.map((q) => h('span.pack-own-item', h('img', { src: q.url, alt: '' }), L(q.name), h('button.small.icon-only', { type: 'button', title: tr('Entfernen'), onclick: () => removePiece(p, q) }, icon('trash')))), p.pieces > p.preview.length ? h('div.muted', tr('Die ersten {n} Teile – alle siehst du im Kartenbauer.', { n: p.preview.length })) : null)) : null,
      ),
      h(
        'div.pack-actions',
        locked ? h('span.small.muted', { title: lockTitle }, tr('nur Admins')) : null,
        h('label.inline.small', { title: lockTitle || tr('Ausgeschaltete Packs fehlen im Katalog des Kartenbauers') }, on, tr('An')),
        p.own ? null : h('button.small', { type: 'button', disabled: locked, title: lockTitle || tr('Neue Version desselben Packs als ZIP hochladen'), onclick: () => picker.click() }, icon('upload'), tr(' Aktualisieren …')),
        h('button.small.danger', { type: 'button', disabled: locked, title: lockTitle, onclick: () => remove(p) }, icon('trash'), tr(' Entfernen')),
      ),
    );
  };
  // Hinweis zu Generator-Packs (Programmcode): nur Admins dürfen sie installieren
  const codeHint = h('p.small.pack-code-hint', tr('Packs mit Kartengeneratoren enthalten Programmcode und lassen sich nur von Admins installieren – nur aus vertrauenswürdiger Quelle. Der Code läuft im Kartenbauer abgeschottet (ohne Netz, ohne Zugriff auf Seite und Anmeldung, mit Zeitgrenze).'));
  let role = 'admin'; // ohne Konten: jeder ist Admin
  const roleKnown = api('GET', '/api/auth/state')
    .then((st) => {
      if (st?.me?.role) role = st.me.role;
      if (st?.me?.role && st.me.role !== 'admin') codeHint.append(' ', h('b', tr('Du bist nicht Admin: Packs mit Generatoren werden bei dir abgelehnt, Bild-Packs gehen.')));
    })
    .catch(() => {});
  async function load() {
    try {
      await roleKnown;
      ({ packs } = await api('GET', '/api/packs'));
      fill(list, packs.length ? packs.map(row) : h('p.small.muted', tr('Noch keine Packs installiert.')));
    } catch (err) {
      fill(list, h('p.small', { style: { color: 'var(--danger)' } }, err.message));
    }
  }
  load();
  // andere Geräte installieren oder schalten um: Liste nachführen
  const sock = ctx.live?.socket;
  const onPacks = () => (list.isConnected ? load() : sock?.off('packs', onPacks));
  sock?.on('packs', onPacks);
  return h(
    'section.settings-group',
    { dataset: { sub: 'assets' } },
    h(
      'section.card.settings-card',
      h('h3', { style: { marginTop: 0 } }, tr('Asset-Packs')),
      h('p.small.muted', tr('Zusätzliche Teile für den Kartenbauer – Möbel, Gebäude, Pflanzen, Effekte –, unabhängig von App-Updates. Ein Pack ist eine ZIP-Datei mit pack.json und Bildern (SVG, PNG, WebP). Packs gelten für alle Kampagnen; ausgeschaltete fehlen im Katalog.')),
      h('div.row', { style: { gap: '6px', flexWrap: 'wrap' } }, h('button.primary', { type: 'button', onclick: () => picker.click() }, icon('upload'), tr(' Pack installieren (ZIP) …')), h('a.btn.small', { href: PACK_GUIDE, target: '_blank', rel: 'noopener' }, icon('book'), tr(' Anleitung: eigene Packs bauen'))),
      codeHint,
      h('p.small.muted', tr('Einzelne Bilder lädst du im Kartenbauer hoch: Werkzeug „Gegenstand“ › „Eigenes Teil …“. Sie landen im Pack „Eigene Teile“.')),
      picker,
      box,
      list,
    ),
  );
}

// --- Kartenbauer › Eigenes Teil … -------------------------------------------------------------------------------------

/**
 * Dialog „Eigenes Teil“: Bild, Name, Kategorie, Größe in Feldern, Ebene, optional Licht. categories: [[Kennung, Name]]
 * (eingebaute Kategorien). Liefert die Antwort des Servers ({ pack, piece }) oder null.
 */
export function ownPieceDialog({ categories = [] } = {}) {
  return new Promise((resolve) => {
    const file = h('input', { type: 'file', accept: '.svg,.png,.webp,image/svg+xml,image/png,image/webp', required: true });
    const preview = h('img.pack-dialog-preview', { alt: '', hidden: true });
    const name = h('input', { type: 'text', maxLength: 60, required: true, placeholder: tr('z. B. Gussbett') });
    const cat = h('select', categories.map(([k, label]) => h('option', { value: k }, label)));
    const w = h('input', { type: 'number', min: 0.1, max: 40, step: 0.1, value: 1, style: { width: '80px' } });
    const hh = h('input', { type: 'number', min: 0.1, max: 40, step: 0.1, value: 1, style: { width: '80px' } });
    const layer = h('select', h('option', { value: 'normal' }, tr('Normal')), h('option', { value: 'rug' }, tr('Am Boden (wie Teppich)')), h('option', { value: 'roof' }, tr('Über allem (wie Dach oder Baumkrone)')));
    const lit = h('input', { type: 'checkbox' });
    const bright = h('input', { type: 'number', min: 0, max: 200, step: 5, value: 10, style: { width: '70px' } });
    const dim = h('input', { type: 'number', min: 0, max: 200, step: 5, value: 20, style: { width: '70px' } });
    const color = h('input', { type: 'color', value: '#ffb060' });
    const flicker = h('input', { type: 'checkbox', checked: true });
    const lightBox = h('div.row', { hidden: true, style: { gap: '6px', flexWrap: 'wrap', alignItems: 'center' } }, tr('hell'), bright, tr('dämmrig'), dim, tr('Fuß'), color, h('label.inline.small', flicker, tr('flackert')));
    lit.addEventListener('change', () => (lightBox.hidden = !lit.checked));
    const msg = h('div.pack-report');
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      if (!f) return;
      if (!name.value.trim()) name.value = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 60);
      preview.src = URL.createObjectURL(f);
      preview.hidden = false;
      // Größe aus dem Bild schätzen: 70 Pixel = 1 Feld (nur als Vorschlag)
      preview.onload = () => {
        const k = (v) => Math.max(0.5, Math.min(10, Math.round((v / 70) * 2) / 2));
        if (preview.naturalWidth && preview.naturalHeight) [w.value, hh.value] = [k(preview.naturalWidth), k(preview.naturalHeight)];
      };
    });
    const okBtn = h('button.primary', { type: 'submit' }, tr('Hochladen'));
    const dlg = h(
      'dialog.modal.app-dialog.pack-dialog',
      { 'aria-label': tr('Eigenes Teil') },
      h(
        'form',
        { method: 'dialog' },
        h('h3.app-dialog-title', tr('Eigenes Teil')),
        h('p.small.muted', tr('Bild von oben gesehen, mit durchsichtigem Hintergrund. Es landet im Pack „Eigene Teile“ (Einstellungen › Asset-Packs) und steht in allen Kampagnen bereit.')),
        h('label.small.muted', tr('Bild (SVG, PNG oder WebP)')),
        file,
        preview,
        h('label.small.muted', tr('Name')),
        name,
        h('label.small.muted', tr('Kategorie')),
        cat,
        h('label.small.muted', tr('Größe in Feldern (Breite × Höhe)')),
        h('div.row', { style: { gap: '6px', alignItems: 'center' } }, w, '×', hh),
        h('label.small.muted', tr('Ebene')),
        layer,
        h('label.inline', lit, tr('Leuchtet (Lichtquelle im Spiel)')),
        lightBox,
        msg,
        h('div.row.end.app-dialog-buttons', h('button', { type: 'button', onclick: () => dlg.close() }, tr('Abbrechen')), okBtn),
      ),
    );
    let result = null;
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    dlg.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = file.files?.[0];
      if (!f) return fill(msg, h('div.pack-errors', tr('Bitte ein Bild auswählen (SVG, PNG oder WebP).')));
      const fd = new FormData();
      for (const [k, v] of Object.entries({ name: name.value.trim(), category: cat.value, w: w.value, h: hh.value, layer: layer.value })) fd.append(k, v);
      if (lit.checked) for (const [k, v] of Object.entries({ bright: bright.value, dim: dim.value, color: color.value, flicker: String(flicker.checked) })) fd.append(k, v);
      fd.append('image', f);
      okBtn.disabled = true;
      fill(msg, h('p.small.muted', tr('Wird hochgeladen …')));
      const r = await send('POST', '/api/packs/eigene/pieces', fd);
      okBtn.disabled = false;
      if (!r.ok) return report(msg, r.json);
      result = r.json;
      toast(tr('„{name}“ ist jetzt im Katalog (Pack „Eigene Teile“).', { name: name.value.trim() }), 3500);
      dlg.close();
    });
    dlg.addEventListener('close', () => {
      if (preview.src) URL.revokeObjectURL(preview.src);
      dlg.remove();
      resolve(result);
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}
