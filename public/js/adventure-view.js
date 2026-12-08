// Abenteuer der Kampagne: auswählen (dann zeigen Sessions, Karten, Handouts, Lore und Kreaturen nur, was dazugehört),
// anlegen, umbenennen, beschreiben, löschen.
import { h, fill, uid, byOrder, bindInput, prompt2, confirm2 } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { SCOPED, inAdventure } from '../../shared/scope.js';

export function createAdventuresView({ sync, go, current, setAdventure }) {
  const S = () => sync.state;

  const add = async () => {
    const name = await prompt2(tr('Name des Abenteuers'), tr('Abenteuer {x}', { x: Object.keys(S().adventures).length + 1 }), { ok: tr('Anlegen') });
    if (!name) return;
    const id = uid();
    sync.set(['adventures', id], { id, name, order: Date.now(), notes: '' });
    setAdventure(id);
    go('adventure');
  };

  /** Abenteuer löschen: seine Sessions mit; Karten, Bilder usw. bleiben in der Kampagne (Mediathek). */
  const remove = async (a) => {
    const n = Object.values(S().sessions).filter((s) => s.adventureId === a.id).length;
    if (!(await confirm2(tr('Abenteuer „{name}“ samt {n} Sessions löschen? Karten, Bilder, Lore und Kreaturen bleiben in der Mediathek bzw. Kampagne.', { name: a.name, n }), { ok: tr('Löschen'), danger: true }))) return;
    // Stand nach der Rückfrage (inzwischen kann ein anderes Gerät etwas geändert haben)
    const st = S();
    if (!st.adventures[a.id]) return;
    const sessions = Object.values(st.sessions).filter((s) => s.adventureId === a.id);
    const ops = sessions.map((s) => ({ t: 'del', p: ['sessions', s.id] }));
    for (const coll of SCOPED) {
      for (const x of Object.values(st[coll] || {})) {
        if (x.adventureIds?.includes(a.id)) ops.push({ t: 'set', p: [coll, x.id, 'adventureIds'], v: x.adventureIds.filter((y) => y !== a.id) });
      }
    }
    ops.push({ t: 'del', p: ['adventures', a.id] });
    sync.do(ops);
  };

  return function view() {
    const page = h('div.page');
    const el = h('div.scroll', { style: { width: '100%' } }, page);
    const refreshers = [];

    const card = (a, on) => {
      const st = S();
      const n = (coll) => Object.values(st[coll] || {}).filter((x) => inAdventure(x, a.id)).length;
      const sessions = Object.values(st.sessions).filter((s) => s.adventureId === a.id).length;
      const notes = h('textarea', { rows: 2, placeholder: tr('Worum geht es? (optional)') });
      refreshers.push(bindInput(notes, () => S().adventures[a.id]?.notes, (v) => sync.set(['adventures', a.id, 'notes'], v), { debounceMs: 300 }));
      return h(
        'div.card.adv-card',
        { class: on ? 'current' : '' },
        // Titel (mit „aktuell“) und Knöpfe als Gruppen: am Handy rutschen die Knöpfe gemeinsam in eine eigene Zeile,
        // statt den Titel auf drei Zeilen zu quetschen
        h(
          'div.adv-head',
          h(
            'div.adv-title',
            h('h3', { style: { margin: 0 } }, icon('flag'), ` ${a.name}`),
            // Öffnen auch für das aktuelle Abenteuer (früher nur „aktuell“ ohne Knopf – eine Sackgasse)
            on ? h('span.chip', { style: { borderColor: 'var(--accent)', color: 'var(--accent)' } }, tr('aktuell')) : null,
          ),
          h(
            'div.adv-actions',
            h(on ? 'button' : 'button.primary', { title: tr('Übersicht des Abenteuers öffnen: Sessions, Karten, Handouts, Lore, Kreaturen'), onclick: () => (setAdventure(a.id), go('adventure')) }, icon('chevronRight'), tr(' Öffnen')),
            h('button.small', { title: tr('Umbenennen'), onclick: async () => { const name = await prompt2(tr('Abenteuer umbenennen'), a.name, { ok: tr('Umbenennen') }); if (name) sync.merge(['adventures', a.id], { name }); } }, icon('edit')),
            h('button.small', { title: tr('Löschen'), onclick: () => remove(a) }, icon('trash')),
          ),
        ),
        h('div.small.muted', tr('{s} Sessions · {m} Karten · {a} Handouts & Bilder · {l} Lore · {c} Kreaturen', { s: sessions, m: n('maps'), a: n('assets'), l: n('lore'), c: n('creatures') })),
        notes,
      );
    };

    const render = () => {
      refreshers.length = 0;
      const cur = current();
      const advs = byOrder(S().adventures);
      fill(
        page,
        h('div.row', h('h2.grow', icon('flag'), tr(' Abenteuer')), h('button.primary', { onclick: add }, icon('plus'), tr(' Neues Abenteuer'))),
        h('p.muted', tr('Wähle das Abenteuer, an dem du arbeitest: Sessions, Karten, Handouts, Lore und Kreaturen zeigen dann nur, was dazugehört, und Neues landet automatisch darin. Alles der Kampagne findest du in der Mediathek, die Gruppe gilt für die ganze Kampagne.')),
        advs.length ? h('div.adv-cards', advs.map((a) => card(a, a.id === cur))) : h('p', tr('Noch keine Abenteuer – lege das erste an.')),
      );
    };
    render();
    return {
      el,
      refresh(changed) {
        if (!['adventures', 'sessions', ...SCOPED, '*'].some((k) => changed.has(k))) return;
        const typing = page.contains(document.activeElement) && document.activeElement.matches('textarea, input');
        if (typing) refreshers.forEach((f) => f());
        else render();
      },
    };
  };
}
