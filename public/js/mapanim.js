// Belebte Karte auf Spieltisch und Spieler-Display: wiegende Baumkronen, Wellen und Glitzern auf dem Wasser,
// Wolkenschatten und ab und zu ein Vogel. Alles sind HTML-Elemente über dem Kartenbild, bewegt nur per
// transform/opacity – das rechnet der Grafikchip, die Karte selbst wird dafür nicht neu gezeichnet.
// Die Daten (map.anim) schreibt der Kartenbauer beim Übernehmen der Karte; das Kartenbild enthält alles auch
// unbewegt, deshalb sieht die Karte ohne diese Ebene (schwache Geräte, DM-Ansicht) genauso aus.
import { BIOMES, canopy, dataUrl } from './mb-assets.js';
import { rng } from './mb-geom.js';
import { ink, rockRingPts } from './mb-ink.js';

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = `
.mr-anim{position:absolute;pointer-events:none;overflow:hidden;contain:strict}
.mr-world{position:absolute;left:0;top:0;overflow:hidden;transform-origin:0 0}
.mr-world>*{position:absolute}
.mr-tree{will-change:transform;transform-origin:50% 56%}
/* Wind: eine Böe drückt die Krone zur Seite, sie federt zurück und pendelt aus. Zwei Fassungen, damit Nachbarn nicht
   im Gleichschritt wippen; die Böe läuft über die Verzögerung als Welle über die Karte. */
@keyframes mr-wind1{0%,100%{transform:rotate(0deg) translate(0,0)}18%{transform:rotate(3.2deg) translate(5px,1px) scale(1.012)}34%{transform:rotate(1.2deg) translate(2px,0)}50%{transform:rotate(2.6deg) translate(4px,1px) scale(1.008)}68%{transform:rotate(-1.1deg) translate(-2px,0)}84%{transform:rotate(.6deg) translate(1px,0)}}
@keyframes mr-wind2{0%,100%{transform:rotate(.3deg) translate(0,0)}16%{transform:rotate(2.6deg) translate(4px,2px) scale(1.01)}30%{transform:rotate(3.4deg) translate(5px,1px) scale(1.014)}46%{transform:rotate(.8deg) translate(1px,0)}62%{transform:rotate(2deg) translate(3px,1px)}80%{transform:rotate(-1.3deg) translate(-2px,-1px) scale(.992)}}
.mr-blob{will-change:transform;border-radius:50%;background:radial-gradient(closest-side,rgba(6,34,44,.2),rgba(6,34,44,.1) 55%,transparent);animation:mr-blob 19s ease-in-out infinite alternate}
@keyframes mr-blob{from{transform:translate(-9%,-5%) scale(.92)}to{transform:translate(10%,6%) scale(1.08)}}
.mr-glint{width:26px;height:26px;margin:-13px;will-change:opacity;animation:mr-glint 3.1s ease-in-out infinite alternate;background:radial-gradient(circle at 20% 30%,rgba(225,250,245,.95) 0 1.3px,transparent 1.9px),radial-gradient(circle at 70% 22%,rgba(225,250,245,.8) 0 1px,transparent 1.6px),radial-gradient(circle at 52% 74%,rgba(225,250,245,.9) 0 1.4px,transparent 2px)}
@keyframes mr-glint{0%{opacity:.05}60%{opacity:.35}100%{opacity:1}}
.mr-wave{width:0;height:0}
.mr-wave canvas{position:absolute;will-change:transform,opacity;opacity:0;animation:mr-wave 5.2s ease-in-out infinite}
@keyframes mr-wave{0%{transform:translateY(-11px) scaleX(.8);opacity:0}45%{opacity:.85}80%{transform:translateY(5px) scaleX(1.05);opacity:.5}100%{transform:translateY(8px) scaleX(1.1);opacity:0}}
/* Schaumring um Steine im Wasser (Tuschestrich wie im Kartenbild): löst sich vom Stein, läuft aus und verblasst. */
.mr-ripple{transform-origin:50% 50%;will-change:transform,opacity;opacity:0;animation:mr-ripple 5s ease-out infinite}
@keyframes mr-ripple{0%{transform:scale(.94);opacity:0}15%{opacity:.9}55%{opacity:.55}100%{transform:scale(1.38);opacity:0}}
.mr-cloud{width:1100px;height:700px;will-change:transform;background:radial-gradient(ellipse closest-side,rgba(8,20,40,.17),rgba(8,20,40,.1) 55%,transparent)}
.mr-bird{left:0;top:0;width:0;height:0;will-change:transform}
.mr-bird b{position:absolute;left:14px;top:30px;width:56px;height:34px;background:radial-gradient(ellipse closest-side,rgba(0,0,0,.28),transparent)}
.mr-bird span{position:absolute;left:-30px;top:-25px;width:60px;height:50px}
.mr-bird img{position:absolute;left:0;top:0}
.mr-bird .w{will-change:transform;animation:mr-flap .19s ease-in-out infinite alternate}
@keyframes mr-flap{from{transform:scaleY(1)}to{transform:scaleY(.38)}}
/* Teile aus Asset-Packs: äußeres Element trägt Lage, Drehung und Spiegelung, das innere bewegt sich */
.mr-pc{width:0;height:0}
.mr-pc>img{position:absolute;will-change:transform}
.mr-pc-sway{transform-origin:50% 60%}
.mr-pc-spin{transform-origin:50% 50%;animation:mr-spin 8s linear infinite}
@keyframes mr-spin{to{transform:rotate(360deg)}}
.mr-pc-bob{transform-origin:50% 50%;animation:mr-bob 4.2s ease-in-out infinite}
@keyframes mr-bob{0%,100%{transform:translate(0,0) rotate(-1.6deg)}50%{transform:translate(1px,2.5px) rotate(1.6deg)}}
.mr-glow{border-radius:50%;will-change:opacity;mix-blend-mode:screen;animation:mr-glow 2.6s ease-in-out infinite alternate}
@keyframes mr-glow{from{opacity:.3}to{opacity:.85}}
.mr-smoke{width:0;height:0}
.mr-smoke i{position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;opacity:0;will-change:transform,opacity;background:radial-gradient(closest-side,var(--c,rgba(210,210,205,.75)),transparent);animation:mr-smoke 6s ease-out infinite}
@keyframes mr-smoke{0%{transform:translate(0,0) scale(.5);opacity:0}15%{opacity:.75}100%{transform:translate(34px,-58px) scale(2.6);opacity:0}}`;
  document.head.appendChild(st);
}

const INK = '#2a1e10';
const svg = (body) => dataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="50" viewBox="0 0 60 50">${body}</svg>`);
// Vogel von oben, Flugrichtung nach rechts: Flügel und Rumpf getrennt – der Flügelschlag staucht nur das Flügelbild
const WINGS = svg(`<path d="M24 22 L15 1 L37 8 L36 23Z" fill="#d6d3c6" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M24 28 L15 49 L37 42 L36 27Z" fill="#d6d3c6" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 1 L22 4 L18 9Z M15 49 L22 46 L18 41Z" fill="#55524a"/>`);
const BODY = svg(`<path d="M8 25 L2 19 L4 25 L2 31Z" fill="#c9c6ba" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="29" cy="25" rx="17" ry="7" fill="#e6e3d8" stroke="${INK}" stroke-width="1.6"/><circle cx="46" cy="25" r="6" fill="#e6e3d8" stroke="${INK}" stroke-width="1.6"/><path d="M51 23 L58 25 L51 27Z" fill="#d08a34" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`);

// Detailstufen wie im Spiel: Bewegt wird nur, was im Bild ist und dort groß genug zum Erkennen. Jedes bewegte Element
// ist eine eigene Ebene, und gemessen auf dem Orange Pi Zero 2W (Stadt 5600×3150, ganze Karte im Bild) kostet ihre
// ANZAHL, nicht ihre Größe oder Auflösung: 120 statt 60 Kronen drücken die Bildrate von ~35 auf ~25, dunkle Zonen im
// Wasser kosten kaum etwas, ein Wolkenschatten etwa 2 Bilder/s. Darum gilt am Tisch ein Budget je Art: Sind mehr im
// Bild, bewegt sich eine gleichmäßig verteilte, feste Auswahl; beim Hineinzoomen werden es weniger im Bild und die
// Auswahl wächst, bis sich alles bewegt. minPx: kleiner (Durchmesser auf dem Bildschirm) bleibt es still.
// full (DM-Rechner) hat ein großzügigeres Budget, damit auch dort große Wälder nicht alles auf einmal bewegen.
const LOD = {
  tree: { lean: 60, full: 250, minPx: 12 },
  wave: { lean: 120, full: 400, minPx: 10 },
  glint: { lean: 120, full: 400, minPx: 6 },
  ring: { lean: 80, full: 240, minPx: 10 },
  blob: { lean: 40, full: 120, minPx: 0 },
  // Teile aus Asset-Packs: Effekte (wiegen, drehen, schaukeln, leuchten, Rauch) in kleinem Budget; eigene Animationen
  // (animierte Bilder) dekodiert der schwache Grafikchip am Tisch nicht mit – dort bleibt das Teil unbewegt
  piece: { lean: 30, full: 200, minPx: 10 },
  pieceImg: { lean: 0, full: 60, minPx: 16 },
};
const CLOUDS_LEAN = 1; // statt zwei Wolkenschatten

export class MapAnim {
  constructor() {
    style();
    this.el = Object.assign(document.createElement('div'), { className: 'mr-anim' });
    this.world = Object.assign(document.createElement('div'), { className: 'mr-world' });
    this.el.appendChild(this.world);
    this.el.style.display = 'none';
    this.key = null;
    this.items = []; // [Element, x, y, Radius, Art, Rang] für Ausblenden und Detailstufen
    this.birdTimer = 0;
  }

  /**
   * An Karte und Ansicht anpassen; map = null blendet die Ebene aus. r: MapRenderer (Ansicht und Größe). r.lean:
   * schlanke Fassung für Geräte mit schwachem Grafikchip (siehe build).
   */
  sync(map, r) {
    if (!map?.anim) {
      if (this.key) this.clear();
      return;
    }
    const key = `${map.id}|${map.assetId}|${r.lean ? 'lean' : 'full'}`;
    if (key !== this.key) this.build(map, key, !!r.lean);
    const { cx, cy, scale, rotation, aspect = 1 } = r.view;
    this.world.style.transform = `translate(${r.width / 2}px,${r.height / 2}px) rotate(${rotation || 0}deg) scale(${scale},${scale * aspect}) translate(${-cx}px,${-cy}px)`;
    // Was nicht im Bild ist, braucht keine eigene Ebene im Grafikspeicher
    const corners = [r.screenToMap(0, 0), r.screenToMap(r.width, 0), r.screenToMap(0, r.height), r.screenToMap(r.width, r.height)];
    const x0 = Math.min(...corners.map((p) => p.x));
    const x1 = Math.max(...corners.map((p) => p.x));
    const y0 = Math.min(...corners.map((p) => p.y));
    const y1 = Math.max(...corners.map((p) => p.y));
    // Erst zählen, was je Art sichtbar und groß genug ist, dann davon den Anteil Budget/Anzahl zeigen – nach festem
    // Rang je Element, damit beim Zoomen keine Krone springt: Was sich bewegt, bewegt sich auch weiter hineingezoomt.
    const px = Math.abs(scale) || 1;
    const lean = this.key?.endsWith('|lean');
    const count = {};
    const vis = this.items.map(([, x, y, rad, kind]) => {
      const ok = x + rad > x0 && x - rad < x1 && y + rad > y0 && y - rad < y1 && (!kind || 2 * rad * px >= LOD[kind].minPx);
      if (ok && kind) count[kind] = (count[kind] || 0) + 1;
      return ok;
    });
    this.items.forEach(([el, , , , kind, rank], i) => {
      const show = vis[i] && (!kind || rank < LOD[kind][lean ? 'lean' : 'full'] / count[kind]);
      if (el.hidden === show) el.hidden = !show;
    });
    this.bounds = [x0, y0, x1, y1];
  }

  /** Belebte Pack-Teile (map.anim.pieces, siehe packAnim in mb-render.js). */
  buildPieces(list, add, div) {
    const n = (v, d = 0) => (Number.isFinite(v) ? v : d);
    // Adressen nur vom eigenen Server (Pack-Bilder); alles andere bleibt weg
    const okSrc = (u) => typeof u === 'string' && /^\/api\/packs\/[a-z0-9-]+\/files\//.test(u);
    list.slice(0, 300).forEach((p, i) => {
      if (!p || typeof p !== 'object') return;
      const x = n(p.x);
      const y = n(p.y);
      const w = Math.max(1, n(p.w, 70));
      const h = Math.max(1, n(p.h, 70));
      const speed = Math.min(4, Math.max(0.25, n(p.sp, 1)));
      const delay = -((i * 1.37) % 5).toFixed(2);
      if (p.fx === 'glow') {
        const [gx, gy] = Array.isArray(p.at) ? p.at : [x, y];
        const rad = Math.max(10, n(p.rad, w));
        const c = /^#[0-9a-f]{6}$/i.test(p.c || '') ? p.c : '#ffd27a';
        add(div('mr-glow', `left:${n(gx) - rad}px;top:${n(gy) - rad}px;width:${2 * rad}px;height:${2 * rad}px;background:radial-gradient(closest-side,${c}bb,${c}44 55%,transparent);animation-duration:${(2.6 / speed).toFixed(2)}s;animation-delay:${delay}s`), n(gx), n(gy), rad, 'piece', i);
        return;
      }
      if (p.fx === 'smoke') {
        const [sx, sy] = Array.isArray(p.at) ? p.at : [x, y];
        const el = div('mr-smoke', `left:${n(sx)}px;top:${n(sy)}px`);
        if (/^#[0-9a-f]{6}$/i.test(p.c || '')) el.style.setProperty('--c', `${p.c}bb`);
        const dur = 6 / speed;
        for (let k = 0; k < 3; k++) {
          const puff = document.createElement('i');
          puff.style.cssText = `animation-duration:${dur.toFixed(2)}s;animation-delay:${(-(k * dur) / 3 + delay).toFixed(2)}s`;
          el.appendChild(puff);
        }
        add(el, n(sx), n(sy), 60, 'piece', i);
        return;
      }
      if (!okSrc(p.src) || !['sway', 'spin', 'bob', 'img'].includes(p.fx)) return;
      const el = div('mr-pc', `left:${x}px;top:${y}px;transform:rotate(${n(p.r)}deg)${p.f ? ' scaleX(-1)' : ''}`);
      const im = document.createElement('img');
      im.alt = '';
      im.decoding = 'async';
      im.onerror = () => im.remove(); // Pack entfernt: das Teil bleibt im Kartenbild, nur unbewegt
      im.src = p.src;
      im.style.cssText = `left:${-w / 2}px;top:${-h / 2}px;width:${w}px;height:${h}px`;
      if (p.fx === 'sway') {
        im.className = 'mr-pc-sway';
        const dur = (5.2 + (i % 9) * 0.18) / speed;
        im.style.animation = `mr-wind${1 + (i % 2)} ${dur.toFixed(2)}s ease-in-out ${(-(((x * 0.8 + y * 0.45) / 520) % dur)).toFixed(2)}s infinite`;
      } else if (p.fx === 'spin' || p.fx === 'bob') {
        im.className = `mr-pc-${p.fx}`;
        im.style.animationDuration = `${((p.fx === 'spin' ? 8 : 4.2) / speed).toFixed(2)}s`;
        im.style.animationDelay = `${delay}s`;
      }
      el.appendChild(im);
      add(el, x, y, Math.max(w, h) / 2, p.fx === 'img' ? 'pieceImg' : 'piece', i);
    });
  }

  clear() {
    this.key = null;
    this.items = [];
    this.world.replaceChildren();
    this.el.style.display = 'none';
    clearTimeout(this.birdTimer);
  }

  /**
   * Ebene aufbauen: alle Elemente werden angelegt, welche davon laufen, entscheidet sync nach Ausschnitt und
   * Detailstufe (LOD). lean (Tisch): Budget je Art und nur ein Wolkenschatten.
   */
  build(map, key, lean = false) {
    this.clear();
    this.key = key;
    this.el.style.display = '';
    const a = map.anim;
    const B = BIOMES[a.biome] || BIOMES.meadow;
    // Rang: feste Pseudozufallszahl je Element (aus der Lage), gleichmäßig verteilt in [0,1)
    const rankOf = (x, y, n = 0) => ((Math.imul(Math.round(x) + 7919 * n, 2654435761) ^ Math.imul(Math.round(y), 40503)) >>> 0) / 4294967296;
    const add = (el, x, y, rad, kind = null, n = 0) => {
      this.world.appendChild(el);
      el.hidden = true; // sync blendet ein
      this.items.push([el, x, y, rad, kind, kind ? rankOf(x, y, n) : 0]);
      return el;
    };
    const div = (cls, css) => {
      const el = document.createElement('div');
      el.className = cls;
      el.style.cssText = css;
      return el;
    };
    const W = map.width || 2000;
    const H = map.height || 1400;
    // Auf die Kartenfläche begrenzen: Kronen am Rand ragen sonst über die Karte hinaus
    this.world.style.width = `${W}px`;
    this.world.style.height = `${H}px`;
    this.world.style.setProperty('--foam', B.foam);
    const w = a.water || {};
    (w.blobs || []).forEach(([x, y, rad], i) => add(div('mr-blob', `left:${x - rad}px;top:${y - rad}px;width:${2 * rad}px;height:${2 * rad}px;animation-duration:${14 + (i % 7) * 2}s;animation-delay:${-(i * 3.7) % 20}s`), x, y, rad * 1.3, 'blob'));
    (w.glints || []).forEach(([x, y], i) => add(div('mr-glint', `left:${x}px;top:${y}px;animation-duration:${2.3 + (i % 5) * 0.6}s;animation-delay:${-(i * 1.3) % 5}s`), x, y, 20, 'glint'));
    const foam = `rgba(${[1, 3, 5].map((k) => parseInt(B.foam.slice(k, k + 2), 16)).join(',')},.95)`;
    // Uferwellen: ein flacher Schaumbogen im Tuschestrich des Kartenbauers (zittrig, wechselnde Breite, kleine
    // Lücken), je Welle eigene Länge und Krümmung, manchmal mit einem kürzeren Strich dahinter – einmal gemalt,
    // danach nur per transform/opacity bewegt.
    (w.waves || []).forEach(([x, y, deg], i) => {
      const el = div('mr-wave', `left:${x}px;top:${y}px;transform:rotate(${deg - 90}deg)`);
      const P = rng((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0);
      const len = P.rnd(17, 27); // halbe Länge
      const sag = P.rnd(3, 7); // Krümmung
      const cw = Math.ceil(2 * len + 10);
      const ch = Math.ceil(sag + 14);
      const S = 1.5;
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(cw * S);
      cv.height = Math.ceil(ch * S);
      const c = cv.getContext('2d');
      c.scale(S, S);
      const arc = (l, dy) => {
        const pts = [];
        for (let t = -l; t <= l + 0.01; t += 3) pts.push([cw / 2 + t, 4 + dy + sag * (1 - (t / l) ** 2)]);
        return pts;
      };
      ink(c, P, arc(len, 0), 1.8, foam, false, 0.22);
      if (P.R() < 0.35) ink(c, P, arc(len * P.rnd(0.45, 0.7), -4), 1.3, foam, false, 0.3);
      cv.style.cssText = `left:${-cw / 2}px;top:-7px;width:${cw}px;height:${ch}px;animation-duration:${(4.2 + (i % 6) * 0.5).toFixed(2)}s;animation-delay:${(-(i * 1.9) % 7).toFixed(2)}s`;
      el.appendChild(cv);
      add(el, x, y, 40, 'wave');
    });
    // Schaumringe um Steine im Wasser: derselbe Tuschestrich wie der gebackene Ring, einmal auf ein kleines Bild gemalt,
    // danach nur noch per transform/opacity bewegt. Zwei versetzte Ringe je Stein (gleichmäßiges Schwappen); jeder
    // Ring ist eine eigene kleine Fläche (Detailstufe 'ring').
    const per = 2;
    (w.rings || []).forEach(([x, y, r, seed = 0, mask = null]) => {
      const half = Math.ceil(r * 1.22 * 1.12 + 6); // Ringradius + Verbeulung + Zittern und Strich
      const S = 1.5; // feiner malen, damit der Strich beim Auslaufen (größer skaliert) nicht verschwimmt
      const dur = 4.4 + (seed % 9) * 0.18;
      for (let n = 0; n < per; n++) {
        const cv = document.createElement('canvas');
        cv.className = 'mr-ripple';
        cv.width = cv.height = Math.ceil(2 * half * S);
        const c = cv.getContext('2d');
        c.scale(S, S);
        const P = rng((seed + n * 977) >>> 0);
        const pts = rockRingPts(half, half, r, 1.22, P.rnd(0, 50));
        if (!mask) ink(c, P, pts, 2, foam, true, 0.32);
        else {
          // nur die Stücke über Wasser – ab einem Landpunkt einmal rundherum, jedes zusammenhängende Stück für sich
          let run = [];
          for (let k = 1, start = mask.indexOf('0'); k <= 40; k++) {
            const i = (start + k) % 40;
            if (mask[i] === '1') run.push(pts[i]);
            else {
              if (run.length > 1) ink(c, P, run, 2, foam, false, 0.32);
              run = [];
            }
          }
          if (run.length > 1) ink(c, P, run, 2, foam, false, 0.32);
        }
        const delay = -(((seed % 997) / 997) * dur + (n * dur) / per);
        cv.style.cssText = `left:${x - half}px;top:${y - half}px;width:${2 * half}px;height:${2 * half}px;animation-duration:${dur.toFixed(2)}s;animation-delay:${delay.toFixed(2)}s`;
        add(cv, x, y, half * 1.4, 'ring', n);
      }
    });
    (a.trees || []).forEach(([x, y, d, seed]) => {
      const im = document.createElement('img');
      im.className = 'mr-tree';
      im.alt = '';
      im.src = dataUrl(canopy(d, seed, B.trees[seed % B.trees.length], B.tree));
      // Die Böe läuft von links oben nach rechts unten über die Karte: je weiter ein Baum in Windrichtung steht,
      // desto später erfasst sie ihn. Dauer und Einsatz streuen leicht, damit es nicht mechanisch wirkt.
      const dur = 5.2 + (seed % 9) * 0.18;
      const delay = -(((x * 0.8 + y * 0.45) / 520 + (seed % 7) * 0.09) % dur);
      im.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;animation:mr-wind${1 + (seed % 2)} ${dur.toFixed(2)}s ease-in-out ${delay.toFixed(2)}s infinite`;
      add(im, x, y, d / 2, 'tree');
    });
    this.buildPieces(a.pieces || [], add, div);
    if (a.clouds !== false) {
      for (const delay of lean ? [0, 0.5].slice(0, CLOUDS_LEAN) : [0, 0.5]) {
        const cl = div('mr-cloud', '');
        this.world.appendChild(cl);
        cl.animate([{ transform: `translate(-1200px,${H * 0.1}px)` }, { transform: `translate(${W + 200}px,${H * 0.45}px)` }], { duration: 55000 + W * 12, iterations: Infinity, delay: -delay * (55000 + W * 12) });
      }
    }
    if (a.birds !== false) {
      const fly = () => {
        if (!this.key || !document.body.contains(this.el)) return;
        const [bx0, by0, bx1, by1] = this.bounds || [0, 0, W, H];
        const fromLeft = Math.random() < 0.5;
        const y0 = by0 + Math.random() * (by1 - by0);
        const y1 = by0 + Math.random() * (by1 - by0);
        const xa = (fromLeft ? bx0 : bx1) + (fromLeft ? -90 : 90);
        const xb = (fromLeft ? bx1 : bx0) + (fromLeft ? 90 : -90);
        const ang = (Math.atan2(y1 - y0, xb - xa) * 180) / Math.PI;
        for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i++) {
          const b = div('mr-bird', '');
          b.innerHTML = `<b></b><span style="transform:rotate(${ang}deg)"><img class="w" src="${WINGS}" alt=""><img src="${BODY}" alt=""></span>`;
          this.world.appendChild(b);
          const ox = -i * 70 * Math.sign(xb - xa);
          const oy = (i % 2 ? 46 : -40) * i;
          const anim = b.animate([{ transform: `translate(${xa + ox}px,${y0 + oy}px)` }, { transform: `translate(${xb + ox}px,${y1 + oy}px)` }], { duration: Math.max(5000, Math.abs(xb - xa) * 5) + Math.random() * 3000, easing: 'linear' });
          anim.onfinish = () => b.remove();
        }
        this.birdTimer = setTimeout(fly, 9000 + Math.random() * 16000);
      };
      this.birdTimer = setTimeout(fly, 4000 + Math.random() * 6000);
    }
  }
}
