// Regelversion einer Kampagne (D&D 5e: Regeln von 2014 oder 2024) – Vorgabe für alles, was nach Regeln rechnet, zuerst
// für neue Reise-Routen (jede Route behält ihre eigene Wahl und bleibt änderbar). Gespeichert als campaign.rulesVersion.
// Bestehende Kampagnen bleiben auf 2014 (so rechneten sie bisher); auch neue Kampagnen beginnen mit 2014, bis jemand
// unter Einstellungen › Kampagne › Regeln & Kampf etwas anderes wählt. Ohne DOM (Server, Oberfläche und Tests).

export const RULES_VERSIONS = ['2014', '2024'];
export const DEFAULT_RULES_VERSION = '2014';

/** Regelversion einer Kampagne ('2014' | '2024'); fehlt sie oder ist sie unbekannt: 2014. */
export const rulesVersionOf = (campaign) => (RULES_VERSIONS.includes(campaign?.rulesVersion) ? campaign.rulesVersion : DEFAULT_RULES_VERSION);

/**
 * Ältere Kampagne einmalig umstellen (beim Laden auf dem Server): ohne gültige Regelversion wird 2014 fest eingetragen –
 * so ändert sich nichts, auch wenn die Vorgabe für neue Kampagnen später einmal eine andere wird. Liefert true, wenn sich
 * etwas geändert hat.
 */
export function migrateRulesVersion(st) {
  if (!st || typeof st !== 'object') return false;
  if (RULES_VERSIONS.includes(st.rulesVersion)) return false;
  st.rulesVersion = DEFAULT_RULES_VERSION;
  return true;
}
