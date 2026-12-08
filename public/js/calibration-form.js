// EIN Formular für Monitordaten: die Spieltisch-Maße (Standard für alle Tische, settings.js) und die eigenen Monitordaten
// eines Geräts (Kiosk oder freigegebene Anzeige, device-list.js) – Auflösung, Bildformat, Größe, Feinkorrektur mit
// Nachmessen, Drehung und beim Kiosk der HDMI-Modus. Geprüft wird wie auf dem Server (checkTable): unsinnige Werte
// werden am Feld gemeldet statt still übergangen.
import { h, toast } from './util.js';
import { physicalSize, cellDevicePxXY, tableCells, CELL_INCH, checkTable, OUTPUT_MODES, DEFAULT_SETTINGS } from '/shared/calibration.js';
import { tr, tMsg, fmtNumber } from './i18n.js';
import { lockInputs } from './tech-access.js';

const NUM = ['resW', 'resH', 'aspectW', 'aspectH', 'diagonalIn', 'widthMm', 'heightMm', 'fineTune', 'rotation'];
const num = (name, label, attrs) => h('div', h('label', label), h('input', { name, type: 'number', ...attrs }));

/** Kurzbeschreibung von Monitordaten („55″ · 3840 × 2160 · 47 × 26 Felder“) – z.B. für „Standard“ in der Geräteliste. */
export function tableSummaryText(t) {
  const cells = tableCells(t);
  const size = t.sizeMode === 'dimensions' ? `${fmtNumber(t.widthMm, 0)} × ${fmtNumber(t.heightMm, 0)} mm` : `${fmtNumber(t.diagonalIn)}″`;
  return [size, `${t.resW} × ${t.resH}`, tr('{w} × {h} Felder', { w: Math.floor(cells.w), h: Math.floor(cells.h) }), t.rotation ? `${t.rotation}°` : null].filter(Boolean).join(' · ');
}

/**
 * opts: table (Startwerte), base (bisher gültige Werte für die Prüfung, z.B. die Spieltisch-Maße), output (HDMI-Modus
 * anbieten – nur Kiosk), title, intro, head (Knöpfe neben dem Titel, z.B. Testmuster), locked (nur ansehen), saveLabel,
 * onSave(table) – async; ein Fehler erscheint als Meldung. card: als eigene Karte (sonst ohne Rahmen).
 * Liefert { el, read } – read() liefert { table } oder { error, field }.
 */
export function calibrationForm({ table, base = DEFAULT_SETTINGS.table, output = false, title = null, intro = null, head = null, locked = false, saveLabel = null, onSave, card = true } = {}) {
  const t0 = { ...DEFAULT_SETTINGS.table, ...(table || {}) };
  const diag = h('div', num('diagonalIn', tr('Diagonale (Zoll)'), { min: 5, step: 0.1 }));
  const dims = h('div.grid2', num('widthMm', tr('Breite der Bildfläche (mm)'), { min: 50, step: 1 }), num('heightMm', tr('Höhe der Bildfläche (mm)'), { min: 50, step: 1 }));
  const summary = h('div.small');
  const radio = (value, label) => h('label.inline', h('input', { type: 'radio', name: 'sizeMode', value }), h('span', label));
  // HDMI-Ausgabe in eigener Zeile mit kurzen Optionen (Auflösung und Hz); was für den Pi Zero gilt, steht darunter –
  // die langen Texte schnitt die Auswahl sonst mitten im Wort ab
  const outputLabel = (k, v) => (k === 'auto' ? tr('Automatisch (TV-Vorgabe)') : String(tMsg(v)).replace(/\s*\((\d+ Hz)[^)]*\)/, ' ($1)'));
  const outputSel = output
    ? h(
        'div.calib-output',
        h('label', tr('HDMI-Ausgabe')),
        h('select', { name: 'output' }, Object.entries(OUTPUT_MODES).map(([k, v]) => h('option', { value: k, selected: (t0.output || 'auto') === k }, outputLabel(k, v)))),
        h('p.small.muted', tr('Pi Zero 2 W / Pi 3: „Automatisch“ nimmt 1280 × 720 für flüssige Animationen, 1600 × 900 ist ein Mittelweg; 3840 × 2160 nicht beim Pi Zero.')),
      )
    : null;
  const measured = h('input', { type: 'number', step: 0.1, min: 1, placeholder: tr('Gemessen (cm)'), 'aria-label': tr('Gemessen (cm)') });
  const apply = h('button', { type: 'button' }, tr('Korrektur übernehmen'));
  // novalidate: geprüft wird wie auf dem Server (checkTable) mit Meldung am Feld, nicht mit der Sprechblase des Browsers
  const form = h(
    card ? 'form.card.calib-form' : 'form.calib-form',
    { novalidate: true },
    title || head ? h('div.row.calib-head', title ? h('h3.grow', { style: { margin: 0 } }, title) : h('span.grow'), head) : null,
    intro ? h('p.muted.small', intro) : null,
    h('div.section-title', tr('Bildschirm')),
    h('div.grid2', num('resW', tr('Auflösung Breite (px)'), { min: 320, step: 1 }), num('resH', tr('Auflösung Höhe (px)'), { min: 240, step: 1 })),
    outputSel,
    h('div.grid2', num('aspectW', tr('Bildformat Breite'), { min: 1, step: 0.01 }), num('aspectH', tr('Bildformat Höhe'), { min: 1, step: 0.01 })),
    h('div.section-title', tr('Physische Größe')),
    h('div.row', radio('diagonal', tr('Bildschirmdiagonale')), radio('dimensions', tr('Breite & Höhe der Bildfläche'))),
    diag,
    dims,
    h('div.section-title', tr('Raster')),
    h(
      'div.grid3',
      h('div', h('label', tr('Feldgröße auf dem Tisch')), h('input', { value: tr('1 × 1 Zoll (fest)'), disabled: true })),
      // step „any“: der berechnete Faktor hat vier Stellen – der Browser soll ihn nicht als ungültig abweisen
      num('fineTune', tr('Feinkorrektur (Faktor)'), { min: 0.5, max: 2, step: 'any' }),
      h('div', h('label', tr('Drehung der Anzeige')), h('select', { name: 'rotation' }, [0, 90, 180, 270].map((d) => h('option', { value: d }, `${d}°`)))),
    ),
    h('div.calib-summary', summary),
    h(
      'div.calib-measure',
      h('div.section-title', tr('Feinkorrektur durch Nachmessen')),
      h('p.muted.small', tr('Testmuster zeigen und die Länge der 10-Felder-Linie mit einem Lineal messen. Den gemessenen Wert hier eintragen – der Korrekturfaktor wird berechnet. Soll: 10 Felder = 25,4 cm.')),
      h('div.row.calib-measure-row', measured, apply),
    ),
    output ? h('p.small.muted', tr('Ein geänderter HDMI-Modus startet das Gerät einmal neu.')) : null,
    locked ? null : h('div.row.end', { style: { marginTop: '14px' } }, h('button.primary', { type: 'submit' }, saveLabel || tr('Speichern'))),
  );

  const fillForm = (t) => {
    for (const k of NUM) form.elements[k].value = t[k];
    form.elements.sizeMode.value = t.sizeMode;
    if (output) form.elements.output.value = t.output || 'auto';
    update();
  };
  /** Werte, wie sie im Formular stehen (für die Vorschau; ungültige Felder behalten den Startwert). */
  const current = () => {
    const t = { ...t0 };
    for (const k of NUM) {
      const v = parseFloat(form.elements[k].value);
      if (Number.isFinite(v)) t[k] = v;
    }
    t.sizeMode = form.elements.sizeMode.value || t0.sizeMode;
    return t;
  };
  function update() {
    const t = current();
    diag.classList.toggle('hidden', t.sizeMode !== 'diagonal');
    dims.classList.toggle('hidden', t.sizeMode !== 'dimensions');
    const { widthIn, heightIn } = physicalSize(t);
    const cells = tableCells(t);
    const d = Math.hypot(widthIn, heightIn);
    const n = (v, digits = 1) => fmtNumber(v, digits);
    const cell = cellDevicePxXY(t);
    summary.replaceChildren(
      tr('Bildfläche:'), ' ', h('b', `${n(widthIn * 2.54)} × ${n(heightIn * 2.54)} cm`),
      ` (${n(widthIn, 2)}″ × ${n(heightIn, 2)}″, ${tr('Diagonale {d}″', { d: n(d) })})`, h('br'),
      tr('Pixeldichte:'), ' ', h('b', `${n(t.resW / widthIn)} ppi`), h('br'),
      tr('Ein Rasterfeld (1″ × 1″ = 2,54 cm):'), ' ', h('b', tr('{x} × {y} Gerätepixel', { x: n(cell.x), y: n(cell.y) })), h('br'),
      tr('Sichtbare Felder auf dem Tisch:'), ' ', h('b', `${Math.floor(cells.w)} × ${Math.floor(cells.h)}`),
    );
  }

  // Fehler am Feld: rot markiert, Meldung direkt darunter, ins Bild geholt und fokussiert
  const clearFieldError = () => {
    for (const el of form.querySelectorAll('[aria-invalid="true"]')) el.removeAttribute('aria-invalid');
    for (const el of form.querySelectorAll('.field-error')) el.remove();
  };
  const showFieldError = (field, message) => {
    clearFieldError();
    const ref = form.elements[field];
    const radios = typeof RadioNodeList !== 'undefined' && ref instanceof RadioNodeList;
    const input = radios ? ref[0] : ref;
    const msg = h('div.field-error', { role: 'alert' }, message);
    if (!input) return (form.querySelector('button[type="submit"]') || summary).before(msg);
    const anchor = radios ? input.closest('label')?.parentElement || input : input;
    if (!radios) input.setAttribute('aria-invalid', 'true');
    anchor.after(msg);
    msg.id = `calib-err-${field}-${Math.random().toString(36).slice(2, 7)}`;
    input.setAttribute('aria-describedby', msg.id);
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input.focus({ preventScroll: true });
  };

  /** Geprüfte Werte ({ table } bzw. { error, field }) – wie der Server (checkTable). */
  const read = () => {
    const raw = { ...base, sizeMode: form.elements.sizeMode.value };
    for (const k of NUM) raw[k] = form.elements[k].value;
    const checked = checkTable(raw, base);
    if (checked.error) return checked;
    return { table: output ? { ...checked.table, output: form.elements.output.value || 'auto' } : checked.table };
  };

  form.addEventListener('input', (e) => {
    if (e.target.getAttribute?.('aria-invalid') === 'true' || e.target.name === 'sizeMode') clearFieldError();
    update();
  });
  form.addEventListener('change', update);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = read();
    if (r.error) return showFieldError(r.field, tMsg(r.error));
    clearFieldError();
    try {
      const saved = await onSave?.(r.table);
      if (saved) fillForm({ ...t0, ...saved });
    } catch (err) {
      toast(err.message, 6000);
    }
  });
  apply.addEventListener('click', () => {
    const cm = parseFloat(String(measured.value).replace(',', '.'));
    if (!(cm > 0)) return toast(tr('Bitte die gemessene Länge der 10-Felder-Linie in cm eintragen.'));
    const t = current();
    // Gemessen zu groß -> Pixel pro Zoll werden überschätzt -> Faktor verkleinern
    const next = t.fineTune * ((10 * CELL_INCH * 2.54) / cm);
    form.elements.fineTune.value = next.toFixed(4);
    update();
    toast(locked ? tr('Neuer Korrekturfaktor: {toFixed}', { toFixed: next.toFixed(4) }) : tr('Neuer Korrekturfaktor: {toFixed} – zum Übernehmen speichern.', { toFixed: next.toFixed(4) }));
  });

  fillForm(t0);
  if (locked) {
    lockInputs(form);
  }
  return { el: form, read };
}
