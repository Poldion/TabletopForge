// MCP-Schnittstelle: eingebauten Kartengenerator in einem eigenen Thread rechnen (server/mcp.js „generate“). Große
// Karten brauchen einige Sekunden – der Server (Spieltisch, Anzeigen) läuft währenddessen weiter.
import { parentPort, workerData } from 'node:worker_threads';
import { catalogWith, runGenerator, PlanError } from './mcp-plan.js';

const { kind, params, seed, packs, lang } = workerData;
try {
  const cat = await catalogWith(packs);
  parentPort.postMessage({ ok: true, ...(await runGenerator(kind, params, seed, cat, lang)) });
} catch (err) {
  parentPort.postMessage({ ok: false, message: String(err?.message || err), plan: err instanceof PlanError });
}
