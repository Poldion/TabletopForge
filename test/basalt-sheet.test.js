// Kampfwerte aus Charakter-Steckbriefen von BasaltNotes (Vorlage mit Abschnitten, Zahlen als Tabellen in wechselnder Form).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { characterStats } from '../server/basalt-sheet.js';

const sheet = (kampfwerte, rest = '') => `# Mira\n\n## Überblick\n\nHalbelfin, Klerikerin.\n\n## Attribute\n\n| Attribut | Wert | Mod |\n|---|---|---|\n| Stärke | 10 | +0 |\n| Weisheit | 16 | +3 |\n\n## Kampfwerte\n\n<!-- basalt:block key="steckbrief@kampfwerte" -->\n${kampfwerte}\n<!-- /basalt:block -->\n\n## Fertigkeiten & Rettungswürfe\n\n${rest}\n\n## Hintergrundgeschichte\n\nSie wuchs am Meer auf und hatte 12 Geschwister.\n`;

test('Tabelle Zeile für Zeile (Beschriftung | Wert)', () => {
  const md = sheet('| Wert | Zahl |\n|---|---|\n| Rüstungsklasse | 16 (Kettenhemd) |\n| Trefferpunkte | 11 |\n| Trefferwürfel | 1W8 |\n| Initiative | +1 |\n| Passive Wahrnehmung | 13 |');
  assert.deepEqual(characterStats(md), { ac: 16, hp: 11, passive: 13 });
});

test('Kopfzeile mit Werten darunter', () => {
  const md = sheet('| RK | TP (max.) | Initiative | Bewegung | Passive Wahrnehmung |\n|---|---|---|---|---|\n| 14 | 24 | +2 | 9 m | 12 |');
  assert.deepEqual(characterStats(md), { ac: 14, hp: 24, passive: 12 });
});

test('Liste mit „Beschriftung: Wert“, fett, englische Bezeichnungen', () => {
  assert.deepEqual(characterStats(sheet('- **Armor Class:** 15\n- **Hit Points:** 31\n- Hit Dice: 3d10')), { ac: 15, hp: 31 });
  assert.deepEqual(characterStats(sheet('Rüstungsklasse: 13 (Lederrüstung)\nTrefferpunkte: 8\nPassive Weisheit (Wahrnehmung): 11')), { ac: 13, hp: 8, passive: 11 });
});

test('aktuelle/maximale TP: das Maximum; temporäre TP und Trefferwürfel zählen nicht', () => {
  assert.deepEqual(characterStats(sheet('| TP | 18 / 24 |\n| Temporäre TP | 5 |')), { hp: 24 });
  assert.deepEqual(characterStats(sheet('| Temporäre TP | 5 |\n| Trefferwürfel | 3W8 |\n| Max. TP | 22 |')), { hp: 22 });
});

test('passive Wahrnehmung auch außerhalb der Kampfwerte, Kampfwerte haben Vorrang', () => {
  const md = sheet('| RK | 12 |', '| Fertigkeit | Bonus |\n|---|---|\n| Wahrnehmung | +5 |\n| Passive Wahrnehmung | 15 |\n| RK | 99 |');
  assert.deepEqual(characterStats(md), { ac: 12, passive: 15 });
});

test('nichts Eindeutiges: leer statt geraten', () => {
  assert.deepEqual(characterStats(sheet('Noch offen.')), {});
  assert.deepEqual(characterStats(sheet('| RK | hoch |\n| TP | 0 |\n| Passive Wahrnehmung | 400 |')), {});
  assert.deepEqual(characterStats(''), {});
  assert.deepEqual(characterStats(undefined), {});
});
