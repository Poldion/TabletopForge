// Spielen nach Drehbuch: Szenenleiste über der Karte, Panel „Ablauf“ mit allem zur aktuellen Szene (Karte auf den Tisch,
// Vorlesetext, Begegnung, Handouts, NSCs, Lore, Stichworte) und der Werkzeugkasten für Spontanes, wenn die Spieler
// vom Weg abweichen (Stegreif-Szene, Spontan-NSC, Zufallsbegegnung, Schnellsuche über alles).
import { h, fill, uid, toast, fileUrl, markdown, byOrder, bindInput, prompt2, confirm2, rawHtml } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { scenesOf, isOpenScene, nextPlannedSession } from '../../shared/sessions.js';
import { askEndSession, endSessionOps } from './session-end.js';
import { NEW, NEW_LABELS, newOption, openNew } from './scene-new.js';
import { putOnTable } from './table-view.js';
import { startEncounter, difficultyChip } from './encounter-view.js';
import { groupedOptions, adoptOp } from './scope-ui.js';
import { ai } from './ai.js';

// Diese Module importieren dm-panels bzw. creatures-view – erst bei Bedarf laden (keine Import-Schleifen)
const lazy = {
  creatureAi: () => import('./creature-ai.js'),
  encounterAi: () => import('./encounter-ai.js'),
  creatures: () => import('./creatures-view.js'),
  improvise: () => import('./improvise.js'),
};

const session = (st) => st.sessions?.[st.display?.sessionId] || null;

/** Aktuelle Szene der aktiven Session: die gewählte, sonst die erste offene. */
export function currentScene(st) {
  const s = session(st);
  const list = scenesOf(s);
  return list.find((x) => x.id === s?.currentSceneId) || list.find(isOpenScene) || list[0] || null;
}

const setCurrent = (sync, sceneId) => {
  const s = session(sync.state);
  if (s) sync.set(['sessions', s.id, 'currentSceneId'], sceneId);
};

/** Karte, die gerade auf dem Spieltisch liegt (oder null). */
const tableMapId = (st) => (st.maps?.[st.display?.table?.mapId] ? st.display.table.mapId : null);

/** Op: Karte ins Material der Session (Kartenleiste beim Spielen, Vorladen) – oder null, wenn sie schon dazugehört. */
function sessionMapOp(s, mapId) {
  if (!s || !mapId || (s.mapIds || []).includes(mapId)) return null;
  return { t: 'set', p: ['sessions', s.id, 'mapIds'], v: [...(s.mapIds || []), mapId] };
}

/**
 * Neue Szene hinter der aktuellen (z.B. aus dem Stegreif). Ohne eigene Karte übernimmt sie die Karte, die gerade auf
 * dem Spieltisch liegt – die Spieler sind ja dort.
 */
function insertScene(sync, init) {
  const st = sync.state;
  const s = session(st);
  if (!s) return null;
  const list = scenesOf(s);
  const cur = currentScene(st);
  const i = cur ? list.indexOf(cur) : list.length - 1;
  const a = list[i]?.order ?? 0;
  const b = list[i + 1]?.order ?? a + 2;
  const id = uid();
  const mapId = init && 'mapId' in init ? init.mapId : tableMapId(st);
  const ops = [];
  if (!s.scenes) ops.push({ t: 'set', p: ['sessions', s.id, 'scenes'], v: {} });
  ops.push({ t: 'set', p: ['sessions', s.id, 'scenes', id], v: { id, order: (a + b) / 2, title: tr('Stegreif'), status: 'open', improvised: true, readAloud: '', notes: '', mapId: null, assetIds: [], encounterId: null, creatureIds: [], loreIds: [], ...init, mapId: mapId || null } });
  ops.push({ t: 'set', p: ['sessions', s.id, 'currentSceneId'], v: id });
  ops.push(sessionMapOp(s, mapId));
  sync.do(ops.filter(Boolean));
  return id;
}

// Sammlung zu den Feldern einer Szene
const SCENE_COLL = { mapId: 'maps', assetIds: 'assets', loreIds: 'lore', creatureIds: 'creatures', encounterId: 'encounters' };

/** Element aus einem anderen Abenteuer oder der Mediathek gehört danach auch zum Abenteuer der aktiven Session. */
function adopt(sync, coll, id) {
  const op = coll && adoptOp(sync.state, coll, id, session(sync.state)?.adventureId);
  if (op) sync.do(op);
}

/**
 * Etwas zur aktuellen Szene hinzufügen – gibt es keine, entsteht eine Stegreif-Szene. Hat die Szene schon eine andere
 * Karte bzw. Begegnung, entsteht dahinter eine Stegreif-Szene damit (die Planung der Szene bleibt, wie sie war).
 * Liefert 'scene' (zur aktuellen Szene), 'new' (neue Stegreif-Szene) oder null (keine aktive Session).
 */
export function addToScene(sync, key, id) {
  const st = sync.state;
  const s = session(st);
  if (!s) return null;
  // Aus der ganzen Kampagne gewählt (Schnellsuche): gehört danach auch zum Abenteuer der Session
  adopt(sync, SCENE_COLL[key], id);
  let sc = currentScene(st);
  if (!sc && key === 'mapId') return insertScene(sync, { title: tr('Stegreif: {name}', { name: st.maps[id]?.name || tr('Karte') }), mapId: id }) ? 'new' : null;
  if (!sc) sc = s.scenes?.[insertScene(sync, {})];
  if (!sc) return null;
  if (key === 'mapId') {
    if (sc.mapId === id) return 'scene';
    if (sc.mapId) return insertScene(sync, { title: tr('Stegreif: {name}', { name: st.maps[id]?.name || tr('Karte') }), mapId: id }) ? 'new' : null;
    sync.do([{ t: 'set', p: ['sessions', s.id, 'scenes', sc.id, 'mapId'], v: id }, sessionMapOp(s, id)].filter(Boolean));
    return 'scene';
  }
  if (key === 'encounterId') {
    if (sc.encounterId && sc.encounterId !== id) return insertScene(sync, { title: tr('Stegreif: Begegnung'), encounterId: id }) ? 'new' : null;
    sync.set(['sessions', s.id, 'scenes', sc.id, 'encounterId'], id);
    return 'scene';
  }
  const cur = sc[key] || [];
  if (!cur.includes(id)) sync.set(['sessions', s.id, 'scenes', sc.id, key], [...cur, id]);
  return 'scene';
}

/** Karte der aktuellen Szene zuordnen (aus Kartenleiste und Schnellsuche) – mit kurzer Rückmeldung. */
export function mapToScene(sync, mapId) {
  const r = addToScene(sync, 'mapId', mapId);
  if (r === 'new') toast(tr('Neue Stegreif-Szene mit dieser Karte – die geplante Szene behält ihre Karte.'), 4000);
  else if (r === 'scene') toast(tr('Karte der Szene zugeordnet'));
  else toast(tr('Keine aktive Session – erst eine Session starten.'));
  return r;
}

/** Karte ins Material der aktiven Session (Kartenleiste „Karten der Session“). */
export function mapToSession(sync, mapId) {
  const s = session(sync.state);
  if (!s) return toast(tr('Keine aktive Session – erst eine Session starten.'));
  adopt(sync, 'maps', mapId);
  const op = sessionMapOp(s, mapId);
  if (op) sync.do(op);
  toast(tr('Zur Session „{name}“ hinzugefügt', { name: s.name }));
}

/**
 * Hinweis „Keine aktive Session“ mit Angebot: die nächste geplante Session starten (bzw. eine anlegen lassen).
 * ctx.setSession setzt sie aktiv (dm.js), ctx.adventure() ist das Abenteuer, an dem gerade gearbeitet wird.
 */
function startOffer(ctx) {
  const { sync, setSession, showPanel, go } = ctx;
  const st = sync.state;
  const next = nextPlannedSession(st, ctx.adventure?.());
  if (!next) {
    return [
      h('span.small.muted', tr('Keine aktive Session und keine geplante.')),
      h('button.small', { onclick: () => go('adventure'), title: tr('Im Abenteuer eine Session anlegen') }, icon('calendar'), tr(' Session planen')),
    ];
  }
  const adv = st.adventures?.[next.adventureId]?.name;
  return [
    h('span.small.muted', tr('Keine aktive Session.')),
    h(
      'button.small.primary.start-offer',
      { title: [tr('„{name}“ starten', { name: next.name }), adv && tr('Abenteuer „{name}“', { name: adv })].filter(Boolean).join(' · '), onclick: () => (setSession(next.id), showPanel?.('scene')) },
      icon('play'),
      h('span.start-offer-label', tr(' „{name}“ starten', { name: next.name })),
    ),
  ];
}

// --- Werkzeugkasten für Spontanes ------------------------------------------------------------------------

/** Menüeinträge „Stegreif“ (für Szenenleiste und Panel). */
export function improviseActions(ctx) {
  const { sync, showCreature, showPanel } = ctx;
  return [
    [icon('plus'), tr(' Stegreif-Szene'), tr('Die Spieler gehen eigene Wege: neue Szene hinter der aktuellen, mit der Karte vom Spieltisch – Notizen landen in der Nachbereitung'), async () => {
      const title = await prompt2(tr('Worum geht es?'), tr('Stegreif'), { ok: tr('Anlegen') });
      if (title === null) return;
      if (!session(sync.state)) return toast(tr('Keine aktive Session – erst eine Session starten.'));
      insertScene(sync, { title: title || tr('Stegreif') });
      showPanel('scene');
    }],
    // Generator-Dialog des Kartenbauers → Karte entsteht → neue Stegreif-Szene → auf den Spieltisch (improvise.js)
    [icon('map'), tr(' Karte erzeugen'), tr('Art und Eckdaten wählen – die Karte entsteht, kommt als Stegreif-Szene dazu und liegt sofort auf dem Spieltisch'), async () => {
      const { generateMapToTable } = await lazy.improvise();
      generateMapToTable(ctx, (mapId, title) => !!session(sync.state) && !!insertScene(sync, { title, mapId }));
    }],
    ai.text && [icon('sparkles'), tr(' Stegreif-NSC (KI)'), tr('Aus einem Satz: Werte, Hintergrund und Token'), async () => {
      const { openAiCreator } = await lazy.creatureAi();
      openAiCreator(sync, { mode: 'npc', onCreated: (id) => (addToScene(sync, 'creatureIds', id), showCreature(id)) });
    }],
    [icon('d20'), tr(' Stegreif-NSC (würfeln)'), tr('Sofort ein NSC mit Namen, Persönlichkeit und Werten'), async () => {
      const { quickNpc } = await lazy.creatures();
      const id = await quickNpc(sync);
      if (id) (addToScene(sync, 'creatureIds', id), showCreature(id));
    }],
    // Zwei Wege wie beim Stegreif-NSC: mit KI (Ort frei beschreiben) und gewürfelt ohne KI und ohne Internet
    ai.text && [icon('swords'), tr(' Zufallsbegegnung (KI)'), tr('Passend zu Ort und Stufe der Gruppe'), async () => {
      const { openRandomEncounter } = await lazy.encounterAi();
      openRandomEncounter(sync, (encId) => (addToScene(sync, 'encounterId', encId), showPanel('scene')));
    }],
    [icon('d20'), tr(' Zufallsbegegnung (würfeln)'), tr('Ohne KI: Gegner aus deinen Kreaturen nach Gelände, Gruppenstufe und Schwierigkeit'), async () => {
      const { openDiceEncounter } = await lazy.improvise();
      openDiceEncounter(sync, {
        advId: session(sync.state)?.adventureId || ctx.adventure?.() || null,
        onCreated: (encId, { fight }) => {
          const r = addToScene(sync, 'encounterId', encId);
          if (!r) toast(tr('Keine aktive Session – die Begegnung liegt unter Kreaturen.'), 3500);
          else showPanel('scene');
          const enc = sync.state.encounters?.[encId];
          if (fight && enc) startEncounter(sync, enc);
        },
      });
    }],
    ctx.openSearch && [icon('search'), tr(' Schnellsuche'), tr('Karte, Szene, Handout, Lore, Kreatur oder Einstellung finden (Strg+K)'), () => openQuickFind(ctx)],
  ].filter(Boolean);
}

/**
 * Aktionen eines Treffers der Suche beim Spielen (search.js, Strg+K bzw. Lupe) – wie in der früheren Schnellsuche:
 * Karte öffnen, auf den Tisch, zur Szene; Handout bzw. Lore den Spielern zeigen; Werte einer Kreatur; Begegnung
 * verdeckt setzen & Kampf. Neu: eine Szene der aktiven Session aufrufen, eine Session spielen; was nicht zum Spiel
 * gehört, öffnet die Vorbereitung. hit: Treffer aus findContent ({ kind, item, sessionId }).
 */
export function playActions(ctx, hit) {
  const { sync, cid, openMap, showCreature, showPanel, go, setSession } = ctx;
  const x = hit.item;
  const player = (patch) => (sync.merge(['display', 'player'], patch), toast(tr('Auf dem Spieler-Display')));
  // Zur Szene (Dialog bleibt offen, man kann weiter suchen)
  const toScene = (key) => ({
    label: tr('Zur Szene'),
    keep: true,
    run: () => toast(addToScene(sync, key, x.id) ? tr('Zur Szene hinzugefügt') : tr('Keine aktive Session – erst eine Session starten.')),
  });
  const prep = (route) => ({ label: tr('Öffnen'), title: tr('In der Vorbereitung öffnen'), run: () => go(route) });
  switch (hit.kind) {
    case 'map':
      return [
        { label: tr('Öffnen'), run: () => openMap(x.id) },
        { label: tr('Auf den Tisch'), run: () => (openMap(x.id), putOnTable(sync, x.id, { blackout: false })) },
        { label: tr('Zur Szene'), run: () => (mapToScene(sync, x.id), showPanel('scene')) },
      ];
    case 'handout':
      return [
        x.kind === 'image'
          ? { label: tr('Spielern zeigen'), keep: true, run: () => player({ mode: 'image', assetId: x.id, caption: x.name }) }
          : { label: tr('Öffnen'), keep: true, run: () => window.open(fileUrl(cid, x), '_blank') },
        toScene('assetIds'),
      ];
    case 'lore':
      return [{ label: tr('Spielern zeigen'), keep: true, run: () => player({ mode: 'lore', loreId: x.id }) }, toScene('loreIds')];
    case 'creature':
      return [{ label: tr('Werte'), run: () => showCreature(x.id) }, toScene('creatureIds')];
    case 'encounter':
      return [
        { label: tr('Verdeckt setzen & Kampf'), run: () => startEncounter(sync, x) },
        { label: tr('Zur Szene'), run: () => (addToScene(sync, 'encounterId', x.id), showPanel('scene')) },
      ];
    case 'scene':
      // Szene der laufenden Session: dorthin springen (wie ein Tipp in der Szenenleiste); sonst in der Vorbereitung
      return sync.state.display?.sessionId === hit.sessionId
        ? [{ label: tr('Aufrufen'), title: tr('Als aktuelle Szene zeigen'), run: () => (setCurrent(sync, x.id), showPanel('scene')) }]
        : [prep(`session/${hit.sessionId}/scene-${x.id}`)];
    case 'session':
      return [
        sync.state.display?.sessionId === x.id ? null : { label: tr('Spielen'), title: tr('Als aktive Session setzen (für alle Geräte)'), run: () => (setSession(x.id), showPanel('scene')) },
        prep(`session/${x.id}`),
      ].filter(Boolean);
    default:
      return [];
  }
}

/** Stegreif › „Schnellsuche“: die Suche der Kopfzeile (Strg+K) öffnen. */
export function openQuickFind(ctx) {
  return ctx.openSearch?.();
}

/**
 * „Session beenden“: ein Dialog mit Häkchen (session-end.js) – offene Szenen weiterschieben, Anzeigen pausieren, Kampf
 * beenden, nächste Session aktiv setzen –, dann zur Nachbereitung. Ohne Häkchen bei der nächsten Session ist danach
 * keine Session aktiv: „Spielen“ bietet die nächste geplante an, und Notizen des nächsten Abends landen nicht mehr in ihr.
 */
export async function endSession(ctx) {
  const { sync, go } = ctx;
  const s = session(sync.state);
  if (!s) return;
  const choice = await askEndSession(sync.state, s.id);
  // Dialog abgebrochen – oder inzwischen hat ein anderes Gerät die Session gewechselt bzw. beendet
  if (!choice || !sync.state.sessions[s.id]) return;
  const r = endSessionOps(sync.state, s.id, choice, { newId: uid });
  sync.do(r.ops);
  if (r.next) toast(tr('Aktive Session jetzt: „{name}“', { name: sync.state.sessions[r.next]?.name || '' }), 3500);
  go(`wrapup/${s.id}`);
}

// --- Szenenleiste über der Karte ----------------------------------------------------------------------------

export function sceneBar(ctx) {
  const { sync, go, showPanel, menuButton } = ctx;
  const el = h('div.scenebar');
  let sig = '';
  const render = () => {
    const st = sync.state;
    const s = session(st);
    const list = scenesOf(s);
    const cur = currentScene(st);
    const offer = s ? null : nextPlannedSession(st, ctx.adventure?.());
    const next = JSON.stringify([s?.id, cur?.id, list.map((x) => [x.id, x.title, x.status, !!x.carriedTo]), offer && [offer.id, offer.name]]);
    if (next === sig) return;
    sig = next;
    // Beschriftungen in span.sb-label: am Handy nur Symbole, damit die Szenen in derselben Zeile Platz haben
    // Ein Eintrag schließt das Menü (der Klick-Hörer am document schließt offene Menüs) – sonst bliebe es nach dem Dialog
    // über der Karte stehen, am Handy besonders störend
    const tools = menuButton('improvise', [icon('sparkles'), h('span.sb-label', tr(' Stegreif'))], () => improviseActions(ctx).map(([ic, label, title, fn]) => h('button.small', { title, onclick: () => (document.dispatchEvent(new Event('click')), fn()) }, ic, label)), { title: tr('Wenn die Spieler vom Weg abweichen'), 'aria-label': tr('Stegreif') });
    if (!s) return fill(el, h('div.row.grow.scenebar-offer', startOffer(ctx)), tools);
    fill(
      el,
      h('span.strip-label', icon('calendar'), ` ${s.name}`),
      list.length
        ? h(
            'div.scenebar-list',
            list.map((x, i) =>
              h(
                'button.scenebar-item',
                { class: [x.id === cur?.id && 'current', (x.status === 'done' || x.carriedTo) && 'done', x.improvised && 'improvised'].filter(Boolean).join(' '), title: x.carriedTo && x.status !== 'done' ? tr('{title} – in die nächste Session weitergeschoben', { title: x.title }) : x.title, onclick: () => (setCurrent(sync, x.id), showPanel('scene')) },
                h('span.n', x.status === 'done' ? '✓' : x.carriedTo ? '→' : String(i + 1)),
                h('span.name', x.title),
              ),
            ),
          )
        : h('span.small.muted.grow', tr('Keine Szenen geplant – aus dem Stegreif geht immer.'), ' ', h('button.small', { onclick: () => go(`session/${s.id}`) }, tr('Ablauf planen'))),
      tools,
      h('button.small', { title: tr('Session beenden und nachbereiten'), 'aria-label': tr('Beenden'), onclick: () => endSession(ctx) }, icon('check'), h('span.sb-label', tr(' Beenden'))),
    );
    // Die aktuelle Szene in den sichtbaren Bereich der Leiste holen (wie die offene Karte in der Kartenleiste) – am Handy
    // stünde eine Stegreif-Szene hinter der aktuellen sonst außer Sicht
    requestAnimationFrame(() => {
      const strip = el.querySelector('.scenebar-list');
      const item = strip?.querySelector('.scenebar-item.current');
      if (!item) return;
      const box = strip.getBoundingClientRect();
      const r = item.getBoundingClientRect();
      if (!box.width) return;
      if (r.left < box.left || r.right > box.right) strip.scrollLeft += r.left - box.left - Math.max(8, (box.width - r.width) / 2);
    });
  };
  render();
  return { el, render };
}

// --- Panel „Ablauf“ -------------------------------------------------------------------------------------------

export function scenePanel(ctx) {
  const { sync, cid, openMap, showCreature, go } = ctx;
  const S = () => sync.state;
  const el = h('div.scene-panel');
  let refreshNotes = null;
  let sig = '';
  let pickMapFor = null; // Szene, bei der die Auswahl „Karte der Szene ändern“ aufgeklappt ist

  const render = () => {
    const st = S();
    const s = session(st);
    const sc = currentScene(st);
    const list = scenesOf(s);
    const d = st.display;
    const offer = s ? null : nextPlannedSession(st, ctx.adventure?.());
    const mapSig = sc ? Object.values(st.maps).map((m) => [m.id, m.name, m.adventureIds]) : null;
    const next = JSON.stringify([s?.id, sc, list.map((x) => [x.id, x.status]), d.player, d.table.mapId, d.table.blackout, offer && [offer.id, offer.name], mapSig, s?.mapIds, pickMapFor]);
    if (next === sig) return refreshNotes?.();
    sig = next;
    refreshNotes = null;
    // Ohne aktive Session: ein Satz und der Knopf, die nächste geplante zu starten (bzw. eine zu planen)
    if (!s) return fill(el, h('div.row.scene-start-offer', { style: { gap: '8px', flexWrap: 'wrap' } }, startOffer(ctx)));
    if (!sc) return fill(el, h('p.muted', tr('Diese Session hat noch keine Szenen.')), h('button', { onclick: () => go(`session/${s.id}`) }, icon('calendar'), tr(' Ablauf planen')), h('div.row', { style: { flexWrap: 'wrap', gap: '6px', marginTop: '10px' } }, improviseActions(ctx).map(([ic, label, title, fn]) => h('button.small', { title, onclick: fn }, ic, label))));
    const i = list.indexOf(sc);
    const P = (...k) => ['sessions', s.id, 'scenes', sc.id, ...k];
    const map = st.maps[sc.mapId];
    const enc = st.encounters?.[sc.encounterId];
    const onTable = map && d.table.mapId === map.id && !d.table.blackout;
    const textLive = d.player.mode === 'text' && d.player.sceneId === sc.id;

    // Karte der Szene wählen: Karten der Session, dann des Abenteuers, darunter „Aus der Kampagne“
    function sceneMapSelect(st, s, sc) {
      const inSession = new Set(s.mapIds || []);
      const maps = byOrder(st.maps);
      const sel = h(
        'select.scene-map-pick',
        { title: tr('Karte für diese Szene – sie kommt auch in die Kartenleiste der Session') },
        h('option', { value: '' }, sc.mapId ? tr('– keine Karte –') : tr('Karte für diese Szene wählen …')),
        newOption('map'),
        maps.some((m) => inSession.has(m.id)) ? h('optgroup', { label: tr('Karten der Session') }, maps.filter((m) => inSession.has(m.id)).map((m) => h('option', { value: m.id, selected: m.id === sc.mapId }, m.name))) : null,
        groupedOptions(maps.filter((m) => !inSession.has(m.id)), s.adventureId && st.adventures[s.adventureId] ? s.adventureId : null, (m) => h('option', { value: m.id, selected: m.id === sc.mapId }, m.name)),
      );
      sel.addEventListener('change', () => {
        // „+ Neue Karte anlegen …“: Dialog – die neue Karte wird Karte dieser Szene und geht auf (wie eine gewählte)
        if (sel.value === NEW) {
          sel.value = sc.mapId || '';
          return createNew('map');
        }
        const id = sel.value || null;
        pickMapFor = null;
        const ops = [{ t: 'set', p: ['sessions', s.id, 'scenes', sc.id, 'mapId'], v: id }, sessionMapOp(S().sessions[s.id], id), id && adoptOp(S(), 'maps', id, s.adventureId)];
        sync.do(ops.filter(Boolean));
        if (id) openMap(id);
      });
      return h('div', { style: { margin: '0 0 8px' } }, sel);
    }

    // „+ Neu …“ (scene-new.js): anlegen und gleich dieser Szene zuordnen – man bleibt im Spiel. asSceneMap: aus der
    // Kartenauswahl der Szene (ersetzt deren Karte wie eine gewählte); sonst wie die Schnellsuche „Zur Szene“
    function createNew(kind, asSceneMap = kind === 'map') {
      const KEY = { creature: 'creatureIds', encounter: 'encounterId', handout: 'assetIds', lore: 'loreIds' };
      openNew(kind, {
        sync,
        cid,
        go,
        advId: s.adventureId,
        back: { route: 'play', label: tr('Zurück zum Spiel') },
        onCreated: (ids) => {
          if (kind === 'map') {
            const id = ids[0];
            if (!id) return;
            if (asSceneMap && S().sessions[s.id]?.scenes?.[sc.id]) sync.do([{ t: 'set', p: ['sessions', s.id, 'scenes', sc.id, 'mapId'], v: id }, sessionMapOp(S().sessions[s.id], id)].filter(Boolean));
            else mapToScene(sync, id);
            pickMapFor = null;
            if (S().maps[id]?.assetId) openMap(id);
            return;
          }
          for (const id of ids) addToScene(sync, KEY[kind], id);
        },
      });
    }
    const newPick = h(
      'select.scene-new-pick',
      { title: tr('Etwas Neues anlegen und gleich dieser Szene zuordnen'), 'aria-label': tr('+ Neu für diese Szene …') },
      h('option', { value: '' }, tr('+ Neu für diese Szene …')),
      ['encounter', 'creature', 'handout', 'lore', 'map'].map((k) => h('option', { value: k }, NEW_LABELS[k]())),
    );
    newPick.addEventListener('change', () => {
      const k = newPick.value;
      newPick.value = '';
      if (k) createNew(k, false);
    });

    // Szene beginnen: Karte öffnen und auf den Tisch legen. Eine Karte ohne Kartenbild (im Kartenbauer nicht
    // übernommen) käme schwarz auf den Tisch – dann stattdessen den Kartenbauer anbieten.
    // Das erste Handout der Szene kommt dabei gleich aufs Spieler-Display (auch bei Szenen ohne Karte).
    const firstHandout = (sc.assetIds || []).map((id) => st.assets[id]).find(Boolean);
    const begin = async () => {
      setCurrent(sync, sc.id);
      if (firstHandout) sync.merge(['display', 'player'], { mode: 'image', assetId: firstHandout.id, caption: firstHandout.name });
      if (!map) return;
      if (!map.assetId) {
        const ok = await confirm2(tr('Die Karte „{name}“ hat noch kein Kartenbild – auf dem Spieltisch bliebe es schwarz. Im Kartenbauer öffnen und übernehmen?', { name: map.name }), { ok: tr('Im Kartenbauer öffnen'), cancel: tr('Abbrechen') });
        if (!ok) return;
        if (!map.built) return go(`maps/${map.id}`);
        const { setBuilderReturn } = await import('./mb-templates.js');
        setBuilderReturn(map.id, { route: 'play', label: tr('Zurück zum Spiel') });
        return go(`builder/${map.id}`);
      }
      openMap(map.id);
      putOnTable(sync, map.id, { blackout: false });
    };
    const notes = h('textarea', { rows: 3, placeholder: tr('Was ist passiert? Stichworte für die Nachbereitung …') });
    refreshNotes = bindInput(notes, () => S().sessions[s.id]?.scenes?.[sc.id]?.playNotes, (v) => sync.set(P('playNotes'), v), { debounceMs: 400 });
    const chips = (ids, coll, label, onTap) => {
      const items = (ids || []).map((id) => st[coll]?.[id]).filter(Boolean);
      return items.length ? h('div.scene-chips', items.map((x) => h('button.small', { onclick: () => onTap(x) }, label(x)))) : null;
    };

    fill(
      el,
      h(
        'div.row',
        h('button.small', { title: tr('Vorherige Szene'), disabled: i <= 0, onclick: () => setCurrent(sync, list[i - 1].id) }, icon('chevronLeft')),
        h('h3.grow', { style: { margin: 0 } }, h('span.muted', `${i + 1}. `), sc.title, sc.improvised ? h('span.chip', { style: { marginLeft: '6px' } }, tr('Stegreif')) : null),
        h('button.small', { title: tr('Nächste Szene'), disabled: i >= list.length - 1, onclick: () => setCurrent(sync, list[i + 1].id) }, icon('chevronRight')),
      ),
      // Schon in eine spätere Session weitergeschoben: dort geht es weiter (Notizen hier gehören zum damaligen Abend)
      sc.carriedTo && st.sessions[sc.carriedTo]
        ? h(
            'div.notice.scene-carried',
            icon('chevronRight'),
            h(
              'div',
              tr('Diese Szene geht in „{name}“ weiter. Notizen hier gehören zum Abend dieser Session.', { name: st.sessions[sc.carriedTo].name }),
              ' ',
              st.sessions[sc.carriedTo].scenes?.[sc.id] && ctx.setSession
                ? h('button.small', { onclick: () => (sync.set(['sessions', sc.carriedTo, 'currentSceneId'], sc.id), ctx.setSession(sc.carriedTo)) }, icon('play'), tr(' Dort weiterspielen'))
                : null,
            ),
          )
        : null,
      h(
        'div.row',
        { style: { flexWrap: 'wrap', gap: '6px', margin: '8px 0' } },
        map ? h('button', { class: onTable ? 'active' : 'primary', title: firstHandout ? tr('Karte der Szene öffnen, auf den Tisch legen und das erste Handout den Spielern zeigen') : tr('Karte der Szene öffnen und auf den Tisch legen'), onclick: begin }, icon('play'), onTable ? tr(' Läuft auf dem Tisch') : tr(' Szene beginnen')) : null,
        !map && firstHandout ? h('button.primary', { title: tr('Das erste Handout der Szene den Spielern zeigen'), onclick: begin }, icon('play'), tr(' Szene beginnen')) : null,
        map ? h('button.small', { onclick: () => openMap(map.id) }, icon('map'), ` ${map.name}`) : null,
        map ? h('button.small.icon-only', { class: pickMapFor === sc.id ? 'active' : '', title: tr('Karte der Szene ändern'), onclick: () => ((pickMapFor = pickMapFor === sc.id ? null : sc.id), render()) }, icon('edit')) : null,
      ),
      !map || pickMapFor === sc.id ? sceneMapSelect(st, s, sc) : null,
      sc.readAloud
        ? h(
            'div.scene-readaloud',
            h('div.row', h('b.grow', icon('book'), tr(' Vorlesen')), h('button.small', { class: textLive ? 'active' : '', title: tr('Text auf dem Spieler-Display zeigen'), onclick: () => sync.merge(['display', 'player'], textLive ? { mode: 'blank', sceneId: null } : { mode: 'text', text: sc.readAloud, caption: sc.title, sceneId: sc.id }) }, icon('image'), textLive ? tr(' Ausblenden') : tr(' Spielern zeigen'))),
            h('div.md', { innerHTML: rawHtml(markdown(sc.readAloud)) }),
          )
        : null,
      sc.notes ? h('details.scene-dmnotes', { open: true }, h('summary', tr('Notizen für dich')), h('div.md.small', { innerHTML: rawHtml(markdown(sc.notes)) })) : null,
      enc
        ? h(
            'div.scene-enc',
            h('div.row', h('b.grow', icon('swords'), ` ${enc.name}`), difficultyChip(st, enc)),
            h('div.row', { style: { gap: '6px', marginTop: '6px' } }, h('button.primary', { title: tr('Gegner verdeckt auf die Tischkarte setzen und mit der Gruppe in den Kampf'), onclick: () => (map && d.table.mapId !== map.id && begin(), startEncounter(sync, enc)) }, icon('swords'), tr(' Verdeckt setzen & Kampf')), h('button.small', { onclick: () => startEncounter(sync, enc, { onlyCombat: true }) }, tr('Nur Kampf'))),
          )
        : null,
      sc.assetIds?.length
        ? h('div', h('div.section-title', icon('image'), tr(' Handouts')), h('div.thumbs', (sc.assetIds || []).map((id) => st.assets[id]).filter(Boolean).map((a) => {
            const live = d.player.mode === 'image' && d.player.assetId === a.id;
            return h('div.thumb', { class: live ? 'live' : '', title: live ? tr('Erneut tippen zum Ausblenden') : tr('Auf dem Spieler-Display zeigen'), onclick: () => (a.kind !== 'image' ? window.open(fileUrl(cid, a), '_blank') : sync.merge(['display', 'player'], live ? { mode: 'blank' } : { mode: 'image', assetId: a.id, caption: a.name })) }, a.kind === 'image' ? h('img', { src: fileUrl(cid, a), loading: 'lazy' }) : icon('file', { size: 30 }), live ? h('span.badge', { style: { background: 'var(--ok)' } }, 'LIVE') : null, h('div.cap', a.name));
          })))
        : null,
      sc.creatureIds?.length ? h('div', h('div.section-title', icon('user'), tr(' Kreaturen')), chips(sc.creatureIds, 'creatures', (c) => c.name, (c) => showCreature(c.id))) : null,
      sc.loreIds?.length ? h('div', h('div.section-title', icon('book'), tr(' Lore')), chips(sc.loreIds, 'lore', (l) => l.title, (l) => sync.merge(['display', 'player'], { mode: 'lore', loreId: l.id }))) : null,
      h('div.scene-new-row', newPick),
      h('div.section-title', icon('note'), tr(' Was ist passiert?')),
      notes,
      h(
        'div.row',
        { style: { marginTop: '10px', gap: '6px', flexWrap: 'wrap' } },
        h('button', { class: sc.status === 'done' ? 'active' : '', onclick: () => sync.set(P('status'), sc.status === 'done' ? 'open' : 'done') }, icon('check'), sc.status === 'done' ? tr(' Erledigt') : tr(' Als erledigt')),
        i < list.length - 1 ? h('button.primary', { onclick: () => sync.do([{ t: 'set', p: P('status'), v: 'done' }, { t: 'set', p: ['sessions', s.id, 'currentSceneId'], v: list[i + 1].id }]) }, tr('Erledigt & weiter '), icon('chevronRight')) : null,
      ),
      h('div.section-title', icon('sparkles'), tr(' Stegreif')),
      h('div.row', { style: { flexWrap: 'wrap', gap: '6px' } }, improviseActions(ctx).map(([ic, label, title, fn]) => h('button.small', { title, onclick: fn }, ic, label))),
    );
  };
  render();
  return { el, refresh: (changed) => ['sessions', 'display', 'maps', 'assets', 'lore', 'creatures', 'encounters', 'party', '*'].some((k) => changed.has(k)) && render() };
}
