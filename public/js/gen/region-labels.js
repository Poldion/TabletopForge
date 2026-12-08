// Regionalkarte: Namen setzen – Rangfolge (Reiche und Meere groß, Städte vor Dörfern), Ortsnamen oben rechts zuerst,
// dann die anderen Ecken, Flussnamen längs eines ruhigen Laufstücks über der Linie, Flächennamen gesperrt längs der
// Hauptachse; nichts überdeckt einen Ort oder einen anderen Namen, nichts doppelt, höchstens rund 60 Namen.
import { clamp, dist, principal } from './region-util.js';

// wie labelSize/labelBox in doors.js (dort werden die Namen gezeichnet)
const PLACE_PX = { s: 26, m: 40, l: 62, xl: 96 };
const AREA_PX = { s: 24, m: 34, l: 50, xl: 80 };
const pxOf = (size, area) => (area ? AREA_PX : PLACE_PX)[size];
const halfBox = (text, size, area) => {
  const px = pxOf(size, area);
  return [Math.max(px, (text.length * px * (area ? 0.86 : 0.52)) / 2 + 6), px * 0.7];
};

export class Labeler {
  constructor(W, H, uid, max = 60) {
    this.W = W;
    this.H = H;
    this.uid = uid;
    this.max = max;
    this.boxes = []; // [x0, y0, x1, y1]
    this.labels = [];
  }
  /** Fläche freihalten (Ortssymbole, Kompass …). */
  block(x0, y0, x1, y1) {
    this.boxes.push([x0, y0, x1, y1]);
  }
  /** Achsparalleler Rahmen eines gedrehten Namens. */
  box(text, size, area, x, y, rot = 0, grow = null) {
    const [hw0, hh0] = halfBox(text, size, area);
    const hw = hw0 + (grow?.[0] || 0);
    const hh = hh0 + (grow?.[1] || 0);
    const a = (rot * Math.PI) / 180;
    const ex = Math.abs(Math.cos(a)) * hw + Math.abs(Math.sin(a)) * hh;
    const ey = Math.abs(Math.sin(a)) * hw + Math.abs(Math.cos(a)) * hh;
    return [x - ex, y - ey, x + ex, y + ey];
  }
  free(b, pad = 6) {
    if (b[0] < 8 || b[1] < 8 || b[2] > this.W - 8 || b[3] > this.H - 8) return false;
    for (const q of this.boxes) if (b[0] < q[2] + pad && b[2] > q[0] - pad && b[1] < q[3] + pad && b[3] > q[1] - pad) return false;
    return true;
  }
  put(text, size, kind, x, y, rot = 0, grow = null) {
    if (this.labels.length >= this.max || !text) return null;
    const area = kind === 'area';
    const b = this.box(text, size, area, x, y, rot, grow);
    this.boxes.push(b);
    const l = { id: this.uid(), x: Math.round(x), y: Math.round(y), text, size, kind };
    // Flächennamen auf hellem Land: Wunsch an die Anzeige, sie dunkel (Tusche) statt hell zu schreiben
    if (area) l.tone = 'ink';
    if (rot) l.rot = Math.round(rot);
    this.labels.push(l);
    return l;
  }
  /** Überdeckung eines Rahmens mit den belegten Flächen (Summe der Schnittflächen) – zum Abwägen im Notfall. */
  overlap(b) {
    let s = 0;
    for (const q of this.boxes) {
      const w = Math.min(b[2], q[2]) - Math.max(b[0], q[0]);
      const h = Math.min(b[3], q[3]) - Math.max(b[1], q[1]);
      if (w > 0 && h > 0) s += w * h;
    }
    if (b[0] < 8 || b[1] < 8 || b[2] > this.W - 8 || b[3] > this.H - 8) s += 1e7;
    return s;
  }
  /**
   * Ortsname neben einem Symbol (Halbmesser r): oben rechts zuerst, dann die anderen Lagen. Passt keine Lage, wird
   * kleiner geschrieben; muss der Name trotzdem auf die Karte (force), kommt er dorthin, wo er am wenigsten verdeckt.
   * kind 'area': Name in gesperrten Kapitälchen (Spruchband), dann zuerst über dem Symbol.
   */
  point(text, size, x, y, r, force = false, grow = null, kind = 'place') {
    const area = kind === 'area';
    const SIZES = ['s', 'm', 'l', 'xl'];
    const tries = SIZES.slice(0, SIZES.indexOf(size) + 1).reverse();
    let worst = null;
    for (const sz of force ? tries : [size]) {
      const [hw0, hh0] = halfBox(text, sz, area);
      const hw = hw0 + (grow?.[0] || 0);
      const hh = hh0 + (grow?.[1] || 0);
      const g = r * 0.75 + 4;
      const cands = [
        [x + g + hw, y - g * 0.55 - hh * 0.25],
        [x + g + hw, y + g * 0.55 + hh * 0.25],
        [x - g - hw, y - g * 0.55 - hh * 0.25],
        [x - g - hw, y + g * 0.55 + hh * 0.25],
        [x, y - r - hh - 2],
        [x, y + r + hh + 2],
        [x + g + hw, y],
        [x - g - hw, y],
      ];
      // im Notfall weiter weg (der Name steht dann neben dem Nachbarn statt auf ihm)
      // Spruchbänder (Rahmen vergrößert) und gesperrte Namen zuerst über dem Symbol
      if (area || grow) cands.unshift(cands.splice(4, 1)[0]);
      if (grow) {
        // Spruchband: nur über oder unter dem Ort, höchstens leicht seitlich versetzt – nie ganz neben dem Ort (sonst
        // hängt das breite Band weit vom Ort entfernt, etwa über dem Meer)
        const up = y - r - hh - 2;
        const dn = y + r + hh + 2;
        const side = cands.slice(1);
        cands.length = 0;
        for (const k of [0, -0.35, 0.35, -0.7, 0.7]) cands.push([x + hw * k, up], [x + hw * k, dn]);
        for (const k of [0, -0.5, 0.5]) cands.push([x + hw * k, up - hh * 1.2], [x + hw * k, dn + hh * 1.2]);
        // zuletzt die Lagen neben dem Ort
        cands.push(...side);
        // am Kartenrand nach innen schieben, statt über den Rand zu ragen
        for (const q of cands) q[0] = clamp(q[0], 9 + hw, this.W - 9 - hw);
      }
      if (force && !grow) for (const k of [1.8, 2.6]) cands.push([x + (g + hw) * k, y - hh], [x - (g + hw) * k, y - hh], [x, y - (r + hh) * k - 2], [x, y + (r + hh) * k + 2]);
      for (const [cx, cy] of cands) {
        const b = this.box(text, sz, area, cx, cy, 0, grow);
        if (this.free(b)) return this.put(text, sz, kind, cx, cy, 0, grow);
        const o = this.overlap(b);
        if (!worst || o < worst.o || (o === worst.o && SIZES.indexOf(sz) < SIZES.indexOf(worst.sz))) worst = { o, cx, cy, sz };
      }
    }
    if (force && worst) return this.put(text, worst.sz, kind, worst.cx, worst.cy, 0, grow);
    return null;
  }
  /** Flächenname: in der Mitte der Punktwolke, längs ihrer Hauptachse (höchstens ±28° gedreht). */
  area(text, size, pts, opts = {}) {
    if (pts.length < 3) return null;
    const pc = principal(pts);
    let a = (pc.a * 180) / Math.PI;
    while (a > 90) a -= 180;
    while (a < -90) a += 180;
    const rot = opts.flat ? 0 : clamp(a, -28, 28);
    const ca = Math.cos(pc.a);
    const sa = Math.sin(pc.a);
    const tries = [0, 0.18, -0.18, 0.32, -0.32, 0.45, -0.45];
    for (const t of tries) {
      for (const off of [0, 0.25, -0.25]) {
        const x = pc.c[0] + ca * pc.len * t - sa * pc.wid * off;
        const y = pc.c[1] + sa * pc.len * t + ca * pc.wid * off;
        if (opts.inside) {
          // Mitte und beide Enden des Namens müssen passen (z. B. ganz im Meer liegen)
          const [hw] = halfBox(text, size, true);
          const ra = (rot * Math.PI) / 180;
          if (![-1, -0.5, 0, 0.5, 1].every((k) => opts.inside(x + Math.cos(ra) * hw * k, y + Math.sin(ra) * hw * k))) continue;
        }
        const b = this.box(text, size, true, x, y, rot);
        if (this.free(b, 10)) return this.put(text, size, 'area', x, y, rot);
      }
    }
    return null;
  }
  /** Flussname über einem ruhigen, geraden Laufstück. pts: Flusslinie, r: Breite. */
  river(text, size, pts, r = 3) {
    const [hw] = halfBox(text, size, false);
    const need = hw * 2 + 30;
    const L = [];
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i) s += dist(pts[i], pts[i - 1]);
      L.push(s);
    }
    if (s < need * 1.2) return null;
    const cands = [];
    for (let i = 0; i < pts.length; i += 4) {
      // Stück [i, k] mit Länge need
      let k = i;
      while (k < pts.length - 1 && L[k] - L[i] < need) k++;
      if (L[k] - L[i] < need) break;
      const a = pts[i];
      const b = pts[k];
      const chord = dist(a, b);
      const straight = chord / (L[k] - L[i]);
      const mid = (L[i] + L[k]) / 2;
      cands.push({ i, k, straight: straight - Math.abs(mid / s - 0.5) * 0.25, a, b });
    }
    cands.sort((p, q) => q.straight - p.straight || p.i - q.i);
    for (const c of cands.slice(0, 12)) {
      if (c.straight < 0.8) break;
      let ang = Math.atan2(c.b[1] - c.a[1], c.b[0] - c.a[0]);
      if (ang > Math.PI / 2) ang -= Math.PI;
      if (ang < -Math.PI / 2) ang += Math.PI;
      const mx = (c.a[0] + c.b[0]) / 2;
      const my = (c.a[1] + c.b[1]) / 2;
      const px = pxOf(size, false);
      for (const sg of [-1, 1]) {
        const off = r + px * 0.62 + 4;
        const x = mx + Math.sin(ang) * off * sg * -1;
        const y = my - Math.cos(ang) * off * sg * -1;
        const rot = (ang * 180) / Math.PI;
        const b = this.box(text, size, false, x, y, rot);
        if (this.free(b, 4)) return this.put(text, size, 'place', x, y, rot);
      }
    }
    return null;
  }
}
