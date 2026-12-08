// Kartenbauer: Felder (Gewanne) – Umriss, Richtung der Streifen und dass sie Laden, Kopieren und Prüfen überstehen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inPoly, fieldDir, cleanScene, freshIds, newScene } from '../public/js/mb-geom.js';

test('Punkt im Vieleck', () => {
  const sq = [[0, 0], [100, 0], [100, 100], [0, 100]];
  assert.equal(inPoly(sq, 50, 50), true);
  assert.equal(inPoly(sq, 150, 50), false);
  const l = [[0, 0], [100, 0], [100, 30], [30, 30], [30, 100], [0, 100]];
  assert.equal(inPoly(l, 60, 60), false);
  assert.equal(inPoly(l, 15, 60), true);
});

test('Streifen laufen längs der langen Achse, eine eigene Richtung hat Vorrang', () => {
  const long = { pts: [[0, 0], [400, 0], [400, 100], [0, 100]] };
  assert.ok(Math.abs(fieldDir(long)) < 3 || Math.abs(Math.abs(fieldDir(long)) - 180) < 3);
  const tall = { pts: [[0, 0], [80, 0], [80, 500], [0, 500]] };
  assert.ok(Math.abs(Math.abs(fieldDir(tall)) - 90) < 3);
  assert.equal(fieldDir({ ...long, dir: 35 }), 35);
});

test('Felder überstehen Prüfen und neue Kennungen', () => {
  const s = newScene(20, 20);
  s.fields.push({ id: 'f1', pts: [[0, 0], [300, 0], [300, 200]], crop: 'grain', seed: 4 });
  const clean = cleanScene(JSON.parse(JSON.stringify(s)));
  assert.equal(clean.fields.length, 1);
  let n = 0;
  freshIds(clean, () => `x${n++}`);
  assert.notEqual(clean.fields[0].id, 'f1');
});
