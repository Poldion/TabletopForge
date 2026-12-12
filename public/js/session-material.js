// Material einer Session (Frage 7: „Material“ geht im Ablauf auf) – ohne DOM, damit es sich testen lässt.
// Was beim Spielen griffbereit ist (Kartenleiste, Vorladen auf den Anzeigen), ergibt sich aus den Szenen; dazu kommt
// ein Fach „ohne Szene“ für Karten, Handouts und Lore, die zur Session gehören, aber zu keiner Szene.
// Gespeichert wird wie bisher: session.mapIds/assetIds/loreIds (die Karten und Handouts der Szenen stehen dort mit
// drin, siehe linkMaterial in session-views.js); scene.mapId/assetIds/loreIds/creatureIds/encounterIds
// (ältere Szenen: encounterId, siehe sceneEncounterIds).
import { scenesOf, sceneEncounterIds } from '../../shared/sessions.js';

/** Fächer des Materials und ihre Felder an Session bzw. Szene. */
export const MATERIAL_KINDS = [
  { key: 'maps', session: 'mapIds', scene: (sc) => (sc.mapId ? [sc.mapId] : []) },
  { key: 'assets', session: 'assetIds', scene: (sc) => sc.assetIds || [] },
  { key: 'lore', session: 'loreIds', scene: (sc) => sc.loreIds || [] },
  { key: 'creatures', session: null, scene: (sc) => sc.creatureIds || [] },
  { key: 'encounters', session: null, scene: sceneEncounterIds },
];

/**
 * { fromScenes: { maps: [{ id, scenes: [Nummer …] }], assets, lore, creatures, encounters },
 *   loose: { maps: [id …], assets, lore } }
 * Nummern der Szenen ab 1 in der Reihenfolge des Ablaufs. Gelöschtes (nicht mehr in st) fällt weg.
 */
export function sessionMaterial(st, session) {
  const scenes = scenesOf(session);
  const exists = (key, id) => !!st?.[key]?.[id];
  const fromScenes = {};
  for (const k of MATERIAL_KINDS) {
    const seen = new Map();
    scenes.forEach((sc, i) => {
      for (const id of k.scene(sc)) {
        if (!exists(k.key, id)) continue;
        if (!seen.has(id)) seen.set(id, []);
        if (!seen.get(id).includes(i + 1)) seen.get(id).push(i + 1);
      }
    });
    fromScenes[k.key] = [...seen].map(([id, nums]) => ({ id, scenes: nums }));
  }
  const loose = {};
  for (const k of MATERIAL_KINDS.filter((x) => x.session)) {
    const inScenes = new Set(fromScenes[k.key].map((x) => x.id));
    loose[k.key] = [...new Set(session?.[k.session] || [])].filter((id) => exists(k.key, id) && !inScenes.has(id));
  }
  return { fromScenes, loose };
}
