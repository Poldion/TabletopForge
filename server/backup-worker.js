// Worker-Thread für den Import: liest und prüft ein JSON-Dokument einer Sicherung (siehe backup-json.js), damit ein
// großes oder präpariertes campaign.json den Server nicht blockiert. Antwortet mit dem Ergebnis von readBackupJson.
import { parentPort, workerData } from 'node:worker_threads';
import { readBackupJson } from './backup-json.js';

const { buf, kind, roots, name, maxValues } = workerData;
parentPort.postMessage(readBackupJson(buf, { kind, roots: new Set(roots), name, maxValues }));
