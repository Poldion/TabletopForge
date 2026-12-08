// Sprachpakete vollständig? Jeder Text der Oberfläche (tr('…') im Code, data-t in den Seiten) braucht eine
// englische Übersetzung mit denselben Platzhaltern. Neue Texte ohne Übersetzung fallen hier auf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import en from '../public/i18n/en.js';

const unquote = (q, s) => (q === "'" ? s.replace(/\\'/g, "'") : s.replace(/\\"/g, '"')).replace(/\\n/g, '\n').replace(/\\\\/g, '\\');

function codeKeys() {
  const keys = new Set();
  // auch Unterordner (z. B. public/js/gen für die Kartengeneratoren)
  for (const f of fs.readdirSync('public/js', { recursive: true })) {
    if (!f.endsWith('.js')) continue;
    const src = fs.readFileSync(path.join('public/js', f), 'utf8');
    for (const m of src.matchAll(/(?<![\w.$])tr\((['"])((?:\\.|(?!\1).)*)\1/g)) keys.add(unquote(m[1], m[2]));
    // Meldungen des Kampfprotokolls (combat.js: msg('…') bzw. C.msg('…')) werden erst beim Anzeigen übersetzt
    for (const m of src.matchAll(/(?<![\w$])(?:C\.)?msg\((['"])((?:\\.|(?!\1).)*)\1/g)) keys.add(unquote(m[1], m[2]));
  }
  return keys;
}

const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

test('jeder Oberflächentext hat eine englische Übersetzung', () => {
  const missing = [...codeKeys()].filter((k) => !(k in en));
  assert.deepEqual(missing, [], `Fehlende Übersetzungen in public/i18n/en.js:\n${missing.join('\n')}`);
});

test('Übersetzungen nutzen nur vorhandene Platzhalter', () => {
  const bad = Object.entries(en).filter(([k, v]) => ph(v).some((p) => !ph(k).includes(p)));
  assert.deepEqual(bad, []);
});

test('feste Texte der Seiten (data-t) sind übersetzt', () => {
  const missing = [];
  for (const f of fs.readdirSync('public').filter((x) => x.endsWith('.html'))) {
    const src = fs.readFileSync(path.join('public', f), 'utf8');
    for (const m of src.matchAll(/<(\w+)[^>]*\sdata-t>([^<]+)</g)) {
      const key = m[2].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      if (!(key in en)) missing.push(`${f}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

const norm = (s) => String(s || '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

test('Seitentitel und übersetzbare Attribute (data-t-title, data-t-placeholder …) sind übersetzt', () => {
  const missing = [];
  for (const f of fs.readdirSync('public').filter((x) => x.endsWith('.html'))) {
    const src = fs.readFileSync(path.join('public', f), 'utf8');
    // translateDom übersetzt den <title> jeder Seite – „Tabletop Forge“ allein ist ein Name
    const title = norm(/<title>([^<]*)<\/title>/.exec(src)?.[1]);
    if (title && title !== 'Tabletop Forge' && !(title in en)) missing.push(`${f}: <title> ${title}`);
    for (const m of src.matchAll(/<\w+[^>]*>/g)) {
      for (const attr of ['title', 'placeholder', 'aria-label', 'value']) {
        if (!m[0].includes(`data-t-${attr}`)) continue;
        const v = new RegExp(`data-t-${attr}="([^"]+)"`).exec(m[0])?.[1] || new RegExp(`\\s${attr}="([^"]*)"`).exec(m[0])?.[1];
        if (v && !(norm(v) in en)) missing.push(`${f}: ${attr}="${norm(v)}"`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('Meldungen des Servers haben eine englische Fassung', async () => {
  // Fehlermeldungen schreibt der Server deutsch; i18n.middleware übersetzt sie in die Sprache des Browsers. Erfasst werden
  // feste Texte in error: '…' und new Error('…'); klein geschriebene sind interne Kennungen (z.B. 'unauthorized').
  const { translate } = await import('../server/i18n.js');
  const missing = [];
  for (const dir of ['server', 'shared']) {
    for (const f of fs.readdirSync(dir, { recursive: true }).filter((x) => x.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      for (const m of src.matchAll(/(?:\berror:\s*|new Error\(\s*)'((?:\\.|[^'\\])*)'/g)) {
        const msg = m[1].replace(/\\'/g, "'");
        if (!/^[A-ZÄÖÜ„]/.test(msg)) continue;
        if (translate(msg, 'en') === msg && !(msg in en)) missing.push(`${dir}/${f}: ${msg}`);
      }
    }
  }
  assert.deepEqual(missing, [], `Server-Meldungen ohne englische Fassung in public/i18n/en.js:\n${missing.join('\n')}`);
});
