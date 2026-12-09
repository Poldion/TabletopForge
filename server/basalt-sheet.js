// Kampfwerte aus einem Charakter-Steckbrief von BasaltNotes (ab 0.33: Vorlage mit Abschnitten wie „Kampfwerte“, Zahlen
// als Markdown-Tabellen). Das Modell schreibt die Tabellen nicht immer gleich – mal Zeile für Zeile („| RK | 15 |“), mal
// als Kopfzeile mit Werten darunter („| RK | TP | Initiative |“ / „| 15 | 24 | +2 |“), mal als „Rüstungsklasse: 15“.
// Darum werden alle Paare aus Beschriftung und Wert gesammelt und nur eindeutig erkannte Werte übernommen.

const norm = (s) =>
  String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const LABELS = {
  ac: /^(rk|rüstungsklasse|ruestungsklasse|ac|armou?r class)\b/,
  // Trefferpunkte – nicht Trefferwürfel, temporäre oder aktuelle TP
  hp: /^(max(\.|imale|imum)?\s*)?(tp|trefferpunkte|hp|hit points)(\s*[-(]?\s*(max(\.|imum)?|maximum)\)?)?$|^(trefferpunktemaximum|tp-maximum|hit point maximum)$/,
  passive: /^passive?\s*(wahrnehmung|weisheit\s*\(wahrnehmung\)|perception|wisdom\s*\(perception\))$/,
};
const RANGE = { ac: [1, 40], hp: [1, 999], passive: [1, 40] };

/** Erste Zahl (bei „aktuell / max“ die letzte) eines Werts, sonst null. */
function numberOf(key, value) {
  const v = norm(value).replace(/[−–]/g, '-');
  const nums = [...v.matchAll(/(?<![\w+-])\d{1,3}(?![\d,.]\d)/g)].map((m) => Number(m[0]));
  if (!nums.length) return null;
  const n = key === 'hp' && /\//.test(v) ? nums[nums.length - 1] : nums[0];
  return n >= RANGE[key][0] && n <= RANGE[key][1] ? n : null;
}

/** Paare (Beschriftung, Wert) aus Tabellen und „Beschriftung: Wert“-Zeilen. */
function pairs(md) {
  const out = [];
  const lines = String(md || '').split('\n');
  const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const isSep = (l) => /^\s*\|?\s*:?-{2,}/.test(l) && /^[\s|:-]+$/.test(l);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\|.*\|/.test(l)) {
      // Tabelle: Zeilen sammeln
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        if (!isSep(lines[i])) rows.push(cells(lines[i]));
        i++;
      }
      i--;
      for (const r of rows) for (let c = 0; c + 1 < r.length; c += 2) out.push([r[c], r[c + 1]]); // Zeile für Zeile (auch „| RK | 15 | TP | 24 |“)
      if (rows.length >= 2) for (let r = 1; r < rows.length; r++) rows[0].forEach((h, c) => rows[r][c] !== undefined && out.push([h, rows[r][c]])); // Kopfzeile + Werte
      continue;
    }
    // „Rüstungsklasse: 15“, „- **TP:** 24“, „RK 15“ in Listen
    const m = /^\s*(?:[-*+]\s*)?(?:\*\*)?([^:|]{2,40}?)(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/.exec(l);
    if (m) out.push([m[1], m[2]]);
  }
  return out;
}

/** Abschnitt „## Kampfwerte“ (oder englisch „Combat“) ohne die übrigen. */
function section(md, re) {
  const s = String(md || '');
  const m = new RegExp(`^##\\s*(${re.source})[^\\n]*\\n`, 'im').exec(s);
  if (!m) return '';
  const rest = s.slice(m.index + m[0].length);
  const end = rest.search(/^##\s/m);
  return end >= 0 ? rest.slice(0, end) : rest;
}

/**
 * Rüstungsklasse, Trefferpunkte (Maximum) und passive Wahrnehmung aus dem Text einer Charakter-Notiz. Erst im
 * Abschnitt Kampfwerte, dann im ganzen Text; je Wert gilt der erste eindeutige Treffer. Fehlendes bleibt weg.
 */
export function characterStats(body) {
  const md = String(body || '').replace(/<!--[\s\S]*?-->/g, '');
  const stats = {};
  for (const part of [section(md, /kampfwerte|kampf|combat( stats)?/), md]) {
    for (const [label, value] of pairs(part)) {
      const l = norm(label);
      for (const key of Object.keys(LABELS)) {
        if (stats[key] !== undefined || !LABELS[key].test(l)) continue;
        const n = numberOf(key, value);
        if (n !== null) stats[key] = n;
      }
    }
  }
  return stats;
}
