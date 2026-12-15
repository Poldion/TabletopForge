// Sessions als Drehbuch (ohne DOM): Szenen sortieren und offene Szenen in die nächste Session schieben, wenn ein Abend
// nicht fertig geworden ist.

const byOrder = (list) => [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** Szenen einer Session in Reihenfolge. */
export const scenesOf = (s) => byOrder(Object.values(s?.scenes || {}));

/**
 * Begegnungen einer Szene (IDs in Reihenfolge). Neu: scene.encounterIds; ältere Szenen haben nur encounterId – das
 * gilt beim Lesen als Liste mit einem Eintrag (die alten Daten bleiben, wie sie sind, bis die Szene bearbeitet wird).
 */
export function sceneEncounterIds(sc) {
  if (Array.isArray(sc?.encounterIds)) return sc.encounterIds.filter((id) => typeof id === 'string' && id);
  return typeof sc?.encounterId === 'string' && sc.encounterId ? [sc.encounterId] : [];
}

/** Stockwerk einer Begegnung der Szene (scene.encounterFloors) oder null, wenn keins festgelegt ist. */
export function sceneEncounterFloor(sc, encId) {
  const f = sc?.encounterFloors?.[encId];
  return typeof f === 'number' && Number.isFinite(f) ? Math.trunc(f) : null;
}

/**
 * Ops, um die Begegnungen einer Szene zu setzen (Liste, Stockwerke je Begegnung). floors: { id: Zahl } – nur Einträge
 * der Liste bleiben. Das alte Feld encounterId wird dabei geleert, damit nichts doppelt gelesen wird.
 */
export function sceneEncountersOps(sessionId, sc, ids, floors = sc?.encounterFloors || {}) {
  const list = [...new Set((ids || []).filter((id) => typeof id === 'string' && id))];
  const fl = {};
  for (const id of list) if (typeof floors?.[id] === 'number' && Number.isFinite(floors[id])) fl[id] = Math.trunc(floors[id]);
  const P = (k) => ['sessions', sessionId, 'scenes', sc.id, k];
  const ops = [{ t: 'set', p: P('encounterIds'), v: list }, { t: 'set', p: P('encounterFloors'), v: fl }];
  if (sc.encounterId != null) ops.push({ t: 'set', p: P('encounterId'), v: null });
  return ops;
}

/** Ist sceneId der Session sid gerade im Spiel aktiv (aktive Session und deren aktuelle Szene)? */
export function isActiveScene(st, sid, sceneId) {
  return !!sid && !!sceneId && st?.display?.sessionId === sid && st.sessions?.[sid]?.currentSceneId === sceneId;
}

/**
 * Überlagerung der aktiven Szene (display.sceneSetup: Licht, LED-Stimmung) – nur, wenn sie zur aktiven Session und
 * deren aktueller Szene gehört; sonst null (z.B. nach Session-Ende oder Wechsel der Session). Anzeigen bekommen keine
 * Sessions im Zustand – dort zählt nur die Session.
 */
export function activeSceneOverlay(st) {
  const ov = st?.display?.sceneSetup;
  if (!ov || typeof ov !== 'object' || !ov.sessionId || ov.sessionId !== st.display.sessionId) return null;
  if (st.sessions && st.sessions[ov.sessionId]?.currentSceneId !== ov.sceneId) return null;
  return ov;
}

/** Noch offen? Erledigte und schon in eine spätere Session weitergeschobene Szenen zählen nicht. */
export const isOpenScene = (x) => !!x && x.status !== 'done' && !x.carriedTo;

/**
 * Im Spiel begonnen (scene.playedAt, gesetzt beim Aktivieren bzw. beim Anlegen einer Stegreif-Szene im Spiel)? Ältere
 * Daten (noch keine Szene der Session mit Marke): die aktuelle Szene der aktiven Session, wenn ihre Überlagerung gilt
 * (display.sceneSetup) oder ihre Karte auf dem Tisch liegt.
 */
export function wasPlayed(st, sid, x) {
  if (!x) return false;
  if (x.playedAt) return true;
  const s = st?.sessions?.[sid];
  if (!s || s.currentSceneId !== x.id || st.display?.sessionId !== sid) return false;
  if (Object.values(s.scenes || {}).some((y) => y?.playedAt)) return false; // neue Daten: nur die Marke zählt
  const ov = st.display?.sceneSetup;
  if (ov && ov.sessionId === sid && ov.sceneId === x.id) return true;
  return !!x.mapId && st.display?.table?.mapId === x.mapId;
}

/** Wirklich offen: weder erledigt noch weitergeschoben noch im Spiel begonnen (nur solche wandern weiter). */
export const isUnplayedOpen = (st, sid, x) => isOpenScene(x) && !wasPlayed(st, sid, x);

/** Zählung für Rückfragen: gespielt (erledigt oder begonnen) und wirklich offen. */
export function sceneCounts(st, sid) {
  const list = scenesOf(st?.sessions?.[sid]);
  return { played: list.filter((x) => x.status === 'done' || (isOpenScene(x) && wasPlayed(st, sid, x))).length, open: list.filter((x) => isUnplayedOpen(st, sid, x)).length };
}

/**
 * Ops für „erledigt“ an/aus. Zurücknehmen entfernt auch die Marke „begonnen“ – sonst setzte das nächste Beginnen einer
 * anderen Szene sie still wieder auf erledigt.
 */
export function sceneStatusOps(sid, sc, done) {
  const P = (k) => ['sessions', sid, 'scenes', sc.id, k];
  if (done) return [{ t: 'set', p: P('status'), v: 'done' }];
  return [{ t: 'set', p: P('status'), v: 'open' }, ...(sc.playedAt ? [{ t: 'del', p: P('playedAt') }] : [])];
}

/**
 * Ops: begonnene, noch nicht erledigte Szenen der Session gelten als gespielt (Status erledigt) – außer exceptId (die
 * gerade begonnene). Flucht-Szenen behalten ihre Flucht-Marke (fledEncounterIds), zählen aber ebenso als gespielt.
 */
export function playedDoneOps(st, sid, exceptId = null) {
  const s = st?.sessions?.[sid];
  return scenesOf(s)
    .filter((x) => x.id !== exceptId && isOpenScene(x) && wasPlayed(st, sid, x))
    .map((x) => ({ t: 'set', p: ['sessions', sid, 'scenes', x.id, 'status'], v: 'done' }));
}

/**
 * Session, die „Spielen“ ohne aktive Session anbietet: eine laufende (Status aktiv) vor den geplanten, jeweils zuerst
 * im Abenteuer advId (an dem gerade gearbeitet wird), sonst in der ganzen Kampagne – in der Reihenfolge der Abenteuer
 * und Sessions. Gespielte Sessions nie. Liefert die Session oder null.
 */
export function nextPlannedSession(st, advId = null) {
  const advs = st?.adventures || {};
  const num = (n) => Number(n) || 0;
  const list = Object.values(st?.sessions || {})
    .filter((s) => s && s.status !== 'done')
    .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || num(advs[a.adventureId]?.order) - num(advs[b.adventureId]?.order) || num(a.order) - num(b.order));
  return (advId && list.find((s) => s.adventureId === advId)) || list[0] || null;
}

/**
 * Ops, die die offenen Szenen einer Session an den Anfang der nächsten geplanten Session desselben Abenteuers schieben
 * (gibt es keine, wird eine angelegt – newId() liefert ihre ID). Weiter wandert nur die Planung (Titel, Vorlesetext,
 * Notizen, Karte, Handouts, Begegnung, NSCs, Lore); die Notizen des Abends (playNotes) bleiben in der gespielten Session
 * stehen, damit Nachbereitung und Recap sie haben – die Szene ist dort als weitergeschoben markiert (carriedTo).
 * Karten und Handouts der Szenen kommen ins Material der Ziel-Session, die aktuelle gilt als gespielt, und war sie die
 * aktive, wird es die Ziel-Session. Rückgabe: { ops, target } oder null, wenn nichts offen ist.
 */
export function carryOverOps(st, sid, newId, now = Date.now()) {
  const s = st.sessions?.[sid];
  // Nur wirklich offene wandern weiter; im Spiel begonnene gelten als gespielt (erledigt) und bleiben hier
  const open = scenesOf(s).filter((x) => isUnplayedOpen(st, sid, x));
  if (!s || !open.length) return null;
  const played = playedDoneOps(st, sid);
  const later = byOrder(Object.values(st.sessions).filter((x) => x.adventureId === s.adventureId && x.id !== sid && (x.order ?? 0) > (s.order ?? 0) && x.status !== 'done'));
  let target = later[0]?.id;
  const ops = [...played];
  let targetSession = st.sessions[target];
  if (!target) {
    target = newId();
    const n = Object.values(st.sessions).filter((x) => x.adventureId === s.adventureId).length + 1;
    targetSession = { id: target, adventureId: s.adventureId, name: `Session ${n}`, date: '', status: 'planned', order: now, notes: '', liveNotes: '', mapIds: [], assetIds: [], loreIds: [], sketch: {}, scenes: {} };
    ops.push({ t: 'set', p: ['sessions', target], v: targetSession });
  }
  if (!targetSession.scenes) ops.push({ t: 'set', p: ['sessions', target, 'scenes'], v: {} }); // ältere Session ohne Szenen
  // Offene Szenen vor die schon geplanten der Ziel-Session
  const first = Math.min(0, ...scenesOf(targetSession).map((x) => x.order ?? 0)) - open.length - 1;
  const maps = new Set(targetSession.mapIds || []);
  const assets = new Set(targetSession.assetIds || []);
  open.forEach((x, i) => {
    // Szenen-IDs gelten je Session – die Fortsetzung behält ihre ID (Verweise wie currentSceneId bleiben einfach)
    const plan = { ...x };
    delete plan.playNotes;
    delete plan.carriedTo;
    delete plan.fledEncounterIds; // Flucht gehört zum damaligen Abend
    delete plan.playedAt;
    ops.push({ t: 'set', p: ['sessions', target, 'scenes', x.id], v: { ...plan, order: first + i, carried: true, carriedFrom: sid } });
    ops.push({ t: 'set', p: ['sessions', sid, 'scenes', x.id, 'carriedTo'], v: target });
    if (x.mapId) maps.add(x.mapId);
    for (const a of x.assetIds || []) assets.add(a);
  });
  ops.push({ t: 'set', p: ['sessions', target, 'mapIds'], v: [...maps] });
  ops.push({ t: 'set', p: ['sessions', target, 'assetIds'], v: [...assets] });
  if (s.status !== 'done') ops.push({ t: 'set', p: ['sessions', sid, 'status'], v: 'done' });
  if (st.display?.sessionId === sid) ops.push({ t: 'set', p: ['display', 'sessionId'], v: target });
  return { ops, target };
}

// --- Anwesenheit: Spieler, die an einem Abend fehlen (sessions.<sid>.absentIds), bleiben in der Gruppe -------------

const members = (st) => (Array.isArray(st?.party?.members) ? st.party.members.filter((m) => m && typeof m === 'object') : []);

/** Session, für die die Anwesenheit gilt: ausdrücklich sid, sonst die aktive (display.sessionId). */
const sessionFor = (st, sid) => (sid === undefined ? st?.display?.sessionId : sid) ?? null;

/** IDs der Mitglieder, die in der Session fehlen (nur solche, die es in der Gruppe noch gibt). */
export function absentIds(st, sid) {
  const s = st?.sessions?.[sessionFor(st, sid)];
  const list = Array.isArray(s?.absentIds) ? s.absentIds : [];
  if (!list.length) return new Set();
  const known = new Set(members(st).map((m) => m.id));
  return new Set(list.filter((id) => known.has(id)));
}

/** Fehlt das Mitglied in der Session? */
export const isAbsent = (st, memberId, sid) => absentIds(st, sid).has(memberId);

/** Mitglieder, die in der Session dabei sind (ohne Session bzw. ohne Abmeldungen: die ganze Gruppe). */
export function presentMembers(st, sid) {
  const gone = absentIds(st, sid);
  return members(st).filter((m) => !gone.has(m.id));
}

/** Mitglieder, die in der Session fehlen. */
export function absentMembers(st, sid) {
  const gone = absentIds(st, sid);
  return gone.size ? members(st).filter((m) => gone.has(m.id)) : [];
}

/** Ops: Mitglied in der Session als abwesend (absent true) oder wieder dabei markieren. */
export function setAbsentOps(st, sid, memberId, absent) {
  if (!sid || !st?.sessions?.[sid]) return [];
  const now = new Set(Array.isArray(st.sessions[sid].absentIds) ? st.sessions[sid].absentIds : []);
  if (absent) now.add(memberId);
  else now.delete(memberId);
  // nur IDs, die es in der Gruppe gibt – Reste gelöschter Mitglieder fallen dabei weg
  const known = new Set(members(st).map((m) => m.id));
  const list = [...now].filter((id) => known.has(id));
  return [list.length ? { t: 'set', p: ['sessions', sid, 'absentIds'], v: list } : { t: 'del', p: ['sessions', sid, 'absentIds'] }];
}

const norm = (s) => String(s ?? '').trim().toLowerCase();

/**
 * Gehört der Token zu einem der Mitglieder? Verknüpft über token.memberId, sonst über das Token-Bild des Charakters
 * oder den Namen (Gegner-Tokens zählen beim Namen nicht).
 */
export function tokenOfMember(t, list) {
  if (!t || !list?.length) return false;
  if (t.memberId) return list.some((m) => m.id === t.memberId);
  return list.some((m) => (m.tokenAssetId && t.assetId === m.tokenAssetId) || (t.kind !== 'enemy' && norm(m.name) && norm(t.name) === norm(m.name)));
}

/** IDs der Tokens einer Karte, die abwesenden Spielern der aktiven Session gehören. */
export function absentTokenIds(st, map) {
  const gone = absentMembers(st);
  const out = new Set();
  if (!gone.length || !map?.tokens) return out;
  for (const id in map.tokens) if (tokenOfMember(map.tokens[id], gone)) out.add(id);
  return out;
}

/**
 * EP-Verteilung nach dem Abend: Anteil = Gesamt-EP ÷ Anwesende, und diesen Anteil bekommen alle Mitglieder (auch die
 * fehlenden – die Gruppe soll in der Stufe nicht auseinanderlaufen). Ohne Gruppe: each 0.
 */
export function xpShare(st, sid, totalXp) {
  const all = members(st).length;
  const present = presentMembers(st, sid).length;
  const each = present ? Math.floor((Number(totalXp) || 0) / present) : 0;
  return { each, present, all, absent: all - present };
}
