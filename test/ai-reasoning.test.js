// Sprachmodell: reasoning_effort geht mit (Vorgabe „none“); lehnt der Server den Parameter ab, einmal ohne ihn.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-ai-'));
const ai = await import('../server/ai.js');
const seen = [];
let reject = false;
const server = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    const body = JSON.parse(b || '{}');
    seen.push(body);
    res.setHeader('content-type', 'application/json');
    if (reject && body.reasoning_effort) return res.writeHead(400).end(JSON.stringify({ error: { message: 'unknown parameter reasoning_effort' } }));
    res.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
after(() => {
  server.close();
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
});
const url = `http://127.0.0.1:${server.address().port}`;

test('Vorgabe: reasoning_effort none', async () => {
  ai.saveConfig({ text: { enabled: true, url, model: 'm' } });
  assert.equal(await ai.chat({ messages: [{ role: 'user', content: 'hi' }] }), 'ok');
  assert.equal(seen.at(-1).reasoning_effort, 'none');
});

test('einstellbar, leer = nicht mitschicken; Ablehnung → ohne Parameter wiederholen', async () => {
  ai.saveConfig({ text: { enabled: true, url, model: 'm', reasoning: 'low' } });
  await ai.chat({ messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(seen.at(-1).reasoning_effort, 'low');
  ai.saveConfig({ text: { enabled: true, url, model: 'm', reasoning: '' } });
  await ai.chat({ messages: [{ role: 'user', content: 'hi' }] });
  assert.equal('reasoning_effort' in seen.at(-1), false);
  ai.saveConfig({ text: { enabled: true, url, model: 'm', reasoning: 'none' } });
  reject = true;
  assert.equal(await ai.chat({ messages: [{ role: 'user', content: 'hi' }] }), 'ok');
  assert.equal('reasoning_effort' in seen.at(-1), false);
});
