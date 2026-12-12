// Karteneinstellungen: EIN Baustein für Raster, Nebel, Licht, Stimmung (LED-Stimmung, „Belebt“) und Reise-Vorgaben einer
// Karte. Er steht gleich in „Karte bearbeiten“ (Vorbereitung) und im Spiel (Panel Karte → „Karte einstellen“, als Blatt
// über der Ansicht). Die Werkzeugleisten der Karte (Nebel, Raum, Reise) zeigen dieselben Werte als Abkürzung und
// schreiben in dieselben Felder.
//
// Gespeichert wird wie bisher an der Karte: grid, fog (enabled, style, soft, doorReveal), lighting (enabled, ambient,
// indoor), lights, ledMood, travel (die Route samt Tempo, Regeln, Straßen). Neu sind nur zwei Felder, beide ohne
// Umzug alter Daten:
//  - still: „Belebt“ aus (true) oder an (false). Fehlt es (ältere Karten), gilt wie bisher: belebt, wenn der Kartenbauer
//    Bewegungsdaten (anim) mitgegeben hat. Der Kartenbauer liest und schreibt denselben Wert.
//  - travelDefaults: Tempo, Regeln und „Straßen folgen“ einer Karte ohne Route (Vorgabe für die erste Route). Ohne Wahl
//    gelten Normal, Straßen folgen und die Regelversion der Kampagne (rulesVersion, Einstellungen › Kampagne).
// Nebel und Licht gehören wie überall zum gezeigten Stockwerk (floors.js).
import { h, bindInput, clear, confirm2 } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { gridOf, FOG_STYLES, fogStyleOf } from './maprender.js';
import { isHex, hexCount } from './hexgrid.js';
import { floorMap, floorPath, hasFloors, shownFloor, floorLabel, upperCount, lowerCount } from './floors.js';
import { moodOptions } from './wled-admin.js';
import { dropSceneLightOps } from './scene-setup.js';
import { distIn, distFrom, unitLabel, dist } from './units-ui.js';
import { usesMiles, travelRecord, PACE, fmtPerDay, fmtMiles } from './travel.js';
import { RULES_VERSIONS, rulesVersionOf } from '../../shared/rules-version.js';

// --- Werte (ohne DOM, auch für Tests) ----------------------------------------------------------------------------------

/** Wert an einem Pfad im Zustand (oder undefined). */
export const valueAt = (st, path) => path.reduce((o, k) => (o == null ? undefined : o[k]), st);

/**
 * Op, das Felder eines Unterobjekts ändert. Fehlt das Objekt (z.B. Nebel eines neuen Stockwerks), wird es mit base
 * angelegt – ein merge ins Leere bliebe sonst ohne Wirkung (shared/ops.js).
 */
export function patchOp(path, cur, patch, base = {}) {
  return cur && typeof cur === 'object' && !Array.isArray(cur) ? { t: 'merge', p: path, v: patch } : { t: 'set', p: path, v: { ...base, ...patch } };
}

/** „Belebt“? Der Schalter (still) zählt; ältere Karten ohne ihn: belebt, wenn Bewegungsdaten (anim) da sind. */
export const isAlive = (map) => (typeof map?.still === 'boolean' ? !map.still : !!map?.anim);
/** Belebt gewünscht, die Bewegung aber noch nicht berechnet (die Karte wurde unbewegt übernommen). */
export const needsBake = (map) => !!map?.built && isAlive(map) && !map?.anim;

/** Reisekarte (Raster in Meilen)? Nur dort gibt es das Reisewerkzeug und die Reise-Vorgaben. */
export const isTravelMap = (map) => !!map && usesMiles(gridOf(map));

/**
 * Tempo, Regeln und „Straßen folgen“ einer Karte: die Route (falls es eine gibt) zählt, sonst die Vorgaben der Karte,
 * sonst Normal, Straßen folgen und die Regelversion der Kampagne.
 */
export function travelOptsOf(map, campaign) {
  const t = map?.travel;
  const d = map?.travelDefaults || {};
  return {
    pace: PACE[t?.pace] ? t.pace : PACE[d.pace] ? d.pace : 'normal',
    rule: RULES_VERSIONS.includes(t?.rule) ? t.rule : RULES_VERSIONS.includes(d.rule) ? d.rule : rulesVersionOf(campaign),
    roads: t ? !!t.roads : typeof d.roads === 'boolean' ? d.roads : true,
  };
}

/**
 * Änderung an der Reise einer Karte als Ops. patch: pace, rule, roads (werden zugleich Vorgabe der Karte), wps, shown.
 * Eine vorhandene Route wird mit den neuen Werten neu berechnet (Strecke, Reisetage – travel.js); ohne Wegpunkte fällt
 * sie weg. cache: gefundene Wege je Etappe (Wegsuche über das Gelände ist teuer).
 */
export function travelOps(map, mapId, campaign, patch = {}, cache = new Map()) {
  if (!map) return [];
  const ops = [];
  const keys = ['pace', 'rule', 'roads'].filter((k) => k in patch);
  if (keys.length) {
    const next = { ...(map.travelDefaults || {}), ...Object.fromEntries(keys.map((k) => [k, k === 'roads' ? !!patch[k] : patch[k]])) };
    if (JSON.stringify(next) !== JSON.stringify(map.travelDefaults)) ops.push({ t: 'set', p: ['maps', mapId, 'travelDefaults'], v: next });
  }
  const cur = { ...travelOptsOf(map, campaign), shown: !!map.travel?.shown, wps: map.travel?.wps || [], ...patch };
  const rec = travelRecord(map, gridOf(map), cur, cache);
  if (!rec) {
    if (map.travel) ops.push({ t: 'del', p: ['maps', mapId, 'travel'] });
  } else if (JSON.stringify(rec) !== JSON.stringify(map.travel)) {
    ops.push({ t: 'set', p: ['maps', mapId, 'travel'], v: rec });
  }
  return ops;
}

// Lichtstimmungen auf einen Tipp (Umgebungslicht; Tag = Beleuchtung aus)
export const LIGHT_PRESETS = [
  ['night', 0.2],
  ['dusk', 0.5],
  ['under', 0.06],
];

/** Kurzfassung für das Panel Karte im Spiel, z.B. „Nebel an · Nacht · Raster an“. */
export function mapSummary(map) {
  if (!map) return '';
  const l = map.lighting;
  const preset = l?.enabled ? LIGHT_PRESETS.find(([, a]) => Math.abs((l.ambient ?? 0.15) - a) < 0.03)?.[0] : null;
  const light = !l?.enabled ? tr('Tageslicht') : preset === 'night' ? tr('Nacht') : preset === 'dusk' ? tr('Dämmerung') : preset === 'under' ? tr('Unter der Erde') : tr('Licht {pct} %', { pct: Math.round((l.ambient ?? 0.15) * 100) });
  return [map.fog?.enabled ? tr('Nebel an') : tr('Nebel aus'), light, gridOf(map).show !== false ? tr('Raster an') : tr('Raster aus')].join(' · ');
}

// --- Oberfläche -----------------------------------------------------------------------------------------------------

// Auf- und zugeklappte Abschnitte merkt sich jedes Gerät, getrennt für Vorbereitung und Spiel. Ohne Wahl ist alles
// offen – im Spiel bleibt das Raster zu (es wird in der Vorbereitung eingestellt; beim Spielen zählen Nebel und Licht).
const FOLD_KEY = 'dm:mapSettingsClosed';
const FOLD_DEFAULT = { prep: [], play: ['grid'] };
function loadClosed(context) {
  try {
    const all = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}');
    if (Array.isArray(all[context])) return new Set(all[context]);
  } catch {
    /* nicht verfügbar */
  }
  return new Set(FOLD_DEFAULT[context] || []);
}
function saveClosed(context, closed) {
  try {
    const all = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}');
    all[context] = [...closed];
    localStorage.setItem(FOLD_KEY, JSON.stringify(all));
  } catch {
    /* nicht verfügbar */
  }
}

/**
 * Baustein „Karteneinstellungen“ für eine Karte. Liefert { el, refresh(), destroy() }. Eingaben werden beim Neuaufbau
 * nicht überschrieben, solange jemand darin tippt (bindInput). context: 'prep' (Karte bearbeiten) oder 'play' (Blatt im
 * Spiel) – nur dafür, welche Abschnitte anfangs aufgeklappt sind.
 */
export function mapSettings({ sync, mapId, context = 'prep' }) {
  const S = () => sync.state;
  const raw = () => S().maps[mapId];
  // wie Kartenansicht und Werkzeuge: Nebel, Licht und Lichtquellen gehören zum gezeigten Stockwerk
  const M = () => floorMap(raw());
  const P = (...k) => floorPath(raw(), mapId, k);
  const num = (v) => parseFloat(v) || 0;
  const refreshers = [];
  const bind = (el, get, set, o) => refreshers.push(bindInput(el, get, set, o));
  const field = (label, input) => h('div.ms-field', h('label', label), input);
  const check = (input, label, title) => h('label.inline.ms-check', title ? { title } : {}, input, h('span', label));
  const routeCache = new Map();

  const setGrid = (patch) => sync.do([patchOp(P('grid'), raw()?.grid, patch)]);
  const setFog = (patch) => sync.do([patchOp(P('fog'), valueAt(S(), P('fog')), patch, { enabled: false, ops: [] })]);
  // Ein Stockwerk ohne eigene Beleuchtung übernimmt die des Erdgeschosses (floors.js) – beim ersten Ändern als Grundlage
  // Von Hand umgestellt: gilt auch gegen das Licht der aktiven Szene (scene-setup.js dropSceneLightOps)
  const setLight = (patch) => sync.do([patchOp(P('lighting'), valueAt(S(), P('lighting')), patch, { ambient: 0.15, ...(M()?.lighting || {}) }), ...dropSceneLightOps(S(), mapId)]);

  // --- Raster ---
  const g = (k) => () => gridOf(M())[k];
  const gType = h('select', h('option', { value: 'square' }, tr('Quadrate')), h('option', { value: 'hex' }, tr('Sechsecke')));
  const gOrient = h('select', h('option', { value: 'flat' }, tr('Flache Seite oben')), h('option', { value: 'pointy' }, tr('Spitze oben')));
  const gUnit = h('select', h('option', { value: 'ft' }, tr('{unit} (Kampfkarte)', { unit: unitLabel() })), h('option', { value: 'mi' }, tr('Meilen (Reisekarte)')));
  const gCols = h('input', { type: 'number', step: 1, min: 0, inputmode: 'numeric', placeholder: tr('z.B. 30') });
  const gRows = h('input', { type: 'number', step: 1, min: 0, inputmode: 'numeric', placeholder: tr('z.B. 20') });
  const gSize = h('input', { type: 'number', step: 0.1, min: 5, inputmode: 'decimal' });
  const gOx = h('input', { type: 'number', step: 0.5, inputmode: 'decimal' });
  const gOy = h('input', { type: 'number', step: 0.5, inputmode: 'decimal' });
  const gFeet = h('input', { type: 'number', step: 'any', min: 0.1, inputmode: 'decimal' });
  const gPer = h('input', { type: 'number', step: 'any', min: 0.1, inputmode: 'decimal' });
  const gColor = h('input', { type: 'color' });
  const gOpacity = h('input', { type: 'range', min: 0, max: 1, step: 0.05 });
  const gShow = h('input', { type: 'checkbox' });
  bind(gType, () => (isHex(gridOf(M())) ? 'hex' : 'square'), (v) => {
    const cur = gridOf(M());
    // Sechsecke auf einer Reise-/Weltkarte rechnen gleich in Meilen (6 Meilen je Feld)
    const travel = v === 'hex' && M()?.kind === 'world' && !cur.unit ? { unit: 'mi', per: 6 } : {};
    setGrid(v === 'hex' ? { type: 'hex', orient: cur.orient === 'pointy' ? 'pointy' : 'flat', cols: 0, rows: 0, ...travel } : { type: 'square' });
  }, { debounceMs: 0, event: 'change' });
  bind(gOrient, () => (gridOf(M()).orient === 'pointy' ? 'pointy' : 'flat'), (v) => setGrid({ orient: v }), { debounceMs: 0, event: 'change' });
  bind(gUnit, () => (gridOf(M()).unit === 'mi' ? 'mi' : 'ft'), (v) => setGrid(v === 'mi' ? { unit: 'mi', per: Number(gridOf(M()).per) > 0 ? gridOf(M()).per : 6 } : { unit: 'ft' }), { debounceMs: 0, event: 'change' });
  bind(gCols, () => gridOf(M()).cols || '', (v) => setGrid({ cols: Math.max(0, Math.round(num(v))), show: true }), { debounceMs: 250 });
  bind(gRows, () => gridOf(M()).rows || '', (v) => setGrid({ rows: Math.max(0, Math.round(num(v))), show: true }), { debounceMs: 250 });
  bind(gSize, () => Math.round(gridOf(M()).size * 100) / 100, (v) => num(v) >= 5 && setGrid({ size: num(v), cols: 0, rows: 0 }), { debounceMs: 150 });
  bind(gOx, g('offsetX'), (v) => setGrid({ offsetX: num(v) }), { debounceMs: 150 });
  bind(gOy, g('offsetY'), (v) => setGrid({ offsetY: num(v) }), { debounceMs: 150 });
  bind(gFeet, () => distIn(g('feet')() || 5), (v) => num(v) > 0 && setGrid({ feet: distFrom(v) }), { debounceMs: 150 });
  bind(gPer, () => gridOf(M()).per || 6, (v) => num(v) > 0 && setGrid({ per: num(v) }), { debounceMs: 150 });
  bind(gColor, g('color'), (v) => setGrid({ color: v }), { debounceMs: 100 });
  bind(gOpacity, g('opacity'), (v) => setGrid({ opacity: num(v) }), { debounceMs: 50 });
  bind(gShow, () => gridOf(M()).show !== false, (v) => setGrid({ show: v }), { debounceMs: 0, event: 'change' });
  const nudge = (k, d) =>
    h('button.ms-nudge', { type: 'button', 'aria-label': d > 0 ? '+' : '−', dataset: { k }, onclick: () => setGrid({ [k]: Math.round((gridOf(M())[k] + d) * 100) / 100 }) }, d > 0 ? '+' : '−');
  const withNudge = (k, d, input) => h('div.ms-nudged', nudge(k, -d), input, nudge(k, d));
  const sizeLabel = h('label', tr('Rastergröße (px im Bild)'));
  const orientField = field(tr('Ausrichtung'), gOrient);
  const colsField = field(tr('Spalten (Felder in der Breite)'), gCols);
  const rowsField = field(tr('Zeilen (Felder in der Höhe)'), gRows);
  const countHint = h('p.small.muted.ms-hint', tr('Bei Kampfkarten mit bekannter Feldanzahl genügt das – die Rastergröße wird daraus berechnet. Leer lassen für manuelle Rastergröße.'));
  const feetField = field(tr('{unit} pro Feld', { unit: unitLabel() }), gFeet);
  const perField = field(tr('Meilen pro Feld'), gPer);
  const gridInfo = h('p.small.muted.ms-hint');

  // --- Nebel ---
  const fogOn = h('input', { type: 'checkbox' });
  const fogStyle = h('select', { title: tr('So erscheint der Nebel auf dem Tisch') }, ...Object.entries(FOG_STYLES).map(([v, l]) => h('option', { value: v }, l)));
  const fogSoft = h('input', { type: 'checkbox' });
  const doorReveal = h('input', { type: 'checkbox' });
  bind(fogOn, () => !!M()?.fog?.enabled, (v) => setFog({ enabled: v }), { debounceMs: 0, event: 'change' });
  bind(fogStyle, () => fogStyleOf(M()), (v) => setFog({ style: v }), { debounceMs: 0, event: 'change' });
  bind(fogSoft, () => M()?.fog?.soft !== false, (v) => setFog({ soft: v }), { debounceMs: 0, event: 'change' });
  bind(doorReveal, () => M()?.fog?.doorReveal !== false, (v) => setFog({ doorReveal: v }), { debounceMs: 0, event: 'change' });
  const doorRow = check(doorReveal, tr('Türen decken auf'), tr('Öffnet die Spielleitung eine Tür, werden die Räume beiderseits aufgedeckt'));

  // --- Licht ---
  const lightOn = h('input', { type: 'checkbox' });
  const ambient = h('input', { type: 'range', min: 0, max: 1, step: 0.05, 'aria-label': tr('Umgebungslicht') });
  const indoor = h('input', { type: 'checkbox' });
  bind(lightOn, () => !!M()?.lighting?.enabled, (v) => setLight({ enabled: v }), { debounceMs: 0, event: 'change' });
  // Wer das Umgebungslicht verschiebt, will die Wirkung sehen: schaltet die Beleuchtung mit ein
  bind(ambient, () => M()?.lighting?.ambient ?? 0.15, (v) => setLight({ enabled: true, ambient: num(v) }), { debounceMs: 50 });
  bind(indoor, () => !!M()?.lighting?.indoor, (v) => setLight({ enabled: true, indoor: v }), { debounceMs: 0, event: 'change' });
  const indoorRow = check(indoor, tr('nur innen dunkel'), tr('Draußen bleibt es hell – dunkel ist es nur in Räumen und Höhlen der gebauten Karte'));
  const presets = h('div.ms-row.ms-presets');
  const lightList = h('div.list.ms-lights');

  // --- Stimmung ---
  const led = h('select', { title: tr('Stimmung der LED-Streifen (WLED), solange diese Karte auf dem Tisch liegt') });
  led.addEventListener('change', () => sync.set(['maps', mapId, 'ledMood'], led.value || null));
  const alive = h('input', { type: 'checkbox' });
  alive.addEventListener('change', () => sync.set(['maps', mapId, 'still'], !alive.checked));
  const aliveHint = h('p.small.muted.ms-hint');
  const aliveBox = h('div', check(alive, tr('Belebt'), tr('Auf starken Anzeigen wiegen sich die Bäume, das Wasser bewegt sich und Vögel ziehen vorbei. Schwache Geräte zeigen die Karte unbewegt.')), aliveHint);

  // --- Reise ---
  const pace = h('select', { title: tr('Reisetempo: schnell −5 auf passive Wahrnehmung, langsam kann die Gruppe heimlich reisen') },
    h('option', { value: 'fast' }, tr('Schnell ({d})', { d: fmtPerDay(PACE.fast) })),
    h('option', { value: 'normal' }, tr('Normal ({d})', { d: fmtPerDay(PACE.normal) })),
    h('option', { value: 'slow' }, tr('Langsam ({d})', { d: fmtPerDay(PACE.slow) })),
  );
  const rule = h('select', { title: tr('2014: schwieriges Gelände (Wald, Hügel, Gebirge, Sumpf, Schnee) halbiert die Strecke, Straßen zählen als normales Gelände. 2024: jedes Gelände hat ein Höchsttempo, Straßen heben es um eine Stufe.') },
    h('option', { value: '2014' }, tr('Regeln 2014')),
    h('option', { value: '2024' }, tr('Regeln 2024')),
  );
  const roads = h('input', { type: 'checkbox' });
  const travel = (patch) => sync.do(travelOps(raw(), mapId, S(), patch, routeCache));
  bind(pace, () => travelOptsOf(raw(), S()).pace, (v) => travel({ pace: v }), { debounceMs: 0, event: 'change' });
  bind(rule, () => travelOptsOf(raw(), S()).rule, (v) => travel({ rule: v }), { debounceMs: 0, event: 'change' });
  bind(roads, () => travelOptsOf(raw(), S()).roads, (v) => travel({ roads: v }), { debounceMs: 0, event: 'change' });
  const roadsRow = check(roads, tr('Straßen folgen'));
  const travelHint = h('p.small.muted.ms-hint');

  // --- Aufbau ---
  const closed = loadClosed(context);
  /** Abschnitt zum Auf- und Zuklappen (Zustand je Gerät gemerkt). */
  const sec = (key, iconName, label, ...children) =>
    h(
      'details.ms-sec',
      {
        open: !closed.has(key),
        dataset: { sec: key },
        ontoggle: (e) => {
          if (e.target.open) closed.delete(key);
          else closed.add(key);
          saveClosed(context, closed);
        },
      },
      h('summary.section-title', icon(iconName), label),
      ...children,
    );
  const floorNote = h('p.small.muted.ms-hint.ms-floor');
  const gridSec = sec(
    'grid',
    'grid',
    tr(' Raster'),
    h('div.ms-grid', field(tr('Rasterart'), gType), orientField, field(tr('Einheit'), gUnit), colsField, rowsField),
    countHint,
    h('div.ms-grid', h('div.ms-field', sizeLabel, withNudge('size', 0.5, gSize)), field(tr('Versatz X'), withNudge('offsetX', 1, gOx)), field(tr('Versatz Y'), withNudge('offsetY', 1, gOy))),
    h('div.ms-grid', feetField, perField, field(tr('Linienfarbe'), gColor), field(tr('Deckkraft'), gOpacity)),
    check(gShow, tr('Raster anzeigen')),
    gridInfo,
  );
  const fogSec = sec(
    'fog',
    'cloud',
    tr(' Nebel'),
    check(fogOn, tr('Nebel des Krieges')),
    h('div.ms-grid', field(tr('Nebelstil'), fogStyle)),
    check(fogSoft, tr('Weicher Rand'), tr('Nebelrand weich und leicht durchsichtig statt harter Kante')),
    doorRow,
    h(
      'div.ms-row',
      h('button', { type: 'button', onclick: () => sync.set(P('fog', 'ops'), [{ m: 'reveal', s: 'all' }]) }, icon('sun'), tr(' Alles aufdecken')),
      h('button', { type: 'button', onclick: async () => (await confirm2(tr('Gesamte Karte verdecken? Der Erkundungsstand geht verloren.'), { ok: tr('Verdecken'), danger: true })) && sync.set(P('fog', 'ops'), []) }, icon('cloud'), tr(' Alles verdecken')),
    ),
  );
  const lightSec = sec(
    'light',
    'bulb',
    tr(' Licht'),
    check(lightOn, tr('Dynamische Beleuchtung')),
    h('div.ms-grid', field(tr('Umgebungslicht'), ambient)),
    presets,
    indoorRow,
    lightList,
  );
  const moodSec = sec('mood', 'sparkles', tr(' Stimmung'), h('div.ms-grid', field(tr('LED-Stimmung'), led)), aliveBox);
  const travelSec = sec('travel', 'flag', tr(' Reise'), h('div.ms-grid', field(tr('Tempo'), pace), field(tr('Regeln'), rule)), roadsRow, travelHint);
  const el = h('div.map-settings', floorNote, gridSec, fogSec, lightSec, moodSec, travelSec);

  let ledKey = null;
  let lightsKey = null;
  let presetKey = null;
  function refresh() {
    const map = M();
    const base = raw();
    if (!map || !base) return;
    refreshers.forEach((f) => f());
    const st = S();
    const nUp = upperCount(base);
    const nDown = lowerCount(base);
    floorNote.textContent = hasFloors(base) ? tr('Nebel und Licht gelten für das gezeigte Stockwerk: {floor}', { floor: floorLabel(shownFloor(base), nUp, nDown, tr) }) : '';
    floorNote.classList.toggle('hidden', !hasFloors(base));
    // Raster: Felder, die nur zu einer Rasterart bzw. Einheit gehören
    const gr = gridOf(map);
    const hex = isHex(gr);
    const miles = gr.unit === 'mi' && gr.per > 0;
    const byCount = !hex && gr.cols > 0 && gr.rows > 0;
    // Feldanzahl gesetzt: die Größe ergibt sich daraus (Feld und Knöpfe gesperrt)
    gSize.disabled = byCount;
    for (const b of el.querySelectorAll('.ms-nudge[data-k=size]')) b.disabled = byCount;
    for (const x of [colsField, rowsField, countHint]) x.classList.toggle('hidden', hex);
    orientField.classList.toggle('hidden', !hex);
    feetField.classList.toggle('hidden', miles);
    perField.classList.toggle('hidden', !miles);
    sizeLabel.textContent = hex ? tr('Feldgröße (px von flacher Seite zu flacher Seite)') : tr('Rastergröße (px im Bild)');
    const hc = hex && map.width ? hexCount(gr, map.width, map.height) : null;
    gridInfo.textContent = hc
      ? tr('Bild {width} × {height} px · etwa {cols} × {rows} Sechsecke', { width: map.width, height: map.height, cols: hc.cols.toFixed(1), rows: hc.rows.toFixed(1) }) + (miles ? tr(' · {per} je Feld', { per: fmtMiles(gr.per) }) : '')
      : map.width
        ? tr('Bild {width} × {height} px · {toFixed} × {toFixed2} Felder', { width: map.width, height: map.height, toFixed: ((map.width - gr.offsetX) / gr.sizeX).toFixed(1), toFixed2: ((map.height - gr.offsetY) / gr.sizeY).toFixed(1) }) +
          (byCount ? tr(' · Feld {toFixed} × {toFixed2} px (aus Spalten/Zeilen berechnet)', { toFixed: gr.sizeX.toFixed(1), toFixed2: gr.sizeY.toFixed(1) }) : '')
        : '';
    gridInfo.classList.toggle('hidden', !gridInfo.textContent);
    // Nebel: „Türen decken auf“ nur, wo es Türen gibt (gebaute Karten)
    doorRow.classList.toggle('hidden', !Object.keys(map.doors || {}).length && map.fog?.doorReveal !== false);
    // Licht: Stimmungen, „nur innen dunkel“ bei Karten mit Räumen, Lichtquellen an/aus
    const l = map.lighting;
    const pk = JSON.stringify([!!l?.enabled, l?.ambient]);
    if (pk !== presetKey) {
      presetKey = pk;
      const on = (a) => l?.enabled && Math.abs((l.ambient ?? 0.15) - a) < 0.03;
      clear(presets).append(
        h('button', { type: 'button', class: l?.enabled ? '' : 'active', onclick: () => setLight({ enabled: false }) }, icon('sun'), tr(' Tag')),
        h('button', { type: 'button', class: on(0.5) ? 'active' : '', onclick: () => setLight({ enabled: true, ambient: 0.5 }) }, tr('Dämmerung')),
        h('button', { type: 'button', class: on(0.2) ? 'active' : '', onclick: () => setLight({ enabled: true, ambient: 0.2 }) }, icon('moon'), tr(' Nacht')),
        h('button', { type: 'button', class: on(0.06) ? 'active' : '', onclick: () => setLight({ enabled: true, ambient: 0.06 }) }, tr('Unter der Erde')),
      );
    }
    indoorRow.classList.toggle('hidden', !(map.zones?.some((z) => !z.out) || l?.indoor));
    const lights = Object.values(map.lights || {});
    const lk = JSON.stringify(lights.map((x) => [x.id, x.on, x.tokenId, x.bright, x.dim, x.color, x.tokenId && map.tokens?.[x.tokenId]?.name]));
    if (lk !== lightsKey) {
      lightsKey = lk;
      // Lichtquellen nummeriert (gleich große ließen sich sonst nicht auseinanderhalten), an/aus als Schalter
      let n = 0;
      clear(lightList).append(
        ...lights.map((x) => {
          const name = x.tokenId ? tr('Fackel: {x}', { x: map.tokens?.[x.tokenId]?.name || '?' }) : tr('Lichtquelle {n}', { n: ++n });
          const sw = h('input', { type: 'checkbox', checked: x.on !== false });
          sw.addEventListener('change', () => sync.set(P('lights', x.id, 'on'), sw.checked));
          return h(
            'div.list-item',
            h('span', { style: { color: x.color } }, icon('bulb')),
            h('span.title', name, h('span.small.muted', ` ${dist(x.bright ?? 20)} / ${dist(x.dim ?? 20)}`)),
            h('label.inline.ms-light-on', { title: tr('{name} an- oder ausschalten', { name }) }, sw, h('span', tr('an'))),
          );
        }),
      );
      lightList.classList.toggle('hidden', !lights.length);
    }
    // Stimmung: LED-Stimmung (Auswahl nur neu, wenn sie sich geändert hat und niemand darin wählt); „Belebt“ bei gebauten Karten
    if (base.ledMood !== ledKey && document.activeElement !== led) {
      ledKey = base.ledMood;
      clear(led).append(...moodOptions(base.ledMood || ''));
    }
    aliveBox.classList.toggle('hidden', !base.built);
    alive.checked = isAlive(base);
    aliveHint.textContent = needsBake(base) ? tr('Die Bewegung entsteht beim nächsten „Karte übernehmen“ im Kartenbauer.') : '';
    aliveHint.classList.toggle('hidden', !aliveHint.textContent);
    // Reise: nur auf Reisekarten (Raster in Meilen)
    const travelMap = isTravelMap(base);
    travelSec.classList.toggle('hidden', !travelMap);
    if (travelMap) {
      roads.disabled = !base.terrain;
      roadsRow.title = base.terrain ? tr('Jede Etappe nimmt den schnellsten Weg über das Gelände – meist entlang der Straßen, um Wasser herum über Brücken und Furten') : tr('Diese Karte hat keine Geländedaten – Etappen sind gerade Linien');
      const own = RULES_VERSIONS.includes(base.travel?.rule) || RULES_VERSIONS.includes(base.travelDefaults?.rule);
      travelHint.textContent = [
        base.travel?.wps?.length ? tr('Die Route dieser Karte wird damit neu berechnet.') : tr('Gilt für die nächste Route auf dieser Karte (Werkzeug „Reise“).'),
        own ? '' : tr('Regeln wie in der Kampagne eingestellt ({rule}).', { rule: rulesVersionOf(st) }),
      ].filter(Boolean).join(' ');
    }
  }
  refresh();
  return { el, refresh, destroy() {} };
}

/**
 * Karteneinstellungen als Blatt über der Ansicht (im Spiel: Panel Karte → „Karte einstellen“, Werkzeugleiste). Die
 * Karte bleibt daneben sichtbar; jede Änderung wirkt sofort. Schließen: Kreuz, Esc oder Tippen daneben.
 */
export function openMapSettings(sync, mapId) {
  if (!mapId || !sync.state.maps[mapId]) return null;
  for (const d of document.querySelectorAll('dialog.map-settings-dialog')) d.close();
  const ms = mapSettings({ sync, mapId, context: 'play' });
  const title = h('h3.ms-title');
  const setTitle = () => (title.textContent = tr('Karte einstellen: {name}', { name: sync.state.maps[mapId]?.name || '' }));
  setTitle();
  const dlg = h(
    'dialog.modal.map-settings-dialog',
    { 'aria-label': tr('Karte einstellen') },
    h('div.ms-head', title, h('button.icon', { type: 'button', title: tr('Schließen'), 'aria-label': tr('Schließen'), onclick: () => dlg.close() }, icon('x'))),
    h('div.ms-body', ms.el),
  );
  const off = sync.on(() => {
    if (!sync.state.maps[mapId]) return dlg.close();
    setTitle();
    ms.refresh();
  });
  dlg.addEventListener('close', () => {
    off();
    ms.destroy();
    dlg.remove();
  });
  // Tippen auf den Hintergrund neben dem Blatt schließt es
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}
