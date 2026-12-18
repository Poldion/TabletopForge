// Kartenbauer: Schnellstart-Vorlagen und das Sichern/Laden einer Szene als Datei.
// Die Vorlagen sind gewöhnliche Szenen (public/mb-templates/<id>.json) – nach dem Laden frei bearbeitbar.
import { h, fill, uid, prompt2, toast } from './util.js';
import { ai } from './ai.js';
import { tr, lang } from './i18n.js';
import { freshIds, cleanScene } from './mb-geom.js';
import { CATALOG, MODULES, sprite, biomeOf } from './mb-assets.js';
import { GENERATORS, genParams } from './gen/index.js';
import { loadPacks } from './mb-packs.js';

export const TEMPLATES = [
  { id: 'tavern', label: tr('Landgasthof an der Straße'), hint: tr('Schankraum mit Theke und Kamin, Küche, Gästezimmer oben, Keller, Stall und Hof') },
  { id: 'harbour', label: tr('Hafenkneipe'), hint: tr('Kneipe und Lagerhaus am Kai, Stege mit Booten, Waren und ein Marktstand') },
  { id: 'market', label: tr('Marktplatz'), hint: tr('Stadtviertel als Kampfkarte: Platz mit Ständen und Brunnen, Kirche, begehbare Häuser und eine Dachebene für Verfolgungsjagden') },
  { id: 'castle', gen: { kind: 'castle', seed: 3, params: { size: 'M', plan: 'spur', site: 'hill', state: 'garrisoned', wealth: 0.7, time: 'day' } }, label: tr('Burg auf dem Hügel'), hint: tr('Ringmauer mit Rundtürmen und gebogener Flanke, Torhaus, Bergfried, Saalbau und Küche; Wehrgang, Keller und Verlies auf eigenen Stockwerken') },
  { id: 'tower', gen: { kind: 'tower', seed: 5, params: { type: 'wizard', shape: 'round', size: 'M', below: 'cellar', site: 'yard', state: 'intact' } }, label: tr('Zauberturm'), hint: tr('Runder Turm mit Treppentürmchen über mehrere Etagen bis zur Sternwarte auf dem Dach; Hof mit Steinkreis') },
  { id: 'boarding', label: tr('Entergefecht'), hint: tr('Zwei Schiffe Bord an Bord mit Planken und Enterhaken; Decks, Kajüten und Laderaum als Stockwerke') },
  { id: 'dungeon', label: tr('Kulttempel in der Tiefe'), hint: tr('Säulenhalle mit Bänken, Schlucht mit Brücke, Bibliothek, Kammern und Rundwege') },
  { id: 'crypt', label: tr('Katakombe'), hint: tr('Gänge voller Grabnischen, Grabkammern, Rundgräber, ein Einsturz und ein Lichtschacht') },
  { id: 'cave', label: tr('Höhle mit Goblinlager'), hint: tr('Große Halle mit Felsinsel und Terrassen, Tümpel, Kristallgrotte und Lager') },
  { id: 'ruin', label: tr('Tempelruine am Waldrand'), hint: tr('Säulenumgang, verfallene Cella mit Treppe in die Tiefe, umgestürzte Statue, Umfassungsmauer') },
  { id: 'camp', label: tr('Lager im Wald'), hint: tr('Abend auf der Lichtung: Zelte, Lagerfeuer, Wagen, Pferde, Bach und Felsen') },
  { id: 'village', label: tr('Dorf am Fluss'), hint: tr('Übersichtskarte: Straßendorf mit Kirche, Steinbrücke, Gewannfelder, Haine und Wald') },
  { id: 'city', label: tr('Stadt am Fluss'), hint: tr('Übersichtskarte (68 × 52): Stadtmauer mit Toren, Markt, Kirche, Burg an der Mauer, Vorstädte und Felder') },
  { id: 'fortress', label: tr('Burgstadt auf dem Sporn'), hint: tr('Übersichtskarte (75 × 48): Burg auf dem Felssporn über der Flussschleife, reiche Stadt mit Torhäusern, Brücke und Feldern') },
  { id: 'regarion', sketch: { load: () => import('./gen/region-regarion.js').then((m) => m.regarion), seed: 4711 }, label: tr('Regarion'), hint: tr('Bemalte Reisekarte des Kontinents: Stadtstaat Elfen Lande im Westen, Burg Borarim, Schlangensee, Zwergenstadt im Gebirge, Hafen Walgard, verschneiter Norden mit Drache') },
  { id: 'realm', gen: { kind: 'region', seed: 5, params: { scale: 'realm', style: 'colour', land: 'coast', climate: 'temperate', settlement: 'settled', wildness: 0.5 } }, label: tr('Reich an der Küste'), hint: tr('Reisekarte (180 Meilen, Sechseck = 6 Meilen): Gebirge, Flüsse, Städte, Straßen und Burgen – mit Reisewerkzeug') },
];

// Vorlage, die der Kartenbauer beim Öffnen einer neuen Karte übernimmt (Karte → Szene)
const pending = new Map();
export const takeTemplate = (mapId) => {
  const scene = pending.get(mapId);
  pending.delete(mapId);
  return scene || null;
};

/** Szene einer Vorlage laden – mit eigenen Kennungen und eigenem Zufallsstart. */
export async function loadTemplate(id) {
  // Vorlagen mit Beschriftungen (Räume, Orte) entstehen beim Laden aus ihrem Generator mit festem Startwert – gleiche
  // Karte wie im Vorschaubild, aber die Namen in der Sprache der Oberfläche
  const t = TEMPLATES.find((x) => x.id === id);
  if (t?.gen) return generateScene(t.gen.kind, t.gen.params, t.gen.seed);
  // fest beschriebene Karten (Nachbildungen): ebenfalls beim Laden gebaut, erfundene Namen in der Sprache der Oberfläche
  if (t?.sketch) return (await t.sketch.load())({ seed: t.sketch.seed, uid, lang }).scene;
  const res = await fetch(`/mb-templates/${id}.json`);
  if (!res.ok) throw new Error(tr('Vorlage nicht gefunden'));
  return prepare(await res.json());
}

/** Fremde Szene (Vorlage oder Datei) für diese Karte herrichten; wirft, wenn es keine Szene ist. */
export function prepare(raw) {
  const scene = cleanScene(raw, (t) => !!CATALOG[t]);
  if (!scene) throw new Error(tr('Das ist kein Bauplan des Kartenbauers.'));
  return freshIds(scene, uid);
}

/** Vorlage für eine neue Karte vormerken; der Kartenbauer holt sie beim Öffnen ab. */
export async function reserveTemplate(mapId, id) {
  // „ai:<Wunsch>“: der Kartenbauer lässt die Karte beim Öffnen vom Sprachmodell entwerfen
  if (id.startsWith('ai:')) wishes.set(mapId, id.slice(3));
  else if (id.startsWith('gen:')) {
    // Kennungen von Pack-Generatoren enthalten selbst einen Doppelpunkt („pack:<Pack>/<Generator>“): die Eckdaten
    // beginnen beim ersten „:{“
    const at = id.indexOf(':{', 4);
    pending.set(mapId, await generateScene(id.slice(4, at), JSON.parse(id.slice(at + 1))));
  }
  else pending.set(mapId, await loadTemplate(id));
}
// Rückweg aus dem Kartenbauer: eine Karte, die aus einer Szene heraus entsteht („+ Neue Karte anlegen …“ › im
// Kartenbauer bauen), führt oben links zurück in die Session bzw. ins Spiel statt zur Kartenseite. back: { route, label }
const returns = new Map();
export const setBuilderReturn = (mapId, back) => back?.route && returns.set(mapId, { route: String(back.route), label: String(back.label || '') });
export const builderReturn = (mapId) => returns.get(mapId) || null;
// Wunsch für eine Karte, die das Sprachmodell entwerfen soll (Karte → Beschreibung)
const wishes = new Map();
export const takeWish = (mapId) => {
  const w = wishes.get(mapId);
  wishes.delete(mapId);
  return w || null;
};

/**
 * Auswahl: leere Karte, eine Vorlage oder (mit eingerichtetem Sprachmodell) ein Entwurf der KI. Liefert '' (leer), die
 * Kennung der Vorlage, 'ai:<Wunsch>' oder null (abgebrochen). name: eben eingegebener Kartenname – Vorgabe für „Name der
 * Karte“ im Generator, damit Kartusche und Kartenname übereinstimmen.
 */
export function pickTemplate({ name = '' } = {}) {
  return new Promise((resolve) => {
    const card = (id, label, hint, img) =>
      h('button.mb-tpl', { type: 'button', onclick: () => dlg.close(`pick:${id}`) }, img ? h('img', { src: img, alt: '', loading: 'lazy' }) : h('div.mb-tpl-empty', id === 'ai' ? '✦' : id === 'generate' ? '⌂' : '+'), h('strong', label), h('span.small.muted', hint));
    const dlg = h(
      'dialog.modal.mb-tpl-dialog',
      h('h3', tr('Womit beginnen?')),
      h('div.mb-tpls', card('', tr('Leere Karte'), tr('Wiese, 28 × 16 Felder – alles selbst bauen')), ai.text ? card('ai', tr('Von der KI entwerfen lassen'), tr('Beschreibe, was die Karte zeigen soll – Räume, Einrichtung und Gelände entstehen als Entwurf zum Weiterbauen')) : null, card('generate', tr('Karte erzeugen'), tr('Reisekarte, Stadt, Dorf, Stadtviertel, Burg, Turm, Taverne, Schiff, Dungeon, Gruft, Höhle, Ruine oder Begegnung im Freien aus wenigen Eckdaten – nach Regeln echter Vorbilder'), null), TEMPLATES.map((t) => card(t.id, t.label, t.hint, `/mb-templates/${t.id}.webp`))),
      h('p.small.muted', tr('Eine Vorlage ist nur der Anfang: Umgebung, Räume und Einrichtung lassen sich danach frei ändern.')),
      h('div.row.end', h('button', { type: 'button', onclick: () => dlg.close('cancel') }, tr('Abbrechen'))),
    );
    dlg.addEventListener('close', async () => {
      const pick = dlg.returnValue.startsWith('pick:') ? dlg.returnValue.slice(5) : null;
      dlg.remove();
      if (pick === 'generate') {
        const g = await askGenerate(undefined, {}, { name });
        return resolve(g ? `gen:${g.kind}:${JSON.stringify(g.params)}` : null);
      }
      if (pick !== 'ai') return resolve(pick);
      const wish = await askWish();
      resolve(wish ? `ai:${wish}` : null);
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/**
 * Dialog „Karte erzeugen“: Kartenart (Reiter) und ihre Eckdaten (gen/index.js). kind/prev: zuletzt gewählte Art und
 * Werte je Art. opts.intro: eigener Einleitungstext (z.B. im Spiel, wo eine neue Karte entsteht statt den Inhalt zu
 * ersetzen); opts.name: Vorgabe für ein leeres Feld „Name der Karte“. Liefert { kind, params } oder null (abgebrochen).
 */
export async function askGenerate(kind = 'settlement', prev = {}, { intro = '', name = '' } = {}) {
  // Generatoren aus Asset-Packs (pack-gen.js) – auch außerhalb des Kartenbauers (Stegreif, neue Karte)
  await loadPacks();
  const values = {};
  for (const k of Object.keys(GENERATORS)) {
    values[k] = genParams(k, prev[k] || {});
    if (name && !values[k].name && GENERATORS[k].params.some((p) => p.key === 'name' && !p.hidden)) values[k].name = String(name).slice(0, 80);
  }
  let cur = GENERATORS[kind] ? kind : 'settlement';
  return new Promise((resolve) => {
    const body = h('div.mb-gen-params');
    const tabs = h('div.mb-choice.mb-gen-tabs');
    const paint = () => {
      [...tabs.children].forEach((b) => b.classList.toggle('active', b.dataset.k === cur));
      const g = GENERATORS[cur];
      const v = values[cur];
      const rows = [h('p.small.muted', g.hint())];
      for (const p of g.params) {
        if (p.hidden) continue;
        rows.push(h('label.small.muted', p.label()));
        if (p.type === 'choice' || p.type === 'multi') {
          const row = h('div.mb-choice');
          const mark = () => [...row.children].forEach((b) => b.classList.toggle('active', p.type === 'multi' ? v[p.key].includes(b.dataset.v) : b.dataset.v === String(v[p.key])));
          for (const [k, label] of p.options()) {
            row.append(h('button.small', { type: 'button', dataset: { v: String(k) }, onclick: () => {
              if (p.type === 'multi') v[p.key] = v[p.key].includes(k) ? v[p.key].filter((x) => x !== k) : [...v[p.key], k].slice(-3);
              else v[p.key] = k;
              mark();
            } }, label));
          }
          mark();
          rows.push(row);
        } else if (p.type === 'range') {
          const el = h('input', { type: 'range', min: p.min, max: p.max, step: p.step, value: v[p.key], ...(p.showValue ? { style: { flex: '1', minWidth: '0' } } : {}) });
          // Pack-Generatoren: Zahl neben dem Regler zeigen (ihre Beschriftung nennt den Bereich nicht)
          const out = p.showValue ? h('span.small', String(v[p.key])) : null;
          el.addEventListener('input', () => {
            v[p.key] = Number(el.value);
            if (out) out.textContent = el.value;
          });
          rows.push(out ? h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, el, out) : el);
        } else {
          const el = h('input', { type: 'text', value: v[p.key] || '' });
          el.addEventListener('input', () => (v[p.key] = el.value.trim()));
          rows.push(el);
        }
      }
      fill(body, ...rows);
    };
    for (const [k, g] of Object.entries(GENERATORS)) tabs.append(h('button.small', { type: 'button', dataset: { k }, onclick: () => ((cur = k), paint()) }, g.label()));
    const dlg = h(
      'dialog.modal.mb-settle-dialog',
      h(
        'form',
        { method: 'dialog' },
        h('h3', tr('Karte erzeugen')),
        h('p.small.muted', intro || tr('Die Karte entsteht nach Regeln echter Vorbilder und guter Spielkarten aus wenigen Eckdaten. Sie ersetzt den Inhalt dieser Karte (mit Strg+Z rückgängig) und lässt sich frei weiterbearbeiten; erneut erzeugen ergibt eine andere Variante.')),
        tabs,
        body,
        h('div.row.end', h('button', { type: 'button', onclick: () => dlg.close('cancel') }, tr('Abbrechen')), h('button.primary', { value: 'ok', type: 'submit' }, tr('Erzeugen'))),
      ),
    );
    paint();
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok' ? { kind: cur, params: values[cur] } : null);
      dlg.remove();
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/** Szene mit einem Generator erzeugen (für neue Karten); die einzurichtenden Räume hängen als _furnish daran. */
export async function generateScene(kind, params, seed = Math.floor(Math.random() * 1e9)) {
  const g = GENERATORS[kind];
  if (!g) throw new Error(tr('Unbekannte Kartenart'));
  const mod = await g.load();
  const B = biomeOf({ biome: params.biome || 'meadow' });
  const size = (t) => {
    const sp = sprite({ t, v: 0, s: 1, rot: 0 }, B, 1);
    return sp ? [sp.w, sp.h] : [60, 60];
  };
  const made = await mod.generate(genParams(kind, params), { seed, uid, mod: MODULES, size, known: (t) => !!CATALOG[t] });
  const scene = made.scene;
  if (made.rooms?.length) scene._furnish = made.rooms;
  // Tageszeit merken (geprüfter Wert): beim Übernehmen stellt der Kartenbauer danach die Grundhelligkeit ein
  const time = genParams(kind, params).time;
  if (['day', 'evening', 'night'].includes(time)) scene.time = time;
  // Hinweise der Prüfung eines Pack-Generators (ausgelassene unbekannte Teile …)
  if (made.warnings?.length) toast(made.warnings.join(' '), 6000);
  return scene;
}

/** Fragt, was die KI bauen soll. Liefert die Beschreibung oder null. */
export const askWish = () => prompt2(tr('Was soll die Karte zeigen? (z. B. „Wachturm an einer Furt, daneben ein Lager“)'), '', { ok: tr('Entwerfen') });

/** Szene als Datei herunterladen. */
export function downloadScene(scene, name) {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(scene)], { type: 'application/json' })), download: `${(name || 'karte').replace(/[\\/:*?"<>|]+/g, '_')}.karte.json` });
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
}

/** Szene aus einer Datei wählen und herrichten; liefert die Szene oder null (abgebrochen). Wirft bei falscher Datei. */
export function uploadScene() {
  return new Promise((resolve, reject) => {
    const input = h('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return resolve(null);
      try {
        resolve(prepare(JSON.parse(await file.text())));
      } catch (err) {
        reject(err instanceof SyntaxError ? new Error(tr('Das ist kein Bauplan des Kartenbauers.')) : err);
      }
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
