// Baustein „Darstellung“ einer Anzeige (Frage 3: je Gerät statt je Kampagne): flüssig/sparsam und die Expertenwerte,
// die es bisher nur über die Adresse gab (?perf, ?anim, ?maxfps, ?scale). Genutzt für diesen Browser (Einstellungen ›
// Dieses Gerät, localStorage) und für Kiosks und freigegebene Anzeigen (Geräteliste, auf dem Server). Jede Änderung wird
// sofort gespeichert (onChange). Die Adressparameter wirken weiter und gehen vor (shared/devices.js).
import { h } from './util.js';
import { tr, fmtNumber } from './i18n.js';
import { cleanRender, MAXFPS_CHOICES, SCALE_CHOICES } from '../../shared/devices.js';

/** Kurztext der Werte für die Übersicht eines Geräts („Flüssig · 30 Bilder/s“), leer = Automatisch. */
export function renderSummary(r) {
  const c = cleanRender(r) || {};
  const parts = [];
  if (c.perf) parts.push(c.perf === 'high' ? tr('Flüssig') : tr('Sparsam'));
  if (c.anim) parts.push(c.anim === 'lean' ? tr('Belebung schlank') : tr('Belebung voll'));
  if (c.maxFps !== undefined) parts.push(c.maxFps === 0 ? tr('Bildrate ohne Grenze') : tr('höchstens {n} Bilder/s', { n: c.maxFps }));
  if (c.scale !== undefined && c.scale !== 1) parts.push(tr('Auflösung {p} %', { p: Math.round(c.scale * 100) }));
  return parts.join(' · ');
}

/**
 * value: { perf, anim, maxFps, scale } oder null; onChange(next) – next ist geprüft (null = alles Automatisch).
 * auto: Text zu „Automatisch“ bei Flüssig/Sparsam (z.B. „jetzt sparsam, passend zur Hardware“).
 * locked: nur ansehen (Spielleitung). Liefert das Element.
 */
export function renderForm({ value = null, onChange, auto = null, locked = false, expertsOpen = false } = {}) {
  let cur = { ...(cleanRender(value) || {}) };
  const save = (patch) => {
    cur = { ...cur, ...patch };
    for (const k of Object.keys(cur)) if (cur[k] === null || cur[k] === undefined || cur[k] === '') delete cur[k];
    onChange?.(cleanRender(cur));
  };
  const select = (label, options, val, onPick, hint) => {
    const sel = h('select', { disabled: locked }, options.map(([v, l]) => h('option', { value: String(v), selected: String(v) === String(val ?? '') }, l)));
    sel.addEventListener('change', () => onPick(sel.value));
    return h('div.settings-field.render-field', h('label', label), sel, hint ? h('div.small.muted', hint) : null);
  };
  const perf = select(
    tr('Darstellung'),
    [
      ['', auto ? tr('Automatisch ({x})', { x: auto }) : tr('Automatisch')],
      ['high', tr('Flüssig (60 Bilder/s, weicher Nebel)')],
      ['low', tr('Sparsam (30 Bilder/s, für schwache Geräte)')],
    ],
    cur.perf,
    (v) => save({ perf: v || null }),
  );
  const fpsOptions = [['', tr('Automatisch (flüssig 60, sparsam 30)')], ...MAXFPS_CHOICES.map((n) => [n, n === 0 ? tr('Ohne Grenze') : tr('{n} Bilder/s', { n })])];
  // Wert von anderswo (z.B. 24 über die Schnittstelle): sichtbar lassen
  if (cur.maxFps !== undefined && !MAXFPS_CHOICES.includes(cur.maxFps)) fpsOptions.push([cur.maxFps, tr('{n} Bilder/s', { n: cur.maxFps })]);
  const scaleOptions = [['', tr('100 % (Vorgabe)')], ...SCALE_CHOICES.filter((s) => s !== 1).map((s) => [s, `${fmtNumber(s * 100, 0)} %`])];
  if (cur.scale !== undefined && !SCALE_CHOICES.includes(cur.scale)) scaleOptions.push([cur.scale, `${fmtNumber(cur.scale * 100, 0)} %`]);
  const experts = h(
    'details.render-experts',
    { open: expertsOpen || Object.keys(cur).some((k) => k !== 'perf') },
    h('summary', tr('Experten')),
    h(
      'div.render-experts-body',
      select(
        tr('Belebung und Lichteffekte'),
        [
          ['', tr('Automatisch (Kiosk-Spieltisch schlank, sonst voll)')],
          ['full', tr('Voll')],
          ['lean', tr('Schlank (für schwache Grafikchips)')],
        ],
        cur.anim,
        (v) => save({ anim: v || null }),
      ),
      select(tr('Höchste Bildrate der Karte'), fpsOptions, cur.maxFps, (v) => save({ maxFps: v === '' ? null : Number(v) })),
      select(tr('Zeichenauflösung'), scaleOptions, cur.scale === 1 ? '' : cur.scale, (v) => save({ scale: v === '' ? null : Number(v) }), tr('Weniger Pixel entlasten schwache Geräte; die Anzeige wird hochskaliert.')),
      h('p.small.muted', tr('Adressparameter (?perf, ?anim, ?maxfps, ?scale) wirken weiter und gehen diesen Werten vor.')),
    ),
  );
  return h('div.render-form', perf, experts);
}
