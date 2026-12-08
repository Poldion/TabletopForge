// Regionalkarten im Spiel: Raster, Orte und ihre Verknüpfungen beim (erneuten) Übernehmen im Kartenbauer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placesOf, regionGrid, regionPlayData, regionOps, linkOps, settleParams, placeFromObject, validTerrain, placeKindLabel } from '../public/js/region-play.js';
import { applyOps } from '../shared/ops.js';

const scene = (objects, extra = {}) => ({ scale: 'region', region: { scale: 'region', milesAcross: 90, hexMiles: 3, hexPx: 140, orient: 'flat' }, style: 'parchment', objects, ...extra });
const town = { id: 't1', t: 'rgTown', x: 1200.4, y: 830.6, settle: { name: 'Eschenfurt', size: 'small', site: 'river', castle: 'corner', roads: 3, wealth: 0.6, biome: 'meadow', extra: 'x' } };
const ruin = { id: 'r1', t: 'rgRuin', x: 400, y: 300, place: { name: 'Alter Turm', kind: 'ruin' } };
const tree = { id: 'b1', t: 'rgTree', x: 10, y: 10 };

test('Raster einer Regionalkarte: Sechsecke in Meilen, beim ersten Mal eingeblendet', () => {
  const g = regionGrid(scene([]), { size: 70, show: false });
  assert.deepEqual({ type: g.type, size: g.size, orient: g.orient, unit: g.unit, per: g.per, show: g.show }, { type: 'hex', size: 140, orient: 'flat', unit: 'mi', per: 3, show: true });
  // erneut übernommen: Sichtbarkeit und Farbe bleiben, wie die Spielleitung sie eingestellt hat
  const again = regionGrid(scene([]), { type: 'hex', size: 140, show: false, color: '#ff0000' });
  assert.equal('show' in again, false);
  assert.equal('color' in again, false);
  assert.equal(regionGrid({ scale: 'region', region: { hexPx: 100, hexMiles: 6, orient: 'pointy' } }).orient, 'pointy');
});

test('Orte: Siedlungen und andere Orte, Bäume nicht', () => {
  const p = placesOf(scene([town, ruin, tree]));
  assert.deepEqual(Object.keys(p).sort(), ['r1', 't1']);
  assert.deepEqual(p.t1, { id: 't1', x: 1200, y: 831, name: 'Eschenfurt', settle: { name: 'Eschenfurt', size: 'small', site: 'river', castle: 'corner', roads: 3, wealth: 0.6, biome: 'meadow' } });
  assert.deepEqual(p.r1, { id: 'r1', x: 400, y: 300, name: 'Alter Turm', place: { name: 'Alter Turm', kind: 'ruin' } });
  assert.equal(placeKindLabel(p.t1), 'Kleine Stadt');
  assert.equal(placeKindLabel(p.r1), 'Ruine');
  assert.equal(placeKindLabel({ place: { kind: 'spaceport' } }), 'spaceport');
});

test('Verknüpfungen überstehen das erneute Übernehmen (wie Türzustände)', async () => {
  const map = { id: 'm1', grid: { size: 70 }, places: { t1: { id: 't1', x: 1, y: 1, name: 'Alt', mapId: 'town-map' }, gone: { id: 'gone', x: 0, y: 0, name: 'Weg', mapId: 'x' } } };
  // Siedlung verschoben und umbenannt: Lage und Name neu, Verknüpfung bleibt; gelöschte Orte fallen weg
  const moved = { ...town, x: 1500, settle: { ...town.settle, name: 'Neu-Eschenfurt' } };
  const data = await regionPlayData(scene([moved, ruin]), map);
  assert.equal(data.places.t1.mapId, 'town-map');
  assert.equal(data.places.t1.x, 1500);
  assert.equal(data.places.t1.name, 'Neu-Eschenfurt');
  assert.equal(data.places.r1.mapId, undefined);
  assert.equal(data.places.gone, undefined);
  assert.equal(data.grid.type, 'hex');
  // Gelände nur, wenn das Modul etwas Brauchbares liefert
  assert.ok(data.terrain === undefined || validTerrain(data.terrain));
  // im Spielzustand: Übernehmen ersetzt places als Ganzes, die Verknüpfung bleibt
  const st = { maps: { m1: structuredClone(map) } };
  applyOps(st, [{ t: 'merge', p: ['maps', 'm1'], v: { places: data.places } }, { t: 'merge', p: ['maps', 'm1', 'grid'], v: data.grid }]);
  assert.equal(st.maps.m1.places.t1.mapId, 'town-map');
  assert.equal(st.maps.m1.grid.per, 3);
});

test('Andere Karten bleiben unberührt', async () => {
  assert.equal(await regionPlayData({ scale: 'overview', objects: [town] }, {}), null);
  assert.equal(await regionPlayData({ objects: [] }, {}), null);
});

test('Verknüpfen: mit und ohne vorhandene Orte, Lösen', () => {
  const entry = placeFromObject(town);
  for (const map of [{ id: 'm1' }, { id: 'm1', places: {} }, { id: 'm1', places: { t1: { ...entry } } }]) {
    const st = { maps: { m1: structuredClone(map) } };
    applyOps(st, linkOps(st.maps.m1, entry, 'new-town'));
    assert.equal(st.maps.m1.places.t1.mapId, 'new-town');
    assert.equal(st.maps.m1.places.t1.name, 'Eschenfurt');
    applyOps(st, linkOps(st.maps.m1, entry, null));
    assert.equal(st.maps.m1.places.t1.mapId, null);
  }
});

test('Eckdaten für den Siedlungsgenerator', () => {
  assert.deepEqual(settleParams({ name: '', size: 'large', site: 'spur', castle: 'none', roads: 5, wealth: 1, biome: 'desert', foo: 1 }), { size: 'large', site: 'spur', castle: 'none', roads: 5, wealth: 1, biome: 'desert' });
  assert.equal(validTerrain({ step: 20, cols: 2, rows: 2, codes: 'oorw' }), true);
  assert.equal(validTerrain({ step: 20, cols: 2, rows: 2, codes: 'oor' }), false);
});

test('Übernehmen: Regionalkarte rechnet die Route nach, eine andere Szene räumt Meilenraster und Reisedaten weg', async () => {
  const map = { id: 'm1', grid: { type: 'hex', size: 140, unit: 'mi', per: 3, show: false }, places: { t1: { id: 't1', x: 0, y: 0, mapId: 'tm' } }, terrain: { step: 20, cols: 1, rows: 1, codes: 'o' },
    travel: { wps: [[0, 0], [1400, 0]], pace: 'normal', rule: '2014', roads: false, shown: true, path: [[0, 0], [10, 0]], total: { mi: 1, days: 0.1 } } };
  const data = await regionPlayData(scene([town]), map);
  const st = { maps: { m1: structuredClone(map) } };
  applyOps(st, [{ t: 'merge', p: ['maps', 'm1', 'grid'], v: { size: 70, offsetX: 0, offsetY: 0, cols: 0, rows: 0 } }, ...regionOps('m1', map, data)]);
  const m = st.maps.m1;
  assert.equal(m.grid.size, 140);
  assert.equal(m.grid.show, false);
  // 1400 px = 10 Felder à 3 Meilen = 30 Meilen, neu berechnet; gezeigt bleibt gezeigt
  assert.ok(Math.abs(m.travel.total.mi - 30) < 0.01);
  assert.equal(m.travel.shown, true);
  assert.equal(m.places.t1.mapId, 'tm'); // Verknüpfung bleibt
  // dieselbe Karte als Dungeon neu erzeugt
  const st2 = { maps: { m1: structuredClone(map) } };
  applyOps(st2, regionOps('m1', map, null));
  assert.equal(st2.maps.m1.grid.type, 'square');
  assert.equal(st2.maps.m1.grid.unit, 'ft');
  assert.equal(st2.maps.m1.places, undefined);
  assert.equal(st2.maps.m1.terrain, undefined);
  assert.equal(st2.maps.m1.travel, undefined);
  // gewöhnliche Karten: keine zusätzlichen Ops
  assert.deepEqual(regionOps('m2', { id: 'm2', grid: { size: 70 } }, null), []);
  assert.deepEqual(regionOps('m3', { id: 'm3', grid: { type: 'hex', size: 70, feet: 5 } }, null), []);
});
