// „+ Neu …“ in den Szenen-Auswahlen (Ablauf in der Vorbereitung, Panel „Ablauf“ beim Spielen): Karte, NSC/Kreatur,
// Begegnung, Handout oder Lore in einem kleinen App-Dialog anlegen. Das Neue gehört danach gleich zur Szene (das erledigt
// onCreated der aufrufenden Seite) und zum Abenteuer der Session, und man bleibt, wo man ist. Nur „im Kartenbauer bauen“
// öffnet den Kartenbauer; dessen Knopf oben links führt dann zurück in die Session bzw. ins Spiel (setBuilderReturn).
// Die Dialoge folgen dem App-Dialog der Rückfragen (prompt2 in util.js): dialog.modal mit Formular, „Abbrechen“ links
// vom Hauptknopf, Enter löst den Hauptknopf aus, Esc schließt.
import { h, fill, uid, toast, uploadFiles, sortBy } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { MAP_KINDS, newMap } from './components.js';
import { ai } from './ai.js';
import { newCreature } from './statblock.js';
import { evaluate, parseCr } from './encounter.js';
import { groupedOptions } from './scope-ui.js';
import { inAdventure, membershipOp } from '../../shared/scope.js';
import { presentMembers } from '../../shared/sessions.js';

/** Wert der Option „+ Neu …“ in einer Auswahlliste. */
export const NEW = '__new';

/** Beschriftung der Option „+ Neu …“ je Art. */
export const NEW_LABELS = {
  map: () => tr('+ Neue Karte anlegen …'),
  creature: () => tr('+ Neuen NSC / neue Kreatur anlegen …'),
  encounter: () => tr('+ Neue Begegnung anlegen …'),
  handout: () => tr('+ Neues Handout anlegen …'),
  lore: () => tr('+ Neuen Lore-Eintrag anlegen …'),
};

/** Option „+ Neu …“ für eine Auswahlliste (siehe NEW). */
export const newOption = (kind) => h('option.opt-new', { value: NEW }, NEW_LABELS[kind]());

/**
 * Dialog „+ Neu …“ öffnen. kind: 'map' | 'creature' | 'encounter' | 'handout' | 'lore'.
 * ctx: { sync, cid, advId (Abenteuer der Session), sid (Session – zählt deren Anwesenheit), onCreated(ids) – ordnet das Neue der Szene zu, go(route),
 * back: { route, label } – Rückweg aus dem Kartenbauer }
 */
export function openNew(kind, ctx) {
  const open = { map: newMapDialog, creature: newCreatureDialog, encounter: newEncounterDialog, handout: newHandoutDialog, lore: newLoreDialog }[kind];
  return open ? open(ctx) : null;
}

// --- Baustein ------------------------------------------------------------------------------------------------------

/** Feld mit Beschriftung darüber. */
const field = (label, input, extra = {}) => h('label.new-field', extra, h('span', label), input);

/**
 * App-Dialog mit Kopf (Titel, ×), Inhalt, Statuszeile und Fußleiste. busy(fn) sperrt die Knöpfe, solange fn läuft, und
 * zeigt Fehler in der Statuszeile (der Dialog bleibt dann offen). primary: Knopf, den Enter auslöst.
 */
function appDialog(title, iconName) {
  const body = h('div.new-body');
  const status = h('p.small.new-status', { role: 'status', 'aria-live': 'polite' });
  const foot = h('div.row.end.new-foot');
  const api = { body, status, foot, primary: null };
  const form = h(
    'form.new-form',
    {
      method: 'dialog',
      onsubmit: (e) => {
        e.preventDefault();
        if (api.primary && !api.primary.disabled) api.primary.click();
      },
    },
    // Einheitlich mit den übrigen Dialogen: Titel ohne Symbol und ohne × (Abbrechen steht unten links, Esc schließt)
    h('h3.new-title', title),
    body,
    status,
    foot,
  );
  // Enter in einem Eingabefeld (nicht im Textfeld) löst den Hauptknopf aus
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT' || ['file', 'checkbox', 'button'].includes(e.target.type)) return;
    e.preventDefault();
    if (api.primary && !api.primary.disabled) api.primary.click();
  });
  const dlg = h('dialog.modal.new-dialog', { 'aria-label': title, dataset: { kind: iconName } }, form);
  dlg.addEventListener('close', () => dlg.remove());
  api.dlg = dlg;
  api.close = () => dlg.open && dlg.close();
  api.busy = async (fn) => {
    const buttons = [...foot.querySelectorAll('button')];
    const was = buttons.map((b) => b.disabled);
    buttons.forEach((b) => (b.disabled = true));
    status.classList.remove('error');
    try {
      await fn();
    } catch (err) {
      status.textContent = err?.message || String(err);
      status.classList.add('error');
    } finally {
      buttons.forEach((b, i) => (b.disabled = was[i]));
    }
  };
  api.show = (focus) => {
    document.body.append(dlg);
    dlg.showModal();
    focus?.focus();
  };
  api.cancel = () => h('button', { type: 'button', onclick: () => dlg.close() }, tr('Abbrechen'));
  return api;
}

/**
 * Dateiauswahl mit eigenem Knopf (statt des Browser-Felds „Choose File“, das nicht in der Sprache der App erscheint) und
 * den Namen der gewählten Dateien. onChange() nach jeder Wahl.
 */
function filePick({ accept, multiple = false, onChange }) {
  const input = h('input.hidden', { type: 'file', accept, multiple });
  const names = h('span.small.muted.new-file-names', tr('Keine Datei gewählt'));
  const btn = h('button', { type: 'button', onclick: () => input.click() }, icon('upload'), multiple ? tr(' Dateien auswählen …') : tr(' Datei auswählen …'));
  input.addEventListener('change', () => {
    const list = [...input.files];
    names.textContent = list.length ? list.map((f) => f.name).join(', ') : tr('Keine Datei gewählt');
    onChange?.();
  });
  return { input, el: h('div.row.new-file', btn, names, input) };
}

/** Neues Element: dem Abenteuer der Session zuordnen (unabhängig davon, auf welcher Seite der Dialog offen ist). */
const own = (ctx, v) => (ctx.advId && ctx.sync.state.adventures?.[ctx.advId] ? { ...v, adventureIds: [ctx.advId] } : v);
/** Vorhandenes Element aus der Kampagne: gehört danach auch zum Abenteuer. */
function adopt(ctx, coll, id) {
  const st = ctx.sync.state;
  if (ctx.advId && st.adventures?.[ctx.advId] && st[coll]?.[id] && !inAdventure(st[coll][id], ctx.advId)) ctx.sync.do(membershipOp(st, coll, id, ctx.advId, true));
}

// --- Karte -----------------------------------------------------------------------------------------------------------

function newMapDialog(ctx) {
  const { sync, cid } = ctx;
  const d = appDialog(tr('Neue Karte'), 'map');
  const name = h('input', { type: 'text', maxlength: 120, placeholder: tr('z.B. Waldlichtung'), autocomplete: 'off' });
  const kind = h('select', Object.entries(MAP_KINDS).map(([v, l]) => h('option', { value: v }, l)));
  const create = h('button.primary', { type: 'button', disabled: true }, icon('upload'), tr(' Hochladen & anlegen'));
  const build = h('button', { type: 'button', title: tr('Neue Karte anlegen und im Kartenbauer bauen oder erzeugen – danach führt „Zurück“ hierher.') }, icon('pen'), tr(' Im Kartenbauer bauen …'));
  const pickFile = filePick({
    accept: 'image/*',
    onChange: () => {
      create.disabled = !file.files.length;
      // Name aus der Datei vorschlagen, solange keiner eingetippt ist
      if (file.files[0]) name.placeholder = file.files[0].name.replace(/\.[^.]+$/, '');
    },
  });
  const file = pickFile.input;
  create.addEventListener('click', () =>
    d.busy(async () => {
      const f = file.files[0];
      if (!f) return;
      d.status.textContent = tr('Wird hochgeladen …');
      const [asset] = await uploadFiles(cid, [f]);
      const m = newMap(asset, kind.value);
      sync.set(['maps', m.id], own(ctx, { ...m, name: name.value.trim() || asset.name }));
      d.close();
      toast(tr('Karte „{name}“ angelegt', { name: name.value.trim() || asset.name }));
      ctx.onCreated?.([m.id]);
    }),
  );
  build.addEventListener('click', async () => {
    const title = name.value.trim() || tr('Neue Karte');
    d.close();
    // wie „Karte selbst bauen“ auf der Kartenseite: Vorlage, Erzeugen, KI oder leer – dann in den Kartenbauer
    const { pickTemplate, reserveTemplate, setBuilderReturn } = await import('./mb-templates.js');
    const tpl = await pickTemplate({ name: name.value.trim() });
    if (tpl === null) return;
    const m = { ...newMap({ id: null, name: title }, 'battle'), built: true };
    try {
      if (tpl) await reserveTemplate(m.id, tpl);
    } catch (err) {
      toast(err.message, 4000);
    }
    sync.set(['maps', m.id], own(ctx, m));
    ctx.onCreated?.([m.id]);
    if (ctx.back) setBuilderReturn(m.id, ctx.back);
    ctx.go?.(`builder/${m.id}`);
  });
  d.primary = create;
  fill(
    d.body,
    field(tr('Name'), name),
    field(tr('Kartentyp'), kind),
    h('div.new-field', h('span', tr('Kartenbild')), pickFile.el),
    h('p.small.muted', tr('Ein Bild hochladen – oder die Karte im Kartenbauer selbst bauen bzw. erzeugen lassen.')),
  );
  fill(d.foot, d.cancel(), build, create);
  d.show(name);
  return d;
}

// --- NSC / Kreatur ---------------------------------------------------------------------------------------------------

function newCreatureDialog(ctx) {
  const { sync } = ctx;
  const d = appDialog(tr('Neuer NSC / neue Kreatur'), 'user');
  const name = h('input', { type: 'text', maxlength: 120, placeholder: tr('z.B. Hilde, die Wirtin'), autocomplete: 'off' });
  const kind = h('select', h('option', { value: 'npc' }, tr('NSC')), h('option', { value: 'monster' }, tr('Monster')));
  const role = h('input', { type: 'text', maxlength: 80, placeholder: tr('z.B. Wirtin, Hauptmann der Wache'), autocomplete: 'off' });
  const cr = h('input', { type: 'text', maxlength: 8, placeholder: tr('z.B. 1/4 oder 3'), autocomplete: 'off' });
  const roleField = field(tr('Rolle (optional)'), role);
  const crField = field(tr('Herausforderungsgrad (optional)'), cr);
  const paint = () => {
    roleField.hidden = kind.value !== 'npc';
    crField.hidden = kind.value === 'npc';
  };
  kind.addEventListener('change', paint);
  paint();
  const done = (id) => {
    adopt(ctx, 'creatures', id);
    ctx.onCreated?.([id]);
  };
  const create = h('button.primary', { type: 'button' }, icon('check'), tr(' Anlegen'));
  create.addEventListener('click', () => {
    const n = name.value.trim();
    if (!n) return (d.status.textContent = tr('Bitte einen Namen eingeben.')), name.focus();
    const id = uid();
    const c = { ...newCreature(kind.value, n), id, createdAt: Date.now() };
    if (kind.value === 'npc') c.role = role.value.trim();
    else if (parseCr(cr.value) != null) c.cr = cr.value.trim();
    sync.set(['creatures', id], own(ctx, c));
    d.close();
    toast(tr('„{name}“ angelegt – Werte ergänzt du unter Kreaturen.', { name: n }), 3500);
    done(id);
  });
  // Zufälliger NSC mit Persönlichkeit und Werten (wie „Stegreif-NSC (würfeln)“); ein eingetippter Name bleibt
  const roll = h('button', { type: 'button', title: tr('Zufälliger NSC mit Namen, Persönlichkeit und Werten – ein eingetippter Name bleibt') }, icon('d20'), tr(' Würfeln'));
  roll.addEventListener('click', () =>
    d.busy(async () => {
      const { quickNpc } = await import('./creatures-view.js');
      // eingetippter Name und Rolle gehen gleich mit – sonst trügen Hinweis und Porträt-Datei den gewürfelten Namen
      const id = await quickNpc(sync, { name: name.value.trim(), role: role.value.trim() });
      if (!id) return;
      d.close();
      done(id);
    }),
  );
  const withAi = ai.text ? h('button', { type: 'button', title: tr('Die KI arbeitet Werte, Hintergrund und Bild aus – der Name dient als Beschreibung') }, icon('sparkles'), tr(' Mit KI …')) : null;
  withAi?.addEventListener('click', async () => {
    const text = [name.value.trim(), kind.value === 'npc' ? role.value.trim() : cr.value.trim() && `CR ${cr.value.trim()}`].filter(Boolean).join(', ');
    d.close();
    const { openAiCreator } = await import('./creature-ai.js');
    openAiCreator(sync, { mode: kind.value, text, onCreated: done });
  });
  d.primary = create;
  fill(d.body, field(tr('Name'), name), field(tr('Art'), kind), roleField, crField);
  fill(d.foot, d.cancel(), withAi, kind.value === 'npc' ? roll : null, create);
  kind.addEventListener('change', () => fill(d.foot, d.cancel(), withAi, kind.value === 'npc' ? roll : null, create));
  d.show(name);
  return d;
}

// --- Begegnung -------------------------------------------------------------------------------------------------------

function newEncounterDialog(ctx) {
  const { sync } = ctx;
  const S = () => sync.state;
  const d = appDialog(tr('Neue Begegnung'), 'swords');
  const name = h('input', { type: 'text', maxlength: 120, placeholder: tr('z.B. Hinterhalt am Fluss'), autocomplete: 'off' });
  let items = []; // [{ creatureId, count }]
  const creatures = sortBy(Object.values(S().creatures || {}), (c) => (c.kind === 'npc' ? 'b' : 'a') + String(c.name).toLowerCase());
  const label = (c) => `${c.name}${c.cr ? tr(' (HG {cr})', { cr: c.cr }) : c.kind === 'npc' ? tr(' (NSC)') : ''}`;
  const pick = h('select', h('option', { value: '' }, tr('– Kreatur wählen –')), groupedOptions(creatures, ctx.advId, (c) => h('option', { value: c.id }, label(c))));
  const count = h('input', { type: 'number', min: 1, max: 30, value: 1, 'aria-label': tr('Anzahl') });
  const add = h('button', { type: 'button' }, icon('plus'), tr(' Hinzufügen'));
  // Nicht in der Kartei? Aus der SRD-Datenbank holen – kommt in die Kartei und gleich in die Begegnung
  const fromDb = h('button', { type: 'button', title: tr('Monster aus der SRD-Datenbank suchen – es kommt in die Kartei und gleich in diese Begegnung') }, icon('download'), tr(' Aus der Datenbank …'));
  fromDb.addEventListener('click', async () => {
    const { openImportDialog } = await import('./creatures-view.js');
    openImportDialog(sync, (id) => {
      const c = S().creatures?.[id];
      if (!c) return;
      pick.append(h('option', { value: id }, label(c)));
      const n = Math.max(1, Math.min(30, Number(count.value) || 1));
      items = [...items.filter((x) => x.creatureId !== id), { creatureId: id, count: n }];
      render();
    });
  });
  const list = h('div.new-foes');
  const diff = h('div.new-diff');
  const levels = () => presentMembers(S(), ctx.sid).map((m) => m.level || 1); // wer in der Session dabei ist
  const render = () => {
    const st = S();
    fill(
      list,
      items.map((it) => {
        const c = st.creatures?.[it.creatureId];
        if (!c) return null;
        const set = (n) => ((items = items.map((x) => (x === it ? { ...x, count: n } : x)).filter((x) => x.count > 0)), render());
        return h(
          'div.new-foe',
          h('span.new-foe-name', label(c)),
          h('button.small', { type: 'button', title: tr('Einer weniger'), 'aria-label': tr('Einer weniger'), onclick: () => set(it.count - 1) }, '−'),
          h('span.new-foe-n', String(it.count)),
          h('button.small', { type: 'button', title: tr('Einer mehr'), 'aria-label': tr('Einer mehr'), onclick: () => set(it.count + 1) }, '+'),
          h('button.small', { type: 'button', title: tr('Entfernen'), 'aria-label': tr('Entfernen'), onclick: () => set(0) }, icon('x')),
        );
      }),
    );
    if (!items.length) return fill(diff, h('span.small.muted', creatures.length ? tr('Noch keine Gegner – du kannst sie auch später im Planer ergänzen.') : tr('Noch keine Kreaturen in der Kampagne – lege die Begegnung an und ergänze Gegner später unter Kreaturen.')));
    const r = evaluate(items.map((it) => ({ cr: st.creatures?.[it.creatureId]?.cr, count: it.count })), levels());
    fill(
      diff,
      r.difficulty
        ? [h('span.enc-badge', { style: { background: r.difficulty.color } }, r.difficulty.name), h('span.small.muted', tr('{adjusted} angepasste EP', { adjusted: r.adjusted }))]
        : h('span.small.muted', levels().length ? tr('Ohne Herausforderungsgrad lässt sich die Schwierigkeit nicht berechnen.') : tr('Ohne Gruppe lässt sich die Schwierigkeit nicht berechnen.')),
    );
  };
  // Enter in der Anzahl nimmt den Gegner dazu (statt die Begegnung schon anzulegen)
  count.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    add.click();
  });
  add.addEventListener('click', () => {
    if (!pick.value) return pick.focus();
    const n = Math.max(1, Math.min(30, Number(count.value) || 1));
    const cur = items.find((x) => x.creatureId === pick.value);
    items = cur ? items.map((x) => (x === cur ? { ...x, count: x.count + n } : x)) : [...items, { creatureId: pick.value, count: n }];
    pick.value = '';
    count.value = 1;
    render();
  });
  const create = h('button.primary', { type: 'button' }, icon('check'), tr(' Anlegen'));
  create.addEventListener('click', () => {
    const id = uid();
    const n = name.value.trim() || tr('Neue Begegnung');
    // Gegner aus der Kampagne gehören danach auch zum Abenteuer (wie bei der Zufallsbegegnung)
    for (const it of items) adopt(ctx, 'creatures', it.creatureId);
    sync.set(['encounters', id], own(ctx, { id, name: n, notes: '', items, createdAt: Date.now() }));
    d.close();
    toast(tr('Begegnung „{name}“ angelegt', { name: n }));
    ctx.onCreated?.([id]);
  });
  d.primary = create;
  fill(
    d.body,
    field(tr('Name'), name),
    h('div.new-field', h('span', tr('Gegner aus den Kreaturen')), h('div.row.new-add', h('div.grow', pick), count, add), h('div.row', fromDb)),
    list,
    diff,
  );
  fill(d.foot, d.cancel(), create);
  render();
  d.show(name);
  return d;
}

// --- Handout ---------------------------------------------------------------------------------------------------------

/**
 * Text in Zeilen umbrechen. measure(text) → Breite in px. Leere Zeilen bleiben (Absätze), überlange Wörter werden
 * hart getrennt. Ohne DOM (testbar).
 */
export function wrapText(text, maxWidth, measure) {
  const out = [];
  for (const para of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (let w of words) {
      // Wort länger als die Zeile: in Stücke teilen
      while (measure(w) > maxWidth && w.length > 1) {
        let k = w.length - 1;
        while (k > 1 && measure(w.slice(0, k)) > maxWidth) k--;
        if (line) (out.push(line), (line = ''));
        out.push(w.slice(0, k));
        w = w.slice(k);
      }
      const next = line ? `${line} ${w}` : w;
      if (line && measure(next) > maxWidth) {
        out.push(line);
        line = w;
      } else line = next;
    }
    if (line) out.push(line);
  }
  // keine Leerzeilen am Ende
  while (out.length && out.at(-1) === '') out.pop();
  return out;
}

/** Text-Handout als Bild (Pergament): lässt sich wie jedes Bild-Handout den Spielern zeigen. Liefert eine Datei. */
async function textHandoutFile(title, text) {
  const W = 1200;
  const pad = 96;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const titleFont = 'bold 54px Georgia, "Times New Roman", serif';
  const bodyFont = '36px Georgia, "Times New Roman", serif';
  g.font = titleFont;
  const titleLines = title ? wrapText(title, W - 2 * pad, (s) => g.measureText(s).width) : [];
  g.font = bodyFont;
  const lines = wrapText(text, W - 2 * pad, (s) => g.measureText(s).width).slice(0, 120);
  // so hoch wie der Text (kurze Notizen nicht auf einem halb leeren Blatt), mindestens etwa im Querformat 16:10
  const H = Math.max(Math.round(W * 0.62), pad * 2 + titleLines.length * 66 + (titleLines.length ? 30 : 0) + lines.length * 52);
  c.width = W;
  c.height = H;
  // Pergament: warmer Grund, dunklere Ränder, feiner Rahmen
  g.fillStyle = '#efe2c2';
  g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(120, 84, 40, 0)');
  v.addColorStop(1, 'rgba(120, 84, 40, 0.38)');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(90, 60, 30, 0.55)';
  g.lineWidth = 3;
  g.strokeRect(28, 28, W - 56, H - 56);
  g.fillStyle = '#3b2a17';
  g.textBaseline = 'top';
  let y = pad;
  g.font = titleFont;
  g.textAlign = 'center';
  for (const l of titleLines) (g.fillText(l, W / 2, y), (y += 66));
  if (titleLines.length) y += 30;
  g.font = bodyFont;
  g.textAlign = 'left';
  for (const l of lines) (g.fillText(l, pad, y), (y += 52));
  let blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.9));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  const base = (title || tr('Handout')).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80);
  return new File([blob], `${base}.${blob.type === 'image/webp' ? 'webp' : 'png'}`, { type: blob.type });
}

function newHandoutDialog(ctx) {
  const { sync, cid } = ctx;
  const d = appDialog(tr('Neues Handout'), 'image');
  let mode = 'file';
  const pickFile = filePick({ accept: 'image/*,application/pdf', multiple: true, onChange: () => paint() });
  const file = pickFile.input;
  const title = h('input', { type: 'text', maxlength: 120, placeholder: tr('z.B. Brief des Bürgermeisters'), autocomplete: 'off' });
  const text = h('textarea', { rows: 7, placeholder: tr('Was auf dem Handout steht …') });
  const fileBox = h('div.new-mode', h('div.new-field', h('span', tr('Datei (Bild oder PDF)')), pickFile.el), h('p.small.muted', tr('Bilder lassen sich beim Spielen mit einem Tipp den Spielern zeigen.')));
  const textBox = h('div.new-mode', field(tr('Titel'), title), field(tr('Text'), text), h('p.small.muted', tr('Wird als Bild auf Pergament gespeichert – so zeigst du es wie jedes Bild-Handout den Spielern.')));
  const seg = h('div.new-seg', { role: 'group', 'aria-label': tr('Art des Handouts') });
  const create = h('button.primary', { type: 'button' }, icon('check'), tr(' Anlegen'));
  const paint = () => {
    fill(
      seg,
      [['file', 'upload', tr(' Datei hochladen')], ['text', 'note', tr(' Text schreiben')]].map(([k, ic, l]) => h('button', { type: 'button', class: mode === k ? 'active' : '', 'aria-pressed': String(mode === k), onclick: () => ((mode = k), paint(), k === 'text' && title.focus()) }, icon(ic), l)),
    );
    fileBox.hidden = mode !== 'file';
    textBox.hidden = mode !== 'text';
    create.disabled = mode === 'file' ? !file.files.length : !text.value.trim() && !title.value.trim();
  };
  title.addEventListener('input', paint);
  text.addEventListener('input', paint);
  create.addEventListener('click', () =>
    d.busy(async () => {
      d.status.textContent = tr('Wird hochgeladen …');
      let created;
      if (mode === 'file') {
        if (!file.files.length) return;
        created = await uploadFiles(cid, [...file.files]);
      } else {
        const t = title.value.trim();
        const body = text.value.trim();
        created = await uploadFiles(cid, [await textHandoutFile(t, body)]);
        // Den Text behalten (z.B. zum Vorlesen oder späteren Ändern); Name ohne Dateiendung
        for (const a of created) sync.merge(['assets', a.id], { text: body, ...(t ? { name: t } : {}) });
      }
      const ids = created.map((a) => a.id);
      for (const id of ids) adopt(ctx, 'assets', id);
      d.close();
      toast(ids.length === 1 ? tr('Handout angelegt') : tr('{n} Handouts angelegt', { n: ids.length }));
      ctx.onCreated?.(ids);
    }),
  );
  d.primary = create;
  fill(d.body, seg, fileBox, textBox);
  fill(d.foot, d.cancel(), create);
  paint();
  d.show();
  return d;
}

// --- Lore ------------------------------------------------------------------------------------------------------------

function newLoreDialog(ctx) {
  const { sync } = ctx;
  const d = appDialog(tr('Neuer Lore-Eintrag'), 'book');
  const title = h('input', { type: 'text', maxlength: 120, placeholder: tr('z.B. Die Legende vom Nebelsee'), autocomplete: 'off' });
  const cats = [...new Set(Object.values(sync.state.lore || {}).map((l) => l.category).filter(Boolean))].sort();
  const listId = `lore-cats-${uid()}`;
  const category = h('input', { type: 'text', maxlength: 60, list: listId, placeholder: tr('z.B. Orte, Geschichte, Gerüchte'), autocomplete: 'off' });
  const text = h('textarea', { rows: 7, placeholder: tr('Markdown: # Überschrift, **fett**, *kursiv*, - Liste, > Zitat') });
  const create = h('button.primary', { type: 'button' }, icon('check'), tr(' Anlegen'));
  create.addEventListener('click', () => {
    const t = title.value.trim();
    if (!t) return (d.status.textContent = tr('Bitte einen Titel eingeben.')), title.focus();
    const id = uid();
    sync.set(['lore', id], own(ctx, { id, title: t, category: category.value.trim(), content: text.value, pinned: false, mapIds: [], createdAt: Date.now() }));
    d.close();
    toast(tr('Lore-Eintrag „{name}“ angelegt', { name: t }));
    ctx.onCreated?.([id]);
  });
  d.primary = create;
  fill(d.body, field(tr('Titel'), title), field(tr('Kategorie (optional)'), category), h('datalist', { id: listId }, cats.map((c) => h('option', { value: c }))), field(tr('Text'), text));
  fill(d.foot, d.cancel(), create);
  d.show(title);
  return d;
}
