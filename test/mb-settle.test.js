// Kartenbauer: Siedlungsgenerator – erzeugt gültige Szenen nach den Regeln (Mauer, Tore an Straßen, Markt, Flur).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSettlement } from '../public/js/mb-settle.js';
import { inPoly, cleanScene } from '../public/js/mb-geom.js';

const finite = (s) => !/"(x|y|x1|y1|x2|y2|cx|cy|r)":(null|NaN)/.test(JSON.stringify(s));

test('Städte aller Größen und Lagen: Mauer, Tore, Straßen, Felder, gültige Zahlen', () => {
  for (const [size, site, castle, origin, seed] of [['small', 'river', 'corner', 'organic', 3], ['medium', 'spur', 'corner', 'planted', 5], ['large', 'plain', 'none', 'organic', 9], ['medium', 'plain', 'corner', 'organic', 12]]) {
    const s = generateSettlement({ size, site, castle, origin }, { seed });
    assert.ok(finite(s), `${size}/${site}: ungültige Koordinaten`);
    assert.ok(s.walls.length >= 6, `${size}/${site}: zu wenige Mauern`);
    const gates = s.objects.filter((o) => o.t === 'gatehouse').length + s.openings.filter((o) => o.k === 'gate').length;
    assert.ok(gates >= 2, `${size}/${site}: zu wenige Tore`);
    assert.ok(s.roads.length >= 3 && s.fields.length >= 3, `${size}/${site}: Straßen oder Felder fehlen`);
    assert.ok(s.fills.some((f) => f.kind === 'houses' && f.shape.k === 'poly'), 'Häuserviertel innerhalb der Mauer');
    // Felder liegen nicht in der Stadt
    const town = s.fills.find((f) => f.kind === 'houses' && f.shape.k === 'poly').shape.pts;
    for (const f of s.fields) assert.ok(!inPoly(town, f.pts[0][0], f.pts[0][1]), 'Feld in der Stadt');
    // Kirche und Markt vorhanden
    assert.ok(s.objects.some((o) => o.t === 'church') && s.objects.some((o) => o.t === 'stall'));
    // übersteht das Prüfen beim Laden
    assert.ok(cleanScene(JSON.parse(JSON.stringify(s))).fields.length === s.fields.length);
  }
});

test('Gleicher Startwert ergibt dieselbe Stadt', () => {
  const a = generateSettlement({ size: 'small' }, { seed: 42, uid: (() => { let n = 0; return () => `i${n++}`; })() });
  const b = generateSettlement({ size: 'small' }, { seed: 42, uid: (() => { let n = 0; return () => `i${n++}`; })() });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});
