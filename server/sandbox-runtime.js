// Laufzeit der Generator-Sandbox (klassisches Worker-Skript, KEIN ES-Modul). server/pack-sandbox.js setzt davor die
// Hilfsmodule GEOM (public/js/mb-geom.js) und CORE (public/js/gen/building-core.js) als Objekte und liefert alles als
// /js/pack-sandbox.js mit einer strengen Content-Security-Policy aus (kein Netz, Skripte nur aus blob:).
// Ablauf: Die Seite (public/js/pack-gen.js) schickt genau eine Nachricht { code, input }. Hier wird
//   1. der Quelltext des Generators als blob:-Adresse angelegt,
//   2. alles entfernt, womit Code nach außen kommt (Netz, Speicher, weitere Worker, Nachrichten an die Seite),
//   3. der Generator als ES-Modul geladen (import(blob:…)) und generate(params, api) aufgerufen,
//   4. das Ergebnis als JSON-Text (begrenzte Länge) zurückgeschickt.
// Die Seite beendet den Worker nach der ersten Antwort oder nach der Zeitgrenze; das Ergebnis prüft sie danach selbst
// (shared/gen-result.js). Die Schnittstelle „api“ ist in docs/asset-packs.md beschrieben (apiVersion 1).
/* global GEOM, CORE */
(() => {
  'use strict';
  const MAX_JSON = 8000000;
  const post = self.postMessage.bind(self);
  const makeUrl = URL.createObjectURL.bind(URL);
  const dropUrl = URL.revokeObjectURL.bind(URL);
  const BlobC = Blob;
  let started = false;

  // Alles, womit ein Skript Daten nach außen schicken, die Anmeldung (Cookies) mitbenutzen, im Browser speichern oder
  // weitere Ausführungsumgebungen starten könnte. Die CSP des Workers sperrt das Netz zusätzlich (doppelt hält besser).
  const BLOCK = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'IDBFactory', 'caches', 'CacheStorage', 'BroadcastChannel', 'MessageChannel', 'Worker', 'SharedWorker', 'ServiceWorker', 'RTCPeerConnection', 'RTCDataChannel', 'Notification', 'FileSystemHandle', 'FileSystemDirectoryHandle', 'StorageManager', 'cookieStore', 'CookieStore', 'postMessage', 'requestFileSystem', 'webkitRequestFileSystem', 'requestFileSystemSync', 'webkitRequestFileSystemSync', 'Request', 'Response', 'Headers'];
  const NAV_BLOCK = ['storage', 'serviceWorker', 'locks', 'sendBeacon', 'usb', 'serial', 'hid', 'bluetooth', 'gpu', 'mediaDevices'];
  function remove(obj, name) {
    for (let o = obj; o; o = Object.getPrototypeOf(o)) {
      if (!Object.prototype.hasOwnProperty.call(o, name)) continue;
      try {
        delete o[name];
      } catch {
        /* nicht löschbar */
      }
      if (Object.prototype.hasOwnProperty.call(o, name)) {
        try {
          Object.defineProperty(o, name, { value: undefined, writable: false, configurable: false });
        } catch {
          /* bleibt – die CSP sperrt trotzdem */
        }
      }
    }
  }
  function lockdown() {
    for (const name of BLOCK) remove(self, name);
    const nav = self.navigator;
    if (nav) for (const name of NAV_BLOCK) remove(nav, name);
    self.onmessage = null;
    self.onmessageerror = null;
  }

  /** Schnittstelle für den Generator (apiVersion 1). */
  function makeApi(input) {
    const seed = Number.isFinite(input.seed) ? input.seed >>> 0 : 1;
    const lang = input.lang === 'de' ? 'de' : 'en';
    const keys = new Set(Array.isArray(input.catalog?.keys) ? input.catalog.keys : []);
    const sizes = input.catalog?.sizes && typeof input.catalog.sizes === 'object' ? input.catalog.sizes : {};
    let n = 0;
    const uid = () => `g${(++n).toString(36)}`;
    const known = (t) => typeof t === 'string' && keys.has(t);
    const size = (t) => (Object.prototype.hasOwnProperty.call(sizes, t) && Array.isArray(sizes[t]) ? [sizes[t][0], sizes[t][1]] : [70, 70]);
    const random = GEOM.rng(seed);
    const C = GEOM.CELL;
    const o = { uid, size, known };
    const lists = (st, cave) => {
      for (const k of ['rooms', 'walls', 'openings', 'objects', 'labels', ...(cave ? ['cave'] : [])]) if (!Array.isArray(st[k])) st[k] = [];
      return st;
    };
    /**
     * Baukasten für ein Stockwerk: Räume (in Feldern), Türen auf Feldkanten, Trennwände, Gegenstände ohne Überlappung
     * (Katalog-Größe aus api.size), freizuhaltende Laufwege. scene: die Szene (Größe für die Kartengrenze), st: das
     * Stockwerk (Vorgabe: die Szene selbst = Erdgeschoss; sonst ein Eintrag aus scene.uppers bzw. scene.lowers).
     */
    function builder(scene, st = scene) {
      lists(st, st !== scene);
      const fl = CORE.newFloor(0);
      for (const k of ['rooms', 'walls', 'openings', 'objects', 'labels']) fl[k] = st[k];
      if (st.cave) fl.cave = st.cave;
      const K = CORE.kit(o, random, () => [scene.cols * C, scene.rows * C]);
      return {
        floor: fl,
        room: (x, y, w, h, floor = 'wood', extra = {}) => {
          const r = CORE.addRoom(fl, uid, x, y, w, h, floor, extra);
          if (extra.ruin) r.ruin = true;
          return r;
        },
        round: (cx, cy, r, floor = 'stone', extra = {}) => CORE.addRound(fl, uid, cx, cy, r, floor, extra),
        door: (i, j, side, kind = 'door', w = 70) => CORE.cellDoor(K, fl, i, j, side, kind, w),
        innerWalls: (kind = 'wood') => CORE.innerWalls(fl, uid, typeof kind === 'function' ? kind : () => kind),
        put: (t, x, y, rot = 0, opt = {}) => K.put(fl, t, x, y, rot, opt),
        against: (room, side, u, t, opt = {}) => K.against(fl, room, side, u, t, opt),
        remove: (obj) => K.remove(fl, obj),
        blocked: (t, x, y, rot = 0, opt = {}) => K.blocked(fl, K.foot(t, x, y, rot, opt.s ?? 1, opt.dims), opt),
        reserve: (i, j) => K.reserve(fl, i, j),
        reserveRect: (i0, j0, i1, j1) => K.reserveRect(fl, i0, j0, i1, j1),
        cellFree: (i, j) => K.cellFree(fl, i, j),
        sideLen: K.sideLen,
        wallPt: K.wallPt,
      };
    }
    const geom = {};
    for (const k of ['polyArea', 'inPoly', 'chaikin', 'spline', 'resample', 'simplify', 'thin', 'normals', 'roomBox', 'roomMid', 'inRoom', 'valueNoise', 'hashStr', 'mulberry']) geom[k] = GEOM[k];
    geom.obbHit = CORE.obbHit;
    return Object.freeze({
      apiVersion: 1,
      CELL: C,
      seed,
      lang,
      params: Object.freeze({ ...(input.params || {}) }),
      random,
      rng: (s) => GEOM.rng(Number(s) >>> 0),
      shuffle: (arr, P = random) => CORE.shuffle(P, arr),
      uid,
      known,
      size,
      pieces: () => [...keys],
      // Kennung des eigenen Packs und seiner Teile („pack:<Pack>/<Teil>“)
      packId: typeof input.packId === 'string' ? input.packId : '',
      piece: (id) => `pack:${input.packId}/${id}`,
      text: (t) => (t && typeof t === 'object' ? t[lang] ?? t.en ?? t.de ?? '' : String(t ?? '')),
      newScene: (cols = 30, rows = 20, biome = 'meadow') => {
        const s = GEOM.newScene(cols, rows, biome);
        s.seed = seed;
        return s;
      },
      storey: (scene, kind = 'upper') => {
        const st = lists({}, kind === 'lower');
        const key = kind === 'lower' ? 'lowers' : 'uppers';
        (scene[key] ||= []).push(st);
        return st;
      },
      builder,
      geom: Object.freeze(geom),
    });
  }

  const fail = (err, name) => {
    let message = String((err && err.message) || err || 'Error').slice(0, 400);
    let where = '';
    // Zeile im Skript des Generators (blob:…:Zeile:Spalte) für die Fehlermeldung
    const m = /blob:[^\s)]*?:(\d+):(\d+)/.exec(String(err?.stack || ''));
    if (m) where = `${name}:${m[1]}:${m[2]}`;
    post({ type: 'error', message, where });
  };

  self.onmessage = async (ev) => {
    if (started) return;
    started = true;
    const { code, input, name } = ev.data || {};
    if (typeof code !== 'string' || !input || typeof input !== 'object') return post({ type: 'error', message: 'bad request' });
    let url;
    try {
      url = makeUrl(new BlobC([code], { type: 'text/javascript' }));
      lockdown();
      const mod = await import(url);
      dropUrl(url);
      const generate = typeof mod.generate === 'function' ? mod.generate : typeof mod.default === 'function' ? mod.default : null;
      if (!generate) throw new Error('Das Skript exportiert keine Funktion generate(params, api).');
      const api = makeApi(input);
      let res = await generate(api.params, api);
      // eine Szene ohne Hülle ist auch recht
      if (res && typeof res === 'object' && !res.scene && res.cols && res.rows) res = { scene: res };
      const json = JSON.stringify(res, (k, v) => (v instanceof Set || v instanceof Map ? undefined : v));
      if (typeof json !== 'string') throw new Error('generate() hat nichts zurückgegeben.');
      if (json.length > MAX_JSON) throw new Error('Das Ergebnis des Generators ist zu groß.');
      post({ type: 'done', json });
    } catch (err) {
      fail(err, name || 'generator.js');
    }
  };
})();
