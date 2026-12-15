// Bedienung der Szenen-Einrichtung (scene-setup.js): aufklappbarer Bereich „Einrichtung“ in der Szenen-Bearbeitung,
// Rahmen-Wähler für Ausschnitte (Spieler-Display, Tischausschnitt – mit Finger oder Maus aufziehen bzw. verschieben)
// und die Probe-Ansicht (Spieltisch und Spieler-Display so, wie sie nach dem Aktivieren aussähen, ohne etwas zu ändern).
import { h, fileUrl, byOrder } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { MapRenderer, gridOf } from './maprender.js';
import { floorList, floorLabel, upperCount, lowerCount, hasFloors } from './floors.js';
import { tableCells, DEFAULT_SETTINGS } from '../../shared/calibration.js';
import { groupedOptions } from './scope-ui.js';
import { moodOptions, MAP_MOODS } from './wled-admin.js';
import { isActiveScene } from '../../shared/sessions.js';
import { TIME_LIGHTING, validRect, sceneOverlay, previewState, scenePlayerPatch } from './scene-setup.js';

const TV_ZOOM_MIN = 0.1;
const TV_ZOOM_MAX = 4;

export const TIME_LABELS = { day: () => tr('Tag'), dusk: () => tr('Dämmerung'), night: () => tr('Nacht') };

/** Rasterfelder, die der Spieltisch zeigt (aus den Spieltisch-Maßen). */
const cellsOf = (sync) => tableCells(sync.settings?.table || DEFAULT_SETTINGS.table);

/** Tischausschnitt { cx, cy, zoom } als Rahmen in Kartenkoordinaten. */
export function tableViewRect(sync, map, v) {
  const cells = cellsOf(sync);
  const g = gridOf(map);
  const zoom = v?.zoom || 1;
  const w = (cells.w * g.sizeX) / zoom;
  const hh = (cells.h * g.sizeY) / zoom;
  return { x: (v?.cx ?? (map.width || 0) / 2) - w / 2, y: (v?.cy ?? (map.height || 0) / 2) - hh / 2, w, h: hh };
}

/** Rahmen → Tischausschnitt (Mitte und Größe; die Größe auf die Grenzen des Tischausschnitts begrenzt). */
export function rectToTableView(sync, map, r) {
  const cells = cellsOf(sync);
  const g = gridOf(map);
  const zoom = Math.round(Math.max(TV_ZOOM_MIN, Math.min(TV_ZOOM_MAX, (cells.w * g.sizeX) / r.w)) * 100) / 100;
  return { cx: Math.round(r.x + r.w / 2), cy: Math.round(r.y + r.h / 2), zoom, fit: false };
}

/**
 * Rahmen auf einer Karte aufziehen (Maus oder Finger): Ziehen außerhalb des Rahmens zieht einen neuen auf, Ziehen im
 * Rahmen verschiebt ihn. aspect: festes Seitenverhältnis (Spieltisch). Liefert { rect } (rect null = ganze Karte)
 * oder null (abgebrochen).
 */
export function pickRect({ cid, st, mapId, rect = null, aspect = null, minW = 0, maxW = Infinity, title = '', hint = '', allowWhole = true }) {
  const map = st.maps[mapId];
  const asset = st.assets[map?.assetId];
  if (!map || !asset) return Promise.resolve(null);
  return new Promise((resolve) => {
    const W = map.width || 0;
    const H = map.height || 0;
    const url = fileUrl(cid, asset) + (W > 1600 ? '?w=1600' : '');
    const img = h('img.rect-pick-img', { src: url, alt: map.name, draggable: false });
    const frame = h('div.rect-pick-frame');
    const box = h('div.rect-pick', img, frame);
    let r = validRect(rect);
    let result = null;
    // Kartenkoordinaten je Bildschirmpixel (Bildgröße auf dem Schirm)
    const k = () => (W || img.naturalWidth) / Math.max(1, img.clientWidth);
    const mapW = () => W || img.naturalWidth;
    const mapH = () => H || img.naturalHeight;
    const draw = () => {
      frame.hidden = !r;
      if (!r) return;
      const s = 1 / k();
      Object.assign(frame.style, { left: `${img.offsetLeft + r.x * s}px`, top: `${img.offsetTop + r.y * s}px`, width: `${r.w * s}px`, height: `${r.h * s}px` });
    };
    img.addEventListener('load', draw);
    const at = (e) => {
      const b = img.getBoundingClientRect();
      return { x: (e.clientX - b.left) * k(), y: (e.clientY - b.top) * k() };
    };
    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      const p = at(e);
      const inside = r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
      drag = inside ? { move: true, dx: p.x - r.x, dy: p.y - r.y } : { move: false, x0: p.x, y0: p.y, keep: r };
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = at(e);
      if (drag.move) {
        r = { ...r, x: Math.round(p.x - drag.dx), y: Math.round(p.y - drag.dy) };
      } else {
        let w = Math.abs(p.x - drag.x0);
        let hh = Math.abs(p.y - drag.y0);
        if (w < 4 && hh < 4) return;
        if (aspect) {
          if (w / Math.max(1, hh) > aspect) hh = w / aspect;
          else w = hh * aspect;
          // Größe in den Grenzen des Tischausschnitts halten
          const f = Math.max(minW / w, Math.min(1, maxW / w));
          w *= f;
          hh *= f;
        }
        r = { x: Math.round(p.x < drag.x0 ? drag.x0 - w : drag.x0), y: Math.round(p.y < drag.y0 ? drag.y0 - hh : drag.y0), w: Math.round(w), h: Math.round(hh) };
      }
      draw();
    });
    const end = () => {
      // Nur angetippt (kein Rahmen aufgezogen): mit festem Seitenverhältnis den bisherigen Rahmen dorthin verschieben
      if (drag && !drag.move && drag.keep && r === drag.keep && aspect) r = { ...r, x: Math.round(drag.x0 - r.w / 2), y: Math.round(drag.y0 - r.h / 2) };
      drag = null;
      draw();
    };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    const dlg = h(
      'dialog.modal.rect-pick-dialog',
      { 'aria-label': title || tr('Ausschnitt wählen') },
      h('h3.app-dialog-title', title || tr('Ausschnitt wählen')),
      h('p.small.muted', hint || tr('Rahmen mit Finger oder Maus aufziehen; im Rahmen ziehen verschiebt ihn.')),
      box,
      h(
        'div.row.end.app-dialog-buttons',
        allowWhole ? h('button', { type: 'button', onclick: () => ((result = { rect: null }), dlg.close()) }, tr('Ganze Karte')) : null,
        h('span.grow'),
        h('button', { type: 'button', onclick: () => dlg.close() }, tr('Abbrechen')),
        h('button.primary', { type: 'button', onclick: () => ((result = r ? { rect: clampRect(r, mapW(), mapH(), !!aspect) } : { rect: null }), dlg.close()) }, tr('Übernehmen')),
      ),
    );
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    dlg.addEventListener('close', () => (dlg.remove(), resolve(result)));
    window.addEventListener('resize', draw);
    document.body.append(dlg);
    dlg.showModal();
    requestAnimationFrame(draw);
  });
}

// Mitte des Rahmens auf der Karte halten; ohne festes Seitenverhältnis höchstens so groß wie die Karte
function clampRect(r, W, H, fixed) {
  const w = fixed ? r.w : Math.min(r.w, W || r.w);
  const hh = fixed ? r.h : Math.min(r.h, H || r.h);
  const cx = Math.max(0, Math.min(W || Infinity, r.x + r.w / 2));
  const cy = Math.max(0, Math.min(H || Infinity, r.y + r.h / 2));
  return { x: Math.round(cx - w / 2), y: Math.round(cy - hh / 2), w: Math.round(w), h: Math.round(hh) };
}

/** Reise- bzw. Weltkarte (Regionalkarte aus dem Kartenbauer: Orte, Gelände, Reise)? */
const isTravelMap = (m) => !!(m && (m.places || m.travel || m.terrain));

/** Kurzbeschreibung der Einrichtung (für die zugeklappte Zeile). */
function summary(st, sc) {
  const s = sc.setup || {};
  const map = st.maps[sc.mapId];
  const parts = [];
  if (map && s.floor != null && hasFloors(map)) parts.push(floorLabel(s.floor, upperCount(map), lowerCount(map), tr));
  if (s.lighting) parts.push(s.lighting.enabled ? tr('Helligkeit {n} %', { n: Math.round((s.lighting.ambient ?? 0.15) * 100) }) : tr('ohne Dunkelheit'));
  else if (TIME_LABELS[s.time]) parts.push(TIME_LABELS[s.time]());
  if (s.ledMood && MAP_MOODS[s.ledMood]) parts.push(tr('LEDs: {name}', { name: MAP_MOODS[s.ledMood] }));
  if (s.tableView) parts.push(s.tableView.fit ? tr('Tisch: ganze Karte') : tr('Tisch: Ausschnitt'));
  const p = s.player;
  if (p?.mode === 'map') parts.push(st.maps[p.mapId] ? tr('Spieler: {name}', { name: st.maps[p.mapId].name }) : tr('Spieler: Karte wählen'));
  else if (p?.mode === 'scene') parts.push(tr('Spieler: Szenenkarte'));
  else if (p?.mode === 'image') parts.push(tr('Spieler: {name}', { name: st.assets[p.assetId]?.name || '?' }));
  else if (p?.mode === 'blank') parts.push(tr('Spieler: leer'));
  else if (p?.mode === 'keep') parts.push(tr('Spieler: unverändert'));
  return parts.join(' · ');
}

/**
 * Aufklappbarer Bereich „Einrichtung“ einer Szene. ctx: { sync, cid, sid, sc, open, onToggle(open), advId }.
 * Jede Änderung gilt sofort; ist die Szene gerade im Spiel aktiv, folgt das Licht auf den Anzeigen gleich mit.
 */
export function sceneSetupSection({ sync, cid, sid, sc, open, onToggle, advId }) {
  const S = () => sync.state;
  const C = () => S().sessions[sid]?.scenes?.[sc.id] || {};
  const P = (...k) => ['sessions', sid, 'scenes', sc.id, 'setup', ...k];
  const st = S();
  const setup = sc.setup || {};
  const map = st.maps[sc.mapId];

  /** Ein Feld der Einrichtung setzen (undefined = entfernen). */
  const put = (key, v) => {
    const cur = C().setup;
    const ops = [];
    if (!cur || typeof cur !== 'object') {
      if (v === undefined) return;
      ops.push({ t: 'set', p: P(), v: { [key]: v } });
    } else ops.push(v === undefined ? { t: 'del', p: P(key) } : { t: 'set', p: P(key), v });
    sync.do(ops);
    // Gerade im Spiel aktiv: Licht auf den Anzeigen nachziehen
    const now = C();
    if (isActiveScene(S(), sid, sc.id) && (key === 'time' || key === 'lighting' || key === 'ledMood')) sync.set(['display', 'sceneSetup'], sceneOverlay(sid, now, S().maps[now.mapId]));
  };

  const field = (label, ...control) => h('label.setup-field', h('span.small.muted', label), ...control);
  const rows = [];

  // Stockwerk (nur bei Karten mit mehreren)
  if (map && hasFloors(map)) {
    const sel = h('select', h('option', { value: '' }, tr('wie zuletzt')), floorList(map).slice().reverse().map((f) => h('option', { value: String(f), selected: setup.floor === f }, floorLabel(f, upperCount(map), lowerCount(map), tr))));
    sel.addEventListener('change', () => put('floor', sel.value === '' ? undefined : Number(sel.value)));
    rows.push(field(tr('Stockwerk'), sel));
  }

  // Tageszeit / Licht: „wie die Karte“, Tag, Dämmerung, Nacht oder eigene Helligkeit
  const lightMode = setup.lighting ? 'custom' : TIME_LIGHTING[setup.time] ? setup.time : '';
  const timeSel = h(
    'select',
    h('option', { value: '' }, tr('wie die Karte')),
    Object.keys(TIME_LIGHTING).map((t) => h('option', { value: t, selected: lightMode === t }, TIME_LABELS[t]())),
    h('option', { value: 'custom', selected: lightMode === 'custom' }, tr('eigene Helligkeit')),
  );
  timeSel.addEventListener('change', () => {
    const v = timeSel.value;
    if (v === 'custom') {
      const base = TIME_LIGHTING[C().setup?.time] || map?.lighting || { enabled: true, ambient: 0.3 };
      put('time', undefined);
      put('lighting', { enabled: true, ambient: base.enabled ? base.ambient ?? 0.3 : 0.3 });
    } else {
      put('lighting', undefined);
      put('time', v || undefined);
    }
  });
  const lightRow = [timeSel];
  if (setup.lighting) {
    const range = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round((setup.lighting.ambient ?? 0.15) * 100), 'aria-label': tr('Grundhelligkeit') });
    const out = h('span.small', `${range.value} %`);
    range.addEventListener('input', () => (out.textContent = `${range.value} %`));
    range.addEventListener('change', () => put('lighting', { enabled: true, ambient: Number(range.value) / 100 }));
    lightRow.push(h('span.row.setup-range', range, out));
  }
  rows.push(field(tr('Tageszeit / Licht'), ...lightRow));

  // LED-Stimmung der verbundenen LED-Streifen (WLED), solange die Szene läuft – leer = wie die Karte
  const ledSel = h('select', { title: tr('Stimmung der LED-Streifen am Tisch, solange diese Szene läuft') }, moodOptions(setup.ledMood || ''));
  ledSel.firstChild.textContent = tr('wie die Karte');
  ledSel.addEventListener('change', () => put('ledMood', ledSel.value || null));
  rows.push(field(tr('LED-Stimmung'), ledSel));

  // Tischausschnitt
  if (map) {
    const tv = setup.tableView;
    const tvSel = h('select', h('option', { value: '' }, tr('wie zuletzt auf dem Tisch')), h('option', { value: 'fit', selected: !!tv?.fit }, tr('ganze Karte')), h('option', { value: 'rect', selected: !!tv && !tv.fit }, tv && !tv.fit ? tr('Ausschnitt {n} %', { n: Math.round((tv.zoom || 1) * 100) }) : tr('Ausschnitt …')));
    const pickTv = async () => {
      const m = S().maps[sc.mapId];
      const cur = C().setup?.tableView;
      const cells = cellsOf(sync);
      const full = (cells.w * gridOf(m).sizeX) / 1;
      const r = await pickRect({ cid, st: S(), mapId: m.id, rect: cur && !cur.fit ? tableViewRect(sync, m, cur) : null, aspect: cells.w / cells.h, minW: full / TV_ZOOM_MAX, maxW: full / TV_ZOOM_MIN, title: tr('Tischausschnitt wählen'), hint: tr('Rahmen aufziehen oder antippen – das Seitenverhältnis folgt dem Spieltisch.') });
      if (!r) return (tvSel.value = cur ? (cur.fit ? 'fit' : 'rect') : '');
      put('tableView', r.rect ? rectToTableView(sync, m, r.rect) : { fit: true });
    };
    tvSel.addEventListener('change', () => {
      if (tvSel.value === 'rect') return pickTv();
      put('tableView', tvSel.value === 'fit' ? { fit: true } : undefined);
    });
    rows.push(field(tr('Tischausschnitt'), tvSel, map.assetId && tv && !tv.fit ? h('button.small', { type: 'button', onclick: pickTv }, icon('crosshair'), tr(' Rahmen ändern')) : null));
  }

  // Spieler-Display
  const p = setup.player || {};
  const pMode = p.mode || 'auto';
  const modeSel = h(
    'select',
    [
      ['auto', isTravelMap(map) ? tr('automatisch (erstes Handout, sonst Szenenkarte)') : tr('automatisch (erstes Handout)')],
      ['keep', tr('nicht ändern')],
      ['blank', tr('leer')],
      map && ['scene', tr('Szenenkarte')],
      ['map', tr('Übersichtskarte …')],
      ['image', tr('Handout …')],
    ]
      .filter(Boolean)
      .map(([v, l]) => h('option', { value: v, selected: pMode === v }, l)),
  );
  modeSel.addEventListener('change', () => {
    const v = modeSel.value;
    if (v === 'auto') return put('player', undefined);
    const keep = C().setup?.player || {};
    put('player', v === 'map' ? { mode: 'map', mapId: keep.mapId || null, rect: keep.mode === 'map' ? keep.rect || null : null } : v === 'image' ? { mode: 'image', assetId: keep.assetId || (C().assetIds || [])[0] || null } : v === 'scene' ? { mode: 'scene', rect: keep.mode === 'scene' ? keep.rect || null : null } : { mode: v });
  });
  const playerRow = [modeSel];
  const rectBtn = (mapId) => {
    const m = st.maps[mapId];
    if (!m?.assetId) return null;
    const r = validRect(p.rect);
    return h(
      'span.row.setup-rect',
      h('button.small', {
        type: 'button',
        onclick: async () => {
          const res = await pickRect({ cid, st: S(), mapId, rect: validRect(C().setup?.player?.rect), title: tr('Ausschnitt für das Spieler-Display'), hint: tr('Rahmen aufziehen: Das Spieler-Display zeigt nur diesen Teil der Karte (Nebel wie gewohnt).') });
          if (res) put('player', { ...C().setup.player, rect: res.rect });
        },
      }, icon('crosshair'), r ? tr(' Ausschnitt ändern') : tr(' Ausschnitt wählen')),
      r ? h('button.small', { type: 'button', title: tr('Ganze Karte zeigen'), onclick: () => put('player', { ...C().setup.player, rect: null }) }, tr('Ganze Karte')) : h('span.small.muted', tr('ganze Karte')),
    );
  };
  if (pMode === 'map') {
    const maps = byOrder(st.maps).filter((m) => m.id !== sc.mapId);
    // Die Szenenkarte steht oben – gewählt wird sie zur Einstellung „Szenenkarte“ (gleiche Wirkung)
    const mapSel = h('select', h('option', { value: '' }, tr('Karte wählen …')), map ? h('option', { value: map.id, selected: p.mapId === map.id }, tr('{name} (= Szenenkarte)', { name: map.name })) : null, groupedOptions(maps, advId, (m) => h('option', { value: m.id, selected: m.id === p.mapId }, m.name)));
    mapSel.addEventListener('change', () => put('player', map && mapSel.value === map.id ? { mode: 'scene', rect: null } : { mode: 'map', mapId: mapSel.value || null, rect: null }));
    playerRow.push(mapSel, p.mapId ? rectBtn(p.mapId) : null);
  } else if (pMode === 'scene' && map) {
    playerRow.push(rectBtn(map.id));
  } else if (pMode === 'image') {
    const own = (sc.assetIds || []).map((id) => st.assets[id]).filter((a) => a && (!a.kind || a.kind === 'image'));
    const sel = h('select', h('option', { value: '' }, tr('Handout wählen …')), own.map((a) => h('option', { value: a.id, selected: a.id === p.assetId }, a.name)));
    sel.addEventListener('change', () => put('player', { mode: 'image', assetId: sel.value || null }));
    playerRow.push(own.length ? sel : h('span.small.muted', tr('Erst unter „Handouts“ ein Bild zuordnen.')));
  }
  rows.push(field(tr('Spieler-Display'), ...playerRow));

  const info = summary(st, sc);
  const det = h(
    'details.scene-setup',
    { open },
    h('summary', icon('gear'), tr(' Einrichtung'), info ? h('span.small.muted.setup-sum', ` · ${info}`) : h('span.small.muted.setup-sum', tr(' · wie bisher'))),
    h('p.small.muted', tr('Wird beim Aktivieren der Szene im Spiel automatisch geladen. Licht und Tageszeit gelten nur in dieser Szene – die Karte selbst bleibt unverändert; der Nebel gehört zur Karte.')),
    h('div.setup-grid', rows),
    h('div.row', { style: { marginTop: '8px' } }, h('button.small', { type: 'button', title: tr('Spieltisch und Spieler-Display so zeigen, wie sie nach dem Aktivieren aussähen – ohne etwas zu ändern'), onclick: () => openScenePreview(sync, cid, sid, sc.id) }, icon('eye'), tr(' Probe ansehen'))),
  );
  det.addEventListener('toggle', () => onToggle?.(det.open));
  return det;
}

// --- Probe-Ansicht ------------------------------------------------------------------------------------------------

/** Ein Vorschau-Renderer im Kasten; fit(r) passt die Ansicht an, sobald der Kasten Größe hat. */
function previewCanvas(cid, mode, getState, mapId, place) {
  const canvas = h('canvas.preview-canvas');
  const box = h('div.preview-box', canvas);
  const renderer = new MapRenderer(canvas, { mode, campaignId: cid, getState, domEffects: false });
  renderer.setMap(mapId);
  const tryFit = (n = 0) => {
    if (!box.isConnected) return;
    if (!place(renderer) && n < 30) setTimeout(() => tryFit(n + 1), 100);
    else renderer.requestRender();
  };
  return { box, renderer, start: () => requestAnimationFrame(() => tryFit()) };
}

/**
 * Probe: Spieltisch und Spieler-Display so, wie sie nach dem Aktivieren der Szene aussähen (Licht, Stockwerk, Nebel,
 * Ausschnitte). Gezeichnet aus einer Kopie des Zustands – display, Session und Tisch bleiben unangetastet.
 */
export function openScenePreview(sync, cid, sid, sceneId) {
  const st = previewState(sync.state, sid, sceneId);
  const sc = sync.state.sessions[sid]?.scenes?.[sceneId];
  if (!sc) return;
  const getState = () => st;
  const t = st.display.table;
  const tMap = st.maps[sc.mapId];
  const starts = [];
  const renderers = [];
  const cells = cellsOf(sync);

  // Spieltisch
  let tablePart;
  if (tMap?.assetId) {
    const v = previewCanvas(cid, 'table', getState, tMap.id, (r) => (t.fit ? r.fit() : r.fitRect(tableViewRect(sync, tMap, t))));
    if (!t.fit) v.box.style.aspectRatio = `${cells.w} / ${cells.h}`;
    starts.push(v.start);
    renderers.push(v.renderer);
    tablePart = v.box;
  } else tablePart = h('div.preview-box.preview-empty', h('span.muted', tMap ? tr('Die Karte hat noch kein Kartenbild.') : tr('Keine Karte – der Spieltisch bleibt, wie er ist.')));

  // Spieler-Display
  const pl = st.display.player;
  const changes = !!scenePlayerPatch(sync.state, sc);
  let playerPart;
  if (pl.mode === 'map' && st.maps[pl.mapId]) {
    const rect = validRect(pl.rect);
    const v = previewCanvas(cid, 'player', getState, pl.mapId, (r) => (rect ? r.fitRect(rect) : r.fit()));
    v.box.style.aspectRatio = '16 / 9';
    starts.push(v.start);
    renderers.push(v.renderer);
    playerPart = v.box;
  } else if (pl.mode === 'image' && st.assets[pl.assetId]) {
    playerPart = h('div.preview-box.preview-image', h('img', { src: fileUrl(cid, st.assets[pl.assetId]), alt: '' }), pl.caption ? h('div.preview-cap', pl.caption) : null);
  } else {
    playerPart = h('div.preview-box.preview-empty', h('span.muted', pl.mode === 'blank' ? tr('Leer') : pl.mode === 'text' ? tr('Vorlesetext') : pl.mode === 'lore' ? tr('Lore-Eintrag') : tr('Leer')));
  }

  const dlg = h(
    'dialog.modal.big-dialog.scene-preview-dialog',
    { 'aria-label': tr('Probe: {title}', { title: sc.title }) },
    h('div.row', h('h3.grow', { style: { margin: 0 } }, tr('Probe: {title}', { title: sc.title })), h('button.small', { type: 'button', onclick: () => dlg.close() }, icon('x'), tr(' Schließen'))),
    h('p.small.muted', tr('So sähen die Anzeigen nach dem Aktivieren aus (Licht, Stockwerk, Nebel und Ausschnitte). Nichts wird verändert.')),
    h(
      'div.preview-grid',
      h('div', h('div.section-title', icon('monitor'), tr(' Spieltisch')), tablePart),
      h('div', h('div.section-title', icon('image'), tr(' Spieler-Display')), playerPart, changes ? null : h('p.small.muted', tr('Das Spieler-Display bleibt beim Aktivieren, wie es gerade ist.'))),
    ),
  );
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  dlg.addEventListener('close', () => {
    for (const r of renderers) r.setMap(null);
    dlg.remove();
  });
  document.body.append(dlg);
  dlg.showModal();
  for (const s of starts) s();
  return dlg;
}
