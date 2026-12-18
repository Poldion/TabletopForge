// SVG aus Asset-Packs bereinigen: nur Zeichnung, nichts Ausführbares und nichts, was etwas nachlädt. Das Ergebnis wird
// aus einer Liste erlaubter Elemente und Attribute neu geschrieben (nicht nur Verbotenes herausgestrichen):
//  - keine Skripte, kein foreignObject, keine Animationselemente (animate/set könnten Verweise umschreiben), keine Links;
//  - keine Ereignis-Attribute (on…), keine fremden Namensräume (Inkscape, Sodipodi …), kein DOCTYPE (Entitäten);
//  - href nur auf „#…“ (intern) oder eingebettete Rasterbilder (data:image/png|jpeg|gif|webp;base64);
//  - url(…) in Attributen und CSS nur intern („url(#…)“), kein @import, @font-face oder image-set in Stilen.
//  - CSS mit Backslash-Escapes (u\72l(…), @\69mport) wird verworfen – sie könnten die Prüfung umgehen;
//  - gegen „Render-Bomben“ (verschachtelte <use>, die sich exponentiell vervielfachen): höchstens USE_MAX <use> je
//    Datei, und kein <use>, dessen Ziel selbst ein <use> ist oder (auch tiefer) eines enthält; höchstens MAX_ELEMENTS
//    Elemente insgesamt (sonst Fehler „tooComplex“).
// Ausgeliefert werden Pack-Bilder zusätzlich mit Sandbox-CSP und nosniff (server/packs.js) – doppelt hält besser.

const ELEMENTS = new Set(
  (
    'svg g defs symbol use title desc path rect circle ellipse line polyline polygon text tspan textPath linearGradient radialGradient stop pattern clipPath mask marker image style filter ' +
    'feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR ' +
    'feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence'
  ).split(' '),
);
export const USE_MAX = 100;
export const MAX_ELEMENTS = 20000;
const NS_ATTRS = new Set(['xlink:href', 'xml:space', 'xmlns:xlink']);
const DATA_IMG = /^data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]*$/i;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** XML-Entitäten auflösen; unbekannte benannte → null (dann fliegt das Attribut raus). */
function decode(s) {
  let bad = false;
  const out = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    if (NAMED[e.toLowerCase()] !== undefined && m.endsWith(';')) return NAMED[e.toLowerCase()];
    bad = true;
    return '';
  });
  return bad ? null : out;
}
const enc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Steuerzeichen und Leerraum, mit denen sich „java\tscript:“ o. ä. tarnen ließe
const squash = (s) => s.replace(/[\s\0-\x1f\x7f]+/g, '').toLowerCase();

/** Ist ein Wert unbedenklich? url(…) nur intern, keine Skript- oder Daten-Adressen, keine CSS-Ausdrücke. */
function safeValue(v) {
  const q = squash(v);
  if (/javascript:|vbscript:|data:|expression\(|@import|image-set\(|behavior:|-moz-binding/.test(q)) return false;
  for (const m of q.matchAll(/url\(([^)]*)\)?/g)) if (!/^['"]?#[^'"]*['"]?$/.test(m[1] || '')) return false;
  return true;
}

/** CSS (Attribut style oder Element <style>): unerlaubte Deklarationen und at-Regeln entfernen. */
function cleanCss(css, count) {
  let out = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // @import …; und Blöcke wie @font-face { … } komplett entfernen
  out = out.replace(/@import[^;]*;?/gi, () => (count(), ''));
  out = out.replace(/@font-face\s*\{[^}]*\}/gi, () => (count(), ''));
  // Deklarationen einzeln prüfen (in Regeln { … } und im style-Attribut)
  out = out.replace(/([^;{}]+)(;|(?=\})|$)/g, (m, decl, end) => {
    // Backslash-Escapes (u\72l, @\69mport …) sind in Zeichnungen unnötig und könnten die Prüfung umgehen
    if (decl.includes('\\')) {
      count();
      return '';
    }
    if (!decl.includes(':') || safeValue(decl)) return m;
    count();
    return '';
  });
  return out;
}

/**
 * SVG-Text bereinigen. Liefert { svg, removed } (removed: Zahl entfernter Bestandteile); wirft Error('notSvg'), wenn
 * das kein SVG ist (kein svg-Element als Wurzel, kaputte Tags).
 */
export function cleanSvg(src) {
  const text = String(src).replace(/^﻿/, '');
  let removed = 0;
  let elements = 0;
  const uses = []; // { start, end, target }
  const withUse = new Set(); // Kennungen von Elementen, die <use> sind oder enthalten
  const closeKept = (e) => {
    if (e.use) e.use.end = out.length - 1;
    if (e.id && (e.hasUse || e.use)) withUse.add(e.id);
  };
  const count = () => removed++;
  const out = [];
  const stack = []; // je offenes Element: { name, keep }
  let skip = 0; // > 0: innerhalb eines entfernten Elements
  let root = false;
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^>[]|\[[\s\S]*?\])*>|<(\/?)([A-Za-z_][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</gi;
  let m;
  while ((m = re.exec(text))) {
    const [all, cdata, close, name, attrs, selfClose, chars] = m;
    if (all === '<') throw new Error('notSvg');
    if (chars !== undefined || cdata !== undefined) {
      if (skip) continue;
      const parent = stack[stack.length - 1];
      if (!parent) continue; // Text außerhalb des Wurzelelements
      let t = cdata !== undefined ? cdata : decode(chars);
      if (t === null) {
        count();
        continue;
      }
      if (parent.name === 'style') t = cleanCss(t, count);
      out.push(enc(t).replace(/&quot;/g, '"'));
      continue;
    }
    if (!name) {
      if (/^<!DOCTYPE/i.test(all) || /^<\?xml-stylesheet/i.test(all)) count();
      continue; // Kommentare, Verarbeitungsanweisungen, DOCTYPE
    }
    if (close) {
      // bis zum passenden Element schließen (fehlerhafte Verschachtelung verzeiht der Rückbau)
      let i = stack.length - 1;
      while (i >= 0 && stack[i].name !== name) i--;
      if (i < 0) continue;
      while (stack.length > i) {
        const e = stack.pop();
        if (e.keep) {
          out.push(`</${e.name}>`);
          closeKept(e);
        } else skip--;
      }
      continue;
    }
    const keep = !skip && ELEMENTS.has(name) && (root || name === 'svg');
    if (!skip && !root && name !== 'svg') throw new Error('notSvg');
    if (!keep) {
      count();
      if (!selfClose) {
        stack.push({ name, keep: false });
        skip++;
      }
      continue;
    }
    const isRoot = !root;
    root = true;
    if (++elements > MAX_ELEMENTS) throw new Error('tooComplex');
    const kept = [];
    let id = null;
    let target = null;
    for (const a of attrs.matchAll(/([^\s=/]+)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      const an = a[1];
      const raw = a[3] ?? a[4] ?? a[5] ?? '';
      const v = decode(raw);
      const lower = an.toLowerCase();
      if (v === null || !/^[A-Za-z_][\w:.-]*$/.test(an) || lower.startsWith('on')) {
        count();
        continue;
      }
      if (an === 'xmlns') {
        if (isRoot) kept.push('xmlns="http://www.w3.org/2000/svg"');
        continue;
      }
      if (an.includes(':') && !NS_ATTRS.has(an)) {
        if (!an.startsWith('xmlns:')) count();
        continue;
      }
      if (an === 'xmlns:xlink') {
        if (isRoot) kept.push('xmlns:xlink="http://www.w3.org/1999/xlink"');
        continue;
      }
      if (an === 'href' || an === 'xlink:href') {
        const h = v.trim();
        if (/^#[\w.:-]+$/.test(h)) target = h.slice(1);
        if (/^#[\w.:-]+$/.test(h) || ((name === 'image' || name === 'feImage') && DATA_IMG.test(h))) kept.push(`${an}="${enc(h)}"`);
        else count();
        continue;
      }
      if (an === 'style') {
        const css = cleanCss(v, count);
        if (css.trim()) kept.push(`style="${enc(css)}"`);
        continue;
      }
      if (!safeValue(v)) {
        count();
        continue;
      }
      if (an === 'id') id = v.trim();
      kept.push(`${an}="${enc(v)}"`);
    }
    if (isRoot && !kept.some((k) => k.startsWith('xmlns='))) kept.unshift('xmlns="http://www.w3.org/2000/svg"');
    const use = name === 'use' ? { start: out.length, end: out.length, target } : null;
    out.push(`<${name}${kept.length ? ` ${kept.join(' ')}` : ''}${selfClose ? '/' : ''}>`);
    if (use) {
      uses.push(use);
      for (const e of stack) if (e.keep) e.hasUse = true;
    }
    const entry = { name, keep: true, id, use, hasUse: false };
    if (!selfClose) stack.push(entry);
    else closeKept(entry);
  }
  if (!root) throw new Error('notSvg');
  while (stack.length) {
    const e = stack.pop();
    if (e.keep) {
      out.push(`</${e.name}>`);
      closeKept(e);
    }
  }
  // <use> auf Elemente, die selbst <use> sind oder enthalten, und alle über USE_MAX hinaus entfernen
  let useRemoved = 0;
  let usesKept = 0;
  for (const u of uses) {
    if (u.target && !withUse.has(u.target) && usesKept < USE_MAX) {
      usesKept++;
      continue;
    }
    for (let k = u.start; k <= u.end; k++) out[k] = '';
    useRemoved++;
  }
  let svg = out.join('');
  // xlink-Verweise brauchen den Namensraum auf der Wurzel
  if (/\sxlink:href=/.test(svg) && !/^<svg[^>]*xmlns:xlink=/.test(svg)) svg = svg.replace(/^<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  return { svg, removed, useRemoved };
}
