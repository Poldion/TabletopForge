// Anzeigename eines Charakters aus BasaltNotes (ohne DOM, auch in Tests nutzbar).

/**
 * Eigenschaft „name“, sonst der Titel der Notiz. Hochgeladene Charakterbögen heißen wie ihre Datei
 * („Mira_Charakterbogen_komplett“, „Tarek_Charakterbogen_Stufe_1_“) – dann ohne den Dateizusatz („Mira“, „Tarek“).
 */
export function basaltCharName(c) {
  const fm = c?.frontmatter || {};
  if (typeof fm.name === 'string' && fm.name.trim()) return fm.name.trim();
  const title = String(c?.title || '').trim();
  // „_“ zählt für \b als Wortzeichen – darum das Ende ausdrücklich: Leerzeichen, _, -, . oder Schluss
  const sheet = /[\s_-]*(charakter[\s_-]?bogen|character[\s_-]?sheet)(?:[\s_.-].*)?$/i;
  if (!sheet.test(title) && !fm.document) return title;
  const cut = title.replace(sheet, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  return cut || title.replace(/_+/g, ' ').trim();
}
