// Orte auf Regionalkarten (map.places, region-play.js): Stadtkarte zu einer Siedlung erzeugen und öffnen, Orte mit
// beliebigen Karten verknüpfen – in der DM-Ansicht (Auswahl eines Orts) und im Kartenbauer (ausgewählte Siedlung).
import { h, toast, byOrder } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { settleParams, linkOps, linkedMap, placeKindLabel } from './region-play.js';

/**
 * Stadtkarte zu einer Siedlung anlegen: neue gebaute Karte, die der Kartenbauer beim Öffnen mit dem
 * Siedlungsgenerator und den Eckdaten des Orts füllt (wie „Karte selbst bauen“ → „Karte erzeugen“). Der Ort merkt
 * sich die neue Karte (mapId), die Karte ihren Ursprung (from). Liefert die Kennung der neuen Karte.
 */
export async function createTownMap(sync, regionId, entry) {
  const [{ reserveTemplate }, { newMap }] = await Promise.all([import('./mb-templates.js'), import('./components.js')]);
  const region = sync.state.maps[regionId];
  if (!region) throw new Error(tr('Karte nicht gefunden'));
  const name = entry.name || tr('Stadtkarte');
  const m = { ...newMap({ id: null, name }, 'location'), built: true, from: { mapId: regionId, placeId: entry.id } };
  await reserveTemplate(m.id, `gen:settlement:${JSON.stringify(settleParams({ ...entry.settle, name: entry.settle?.name || entry.name || '' }))}`);
  sync.do([{ t: 'set', p: ['maps', m.id], v: m }, ...linkOps(region, entry, m.id)]);
  return m.id;
}

/**
 * Bedienelemente zu einem Ort: „Stadtkarte erzeugen“ bzw. „Stadtkarte öffnen“ (andere Orte: „Karte öffnen“) und die
 * Auswahl der verknüpften Karte. open(id): Karte zeigen; edit(id): im Kartenbauer öffnen (noch nicht übernommene
 * Karten, neu erzeugte Stadtkarten); changed(): nach einer Änderung der Verknüpfung neu zeichnen.
 */
export function placeControls({ sync, regionId, entry, open, edit, changed }) {
  const st = sync.state;
  const linked = linkedMap(st, entry);
  const out = [h('div.small.muted', placeKindLabel(entry))];
  if (linked) {
    out.push(
      h('div.row', { style: { gap: '6px', marginTop: '6px' } },
        h('button.small.primary', { title: tr('Zur verknüpften Karte „{name}“ wechseln', { name: linked.name }), onclick: () => (linked.assetId ? open(linked.id) : edit(linked.id)) }, icon('external'), entry.settle ? tr(' Stadtkarte öffnen') : tr(' Karte öffnen')),
      ),
    );
    if (!linked.assetId) out.push(h('p.small.muted', tr('Die Karte ist noch nicht übernommen – „Öffnen“ führt in den Kartenbauer, dort „Karte übernehmen“.')));
  } else if (entry.settle) {
    const btn = h('button.small.primary', {
      title: tr('Erzeugt mit dem Siedlungsgenerator eine Stadtkarte nach den Eckdaten dieses Orts (Größe, Lage, Burg, Straßen, Wohlstand) und öffnet sie im Kartenbauer'),
      onclick: async () => {
        btn.disabled = true;
        toast(tr('Stadtkarte entsteht …'), 2500);
        try {
          const id = await createTownMap(sync, regionId, entry);
          toast(tr('Stadtkarte angelegt – im Kartenbauer „Karte übernehmen“, dann lässt sie sich von hier aus öffnen.'), 5000);
          edit(id);
        } catch (err) {
          toast(tr('Stadtkarte konnte nicht erzeugt werden: {message}', { message: err.message }), 5000);
        } finally {
          btn.disabled = false;
        }
      },
    }, icon('home'), tr(' Stadtkarte erzeugen'));
    out.push(h('div.row', { style: { gap: '6px', marginTop: '6px' } }, btn));
  }
  // von Hand verknüpfen: jede andere Karte der Kampagne (z. B. Dungeon unter der Ruine)
  const sel = h('select', { title: tr('Karte, die zu diesem Ort gehört') }, h('option', { value: '' }, tr('– keine –')), byOrder(st.maps).filter((m) => m.id !== regionId).map((m) => h('option', { value: m.id }, m.name)));
  sel.value = linked?.id || '';
  sel.addEventListener('change', () => {
    const region = sync.state.maps[regionId];
    if (!region) return;
    sync.do(linkOps(region, entry, sel.value || null));
    // die Auswahl gibt den Fokus ab – sonst zeichnet die Ansicht (DM-Inspektor) sich nicht neu
    sel.blur();
    changed?.();
  });
  out.push(h('label.small.muted', { style: { display: 'block', marginTop: '8px' } }, tr('Verknüpfte Karte')), sel);
  return out;
}
