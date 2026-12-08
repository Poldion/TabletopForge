// Kartenbauer, Generator „town“: Geometrie für schräge Straßen, Häuser und Mauern (in Feldern, ein Feld = 1).
// Straßen sind Polylinien mit einer Breite, Häuser gedrehte Rechtecke, Grundstücke und Höfe Vierecke in einem eigenen
// Rahmen (u längs der Straße, v quer dazu ins Grundstück). Reine Rechnung.

export const DEG = 180 / Math.PI;

/** Abstand eines Punkts zu einer Strecke. */
export function distPtSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Schnittpunkt zweier Strecken als Parameter [s, t] (je 0…1) oder null. */
export function segX(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = cx - ax;
  const qy = cy - ay;
  const s = (qx * sy - qy * sx) / den;
  const t = (qx * ry - qy * rx) / den;
  if (s < -1e-9 || s > 1 + 1e-9 || t < -1e-9 || t > 1 + 1e-9) return null;
  return [s, t];
}

/** Ecken eines gedrehten Rechtecks { x, y, hw, hh, rot (Grad) }. */
export function corners(o) {
  const a = (o.rot || 0) / DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [[-o.hw, -o.hh], [o.hw, -o.hh], [o.hw, o.hh], [-o.hw, o.hh]].map(([u, v]) => [o.x + u * c - v * s, o.y + u * s + v * c]);
}

/** Umgebendes Rechteck eines Vielecks [x0, y0, x1, y1], am Vieleck gemerkt (die Vielecke ändern sich nicht mehr). */
export function bboxOf(poly) {
  let bb = poly._bb;
  if (!bb) {
    bb = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of poly) {
      if (x < bb[0]) bb[0] = x;
      if (y < bb[1]) bb[1] = y;
      if (x > bb[2]) bb[2] = x;
      if (y > bb[3]) bb[3] = y;
    }
    Object.defineProperty(poly, '_bb', { value: bb });
  }
  return bb;
}

/** Liegt der Punkt im konvexen Vieleck (Ecken im oder gegen den Uhrzeigersinn)? m > 0 schrumpft das Vieleck. */
export function inConvex(poly, x, y, m = 0) {
  const bb = bboxOf(poly);
  if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) return false;
  let sign = 0;
  for (let k = 0; k < poly.length; k++) {
    const [ax, ay] = poly[k];
    const [bx, by] = poly[(k + 1) % poly.length];
    const ex = bx - ax;
    const ey = by - ay;
    const len = Math.hypot(ex, ey) || 1e-9;
    const cr = (ex * (y - ay) - ey * (x - ax)) / len;
    if (Math.abs(cr) < m) return false;
    const sg = cr > 0 ? 1 : -1;
    if (!sign) sign = sg;
    else if (sg !== sign) return false;
  }
  return true;
}

/** Überlappen sich zwei konvexe Vielecke (Trennachsen)? pad > 0 verlangt so viel Abstand, pad < 0 erlaubt Überlappung. */
export function convexHit(A, B, pad = 0) {
  for (const P of [A, B]) {
    for (let k = 0; k < P.length; k++) {
      const [ax, ay] = P[k];
      const [bx, by] = P[(k + 1) % P.length];
      const len = Math.hypot(bx - ax, by - ay) || 1e-9;
      const nx = -(by - ay) / len;
      const ny = (bx - ax) / len;
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const [x, y] of A) {
        const d = x * nx + y * ny;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const [x, y] of B) {
        const d = x * nx + y * ny;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      if (a1 + pad <= b0 || b1 + pad <= a0) return false;
    }
  }
  return true;
}

/** Kleinster Abstand eines konvexen Vielecks zu einer Strecke (0, wenn sie es schneidet oder darin liegt). */
export function polySegDist(poly, ax, ay, bx, by) {
  if (inConvex(poly, ax, ay) || inConvex(poly, bx, by)) return 0;
  let d = Infinity;
  for (let k = 0; k < poly.length; k++) {
    const [px, py] = poly[k];
    const [qx, qy] = poly[(k + 1) % poly.length];
    if (segX(px, py, qx, qy, ax, ay, bx, by)) return 0;
    d = Math.min(d, distPtSeg(px, py, ax, ay, bx, by), distPtSeg(ax, ay, px, py, qx, qy), distPtSeg(bx, by, px, py, qx, qy));
  }
  return d;
}

/** Abstand zweier konvexer Vielecke (0 bei Überlappung). */
export function polyDist(A, B) {
  if (convexHit(A, B, 0)) return 0;
  let d = Infinity;
  for (let k = 0; k < B.length; k++) d = Math.min(d, polySegDist(A, ...B[k], ...B[(k + 1) % B.length]));
  return d;
}

/** Strecken einer Polylinie: { a, b, t (Einheitsvektor), n (linke Normale), len, ang (Grad) }. */
export function segsOf(pts) {
  const out = [];
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1];
    const [bx, by] = pts[k];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    const t = [(bx - ax) / len, (by - ay) / len];
    out.push({ a: [ax, ay], b: [bx, by], t, n: [t[1], -t[0]], len, ang: Math.atan2(t[1], t[0]) * DEG });
  }
  return out;
}

/** y einer Polylinie (x aufsteigend) an der Stelle x, linear dazwischen. */
export function yAt(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let k = 1; k < pts.length; k++) if (x <= pts[k][0]) return pts[k - 1][1] + ((pts[k][1] - pts[k - 1][1]) * (x - pts[k - 1][0])) / Math.max(1e-9, pts[k][0] - pts[k - 1][0]);
  return pts[pts.length - 1][1];
}
/** x einer Polylinie (y aufsteigend) an der Stelle y. */
export function xAt(pts, y) {
  if (y <= pts[0][1]) return pts[0][0];
  for (let k = 1; k < pts.length; k++) if (y <= pts[k][1]) return pts[k - 1][0] + ((pts[k][0] - pts[k - 1][0]) * (y - pts[k - 1][1])) / Math.max(1e-9, pts[k][1] - pts[k - 1][1]);
  return pts[pts.length - 1][0];
}

/**
 * Rahmen eines Hauses oder Grundstücks: Ursprung p (vordere linke Ecke), t längs der Front, n ins Grundstück.
 * at(u, v) → Punkt; quad(u0, v0, u1, v1) → Ecken.
 */
export const frame = (p, t, n) => ({
  p,
  t,
  n,
  at: (u, v) => [p[0] + t[0] * u + n[0] * v, p[1] + t[1] * u + n[1] * v],
  quad(u0, v0, u1, v1) {
    return [this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)];
  },
});

/** Drehung eines Einheitsvektors um a Grad. */
export const turn = ([x, y], a) => {
  const r = a / DEG;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};

/** Winkel einer Wand (Bogenmaß) auf −π/2 … π/2 gebracht, wie ihn Öffnungen tragen. */
export const wallAng = (dx, dy) => {
  let a = Math.atan2(dy, dx);
  if (a > Math.PI / 2) a -= Math.PI;
  if (a <= -Math.PI / 2) a += Math.PI;
  return Math.round(a * 1000) / 1000;
};

/** Drehung (Grad) eines Gegenstands, dessen Bildoberkante in Richtung (x, y) zeigen soll. */
export const rotToward = (x, y) => (((Math.round(Math.atan2(x, -y) * DEG * 10) / 10) % 360) + 360) % 360;

/**
 * Kollinear überlappende Strecken zusammenfassen (gemeinsame Grundstücksgrenzen zweier Höfe sollen nur eine Mauer
 * ergeben). segs: [{ x1, y1, x2, y2, … }] in Feldern; tol: Abstand, ab dem zwei Linien dieselbe sind.
 */
export function mergeSegs(segs, tol = 0.08) {
  const out = [];
  const used = new Array(segs.length).fill(false);
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    const s = segs[i];
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    if (len < 1e-6) continue;
    const t = [(s.x2 - s.x1) / len, (s.y2 - s.y1) / len];
    let lo = 0;
    let hi = len;
    const extra = [];
    for (let j = i + 1; j < segs.length; j++) {
      if (used[j]) continue;
      const q = segs[j];
      const l2 = Math.hypot(q.x2 - q.x1, q.y2 - q.y1);
      if (l2 < 1e-6) continue;
      const tq = [(q.x2 - q.x1) / l2, (q.y2 - q.y1) / l2];
      if (Math.abs(t[0] * tq[1] - t[1] * tq[0]) > 0.02) continue;
      // Abstand der Endpunkte von q zur Linie von s
      const off = (x, y) => Math.abs((x - s.x1) * t[1] - (y - s.y1) * t[0]);
      if (off(q.x1, q.y1) > tol || off(q.x2, q.y2) > tol) continue;
      const p1 = (q.x1 - s.x1) * t[0] + (q.y1 - s.y1) * t[1];
      const p2 = (q.x2 - s.x1) * t[0] + (q.y2 - s.y1) * t[1];
      const a = Math.min(p1, p2);
      const b = Math.max(p1, p2);
      if (a > hi + tol || b < lo - tol) continue;
      lo = Math.min(lo, a);
      hi = Math.max(hi, b);
      used[j] = true;
      extra.push(q);
    }
    used[i] = true;
    out.push({ ...s, x1: s.x1 + t[0] * lo, y1: s.y1 + t[1] * lo, x2: s.x1 + t[0] * hi, y2: s.y1 + t[1] * hi, merged: extra });
  }
  return out;
}
