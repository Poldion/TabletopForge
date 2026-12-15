// Login-Bremse: die Liste der Fehlversuche bleibt begrenzt, auch bei vielen verschiedenen Schlüsseln.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-login-'));
const auth = await import('../server/auth.js');

test('Fehlversuche: höchstens 5000 Schlüssel, Sperre wirkt weiter', () => {
  for (let i = 0; i < 6000; i++) auth.loginFailed(`1.2.3.4|name${i}`);
  assert.ok(auth.failureCount() <= 5000);
  for (let i = 0; i < 5; i++) auth.loginFailed('9.9.9.9|mira');
  assert.ok(auth.loginBlocked('9.9.9.9|mira') > 0);
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
});
