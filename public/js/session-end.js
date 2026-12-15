// „Beenden“ beim Spielen: ein Dialog mit Häkchen statt der Browser-Rückfragen – offene Szenen weiterschieben, Anzeigen
// pausieren, Kampf beenden, nächste Session aktiv setzen. Die Wahl merkt sich jedes Gerät. Wie bisher (Runde 1) bleiben
// die Notizen des Abends in der gespielten Session (Nachbereitung), und die gespielte Session ist danach nicht mehr aktiv
// – außer man wählt die nächste.
import { h, uid } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { carryOverOps, playedDoneOps, sceneCounts } from '../../shared/sessions.js';
import * as Combat from './combat.js';

/** Gemerkte Wahl je Gerät (localStorage). */
export const END_PREFS_KEY = 'tf:end-session';
/** Vorbelegung ohne gemerkte Wahl: weiterschieben, Anzeigen pausieren, Kampf beenden – die nächste Session nicht. */
export const END_DEFAULTS = { carry: true, pause: true, combat: true, next: false };

/** Gemerkte Wahl lesen (unbrauchbare Werte fallen auf die Vorbelegung). */
export function readEndPrefs(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(END_PREFS_KEY) || '{}');
    return Object.fromEntries(Object.entries(END_DEFAULTS).map(([k, d]) => [k, typeof v?.[k] === 'boolean' ? v[k] : d]));
  } catch {
    return { ...END_DEFAULTS };
  }
}
export function saveEndPrefs(prefs, storage = globalThis.localStorage) {
  try {
    storage?.setItem(END_PREFS_KEY, JSON.stringify(Object.fromEntries(Object.keys(END_DEFAULTS).map((k) => [k, !!prefs[k]]))));
  } catch {
    /* ohne Speicher gilt beim nächsten Mal wieder die Vorbelegung */
  }
}

/** Nächste geplante Session desselben Abenteuers (wie beim Weiterschieben) oder null. */
export function laterSession(st, sid) {
  const s = st?.sessions?.[sid];
  if (!s) return null;
  return Object.values(st.sessions).filter((x) => x.adventureId === s.adventureId && x.id !== sid && (x.order ?? 0) > (s.order ?? 0) && x.status !== 'done').sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0] || null;
}

/**
 * Was der Dialog anbietet: Zahl der offenen Szenen, läuft ein Kampf, zeigen die Anzeigen etwas, nächste Session (oder
 * null – dann legt das Weiterschieben eine an).
 */
export function endOptions(st, sid) {
  const d = st?.display || {};
  return {
    // offen = nie begonnen (wandert ggf. weiter); gespielt = erledigt oder im Spiel begonnen
    ...sceneCounts(st, sid),
    combat: !!st?.initiative?.started,
    round: st?.initiative?.round || 1,
    displays: !!((d.table?.mapId && !d.table?.blackout) || (d.player?.mode && d.player.mode !== 'blank')),
    next: laterSession(st, sid),
  };
}

/**
 * Ops für „Session beenden“. choice: { carry, pause, combat, next } (Häkchen). Liefert { ops, next, target }:
 * next = ID der danach aktiven Session (oder null), target = Ziel-Session des Weiterschiebens (oder null).
 */
export function endSessionOps(st, sid, choice = {}, { newId = uid, now = Date.now() } = {}) {
  const s = st?.sessions?.[sid];
  if (!s) return { ops: [], next: null, target: null };
  // Begonnene Szenen gelten als gespielt – zuerst markieren, damit das Weiterschieben nur wirklich offene nimmt
  const ops = playedDoneOps(st, sid);
  let target = null;
  if (choice.carry) {
    const played = new Set(ops.map((o) => o.p[3]));
    const view = played.size ? { ...st, sessions: { ...st.sessions, [sid]: { ...s, scenes: Object.fromEntries(Object.entries(s.scenes || {}).map(([k, x]) => [k, played.has(k) ? { ...x, status: 'done' } : x])) } } } : st;
    const r = carryOverOps(view, sid, newId, now);
    if (r) {
      // Welche Session danach aktiv ist, entscheidet unten das Häkchen „nächste Session“
      ops.push(...r.ops.filter((op) => !(op.p[0] === 'display' && op.p[1] === 'sessionId')));
      target = r.target;
    }
  }
  ops.push({ t: 'set', p: ['sessions', sid, 'status'], v: 'done' }, { t: 'set', p: ['sessions', sid, 'endedAt'], v: now });
  if (choice.pause) {
    // Pausenbildschirm auf dem Spieltisch, Spieler-Display leer
    ops.push({ t: 'set', p: ['display', 'table', 'blackout'], v: true }, { t: 'merge', p: ['display', 'player'], v: { mode: 'blank', sceneId: null } });
  }
  if (choice.combat && st.initiative?.started) {
    const tx = Combat.begin(st);
    Combat.endCombat(tx);
    ops.push(...tx.ops);
  }
  // Licht und LED-Stimmung der letzten Szene gelten nach dem Abend nicht weiter
  if (st.display?.sceneSetup) ops.push({ t: 'set', p: ['display', 'sceneSetup'], v: null });
  const next = choice.next ? target || laterSession(st, sid)?.id || null : null;
  if (next) {
    ops.push({ t: 'set', p: ['display', 'sessionId'], v: next });
    // wie die Auswahl der aktiven Session (dm.js setSession): eine geplante gilt dann als laufend
    const planned = st.sessions[next] ? st.sessions[next].status === 'planned' : true;
    if (planned) ops.push({ t: 'set', p: ['sessions', next, 'status'], v: 'active' });
  } else if (st.display?.sessionId === sid) ops.push({ t: 'set', p: ['display', 'sessionId'], v: null });
  return { ops, next, target };
}

/**
 * Dialog „Session beenden“ (App-Dialog wie prompt2 in util.js: dialog.modal mit Formular). Liefert die Wahl
 * { carry, pause, combat, next } oder null (abgebrochen).
 */
export function askEndSession(st, sid) {
  const s = st.sessions[sid];
  const o = endOptions(st, sid);
  const prefs = readEndPrefs();
  return new Promise((resolve) => {
    const box = (on, disabled = false) => h('input', { type: 'checkbox', checked: on && !disabled, disabled });
    const carry = box(prefs.carry, !o.open);
    const pause = box(prefs.pause);
    const combat = box(prefs.combat, !o.combat);
    const next = box(prefs.next);
    const nextLabel = h('span');
    const nextHint = h('span.end-hint');
    const row = (input, label, hint, extra = {}) => h('label.end-opt', { class: input.disabled ? 'disabled' : '', ...extra }, input, h('span.end-label', label), hint ? h('span.end-hint', hint) : null);
    // Welche Session danach aktiv werden kann: die nächste geplante – oder die, die das Weiterschieben anlegt
    const paintNext = () => {
      const willCreate = !o.next && carry.checked;
      const possible = !!o.next || willCreate;
      next.disabled = !possible;
      next.closest('.end-opt')?.classList.toggle('disabled', !possible);
      nextLabel.textContent = o.next ? tr('„{name}“ als aktive Session setzen', { name: o.next.name }) : tr('Nächste Session aktiv setzen');
      nextHint.textContent = !possible
        ? tr('Keine weitere Session geplant – danach ist keine Session aktiv.')
        : willCreate
          ? tr('Die neue Session, die das Weiterschieben anlegt. Sonst ist danach keine Session aktiv.')
          : tr('Beim nächsten „Spielen“ geht es dort weiter. Sonst ist danach keine Session aktiv.');
    };
    carry.addEventListener('change', paintNext);
    const okBtn = h('button.primary', { type: 'submit', value: 'ok' }, icon('check'), tr(' Beenden & nachbereiten'));
    const dlg = h(
      'dialog.modal.end-dialog',
      h(
        'form',
        { method: 'dialog' },
        // Kurzer Titel, der Name darunter (Namen beginnen oft selbst mit „Session …“)
        h('h3', tr('Session beenden?')),
        h('p.end-name', h('strong', tr('„{name}“', { name: s.name }))),
        h('p.small.muted', tr('Danach geht es zur Nachbereitung. Die Notizen dieses Abends bleiben dort.')),
        h('p.small.end-count', tr('Gespielt: {n} Szenen', { n: o.played }), ' · ', o.open ? tr('noch offen: {n}', { n: o.open }) : tr('keine offen')),
        h(
          'div.end-opts',
          row(
            carry,
            o.open ? tr('{n} offene Szenen in die nächste Session schieben', { n: o.open }) : tr('Offene Szenen weiterschieben'),
            o.open ? (o.next ? tr('Ihre Planung wandert an den Anfang von „{name}“.', { name: o.next.name }) : tr('Ihre Planung wandert in eine neue Session.')) : tr('Keine offenen Szenen.'),
          ),
          row(pause, tr('Anzeigen pausieren'), o.displays ? tr('Spieltisch verdunkeln (Pausenbildschirm), Spieler-Display leeren.') : tr('Spieltisch verdunkeln, Spieler-Display leeren – zeigen gerade ohnehin nichts.')),
          o.combat ? row(combat, tr('Kampf beenden'), tr('Der Kampf läuft noch (Runde {n}). Teilnehmer und Protokoll bleiben.', { n: o.round })) : null,
          h('label.end-opt', next, nextLabel, nextHint),
        ),
        // „Abbrechen“ ist kein Absende-Knopf, damit Enter immer „Beenden“ auslöst (wie in prompt2)
        h('div.row.end.end-foot', h('button', { type: 'button', onclick: () => dlg.close('cancel') }, tr('Abbrechen')), okBtn),
      ),
    );
    paintNext();
    dlg.addEventListener('close', () => {
      const ok = dlg.returnValue === 'ok';
      dlg.remove();
      if (!ok) return resolve(null);
      // Gemerkt wird nur, was zur Wahl stand – ein ausgegrautes Häkchen ändert die gemerkte Wahl nicht
      const choice = { carry: !carry.disabled && carry.checked, pause: pause.checked, combat: !combat.disabled && combat.checked, next: !next.disabled && next.checked };
      saveEndPrefs({ carry: carry.disabled ? prefs.carry : carry.checked, pause: pause.checked, combat: o.combat ? combat.checked : prefs.combat, next: next.disabled ? prefs.next : next.checked });
      resolve(choice);
    });
    document.body.append(dlg);
    dlg.showModal();
    okBtn.focus();
  });
}
