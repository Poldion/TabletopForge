// Sandbox für Pack-Generatoren: /js/pack-sandbox.js ist das Skript des Web Workers, in dem der Kartenbauer fremden
// Generator-Code ausführt (public/js/pack-gen.js). Es wird hier aus drei Teilen zusammengesetzt – den DOM-freien
// Hilfsmodulen public/js/mb-geom.js (GEOM) und public/js/gen/building-core.js (CORE), jeweils in eine Funktion
// gekapselt, und der Laufzeit server/sandbox-runtime.js – und mit einer strengen Content-Security-Policy ausgeliefert:
//   default-src 'none'  → kein fetch/XHR/WebSocket/EventSource (connect-src), keine weiteren Worker (worker-src)
//   script-src blob:    → nur der Generator selbst (blob:-Adresse, im Worker angelegt), kein importScripts/import()
//                         von Adressen der App oder fremder Server
// Ein einziges Skript ohne Nachladen: darum braucht der Worker kein 'self' in script-src und kann auch keine
// Adressen der App mit der Anmeldung (Cookies) abrufen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SANDBOX_WORKER_CSP = "default-src 'none'; script-src blob:; worker-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'";

/**
 * ES-Modul (nur „export function/const …“, „export { a }“ und „import { a } from '…'“) in einen Ausdruck umschreiben,
 * der ein Objekt mit allen Exporten liefert. deps: Modulpfad → Name eines vorher definierten Objekts.
 */
export function moduleToIife(src, deps = {}) {
  const names = [];
  let body = src.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?[ \t]*$/gm, (m, list, spec) => {
    if (!deps[spec]) throw new Error(`pack sandbox: unknown import ${spec}`);
    return `const {${list.replace(/\s+as\s+/g, ': ')}} = ${deps[spec]};`;
  });
  body = body.replace(/^export\s+(async\s+function\*?|function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm, (m, kw, name) => {
    names.push(name);
    return `${kw} ${name}`;
  });
  body = body.replace(/^export\s*\{([^}]*)\};?[ \t]*$/gm, (m, list) => {
    names.push(...list.split(',').map((s) => s.trim()).filter(Boolean));
    return '';
  });
  if (/^\s*(?:import|export)\b/m.test(body)) throw new Error('pack sandbox: unsupported module syntax');
  return `(() => {\n'use strict';\n${body}\nreturn { ${[...new Set(names)].join(', ')} };\n})()`;
}

let cached = null;
/** Quelltext des Worker-Skripts (einmal gebaut, danach aus dem Speicher). */
export function sandboxSource() {
  if (cached) return cached;
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const geom = moduleToIife(read('public/js/mb-geom.js'));
  const core = moduleToIife(read('public/js/gen/building-core.js'), { '../mb-geom.js': 'GEOM' });
  cached = `// Tabletop Forge – sandbox for map generators from asset packs (built by server/pack-sandbox.js)\nconst GEOM = ${geom};\nconst CORE = ${core};\n${read('server/sandbox-runtime.js')}`;
  return cached;
}

/** Route /js/pack-sandbox.js (frei abrufbar wie alle Skripte der Oberfläche – es enthält keine Daten). */
export function installSandbox(app) {
  app.get('/js/pack-sandbox.js', (req, res) => {
    let src;
    try {
      src = sandboxSource();
    } catch (err) {
      console.error('Building the generator sandbox failed:', err);
      return res.status(500).type('text/plain').send('sandbox unavailable');
    }
    res.set('Content-Security-Policy', SANDBOX_WORKER_CSP);
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'no-cache');
    res.type('text/javascript; charset=utf-8').send(src);
  });
}
