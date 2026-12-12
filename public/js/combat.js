// Kampf-Logik: Initiative, Züge, Schaden/Heilung, Zustände, Konzentration, Todesrettungswürfe.
// Alles läuft über eine Transaktion (tx): Änderungen werden auf einer Arbeitskopie ausgeführt und als Ops
// gesammelt, die die Oberfläche dann in einem Rutsch synchronisiert. Kein DOM – testbar mit node --test.
import { applyOps } from '../../shared/ops.js';
import {
  CONDITIONS, DAMAGE_TYPES, ABILITY_NAMES, adjustDamage, concentrationDc, d, d20, fmtMod, saveBonuses, defensesOf,
  conditionImmunities, parseActions, legendaryActions, legendaryResistance, regeneration, initiativeBonus, autoFailsSave, isIncapacitated,
} from './rules5e.js';
import { tr, tLegacy, lang } from './i18n.js';

const LOG_MAX = 80;
const I = ['initiative'];

/** Leerer Kampfzustand. */
export const emptyCombat = () => ({ round: 1, activeId: null, started: false, entries: {}, prompts: {}, log: [] });

// --- Transaktion -----------------------------------------------------------------------

/**
 * Arbeitskopie von Initiative und Tokens. tx.ops: gesammelte Ops, tx.notes: Meldungen für die Oberfläche.
 * Kreaturen werden nur gelesen (keine Kopie).
 */
export function begin(state, { now = Date.now(), uid = defaultUid } = {}) {
  const maps = {};
  for (const [id, m] of Object.entries(state.maps || {})) maps[id] = { tokens: structuredClone(m.tokens || {}) };
  const work = { initiative: { ...emptyCombat(), ...structuredClone(state.initiative || {}) }, maps, creatures: state.creatures || {} };
  const tx = { s: work, ops: [], notes: [], now, uid };
  // Ältere Einträge (vor dem Kampf-Manager) um die nötigen Unterobjekte ergänzen – als Ops, damit auch der
  // Server sie hat und spätere Änderungen darin nicht ins Leere laufen
  if (!state.initiative?.prompts) set(tx, [...I, 'prompts'], {});
  if (!Array.isArray(state.initiative?.log)) set(tx, [...I, 'log'], []);
  for (const e of Object.values(work.initiative.entries || {})) {
    for (const [k, v] of [['conditions', {}], ['death', { s: 0, f: 0 }], ['recharge', {}], ['perDay', {}]]) {
      if (e[k] == null || typeof e[k] !== 'object') set(tx, E(e.id, k), v);
    }
  }
  return tx;
}

let counter = 0;
const defaultUid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function op(tx, o) {
  applyOps(tx.s, [o]);
  tx.ops.push(o);
}
const set = (tx, p, v) => op(tx, { t: 'set', p, v });
const del = (tx, p) => op(tx, { t: 'del', p });
const E = (id, ...k) => [...I, 'entries', id, ...k];

// --- Meldungen (Protokoll, Abfragen) ------------------------------------------------------
// Protokoll und offene Abfragen liegen im Kampagnenzustand und werden von Geräten mit verschiedener Sprache gelesen.
// Deshalb steht dort nicht der fertige Satz, sondern eine Meldung: k = deutscher Text mit Platzhaltern (Schlüssel für
// tr), v = die Werte. Ein Wert ist Text oder Zahl, eine weitere Meldung, eine Aufzählung ({ j: [...], s: Trenner}) oder
// ein Name aus den Regeln ({ cond }, { dmg }, { ab }) – alles erscheint beim Anzeigen in der Sprache der Ansicht.
// text bleibt zusätzlich gespeichert (in der Sprache dessen, der es auslöste) für ältere, noch offene Oberflächen.

/** Meldung aus deutschem Schlüssel und Werten. */
export const msg = (k, v) => (v ? { k, v } : { k });
/** Aufzählung von Teilen (leere fallen weg), verbunden mit s. */
export const msgList = (parts, s = ' ') => ({ j: parts.filter((x) => x != null && x !== ''), s });
const condRef = (key) => ({ cond: key });

/**
 * Text einer Meldung in der Sprache der Ansicht (t: Übersetzer, für Tests austauschbar). lowerDmg: Schadensarten
 * mitten im Satz klein schreiben (englisch „takes 9 slashing damage“; deutsch bleiben Hauptwörter groß). Allein (Chips,
 * Auswahllisten) stehen sie immer groß.
 */
export function msgText(m, t = tr, lowerDmg = lang !== 'de') {
  if (m == null) return '';
  if (typeof m !== 'object') return String(m);
  if (Array.isArray(m.j)) return m.j.map((x) => msgText(x, t, lowerDmg)).filter(Boolean).join(m.s ?? ' ');
  if (m.cond) return CONDITIONS[m.cond]?.name || String(m.cond);
  if (m.dmg) return DAMAGE_TYPES[m.dmg]?.name || String(m.dmg);
  if (m.ab) return ABILITY_NAMES[m.ab] || String(m.ab);
  if (m.k == null) return '';
  const val = (x) => (lowerDmg && x && typeof x === 'object' && x.dmg ? msgText(x, t, lowerDmg).toLowerCase() : msgText(x, t, lowerDmg));
  const v = m.v && typeof m.v === 'object' ? Object.fromEntries(Object.entries(m.v).map(([key, x]) => [key, val(x)])) : undefined;
  return t(String(m.k), v);
}

/**
 * Protokollzeile oder Abfrage anzeigen: neue Einträge aus der Meldung (m), ältere nur als Text – meist deutsch; passt er
 * vollständig auf bekannte Sätze, erscheint er übersetzt, sonst wie gespeichert (nie halb, siehe legacyTranslator).
 * t/legacy/lowerDmg: für Tests austauschbar.
 */
export function logText(entry, t = tr, legacy = tLegacy, lowerDmg = lang !== 'de') {
  if (entry?.m && typeof entry.m === 'object') return msgText(entry.m, t, lowerDmg);
  return legacy(String(entry?.text ?? ''));
}

/** Protokolleintrag für eine Meldung (auch für Würfe, die die Oberfläche selbst ins Protokoll schreibt). */
export const logEntry = (round, m, at = Date.now()) => ({ at, round: round || 1, text: msgText(m), m });

/** Ins Protokoll schreiben: m ist eine Meldung (msg) – ein fertiger Text geht auch, bleibt dann aber, wie er ist. */
export function log(tx, m) {
  const entry = typeof m === 'string' ? { at: tx.now, round: tx.s.initiative.round || 1, text: m } : logEntry(tx.s.initiative.round, m, tx.now);
  op(tx, { t: 'push', p: [...I, 'log'], v: entry });
  tx.notes.push(entry.text);
}

// --- Lesen ------------------------------------------------------------------------------

export const entries = (st) => Object.values(st.initiative?.entries || {});

/** Reihenfolge: Initiative, dann GE-Bonus, dann Name. */
export function order(st) {
  return entries(st).sort((a, b) => (b.init ?? -99) - (a.init ?? -99) || (b.mod ?? 0) - (a.mod ?? 0) || String(a.name).localeCompare(String(b.name)));
}

/** Token eines Eintrags (auf irgendeiner Karte). */
export function tokenOf(st, e) {
  if (!e?.tokenId) return null;
  for (const [mapId, m] of Object.entries(st.maps || {})) {
    const t = m.tokens?.[e.tokenId];
    if (t) return { mapId, token: t };
  }
  return null;
}

/** Trefferpunkte – das Token ist maßgeblich (bleibt über Kämpfe hinweg erhalten). */
export function hpOf(st, e) {
  const t = tokenOf(st, e)?.token;
  const hp = t ? t.hp ?? e.hp : e.hp;
  const maxHp = t ? t.maxHp ?? e.maxHp : e.maxHp;
  return { hp: hp ?? maxHp ?? null, maxHp: maxHp ?? null, temp: e.tempHp || 0 };
}

export const creatureOf = (st, e) => (e?.creatureId ? st.creatures?.[e.creatureId] || null : null);
const isPc = (e) => e.kind === 'pc';
const alive = (e) => !e.dead;

// --- Schreiben: TP, Tod -----------------------------------------------------------------

function writeHp(tx, e, hp) {
  set(tx, E(e.id, 'hp'), hp);
  const t = tokenOf(tx.s, e);
  if (t) set(tx, ['maps', t.mapId, 'tokens', e.tokenId, 'hp'], hp);
}

function writeTemp(tx, e, temp) {
  set(tx, E(e.id, 'tempHp'), temp);
  const t = tokenOf(tx.s, e);
  if (t) set(tx, ['maps', t.mapId, 'tokens', e.tokenId, 'tempHp'], temp);
}

function setDead(tx, e, dead) {
  set(tx, E(e.id, 'dead'), dead);
  const t = tokenOf(tx.s, e);
  if (t) set(tx, ['maps', t.mapId, 'tokens', e.tokenId, 'dead'], dead);
  if (dead) {
    endConcentration(tx, e, null);
    for (const [pid, p] of Object.entries(tx.s.initiative.prompts)) if (p.entryId === e.id) del(tx, [...I, 'prompts', pid]);
  }
}

/** Offene Abfrage (Wurf eines Spielers); m: Meldung, als Text zusätzlich gespeichert wie im Protokoll. */
function prompt(tx, { m, ...p }) {
  const id = tx.uid();
  set(tx, [...I, 'prompts', id], { id, ...p, text: msgText(m), m });
}

// --- Teilnehmer --------------------------------------------------------------------------

/** Eintrag aus Kreatur/Token anlegen. Monster würfeln ihre Initiative sofort. */
export function addCombatant(tx, { name, kind = 'enemy', tokenId = null, creatureId = null, hp = null, maxHp = null, ac = null, init = null, rollInit = true } = {}) {
  const c = creatureId ? tx.s.creatures[creatureId] : null;
  const mod = c ? initiativeBonus(c) : 0;
  let ini = init;
  if (ini == null && rollInit && kind !== 'pc') ini = d(20) + mod;
  const id = tx.uid();
  const e = {
    id, name: name || c?.name || '?', kind, tokenId, creatureId,
    init: ini, mod,
    hp: hp ?? c?.hp ?? null, maxHp: maxHp ?? c?.hp ?? hp ?? null, tempHp: 0,
    ac: ac ?? (parseInt(c?.ac, 10) || null),
    conditions: {}, concentration: null, death: { s: 0, f: 0 }, stable: false, dead: false,
    reactionUsed: false,
    legendary: c && legendaryActions(c) ? { max: legendaryActions(c), used: 0 } : null,
    lr: c && legendaryResistance(c) ? { max: legendaryResistance(c), used: 0 } : null,
    recharge: {}, perDay: {}, regenBlocked: false,
  };
  set(tx, E(id), e);
  if (ini != null && kind !== 'pc') log(tx, msg('{name} würfelt Initiative: {roll} {mod} = {total}', { name: e.name, roll: ini - mod, mod: fmtMod(mod), total: ini }));
  return id;
}

export function removeCombatant(tx, id) {
  for (const [pid, p] of Object.entries(tx.s.initiative.prompts)) if (p.entryId === id) del(tx, [...I, 'prompts', pid]);
  if (tx.s.initiative.activeId === id) set(tx, [...I, 'activeId'], null);
  del(tx, E(id));
}

// --- Kampfablauf ---------------------------------------------------------------------------

/**
 * Initiative aller Gegner und NSCs (neu) würfeln – Knopf „Gegner würfeln“ vor dem Kampf. Jeder Wurf kommt ins Protokoll,
 * damit dort nicht ein älterer Wurf (z.B. vom verdeckten Setzen) stehen bleibt.
 */
export function rollEnemyInitiative(tx) {
  for (const e of entries(tx.s)) {
    if (isPc(e)) continue;
    const r = d(20);
    set(tx, E(e.id, 'init'), r + (e.mod || 0));
    log(tx, msg('{name} würfelt Initiative: {roll} {mod} = {total}', { name: e.name, roll: r, mod: fmtMod(e.mod || 0), total: r + (e.mod || 0) }));
  }
}

export function startCombat(tx) {
  const st = tx.s;
  for (const e of entries(st)) {
    if (e.init == null && !isPc(e)) {
      const r = d(20);
      set(tx, E(e.id, 'init'), r + (e.mod || 0));
      log(tx, msg('{name} würfelt Initiative: {roll} {mod} = {total}', { name: e.name, roll: r, mod: fmtMod(e.mod || 0), total: r + (e.mod || 0) }));
    }
  }
  const missing = entries(st).filter((e) => e.init == null).map((e) => e.name);
  if (missing.length) tx.notes.push(tr('Initiative fehlt noch: {names}', { names: missing.join(', ') }));
  const first = order(st).find(alive);
  set(tx, [...I, 'started'], true);
  set(tx, [...I, 'round'], 1);
  set(tx, [...I, 'activeId'], first?.id || null);
  log(tx, msg('⚔ Kampf beginnt – Runde 1'));
  if (first) startOfTurn(tx, first);
}

export function endCombat(tx) {
  set(tx, [...I, 'started'], false);
  set(tx, [...I, 'activeId'], null);
  set(tx, [...I, 'round'], 1);
  set(tx, [...I, 'prompts'], {});
  for (const e of entries(tx.s)) {
    set(tx, E(e.id, 'reactionUsed'), false);
    if (e.legendary) set(tx, E(e.id, 'legendary', 'used'), 0);
  }
  log(tx, msg('Kampf beendet'));
}

/**
 * Flucht (beim Szenenwechsel): Kampf beenden und den Tracker leeren – nichts wird in die nächste Szene mitgenommen.
 * Die Gegner bleiben mit ihren TP auf der Karte (die TP stehen auch an den Tokens), das Protokoll bleibt mit dem
 * Eintrag „Flucht“.
 */
export function fleeCombat(tx) {
  log(tx, msg('Flucht – Kampf beendet'));
  set(tx, I, { ...emptyCombat(), log: structuredClone(tx.s.initiative.log || []).slice(-LOG_MAX) });
}

/** Nächster Zug: Ende des aktuellen Zugs auswerten, nächsten Lebenden aktivieren, Zugbeginn auswerten. */
export function nextTurn(tx) {
  const st = tx.s;
  if (!st.initiative.started || !st.initiative.activeId) return startCombat(tx);
  const list = order(st);
  const cur = st.initiative.entries[st.initiative.activeId];
  if (cur) endOfTurn(tx, cur);
  let idx = list.findIndex((e) => e.id === st.initiative.activeId);
  let round = st.initiative.round || 1;
  for (let i = 0; i < list.length; i++) {
    idx++;
    if (idx >= list.length) {
      idx = 0;
      round++;
      set(tx, [...I, 'round'], round);
      log(tx, msg('— Runde {round} —', { round }));
    }
    const e = st.initiative.entries[list[idx].id];
    if (alive(e)) {
      set(tx, [...I, 'activeId'], e.id);
      startOfTurn(tx, e);
      break;
    }
  }
  trimLog(tx);
}

/** Einen Zug zurück (ohne Effekte erneut auszuwerten – zum Korrigieren). */
export function prevTurn(tx) {
  const st = tx.s;
  const list = order(st).filter(alive);
  if (!list.length) return;
  let idx = list.findIndex((e) => e.id === st.initiative.activeId);
  let round = st.initiative.round || 1;
  idx--;
  if (idx < 0) {
    idx = list.length - 1;
    round = Math.max(1, round - 1);
    set(tx, [...I, 'round'], round);
  }
  set(tx, [...I, 'activeId'], list[idx].id);
}

function trimLog(tx) {
  const l = tx.s.initiative.log;
  if (l.length > LOG_MAX) set(tx, [...I, 'log'], l.slice(-LOG_MAX));
}

function startOfTurn(tx, e) {
  const c = creatureOf(tx.s, e);
  log(tx, msg('▶ {name} ist am Zug', { name: e.name }));
  if (e.reactionUsed) set(tx, E(e.id, 'reactionUsed'), false);
  if (e.legendary?.used) set(tx, E(e.id, 'legendary', 'used'), 0);
  tickConditions(tx, e, 'start');
  // Aufladung (z.B. Odemwaffe 5–6): verbrauchte Fähigkeiten zu Zugbeginn neu würfeln
  if (c) {
    for (const a of parseActions(c).filter((x) => x.recharge)) {
      if (e.recharge?.[a.name] !== false) continue;
      const r = d(6);
      const ok = r >= a.recharge;
      set(tx, E(e.id, 'recharge', a.name), ok);
      const v = { name: e.name, action: a.name, roll: r };
      log(tx, ok ? msg('{name}: {action} aufladen – W6: {roll} → wieder bereit', v) : msg('{name}: {action} aufladen – W6: {roll} → noch nicht bereit', v));
    }
    const regen = regeneration(c);
    const { hp, maxHp } = hpOf(tx.s, e);
    if (regen && hp != null && hp > 0 && hp < maxHp) {
      if (e.regenBlocked) log(tx, msg('{name}: Regeneration wirkt diesen Zug nicht', { name: e.name }));
      else {
        writeHp(tx, e, Math.min(maxHp, hp + regen.amount));
        log(tx, msg('{name} regeneriert {n} TP', { name: e.name, n: Math.min(regen.amount, maxHp - hp) }));
      }
    }
    if (e.regenBlocked) set(tx, E(e.id, 'regenBlocked'), false);
  }
  const { hp } = hpOf(tx.s, e);
  if (isPc(e) && hp === 0 && !e.stable && !e.dead) {
    prompt(tx, { type: 'deathSave', entryId: e.id, m: msg('{name}: Todesrettungswurf (W20 – ab 10 Erfolg, 20 = 1 TP, 1 = zwei Fehlschläge)', { name: e.name }) });
  }
}

function endOfTurn(tx, e) {
  // Rettungswürfe „am Ende jedes seiner Züge“
  for (const [key, cond] of Object.entries(e.conditions || {})) {
    if (!cond.save) continue;
    const { ability, dc } = cond.save;
    const label = msg('{x}: {x2}-Rettungswurf SG {dc}', { x: condRef(key), x2: { ab: ability }, dc });
    if (isPc(e)) {
      prompt(tx, { type: 'save', entryId: e.id, cond: key, dc, ability, m: msg('{name} – {label} (Ende des Zuges)', { name: e.name, label }) });
    } else {
      const res = rollSave(tx, e, ability, dc);
      log(tx, msg('{name} – {label}: {result}', { name: e.name, label, result: res.m }));
      if (res.success) removeCondition(tx, e.id, key, true);
    }
  }
  tickConditions(tx, e, 'end');
}

/** Dauer in Runden herunterzählen; Ablauf am Anfang oder Ende des eigenen Zuges. */
function tickConditions(tx, e, when) {
  const cur = tx.s.initiative.entries[e.id];
  for (const [key, cond] of Object.entries(cur?.conditions || {})) {
    if (cond.rounds == null || (cond.ends || 'end') !== when) continue;
    const left = cond.rounds - 1;
    if (left <= 0) {
      removeCondition(tx, e.id, key, true);
      log(tx, msg('{name}: {cond} endet', { name: e.name, cond: condRef(key) }));
    } else {
      set(tx, E(e.id, 'conditions', key, 'rounds'), left);
    }
  }
}

// --- Würfe ---------------------------------------------------------------------------------

/** Rettungswurf einer Kreatur (Bonus aus dem Statblock, automatisches Scheitern bei Lähmung u.ä.). m: Ergebnis als Meldung. */
export function rollSave(tx, e, ability, dc) {
  if (autoFailsSave(e.conditions, ability)) {
    const m = msg('scheitert automatisch (Zustand)');
    return { success: false, text: msgText(m), m };
  }
  const c = creatureOf(tx.s, e);
  const bonus = c ? saveBonuses(c)[ability] : 0;
  const r = d20(bonus);
  const success = r.nat === 20 || (r.nat !== 1 && r.total >= dc);
  const v = { nat: r.nat, mod: fmtMod(bonus), total: r.total };
  const m = success ? msg('W20 {nat} {mod} = {total} → geschafft', v) : msg('W20 {nat} {mod} = {total} → misslungen', v);
  return { success, total: r.total, text: msgText(m), m };
}

// Hinweise von adjustDamage (rules5e.js) als Meldung
const DAMAGE_NOTE = { immun: () => msg('immun'), resistent: () => msg('resistent'), anfällig: () => msg('anfällig') };
const damageNote = (note) => msgList(String(note || '').split(', ').filter(Boolean).map((n) => DAMAGE_NOTE[n]?.() ?? n), ', ');

// --- Schaden & Heilung -------------------------------------------------------------------

/**
 * Schaden mit allen Regeln: Resistenz/Anfälligkeit/Immunität, temporäre TP, Konzentration, 0 TP
 * (Monster sterben; Spieler werden bewusstlos, Massivschaden tötet sofort, Schaden bei 0 TP = Fehlschlag).
 */
export function damage(tx, id, amount, type = null, { magical = false, crit = false } = {}) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  const c = creatureOf(tx.s, e);
  const defenses = c ? defensesOf(c) : e.defenses || {};
  const adj = adjustDamage(amount, type, defenses, { magical, petrified: !!e.conditions?.petrified });
  let rest = adj.amount;
  const { hp: hpBefore, maxHp, temp } = hpOf(tx.s, e);
  let absorbed = 0;
  if (temp > 0 && rest > 0) {
    absorbed = Math.min(temp, rest);
    rest -= absorbed;
    writeTemp(tx, e, temp - absorbed);
  }
  const hp0 = hpBefore ?? 0;
  const hpAfter = Math.max(0, hp0 - rest);
  if (hpBefore != null) writeHp(tx, e, hpAfter);
  const parts = [type && DAMAGE_TYPES[type] ? msg('{name} erleidet {amount} {type}-Schaden', { name: e.name, amount: adj.amount, type: { dmg: type } }) : msg('{name} erleidet {amount} Schaden', { name: e.name, amount: adj.amount })];
  if (adj.note) parts.push(adj.amount !== Number(amount) ? msg('({note}, statt {amount})', { note: damageNote(adj.note), amount }) : msg('({note})', { note: damageNote(adj.note) }));
  if (absorbed) parts.push(msg('– {n} von temporären TP abgefangen', { n: absorbed }));
  if (hpBefore != null) parts.push(msg('→ {hp}/{max} TP', { hp: hpAfter, max: maxHp ?? '?' }));
  log(tx, msgList(parts));

  const regen = c && regeneration(c);
  if (regen && type && regen.blockedBy.includes(type)) set(tx, E(id, 'regenBlocked'), true);

  // Konzentration
  if (adj.amount > 0 && e.concentration && hpAfter > 0) {
    const dc = concentrationDc(adj.amount);
    if (isPc(e)) prompt(tx, { type: 'concentration', entryId: id, dc, ability: 'con', m: msg('{name}: Konzentration auf „{concentration}“ halten – KO-Rettungswurf SG {dc}', { name: e.name, concentration: e.concentration, dc }) });
    else {
      const res = rollSave(tx, e, 'con', dc);
      log(tx, msg('{name} – Konzentration (SG {dc}): {result}', { name: e.name, dc, result: res.m }));
      if (!res.success) endConcentration(tx, e, msg('verloren'));
    }
  }

  if (hpBefore == null || hpAfter > 0 || rest <= 0) return;
  if (!isPc(e)) {
    if (!e.dead) {
      setDead(tx, e, true);
      log(tx, msg('☠ {name} ist besiegt', { name: e.name }));
    }
    return;
  }
  // Spielercharakter bei 0 TP
  const overflow = hp0 > 0 ? rest - hp0 : rest;
  if (maxHp && overflow >= maxHp) {
    setDead(tx, e, true);
    log(tx, msg('☠ {name} stirbt sofort (Massivschaden: {n} ≥ {max} TP-Maximum)', { name: e.name, n: overflow, max: maxHp }));
    return;
  }
  if (hp0 > 0) {
    endConcentration(tx, e, msg('bewusstlos'));
    addCondition(tx, id, 'unconscious', { silent: true });
    addCondition(tx, id, 'prone', { silent: true });
    set(tx, E(id, 'death'), { s: 0, f: 0 });
    set(tx, E(id, 'stable'), false);
    log(tx, msg('{name} geht zu Boden – bewusstlos, Todesrettungswürfe ab dem nächsten Zug', { name: e.name }));
  } else {
    const fails = (e.death?.f || 0) + (crit ? 2 : 1);
    set(tx, E(id, 'stable'), false);
    setDeathFails(tx, e, fails, crit ? msg('kritischer Treffer bei 0 TP: zwei Fehlschläge') : msg('Schaden bei 0 TP: ein Fehlschlag'));
  }
}

function setDeathFails(tx, e, fails, why) {
  set(tx, E(e.id, 'death', 'f'), Math.min(3, fails));
  log(tx, msg('{name}: {why} ({n}/3)', { name: e.name, why, n: Math.min(3, fails) }));
  if (fails >= 3) {
    setDead(tx, e, true);
    log(tx, msg('☠ {name} ist tot', { name: e.name }));
  }
}

export function heal(tx, id, amount) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  const { hp, maxHp } = hpOf(tx.s, e);
  if (e.dead && isPc(e)) {
    log(tx, msg('{name} ist tot – Heilung wirkt nicht (nur Wiederbelebung)', { name: e.name }));
    return;
  }
  const before = hp ?? 0;
  const after = maxHp != null ? Math.min(maxHp, before + n) : before + n;
  writeHp(tx, e, after);
  if (e.dead) setDead(tx, e, false);
  log(tx, msg('{name} wird um {n} TP geheilt → {hp}/{max} TP', { name: e.name, n: after - before, hp: after, max: maxHp ?? '?' }));
  if (before === 0 && after > 0 && isPc(e)) {
    removeCondition(tx, id, 'unconscious', true);
    set(tx, E(id, 'death'), { s: 0, f: 0 });
    set(tx, E(id, 'stable'), false);
    for (const [pid, p] of Object.entries(tx.s.initiative.prompts)) if (p.entryId === id && p.type === 'deathSave') del(tx, [...I, 'prompts', pid]);
    log(tx, msg('{name} ist wieder bei Bewusstsein (liegt noch am Boden)', { name: e.name }));
  }
}

/** Temporäre TP stapeln sich nicht – der höhere Wert gilt. */
export function setTempHp(tx, id, amount) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  const cur = e.tempHp || 0;
  if (n <= cur) {
    log(tx, msg('{name} behält {cur} temporäre TP (stapeln sich nicht, {n} ist nicht mehr)', { name: e.name, cur, n }));
    return;
  }
  writeTemp(tx, e, n);
  log(tx, msg('{name} erhält {n} temporäre TP', { name: e.name, n }));
}

/** TP direkt setzen (Korrektur) – ohne Regelauswertung. */
export function setHp(tx, id, hp) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  writeHp(tx, e, hp);
}

// --- Todesrettungswürfe ----------------------------------------------------------------

/** nat: Ergebnis des W20 (ohne Modifikator). */
export function deathSave(tx, id, nat) {
  const e = tx.s.initiative.entries[id];
  if (!e || e.dead) return;
  const death = { s: e.death?.s || 0, f: e.death?.f || 0 };
  if (nat === 20) {
    writeHp(tx, e, 1);
    removeCondition(tx, id, 'unconscious', true);
    set(tx, E(id, 'death'), { s: 0, f: 0 });
    log(tx, msg('{name}: Todesrettungswurf 20 – kommt mit 1 TP zu sich!', { name: e.name }));
    return;
  }
  if (nat === 1) return setDeathFails(tx, e, death.f + 2, msg('Todesrettungswurf 1 – zwei Fehlschläge'));
  if (nat < 10) return setDeathFails(tx, e, death.f + 1, msg('Todesrettungswurf {nat} – Fehlschlag', { nat }));
  const s = death.s + 1;
  set(tx, E(id, 'death', 's'), Math.min(3, s));
  log(tx, msg('{name}: Todesrettungswurf {nat} – Erfolg ({n}/3)', { name: e.name, nat, n: Math.min(3, s) }));
  if (s >= 3) {
    set(tx, E(id, 'stable'), true);
    log(tx, msg('{name} ist stabil (bewusstlos, 0 TP)', { name: e.name }));
  }
}

export function stabilize(tx, id) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  set(tx, E(id, 'stable'), true);
  set(tx, E(id, 'death'), { s: 0, f: 0 });
  for (const [pid, p] of Object.entries(tx.s.initiative.prompts)) if (p.entryId === id && p.type === 'deathSave') del(tx, [...I, 'prompts', pid]);
  log(tx, msg('{name} wurde stabilisiert', { name: e.name }));
}

// --- Zustände & Konzentration ------------------------------------------------------------

/**
 * Zustand hinzufügen. opts: rounds (null = bis aufgehoben), ends ('start' | 'end' des eigenen Zuges),
 * save ({ ability, dc } – Rettungswurf am Ende jedes Zuges), level (Erschöpfung), note.
 */
export function addCondition(tx, id, key, { rounds = null, ends = 'end', save = null, level = null, note = '', silent = false } = {}) {
  const e = tx.s.initiative.entries[id];
  if (!e || !CONDITIONS[key]) return;
  const c = creatureOf(tx.s, e);
  if (c && conditionImmunities(c).includes(key)) {
    log(tx, msg('{name} ist immun gegen „{cond}“', { name: e.name, cond: condRef(key) }));
    return;
  }
  const c0 = { rounds: rounds ?? null, ends, save: save || null, note: note || '' };
  if (key === 'exhaustion') c0.level = Math.max(1, Math.min(6, level || (e.conditions?.exhaustion?.level || 0) + 1));
  set(tx, E(id, 'conditions', key), c0);
  if (!silent) {
    const extra = [c0.level ? msg('Stufe {level}', { level: c0.level }) : '', rounds ? (rounds === 1 ? msg('1 Runde') : msg('{rounds} Runden', { rounds })) : '', save ? msg('RW {x} SG {dc} am Zugende', { x: { ab: save.ability }, dc: save.dc }) : ''].filter(Boolean);
    log(tx, extra.length ? msg('{name}: {cond} ({extra})', { name: e.name, cond: condRef(key), extra: msgList(extra, ', ') }) : msg('{name}: {cond}', { name: e.name, cond: condRef(key) }));
  }
  if (key === 'exhaustion' && c0.level >= 6) {
    setDead(tx, e, true);
    log(tx, msg('☠ {name} stirbt an Erschöpfung (Stufe 6)', { name: e.name }));
  }
  if (CONDITIONS[key].incap && tx.s.initiative.entries[id].concentration) endConcentration(tx, tx.s.initiative.entries[id], msg('kampfunfähig'));
}

export function removeCondition(tx, id, key, silent = false) {
  const e = tx.s.initiative.entries[id];
  if (!e?.conditions?.[key]) return;
  del(tx, E(id, 'conditions', key));
  if (!silent) log(tx, msg('{name}: {cond} aufgehoben', { name: e.name, cond: condRef(key) }));
}

export function setConcentration(tx, id, spell) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  if (!spell) return endConcentration(tx, e, 'beendet');
  if (isIncapacitated(e.conditions)) {
    log(tx, msg('{name} ist kampfunfähig und kann sich nicht konzentrieren', { name: e.name }));
    return;
  }
  if (e.concentration) log(tx, msg('{name} beendet die Konzentration auf „{spell}“', { name: e.name, spell: e.concentration }));
  set(tx, E(id, 'concentration'), spell);
  log(tx, msg('{name} konzentriert sich auf „{spell}“', { name: e.name, spell }));
}

/** Konzentration endet. why: 'beendet' (von Hand), eine Meldung mit dem Grund oder null (ohne Protokoll). */
function endConcentration(tx, e, why) {
  const cur = tx.s.initiative.entries[e.id];
  if (!cur?.concentration) return;
  const spell = cur.concentration;
  set(tx, E(e.id, 'concentration'), null);
  if (why === 'beendet') log(tx, msg('{name}: Konzentration auf „{spell}“ beendet', { name: e.name, spell }));
  else if (why) log(tx, msg('{name}: Konzentration auf „{spell}“ endet ({why})', { name: e.name, spell, why }));
}

// --- Abfragen (Würfe der Spieler) ---------------------------------------------------------

/** Abfrage auflösen: outcome 'success' | 'fail' | Zahl (W20 bei Todesrettungswurf). */
export function resolvePrompt(tx, pid, outcome) {
  const p = tx.s.initiative.prompts[pid];
  if (!p) return;
  del(tx, [...I, 'prompts', pid]);
  const e = tx.s.initiative.entries[p.entryId];
  if (!e) return;
  if (p.type === 'deathSave') {
    const nat = typeof outcome === 'number' ? outcome : outcome === 'success' ? 10 : 9;
    return deathSave(tx, e.id, nat);
  }
  if (p.type === 'concentration') {
    if (outcome === 'success') log(tx, msg('{name} hält die Konzentration (SG {dc})', { name: e.name, dc: p.dc }));
    else endConcentration(tx, e, msg('Rettungswurf SG {dc} misslungen', { dc: p.dc }));
    return;
  }
  if (p.type === 'save') {
    if (outcome === 'success') {
      removeCondition(tx, e.id, p.cond, true);
      log(tx, msg('{name} schafft den Rettungswurf – {cond} endet', { name: e.name, cond: condRef(p.cond) }));
    } else {
      log(tx, msg('{name} scheitert – {cond} bleibt', { name: e.name, cond: condRef(p.cond) }));
    }
  }
}

// --- Ressourcen ----------------------------------------------------------------------------

export function toggleReaction(tx, id) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  const used = !e.reactionUsed;
  set(tx, E(id, 'reactionUsed'), used);
  if (used) log(tx, msg('{name} nutzt seine Reaktion', { name: e.name }));
}

export function useLegendary(tx, id, delta = 1) {
  const e = tx.s.initiative.entries[id];
  if (!e?.legendary) return;
  const used = Math.max(0, Math.min(e.legendary.max, e.legendary.used + delta));
  set(tx, E(id, 'legendary', 'used'), used);
  if (delta > 0) log(tx, msg('{name}: legendäre Aktion ({n} übrig)', { name: e.name, n: e.legendary.max - used }));
}

export function useLegendaryResistance(tx, id) {
  const e = tx.s.initiative.entries[id];
  if (!e?.lr || e.lr.used >= e.lr.max) return;
  const used = e.lr.used + 1;
  set(tx, E(id, 'lr', 'used'), used);
  log(tx, msg('{name} nutzt Legendäre Resistenz und schafft den Rettungswurf ({n} übrig)', { name: e.name, n: e.lr.max - used }));
}

/** Aufladbare Fähigkeit benutzen (ist dann bis zum erfolgreichen W6 zu Zugbeginn verbraucht). */
export function useRecharge(tx, id, name) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  set(tx, E(id, 'recharge', name), false);
  log(tx, msg('{name} setzt {action} ein – lädt sich zu Zugbeginn wieder auf', { name: e.name, action: name }));
}

export function usePerDay(tx, id, name, max) {
  const e = tx.s.initiative.entries[id];
  if (!e) return;
  const used = Math.min(max, (e.perDay?.[name] || 0) + 1);
  set(tx, E(id, 'perDay', name), used);
  log(tx, msg('{name} setzt {action} ein ({left}/{max} übrig)', { name: e.name, action: name, left: max - used, max }));
}

/** Hinweise zum Zug einer Kreatur (für die Anzeige, nicht gespeichert). */
export function turnHints(st, e) {
  const hints = [];
  const { hp } = hpOf(st, e);
  if (isIncapacitated(e.conditions)) hints.push(tr('Kampfunfähig – keine Aktionen, keine Reaktionen'));
  if (e.conditions?.prone) hints.push(tr('Liegt am Boden – Aufstehen kostet die halbe Bewegungsrate'));
  if (e.conditions?.grappled || e.conditions?.restrained) hints.push(tr('Bewegungsrate 0'));
  if (e.concentration) hints.push(tr('Konzentriert sich auf „{spell}“', { spell: e.concentration }));
  if (isPc(e) && hp === 0 && !e.dead) hints.push(e.stable ? tr('Stabil, bewusstlos') : tr('Todesrettungswürfe: {s} Erfolge, {f} Fehlschläge', { s: e.death?.s || 0, f: e.death?.f || 0 }));
  return hints;
}
