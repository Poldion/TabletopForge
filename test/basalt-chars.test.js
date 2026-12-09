// BasaltNotes-Charaktere: hochgeladene Charakterbögen (PDF) ohne Kampagne in einem Vault je Kampagne, Namen aus
// Dateinamen, Links auf Anhänge über den eigenen Server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { basaltCharName } from '../public/js/basalt-name.js';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-basalt-'));
process.env.DATA_DIR = dataDir;
const basalt = await import('../server/basalt.js');

// Kleiner Ersatz für BasaltNotes: Vault „gruppe-b“ ohne Kampagnen (hochgeladene Bögen), Vault „alt“ mit Kampagne
const NOTES = {
  'gruppe-b': [
    { id: 'z1', title: 'Mira_Charakterbogen_komplett', frontmatter: { document: 'Mira.pdf', document_kind: 'PDF' } },
    { id: 's1', title: 'Tarek_Charakterbogen_Stufe_1_', frontmatter: JSON.stringify({ document: 'Tarek.pdf' }) },
  ],
  alt: [
    { id: 'd1', title: 'Grimm Eisenfaust', frontmatter: { campaign: 'Gruppe A', race: 'Zwerg', class: 'Kämpfer', player: 'Alex' } },
    { id: 'x1', title: 'Ohne Kampagne', frontmatter: {} },
  ],
};
let server;
before(async () => {
  server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.headers.authorization !== 'Bearer tok') return res.writeHead(401).end();
    if (u.pathname === '/api/v1/vaults') return res.end(JSON.stringify({ items: Object.keys(NOTES).map((id) => ({ id })) }));
    const m = u.pathname.match(/^\/api\/v1\/vaults\/([^/]+)\/notes$/);
    if (!m) return res.writeHead(404).end();
    const campaign = u.searchParams.get('campaign');
    const list = (NOTES[m[1]] || []).filter((n) => {
      const fm = typeof n.frontmatter === 'string' ? JSON.parse(n.frontmatter) : n.frontmatter;
      return !campaign || fm.campaign === campaign;
    });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ items: list }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  basalt.saveConfig({ enabled: true, url: `http://127.0.0.1:${server.address().port}`, token: 'tok', vault: 'alt' });
});
after(() => {
  server?.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('Kampagne gefunden: nur ihre Charaktere, ohne Markierung', async () => {
  const list = await basalt.characters('Gruppe A', 'alt');
  assert.deepEqual(list.map((c) => c.id), ['d1']);
  assert.equal(list[0].unassigned, undefined);
  assert.equal(list[0].frontmatter.race, 'Zwerg');
});

test('keine Charaktere mit dieser Kampagne: die des Vaults ohne Kampagne, markiert', async () => {
  const list = await basalt.characters('Gruppe B', 'gruppe-b');
  assert.deepEqual(list.map((c) => c.id), ['z1', 's1']);
  assert.ok(list.every((c) => c.unassigned));
  // Charaktere anderer Kampagnen nie als Ersatz
  const alt = await basalt.characters('Gibt es nicht', 'alt');
  assert.deepEqual(alt.map((c) => c.id), ['x1']);
});

test('Namen hochgeladener Charakterbögen ohne Dateizusatz', () => {
  const n = (title, frontmatter = {}) => basaltCharName({ title, frontmatter });
  assert.equal(n('Mira_Charakterbogen_komplett', { document: 'z.pdf' }), 'Mira');
  assert.equal(n('Tarek_Charakterbogen_Stufe_1_'), 'Tarek');
  assert.equal(n('Borin_Charakterbogen_komplett_2'), 'Borin');
  assert.equal(n('Kael Charakter-Bogen'), 'Kael');
  assert.equal(n('Grimm Eisenfaust'), 'Grimm Eisenfaust');
  assert.equal(n('Charakterbogen'), 'Charakterbogen');
  assert.equal(n('Mira_Notizen', { document: 'm.pdf' }), 'Mira Notizen');
  assert.equal(n('egal', { name: 'Elara Mondlicht' }), 'Elara Mondlicht');
});

test('Bilder und Links auf Anhänge laufen über den eigenen Server, Notiz-Links bleiben', () => {
  const html =
    '<p><a href="/api/v1/vaults/gruppe-b/attachments/Mira-4.pdf">Mira-4.pdf</a> <img src="/api/v1/vaults/gruppe-b/attachments/bild.png?x=1">' +
    ' <a href="http://basalt:4400/gruppe-b/note/01ABC">NPC</a></p>';
  const out = basalt.proxyAttachments(html, 'gruppe-b');
  assert.match(out, /href="\/api\/basalt\/attachments\/Mira-4\.pdf\?vault=gruppe-b"/);
  assert.match(out, /src="\/api\/basalt\/attachments\/bild\.png\?vault=gruppe-b"/);
  assert.match(out, /href="http:\/\/basalt:4400\/gruppe-b\/note\/01ABC"/);
});

test('kein Standard-Vault: Kampagnen mit eigenem Vault gehen, ohne Vault ein klarer Hinweis', async () => {
  const cfg = basalt.saveConfig({ enabled: true, url: basalt.status().url, vault: '' });
  assert.equal(cfg.vault, '');
  assert.equal(basalt.status().vault, '');
  // eigener Vault der Kampagne: wie bisher
  assert.deepEqual((await basalt.characters('Gruppe A', 'alt')).map((c) => c.id), ['d1']);
  // weder eigener noch Standard-Vault
  await assert.rejects(basalt.characters('Test', ''), (err) => err.noVault === true && err.message === basalt.NO_VAULT);
  await assert.rejects(basalt.note('x1', undefined), (err) => err.noVault === true);
  // Verbindungstest ohne Vault prüft nur die Verbindung
  const t = await basalt.test({ vault: '' });
  assert.deepEqual(t.campaigns, []);
  // ungültige Namen gelten als leer, gültige bleiben
  assert.equal(basalt.saveConfig({ enabled: true, url: basalt.status().url, vault: '../x' }).vault, '');
  assert.equal(basalt.saveConfig({ enabled: true, url: basalt.status().url, vault: 'alt' }).vault, 'alt');
});
