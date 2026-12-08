// Tuschestrich des Kartenbauers: leicht zitternde, in der Breite schwankende, auf Wunsch unterbrochene Linie – und
// der Schaumring um Steine im Wasser. Eigenes kleines Modul, damit die Belebungsebene (mapanim.js) genau so zeichnen
// kann wie das gebackene Kartenbild, ohne den ganzen Renderer zu laden.
import { valueNoise } from './mb-geom.js';
import { INK } from './mb-assets.js';

// gleicher Startwert wie im Renderer – daher dieselben Werte und damit dieselben Striche
const n1src = valueNoise(21);

/** Linie durch pts mit Tusche-Charakter. breaks: Anteil der Lücken (0 = durchgehend). */
export function ink(c, P, pts, w = 2, color = INK, closed = false, breaks = 0) {
  const src = closed ? [...pts, pts[0]] : pts;
  const s = P.rnd(0, 900);
  c.strokeStyle = color;
  c.lineCap = 'round';
  let prev = null;
  let i = 0;
  let carry = 0;
  for (let k = 0; k < src.length - 1; k++) {
    const [x0, y0] = src[k];
    const [x1, y1] = src[k + 1];
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-6) continue;
    const nx = (y0 - y1) / L;
    const ny = (x1 - x0) / L;
    let t = carry;
    for (; t <= L; t += 6, i++) {
      const j = (n1src(i * 0.33 + s, 1.3) - 0.5) * 1.7;
      const p = [x0 + ((x1 - x0) * t) / L + nx * j, y0 + ((y1 - y0) * t) / L + ny * j];
      if (prev && !(breaks && n1src(i * 0.19 + s, 9.1) > 1 - breaks)) {
        c.lineWidth = w * (0.7 + 0.62 * n1src(i * 0.24 + s, 5.5));
        c.beginPath();
        c.moveTo(prev[0], prev[1]);
        c.lineTo(p[0], p[1]);
        c.stroke();
      }
      prev = p;
    }
    carry = t - L;
  }
}

/** Leicht verbeulte, unten etwas gestauchte Ellipse um einen Stein (Radius r·k); s0 verschiebt das Rauschen. */
export function rockRingPts(x, y, r, k, s0) {
  const pts = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 6.283;
    const rr = r * k * (1 + 0.1 * (n1src(Math.cos(a) * 2.2 + s0, Math.sin(a) * 2.2 + s0) - 0.5));
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.86]);
  }
  return pts;
}
