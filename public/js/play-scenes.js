// Spielen nach Drehbuch: Szenenleiste über der Karte, Panel „Ablauf“ mit allem zur aktuellen Szene (Karte auf den Tisch,
// Vorlesetext, Begegnung, Handouts, NSCs, Lore, Stichworte) und der Werkzeugkasten für Spontanes, wenn die Spieler
// vom Weg abweichen (Stegreif-Szene, Spontan-NSC, Zufallsbegegnung, Schnellsuche über alles).
import { h, fill, uid, toast, fileUrl, markdown, byOrder, bindInput, prompt2, confirm2, choose2, rawHtml } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { scenesOf, isOpenScene, nextPlannedSession, sceneEncounterIds, sceneEncountersOps, wasPlayed, sceneStatusOps } from '../../shared/sessions.js';
import { askEndSession, endSessionOps } from './session-end.js';
import { NEW, NEW_LABELS, newOption, openNew } from './scene-new.js';
import { putOnTable } from './table-view.js';
import { startEncounter, difficultyChip } from './encounter-view.js';
import { groupedOptions, adoptOp } from './scope-ui.js';
import { ai } from './ai.js';
import { activateSceneOps, sceneEncounters, oneAtATime } from './scene-setup.js';
import { combatOnSwitch, clearCombatOps, fleeOps, combatState, fightNeedsBegin, fightMapChoice } from './scene-combat.js';
import { floorHooks, hasFloors, shownFloor, floorLabel, upperCount, lowerCount } from './floors.js';
import { attendanceButton } from './attendance-ui.js';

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

/**
 * Haken für Erweiterungen: beforeSceneSwitch({ sync, sessionId, fromSceneId, toSceneId }) läuft vor jedem Szenenwechsel
 * im Spiel (async). Liefert er false, bleibt alles, wie es ist (z.B. Rückfrage bei laufendem Kampf abgelehnt).
 */
export const sceneHooks = { beforeSceneSwitch: null };

// Kampf gehört zur Szene (scene-combat.js): Beim Wechsel endet ein laufender Kampf nach Rückfrage als Flucht, ein schon
// beendeter wird still geleert – in die neue Szene wird nichts mitgenommen. Nein bricht den Wechsel ab.
sceneHooks.beforeSceneSwitch = async ({ sync, toSceneId }) => {
  const what = combatOnSwitch(sync.state, toSceneId);
  if (what === 'clear') sync.do(clearCombatOps(sync.state));
  if (what !== 'ask') return true;
  const ok = await confirm2(tr('Es läuft ein Kampf. Szene wechseln und den Kampf als Flucht beenden?'), { ok: tr('Flucht – Szene wechseln'), cancel: tr('Im Kampf bleiben') });
  if (!ok) return false;
  // Nach der Rückfrage frisch prüfen (ein anderes Gerät kann den Kampf inzwischen beendet haben)
  const now = combatOnSwitch(sync.state, toSceneId);
  if (now === 'ask') {
    sync.do(fleeOps(sync.state));
    toast(tr('Kampf als Flucht beendet – die Gegner bleiben auf der Karte.'), 3500);
  } else if (now === 'clear') sync.do(clearCombatOps(sync.state));
  return true;
};

/**
 * Begegnung der Szene starten: Gegner auf ihr Stockwerk, der Kampf gehört zu dieser Szene. Das Stockwerk gilt nur für
 * die Karte der Szene – landen die Gegner auf einer anderen (eigene Karte der Begegnung, andere Tischkarte), bleibt es
 * bei dem, was dort gezeigt wird.
 */
function startSceneEncounter(sync, sessionId, sc, enc, opts = {}) {
  const st = sync.state;
  const x = sceneEncounters(st, sc).find((e) => e.id === enc.id);
  const target = enc.mapId && st.maps?.[enc.mapId] ? enc.mapId : opts.mapId || st.display?.table?.mapId;
  const floor = target && target === sc.mapId ? (x?.floor ?? null) : null;
  return startEncounter(sync, enc, { ...opts, floor, scene: { sessionId, sceneId: sc.id } });
}

// Stockwerk gewechselt (Stockwerk-Schalter der Karte): liegt dort eine vorbereitete Begegnung der aktuellen Szene,
// unaufdringlich anbieten – nie selbst starten.
let lastOffer = null;
floorHooks.onSwitch = ({ mapId, floor }) => {
  const sync = offerCtx.sync;
  if (!sync) return;
  const st = sync.state;
  const s = session(st);
  const sc = s && currentScene(st);
  const map = st.maps?.[mapId];
  // Nur, wenn die Karte der Szene auch auf dem Tisch liegt – sonst sind die Spieler nicht dort
  if (!sc || sc.mapId !== mapId || st.display?.table?.mapId !== mapId || !hasFloors(map) || combatState(st) === 'running') return;
  const encs = sceneEncounters(st, sc)
    .filter((x) => x.floor === floor)
    .map((x) => st.encounters[x.id])
    .filter((e) => !e.mapId || e.mapId === mapId || !st.maps?.[e.mapId]); // Begegnungen mit eigener anderer Karte nicht
  lastOffer?.remove();
  if (!encs.length) return;
  const where = floorLabel(floor, upperCount(map), lowerCount(map), tr);
  const box = h(
    'div.toast.toast-offer',
    h('span', icon('swords'), ' ', encs.length === 1 ? tr('{floor}: Begegnung „{name}“ vorbereitet', { floor: where, name: encs[0].name }) : tr('{floor}: {n} Begegnungen vorbereitet', { floor: where, n: encs.length })),
    encs.map((enc) => h('button.small.primary', { onclick: () => (box.remove(), startSceneEncounter(sync, s.id, sc, enc)) }, encs.length === 1 ? tr('Kampf starten') : tr('„{name}“ starten', { name: enc.name }))),
    h('button.small.icon-only', { title: tr('Schließen'), 'aria-label': tr('Schließen'), onclick: () => box.remove() }, icon('x')),
  );
  lastOffer = box;
  let root = document.getElementById('toasts');
  if (!root) document.body.append((root = h('div', { id: 'toasts' })));
  root.append(box);
  setTimeout(() => box.remove(), 12000);
};
// sync für den Haken (setzt das Szenen-Panel)
const offerCtx = { sync: null };

/**
 * Szene im Spiel aktivieren: aktuelle Szene setzen und ihre Einrichtung anwenden – Karte mit Stockwerk und
 * Tischausschnitt auf den Tisch, Licht bzw. Tageszeit als Überlagerung, Spieler-Display (scene-setup.js).
 * opts.openMap: Karte auch in der Ansicht der Spielleitung öffnen. Liefert true, wenn aktiviert wurde.
 */
// Solange eine Aktivierung läuft (z.B. die Rückfrage zur Flucht offen ist), zählt kein weiterer Tipp
export const activateScene = oneAtATime(activateSceneNow);
async function activateSceneNow(sync, sessionId, sceneId, { openMap } = {}) {
  const st = sync.state;
  if (!st.sessions?.[sessionId]?.scenes?.[sceneId]) return false;
  const from = st.display?.sessionId === sessionId ? currentScene(st)?.id || null : null;
  if (from !== sceneId && typeof sceneHooks.beforeSceneSwitch === 'function') {
    if ((await sceneHooks.beforeSceneSwitch({ sync, sessionId, fromSceneId: from, toSceneId: sceneId })) === false) return false;
  }
  // Nach der Rückfrage frisch lesen – inzwischen kann sich etwas geändert haben
  const ops = activateSceneOps(sync.state, sessionId, sceneId);
  if (!ops.length) return false;
  sync.do(ops);
  const sc = sync.state.sessions[sessionId]?.scenes?.[sceneId];
  const map = sync.state.maps[sc?.mapId];
  if (map?.assetId) openMap?.(map.id);
  return true;
}

// Vorschau (Szenenleiste, Pfeile, Suche „Aufrufen“): zeigt eine Szene nur im Panel „Ablauf“ – am Tisch ändert sich
// nichts, es gibt keine Flucht-Rückfrage. Erst „Szene beginnen“ aktiviert sie (activateScene).
let previewId = null;
let previewBase = null; // laufende Szene beim Öffnen der Vorschau – wechselt sie (auch auf einem anderen Gerät), endet die Vorschau
const previewViews = new Set(); // { el, render } von Szenenleiste und Panel
export function previewScene(sync, sceneId) {
  const cur = currentScene(sync.state)?.id || null;
  previewId = sceneId && sceneId !== cur ? sceneId : null;
  previewBase = cur;
  for (const v of previewViews) {
    if (v.el.isConnected) v.render();
    else if (v.seen) previewViews.delete(v); // abgebaute Ansicht
  }
}
/** Gerade in der Vorschau gezeigte Szene der aktiven Session (nicht die aktuelle) oder null. */
function previewOf(st) {
  const cur = currentScene(st)?.id || null;
  if (previewId && cur !== previewBase) previewId = null;
  const x = previewId && session(st)?.scenes?.[previewId];
  return x && x.id !== cur ? x : null;
}
const watchPreview = (el, render) => {
  const v = { el, render, seen: false };
  previewViews.add(v);
  requestAnimationFrame(() => (v.seen = true));
};

/**
 * Wohin mit den Gegnern einer Begegnung, wenn die Szene keine Karte hat (und die Begegnung keine eigene)? Liefert eine
 * Karten-ID, '' (nur Kampf ohne Tokens) oder null (abgebrochen).
 */
async function askEncounterMap(st, s, sceneMap = null) {
  const table = tableMapId(st);
  const maps = byOrder(st.maps || {}).filter((m) => m.assetId); // ohne Kartenbild bliebe der Tisch schwarz
  const inSession = new Set(s?.mapIds || []);
  const label = (m) => (m.id === table ? tr('{name} (liegt auf dem Tisch)', { name: m.name }) : m.name);
  return choose2(
    tr('Auf welche Karte?'),
    [
      ['', tr('Keine – nur Kampf ohne Tokens')],
      [tr('Karten der Session'), maps.filter((m) => inSession.has(m.id) || m.id === table).map((m) => [m.id, label(m)])],
      [tr('Weitere Karten'), maps.filter((m) => !inSession.has(m.id) && m.id !== table).map((m) => [m.id, label(m)])],
    ],
    { message: sceneMap ? tr('Die Karte „{name}“ hat noch kein Kartenbild. Die Gegner kommen verdeckt auf die gewählte Karte – sie kommt dafür auf den Tisch.', { name: sceneMap.name }) : tr('Diese Szene hat keine Karte. Die Gegner kommen verdeckt auf die gewählte Karte – sie kommt dafür auf den Tisch.'), value: table && maps.some((m) => m.id === table) ? table : '', ok: tr('Kampf starten') },
  );
}

// Neue Stegreif-Szene, bei der die Kartenauswahl gleich offen stehen soll (scenePanel)
let pickMapNext = null;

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
  previewId = null; // die neue Stegreif-Szene ist die laufende – keine Vorschau mehr darüber
  const list = scenesOf(s);
  const cur = currentScene(st);
  const i = cur ? list.indexOf(cur) : list.length - 1;
  const a = list[i]?.order ?? 0;
  const b = list[i + 1]?.order ?? a + 2;
  const id = uid();
  const mapId = init && 'mapId' in init ? init.mapId : tableMapId(st);
  const ops = [];
  if (!s.scenes) ops.push({ t: 'set', p: ['sessions', s.id, 'scenes'], v: {} });
  // Im Spiel angelegt = begonnen: wird sie später verlassen, gilt sie als gespielt (wie eine aktivierte Szene)
  ops.push({ t: 'set', p: ['sessions', s.id, 'scenes', id], v: { id, order: (a + b) / 2, title: tr('Stegreif'), status: 'open', improvised: true, readAloud: '', notes: '', mapId: null, assetIds: [], encounterIds: [], creatureIds: [], loreIds: [], ...init, mapId: mapId || null, playedAt: Date.now() } });
  ops.push({ t: 'set', p: ['sessions', s.id, 'currentSceneId'], v: id });
  ops.push(sessionMapOp(s, mapId));
  sync.do(ops.filter(Boolean));
  return id;
}

// Sammlung zu den Feldern einer Szene
const SCENE_COLL = { mapId: 'maps', assetIds: 'assets', loreIds: 'lore', creatureIds: 'creatures', encounterIds: 'encounters' };

/** Element aus einem anderen Abenteuer oder der Mediathek gehört danach auch zum Abenteuer der aktiven Session. */
function adopt(sync, coll, id) {
  const op = coll && adoptOp(sync.state, coll, id, session(sync.state)?.adventureId);
  if (op) sync.do(op);
}

/**
 * Etwas zur aktuellen Szene hinzufügen – gibt es keine, entsteht eine Stegreif-Szene. Hat die Szene schon eine andere
 * Karte, entsteht dahinter eine Stegreif-Szene damit (die Planung der Szene bleibt, wie sie war). Begegnungen kommen
 * zu den vorhandenen dazu (mehrere je Szene).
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
    // Geplante Szenen behalten ihre Planung – eine andere Karte kommt im Spiel als Stegreif-Szene dazu
    if (sc.mapId || !sc.improvised) return insertScene(sync, { title: tr('Stegreif: {name}', { name: st.maps[id]?.name || tr('Karte') }), mapId: id }) ? 'new' : null;
    sync.do([{ t: 'set', p: ['sessions', s.id, 'scenes', sc.id, 'mapId'], v: id }, sessionMapOp(s, id)].filter(Boolean));
    return 'scene';
  }
  if (key === 'encounterIds') {
    // Mehrere Begegnungen je Szene: dazu, auf dem gerade gezeigten Stockwerk der Szenenkarte
    const ids = sceneEncounterIds(sc);
    if (ids.includes(id)) return 'scene';
    const map = st.maps?.[sc.mapId];
    const floors = { ...(sc.encounterFloors || {}) };
    if (hasFloors(map)) floors[id] = shownFloor(map);
    sync.do(sceneEncountersOps(s.id, sc, [...ids, id], floors));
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
      // Andere Karten gibt es im Spiel nur über die Stegreif-Szene: die Auswahl aller Karten steht gleich offen
      pickMapNext = insertScene(sync, { title: title || tr('Stegreif') });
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
      openRandomEncounter(sync, (encId) => (addToScene(sync, 'encounterIds', encId), showPanel('scene')));
    }],
    [icon('d20'), tr(' Zufallsbegegnung (würfeln)'), tr('Ohne KI: Gegner aus deinen Kreaturen nach Gelände, Gruppenstufe und Schwierigkeit'), async () => {
      const { openDiceEncounter } = await lazy.improvise();
      openDiceEncounter(sync, {
        advId: session(sync.state)?.adventureId || ctx.adventure?.() || null,
        onCreated: (encId, { fight }) => {
          const r = addToScene(sync, 'encounterIds', encId);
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
    case 'map': {
      // Andere Karten gibt es im Spiel nur über eine Stegreif-Szene; die Karte der aktuellen Szene (oder ohne aktive
      // Session) wie bisher öffnen bzw. auf den Tisch legen
      const st = sync.state;
      const s = session(st);
      if (s && currentScene(st)?.mapId !== x.id) {
        return [
          {
            label: tr('Stegreif-Szene mit dieser Karte'),
            title: tr('Neue Stegreif-Szene hinter der aktuellen – die Karte kommt auf den Tisch'),
            run: async () => {
              if (!mapToScene(sync, x.id)) return;
              const sc = currentScene(sync.state);
              if (sc?.mapId === x.id) await activateScene(sync, s.id, sc.id, { openMap });
              showPanel('scene');
            },
          },
        ];
      }
      return [
        { label: tr('Öffnen'), run: () => openMap(x.id) },
        { label: tr('Auf den Tisch'), run: () => (openMap(x.id), putOnTable(sync, x.id, { blackout: false })) },
      ];
    }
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
        { label: tr('Zur Szene'), run: () => (addToScene(sync, 'encounterIds', x.id), showPanel('scene')) },
      ];
    case 'scene':
      // Szene der laufenden Session: dorthin springen (wie ein Tipp in der Szenenleiste); sonst in der Vorbereitung
      return sync.state.display?.sessionId === hit.sessionId
        ? [{ label: tr('Aufrufen'), title: tr('Im Panel „Ablauf“ ansehen – beginnen erst dort'), run: () => (previewScene(sync, x.id), showPanel('scene')) }]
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
  let attend = null; // Knopf „Gruppe heute“
  const render = () => {
    const st = sync.state;
    const s = session(st);
    const list = scenesOf(s);
    const cur = currentScene(st);
    const offer = s ? null : nextPlannedSession(st, ctx.adventure?.());
    const pv = previewOf(st);
    // Gruppe: nur, ob es eine gibt und wer dazugehört – die Zahl „4/5“ zieht der Knopf selbst nach (attend.update)
    const next = JSON.stringify([s?.id, cur?.id, pv?.id, list.map((x) => [x.id, x.title, x.status, !!x.carriedTo]), offer && [offer.id, offer.name], (st.party?.members || []).map((m) => m?.id)]);
    if (next === sig) return attend?.update();
    sig = next;
    attend = s ? attendanceButton(sync, s.id) : null;
    // Beschriftungen in span.sb-label: am Handy nur Symbole, damit die Szenen in derselben Zeile Platz haben
    // Ein Eintrag schließt das Menü (der Klick-Hörer am document schließt offene Menüs) – sonst bliebe es nach dem Dialog
    // über der Karte stehen, am Handy besonders störend
    const tools = menuButton('improvise', [icon('sparkles'), h('span.sb-label', tr(' Stegreif'))], () => improviseActions(ctx).map(([ic, label, title, fn]) => h('button.small', { title, onclick: () => (document.dispatchEvent(new Event('click')), fn()) }, ic, label)), { title: tr('Wenn die Spieler vom Weg abweichen'), 'aria-label': tr('Stegreif') });
    if (!s) return fill(el, h('div.row.grow.scenebar-offer', startOffer(ctx)), tools);
    fill(
      el,
      h('span.strip-label', icon('calendar'), ` ${s.name}`),
      attend,
      list.length
        ? h(
            'div.scenebar-list',
            list.map((x, i) =>
              h(
                'button.scenebar-item',
                { class: [x.id === cur?.id && 'current', x.id === pv?.id && 'previewing', (x.status === 'done' || x.carriedTo) && 'done', x.improvised && 'improvised'].filter(Boolean).join(' '), title: x.carriedTo && x.status !== 'done' ? tr('{title} – in die nächste Session weitergeschoben', { title: x.title }) : x.id === cur?.id ? x.title : tr('{title} – ansehen (beginnen im Panel „Ablauf“)', { title: x.title }), onclick: () => (previewScene(sync, x.id), showPanel('scene')) },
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
  watchPreview(el, render);
  barEl = el;
  return { el, render };
}
// Szenenleiste der Kartenansicht (mit dem Stegreif-Menü) – ohne sie zeigt das Panel „Ablauf“ die Stegreif-Knöpfe
let barEl = null;

// --- Panel „Ablauf“ -------------------------------------------------------------------------------------------

export function scenePanel(ctx) {
  const { sync, cid, openMap, showCreature, go } = ctx;
  offerCtx.sync = sync;
  const S = () => sync.state;
  const el = h('div.scene-panel');
  let refreshNotes = null;
  let sig = '';
  let pickMapFor = null; // Szene, bei der die Auswahl „Karte der Szene ändern“ aufgeklappt ist

  const render = () => {
    const st = S();
    const s = session(st);
    const cur = currentScene(st);
    const pv = previewOf(st);
    const sc = pv || cur; // gezeigt wird die Vorschau, sonst die aktuelle Szene
    const list = scenesOf(s);
    const d = st.display;
    const offer = s ? null : nextPlannedSession(st, ctx.adventure?.());
    const hasBar = !!barEl?.isConnected;
    const ini = st.initiative || {};
    const fightSig = [combatState(st), ini.sessionId, ini.sceneId, ini.encounterIds];
    if (pickMapNext && sc?.id === pickMapNext) {
      pickMapFor = sc.id;
      pickMapNext = null;
    }
    const mapSig = sc ? Object.values(st.maps).map((m) => [m.id, m.name, m.adventureIds]) : null;
    const next = JSON.stringify([s?.id, sc, cur?.id, !!pv, cur && wasPlayed(st, s.id, cur), list.map((x) => [x.id, x.status]), d.player, d.table.mapId, d.table.blackout, offer && [offer.id, offer.name], mapSig, s?.mapIds, pickMapFor, shownFloor(st.maps[sc?.mapId]), hasBar, fightSig]);
    if (next === sig) return refreshNotes?.();
    sig = next;
    refreshNotes = null;
    // Ohne aktive Session: ein Satz und der Knopf, die nächste geplante zu starten (bzw. eine zu planen)
    if (!s) return fill(el, h('div.row.scene-start-offer', { style: { gap: '8px', flexWrap: 'wrap' } }, startOffer(ctx)));
    if (!sc) return fill(el, h('p.muted', tr('Diese Session hat noch keine Szenen.')), h('button', { onclick: () => go(`session/${s.id}`) }, icon('calendar'), tr(' Ablauf planen')), hasBar ? h('p.small.muted', tr('Aus dem Stegreif: Menü „Stegreif“ in der Leiste über der Karte.')) : h('div.row', { style: { flexWrap: 'wrap', gap: '6px', marginTop: '10px' } }, improviseActions(ctx).map(([ic, label, title, fn]) => h('button.small', { title, onclick: fn }, ic, label))));
    const i = list.indexOf(sc);
    const P = (...k) => ['sessions', s.id, 'scenes', sc.id, ...k];
    const map = st.maps[sc.mapId];
    const encList = sceneEncounters(st, sc);
    const multiFloor = hasFloors(map);
    const onTable = map && d.table.mapId === map.id && !d.table.blackout;
    const played = !pv && wasPlayed(st, s.id, sc);
    const textLive = d.player.mode === 'text' && d.player.sceneId === sc.id;

    // Karte der Szene wählen – im Spiel nur bei Stegreif-Szenen (alle Karten: der Session, des Abenteuers, darunter
    // „Aus der Kampagne“). Geplante Szenen behalten ihre Karte; eine andere gibt es über eine Stegreif-Szene.
    function sceneMapSelect(st, s, sc) {
      if (!sc.improvised) {
        return h(
          'div.row.scene-map-hint',
          { style: { gap: '6px', flexWrap: 'wrap', margin: '0 0 8px' } },
          h('span.small.muted', tr('Für diese Szene ist keine Karte geplant. Andere Karten gibt es über eine Stegreif-Szene.')),
          h('button.small', { onclick: () => (pickMapNext = insertScene(sync, { title: tr('Stegreif') })) }, icon('plus'), tr(' Stegreif-Szene mit Karte')),
        );
      }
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
      const KEY = { creature: 'creatureIds', encounter: 'encounterIds', handout: 'assetIds', lore: 'loreIds' };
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
    // Mit Einrichtung (scene.setup) gilt deren Vorgabe für Stockwerk, Licht, Tischausschnitt und Spieler-Display.
    const firstHandout = (sc.assetIds || []).map((id) => st.assets[id]).find(Boolean);
    // Liefert true, wenn die Szene jetzt läuft
    const begin = () => beginScene(ctx, s.id, sc.id);
    // Begegnung starten: eine Szene in der Vorschau bzw. mit anderer Karte auf dem Tisch erst beginnen; ohne Karte
    // (Szene und Begegnung) nachfragen, wohin die Gegner sollen – nie still auf die Karte einer vorigen Szene
    // Eine nie begonnene Szene wird dabei begonnen (Einrichtung, zählt als gespielt, Flucht/EP)
    const fight = async (enc, opts = {}) => {
      const st0 = S();
      if (fightNeedsBegin({ preview: !!pv, played: wasPlayed(st0, s.id, st0.sessions[s.id]?.scenes?.[sc.id]), sceneMap: map, tableMapId: st0.display.table.mapId, onlyCombat: opts.onlyCombat })) {
        if ((await begin()) !== true) return; // abgebrochen oder in den Kartenbauer gewechselt
      }
      const now = S();
      const sc2 = now.sessions[s.id]?.scenes?.[sc.id] || sc;
      if (fightMapChoice(now, sc2, enc, opts) === 'ask') {
        const pick = await askEncounterMap(now, now.sessions[s.id], now.maps[sc2.mapId] || null);
        if (pick === null) return;
        opts = pick ? { mapId: pick } : { onlyCombat: true };
      }
      startSceneEncounter(sync, s.id, sc2, enc, opts);
      if (opts.mapId) openMap?.(opts.mapId); // die gewählte Karte liegt jetzt auf dem Tisch – auch hier zeigen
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
        h('button.small', { title: tr('Vorherige Szene ansehen'), disabled: i <= 0, onclick: () => previewScene(sync, list[i - 1].id) }, icon('chevronLeft')),
        h('h3.grow', { style: { margin: 0 } }, h('span.muted', `${i + 1}. `), sc.title, sc.improvised ? h('span.chip', { style: { marginLeft: '6px' } }, tr('Stegreif')) : null),
        h('button.small', { title: tr('Nächste Szene ansehen'), disabled: i >= list.length - 1, onclick: () => previewScene(sync, list[i + 1].id) }, icon('chevronRight')),
      ),
      pv
        ? h(
            'div.notice.scene-preview-band',
            h('div.grow', h('b', icon('eye'), tr(' Vorschau')), ' – ', cur && wasPlayed(st, s.id, cur) ? tr('auf dem Tisch läuft „{title}“.', { title: cur.title }) : tr('noch keine Szene begonnen.')),
            h('div.row', { style: { gap: '6px', flexWrap: 'wrap' } }, h('button.small.primary', { onclick: begin }, icon('play'), tr(' Szene beginnen')), cur ? h('button.small', { onclick: () => previewScene(sync, null) }, tr('Zur laufenden Szene')) : null),
          )
        : null,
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
        // Läuft die Szene (Karte auf dem Tisch), steht dort nur ein Status – kein Knopf
        pv ? null : map && onTable && played ? h('span.chip.scene-live', { title: tr('Die Karte dieser Szene liegt auf dem Spieltisch') }, icon('play'), tr(' Läuft auf dem Tisch')) : null,
        pv || (map && onTable && played) || (!map && played) ? null : h('button.primary', { title: map ? (firstHandout ? tr('Karte der Szene öffnen, auf den Tisch legen und das erste Handout den Spielern zeigen') : tr('Karte der Szene öffnen und auf den Tisch legen')) : firstHandout ? tr('Das erste Handout der Szene den Spielern zeigen') : tr('Szene beginnen – Licht und Einrichtung der Szene gelten ab jetzt'), onclick: begin }, icon('play'), tr(' Szene beginnen')),
        map ? h('button.small', { onclick: () => openMap(map.id) }, icon('map'), ` ${map.name}`) : null,
        map && sc.improvised ? h('button.small.icon-only', { class: pickMapFor === sc.id ? 'active' : '', title: tr('Karte der Szene ändern'), onclick: () => ((pickMapFor = pickMapFor === sc.id ? null : sc.id), render()) }, icon('edit')) : null,
      ),
      !pv && (!map || pickMapFor === sc.id) ? sceneMapSelect(st, s, sc) : null,
      sc.readAloud
        ? h(
            'div.scene-readaloud',
            h('div.row', h('b.grow', icon('book'), tr(' Vorlesen')), h('button.small', { class: textLive ? 'active' : '', title: tr('Text auf dem Spieler-Display zeigen'), onclick: () => sync.merge(['display', 'player'], textLive ? { mode: 'blank', sceneId: null } : { mode: 'text', text: sc.readAloud, caption: sc.title, sceneId: sc.id }) }, icon('image'), textLive ? tr(' Ausblenden') : tr(' Spielern zeigen'))),
            h('div.md', { innerHTML: rawHtml(markdown(sc.readAloud)) }),
          )
        : null,
      sc.notes ? h('details.scene-dmnotes', { open: true }, h('summary', tr('Notizen für dich')), h('div.md.small', { innerHTML: rawHtml(markdown(sc.notes)) })) : null,
      // Begegnungen der Szene – die des gezeigten Stockwerks zuerst und hervorgehoben (Karten mit Stockwerken)
      encList.map(({ id, floor, here }) => {
        const enc = st.encounters[id];
        const fled = (sc.fledEncounterIds || []).includes(id);
        return h(
          'div.scene-enc',
          { class: [multiFloor && here && 'here', multiFloor && !here && 'elsewhere'].filter(Boolean).join(' ') },
          h(
            'div.row',
            h('b.grow', icon('swords'), ` ${enc.name}`),
            multiFloor ? h('span.chip.scene-enc-floor', { title: here ? tr('Auf dem gezeigten Stockwerk') : tr('Auf einem anderen Stockwerk') }, floorLabel(floor, upperCount(map), lowerCount(map), tr)) : null,
            fled ? h('span.chip', { title: tr('Die Gruppe ist aus diesem Kampf geflohen.') }, tr('Flucht')) : null,
            difficultyChip(st, enc),
          ),
          // Läuft der Kampf dieser Begegnung schon: nur noch „Zum Kampf“ (kein zweites Setzen)
          fightSig[0] === 'running' && ini.sessionId === s.id && ini.sceneId === sc.id && (ini.encounterIds || []).includes(id)
            ? h('div.row', { style: { gap: '6px', marginTop: '6px' } }, h('button.primary', { onclick: () => ctx.showPanel?.('init') }, icon('swords'), tr(' Zum Kampf')))
            : h(
                'div.row',
                { style: { gap: '6px', marginTop: '6px' } },
                h('button', { class: here ? 'primary' : '', title: tr('Gegner verdeckt auf die Tischkarte setzen und mit der Gruppe in den Kampf'), onclick: () => fight(enc) }, icon('swords'), tr(' Verdeckt setzen & Kampf')),
                h('button.small', { onclick: () => fight(enc, { onlyCombat: true }) }, tr('Nur Kampf')),
              ),
        );
      }),
      sc.assetIds?.length
        ? h('div', h('div.section-title', icon('image'), tr(' Handouts')), h('div.thumbs', (sc.assetIds || []).map((id) => st.assets[id]).filter(Boolean).map((a) => {
            const live = d.player.mode === 'image' && d.player.assetId === a.id;
            return h('div.thumb', { class: live ? 'live' : '', title: live ? tr('Erneut tippen zum Ausblenden') : tr('Auf dem Spieler-Display zeigen'), onclick: () => (a.kind !== 'image' ? window.open(fileUrl(cid, a), '_blank') : sync.merge(['display', 'player'], live ? { mode: 'blank' } : { mode: 'image', assetId: a.id, caption: a.name })) }, a.kind === 'image' ? h('img', { src: fileUrl(cid, a), loading: 'lazy' }) : icon('file', { size: 30 }), live ? h('span.badge', { style: { background: 'var(--ok)' } }, 'LIVE') : null, h('div.cap', a.name));
          })))
        : null,
      sc.creatureIds?.length ? h('div', h('div.section-title', icon('user'), tr(' Kreaturen')), chips(sc.creatureIds, 'creatures', (c) => c.name, (c) => showCreature(c.id))) : null,
      sc.loreIds?.length ? h('div', h('div.section-title', icon('book'), tr(' Lore')), chips(sc.loreIds, 'lore', (l) => l.title, (l) => sync.merge(['display', 'player'], { mode: 'lore', loreId: l.id }))) : null,
      pv ? null : h('div.scene-new-row', newPick),
      h('div.section-title', icon('note'), tr(' Was ist passiert?')),
      notes,
      h(
        'div.row',
        { style: { marginTop: '10px', gap: '6px', flexWrap: 'wrap' } },
        h('button', { class: sc.status === 'done' ? 'active' : '', onclick: () => sync.do(sceneStatusOps(s.id, S().sessions[s.id]?.scenes?.[sc.id] || sc, sc.status !== 'done')) }, icon('check'), sc.status === 'done' ? tr(' Erledigt') : tr(' Als erledigt')),
        // Beginnt die nächste Szene gleich (mit Karte auf dem Tisch); diese gilt dann als erledigt
        !pv && i < list.length - 1 ? h('button.primary', { title: tr('Diese Szene als erledigt markieren und „{title}“ beginnen', { title: list[i + 1].title }), onclick: async () => (await beginScene(ctx, s.id, list[i + 1].id)) && sync.set(P('status'), 'done') }, tr('Erledigt & weiter '), icon('chevronRight')) : null,
      ),
      // Stegreif steht in der Leiste über der Karte; nur ohne Leiste (Layouts ohne Karte) hier
      hasBar ? null : h('div.section-title', icon('sparkles'), tr(' Stegreif')),
      hasBar ? null : h('div.row', { style: { flexWrap: 'wrap', gap: '6px' } }, improviseActions(ctx).map(([ic, label, title, fn]) => h('button.small', { title, onclick: fn }, ic, label))),
    );
  };
  render();
  watchPreview(el, render);
  // Die Szenenleiste hängt erst nach dem ersten Zeichnen im Dokument – dann einmal neu (Stegreif-Block ja/nein)
  requestAnimationFrame(() => ((sig = ''), render()));
  return { el, refresh: (changed) => ['sessions', 'display', 'maps', 'assets', 'lore', 'creatures', 'encounters', 'party', 'initiative', '*'].some((k) => changed.has(k)) && render() };
}

/**
 * Szene beginnen: aktivieren (mit Flucht-Rückfrage, vorher begonnene Szenen gelten als gespielt), Karte öffnen und auf
 * den Tisch. Eine Karte ohne Kartenbild (im Kartenbauer nicht übernommen) käme schwarz auf den Tisch – dann den
 * Kartenbauer anbieten. Liefert true (läuft), 'left' (läuft, Kartenbauer bzw. Karte geöffnet) oder false.
 */
async function beginScene(ctx, sessionId, sceneId) {
  const { sync, openMap, go } = ctx;
  if (!(await activateScene(sync, sessionId, sceneId, { openMap }))) return false;
  previewScene(sync, null);
  const map = sync.state.maps[sync.state.sessions[sessionId]?.scenes?.[sceneId]?.mapId];
  if (map && !map.assetId) {
    const ok = await confirm2(tr('Die Karte „{name}“ hat noch kein Kartenbild – auf dem Spieltisch bliebe es schwarz. Im Kartenbauer öffnen und übernehmen?', { name: map.name }), { ok: tr('Im Kartenbauer öffnen'), cancel: tr('Abbrechen') });
    if (ok) {
      if (!map.built) go(`maps/${map.id}`);
      else {
        const { setBuilderReturn } = await import('./mb-templates.js');
        setBuilderReturn(map.id, { route: 'play', label: tr('Zurück zum Spiel') });
        go(`builder/${map.id}`);
      }
      return 'left'; // läuft, aber das Spiel ist verlassen
    }
  }
  return true;
}
