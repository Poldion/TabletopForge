// Stegreif beim Spielen, ohne den Spielmodus zu verlassen:
// - „Karte erzeugen“: Generator-Dialog des Kartenbauers (Art und Eckdaten) → die Karte entsteht und wird übernommen
//   (Kartenbauer ohne Anzeige, mb-editor.js opts.auto) → neue Stegreif-Szene mit dieser Karte → auf den Spieltisch.
//   Ein kleiner Dialog zeigt dabei, was gerade passiert.
// - „Zufallsbegegnung würfeln“: ohne KI und ohne Internet aus den Kreaturen der Kampagne (random-encounter.js) – als
//   Begegnung in die Szene, auf Wunsch gleich verdeckt setzen und in den Kampf.
import { h, fill, uid, toast } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { newMap } from './components.js';
import { putOnTable } from './table-view.js';
import { GENERATORS } from './gen/index.js';
import { DIFFICULTIES, crToXp } from './encounter.js';
import { TERRAINS, terrainFromText, rollEncounter } from './random-encounter.js';
import { crLabel } from './monster-names-de.js';
import { inAdventure, membershipOp } from '../../shared/scope.js';
import { presentMembers } from '../../shared/sessions.js';

// Je Gerät gemerkt: zuletzt erzeugte Kartenart samt Eckdaten, Gelände und Schwierigkeit der Zufallsbegegnung
const GEN_KEY = 'tf:improvise-gen';
const DICE_KEY = 'tf:improvise-dice';
const load = (key) => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
const store = (key, v) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ohne Speicher gilt beim nächsten Mal die Vorgabe */
  }
};
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms)); // Anzeige erst zeichnen lassen, dann rechnen

/**
 * Name einer erzeugten Karte: eingetragener Name, sonst die gewählte Art („Waldlichtung“, „Zauberturm“), sonst der Name
 * des Generators. Ohne DOM.
 */
export function genMapName(kind, params = {}) {
  const g = GENERATORS[kind];
  if (!g) return tr('Neue Karte');
  if (typeof params.name === 'string' && params.name.trim()) return params.name.trim().slice(0, 60);
  if (kind === 'region') return tr('Reisekarte');
  const keys = ['archetype', 'type', 'pattern', 'quarter', ...(kind === 'settlement' ? ['size'] : [])];
  for (const key of keys) {
    const p = g.params.find((q) => q.key === key && q.type === 'choice');
    const label = p?.options().find(([v]) => v === params[key])?.[1];
    // kurze Namen der Art übernehmen, lange Beschreibungen („Verzweigt entlang eines Bachs“) nicht
    const short = label && label.replace(/\s*\(.*\)\s*$/, '');
    if (short && short.length <= 24) return short;
  }
  return g.label();
}

/** Kleiner Fortschritts-Dialog mit Schritten. step(i) markiert den laufenden Schritt, fail(text) zeigt den Fehler. */
function progressDialog(title, steps) {
  const items = steps.map((s) => h('li.gen-step', h('span.gen-step-mark'), h('span', s)));
  const bar = h('div.gen-bar', h('i'));
  const msg = h('p.small.new-status', { role: 'status', 'aria-live': 'polite' });
  const foot = h('div.row.end.new-foot');
  let busy = true;
  const dlg = h('dialog.modal.new-dialog.gen-progress', { 'aria-label': title }, h('h3.new-title', title), h('ol.gen-steps', items), bar, msg, foot);
  // Während die Karte entsteht, schließt Esc den Dialog nicht (die Arbeit liefe sonst unsichtbar weiter)
  dlg.addEventListener('cancel', (e) => busy && e.preventDefault());
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return {
    step(i) {
      items.forEach((li, k) => {
        li.classList.toggle('done', k < i);
        li.classList.toggle('now', k === i);
      });
    },
    done() {
      busy = false;
      dlg.close();
    },
    fail(text, actions = []) {
      busy = false;
      bar.hidden = true;
      items.forEach((li) => li.classList.contains('now') && li.classList.add('failed'));
      msg.textContent = text;
      msg.classList.add('error');
      fill(foot, ...actions, h('button.primary', { type: 'button', onclick: () => dlg.close() }, tr('Schließen')));
    },
  };
}

/**
 * Stegreif › Karte erzeugen. ctx: Spiel-Kontext (sync, cid, openMap, showPanel, go). addScene(mapId, title): neue
 * Stegreif-Szene mit der Karte hinter der aktuellen (play-scenes.js); liefert false ohne aktive Session.
 */
export async function generateMapToTable(ctx, addScene) {
  const { sync, cid } = ctx;
  const T = await import('./mb-templates.js');
  const last = load(GEN_KEY);
  // Eigener Einleitungstext: Im Spiel entsteht eine neue Karte – der Standardtext („ersetzt den Inhalt dieser Karte“)
  // gilt nur im Kartenbauer
  const withSession = !!sync.state.sessions?.[sync.state.display?.sessionId];
  const intro = withSession
    ? tr('Es entsteht eine neue Karte aus wenigen Eckdaten. Sie kommt als Stegreif-Szene hinter die aktuelle und liegt gleich auf dem Spieltisch; die bisherige Karte bleibt unverändert.')
    : tr('Es entsteht eine neue Karte aus wenigen Eckdaten. Sie liegt gleich auf dem Spieltisch; die bisherige Karte bleibt unverändert.');
  // Generatoren aus Asset-Packs vorher laden – sonst fiele eine zuletzt gewählte Pack-Kartenart auf „outdoor“ zurück
  await (await import('./mb-packs.js')).loadPacks();
  const pick = await T.askGenerate(GENERATORS[last.kind] ? last.kind : 'outdoor', last.params || {}, { intro });
  if (!pick) return;
  store(GEN_KEY, { kind: pick.kind, params: { ...(last.params || {}), [pick.kind]: pick.params } });
  const name = genMapName(pick.kind, pick.params);
  const prog = progressDialog(tr('Karte erzeugen'), [tr('Karte wird erzeugt …'), tr('Kartenbild wird übernommen …'), tr('Stegreif-Szene und Spieltisch')]);
  prog.step(0);
  await tick(60);
  let mapId = null;
  try {
    const adv = sync.state.sessions?.[sync.state.display?.sessionId]?.adventureId;
    const m = { ...newMap({ id: null, name }, 'battle'), built: true, ...(adv && sync.state.adventures?.[adv] ? { adventureIds: [adv] } : {}) };
    mapId = m.id;
    await T.reserveTemplate(m.id, `gen:${pick.kind}:${JSON.stringify(pick.params)}`);
    sync.set(['maps', m.id], m);
    // Karte sofort an den Server (nicht erst nach der Sammelpause): das Übernehmen speichert gleich ihren Bauplan, und
    // das nimmt der Server nur für eine Karte an, die er schon kennt
    sync.flush?.();
    prog.step(1);
    await tick();
    // Der Kartenbauer richtet die Karte ein und übernimmt das Kartenbild – ohne angezeigt zu werden
    const { createBuilderView } = await import('./mb-editor.js');
    const ok = await new Promise((resolve) => createBuilderView({ sync, cid, go: () => {}, play: () => {} })(m.id, { auto: resolve }));
    if (!ok || !sync.state.maps[m.id]?.assetId) throw new Error(tr('Das Kartenbild konnte nicht übernommen werden.'));
    prog.step(2);
    await tick();
    const inScene = addScene(m.id, tr('Stegreif: {name}', { name }));
    ctx.openMap?.(m.id);
    putOnTable(sync, m.id, { blackout: false });
    if (inScene) ctx.showPanel?.('scene');
    prog.done();
    toast(inScene ? tr('„{name}“ liegt auf dem Spieltisch – als neue Stegreif-Szene.', { name }) : tr('„{name}“ liegt auf dem Spieltisch. Ohne aktive Session entsteht keine Szene.', { name }), 4500);
  } catch (err) {
    const open = mapId && sync.state.maps[mapId] ? [h('button', { type: 'button', onclick: () => ctx.go?.(`builder/${mapId}`) }, icon('pen'), tr(' Im Kartenbauer öffnen'))] : [];
    prog.fail(tr('Karte erzeugen hat nicht geklappt: {message}', { message: err?.message || String(err) }), open);
  }
}

// --- Zufallsbegegnung würfeln (ohne KI) ---------------------------------------------------------------------------

/**
 * Dialog „Zufallsbegegnung würfeln“. onCreated(encId, { fight }) nach dem Übernehmen – fight: gleich verdeckt setzen
 * und in den Kampf. advId: Abenteuer der Session (Begegnung und Gegner gehören danach dazu).
 */
export function openDiceEncounter(sync, { advId = null, onCreated, offerFight = true } = {}) {
  const S = () => sync.state;
  const prefs = load(DICE_KEY);
  const tableMap = S().maps?.[S().display?.table?.mapId];
  const guess = terrainFromText(tableMap?.name);
  const terrain = h('select', Object.entries(TERRAINS).map(([k, l]) => h('option', { value: k }, l())));
  terrain.value = guess !== 'any' ? guess : TERRAINS[prefs.terrain] ? prefs.terrain : 'any';
  const target = h('select', DIFFICULTIES.slice(1).map((d) => h('option', { value: d.key }, d.name)));
  target.value = DIFFICULTIES.some((d) => d.key === prefs.target && d.key !== 'trivial') ? prefs.target : 'medium';
  const levels0 = presentMembers(S()).map((m) => Math.max(1, Math.min(20, Number(m.level) || 1)));
  const size = h('input', { type: 'number', min: 1, max: 10, value: 4, 'aria-label': tr('Charaktere') });
  const level = h('input', { type: 'number', min: 1, max: 20, value: 1, 'aria-label': tr('Stufe') });
  const levels = () => (levels0.length ? levels0 : Array(Math.max(1, Math.min(10, Number(size.value) || 4))).fill(Math.max(1, Math.min(20, Number(level.value) || 1))));
  const own = Object.values(S().creatures || {}).filter((c) => c.kind !== 'npc');
  const preview = h('div.dice-result', { 'aria-live': 'polite' });
  const foot = h('div.row.end.new-foot');
  let plan = null;

  const roll = () => {
    plan = rollEncounter(S().creatures, { levels: levels(), target: target.value, terrain: terrain.value });
    plan.levels = levels();
    plan.terrain = terrain.value;
    plan.target = target.value;
    store(DICE_KEY, { terrain: terrain.value, target: target.value });
    paint();
  };
  const tName = () => TERRAINS[terrain.value]();
  const paint = () => {
    const st = S();
    const { items, result, fits, fit, range, counts } = plan;
    if (fit === 'none') {
      fill(
        preview,
        h(
          'p.notice.dice-none',
          icon('alert'),
          ' ',
          counts.withCr
            ? tr('Keine deiner {n} Kreaturen passt zu Gruppe und Schwierigkeit (gebraucht: HG {min} bis {max}). Lege passende Monster unter Kreaturen an oder importiere sie (der Import braucht Internet).', { n: counts.withCr, min: crLabel(range[0]), max: crLabel(range[1]) })
            : tr('Keine deiner Kreaturen hat einen Herausforderungsgrad. Lege unter Kreaturen Monster an oder importiere sie (der Import braucht Internet).'),
        ),
      );
    } else {
      const diff = result?.difficulty;
      fill(
        preview,
        h('ul.dice-list', items.map((it) => h('li', h('b', `${it.count}× `), st.creatures?.[it.creatureId]?.name || it.name, h('span.muted', tr(' (HG {cr}, {xp} EP)', { cr: it.cr, xp: crToXp(it.cr) }))))),
        diff ? h('div.row.dice-diff', h('span.enc-badge', { style: { background: diff.color } }, diff.name), h('span.small.muted.grow', tr('{adjusted} angepasste EP für {n} Charaktere der Stufe {levels}', { adjusted: result.adjusted, n: plan.levels.length, levels: [...new Set(plan.levels)].join('/') }))) : null,
        fit === 'neutral' ? h('p.small.dice-note', tr('Keine deiner Kreaturen passt erkennbar zu „{terrain}“ – gewürfelt aus Kreaturen ohne festes Gelände.', { terrain: tName() })) : null,
        fit === 'other' ? h('p.small.dice-note', tr('Keine deiner Kreaturen passt zu „{terrain}“ – gewürfelt aus allen mit passender Stufe.', { terrain: tName() })) : null,
        fits ? null : h('p.small.dice-note', tr('Passt nicht ganz zur gewünschten Schwierigkeit – dafür gibt es zu wenige passende Kreaturen. Im Planer kannst du die Anzahl noch ändern.')),
      );
    }
    const can = fit !== 'none' && items.length;
    fill(
      foot,
      h('button', { type: 'button', onclick: () => dlg.close() }, tr('Abbrechen')),
      h('button', { type: 'button', onclick: roll }, icon('d20'), tr(' Neu würfeln')),
      can ? h(offerFight ? 'button' : 'button.primary', { type: 'button', onclick: () => accept(false) }, icon('check'), tr(' In die Szene')) : null,
      can && offerFight ? h('button.primary', { type: 'button', title: tr('Gegner verdeckt auf die Tischkarte setzen und mit der Gruppe in den Kampf'), onclick: () => accept(true) }, icon('swords'), tr(' Verdeckt setzen & Kampf')) : null,
    );
  };

  function accept(fight) {
    const st = S();
    const ops = [];
    const adv = advId && st.adventures?.[advId] ? advId : null;
    for (const it of plan.items) if (adv && st.creatures?.[it.creatureId] && !inAdventure(st.creatures[it.creatureId], adv)) ops.push(membershipOp(st, 'creatures', it.creatureId, adv, true));
    const id = uid();
    const diff = plan.result?.difficulty;
    const name = plan.terrain === 'any' ? tr('Zufallsbegegnung') : tr('Zufallsbegegnung: {terrain}', { terrain: TERRAINS[plan.terrain]() });
    const notes = tr('Gewürfelt ohne KI · Gelände: {terrain} · {diff} für {n} Charaktere der Stufe {levels}', { terrain: TERRAINS[plan.terrain](), diff: diff?.name || '–', n: plan.levels.length, levels: [...new Set(plan.levels)].join('/') });
    ops.push({ t: 'set', p: ['encounters', id], v: { id, name, notes, items: plan.items.map((it) => ({ creatureId: it.creatureId, count: it.count })), createdAt: Date.now(), random: { terrain: plan.terrain, target: plan.target, dice: true }, ...(adv ? { adventureIds: [adv] } : {}) } });
    sync.do(ops);
    dlg.close();
    onCreated?.(id, { fight });
  }

  const partyField = levels0.length
    ? h('p.small.muted', tr('Gruppe: {n} Charaktere, Stufe {levels} – die Begegnung wird darauf ausgelegt.', { n: levels0.length, levels: [...new Set(levels0)].join('/') }))
    : h('div.row.dice-party', h('span.small', tr('Gruppe:')), size, h('span.small', tr('Charaktere, Stufe')), level);
  for (const el of [terrain, target, size, level]) el.addEventListener('change', roll);
  const dlg = h(
    'dialog.modal.new-dialog.dice-dialog',
    h('h3.new-title', tr('Zufallsbegegnung würfeln')),
    h('div.grid2', h('label.new-field', h('span', tr('Gelände')), terrain), h('label.new-field', h('span', tr('Schwierigkeit')), target)),
    partyField,
    h('p.small.muted', tr('Ohne KI und ohne Internet: Gegner aus den Kreaturen dieser Kampagne ({n} Monster). Herausforderungsgrade und Schwierigkeit wie bei der KI-Zufallsbegegnung.', { n: own.length })),
    preview,
    foot,
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  roll();
}
