// Sechseckraster für Karten (Reise- und Regionalkarten, auf Wunsch auch Kampfkarten). Reine Rechnerei ohne DOM:
// Feld ↔ Pixel, Abstand in Feldern, Nachbarn, Einrasten, Ecken und das Zeichnen der Linien eines Ausschnitts.
//
// map.grid für Sechsecke: { type: 'hex', size, orient: 'flat'|'pointy', offsetX, offsetY, unit: 'mi'|'ft', per, … }
//   size    Abstand benachbarter Feldmitten in Bildpixeln (= Breite von flacher Seite zu flacher Seite)
//   orient  'flat': flache Seiten oben und unten (Spalten versetzt, Standard), 'pointy': Spitze oben (Zeilen versetzt)
//   offset  verschiebt das ganze Raster; bei 0/0 liegt die Mitte des Felds (0,0) bei (R, size/2) bzw. (size/2, R) –
//           das erste Feld berührt also die linke und die obere Bildkante (R = Umkreisradius = size/√3)
// Felder werden axial gezählt (q, r): flach oben ist q die Spalte, spitz oben ist r die Zeile.

export const SQRT3 = Math.sqrt(3);

/** Sechseckraster? (alles andere ist das bisherige Quadratraster) */
export const isHex = (g) => g?.type === 'hex';

/** Kenngrößen des Rasters: size (Mitte zu Mitte), R (Ecke zur Mitte), flat, Mitte des Felds (0,0) in ox/oy. */
export function hexGeom(g) {
  if (g?.geom) return g; // schon berechnet
  const size = Number(g?.size) > 0 ? Number(g.size) : 70;
  const R = size / SQRT3;
  const flat = g?.orient !== 'pointy';
  return {
    geom: true,
    size,
    R,
    flat,
    ox: (Number(g?.offsetX) || 0) + (flat ? R : size / 2),
    oy: (Number(g?.offsetY) || 0) + (flat ? size / 2 : R),
  };
}

/** Mitte des Felds (q, r) in Bildpixeln. */
export function hexToPixel(g, q, r) {
  const k = hexGeom(g);
  return k.flat ? { x: k.ox + 1.5 * k.R * q, y: k.oy + k.size * (r + q / 2) } : { x: k.ox + k.size * (q + r / 2), y: k.oy + 1.5 * k.R * r };
}

/** Gebrochene axiale Koordinaten eines Bildpunkts. */
export function pixelToFrac(g, x, y) {
  const k = hexGeom(g);
  if (k.flat) {
    const q = (x - k.ox) / (1.5 * k.R);
    return { q, r: (y - k.oy) / k.size - q / 2 };
  }
  const r = (y - k.oy) / (1.5 * k.R);
  return { q: (x - k.ox) / k.size - r / 2, r };
}

/** Gebrochene Feldkoordinaten auf das Feld runden, in dem der Punkt liegt (Würfelkoordinaten-Rundung). */
export function hexRound(q, r) {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  // -0 vermeiden (sonst sehen gleiche Felder in Tests und Schlüsseln verschieden aus)
  return { q: rq + 0, r: rr + 0 };
}

/** Feld, in dem ein Bildpunkt liegt. */
export function pixelToHex(g, x, y) {
  const f = pixelToFrac(g, x, y);
  return hexRound(f.q, f.r);
}

/** Abstand zweier Felder in Feldern (Schritte über die Kanten). */
export function hexDistance(a, b) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

/** Die sechs Nachbarfelder (axial). */
export const hexNeighbors = (q, r) => DIRS.map(([dq, dr]) => ({ q: q + dq, r: r + dr }));

/** Bildpunkt auf die Mitte seines Felds einrasten. */
export function snapHex(g, x, y) {
  const k = hexGeom(g);
  const h = pixelToHex(k, x, y);
  return hexToPixel(k, h.q, h.r);
}

/** Abstand zweier Bildpunkte in Feldern (von Feld zu Feld gezählt). */
export function hexSteps(g, x0, y0, x1, y1) {
  const k = hexGeom(g);
  return hexDistance(pixelToHex(k, x0, y0), pixelToHex(k, x1, y1));
}

/** Die sechs Ecken eines Felds um die Mitte (cx, cy); shrink < 1 verkleinert es (z. B. für markierte Felder). */
export function hexCorners(g, cx, cy, shrink = 1) {
  const k = hexGeom(g);
  const R = k.R * shrink;
  const a0 = k.flat ? 0 : 30;
  const out = [];
  for (let i = 0; i < 6; i++) {
    const a = ((a0 + 60 * i) * Math.PI) / 180;
    out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
  }
  return out;
}

/**
 * Felder, die ein Rechteck (Bildpixel) berühren – mit einem Feld Rand. Ruft fn(q, r, x, y) je Feld auf.
 * Liefert die Zahl der Felder.
 */
export function forHexesIn(g, x0, y0, x1, y1, fn) {
  const k = hexGeom(g);
  let n = 0;
  if (k.flat) {
    const w = 1.5 * k.R;
    const qa = Math.floor((x0 - k.ox) / w) - 1;
    const qb = Math.ceil((x1 - k.ox) / w) + 1;
    for (let q = qa; q <= qb; q++) {
      const ra = Math.floor((y0 - k.oy) / k.size - q / 2) - 1;
      const rb = Math.ceil((y1 - k.oy) / k.size - q / 2) + 1;
      for (let r = ra; r <= rb; r++) {
        const p = hexToPixel(k, q, r);
        fn(q, r, p.x, p.y);
        n++;
      }
    }
  } else {
    const hgt = 1.5 * k.R;
    const ra = Math.floor((y0 - k.oy) / hgt) - 1;
    const rb = Math.ceil((y1 - k.oy) / hgt) + 1;
    for (let r = ra; r <= rb; r++) {
      const qa = Math.floor((x0 - k.ox) / k.size - r / 2) - 1;
      const qb = Math.ceil((x1 - k.ox) / k.size - r / 2) + 1;
      for (let q = qa; q <= qb; q++) {
        const p = hexToPixel(k, q, r);
        fn(q, r, p.x, p.y);
        n++;
      }
    }
  }
  return n;
}

/**
 * Linien des Rasters in einem Rechteck in einen Pfad zeichnen (path: alles mit moveTo/lineTo, z. B. Path2D oder ein
 * Canvas-Kontext). Jede Kante genau einmal: je Feld die drei Kanten der oberen bzw. linken Hälfte – die übrigen sind
 * die eines Nachbarn. Liefert die Zahl der Felder.
 */
export function traceHexGrid(g, path, x0, y0, x1, y1) {
  const k = hexGeom(g);
  // Ecken relativ zur Mitte: flach oben links → oben links → oben rechts → rechts; spitz oben unten links → oben links → oben → oben rechts
  const angles = k.flat ? [180, 240, 300, 0] : [150, 210, 270, 330];
  const rel = angles.map((a) => [k.R * Math.cos((a * Math.PI) / 180), k.R * Math.sin((a * Math.PI) / 180)]);
  return forHexesIn(k, x0, y0, x1, y1, (q, r, x, y) => {
    path.moveTo(x + rel[0][0], y + rel[0][1]);
    for (let i = 1; i < 4; i++) path.lineTo(x + rel[i][0], y + rel[i][1]);
  });
}

/**
 * Raster so legen, dass ein aufgezogenes Rechteck n Felder umfasst: flach oben n Felder übereinander (Höhe = n · size,
 * Breite von Ecke zu Ecke), spitz oben n Felder nebeneinander. Liefert { size, offsetX, offsetY } oder null.
 */
export function hexFromRect(orient, x0, y0, x1, y1, n) {
  const left = Math.min(x0, x1);
  const top = Math.min(y0, y1);
  const w = Math.abs(x1 - x0);
  const hh = Math.abs(y1 - y0);
  const flat = orient !== 'pointy';
  const size = (flat ? hh : w) / Math.max(1, n);
  if (!(size >= 5)) return null;
  const R = size / SQRT3;
  // Mitte des ersten Felds im Rechteck; das Raster wiederholt sich alle zwei Spalten (flach) bzw. Zeilen (spitz)
  const cx = flat ? left + R : left + size / 2;
  const cy = flat ? top + size / 2 : top + R;
  const mod = (v, m) => ((v % m) + m) % m;
  const r2 = (v) => Math.round(v * 100) / 100;
  return flat
    ? { size: r2(size), offsetX: r2(mod(cx - R, 3 * R)), offsetY: r2(mod(cy - size / 2, size)) }
    : { size: r2(size), offsetX: r2(mod(cx - size / 2, size)), offsetY: r2(mod(cy - R, 3 * R)) };
}

/** Zahl der Spalten und Zeilen, die ein Bild der Größe W × H ungefähr umfasst (für die Anzeige in den Einstellungen). */
export function hexCount(g, W, H) {
  const k = hexGeom(g);
  const off = (v) => Number(v) || 0;
  return k.flat
    ? { cols: (W - off(g.offsetX) - k.R / 2) / (1.5 * k.R), rows: (H - off(g.offsetY)) / k.size }
    : { cols: (W - off(g.offsetX)) / k.size, rows: (H - off(g.offsetY) - k.R / 2) / (1.5 * k.R) };
}
