// Encounter-Planer im Bereich „Kreaturen“: Gegner aus der Kartei zusammenstellen, Schwierigkeit für die Gruppe
// berechnen (5e-Regeln, encounter.js) und den Encounter mit einem Klick auf die Karte und in den Kampf bringen.
import { shownFloor, hasFloors, tokenFloor, upperCount, lowerCount } from './floors.js';
import { combatSceneOps } from './scene-combat.js';
import { h, uid, bindInput, sortBy, toast, TOKEN_COLORS, confirm2 } from './util.js';
import { icon } from './icons.js';
import { evaluate, crToXp, parseCr, DIFFICULTIES } from './encounter.js';
import { gridOf, snapPoint } from './maprender.js';
import * as Combat from './combat.js';
import { tokenPreset } from './creatures-view.js';
import { tr } from './i18n.js';
import { fileUrl, markdown, rawHtml } from './util.js';
import { putOnTable } from './table-view.js';
import { adventureChips } from './scope-ui.js';
import { presentMembers } from '../../shared/sessions.js';

export const ENC_PREFIX = 'encounter:';

const members = (st) => st.party?.members || [];
// Schwierigkeit zählt nur, wer heute dabei ist (aktive Session bzw. sid, siehe presentMembers)
const levels = (st, sid) => presentMembers(st, sid).map((m) => m.level || 1);

/** Gegner eines Encounters mit ihren Kreaturen (fehlende Kreaturen werden übersprungen). */
function items(st, enc) {
  return (enc.items || []).map((it) => ({ ...it, creature: st.creatures?.[it.creatureId] })).filter((it) => it.creature);
}

/** sid: Session, deren Anwesenheit gilt (ohne Angabe die aktive). */
export function evaluateEncounter(st, enc, sid) {
  return evaluate(items(st, enc).map((it) => ({ cr: it.creature.cr, count: it.count })), levels(st, sid));
}

/** Kleines Etikett mit der Schwierigkeit (für Listen). */
export function difficultyChip(st, enc, sid) {
  const r = evaluateEncounter(st, enc, sid);
  if (!r.difficulty) return h('span.chip', r.count ? tr('Gruppe fehlt') : tr('leer'));
  return h('span.chip', { style: { background: r.difficulty.color, color: '#111' } }, r.difficulty.name);
}

export function newEncounter(sync) {
  const id = uid();
  sync.set(['encounters', id], { id, name: tr('Neue Begegnung'), notes: '', items: [], createdAt: Date.now() });
  return id;
}

/**
 * Encounter starten: Gegner verdeckt auf die Karte des Spieltischs setzen (um die Mitte des TV-Bilds) und
 * zusammen mit der Gruppe in den Kampf nehmen. onlyCombat: ohne Tokens. floor: Stockwerk der Begegnung (Karten mit
 * Stockwerken) – die Karte zeigt es dann, und die Gegner stehen dort. scene: { sessionId, sceneId } – der Kampf gehört
 * zu dieser Szene (scene-combat.js); ohne Angabe die aktuelle Szene der aktiven Session.
 */
export function startEncounter(sync, enc, { onlyCombat = false, floor = null, scene = null, mapId: chosen = null } = {}) {
  const st = sync.state;
  const list = items(st, enc);
  if (!list.length) return toast(tr('Die Begegnung hat noch keine Gegner'));
  // eigene Karte der Begegnung, sonst die ausdrücklich gewählte, sonst die Tischkarte
  const own = (enc.mapId && st.maps?.[enc.mapId] ? enc.mapId : null) || (chosen && st.maps?.[chosen] ? chosen : null);
  const mapId = own || st.display?.table?.mapId || Object.keys(st.maps || {})[0];
  const map = st.maps?.[mapId];
  if (!onlyCombat && !map) return toast(tr('Keine Karte vorhanden – erst eine Karte anlegen'));
  if (!onlyCombat && own && st.display?.table?.mapId !== own) putOnTable(sync, own);
  const tx = Combat.begin(st);
  const tokenOps = [];
  if (!onlyCombat) {
    // Stockwerk der Begegnung zeigen (auch auf dem Spieltisch), sonst das gerade gezeigte
    const f = hasFloors(map) ? (floor == null ? shownFloor(map) : Math.max(-lowerCount(map), Math.min(upperCount(map), Math.trunc(floor)))) : 0;
    if (hasFloors(map) && f !== shownFloor(map)) tokenOps.push({ t: 'set', p: ['maps', mapId, 'floor'], v: f });
    const g = gridOf(map);
    const t = st.display.table;
    const cx = t.mapId === mapId && t.cx ? t.cx : (map.width || g.size * 20) / 2;
    const cy = t.mapId === mapId && t.cy ? t.cy : (map.height || g.size * 15) / 2;
    // Belegte Flächen (große Tokens decken mehrere Felder ab)
    const occupied = Object.values(map.tokens || {}).filter((tk) => tokenFloor(map, tk) === f).map((tk) => ({ x: tk.x, y: tk.y, s: tk.size || 1 }));
    const names = new Set(Object.values(map.tokens || {}).map((tk) => tk.name));
    // Sechsecke: frei, wenn die Feldmitten weit genug auseinander liegen (Nachbarfelder liegen genau size entfernt)
    const free = (p, s) => occupied.every((o) => (g.type === 'hex' ? Math.hypot(p.x - o.x, p.y - o.y) >= ((o.s + s) * g.size) / 2 - 1 : Math.abs(p.x - o.x) >= ((o.s + s) * g.sizeX) / 2 - 1 || Math.abs(p.y - o.y) >= ((o.s + s) * g.sizeY) / 2 - 1));
    /** Nächstes freies Feld spiralförmig um die Mitte des TV-Bilds. */
    const findSpot = (s) => {
      for (let r = 0; r < 25; r++) {
        for (let dx = -r; dx <= r; dx++) {
          for (let dy = -r; dy <= r; dy++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const p = snapPoint(map, cx + dx * g.sizeX, cy + dy * g.sizeY, s);
            if (free(p, s)) return p;
          }
        }
      }
      return snapPoint(map, cx, cy, s);
    };
    for (const it of list) {
      for (let i = 0; i < it.count; i++) {
        const preset = tokenPreset(it.creature);
        let n = 1;
        while (names.has(`${preset.name} ${n}`)) n++;
        const name = `${preset.name} ${n}`;
        names.add(name);
        const p = findSpot(preset.size || 1);
        occupied.push({ x: p.x, y: p.y, s: preset.size || 1 });
        const id = uid();
        tokenOps.push({
          t: 'set',
          p: ['maps', mapId, 'tokens', id],
          v: { ...preset, id, name, color: preset.kind === 'npc' ? TOKEN_COLORS[4] : TOKEN_COLORS[0], hidden: true, x: p.x, y: p.y, showName: false, dead: false, ...(f ? { f } : {}) },
        });
        // Token gibt es erst nach den Ops – der Kampf-Eintrag verweist schon darauf
        Combat.addCombatant(tx, { name, kind: preset.kind, tokenId: id, creatureId: it.creature.id, hp: preset.hp, maxHp: preset.maxHp });
      }
    }
  } else {
    for (const it of list) {
      for (let i = 0; i < it.count; i++) {
        Combat.addCombatant(tx, { name: it.count > 1 ? `${it.creature.name} ${i + 1}` : it.creature.name, kind: it.creature.kind === 'npc' ? 'npc' : 'enemy', creatureId: it.creature.id });
      }
    }
  }
  // Gruppe dazu, falls noch nicht im Kampf (Initiative tragen die Spieler ein)
  const inCombat = new Set(Combat.entries(tx.s).map((e) => e.name));
  for (const m of presentMembers(st)) {
    if (m.name && !inCombat.has(m.name)) Combat.addCombatant(tx, { name: m.name, kind: 'pc', hp: m.hp || null, maxHp: m.hp || null, ac: m.ac || null });
  }
  const ses = st.sessions?.[st.display?.sessionId];
  const where = scene || (ses?.currentSceneId ? { sessionId: ses.id, sceneId: ses.currentSceneId } : {});
  sync.do(tokenOps, tx.ops, combatSceneOps(st, { ...where, encounterId: enc.id }));
  const count = list.reduce((s, it) => s + it.count, 0);
  toast(onlyCombat ? tr('{count} Gegner im Kampf', { count }) : tr('{count} Gegner verdeckt auf „{x}“ gesetzt und im Kampf – aufdecken, wenn es losgeht', { count, x: map.name || tr('Karte') }), 4500);
}

/** Szenenbild und Karte einer (Zufalls-)Begegnung. */
function media(sync, enc) {
  const st = sync.state;
  const img = enc.imageAssetId && st.assets?.[enc.imageAssetId];
  const map = enc.mapId && st.maps?.[enc.mapId];
  if (!img && !map) return null;
  return h(
    'div',
    h('div.section-title', icon('image'), tr(' Bild & Karte')),
    img ? h('img', { src: fileUrl(sync.campaignId, img), style: { maxWidth: '100%', maxHeight: '260px', borderRadius: '8px', display: 'block' } }) : null,
    h(
      'div.row',
      { style: { gap: '6px', marginTop: '6px' } },
      img ? h('button', { onclick: () => (sync.merge(['display', 'player'], { mode: 'image', assetId: img.id, caption: enc.name }), toast(tr('Auf dem Spieler-Display angezeigt'))) }, icon('image'), tr(' Spielern zeigen')) : null,
      map ? h('a.btn', { href: `#maps/${map.id}` }, icon('map'), ` ${map.name}`) : null,
      map ? h('button', { onclick: () => (putOnTable(sync, map.id), toast(tr('Karte liegt auf dem Tisch'))) }, icon('monitor'), tr(' Auf den Tisch')) : null,
    ),
  );
}
/**
 * Monster aus der SRD-Datenbank (Import-Dialog der Kreaturen) holen und danach übergeben – für die Begegnungsplaner.
 * done(creatureId).
 */
export async function importFoe(sync, done) {
  const { openImportDialog } = await import('./creatures-view.js');
  openImportDialog(sync, done);
}

/** Planer für einen Encounter (rechte Seite im Kreaturen-Bereich). */
export function encounterDetail({ sync, go }, encId) {
  const S = () => sync.state;
  const el = h('div', { style: { maxWidth: '900px' } });
  const refreshers = [];

  const render = () => {
    refreshers.length = 0;
    const st = S();
    const enc = st.encounters?.[encId];
    if (!enc) return el.replaceChildren(h('p.muted', tr('Begegnung nicht gefunden.')));
    const P = (...k) => ['encounters', encId, ...k];
    const r = evaluateEncounter(st, enc);
    const here = presentMembers(st);
    const its = items(st, enc);

    const name = h('input', { style: { fontSize: '18px', fontWeight: 'bold' } });
    refreshers.push(bindInput(name, () => S().encounters?.[encId]?.name, (v) => sync.set(P('name'), v), { debounceMs: 250 }));
    const notes = h('textarea', { rows: 4, placeholder: tr('Ort, Taktik, Beute, Auslöser …') });
    refreshers.push(bindInput(notes, () => S().encounters?.[encId]?.notes, (v) => sync.set(P('notes'), v), { debounceMs: 250 }));

    const setItems = (next) => sync.set(P('items'), next.filter((x) => x.count > 0));
    const changeCount = (cid, delta) => setItems((enc.items || []).map((x) => (x.creatureId === cid ? { ...x, count: x.count + delta } : x)));

    // --- Schwierigkeit
    const diff = r.difficulty;
    const max = Math.max(r.thresholds[3] * 1.3, r.adjusted, 1);
    const scale = h(
      'div.enc-scale',
      ...DIFFICULTIES.slice(1).map((d, i) => {
        const from = r.thresholds[i];
        const to = i < 3 ? r.thresholds[i + 1] : max;
        return h('div', { style: { left: `${(from / max) * 100}%`, width: `${((to - from) / max) * 100}%`, background: d.color }, title: tr('{name} ab {from} EP', { name: d.name, from }) }, h('span', d.name));
      }),
      r.count ? h('div.enc-marker', { style: { left: `${Math.min(100, (r.adjusted / max) * 100)}%` }, title: tr('{adjusted} angepasste EP', { adjusted: r.adjusted }) }) : null,
    );
    const diffCard = h(
      'div.enc-diff',
      !here.length
        ? h('p', members(st).length ? tr('Heute ist niemand aus der Gruppe dabei.') : tr('Trage unten deine Gruppe ein (Name und Stufe) – dann berechne ich die Schwierigkeit.'))
        : !r.count
          ? h('p.muted', tr('Noch keine Gegner – füge unten Kreaturen aus der Kartei hinzu.'))
          : [
              h('div.row', h('span.enc-badge', { style: { background: diff.color } }, diff.name), h('span.grow', diff.text)),
              scale,
              h(
                'p.small',
                tr('{xp} EP × {replace} ({count} Gegner{x}) = ', { xp: r.xp, replace: String(r.multiplier).replace('.', ','), count: r.count, x: here.length < 3 || here.length >= 6 ? tr(', Gruppe aus {length}', { length: here.length }) : '' }),
                h('b', tr('{adjusted} angepasste EP', { adjusted: r.adjusted })),
                tr(' · Schwellen der Gruppe: leicht {x}, mittel {x2}, schwer {x3}, tödlich {x4}', { x: r.thresholds[0], x2: r.thresholds[1], x3: r.thresholds[2], x4: r.thresholds[3] }),
              ),
              h('p.small.muted', tr('Belohnung: {xp} EP insgesamt, {perPlayer} EP pro Spieler (ohne Multiplikator).', { xp: r.xp, perPlayer: r.perPlayer })),
              here.length < members(st).length ? h('p.small.muted', tr('Heute ohne {names} – gerechnet mit {n} von {all} Spielern.', { names: members(st).filter((m) => !here.includes(m)).map((m) => m.name || '?').join(', '), n: here.length, all: members(st).length })) : null,
            ],
    );

    // --- Gegner
    const creatures = sortBy(Object.values(st.creatures || {}), (c) => (c.kind === 'npc' ? 'b' : 'a') + c.name.toLowerCase());
    const pick = h('select', h('option', { value: '' }, tr('– Kreatur aus der Kartei –')), ...creatures.map((c) => h('option', { value: c.id }, `${c.name}${c.cr ? tr(' (HG {cr})', { cr: c.cr }) : c.kind === 'npc' ? tr(' (NSC)') : ''}`)));
    const count = h('input', { type: 'number', min: 1, value: 1, style: { width: '64px' } });
    const add = () => {
      if (!pick.value) return pick.focus();
      const n = Math.max(1, Number(count.value) || 1);
      const existing = (enc.items || []).find((x) => x.creatureId === pick.value);
      setItems(existing ? enc.items.map((x) => (x === existing ? { ...x, count: x.count + n } : x)) : [...(enc.items || []), { creatureId: pick.value, count: n }]);
    };
    const foes = h(
      'div',
      its.length
        ? h(
            'table.enc-table',
            h('tr', h('th', tr('Kreatur')), h('th', tr('HG')), h('th', tr('EP')), h('th', tr('Anzahl')), h('th', tr('Summe')), h('th')),
            its.map((it) => {
              const xp = crToXp(it.creature.cr);
              const noCr = parseCr(it.creature.cr) == null;
              return h(
                'tr',
                h('td', h('a', { href: `#creatures/${it.creature.id}` }, it.creature.name)),
                h('td', noCr ? h('span', { style: { color: '#e0a030' }, title: tr('Kein Herausforderungsgrad – in der Kartei eintragen') }, '?') : it.creature.cr),
                h('td', noCr ? '–' : xp),
                h('td', h('div.row', { style: { gap: '2px', flexWrap: 'nowrap' } }, h('button.small', { onclick: () => changeCount(it.creatureId, -1) }, '−'), h('span', { style: { minWidth: '22px', textAlign: 'center' } }, it.count), h('button.small', { onclick: () => changeCount(it.creatureId, 1) }, '+'))),
                h('td', noCr ? '–' : xp * it.count),
                h('td', h('button.small', { title: tr('Entfernen'), onclick: () => setItems(enc.items.filter((x) => x.creatureId !== it.creatureId)) }, icon('trash'))),
              );
            }),
          )
        : null,
      h('div.row', { style: { gap: '6px', marginTop: '8px', flexWrap: 'wrap' } }, h('div.grow', pick), count, h('button', { onclick: add }, icon('plus'), tr(' Hinzufügen')), h('button', { title: tr('Monster aus der SRD-Datenbank suchen – es kommt in die Kartei und gleich in diese Begegnung'), onclick: () => importFoe(sync, (cid) => {
        const n = Math.max(1, Number(count.value) || 1);
        const now = S().encounters?.[encId]?.items || [];
        sync.set(P('items'), [...now.filter((x) => x.creatureId !== cid), { creatureId: cid, count: n }]);
      }) }, icon('download'), tr(' Aus der Datenbank …'))),
    );

    // --- Gruppe (gilt für alle Encounter der Kampagne)
    const party = members(st);
    const setParty = (next) => sync.set(['party'], { ...(st.party || {}), members: next });
    const partyRows = party.map((m, i) => {
      const nm = h('input', { value: m.name || '', placeholder: tr('Name') });
      nm.addEventListener('change', () => setParty(party.map((x, j) => (j === i ? { ...x, name: nm.value.trim() } : x))));
      const lvl = h('input', { type: 'number', min: 1, max: 20, value: m.level || 1, style: { width: '64px' } });
      lvl.addEventListener('change', () => setParty(party.map((x, j) => (j === i ? { ...x, level: Math.max(1, Math.min(20, Number(lvl.value) || 1)) } : x))));
      return h('div.row', { style: { gap: '6px', marginBottom: '4px' } }, h('div.grow', nm), h('span.small.muted', tr('Stufe')), lvl, h('button.small', { title: tr('Entfernen'), onclick: () => setParty(party.filter((_, j) => j !== i)) }, icon('trash')));
    });
    const fromCombat = () => {
      const pcs = Combat.entries(st).filter((e) => e.kind === 'pc' && !party.some((m) => m.name === e.name));
      if (!pcs.length) return toast(tr('Keine weiteren Spieler im Kampf-Tab'));
      setParty([...party, ...pcs.map((e) => ({ id: uid(), name: e.name, level: 1, hp: e.maxHp || null, ac: e.ac || null }))]);
      toast(tr('{length} Spieler übernommen – Stufen noch eintragen', { length: pcs.length }));
    };
    const partyBox = h(
      'div',
      partyRows,
      h(
        'div.row',
        { style: { gap: '6px' } },
        h('button.small', { onclick: () => setParty([...party, { id: uid(), name: '', level: party.at(-1)?.level || 1 }]) }, icon('plus'), tr(' Charakter')),
        h('button.small', { onclick: fromCombat }, icon('swords'), tr(' Aus dem Kampf-Tab übernehmen')),
        party.length ? h('button.small', { title: tr('Alle eine Stufe höher'), onclick: () => setParty(party.map((m) => ({ ...m, level: Math.min(20, (m.level || 1) + 1) }))) }, tr('Stufenaufstieg')) : null,
      ),
      h('p.small.muted', tr('Die Gruppe gilt für alle Begegnungen dieser Kampagne.'), ' ', h('a', { href: '#party' }, tr('Gruppe mit Porträts und Hintergrund bearbeiten'))),
    );

    // replaceChildren macht aus null den Text „null“ → leere Teile herausfiltern
    el.replaceChildren(...[
      h('div', { style: { marginBottom: '8px' } }, name),
      adventureChips(sync, 'encounters', encId),
      h(
        'div.row',
        { style: { marginBottom: '12px', gap: '6px' } },
        h('button.primary', { disabled: !its.length, onclick: () => startEncounter(sync, S().encounters[encId]), title: tr('Gegner verdeckt auf die Karte des Spieltischs setzen und mit der Gruppe in den Kampf nehmen') }, icon('swords'), tr(' Auf Karte & in den Kampf')),
        h('button', { disabled: !its.length, onclick: () => startEncounter(sync, S().encounters[encId], { onlyCombat: true }), title: tr('Ohne Tokens nur in den Kampf-Tab') }, tr('Nur Kampf')),
        h('button', {
          title: tr('Kopie anlegen'),
          onclick: () => {
            const id = uid();
            sync.set(['encounters', id], { ...structuredClone(enc), id, name: `${enc.name} (Kopie)`, createdAt: Date.now() });
            go(`creatures/${ENC_PREFIX}${id}`);
          },
        }, icon('copy')),
        h('button.danger', { onclick: async () => (await confirm2(tr('Begegnung „{name}“ löschen?', { name: enc.name }), { ok: tr('Löschen'), danger: true })) && (sync.del(['encounters', encId]), go('creatures/encounters')) }, tr('Löschen')),
      ),
      diffCard,
      h('div.section-title', icon('skull'), tr(' Gegner')),
      foes,
      h('div.section-title', icon('user'), tr(' Gruppe ({length})', { length: party.length })),
      partyBox,
      media(sync, enc),
      h('div.section-title', icon('note'), tr(' Notizen')),
      enc.notes ? h('details', h('summary.small.muted', tr('Vorschau')), h('div.md', { innerHTML: rawHtml(markdown(enc.notes)) })) : null,
      notes,
    ].filter((c) => c != null && c !== false));
  };
  render();
  return {
    el,
    refresh(changed) {
      if (!['encounters', 'party', 'creatures', 'initiative', 'assets', 'maps', '*'].some((k) => changed.has(k))) return;
      // Während in einem Feld getippt wird nur die Felder abgleichen
      if (el.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) refreshers.forEach((f) => f());
      else render();
    },
  };
}
