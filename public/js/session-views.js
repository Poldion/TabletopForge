// Session als Drehbuch: der Ablauf in Szenen (Vorlesetext, DM-Notizen, Karte, Handouts, Encounter, NSCs, Lore),
// die Prüfung vor dem Spiel („Bereit?“) und das Weiterschieben offener Szenen, wenn ein Abend nicht fertig wird.
import { h, fill, uid, api, toast, byOrder, sortBy, bindInput, prompt2, confirm2, markdown } from './util.js';
import { icon } from './icons.js';
import { tr, lang, LANGUAGES } from './i18n.js';
import { thumb, dropzone, statusLabel, MAP_KINDS, isHandout, characterImageIds, mapImageIds } from './components.js';
import { sessionMaterial } from './session-material.js';
import { scope, groupedOptions, adoptOp } from './scope-ui.js';
import { ai, aiTextButton, mergeText } from './ai.js';
import { evaluateEncounter, difficultyChip } from './encounter-view.js';
import { gridReady } from './maprender.js';
import { scenesOf, carryOverOps, isOpenScene, sceneEncounterIds, sceneEncountersOps, sceneCounts, sceneStatusOps, presentMembers } from '../../shared/sessions.js';
import { attendanceButton } from './attendance-ui.js';
import { hasFloors, floorList, floorLabel, upperCount, lowerCount } from './floors.js';
import { encounterFloor } from './scene-setup.js';
import { NEW, newOption, openNew } from './scene-new.js';
import { sceneSetupSection } from './scene-setup-ui.js';

export { scenesOf };

/** Neue Szene am Ende der Session. */
export function newScene(sync, sid, init = {}) {
  const id = uid();
  const last = scenesOf(sync.state.sessions[sid]).at(-1);
  // Ältere Sessions haben noch keine Szenen-Sammlung – erst anlegen (Ops in fehlende Knoten wirken nicht)
  if (!sync.state.sessions[sid]?.scenes) sync.set(['sessions', sid, 'scenes'], {});
  sync.set(['sessions', sid, 'scenes', id], { id, order: (last?.order ?? 0) + 1, title: tr('Neue Szene'), status: 'open', readAloud: '', notes: '', mapId: null, assetIds: [], encounterIds: [], creatureIds: [], loreIds: [], ...init });
  return id;
}

/** Karte und Handouts einer Szene gehören zum Material der Session (Kartenleiste beim Spielen, Vorladen). */
function linkMaterial(sync, sid, { mapId, assetIds = [] }) {
  const s = sync.state.sessions[sid];
  if (!s) return;
  const ops = [];
  if (mapId && !(s.mapIds || []).includes(mapId)) ops.push({ t: 'set', p: ['sessions', sid, 'mapIds'], v: [...(s.mapIds || []), mapId] });
  const missing = assetIds.filter((a) => !(s.assetIds || []).includes(a));
  if (missing.length) ops.push({ t: 'set', p: ['sessions', sid, 'assetIds'], v: [...(s.assetIds || []), ...missing] });
  if (ops.length) sync.do(ops);
}

/** Offene Szenen in die nächste Session schieben (siehe shared/sessions.js); liefert die ID der Ziel-Session. */
export function carryOver(sync, sid) {
  const r = carryOverOps(sync.state, sid, uid);
  if (!r) return null;
  sync.do(r.ops);
  return r.target;
}

/** Szenen-Vorschläge vom Sprachmodell (Titel, Notizen, Vorlesetext). */
async function suggestScenes(st, s, wish) {
  const adv = st.adventures[s.adventureId];
  const prev = sortBy(Object.values(st.sessions).filter((x) => x.adventureId === s.adventureId && (x.order ?? 0) < (s.order ?? 0)), (x) => x.order)
    .flatMap((x) => scenesOf(x).map((c) => `${x.name}: ${c.title}`))
    .slice(-12);
  const party = presentMembers(st, s.id).map((m) => `${m.name || '?'} (${[m.race, m.class, `level ${m.level || 1}`].filter(Boolean).join(' ')})`);
  const language = LANGUAGES[lang] || 'German';
  const content = [
    `Campaign "${st.name}"${st.description ? `: ${st.description}` : ''}.`,
    adv ? `Adventure "${adv.name}"${adv.notes ? `: ${adv.notes}` : ''}.` : '',
    `Session "${s.name}"${s.notes ? `, preparation notes: ${s.notes}` : ''}.`,
    prev.length ? `Scenes of earlier sessions: ${prev.join('; ')}.` : '',
    party.length ? `Party: ${party.join(', ')}.` : '',
    wish ? `Wishes of the game master: ${wish}.` : '',
    '',
    'Plan 3 to 5 scenes for this game night (a good mix of exploration, social interaction and combat, with room for the players to make choices).',
    `Answer with a JSON object only: {"scenes": [{"title": short title (${language}), "notes": what happens, what the players can find out, possible outcomes – for the game master (${language}), "readAloud": 1 short atmospheric paragraph to read to the players (${language})}]}`,
  ].filter(Boolean).join('\n');
  const r = await api('POST', '/api/ai/text', { json: true, system: 'You are an experienced Dungeons & Dragons 5e game master. You answer with valid JSON only.', messages: [{ role: 'user', content }] });
  const txt = String(r.text).replace(/```(?:json)?/gi, '');
  const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  return (Array.isArray(j.scenes) ? j.scenes : []).slice(0, 8);
}

// --- Ablauf -------------------------------------------------------------------------------------------

export function createScenesView({ sync, cid, go, play }) {
  const S = () => sync.state;
  const collapsed = new Set(); // zugeklappte Szenen (je Ansicht)
  const setupOpen = new Set(); // Szenen mit aufgeklappter „Einrichtung“ (bleibt beim Neuaufbau offen)

  return function view(sid) {
    const page = h('div.page.scenes-page');
    const el = h('div.scroll', { style: { width: '100%' } }, page);
    const refreshers = [];
    let notesPreview = false; // Notizen zur Session: Vorschau statt Textfeld
    const SP = (sceneId, ...k) => ['sessions', sid, 'scenes', sceneId, ...k];

    // Abenteuer der Session: Auswahllisten zeigen zuerst dessen Inhalte, darunter „Aus der Kampagne“ (Bestiarium,
    // Welt-Lore, Mediathek). Was man dort wählt, gehört danach auch zum Abenteuer.
    const advOf = () => {
      const a = S().sessions[sid]?.adventureId;
      return a && S().adventures[a] ? a : scope.current();
    };
    const adopt = (coll, id) => {
      const op = adoptOp(S(), coll, id, advOf());
      if (op) sync.do(op);
    };
    // newKind: zusätzlich „+ Neu … anlegen“ (scene-new.js) – dann steht die Auswahl auch ohne Vorhandenes da
    const pickSelect = (label, items, name, onPick, newKind = null) =>
      items.length || newKind
        ? h(
            'select.scene-add',
            {
              onchange: (e) => {
                const v = e.target.value;
                if (v === NEW) return (e.target.value = ''), createNew(newKind, (ids) => ids.forEach(onPick));
                if (v) onPick(v);
              },
            },
            h('option', { value: '' }, label),
            newKind ? newOption(newKind) : null,
            groupedOptions(items, advOf(), (x) => h('option', { value: x.id }, name(x))),
          )
        : null;
    // „+ Neu …“: Dialog öffnen; was entsteht, gehört gleich zum Abenteuer der Session, assign ordnet es der Szene zu.
    // „Im Kartenbauer bauen“ führt danach hierher zurück.
    const createNew = (kind, assign) =>
      openNew(kind, { sync, cid, go, sid, advId: advOf(), back: { route: `session/${sid}`, label: tr('Zurück zur Session') }, onCreated: assign });

    const sceneCard = (sc, i, list) => {
      const st = S();
      const P = (...k) => SP(sc.id, ...k);
      const C = () => S().sessions[sid]?.scenes?.[sc.id] || {};
      const isOpen = !collapsed.has(sc.id);
      const moved = !!sc.carriedTo && sc.status !== 'done';
      const title = h('input.scene-title', { placeholder: tr('Titel der Szene') });
      refreshers.push(bindInput(title, () => C().title, (v) => sync.set(P('title'), v), { debounceMs: 250 }));
      const head = h(
        'div.scene-head',
        h('button.small.scene-toggle', { title: isOpen ? tr('Zuklappen') : tr('Aufklappen'), onclick: () => (collapsed.has(sc.id) ? collapsed.delete(sc.id) : collapsed.add(sc.id), render()) }, icon(isOpen ? 'chevronDown' : 'chevronRight')),
        h('span.scene-n', String(i + 1)),
        title,
        sc.carried ? h('span.chip.scene-state-chip', { title: tr('Aus der vorigen Session übernommen') }, tr('fortgesetzt')) : null,
        // Weitergeschoben: eigener Zustand statt „offen“ (die Szene geht in der nächsten Session weiter)
        moved
          ? h('span.chip.scene-state-chip', { title: tr('Die Planung steht in der nächsten Session – die Notizen dieses Abends bleiben hier.') }, icon('chevronRight'), h('span', st.sessions[sc.carriedTo] ? tr(' weiter in „{name}“', { name: st.sessions[sc.carriedTo].name }) : tr(' weitergeschoben')))
          : h('button.small', { class: sc.status === 'done' ? 'active' : '', title: tr('Als erledigt markieren'), onclick: () => sync.do(sceneStatusOps(sid, C(), C().status !== 'done')) }, icon('check'), sc.status === 'done' ? tr(' erledigt') : tr(' offen')),
        h('button.small', { title: tr('Nach oben'), disabled: i === 0, onclick: () => swap(list, i, i - 1) }, '↑'),
        h('button.small', { title: tr('Nach unten'), disabled: i === list.length - 1, onclick: () => swap(list, i, i + 1) }, '↓'),
        h('button.small', { title: tr('Szene löschen'), onclick: async () => (await confirm2(tr('Szene „{title}“ löschen?', { title: sc.title }), { ok: tr('Löschen'), danger: true })) && sync.del(SP(sc.id)) }, icon('trash')),
      );
      // Sprunganker für die Suche (#session/<id>/scene-<Szene>)
      const anchor = { anchor: `scene-${sc.id}` };
      if (!isOpen) return h('div.card.scene', { class: `scene-${sc.status}`, dataset: anchor }, head);

      const ta = (key, rows, placeholder) => {
        const t = h('textarea', { rows, placeholder });
        refreshers.push(bindInput(t, () => C()[key], (v) => sync.set(P(key), v), { debounceMs: 300 }));
        return t;
      };
      const readAloud = ta('readAloud', 3, tr('Was die Spieler zu hören bekommen …'));
      const notes = ta('notes', 4, tr('Für dich: was passiert, was die Spieler herausfinden können, mögliche Ausgänge …'));
      const about = () => `D&D 5e session "${S().sessions[sid]?.name}", scene "${C().title}". DM notes: ${C().notes || '-'}`;

      // Karte (Karten des Abenteuers, darunter die übrigen der Kampagne)
      const maps = byOrder(st.maps);
      const setMap = (id) => {
        sync.set(P('mapId'), id || null);
        if (id) adopt('maps', id);
        linkMaterial(sync, sid, { mapId: id });
      };
      const mapSel = h('select', h('option', { value: '' }, tr('– keine Karte –')), newOption('map'), groupedOptions(maps, advOf(), (m) => h('option', { value: m.id, selected: m.id === sc.mapId }, `${m.name} (${MAP_KINDS[m.kind] || ''})`)));
      mapSel.addEventListener('change', () => {
        // „+ Neue Karte anlegen …“: Auswahl bleibt, bis die neue Karte da ist
        if (mapSel.value === NEW) return (mapSel.value = C().mapId || ''), createNew('map', (ids) => ids[0] && setMap(ids[0]));
        setMap(mapSel.value);
      });
      const map = st.maps[sc.mapId];

      // Begegnungen: mehrere je Szene, bei Karten mit Stockwerken je Begegnung das Stockwerk (scene.encounterFloors)
      const encs = sortBy(Object.values(st.encounters || {}), (e) => -(e.createdAt || 0));
      const encIds = sceneEncounterIds(sc);
      const setEncs = (ids, floors) => sync.do(sceneEncountersOps(sid, C(), ids, floors));
      const addEnc = (id) => {
        const cur = C();
        const ids = sceneEncounterIds(cur);
        if (ids.includes(id)) return;
        adopt('encounters', id);
        // Neue Begegnung: auf dem Stockwerk der Einrichtung (sonst Erdgeschoss) – änderbar
        const m = S().maps[cur.mapId];
        const floors = { ...(cur.encounterFloors || {}) };
        if (hasFloors(m)) floors[id] = encounterFloor(m, cur, id);
        setEncs([...ids, id], floors);
      };
      const encFloorSel = (id) => {
        if (!hasFloors(map)) return null;
        const sel = h('select.scene-enc-floor', { title: tr('Stockwerk der Begegnung – wechselst du im Spiel dorthin, bietet die App den Kampf an') }, floorList(map).slice().reverse().map((f) => h('option', { value: String(f), selected: f === encounterFloor(map, sc, id) }, floorLabel(f, upperCount(map), lowerCount(map), tr))));
        sel.addEventListener('change', () => setEncs(sceneEncounterIds(C()), { ...(C().encounterFloors || {}), [id]: Number(sel.value) }));
        return sel;
      };
      const encRows = encIds.map((id) => st.encounters?.[id]).filter(Boolean).map((e) =>
        h(
          'div.row.scene-enc-row',
          h('a.grow', { href: `#creatures/encounter:${e.id}` }, e.name),
          difficultyChip(st, e, sid),
          encFloorSel(e.id),
          h('button.small', { title: tr('Entfernen'), onclick: () => setEncs(sceneEncounterIds(C()).filter((x) => x !== e.id)) }, icon('x')),
        ),
      );
      const addEncSel = pickSelect(tr('+ Begegnung …'), encs.filter((e) => !encIds.includes(e.id)), (e) => e.name, addEnc, 'encounter');

      // Handouts, NSCs, Lore als Listen mit „hinzufügen“ – auch aus Mediathek, Bestiarium und Welt
      const mapAssets = mapImageIds(st); // auch Stockwerkbilder gebauter Karten
      const handouts = (sc.assetIds || []).map((id) => st.assets[id]).filter(Boolean);
      const charIds = characterImageIds(st);
      // (Mehrere neue auf einmal – z.B. Handouts – nacheinander anhängen: C() liest jeweils den neuesten Stand)
      const addTo = (key, id) => !(C()[key] || []).includes(id) && sync.set(P(key), [...(C()[key] || []), id]);
      const addHandout = pickSelect(tr('+ Handout …'), byOrder(st.assets).filter((a) => !mapAssets.has(a.id) && isHandout(st, a, charIds) && !sc.assetIds?.includes(a.id)), (a) => a.name, (id) => (adopt('assets', id), addTo('assetIds', id), linkMaterial(sync, sid, { assetIds: [id] })), 'handout');
      const npcs = (sc.creatureIds || []).map((id) => st.creatures?.[id]).filter(Boolean);
      const addNpc = pickSelect(tr('+ NSC / Kreatur …'), sortBy(Object.values(st.creatures || {}).filter((c) => !sc.creatureIds?.includes(c.id)), (c) => (c.kind === 'npc' ? 'a' : 'b') + c.name), (c) => c.name, (id) => (adopt('creatures', id), addTo('creatureIds', id)), 'creature');
      const lore = (sc.loreIds || []).map((id) => st.lore[id]).filter(Boolean);
      const addLore = pickSelect(tr('+ Lore …'), sortBy(Object.values(st.lore).filter((l) => !sc.loreIds?.includes(l.id)), 'title'), (l) => l.title, (id) => (adopt('lore', id), addTo('loreIds', id)), 'lore');
      const removeFrom = (key, id) => sync.set(P(key), (C()[key] || []).filter((x) => x !== id));
      const chip = (label, key, id, href) => h('span.chip.scene-chip', h('a', { href }, label), h('button.small', { title: tr('Entfernen'), onclick: () => removeFrom(key, id) }, icon('x')));

      return h(
        'div.card.scene',
        { class: `scene-${sc.status}`, dataset: anchor },
        head,
        h(
          'div.scene-body',
          h(
            'div.scene-text',
            h('div.row', h('label.grow', tr('Vorlesetext')), aiTextButton(() => ({ title: tr('Vorlesetext mit KI'), about: about(), current: () => readAloud.value, task: 'readAloud', tasks: ['readAloud', 'expand'], apply: (t, mode) => { const v = mergeText(readAloud.value, t, mode); readAloud.value = v; sync.set(P('readAloud'), v); } }))),
            readAloud,
            h('div.row', h('label.grow', tr('Notizen für dich')), aiTextButton(() => ({ about: about(), current: () => notes.value, tasks: ['expand', 'ideas', 'summary'], apply: (t, mode) => { const v = mergeText(notes.value, t, mode); notes.value = v; sync.set(P('notes'), v); } }))),
            notes,
          ),
          h(
            'div.scene-side',
            h('label', icon('map'), tr(' Karte')),
            mapSel,
            map ? h('div.scene-map', thumb(cid, st.assets[map.assetId], { caption: map.name, onclick: () => go(`maps/${map.id}`) })) : null,
            h('label', icon('swords'), encRows.length > 1 ? tr(' Begegnungen') : tr(' Begegnung')),
            encRows.length ? h('div.scene-enc-list', encRows) : null,
            addEncSel,
            // Begegnung direkt hier anlegen bzw. würfeln – sie gehört danach gleich zur Szene (mit Stockwerk)
            h(
              'div.row.scene-enc-new',
              h('button.small', { type: 'button', title: tr('Neue Begegnung anlegen – sie gehört danach zu dieser Szene'), onclick: () => createNew('encounter', (ids) => ids.forEach(addEnc)) }, icon('plus'), tr(' Neue Begegnung')),
              h('button.small', { type: 'button', title: tr('Zufallsbegegnung aus deinen Kreaturen würfeln – sie gehört danach zu dieser Szene'), onclick: async () => {
                const { openDiceEncounter } = await import('./improvise.js');
                openDiceEncounter(sync, { advId: advOf(), offerFight: false, onCreated: (id) => addEnc(id) });
              } }, icon('d20'), tr(' Würfeln …')),
            ),
            h('label', icon('image'), tr(' Handouts')),
            handouts.length ? h('div.scene-chips', handouts.map((a) => chip(a.name, 'assetIds', a.id, `#assets/${a.id}`))) : null,
            addHandout,
            h('label', icon('user'), tr(' NSCs')),
            npcs.length ? h('div.scene-chips', npcs.map((c) => chip(c.name, 'creatureIds', c.id, `#creatures/${c.id}`))) : null,
            addNpc,
            h('label', icon('book'), tr(' Lore')),
            lore.length ? h('div.scene-chips', lore.map((l) => chip(l.title, 'loreIds', l.id, `#lore/${l.id}`))) : null,
            addLore,
          ),
        ),
        // Einrichtung: was beim Aktivieren im Spiel automatisch geladen wird (Stockwerk, Licht, Tisch, Spieler-Display)
        sceneSetupSection({ sync, cid, sid, sc, advId: advOf(), open: setupOpen.has(sc.id), onToggle: (on) => (on ? setupOpen.add(sc.id) : setupOpen.delete(sc.id)) }),
      );
    };

    // Session-Daten (früher auf der Seite „Material“): Name, Datum, Status, Abenteuer, Löschen – hinter dem Zahnrad im
    // Kopf des Ablaufs. Änderungen gelten sofort (wie überall in der Vorbereitung).
    const openSessionSettings = () => {
      const s = S().sessions[sid];
      if (!s) return;
      const P = (k) => ['sessions', sid, k];
      const name = h('input', { maxlength: 120 });
      const date = h('input', { type: 'date' });
      const status = h('select', Object.entries(statusLabel).map(([v, l]) => h('option', { value: v }, l)));
      const adv = h('select', byOrder(S().adventures).map((a) => h('option', { value: a.id }, a.name)));
      const binds = [
        bindInput(name, () => S().sessions[sid]?.name, (v) => v.trim() && sync.set(P('name'), v)),
        bindInput(date, () => S().sessions[sid]?.date, (v) => sync.set(P('date'), v), { debounceMs: 0, event: 'change' }),
        bindInput(status, () => S().sessions[sid]?.status, (v) => sync.set(P('status'), v), { debounceMs: 0, event: 'change' }),
        bindInput(adv, () => S().sessions[sid]?.adventureId, (v) => sync.set(P('adventureId'), v), { debounceMs: 0, event: 'change' }),
      ];
      // Anderes Abenteuer: Pfad und Seitenleiste folgen
      adv.addEventListener('change', () => setTimeout(() => go(`session/${sid}`), 0));
      binds.forEach((f) => f());
      const field = (label, input) => h('label.session-field', h('span', label), input);
      const dlg = h(
        'dialog.modal.session-settings',
        h('div.row', h('h3.grow', icon('gear'), ' ', tr('Session')), h('button.small', { type: 'button', title: tr('Schließen'), 'aria-label': tr('Schließen'), onclick: () => dlg.close() }, icon('x'))),
        field(tr('Name'), name),
        h('div.grid2', field(tr('Datum'), date), field(tr('Status'), status)),
        field(tr('Abenteuer'), adv),
        h('p.small.muted', tr('Welche Session gerade gespielt wird, wählst du beim Spielen oben – oder mit „Spielen“ hier im Ablauf.')),
        h(
          'div.row.session-settings-foot',
          h('button.danger', {
            type: 'button',
            onclick: async () => {
              const cur = S().sessions[sid];
              if (!cur || !(await confirm2(tr('Session „{name}“ löschen? Ihre Szenen und Notizen gehen verloren.', { name: cur.name }), { ok: tr('Löschen'), danger: true }))) return;
              dlg.close();
              sync.del(['sessions', sid]);
              go('adventure');
            },
          }, icon('trash'), tr(' Session löschen …')),
          h('span.spacer'),
          h('button.primary', { type: 'button', onclick: () => dlg.close() }, tr('Fertig')),
        ),
      );
      dlg.addEventListener('close', () => dlg.remove());
      document.body.append(dlg);
      dlg.showModal();
    };

    // Material der Session (Frage 7): was die Szenen nutzen, dazu das Fach „Ohne Szene“ für Karten, Handouts und Lore,
    // die griffbereit sein sollen, ohne zu einer Szene zu gehören; darunter die Notizen zur Session.
    const materialSection = (st, s) => {
      const m = sessionMaterial(st, s);
      const P = (k) => ['sessions', sid, k];
      const kinds = {
        maps: { icon: 'map', label: tr('Karten'), name: (id) => st.maps[id]?.name, href: (id) => `#maps/${id}`, field: 'mapIds' },
        assets: { icon: 'image', label: tr('Handouts'), name: (id) => st.assets[id]?.name, href: (id) => `#assets/${id}`, field: 'assetIds' },
        lore: { icon: 'book', label: tr('Lore'), name: (id) => st.lore[id]?.title, href: (id) => `#lore/${id}`, field: 'loreIds' },
        creatures: { icon: 'user', label: tr('Kreaturen'), name: (id) => st.creatures?.[id]?.name, href: (id) => `#creatures/${id}` },
        encounters: { icon: 'swords', label: tr('Begegnungen'), name: (id) => st.encounters?.[id]?.name, href: (id) => `#creatures/encounter:${id}` },
      };
      const sceneRows = Object.entries(m.fromScenes)
        .filter(([, list]) => list.length)
        .map(([key, list]) =>
          h(
            'div.mat-row',
            h('span.mat-kind', icon(kinds[key].icon), ` ${kinds[key].label}`),
            h('div.scene-chips', list.map((x) => h('a.chip.mat-chip', { href: kinds[key].href(x.id), title: tr('In Szene {n}', { n: x.scenes.join(', ') }) }, kinds[key].name(x.id), h('span.muted', ` · ${tr('Szene {n}', { n: x.scenes.join(', ') })}`)))),
          ),
        );
      const remove = (key, id) => sync.set(P(kinds[key].field), (S().sessions[sid]?.[kinds[key].field] || []).filter((x) => x !== id));
      const add = (key, coll, id) => {
        adopt(coll, id);
        const cur = S().sessions[sid]?.[kinds[key].field] || [];
        if (!cur.includes(id)) sync.set(P(kinds[key].field), [...cur, id]);
      };
      const mapAssets = mapImageIds(st);
      const charIds = characterImageIds(st);
      const has = (key, id) => (s[kinds[key].field] || []).includes(id);
      const adders = {
        maps: pickSelect(tr('+ Karte …'), byOrder(st.maps).filter((x) => !has('maps', x.id)), (x) => x.name, (id) => add('maps', 'maps', id)),
        assets: pickSelect(tr('+ Handout …'), byOrder(st.assets).filter((a) => !mapAssets.has(a.id) && isHandout(st, a, charIds) && !has('assets', a.id)), (a) => a.name, (id) => add('assets', 'assets', id)),
        lore: pickSelect(tr('+ Lore …'), sortBy(Object.values(st.lore).filter((l) => !has('lore', l.id)), 'title'), (l) => l.title, (id) => add('lore', 'lore', id)),
      };
      const looseRows = ['maps', 'assets', 'lore'].map((key) =>
        h(
          'div.mat-row',
          h('span.mat-kind', icon(kinds[key].icon), ` ${kinds[key].label}`),
          m.loose[key].length ? h('div.scene-chips', m.loose[key].map((id) => h('span.chip.scene-chip', h('a', { href: kinds[key].href(id) }, kinds[key].name(id)), h('button.small.mat-remove', { type: 'button', title: tr('Entfernen'), 'aria-label': tr('Entfernen'), onclick: () => remove(key, id) }, icon('x'))))) : null,
          // Nichts mehr da, was man dazunehmen könnte: kurz sagen statt einer leeren Zeile
          adders[key] || (m.loose[key].length ? null : h('span.small.muted.mat-none', tr('– keine –'))),
        ),
      );
      // Notizen wie früher auf der Seite „Material“: Markdown mit Vorschau, mit Sprachmodell auch der KI-Knopf. Die
      // Vorschau bleibt beim Neuaufbau (Änderungen von anderen Geräten) eingeschaltet.
      const notes = h('textarea', { rows: 8, placeholder: tr('Ablauf, Szenen, Hinweise, NPC-Werte …'), class: notesPreview ? 'hidden' : null });
      const preview = h('div.md.md-preview', { class: notesPreview ? null : 'hidden' });
      const toggle = h('button.small', { type: 'button' });
      const setNotes = (v) => sync.set(P('notes'), v);
      const showPreview = (on) => {
        notesPreview = on;
        notes.classList.toggle('hidden', on);
        preview.classList.toggle('hidden', !on);
        toggle.textContent = on ? tr('Bearbeiten') : tr('Vorschau');
        if (on) preview.innerHTML = markdown(notes.value);
      };
      toggle.addEventListener('click', () => showPreview(!notesPreview));
      refreshers.push(bindInput(notes, () => S().sessions[sid]?.notes, setNotes, { debounceMs: 300 }));
      showPreview(notesPreview);
      const notesAbout = () => `Campaign "${S().name}"${S().description ? ` (${S().description})` : ''}, notes for the session "${S().sessions[sid]?.name || ''}"`;
      const notesBar = h(
        'div.row.end.mat-notes-bar',
        h('span.small.muted.grow', tr('Markdown: # Überschrift, **fett**, *kursiv*, - Liste, > Zitat')),
        aiTextButton(() => ({
          about: notesAbout(),
          current: () => notes.value,
          apply: (text, mode) => {
            const v = mergeText(notes.value, text, mode);
            notes.value = v;
            setNotes(v);
            if (notesPreview) preview.innerHTML = markdown(v);
          },
        })),
        toggle,
      );
      return h(
        'section.card.session-material',
        { dataset: { anchor: 'material' } },
        h('h2.mat-title', icon('note'), ' ', tr('Material der Session')),
        h('p.small.muted', tr('Steht beim Spielen griffbereit (Kartenleiste, Panels) und wird auf den Anzeigen vorgeladen: alles aus den Szenen und was ohne Szene dazugehört.')),
        h('h3.mat-sub', tr('Aus den Szenen')),
        sceneRows.length ? sceneRows : h('p.small.muted', tr('Die Szenen nutzen noch keine Karten, Handouts, Lore, Kreaturen oder Begegnungen.')),
        h('h3.mat-sub', tr('Ohne Szene')),
        h('p.small.muted', tr('Griffbereit, ohne zu einer Szene zu gehören – z.B. eine Weltkarte oder ein Brief, der jederzeit gebraucht werden kann.')),
        looseRows,
        h('div.mat-drop', dropzone(cid, { label: tr('Neue Handouts direkt für diese Session hochladen: '), onUploaded: (created) => sync.set(P('assetIds'), [...(S().sessions[sid]?.assetIds || []), ...created.map((a) => a.id)]) })),
        h('h3.mat-sub', tr('Notizen zur Session')),
        notesBar,
        notes,
        preview,
      );
    };

    const swap = (list, a, b) => {
      const x = list[a];
      const y = list[b];
      sync.do([
        { t: 'set', p: SP(x.id, 'order'), v: y.order ?? b },
        { t: 'set', p: SP(y.id, 'order'), v: x.order ?? a },
      ]);
    };

    const suggest = async (btn) => {
      const wish = await prompt2(tr('Wünsche für die Szenen? (optional, z.B. „Verfolgungsjagd über die Dächer“)'), '', { ok: tr('Entwerfen') });
      if (wish === null) return;
      btn.disabled = true;
      const old = btn.textContent;
      btn.textContent = tr('Die KI plant …');
      try {
        const scenes = await suggestScenes(S(), S().sessions[sid], wish.trim());
        for (const x of scenes) newScene(sync, sid, { title: String(x.title || tr('Neue Szene')).slice(0, 120), notes: String(x.notes || ''), readAloud: String(x.readAloud || '') });
        toast(tr('{n} Szenen vorgeschlagen – passe sie an, ordne Karten und Begegnungen zu.', { n: scenes.length }), 4000);
      } catch (err) {
        toast(err.message, 4000);
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    };

    const render = () => {
      refreshers.length = 0;
      const st = S();
      const s = st.sessions[sid];
      if (!s) return fill(page, h('p.muted', tr('Session nicht gefunden.')));
      const list = scenesOf(s);
      // offen = nie begonnen (nur die wandern weiter); im Spiel begonnene gelten als gespielt
      const { open, played } = sceneCounts(st, sid);
      const begun = list.filter(isOpenScene).length - open;
      const moved = list.filter((x) => x.carriedTo && x.status !== 'done').length;
      const aiBtn = ai.text ? h('button', { title: tr('Szenen von der KI vorschlagen lassen'), onclick: (e) => suggest(e.currentTarget) }, icon('sparkles'), tr(' Szenen vorschlagen')) : null;
      fill(
        page,
        h(
          'div.row.scenes-head',
          h('h1.grow', { style: { margin: 0 } }, s.name),
          h('button.session-gear', { type: 'button', title: tr('Session: Name, Datum, Status, Abenteuer, Löschen'), 'aria-label': tr('Session: Name, Datum, Status, Abenteuer, Löschen'), onclick: openSessionSettings }, icon('gear')),
          open && list.length > open
            ? h('button', {
                title: tr('Abend nicht fertig geworden? Offene Szenen kommen an den Anfang der nächsten Session.'),
                onclick: async () => {
                  const q = tr('{n} offene Szenen in die nächste Session schieben und diese Session als gespielt markieren?', { n: open });
                  if (!(await confirm2(begun ? `${q} ${tr('{n} begonnene Szenen gelten als gespielt und bleiben hier ({played} gespielt insgesamt).', { n: begun, played })}` : q, { ok: tr('Weiterschieben') }))) return;
                  const t = carryOver(sync, sid);
                  if (t) (toast(tr('In „{name}“ übernommen', { name: S().sessions[t]?.name })), go(`session/${t}`));
                },
              }, icon('chevronRight'), tr(' Offene Szenen weiterschieben'))
            : null,
          attendanceButton(sync, sid),
          h('button', { onclick: () => go(`ready/${sid}`) }, icon('check'), tr(' Bereit?')),
          // „Spielen“ ist die Hauptaktion einer vorbereiteten Session (Wunsch des Besitzers), „Bereit?“ prüft vorher
          h('button.primary', { title: tr('Diese Session spielen (wird für alle Geräte die aktive Session)'), onclick: () => play({ sessionId: sid }) }, icon('play'), tr(' Spielen')),
        ),
        h('p.small.muted', list.length ? (moved ? tr('{n} Szenen · {open} offen · {moved} weitergeschoben. Beim Spielen stehen Karte, Handouts, Begegnung und Vorlesetext jeder Szene mit einem Tipp bereit.', { n: list.length, open, moved }) : tr('{n} Szenen · {open} offen. Beim Spielen stehen Karte, Handouts, Begegnung und Vorlesetext jeder Szene mit einem Tipp bereit.', { n: list.length, open })) : tr('Plane den Abend als Folge von Szenen – jede mit Vorlesetext, Karte, Handouts, Begegnung und NSCs. Aus dem Stegreif geht es beim Spielen trotzdem.')),
        list.map((sc, i) => sceneCard(sc, i, list)),
        h('div.row', { style: { marginTop: '10px' } }, h('button.primary', { onclick: () => newScene(sync, sid) }, icon('plus'), tr(' Szene')), aiBtn),
        materialSection(st, s),
      );
    };
    render();
    return {
      el,
      refresh(changed) {
        if (!['sessions', 'maps', 'assets', 'encounters', 'creatures', 'lore', 'party', '*'].some((k) => changed.has(k))) return;
        if (page.contains(document.activeElement) && document.activeElement.matches('textarea, input')) refreshers.forEach((f) => f());
        else render();
      },
    };
  };
}

// --- Bereit? --------------------------------------------------------------------------------------------

export function createReadyView({ sync, cid, go, play }) {
  const S = () => sync.state;
  return function view(sid) {
    const page = h('div.page');
    const el = h('div.scroll', { style: { width: '100%' } }, page);
    const render = () => {
      const st = S();
      const s = st.sessions[sid];
      if (!s) return fill(page, h('p.muted', tr('Session nicht gefunden.')));
      const scenes = scenesOf(s).filter(isOpenScene);
      const party = st.party?.members || [];
      const here = presentMembers(st, sid);
      const checks = []; // [stufe: ok|warn|bad, Text, Hinweis, Aktion]
      checks.push(scenes.length ? ['ok', tr('{n} offene Szenen geplant', { n: scenes.length })] : ['warn', tr('Noch keine offenen Szenen'), tr('Ohne Szenen spielst du frei – das geht, aber du hast weniger parat.'), [tr('Ablauf planen'), () => go(`session/${sid}`)]]);
      // Gruppe heute: wer fehlt, zählt für Schwierigkeit und Kampf nicht (Auswahl über den Knopf daneben)
      const away = party.filter((m) => !here.includes(m));
      if (!party.length) checks.push(['bad', tr('Keine Gruppe eingetragen'), tr('Ohne Gruppe lässt sich die Schwierigkeit nicht berechnen.'), [tr('Gruppe anlegen'), () => go('party')]]);
      else if (!away.length) checks.push(['ok', tr('Gruppe: {n} Charaktere, Stufe {levels}', { n: party.length, levels: [...new Set(party.map((m) => m.level || 1))].join('/') }), '', null, attendanceButton(sync, sid, { label: false })]);
      else checks.push([here.length ? 'ok' : 'warn', tr('Gruppe heute: {n} von {all} Spielern', { n: here.length, all: party.length }), tr('Es fehlen: {names}', { names: away.map((m) => m.name || '?').join(', ') }), null, attendanceButton(sync, sid, { label: false })]);
      // Karten: jede nur einmal melden (mit allen Szenen, die sie nutzen)
      const mapScenes = new Map();
      for (const sc of scenes) if (st.maps[sc.mapId]) mapScenes.set(sc.mapId, [...(mapScenes.get(sc.mapId) || []), sc.title]);
      for (const [mapId, titles] of mapScenes) {
        const map = st.maps[mapId];
        const scene = titles.join('“, „');
        // Ohne Kartenbild (im Kartenbauer nie übernommen) bliebe der Spieltisch schwarz – nicht „bereit“
        if (!map.assetId) checks.push(['bad', tr('„{scene}“: Karte „{map}“ hat noch kein Kartenbild', { scene, map: map.name }), tr('Im Kartenbauer übernehmen – sonst bleibt der Spieltisch mit dieser Karte schwarz.'), map.built ? [tr('Im Kartenbauer übernehmen'), () => go(`builder/${map.id}`)] : [tr('Karte einstellen'), () => go(`maps/${map.id}`)]]);
        else checks.push(gridReady(map) ? ['ok', tr('„{scene}“: Karte „{map}“ bereit', { scene, map: map.name })] : ['warn', tr('„{scene}“: Raster von „{map}“ noch nicht eingestellt', { scene, map: map.name }), tr('Damit Felder auf dem Tisch genau 1 Zoll groß sind.'), [tr('Karte einstellen'), () => go(`maps/${map.id}`)]]);
      }
      for (const sc of scenes) {
        // Begegnung ohne Karte (weder Szene noch Begegnung): im Spiel kommt eine Rückfrage, wohin die Gegner sollen
        const noMap = !st.maps[sc.mapId] && sceneEncounterIds(sc).map((id) => st.encounters?.[id]).filter(Boolean).filter((e) => !st.maps[e.mapId]);
        if (noMap.length) checks.push(['warn', tr('„{scene}“: Begegnung ohne Karte', { scene: sc.title }), tr('Weder die Szene noch „{enc}“ hat eine Karte – im Spiel fragt die App, wohin die Gegner sollen, oder es gibt nur Kampf ohne Tokens.', { enc: noMap.map((e) => e.name).join('“, „') }), [tr('Szene öffnen'), () => go(`session/${sid}/scene-${sc.id}`)]]);
        for (const enc of sceneEncounterIds(sc).map((id) => st.encounters?.[id]).filter(Boolean)) {
          const r = evaluateEncounter(st, enc, sid);
          const d = r.difficulty;
          checks.push(!d ? ['warn', tr('„{scene}“: Begegnung „{enc}“ ohne Gegner oder Gruppe', { scene: sc.title, enc: enc.name }), '', [tr('Öffnen'), () => go(`creatures/encounter:${enc.id}`)]] : [d.key === 'deadly' ? 'warn' : 'ok', tr('„{scene}“: Begegnung „{enc}“ – {diff}', { scene: sc.title, enc: enc.name, diff: d.name }), d.key === 'deadly' ? tr('Tödlich für die Gruppe – Absicht?') : '', d.key === 'deadly' ? [tr('Öffnen'), () => go(`creatures/encounter:${enc.id}`)] : null]);
        }
      }
      const p = sync.presence || {};
      checks.push(p.table > 0 ? ['ok', tr('Spieltisch verbunden')] : ['warn', tr('Spieltisch nicht verbunden'), tr('Kein Spieltisch online.'), [tr('Anzeigen'), () => go('screens')]]);
      checks.push(p.player > 0 ? ['ok', tr('Spieler-Display verbunden')] : ['warn', tr('Spieler-Display nicht verbunden'), tr('Optional – für Handouts und Porträts.'), [tr('Anzeigen'), () => go('screens')]]);
      const bad = checks.filter((c) => c[0] === 'bad').length;
      const warn = checks.filter((c) => c[0] === 'warn').length;
      const iconOf = { ok: 'check', warn: 'eye', bad: 'x' };
      fill(
        page,
        h('h1', { style: { marginTop: 0 } }, tr('Bereit für „{name}“?', { name: s.name })),
        h('div.ready-list', checks.map(([lvl, text, hint, action, extra]) => h('div.ready-item', { class: `ready-${lvl}` }, h('span.ready-icon', icon(iconOf[lvl])), h('div.grow', h('div', text), hint ? h('div.small.muted', hint) : null), extra || null, action ? h('button.small', { onclick: action[1] }, action[0]) : null))),
        h('p.small.muted', bad ? tr('Es fehlt noch etwas Wichtiges.') : warn ? tr('Ein paar Hinweise – spielen kannst du trotzdem.') : tr('Alles bereit. Viel Spaß!')),
        h('button.primary.big-start', { onclick: () => play({ sessionId: sid }) }, icon('play'), tr(' Session starten')),
      );
    };
    render();
    return { el, refresh: (changed) => ['sessions', 'maps', 'encounters', 'party', 'creatures', '*'].some((k) => changed.has(k)) && render() };
  };
}
