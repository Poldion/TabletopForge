// Abläufe der Spielleitung (Umbau Runde 1): feste Anzeigesprache, Prüfung der Spieltisch-Maße, nächste geplante
// Session, Kartenart gebauter Karten, „Bereit?“ ohne falsche Rasterwarnung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateDisplayLang } from '../shared/display-lang.js';
import { checkTable, DEFAULT_SETTINGS } from '../shared/calibration.js';
import { nextPlannedSession } from '../shared/sessions.js';

test('Anzeigesprache: „wie die Spielleitung“ wird zur zuletzt genutzten Sprache, Einheiten springen nicht', () => {
  // früher „wie die Spielleitung“, zuletzt englisch geöffnet, keine eigenen Einheiten (angezeigt wurde metrisch)
  const a = { units: undefined, display: { lang: null, dmLang: 'en' } };
  assert.equal(migrateDisplayLang(a), true);
  assert.equal(a.display.lang, 'en', 'zuletzt tatsächlich genutzte Sprache fest');
  assert.equal('dmLang' in a.display, false, 'Sprache der Spielleitung wird nicht mehr in der Kampagne geführt');
  assert.equal(a.units, 'metric', 'Einheiten wie bisher angezeigt (ohne Anzeigesprache: metrisch)');
  assert.equal(migrateDisplayLang(a), false, 'nur einmal');

  // feste Sprache bleibt, dmLang fällt weg, Einheiten aus der Sprache
  const b = { display: { lang: 'en', dmLang: 'de' } };
  assert.equal(migrateDisplayLang(b), true);
  assert.equal(b.display.lang, 'en');
  assert.equal(b.units, 'imperial');
  assert.equal('dmLang' in b.display, false);

  // eigene Einheiten bleiben unangetastet
  const c = { units: 'imperial', display: { lang: 'de' } };
  assert.equal(migrateDisplayLang(c), false);
  assert.equal(c.units, 'imperial');

  // nie in der Spielleitung geöffnet (z.B. Beispielkampagne): offen lassen – die Spielleitung trägt beim ersten Öffnen ein
  const d = { display: { sessionId: null } };
  assert.equal(migrateDisplayLang(d), false);
  assert.equal(d.display.lang, undefined);
  assert.equal(d.units, undefined);

  assert.equal(migrateDisplayLang(null), false);
  assert.equal(migrateDisplayLang({}), false);
});

test('Spieltisch-Maße: gültige Werte werden übernommen, unbekannte Felder fallen weg', () => {
  const r = checkTable({ ...DEFAULT_SETTINGS.table, resW: '1920', resH: 1080, diagonalIn: '55,5', foo: 1 });
  assert.equal(r.error, undefined);
  assert.equal(r.table.resW, 1920);
  assert.equal(r.table.diagonalIn, 55.5, 'Komma als Dezimaltrennzeichen');
  assert.equal('foo' in r.table, false);
  assert.deepEqual(Object.keys(r.table).sort(), Object.keys(DEFAULT_SETTINGS.table).sort());
  // fehlende Werte kommen aus dem bisherigen Stand
  const p = checkTable({ rotation: 90 }, { ...DEFAULT_SETTINGS.table, resW: 1280, resH: 720 });
  assert.equal(p.table.resW, 1280);
  assert.equal(p.table.rotation, 90);
});

test('Spieltisch-Maße: unsinnige Werte werden mit klarer Meldung abgewiesen', () => {
  const bad = (patch) => checkTable({ ...DEFAULT_SETTINGS.table, ...patch }).error;
  assert.match(bad({ resW: 'abc' }), /Auflösung Breite/);
  assert.match(bad({ resW: '' }), /Auflösung Breite/);
  assert.match(bad({ resH: 100 }), /Auflösung Höhe/);
  assert.match(bad({ aspectW: 0 }), /Bildformat/);
  assert.match(bad({ diagonalIn: 2000 }), /Diagonale/);
  assert.match(bad({ widthMm: -5 }), /Breite der Bildfläche/);
  assert.match(bad({ heightMm: null }), /Höhe der Bildfläche/);
  assert.match(bad({ fineTune: 3 }), /Feinkorrektur/);
  assert.match(bad({ rotation: 45 }), /Drehung/);
  assert.match(bad({ sizeMode: 'egal' }), /Größe/);
  assert.match(checkTable('x').error, /Keine Spieltisch-Maße/);
  assert.match(checkTable(null).error, /Keine Spieltisch-Maße/);
  // ein früher ungeprüft gespeicherter Unsinn wird beim nächsten Speichern gemeldet, nicht still weitergegeben
  assert.match(checkTable({}, { ...DEFAULT_SETTINGS.table, resW: 'abc' }).error, /Auflösung Breite/);
});

test('„Spielen“ ohne aktive Session: nächste geplante Session', () => {
  const st = {
    adventures: { a1: { id: 'a1', order: 1 }, a2: { id: 'a2', order: 2 } },
    sessions: {
      s1: { id: 's1', adventureId: 'a1', order: 1, status: 'done' },
      s2: { id: 's2', adventureId: 'a1', order: 3, status: 'planned' },
      s3: { id: 's3', adventureId: 'a1', order: 2, status: 'planned' },
      s4: { id: 's4', adventureId: 'a2', order: 1, status: 'planned' },
    },
  };
  assert.equal(nextPlannedSession(st)?.id, 's3', 'erste ungespielte in der Reihenfolge');
  assert.equal(nextPlannedSession(st, 'a2')?.id, 's4', 'zuerst im Abenteuer, an dem gerade gearbeitet wird');
  assert.equal(nextPlannedSession(st, 'gibtsnicht')?.id, 's3');
  st.sessions.s4.status = 'active';
  assert.equal(nextPlannedSession(st)?.id, 's4', 'eine laufende vor den geplanten');
  assert.equal(nextPlannedSession({ sessions: { x: { id: 'x', status: 'done' } } }), null, 'alles gespielt');
  assert.equal(nextPlannedSession({}), null);
});

test('Gebaute Karten: Kartenart nach Maßstab, von Hand geänderte bleibt', async () => {
  const { builtMapKind, autoMapKind } = await import('../public/js/mb-geom.js');
  assert.equal(builtMapKind('region'), 'world');
  assert.equal(builtMapKind('overview'), 'location');
  assert.equal(builtMapKind(undefined), 'battle');
  // erstes Übernehmen einer neuen Karte (angelegt als Kampfkarte)
  assert.deepEqual(autoMapKind({ kind: 'battle' }, 'region', true), { kind: 'world', autoKind: 'world' });
  // später: solange die Kartenart die selbst gesetzte ist, folgt sie dem Maßstab
  assert.deepEqual(autoMapKind({ kind: 'world', autoKind: 'world' }, 'overview', false), { kind: 'location', autoKind: 'location' });
  assert.equal(autoMapKind({ kind: 'world', autoKind: 'world' }, 'region', false), null, 'nichts zu ändern');
  // von Hand geändert: bleibt
  assert.equal(autoMapKind({ kind: 'battle', autoKind: 'world' }, 'region', false), null);
  // ältere gebaute Karte (schon übernommen, ohne autoKind): bleibt, wie sie ist
  assert.equal(autoMapKind({ kind: 'battle', assetId: 'x' }, 'region', false), null);
});

test('„Bereit?“: keine Rasterwarnung bei gebauten Karten und Karten mit eingestelltem Raster', async () => {
  const { gridReady } = await import('../public/js/maprender.js');
  const plain = { kind: 'battle', width: 1400, height: 980, grid: { size: 70, offsetX: 0, offsetY: 0 } };
  assert.equal(gridReady(plain), false, 'hochgeladene Kampfkarte mit Standardraster: Hinweis');
  assert.equal(gridReady({ ...plain, built: true }), true, 'Kartenbauer setzt das Raster selbst');
  assert.equal(gridReady({ ...plain, grid: { ...plain.grid, cols: 20, rows: 14 } }), true);
  assert.equal(gridReady({ ...plain, grid: { ...plain.grid, size: 64 } }), true);
  assert.equal(gridReady({ ...plain, kind: 'world' }), true, 'nur Kampfkarten brauchen das Raster');
  assert.equal(gridReady(null), true);
});
