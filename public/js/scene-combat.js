// Kampf und Szene (ohne DOM, testbar): Ein Kampf gehört zu der Szene, in der er begann (initiative.sessionId/sceneId,
// dazu initiative.encounterIds – welche Begegnungen der Szene darin stecken). Beim Szenenwechsel läuft ein Kampf nicht
// mit: Nach Rückfrage endet er als Flucht (combat.js fleeCombat), die Szene merkt sich die Begegnungen, vor denen die
// Gruppe geflohen ist (scene.fledEncounterIds – keine Erfahrungspunkte dafür in der Nachbereitung).
import * as Combat from './combat.js';

/**
 * Zustand des Trackers: 'none' (leer), 'running' (läuft oder wird vorbereitet – Teilnehmer eingetragen) oder 'ended'
 * (mit „Kampf beenden“ beendet, Teilnehmer stehen noch drin).
 */
export function combatState(st) {
  const ini = st?.initiative;
  if (ini?.started) return 'running';
  if (!Object.keys(ini?.entries || {}).length) return 'none';
  const last = Array.isArray(ini.log) ? ini.log.at(-1) : null;
  return last?.m?.k === 'Kampf beendet' ? 'ended' : 'running';
}

/**
 * Was beim Wechsel in die Szene toSceneId mit dem Kampf geschieht: null (nichts – kein Kampf, oder er gehört zu
 * dieser Szene), 'clear' (beendeter Kampf: Tracker still leeren) oder 'ask' (läuft: Rückfrage Flucht).
 */
export function combatOnSwitch(st, toSceneId) {
  const k = combatState(st);
  if (k === 'none') return null;
  if (st.initiative?.sceneId && st.initiative.sceneId === toSceneId) return null;
  return k === 'ended' ? 'clear' : 'ask';
}

/** Ops: Tracker leeren, Protokoll behalten (beendeter Kampf beim Szenenwechsel). */
export function clearCombatOps(st) {
  return [{ t: 'set', p: ['initiative'], v: { ...Combat.emptyCombat(), log: structuredClone(st.initiative?.log || []) } }];
}

/**
 * Ops für die Flucht: Kampf beenden (Protokoll „Flucht“), Tracker leeren; Gegner bleiben mit ihren TP auf der Karte.
 * Die Szene des Kampfs merkt sich dessen Begegnungen als Flucht.
 */
export function fleeOps(st, { now = Date.now() } = {}) {
  const ini = st.initiative || {};
  const tx = Combat.begin(st, { now });
  Combat.fleeCombat(tx);
  const ops = [...tx.ops];
  const sc = st.sessions?.[ini.sessionId]?.scenes?.[ini.sceneId];
  const encs = Array.isArray(ini.encounterIds) ? ini.encounterIds : [];
  if (sc && encs.length) {
    const fled = [...new Set([...(sc.fledEncounterIds || []), ...encs])];
    ops.push({ t: 'set', p: ['sessions', ini.sessionId, 'scenes', sc.id, 'fledEncounterIds'], v: fled });
  }
  return ops;
}

/**
 * Ops: Kampf der Szene zuordnen, wenn eine Begegnung startet. Ist der Tracker leer oder der letzte Kampf beendet, beginnt
 * ein neuer Kampf in dieser Szene – nur mit dieser Begegnung (beendete, gewonnene Begegnungen zählen bei einer
 * späteren Flucht nicht mit). Läuft ein Kampf einer anderen Szene, bleibt er dort, und die Begegnung kommt nicht zu
 * dessen Liste. sessionId/sceneId: wo gerade gespielt wird. st: Zustand vor dem Start.
 */
export function combatSceneOps(st, { sessionId, sceneId, encounterId } = {}) {
  if (!sessionId || !sceneId || !st.sessions?.[sessionId]?.scenes?.[sceneId]) return [];
  const ini = st.initiative || {};
  const P = (k) => ['initiative', k];
  const fresh = combatState(st) !== 'running' || !ini.sceneId;
  if (fresh) {
    return [
      { t: 'set', p: P('sessionId'), v: sessionId },
      { t: 'set', p: P('sceneId'), v: sceneId },
      { t: 'set', p: P('encounterIds'), v: encounterId ? [encounterId] : [] },
    ];
  }
  if (ini.sceneId !== sceneId || ini.sessionId !== sessionId) return [];
  const list = Array.isArray(ini.encounterIds) ? ini.encounterIds : [];
  return encounterId && !list.includes(encounterId) ? [{ t: 'set', p: P('encounterIds'), v: [...list, encounterId] }] : [];
}

/**
 * Vor dem Start einer Begegnung im Panel „Ablauf“: muss die Szene erst begonnen werden? Ja, wenn sie nur in der
 * Vorschau steht, im Spiel noch nie begonnen wurde (Kampf gehört zu einer gespielten Szene: Einrichtung, EP, Flucht)
 * oder ihre Karte (mit Kartenbild) nicht auf dem Tisch liegt.
 */
export function fightNeedsBegin({ preview = false, played = false, sceneMap = null, tableMapId = null, onlyCombat = false } = {}) {
  if (preview || !played) return true;
  return !onlyCombat && !!sceneMap?.assetId && tableMapId !== sceneMap.id;
}

/**
 * Wohin mit den Gegnern? 'ask' (Rückfrage „Auf welche Karte?“), wenn weder die Szene eine Karte mit Kartenbild noch die
 * Begegnung eine eigene Karte hat – nie still auf die Tischkarte einer vorigen Szene; sonst null.
 */
export function fightMapChoice(st, sc, enc, { onlyCombat = false } = {}) {
  if (onlyCombat) return null;
  if (st.maps?.[sc?.mapId]?.assetId) return null;
  if (enc?.mapId && st.maps?.[enc.mapId]) return null;
  return 'ask';
}
