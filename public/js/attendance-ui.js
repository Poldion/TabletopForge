// „Gruppe heute“: Spieler für eine Session als abwesend markieren, ohne sie aus der Gruppe zu nehmen
// (sessions.<sid>.absentIds, siehe shared/sessions.js). Knopf mit „4/5“, darunter ein Menü mit einem Haken je Spieler.
import { h } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { popover } from './topbar.js';
import { absentIds, presentMembers, setAbsentOps } from '../../shared/sessions.js';

const members = (st) => (st.party?.members || []).filter((m) => m && typeof m === 'object');

const detail = (m) => [m.class, m.level ? tr('Stufe {level}', { level: m.level }) : ''].filter(Boolean).join(' · ');

/** Kurztext „4/5“ bzw. null ohne Gruppe. */
export function attendanceCount(st, sid) {
  const all = members(st).length;
  return all ? `${presentMembers(st, sid).length}/${all}` : null;
}

/** Inhalt des Menüs: Haken je Spieler, „Alle dabei“ und ein kurzer Hinweis zur Wirkung. */
export function attendanceList(sync, sid, onChange) {
  const st = sync.state;
  const gone = absentIds(st, sid);
  const list = members(st);
  if (!list.length) return h('p.small.muted', { style: { margin: '6px 8px' } }, tr('Noch keine Gruppe eingetragen.'));
  const toggle = (m, here) => {
    sync.do(setAbsentOps(sync.state, sid, m.id, !here));
    onChange?.();
  };
  return h(
    'div.attend-list',
    list.map((m) =>
      h(
        'label.attend-item',
        h('input', { type: 'checkbox', checked: !gone.has(m.id), onchange: (e) => toggle(m, e.target.checked) }),
        h('span.grow', m.name || '?', detail(m) ? h('span.small.muted', ` · ${detail(m)}`) : null),
      ),
    ),
    gone.size ? h('button.small', { type: 'button', style: { margin: '4px 6px' }, onclick: () => (sync.do([{ t: 'del', p: ['sessions', sid, 'absentIds'] }]), onChange?.()) }, icon('check'), tr(' Alle dabei')) : null,
    h('p.small.muted.attend-hint', tr('Wer fehlt, bleibt in der Gruppe – zählt heute aber nicht für Schwierigkeit und Kampf, seine Figur ist auf den Anzeigen ausgeblendet. EP bekommen alle gleich.')),
  );
}

/**
 * Knopf „Gruppe heute 4/5“ für die Session sid; öffnet das Menü. label: Beschriftung neben der Zahl (am Handy per
 * CSS ausblendbar über span.sb-label). Ohne Gruppe null.
 */
export function attendanceButton(sync, sid, { label = true } = {}) {
  const st = sync.state;
  const count = attendanceCount(st, sid);
  if (!count || !st.sessions?.[sid]) return null;
  const missing = absentIds(st, sid).size > 0;
  const btn = h(
    'button.small.attend-btn',
    { type: 'button', class: missing ? 'has-absent' : '', title: tr('Gruppe heute: wer ist dabei?'), 'aria-label': tr('Gruppe heute: {count}', { count }), 'aria-haspopup': 'dialog' },
    icon('user'),
    label ? h('span.sb-label', tr(' Gruppe heute')) : null,
    h('b.attend-count', ` ${count}`),
  );
  // Zahl und Markierung an Ort und Stelle nachziehen (der Knopf bleibt stehen, das offene Menü hängt an ihm)
  btn.update = () => {
    const c = attendanceCount(sync.state, sid);
    if (c) btn.querySelector('.attend-count').textContent = ` ${c}`;
    btn.classList.toggle('has-absent', absentIds(sync.state, sid).size > 0);
  };
  btn.addEventListener('click', () => {
    const pop = popover(btn, () => attendanceList(sync, sid, () => (pop?.refresh(), btn.update())), { title: tr('Gruppe heute'), cls: 'attend-pop', align: 'start' });
  });
  return btn;
}
