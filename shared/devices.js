// Anzeigegeräte (Spieltisch, Spieler-Display): Darstellung je Gerät und die gemeinsame Geräteliste.
// Von Server (Prüfen und Speichern) und Oberfläche (Anzeige, Einstellungen) gemeinsam genutzt – ohne DOM.
//
// Darstellung („render“) eines Geräts: { perf, anim, maxFps, scale } – jeder Wert ist optional (fehlt = Automatisch):
//   perf    'high' (flüssig: 60 Bilder/s, Nebel sofort) | 'low' (sparsam: 30 Bilder/s, Nebel gedrosselt)
//   anim    'full' | 'lean' (Belebung und Lichteffekte in schlanker Fassung für schwache Grafikchips)
//   maxFps  Obergrenze der Bildrate der Karte (0 = ohne Grenze)
//   scale   Zeichenauflösung (0.25–1: intern mit weniger Pixeln zeichnen, die Anzeige skaliert hoch)
// Woher ein Wert kommt (erster gesetzter gewinnt): Adresse (?perf, ?anim, ?maxfps, ?scale) › Gerät (Kiosk bzw.
// freigegebene Anzeige, auf dem Server) › dieser Browser (Einstellungen › Dieses Gerät) › Darstellung der Kampagne
// (älterer Wert display.table.perf, nur Spieltisch) › Hardware des Kiosks (nur Spieltisch) › Vorgabe.

export const PERF_VALUES = ['high', 'low'];
export const ANIM_VALUES = ['full', 'lean'];
export const MAXFPS_CHOICES = [30, 60, 0]; // in der Oberfläche angeboten (0 = ohne Grenze)
export const SCALE_CHOICES = [1, 0.75, 0.5];

const isSet = (v) => v !== undefined && v !== null && v !== '';

/** Darstellung prüfen: nur bekannte Werte in vernünftigen Grenzen. Liefert null, wenn nichts gesetzt ist. */
export function cleanRender(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const out = {};
  if (PERF_VALUES.includes(r.perf)) out.perf = r.perf;
  if (ANIM_VALUES.includes(r.anim)) out.anim = r.anim;
  if (isSet(r.maxFps)) {
    const n = Number(r.maxFps);
    if (Number.isFinite(n) && (n === 0 || (n >= 5 && n <= 240))) out.maxFps = Math.round(n);
  }
  if (isSet(r.scale)) {
    const n = Number(r.scale);
    if (Number.isFinite(n) && n >= 0.25 && n <= 1) out.scale = Math.round(n * 100) / 100;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Expertenwerte aus der Adresse – wie bisher: ?perf=high|low, ?anim=lean (jeder andere Wert: voll), ?maxfps=<Zahl>
 * (0 = ohne Grenze), ?scale=<Faktor>. get(name) liefert den Wert oder null.
 */
export function renderFromQuery(get) {
  const r = {};
  const perf = get('perf');
  if (PERF_VALUES.includes(perf)) r.perf = perf;
  const anim = get('anim');
  if (anim) r.anim = anim === 'lean' ? 'lean' : 'full';
  const fps = get('maxfps');
  if (fps && Number.isFinite(Number(fps))) r.maxFps = Number(fps);
  const scale = Number(get('scale'));
  if (scale > 0) r.scale = scale;
  return r;
}

/**
 * Wirksame Darstellung einer Anzeige. page: 'table' | 'player'; kiosk: läuft auf einem Kiosk-Gerät (Spieltisch dort
 * schlank belebt). campaign: älterer Kampagnenwert display.table.perf, hardware: Profil des Kiosks („low“ für Pi Zero).
 * Das Spieler-Display war bisher immer sparsam und voll belebt – ohne eigene Werte bleibt es dabei.
 * Liefert { perf, anim, lean, maxFps (null = nach perf), scale, from: { perf, anim, maxFps, scale } }.
 */
export function resolveRender({ url = null, device = null, browser = null, campaign = null, hardware = null, page = 'table', kiosk = false } = {}) {
  const layers = [
    ['url', url],
    ['device', device],
    ['browser', browser],
  ];
  const pick = (k) => {
    for (const [from, l] of layers) if (l && isSet(l[k])) return [l[k], from];
    return [null, null];
  };
  const table = page !== 'player';
  let [perf, perfFrom] = pick('perf');
  if (!perf && table && PERF_VALUES.includes(campaign)) [perf, perfFrom] = [campaign, 'campaign'];
  if (!perf && table && PERF_VALUES.includes(hardware)) [perf, perfFrom] = [hardware, 'hardware'];
  if (!perf) [perf, perfFrom] = [table ? 'high' : 'low', 'default'];
  let [anim, animFrom] = pick('anim');
  if (!anim) [anim, animFrom] = [table && kiosk ? 'lean' : 'full', 'default'];
  const [maxFps, fpsFrom] = pick('maxFps');
  const [scale, scaleFrom] = pick('scale');
  return {
    perf,
    anim,
    lean: anim === 'lean',
    maxFps: maxFps === null ? null : Number(maxFps),
    scale: Number(scale) > 0 ? Number(scale) : 1,
    from: { perf: perfFrom, anim: animFrom, maxFps: fpsFrom || 'default', scale: scaleFrom || 'default' },
  };
}

/**
 * EINE Liste aller Anzeigegeräte aus Kiosks (/api/kiosks) und freigegebenen Anzeigen (/api/devices). Ein Kiosk, der
 * zugleich als Anzeige freigegeben ist (kioskId), erscheint nur einmal – als Kiosk mit seiner Freigabe. Freigaben mit
 * kioskId, deren Kiosk nicht (mehr) in der Liste steht (z.B. ältere Kiosk-Software ohne Agent-Schlüssel), erscheinen
 * als Browser-Anzeige. Sortiert nach Name.
 * Einträge: { key, kind: 'kiosk'|'browser', name, kiosk, device, devices (alle Freigaben dieses Geräts) }.
 */
export function mergeDevices(kiosks = [], devices = []) {
  const kioskIds = new Set((kiosks || []).map((k) => k.id));
  const byKiosk = new Map();
  for (const d of devices || []) {
    if (d.kioskId && kioskIds.has(d.kioskId)) byKiosk.set(d.kioskId, [...(byKiosk.get(d.kioskId) || []), d]);
  }
  const out = (kiosks || []).map((k) => {
    const own = byKiosk.get(k.id) || [];
    return { key: `kiosk:${k.id}`, kind: 'kiosk', name: k.name, kiosk: k, device: own[0] || null, devices: own };
  });
  for (const d of devices || []) {
    if (d.kioskId && kioskIds.has(d.kioskId)) continue;
    out.push({ key: `device:${d.id}`, kind: 'browser', name: d.name, kiosk: null, device: d, devices: [d] });
  }
  return out.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }) || a.key.localeCompare(b.key));
}
