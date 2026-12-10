// Türen und Räume einer gebauten Karte. Die Türen stehen nicht im Kartenbild, sondern werden im Spiel darüber gezeichnet –
// so lassen sie sich öffnen und schließen, und eine geschlossene Tür hält das Licht auf wie eine Wand.
// Ohne DOM-Zugriff außer der übergebenen Zeichenfläche, damit sich die Rechnung ohne Browser testen lässt.
import { bannerFont, BANNER_INK, loadBannerFont } from './gen/region-font.js';

const INK = '#2a1e10';
/** Winkel, um den ein offenes Türblatt um sein Scharnier schwenkt. */
export const DOOR_SWING = -1.42;

/** Strecke, die eine geschlossene Tür versperrt: [x1, y1, x2, y2]. */
export function doorSegment(d) {
  if (d.seg) return d.seg;
  const ux = (Math.cos(d.a) * d.w) / 2;
  const uy = (Math.sin(d.a) * d.w) / 2;
  return [d.x - ux, d.y - uy, d.x + ux, d.y + uy].map((v) => Math.round(v * 10) / 10);
}

/**
 * Sperrstrecke einer Tür, an die Wandenden geheftet: In runden Wänden endet die Lücke auf dem Bogen, die Tür aber
 * wäre eine gerade Sehne – ohne das Heften bliebe ein Spalt, durch den Licht fällt.
 */
export function sealDoor(d, walls, slack = Math.max(16, d.w / 4), off = 0) {
  // off: Lage quer zur Tür (entlang der Normale) – die Seiten einer massiven Mauer statt ihrer Bezugslinie
  const seg = doorSegment({ ...d, x: d.x - Math.sin(d.a) * off, y: d.y + Math.cos(d.a) * off, seg: null });
  for (const i of [0, 2]) {
    let best = null;
    for (const w of walls) {
      for (const k of [0, 2]) {
        const dist = Math.hypot(w[k] - seg[i], w[k + 1] - seg[i + 1]);
        if (dist < slack && (!best || dist < best.dist)) best = { dist, x: w[k], y: w[k + 1] };
      }
    }
    if (best) (seg[i] = best.x), (seg[i + 1] = best.y);
  }
  return seg;
}

/** Wände der Karte samt aller geschlossenen Türen. */
export function wallsWithDoors(map) {
  const walls = map.walls || [];
  const shut = Object.values(map.doors || {}).filter((d) => !d.open);
  // Geheimtür in massiver Mauer: zu sperrt sie an beiden Mauerseiten, der Gang dahinter bleibt verborgen
  return shut.length ? walls.concat(shut.flatMap((d) => d.segs || [doorSegment(d)])) : walls;
}

/** Kennung des Türzustands – ändert sich, sobald eine Tür auf- oder zugeht. */
export const doorState = (map) => (map.doors ? Object.values(map.doors).map((d) => (d.open ? 1 : 0)).join('') : '');

/** Tür an der Stelle (x, y) – getroffen wird die Türöffnung, gleich ob das Blatt offen oder zu ist. */
export function doorAt(map, x, y, slack = 0) {
  for (const d of Object.values(map.doors || {})) {
    const dx = x - d.x;
    const dy = y - d.y;
    const t = dx * Math.cos(d.a) + dy * Math.sin(d.a);
    const n = -dx * Math.sin(d.a) + dy * Math.cos(d.a);
    if (Math.abs(t) <= d.w / 2 + slack && Math.abs(n) <= 13 + slack) return d;
  }
  return null;
}

const inPoly = (p, x, y) => {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
  }
  return inside;
};
const polyArea = (p) => {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return Math.abs(a) / 2;
};

/**
 * Raum (Fläche zwischen Wänden) an der Stelle (x, y) oder null. Zuerst zählt die knappe Fläche bis zur Wandmitte –
 * so trifft ein Klick nahe der Wand nicht den Nachbarraum; erst danach die weite, die über die Wand hinausreicht.
 */
export function zoneAt(map, x, y) {
  for (const key of ['in', 'pts']) {
    let best = null;
    for (const z of map.zones || []) {
      const p = z[key] || z.pts;
      if (!inPoly(p, x, y) || (z.holes || []).some((h) => inPoly(h, x, y))) continue;
      const area = polyArea(p);
      if (!best || area < best.area) best = { zone: z, area };
    }
    if (best) return best.zone;
  }
  return null;
}

/** Nebel-Anweisung, die einen Raum auf- oder zudeckt. */
export const zoneOp = (zone, hide = false) => ({ m: hide ? 'hide' : 'reveal', s: 'poly', pts: zone.pts, ...(zone.holes ? { holes: zone.holes } : {}), z: zone.id });

/** Ist der Raum schon aufgedeckt (seit dem letzten Verdecken)? */
export function zoneShown(map, zone) {
  const ops = map.fog?.ops || [];
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    if (op.m === 'hide') return false;
    if (op.s === 'all' || op.z === zone.id) return true;
  }
  return false;
}

/**
 * Tür zeichnen: zu quer in der Öffnung, offen um das Scharnier geschwenkt.
 * Eine Geheimtür ist geschlossen nur für die Spielleitung markiert (dm) – am Tisch steht dort die Wand aus dem Kartenbild.
 * Offen zeigt sie den Durchgang und ein Stück Wand, das zur Seite geschwenkt ist.
 */
export function drawDoor(c, d, { dm = false } = {}) {
  const w = d.w;
  c.save();
  c.translate(d.x, d.y);
  c.rotate(d.a);
  if (d.plain) {
    // Tür einer eingelesenen Karte: steht schon im Kartenbild – nur die Spielleitung sieht, ob sie offen oder zu ist
    if (dm) {
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(20,14,8,.7)';
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(-w / 2, 0);
      c.lineTo(w / 2, 0);
      c.stroke();
      c.strokeStyle = d.open ? '#7ad67a' : d.locked ? '#e8c04a' : '#ff9a5a';
      c.lineWidth = 3.5;
      if (d.open) c.setLineDash([7, 7]);
      c.stroke();
      c.setLineDash([]);
    }
    c.restore();
    return;
  }
  if (d.gate) {
    // Tor: zwei schwere Flügel mit Eisenbändern. In der Burgmauer sitzen die Angeln an den Innenkanten der Tortürme;
    // offen schwenken beide Flügel zur selben Seite (d.sw: in den Hof)
    const stone = d.wall === 'rampart';
    const hinge = stone ? w / 2 - 12 : w / 2;
    const t = stone ? 9 : 4.5;
    const sw = d.sw || -1;
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * hinge, 0);
      c.scale(-side, sw < 0 ? 1 : -1);
      if (d.open) c.rotate(-1.4);
      const L = hinge - (d.open ? 0 : 1);
      if (d.open) {
        c.fillStyle = 'rgba(40,24,34,.2)';
        c.fillRect(3, t - 2, L - 3, 8);
      }
      c.beginPath();
      c.rect(0, -t, L, 2 * t);
      c.fillStyle = d.open ? '#73593a' : '#6b5236';
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2.4;
      c.lineJoin = 'round';
      c.stroke();
      // Bohlenfuge und zwei Eisenbänder
      c.strokeStyle = 'rgba(42,30,16,.45)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(3, 0);
      c.lineTo(L - 3, 0);
      c.stroke();
      c.strokeStyle = '#3d3a34';
      c.lineWidth = 3;
      c.beginPath();
      for (const k of [0.28, 0.72]) {
        c.moveTo(L * k, -t + 1.5);
        c.lineTo(L * k, t - 1.5);
      }
      c.stroke();
      c.restore();
    }
    if (dm && d.locked) {
      c.fillStyle = '#e8c04a';
      c.strokeStyle = INK;
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, -5, 4.6, Math.PI, 0);
      c.stroke();
      c.fillRect(-6.5, -5, 13, 10);
      c.strokeRect(-6.5, -5, 13, 10);
    }
    c.restore();
    return;
  }
  if (d.secret && !d.open) {
    if (dm) {
      c.setLineDash([5, 4]);
      c.strokeStyle = '#d9a6ff';
      c.lineWidth = 2.4;
      c.strokeRect(-w / 2, -10, w, 20);
      c.setLineDash([]);
      c.fillStyle = d.found ? 'rgba(150,90,200,.12)' : 'rgba(150,90,200,.3)';
      c.fillRect(-w / 2, -10, w, 20);
    }
    if (d.found) {
      // entdeckt, aber zu: eine feine Fuge verrät die Tür in der Wand
      c.strokeStyle = 'rgba(42,30,16,.75)';
      c.lineWidth = 1.4;
      c.beginPath();
      for (const x of [-w / 2 + 2, w / 2 - 2]) {
        c.moveTo(x, -8);
        c.lineTo(x, 8);
      }
      c.stroke();
    }
    c.restore();
    return;
  }
  // Wandstärke und Farbe des Stücks, das bei der Geheimtür zur Seite schwenkt
  const [thick, slab] = { wood: [8, '#806743'], timber: [14, '#8a6c44'], palisade: [15, '#7a6242'], rampart: [30, '#a9a58c'], rail: [9, '#8c6d45'], hull: [17, '#5c4730'] }[d.wall] || [14, '#a9a58c'];
  if (d.secret) {
    // Durchgang: die Wand aus dem Kartenbild überdecken (in massiver Mauer die ganze Laibung, d.deep = [lo, hi])
    const [g0, g1] = d.deep ? [d.deep[0] - 2.5, d.deep[1] + 2.5] : [-(thick / 2 + 2.5), thick / 2 + 2.5];
    c.fillStyle = '#2b2520';
    c.fillRect(-w / 2, g0, w, g1 - g0);
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    for (const x of [-w / 2, w / 2]) {
      c.moveTo(x, g0);
      c.lineTo(x, g1);
    }
    c.stroke();
  }
  c.translate(-w / 2, 0);
  if (d.open) {
    // Schatten des offenen Blatts auf dem Boden
    c.save();
    c.rotate(DOOR_SWING);
    c.fillStyle = 'rgba(40,24,34,.22)';
    c.fillRect(2, 0, w - 2, d.secret ? thick / 2 + 6 : 9);
    c.restore();
    c.rotate(DOOR_SWING);
  }
  const t = d.secret ? (d.deep ? 7 : thick / 2 - 0.5) : 3.5;
  c.beginPath();
  if (c.roundRect) c.roundRect(0, -t, w, 2 * t, 1.4);
  else c.rect(0, -t, w, 2 * t);
  c.fillStyle = d.secret ? slab : d.open ? '#84653c' : '#7a5c36';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.6;
  c.lineJoin = 'round';
  c.stroke();
  // Bretter- oder Steinfugen
  c.strokeStyle = 'rgba(42,30,16,.4)';
  c.lineWidth = 1;
  c.beginPath();
  for (const k of [0.34, 0.67]) {
    c.moveTo(w * k, -t + 0.5);
    c.lineTo(w * k, t - 0.5);
  }
  c.stroke();
  if (!d.secret) {
    c.fillStyle = '#b0a060';
    c.beginPath();
    c.arc(w - 9, 0, 2, 0, 7);
    c.fill();
    c.fillStyle = INK;
    c.beginPath();
    c.arc(0.5, 0, 2.6, 0, 7);
    c.fill();
  }
  if (dm && d.locked) {
    // Schloss – nur für die Spielleitung
    c.fillStyle = '#e8c04a';
    c.strokeStyle = INK;
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(w / 2, -4.5, 4.2, Math.PI, 0);
    c.stroke();
    c.fillRect(w / 2 - 6, -4.5, 12, 9.5);
    c.strokeRect(w / 2 - 6, -4.5, 12, 9.5);
  }
  c.restore();
}

// --- Beschriftung ------------------------------------------------------------------------------------------------------

const LABEL_PX = { s: 26, m: 40, l: 62, xl: 96 };
const AREA_PX = { s: 24, m: 34, l: 50, xl: 80 };
/** Schriftgröße eines Namens in Karten-Pixeln: die Stufe (s, m, l, xl) oder – wenn gesetzt – genau l.px (6 … 400). */
export const labelSize = (l) => (Number.isFinite(l.px) && l.px > 0 ? Math.max(6, Math.min(400, l.px)) : (l.kind === 'area' ? AREA_PX : LABEL_PX)[l.size] || (l.kind === 'area' ? AREA_PX.m : LABEL_PX.m));
/** Ungefähre halbe Breite und Höhe eines Namens (für Treffer und Auswahlrahmen). */
export function labelBox(l) {
  const px = labelSize(l);
  const n = (l.text || '').length;
  return [Math.max(px, (n * px * (l.kind === 'area' ? 0.86 : 0.52)) / 2 + 6), px * 0.7];
}
/** Name an der Stelle (x, y) oder null. */
export function labelAt(labels, x, y) {
  for (const l of Array.isArray(labels) ? labels : Object.values(labels || {})) {
    const a = (-(l.rot || 0) * Math.PI) / 180;
    const dx = (x - l.x) * Math.cos(a) - (y - l.y) * Math.sin(a);
    const dy = (x - l.x) * Math.sin(a) + (y - l.y) * Math.cos(a);
    const [hw, hh] = labelBox(l);
    if (Math.abs(dx) < hw && Math.abs(dy) < hh) return l;
  }
  return null;
}
// Naturorte erkennt man am Namen: deutsch am Grundwort (Schlangensee, Gelbe Heide, Frostzinnen, Nebelbach), englisch
// am eigenen Wort (Grey Sea, Serpent Lake, The Iron Mountains) oder an wenigen Grundwörtern (Darkwood, Ashmere, Mistbrook)
const NATURE_DE = /(see|meer|bucht|förde|sund|bai|teich|weiher|bach|fluss|strom|graben|fließ|wald|forst|holz|hain|tann|heide|moor|bruch|sumpf|fenn|ried|gebirge|berge|zinnen|zacken|gipfel|kamm|höhen|hügel|buckel|alpen|wüste|öde|ödnis|ödland|sande|steppe|tundra)$/;
const NATURE_EN = /^(sea|ocean|bay|sound|lake|river|creek|stream|forest|shaw|grove|heath|fen|marsh|mire|swamp|bog|carr|mountains|peaks|fells|range|crags|heights|spires|hills|downs|wolds|knolls|waste|wastes|sands|barrens|desert|steppe|tundra)$|(wood|woods|weald|holt|mere|water|brook|beck|rill|burn)$/;
// Landstriche mit Herrschaft (Reich, Herzogtum, Mark …) sind keine Naturorte, auch wenn ein Naturwort darin steckt
const REALM_WORD = /^(königreich|reich|herzogtum|fürstentum|grafschaft|bund|freie|land|lande|kingdom|realm|duchy|principality|county|league|free)$|(mark|gau|tal|march|marches|shire|vale|dale)$/;

/**
 * Naturort (Wald, See, Gebirge, Meer, Heide, Fluss …)? Bemalte Reisekarten schreiben sie kursiv. l.nat (true/false)
 * entscheidet, wenn gesetzt; sonst Landstriche nach dem Namen und Orte nur, wenn sie schräg stehen (Flussnamen laufen
 * am Fluss entlang, Ortsnamen stehen waagrecht – Ortsnamen auf -bach oder -born bleiben so aufrecht).
 */
export function natureLabel(l) {
  if (typeof l?.nat === 'boolean') return l.nat;
  if (!l?.text) return false;
  if (l.kind !== 'area') return !!l.rot;
  const words = String(l.text).toLocaleLowerCase('de').split(/[\s\-–]+/).filter(Boolean);
  if (words.some((w) => REALM_WORD.test(w))) return false;
  return words.some((w) => NATURE_DE.test(w) || NATURE_EN.test(w));
}

/**
 * Namen auf die Karte schreiben: Orte in kräftiger Schrift, Viertel und Landstriche groß, gesperrt und zurückhaltend.
 * Verborgene Namen (shown === false) sieht nur die Spielleitung (dm), blass und gestrichelt unterlegt.
 * style 'illustrated' (bemalte Reisekarte; der Kartenbauer übergibt den Stil der Szene, übernommene Karten tragen ihn am
 * Namen): dunkelbraune Schrift mit schmalem Pergament-Hof wie gemalt statt hellem Leuchtrand, Naturorte kursiv.
 */
export function drawLabel(c, l, { dm = false, style = null } = {}) {
  if (!l.text || (l.shown === false && !dm)) return;
  const px = labelSize(l);
  const area = l.kind === 'area';
  c.save();
  c.translate(l.x, l.y);
  if (l.rot) c.rotate((l.rot * Math.PI) / 180);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.globalAlpha = l.shown === false ? 0.45 : 1;
  const painted = (style || l.style) === 'illustrated';
  if (l.font === 'banner') {
    // Spruchband (bemalte Reisekarte): IM Fell English SC (Kleinbuchstaben als Kapitälchen) in dunkler Tinte, ohne Hof –
    // das Band ist hell. Die Schrift lädt beim ersten Band; bis dahin springt Georgia ein (die Ansicht zeichnet danach neu)
    // Mit l.px steht die Schriftgröße genau fest (Versalhöhe ≈ 0,68 × px), sonst die Stufe × 1,25. Wie mit breiter
    // Feder geschrieben: kräftiger Strich in dunkler Tinte, darunter ein Hauch verlaufener Tinte
    loadBannerFont();
    const fp = Number.isFinite(l.px) && l.px > 0 ? px : px * 1.25;
    c.font = bannerFont(fp);
    if ('letterSpacing' in c) c.letterSpacing = `${(fp * 0.02).toFixed(1)}px`;
    const a0 = l.shown === false ? 0.45 : 1;
    c.fillStyle = c.strokeStyle = BANNER_INK;
    c.globalAlpha = a0 * 0.26;
    c.lineWidth = fp * 0.1;
    c.strokeText(l.text, 0, fp * 0.06);
    c.globalAlpha = a0;
    c.lineWidth = fp * 0.076;
    c.lineJoin = 'round';
    c.strokeText(l.text, 0, fp * 0.06);
    c.fillText(l.text, 0, fp * 0.06);
  } else if (painted && (!area || l.tone === 'ink')) {
    // Bemalt: Schrift #3b2a1a, Hof höchstens 2 px (Strich 4 px, halb unter der Schrift) in Pergament mit halber Deckkraft
    const italic = natureLabel(l) ? 'italic ' : '';
    c.font = area ? `${italic}small-caps 600 ${px}px Georgia, 'Times New Roman', serif` : `${italic}600 ${px}px Georgia, 'Times New Roman', serif`;
    if ('letterSpacing' in c) c.letterSpacing = area ? `${Math.round(px * 0.25)}px` : '0px';
    c.strokeStyle = 'rgba(232,220,192,.5)';
    c.lineWidth = 4;
    c.strokeText(l.text, 0, 0);
    c.fillStyle = '#3b2a1a';
    c.fillText(l.text, 0, 0);
  } else if (area) {
    // Bemalt und hell (Namen auf dem Wasser): bleibt hell für den Kontrast, Naturorte kursiv
    const italic = painted && natureLabel(l) ? 'italic ' : '';
    // Viertel und Landstriche: helle, gesperrte Kapitälchen mit feiner dunkler Kontur – liegt ruhig über Dächern
    c.font = `${italic}small-caps 600 ${px}px Georgia, 'Times New Roman', serif`;
    if ('letterSpacing' in c) c.letterSpacing = `${Math.round(px * 0.25)}px`;
    // tone 'ink': dunkle Tusche mit hellem Hof – Landstriche auf hellem Land (Reisekarten)
    const ink = l.tone === 'ink';
    c.strokeStyle = ink ? 'rgba(243,234,210,.75)' : 'rgba(42,32,24,.6)';
    c.lineWidth = ink ? Math.max(3, px / 8) : 3;
    c.strokeText(l.text, 0, 0);
    c.fillStyle = ink ? 'rgba(52,38,22,.85)' : 'rgba(243,234,210,.9)';
    c.fillText(l.text, 0, 0);
  } else {
    // Orte: dunkle Schrift mit weichem, hellem Hof
    c.font = `600 ${px}px Georgia, 'Times New Roman', serif`;
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.shadowColor = 'rgba(243,234,210,.9)';
    c.shadowBlur = 3;
    c.strokeStyle = 'rgba(243,234,210,.8)';
    c.lineWidth = px / 7;
    c.strokeText(l.text, 0, 0);
    c.shadowBlur = 0;
    c.fillStyle = '#2a1e10';
    c.fillText(l.text, 0, 0);
  }
  if (l.shown === false) {
    const [hw, hh] = labelBox(l);
    c.setLineDash([6, 5]);
    c.strokeStyle = '#d9a6ff';
    c.lineWidth = 2;
    c.strokeRect(-hw, -hh, 2 * hw, 2 * hh);
  }
  c.restore();
}
