// MCP-Schnittstelle Ende-zu-Ende: echter Server mit leerem Datenordner. API-Schlüssel (anlegen, nur Hash, widerrufen,
// Bremse), Rechte (nur Schlüssel, keine Cookies, keine anderen Schnittstellen, nichts löschen), JSON-RPC-Grundlagen und
// jedes Werkzeug einmal – dazu edit_plan atomar mit genauen Fehlermeldungen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freePort } from './free-port.js';

let BASE;
let server;
let dataDir;
const CODE = 'TEST-CODE';

before(async () => {
  const port = await freePort();
  BASE = `http://127.0.0.1:${port}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-mcp-'));
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, SETUP_CODE: CODE, DEMO_CAMPAIGN: '0' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${BASE}/api/version`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error('Server startet nicht');
});

after(async () => {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill();
    await exited;
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function req(method, url, { body, cookie, headers = {}, raw } = {}) {
  const res = await fetch(BASE + url, {
    method,
    redirect: 'manual',
    headers: { ...(body !== undefined || raw ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const set = res.headers.get('set-cookie');
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* kein JSON */
  }
  return { status: res.status, json, headers: res.headers, cookie: set ? set.split(';')[0] : null };
}

let n = 0;
const rpc = (key, method, params, extra = {}) => req('POST', '/mcp', { body: { jsonrpc: '2.0', id: ++n, method, ...(params ? { params } : {}) }, headers: { authorization: `Bearer ${key}`, ...(extra.headers || {}) }, cookie: extra.cookie });
/** Werkzeug aufrufen; liefert { text (erstes Textstück), json (geparst, falls möglich), result }. */
async function call(key, name, args = {}) {
  const r = await rpc(key, 'tools/call', { name, arguments: args });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const result = r.json.result;
  const text = result.content.find((c) => c.type === 'text')?.text || '';
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* Text */
  }
  return { result, text, json, error: !!result.isError };
}

let admin;
let key;
let keyId;
let cid;

test('ohne Konten ist /mcp aus', async () => {
  const r = await rpc('tfk_irgendwas', 'ping');
  assert.equal(r.status, 403);
  assert.match(r.json.error.message, /needs accounts/);
  // Schlüssel anlegen geht ohne Konten auch nicht
  assert.equal((await req('POST', '/api/account/keys', { body: { name: 'x' } })).status, 403);
});

test('Schlüssel anlegen: einmal sichtbar, gespeichert nur als Hash, Liste ohne Geheimnis', async () => {
  admin = (await req('POST', '/api/auth/setup', { body: { code: CODE, name: 'Pold', password: 'geheim123' } })).cookie;
  cid = (await req('POST', '/api/campaigns', { body: { name: 'Testkampagne' }, cookie: admin })).json.id;
  const r = await req('POST', '/api/account/keys', { body: { name: 'Laptop' }, cookie: admin });
  assert.equal(r.status, 201);
  key = r.json.key;
  keyId = r.json.info.id;
  assert.match(key, /^tfk_[A-Za-z0-9_-]{40,}$/);
  assert.equal(r.json.info.name, 'Laptop');
  const list = await req('GET', '/api/account/keys', { cookie: admin });
  assert.equal(list.json.length, 1);
  assert.equal(list.json[0].hint, key.slice(-4));
  assert.ok(!JSON.stringify(list.json).includes(key));
  assert.equal(list.json[0].hash, undefined);
  // auth.json: nur der SHA-256 (das Speichern ist verzögert)
  await new Promise((res) => setTimeout(res, 600));
  const file = fs.readFileSync(path.join(dataDir, 'auth.json'), 'utf8');
  assert.ok(!file.includes(key));
  assert.ok(file.includes(crypto.createHash('sha256').update(key).digest('hex')));
  // ohne Anmeldung keine Schlüssel
  assert.equal((await req('GET', '/api/account/keys')).status, 401);
});

test('Anmeldung: ohne oder mit falschem Schlüssel 401, Cookies zählen nicht', async () => {
  const none = await req('POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'ping' } });
  assert.equal(none.status, 401);
  assert.match(none.headers.get('www-authenticate'), /Bearer/);
  assert.equal((await rpc('tfk_falsch', 'ping')).status, 401);
  // Sitzung einer Person reicht nicht (nur Bearer)
  const withCookie = await req('POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'ping' }, cookie: admin });
  assert.equal(withCookie.status, 401);
  // gekoppelte Anzeige ebenso wenig
  const start = await req('POST', '/api/auth/pair/start', { body: {} });
  await req('POST', '/api/auth/pair/approve', { body: { code: start.json.code, name: 'Tisch' }, cookie: admin });
  const device = (await req('POST', '/api/auth/pair/poll', { body: { pairId: start.json.pairId } })).cookie;
  assert.ok(device);
  assert.equal((await req('POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'ping' }, cookie: device })).status, 401);
  assert.equal((await req('POST', '/api/account/keys', { body: { name: 'x' }, cookie: device })).status, 401);
  // richtiger Schlüssel
  const ok = await rpc(key, 'ping');
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.json.result, {});
});

test('der Schlüssel öffnet nur /mcp, nicht die übrigen Schnittstellen', async () => {
  for (const [m, u] of [['GET', '/api/campaigns'], ['GET', `/api/campaigns/${cid}`], ['DELETE', `/api/campaigns/${cid}`], ['GET', '/api/users'], ['GET', '/api/account/keys']]) {
    const r = await req(m, u, { headers: { authorization: `Bearer ${key}` } });
    assert.equal(r.status, 401, `${m} ${u}`);
  }
  // fremde Webseite (Origin) darf nicht schicken
  const evil = await rpc(key, 'ping', null, { headers: { origin: 'http://evil.example' } });
  assert.equal(evil.status, 403);
});

test('Bremse: viele falsche Schlüssel sperren den Absender', async () => {
  const other = { 'x-forwarded-for': '10.99.0.7' };
  let last;
  for (let i = 0; i < 6; i++) last = await req('POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'ping' }, headers: { authorization: 'Bearer tfk_falsch', ...other } });
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get('retry-after')) > 0);
  // gesperrt – auch mit dem richtigen Schlüssel, solange die Sperre läuft
  assert.equal((await rpc(key, 'ping', null, { headers: other })).status, 429);
  // andere Absender sind nicht betroffen
  assert.equal((await rpc(key, 'ping')).status, 200);
});

test('JSON-RPC: initialize, Benachrichtigung, unbekannte Methode, Parse-Fehler, Stapel, GET', async () => {
  const init = await rpc(key, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(init.json.result.protocolVersion, '2025-03-26');
  assert.ok(init.json.result.capabilities.tools);
  assert.equal(init.json.result.serverInfo.name, 'tabletop-forge-maps');
  assert.match(init.json.result.instructions, /Apply map/);
  const future = await rpc(key, 'initialize', { protocolVersion: '2099-01-01' });
  assert.equal(future.json.result.protocolVersion, '2025-06-18');
  const note = await req('POST', '/mcp', { body: { jsonrpc: '2.0', method: 'notifications/initialized' }, headers: { authorization: `Bearer ${key}` } });
  assert.equal(note.status, 202);
  assert.equal((await rpc(key, 'gibtsnicht')).json.error.code, -32601);
  const bad = await req('POST', '/mcp', { raw: '{"jsonrpc":', headers: { authorization: `Bearer ${key}` } });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, -32700);
  const batch = await req('POST', '/mcp', { body: [{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/x' }, { jsonrpc: '2.0', id: 'b', method: 'ping' }], headers: { authorization: `Bearer ${key}` } });
  assert.deepEqual(batch.json.map((x) => x.id), ['a', 'b']);
  assert.equal((await req('GET', '/mcp', { headers: { authorization: `Bearer ${key}` } })).status, 405);
  assert.equal((await rpc(key, 'ping', null, { headers: { 'mcp-protocol-version': '1999-01-01' } })).status, 400);
  const unknownTool = await rpc(key, 'tools/call', { name: 'delete_map', arguments: {} });
  assert.equal(unknownTool.json.error.code, -32602);
});

test('tools/list: alle Werkzeuge mit Schema, keines löscht Karten', async () => {
  const r = await rpc(key, 'tools/list');
  const names = r.json.result.tools.map((t) => t.name);
  for (const t of ['list_campaigns', 'list_maps', 'catalog', 'create_map', 'get_plan', 'edit_plan', 'preview', 'list_generators', 'generate', 'guide']) assert.ok(names.includes(t), t);
  assert.ok(!names.some((x) => /delete/i.test(x)));
  for (const t of r.json.result.tools) {
    assert.equal(t.inputSchema.type, 'object', t.name);
    assert.ok(t.description.length > 30, t.name);
  }
  const edit = r.json.result.tools.find((t) => t.name === 'edit_plan');
  assert.ok(edit.inputSchema.properties.operations.items.properties.op.enum.includes('add_room'));
  assert.ok(!edit.inputSchema.properties.operations.items.properties.op.enum.some((o) => /map$|campaign/.test(o) && o !== 'set_map'));
  const res = await rpc(key, 'resources/read', { uri: 'tabletop-forge://guide' });
  assert.match(res.json.result.contents[0].text, /Coordinates/);
});

let mapId;

test('Werkzeuge: Kampagnen, Katalog, Karte anlegen, Plan bearbeiten und lesen', async () => {
  const camps = await call(key, 'list_campaigns');
  assert.equal(camps.json.campaigns[0].name, 'Testkampagne');
  const cat = await call(key, 'catalog', { query: 'round table' });
  assert.equal(cat.json.pieces[0].id, 'tableRound');
  assert.deepEqual(cat.json.pieces[0].size, [1.43, 1.43]);
  assert.ok(cat.json.room_themes.includes('tavern'));
  const all = await call(key, 'catalog', {});
  assert.ok(all.json.categories.furniture.pieces > 10);
  assert.ok((await call(key, 'catalog', { category: 'quatsch' })).error);
  const made = await call(key, 'create_map', { campaign: cid, name: 'Taverne', cols: 20, rows: 14 });
  mapId = made.json.map.id;
  // Karte steht im Zustand der Kampagne, gebaut mit dem Kartenbauer
  const st = (await req('GET', `/api/campaigns/${cid}`, { cookie: admin })).json;
  assert.equal(st.maps[mapId].built, true);
  assert.equal(st.maps[mapId].name, 'Taverne');
  const maps = await call(key, 'list_maps', { campaign: 'Testkampagne' });
  assert.deepEqual(maps.json.maps.map((m) => [m.name, m.built, m.cols, m.rows, m.has_plan]), [['Taverne', true, 20, 14, true]]);

  const ops = [
    { op: 'add_room', id: 'hall', x: 3, y: 3, w: 8, h: 6, surface: 'wood' },
    { op: 'add_room', id: 'kitchen', x: 11, y: 3, w: 4, h: 6, surface: 'stone' },
    { op: 'inner_walls' },
    { op: 'add_opening', room: 'hall', side: 'south', at: 4 },
    { op: 'add_opening', kind: 'door', x: 11, y: 7.5, orientation: 'vertical' },
    { op: 'add_opening', kind: 'window', room: 'hall', side: 'north' },
    { op: 'place', id: 'bar1', piece: 'bar', room: 'hall', against: 'east', at: 2.5 },
    { op: 'place', piece: 'fireplace', room: 'hall', against: 'west' },
    { op: 'place', piece: 'tableRound', x: 6, y: 5.5 },
    { op: 'place', piece: 'stool', x: 5, y: 5.5 },
    { op: 'furnish_room', id: 'kitchen', theme: 'kitchen', seed: 4 },
    { op: 'add_terrain', kind: 'path', points: [[7, 9], [7, 12]] },
    { op: 'add_label', text: 'Zum Pony', x: 9, y: 1.5 },
  ];
  const r = await call(key, 'edit_plan', { campaign: cid, map: mapId, operations: ops });
  assert.equal(r.error, false, r.text);
  assert.equal(r.json.results.length, ops.length);
  assert.equal(r.json.results[2].ids.length, 1); // eine Trennwand
  assert.deepEqual([r.json.results[3].x, r.json.results[3].y], [7, 9]);
  // Theke mit dem Rücken zur Ostwand: gedreht 90°, Mitte knapp vor der Wand
  assert.equal(r.json.results[6].rot, 90);
  assert.ok(r.json.results[6].x > 10 && r.json.results[6].x < 11);
  assert.ok(r.json.results[10].furnished > 0);
  assert.match(r.json.note, /Apply map/);

  const plan = await call(key, 'get_plan', { campaign: cid, map: 'Taverne' });
  assert.deepEqual(plan.json.rooms.map((x) => [x.id, x.x, x.y, x.w, x.h]), [['hall', 3, 3, 8, 6], ['kitchen', 11, 3, 4, 6]]);
  assert.equal(plan.json.rooms[1].theme, 'kitchen');
  assert.equal(plan.json.openings.length, 3);
  assert.equal(plan.json.openings[1].orientation, 'vertical');
  assert.ok(plan.json.objects.some((o) => o.id === 'bar1' && o.piece === 'bar' && o.rot === 90));
  assert.equal(plan.json.pieces.bar, 'Bar counter');
  assert.equal(plan.json.terrain.path[0].ref, 'path#0');
  assert.equal(plan.json.labels[0].text, 'Zum Pony');
  assert.match(plan.json.image_status, /Apply map/);
  // gespeichert wie vom Kartenbauer, mit Hinweis „noch nicht übernommen“
  const scene = JSON.parse(fs.readFileSync(path.join(dataDir, 'campaigns', cid, 'scenes', `${mapId}.json`), 'utf8'));
  assert.equal(scene.unbaked, true);
  assert.equal(scene.rooms[0].w, 8 * 70);
  const viaApi = await req('GET', `/api/campaigns/${cid}/scenes/${mapId}`, { cookie: admin });
  assert.equal(viaApi.json.rooms.length, 2);
});

test('edit_plan ist atomar und meldet die fehlerhafte Operation genau', async () => {
  const before = fs.readFileSync(path.join(dataDir, 'campaigns', cid, 'scenes', `${mapId}.json`), 'utf8');
  const cases = [
    [[{ op: 'add_room', x: 1, y: 10, w: 2, h: 2 }, { op: 'place', piece: 'tabel', x: 2, y: 11 }], /Operation 2 \(place\): unknown piece "tabel".*table/],
    [[{ op: 'add_room', x: 18, y: 1, w: 4, h: 3 }], /Operation 1 \(add_room\): .*outside the map/],
    [[{ op: 'add_label', text: 'a', x: 1, y: 1 }, { op: 'remove', id: 'gibtsnicht' }], /Operation 2 \(remove\): No element with id "gibtsnicht"/],
    [[{ op: 'add_opening', x: 1, y: 1, orientation: 'horizontal' }], /no wall at \(1, 1\)/],
    [[{ op: 'add_room', id: 'hall', x: 1, y: 10, w: 2, h: 2 }], /id "hall" is already used/],
    [[{ op: 'fly' }], /unknown op "fly"/],
    [[{ op: 'add_room', x: 'drei', y: 1, w: 2, h: 2 }], /"x" must be a number/],
    [[{ op: 'add_room', x: 1, y: 1, w: 2, h: 2, surface: 'lava' }], /"surface" must be one of wood/],
    [[{ op: 'add_terrain', kind: 'water', points: [[1, 1]], floor: 2 }], /Floor 2 does not exist/],
    [[{ op: 'set_map', cols: 90 }], /"cols" must be between 6 and 80/],
    [[{ op: 'set_map', cols: 80, rows: 80 }], /at most 3600/],
  ];
  for (const [ops, re] of cases) {
    const r = await call(key, 'edit_plan', { campaign: cid, map: mapId, operations: ops });
    assert.equal(r.error, true, JSON.stringify(ops));
    assert.match(r.text, re);
    assert.match(r.text, /Nothing was changed/);
  }
  assert.equal(fs.readFileSync(path.join(dataDir, 'campaigns', cid, 'scenes', `${mapId}.json`), 'utf8'), before);
  // leere Liste und zu viele Operationen
  assert.ok((await call(key, 'edit_plan', { campaign: cid, map: mapId, operations: [] })).error);
  assert.ok((await call(key, 'edit_plan', { campaign: cid, map: mapId, operations: Array.from({ length: 501 }, () => ({ op: 'inner_walls' })) })).error);
});

test('edit_plan: verschieben, entfernen, Stockwerk, Warnungen', async () => {
  const r = await call(key, 'edit_plan', {
    campaign: cid,
    map: mapId,
    operations: [
      { op: 'place', id: 'st2', piece: 'stool', x: 6, y: 5.5 }, // mitten auf dem Tisch
      { op: 'move', id: 'st2', x: 7, y: 5.5, rot: 45 },
      { op: 'move', id: 'kitchen', dx: 0, dy: 1 },
      { op: 'add_floor', which: 'upper' },
      { op: 'add_room', id: 'loft', x: 3, y: 3, w: 8, h: 6, floor: 1 },
      { op: 'remove', id: 'bar1' },
    ],
  });
  assert.equal(r.error, false, r.text);
  assert.match(r.json.warnings.join(' '), /stool overlaps tableRound/);
  assert.equal(r.json.results[3].floor, 1);
  const plan = await call(key, 'get_plan', { campaign: cid, map: mapId });
  const st2 = plan.json.objects.find((o) => o.id === 'st2');
  assert.deepEqual([st2.piece, st2.x, st2.y, st2.rot], ['stool', 7, 5.5, 45]);
  assert.equal(plan.json.rooms.find((x) => x.id === 'kitchen').y, 4);
  assert.ok(!plan.json.objects.some((o) => o.id === 'bar1'));
  assert.equal(plan.json.floors.uppers, 1);
  const up = await call(key, 'get_plan', { campaign: cid, map: mapId, floor: 1 });
  assert.equal(up.json.rooms[0].id, 'loft');
  // Raum entfernen nimmt seine Einrichtung mit
  const rm = await call(key, 'edit_plan', { campaign: cid, map: mapId, operations: [{ op: 'remove', id: 'kitchen' }] });
  assert.ok(rm.json.results[0].also_removed_objects > 0);
  const after = await call(key, 'get_plan', { campaign: cid, map: mapId, detail: 'summary' });
  assert.equal(after.json.counts.rooms, 1);
});

test('preview liefert ein PNG mit Legende', async () => {
  const r = await call(key, 'preview', { campaign: cid, map: mapId, scale: 20 });
  assert.equal(r.error, false);
  const img = r.result.content.find((c) => c.type === 'image');
  assert.equal(img.mimeType, 'image/png');
  const buf = Buffer.from(img.data, 'base64');
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const legend = r.result.content.at(-1).text;
  assert.match(legend, /R1 = hall/);
  assert.match(legend, /tableRound \(Round table\)/);
  // auch für ein Obergeschoss und direkt aus edit_plan
  assert.equal((await call(key, 'preview', { campaign: cid, map: mapId, floor: 1 })).error, false);
  const e = await call(key, 'edit_plan', { campaign: cid, map: mapId, operations: [{ op: 'add_label', text: 'Hof', x: 15, y: 12 }], preview: true });
  assert.ok(e.result.content.some((c) => c.type === 'image'));
});

test('generate, list_generators und guide', async () => {
  const gens = await call(key, 'list_generators');
  const building = gens.json.generators.find((g) => g.kind === 'building');
  assert.ok(building.params.find((p) => p.key === 'archetype').options.some((o) => o.value === 'inn'));
  // vorhandener Inhalt wird nur mit replace ersetzt
  const no = await call(key, 'generate', { campaign: cid, map: mapId, kind: 'building' });
  assert.equal(no.error, true);
  assert.match(no.text, /replace: true/);
  const m2 = (await call(key, 'create_map', { campaign: cid, name: 'Erzeugt' })).json.map.id;
  const g = await call(key, 'generate', { campaign: cid, map: m2, kind: 'building', params: { archetype: 'smithy', size: 'S' }, seed: 3 });
  assert.equal(g.error, false, g.text);
  assert.ok(g.json.rooms > 0 && g.json.objects > 0);
  assert.equal(g.json.params.archetype, 'smithy');
  const plan = await call(key, 'get_plan', { campaign: cid, map: m2, detail: 'summary' });
  assert.ok(plan.json.counts.rooms > 0);
  assert.ok((await call(key, 'generate', { campaign: cid, map: m2, kind: 'mondbasis', replace: true })).error);
  const guide = await call(key, 'guide');
  assert.match(guide.text, /Workflow/);
});

test('unbekannte Karten und Kampagnen werden klar gemeldet', async () => {
  assert.match((await call(key, 'get_plan', { campaign: cid, map: 'gibtsnicht' })).text, /Map "gibtsnicht" not found/);
  assert.match((await call(key, 'list_maps', { campaign: 'Gibtsnicht' })).text, /Campaign "Gibtsnicht" not found/);
  assert.match((await call(key, 'create_map', { campaign: cid, name: 'x', cols: 70, rows: 70 })).text, /3600/);
});

test('widerrufener Schlüssel gilt sofort nicht mehr', async () => {
  assert.equal((await req('DELETE', `/api/account/keys/${keyId}`, { cookie: admin })).status, 204);
  assert.equal((await rpc(key, 'ping')).status, 401);
  assert.equal((await req('DELETE', `/api/account/keys/${keyId}`, { cookie: admin })).status, 404);
});
