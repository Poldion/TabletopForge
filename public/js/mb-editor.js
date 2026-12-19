// Kartenbauer: Editor. Gelände malen, Räume aufziehen, Wände/Türen/Fenster setzen, Gegenstände platzieren und
// Flächen automatisch mit Bäumen, Büschen oder Felsen füllen. Die Szene liegt als eigene Datei je Karte auf dem
// Server; „Karte übernehmen“ backt daraus das Kartenbild, das Spieltisch und Spieler-Display wie jede Karte zeigen.
import { h, fill, api, toast, uid, uploadFiles, debounce, prompt2, confirm2 } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { CELL, newScene, thin, roomAt, inRoom, buildingOutline, autoMapKind, nearestWall, wallSegments, roomZones, isTimberWall, roomThick, wallThick, hasThick, massPolys, openingDepth, inMass, scatter, scatterHouses, cutStreets, inRects, UPPER_LISTS, LOWER_LISTS, ringAround, ringOutsides, shapeBox, wallArc, bendFor, wallEndDir, wallPoints, wallLine, wallDist, moatStrokes, hashStr, inPoly, fieldDir, moveShape, simplify, autoLight, blockWalls, roomBox, roomMid, roomShape, roomRoofed, hullGeom, hullDims, hullAnchor, hullPlace, hullOutRot, polyDist, edgeNearest, edgeAt, SHIP_TYPES, HULL_BOWS, HULL_STERNS, endTowerR } from './mb-geom.js';
import { BIOMES, CATALOG, CATEGORIES, biomeOf, previewUrl, variantsOf, sprite, moduleOpenings, MODULES } from './mb-assets.js';
import { SceneRenderer, sceneSize, FLOORS, floorSwatch } from './mb-render.js';
import { tableCells } from '/shared/calibration.js';
import { sealDoor, zoneAt, drawLabel, labelAt, labelBox } from './doors.js';
import { loadBannerFont, bannerFontReady } from './gen/region-font.js';
import { takeTemplate, takeWish, askWish, askGenerate, generateScene, downloadScene, uploadScene, builderReturn } from './mb-templates.js';
import { genAlias } from './gen/index.js';
import { mastV, mastInfo } from './gen/ship-dims.js';
import { planToScene, themeFromPlan } from './mb-plan.js';
// Umgebungen, in denen der Siedlungsgenerator baut (oberirdisch)
const PLAN_BIOMES_SETTLE = ['meadow', 'shire', 'desert', 'tundra', 'swamp', 'magic'];
import { ai } from './ai.js';
import { floorLabel } from './floors.js';
import { THEMES, PLACE, furnish } from './mb-themes.js';
import { regionPlayData, regionOps, placeFromObject } from './region-play.js';
import { placeControls } from './places-ui.js';
import { infoTip, keyForOverlay } from './topbar.js';
import { loadPacks, ensurePieces, isPackPiece, missingIn } from './mb-packs.js';
import { ownPieceDialog } from './packs-ui.js';

const HALF = CELL / 2;
const snap = (v) => Math.round(v / HALF) * HALF;
const TERRAIN = {
  water: { label: tr('Wasser'), color: '44,140,144', r: 60, key: 'water' },
  path: { label: tr('Weg'), color: '197,169,103', r: 18, key: 'paths' },
  road: { label: tr('Straße'), color: '200,190,160', r: 28, key: 'roads' },
  dirt: { label: tr('Erde'), color: '150,118,78', r: 50, key: 'dirt' },
  ground: { label: tr('Untergrund'), color: '120,120,100', r: 130, key: 'grounds' },
  high: { label: tr('Erhöhung'), color: '182,184,147', r: 70, key: 'high' },
  cave: { label: tr('Höhle'), color: '133,122,98', r: 80, key: 'cave' },
  field: { label: tr('Feld'), color: '205,182,104', r: 12, key: 'fields', lasso: true },
};
/** Feldarten (siehe drawFields in mb-render.js) und Feldränder. */
const CROP_LABEL = { mixed: tr('Gewann (gemischt)'), grain: tr('Getreide'), plowed: tr('Gepflügt'), meadow: tr('Wiese'), fallow: tr('Brache'), beds: tr('Beete'), vineyard: tr('Weinberg') };
const BORDER_LABEL = { none: tr('Kein Rand'), hedge: tr('Hecke'), stone: tr('Feldsteinmauer'), fence: tr('Zaun') };
/** Maßstab: auf Übersichtskarten sind Bäume, Büsche und Felsen entsprechend kleiner. */
const SCALES = { battle: 1, overview: 0.32 };
const FLOOR_LABEL = { wood: tr('Dielen'), woodDark: tr('Dielen dunkel'), woodLight: tr('Dielen hell'), stone: tr('Steinplatten'), cobble: tr('Kopfstein'), earth: tr('Erde') };
const THEME_LABEL = { tavern: tr('Schankraum'), kitchen: tr('Küche'), bedroom: tr('Schlafkammer'), storage: tr('Lagerraum'), smithy: tr('Schmiede'), library: tr('Bibliothek'), chapel: tr('Kapelle'), barracks: tr('Wachstube'), crypt: tr('Gruft'), cell: tr('Kerkerzelle') };
/** Schiffsarten, Bug- und Heckformen (SHIP_TYPES, HULL_BOWS, HULL_STERNS in mb-geom.js). */
const SHIP_LABEL = { boat: tr('Ruderboot'), barge: tr('Flusskahn'), longship: tr('Langschiff'), cog: tr('Kogge'), caravel: tr('Karavelle'), carrack: tr('Karacke'), galleon: tr('Galeone'), galley: tr('Galeere'), airship: tr('Luftschiff') };
const BOW_LABEL = { pointed: tr('Spitz (Doppelender)'), cog: tr('Gerader Steven (Kogge)'), fine: tr('Schlank (Karavelle)'), bluff: tr('Völlig (Karacke)'), galleon: tr('Galeone'), full: tr('Stumpf (Linienschiff)'), ram: tr('Mit Sporn (Galeere)'), pram: tr('Eckig (Prahm)'), barge: tr('Flusskahn'), airship: tr('Luftschiff'), boat: tr('Boot') };
const STERN_LABEL = { pointed: tr('Spitz (Doppelender)'), post: tr('Achtersteven (Kogge)'), transom: tr('Spiegel (Karavelle)'), round: tr('Rund (Karacke)'), galleon: tr('Galeone'), full: tr('Breit (Linienschiff)'), galley: tr('Galeere'), pram: tr('Eckig (Prahm)'), barge: tr('Flusskahn'), airship: tr('Luftschiff'), boat: tr('Boot') };
/** Bodenarten des Pinsels „Untergrund“. */
const GROUND_LABEL = { forest: tr('Waldboden'), gravel: tr('Geröll'), ruin: tr('Ruinenboden'), mud: tr('Morast'), leaves: tr('Laub'), ash: tr('Asche'), snow: tr('Schnee'), gloom: tr('Düster') };
const FILL_LABEL = { trees: tr('Bäume'), bushes: tr('Büsche'), rocks: tr('Felsen'), mixed: tr('Gemischt'), swamp: tr('Sumpf'), ruins: tr('Ruine'), deadwood: tr('Totholz'), graves: tr('Gräber'), houses: tr('Häuser') };
// Füllarten der Regional- und Reisekarte (gen/assets-region.js): nur dort angeboten
const REGION_FILL_LABEL = { rgForest: tr('Laubwald'), rgPinewood: tr('Nadelwald'), rgSwampland: tr('Sumpfland'), rgDesert: tr('Wüste'), rgTundraland: tr('Tundra'), rgRange: tr('Gebirgszug'), rgHills: tr('Hügelland') };
const TOOLS = [
  ['select', 'cursor', tr('Auswählen')],
  ['terrain', 'pen', tr('Gelände')],
  ['room', 'rect', tr('Raum')],
  ['floor', 'grid', tr('Boden')],
  ['wall', 'ruler', tr('Wand')],
  ['opening', 'home', tr('Tür/Fenster')],
  ['object', 'token', tr('Gegenstand')],
  ['fill', 'cloud', tr('Füllen')],
  ['label', 'edit', tr('Text')],
];

/** @param {{ sync: import('./sync.js').Sync, cid: string, go: (route: string) => void, play: (o: object) => void }} ctx */
export function createBuilderView({ sync, cid, go, play }) {
  const S = () => sync.state;

  /**
   * opts.auto(ok): ohne Anzeige arbeiten (Stegreif › Karte erzeugen beim Spielen) – die vorgemerkte Vorlage übernehmen,
   * einrichten, gleich das Kartenbild übernehmen und danach auto(true|false) melden. Das Element wird dabei nie
   * eingehängt; Tasten und Neuzeichnen greifen nur bei eingehängtem Element.
   */
  return (mapId, opts = {}) => {
    const el = h('div.mb');
    if (opts.auto && (!mapId || !S().maps[mapId])) {
      setTimeout(() => opts.auto(false));
      return { el, refresh() {} };
    }
    if (!mapId || !S().maps[mapId]) {
      setTimeout(() => go('maps'));
      return { el, refresh() {} };
    }
    let floor = 0; // 0 Erdgeschoss, 1 = erstes Obergeschoss, 2 = zweites …, −1 = erstes Untergeschoss, −2 …
    const MAX_UP = 4; // so viele Obergeschosse höchstens
    const MAX_DOWN = 3; // und so viele Untergeschosse
    const url = `/api/campaigns/${cid}/scenes/${mapId}`;
    const renderer = new SceneRenderer();
    const upRenderers = []; // je Obergeschoss einer: zeichnet es über das Bild des Stockwerks darunter
    const lowRenderers = []; // je Untergeschoss einer: Räume und Gänge im Fels
    let root = null; // die ganze Szene, wie sie gespeichert wird (Erdgeschoss, darin uppers und lowers)
    let scene = null; // das Stockwerk, an dem gerade gebaut wird: root oder ein Eintrag aus root.uppers / root.lowers
    let tool = 'select';
    let sel = null; // { type: 'object'|'room'|'wall'|'opening'|'fill', id }
    let drag = null;
    let chain = null; // angefangener Mauerzug: { start, last }
    let multi = []; // Mehrfachauswahl: [{ type, id }] (ab zwei Elementen; sonst gilt sel)
    let hover = null; // Mausposition in Kartenkoordinaten
    let noSnap = false; // Alt gedrückt: Burgteile rasten nicht ein
    let baked = true; // entspricht das Kartenbild dem Stand der Szene?
    let edited = false; // in dieser Sitzung im Kartenbauer etwas geändert (nicht nur geöffnet)?
    const opt = { terrain: 'water', r: TERRAIN.water.r, erase: false, lvl: 1, room: 'rect', open: false, ruin: false, timber: false, rail: false, shipType: 'caravel', shipSize: 'M', search: '', floor: 'wood', wall: 'wood', wallShape: 'straight', crop: 'mixed', fieldBorder: 'none', opening: 'door', obj: 'tableRound', rot: 0, vary: true, rotMode: 'off', flipRand: false, fill: 'trees', density: 1, fillShape: 'ellipse', labelSize: 'm', labelKind: 'place', thickRoom: 0, thickWall: 0 };
    // Setz-Optionen des Gegenstand-Werkzeugs: je Gerät gemerkt
    const PLACE = 'mb:place';
    try {
      const p = JSON.parse(localStorage.getItem(PLACE) || '{}');
      if (typeof p.vary === 'boolean') opt.vary = p.vary;
      if (['off', 'slight', 'quarter', 'free'].includes(p.rotMode)) opt.rotMode = p.rotMode;
      if (typeof p.flipRand === 'boolean') opt.flipRand = p.flipRand;
    } catch {
      /* ohne Speicher gelten die Vorgaben */
    }
    const savePlace = () => {
      try {
        localStorage.setItem(PLACE, JSON.stringify({ vary: opt.vary, rotMode: opt.rotMode, flipRand: opt.flipRand }));
      } catch {
        /* dann eben nicht */
      }
    };
    const view = { k: 0.4, tx: 0, ty: 0 };
    const history = [];
    let hIndex = -1;

    // --- Aufbau ---------------------------------------------------------------------------------------------------
    const canvas = h('canvas.mb-canvas');
    const stage = h('div.mb-stage', canvas);
    const side = h('div.mb-side');
    const toolbar = h('div.mb-tools');
    // Statuszeile darf die Knöpfe nicht in die nächste Zeile drängen
    // (180 px: „Kartenbild übernommen“ und „Kartenbild wird erzeugt …“ passen ganz hinein)
    const status = h('span.small.muted.mb-status', { style: { width: '180px', flex: 'none', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } });
    const name = h('input', { value: S().maps[mapId].name, style: { width: '120px' }, title: tr('Name der Karte') });
    name.addEventListener('change', () => name.value.trim() && sync.set(['maps', mapId, 'name'], name.value.trim()));
    const cols = h('input', { type: 'number', min: 6, max: 80, style: { width: '62px' }, title: tr('Breite in Feldern') });
    const rows = h('input', { type: 'number', min: 6, max: 80, style: { width: '62px' }, title: tr('Höhe in Feldern') });
    const biome = h('select', { title: tr('Umgebung') }, Object.entries(BIOMES).filter(([, b]) => !b.hidden).map(([k, b]) => h('option', { value: k }, b.label)));
    const scale = h('select', { title: tr('Maßstab: Auf Übersichtskarten (Dorf, Stadt, Burg, Landstrich) werden Bäume, Büsche und Felsen klein gesetzt – passend zu Häusern mit Dach, Türmen und Mauern aus dem Katalog „Gebäude“.') }, h('option', { value: 'battle' }, tr('Kampfkarte')), h('option', { value: 'overview' }, tr('Übersichtskarte')));
    scale.addEventListener('change', () => {
      scene.scale = scale.value === 'overview' ? 'overview' : undefined;
      if (scene.scale && !['building', 'fortress'].includes(CATALOG[opt.obj].cat)) opt.obj = 'houseTile';
      commit();
      renderSide();
    });
    const zoomOf = () => SCALES[scene?.scale] || 1;
    // Kleinkram (Marktstand, Karren, Brunnen …) ist in Spielfeldgröße gezeichnet: auf Übersichtskarten schrumpft er
    // auf den Kartenmaßstab – Gebäude und Burgteile sind schon für die Übersicht gemacht
    const smallThing = (t) => !!scene?.scale && !['building', 'fortress'].includes(CATALOG[t]?.cat);
    // Stockwerk-Schalter: liegt über der Zeichenfläche, damit die Kopfzeile nicht überläuft
    const floorBar = h('div.mb-floors');
    stage.append(floorBar);
    const floorName = (f) => floorLabel(f, root?.uppers?.length || 0, root?.lowers?.length || 0, tr);
    function renderFloors() {
      const nUp = root?.uppers?.length || 0;
      const nDown = root?.lowers?.length || 0;
      const tip = (f) =>
        f < 0
          ? tr('Untergeschoss: Keller, Gruft oder Gänge unter dem Gebäude – Räume im Fels, dazu Höhlenboden mit dem Gelände-Pinsel. Im Spiel blendest du es ein, wenn die Gruppe hinabsteigt.')
          : tr('Stockwerk: In einem Obergeschoss baust du Räume über dem Stockwerk darunter (Turmzimmer, Empore, Dachboden). Was darunter liegt, scheint abgedunkelt durch. Im Spiel zeigt die Karte das Erdgeschoss; die Obergeschosse blendest du dort ein, wenn die Gruppe hinaufgeht.');
      const list = Array.from({ length: nDown + nUp + 1 }, (_, i) => i - nDown);
      fill(floorBar, [
        nDown < MAX_DOWN ? h('button.small', { type: 'button', title: nDown ? tr('Ein weiteres Stockwerk darunter anlegen') : tr('Untergeschoss anlegen: Keller und Gänge unter dem Erdgeschoss bauen'), onclick: () => setFloor(-nDown - 1) }, nDown ? '+' : `+ ${tr('Untergeschoss')}`) : null,
        ...list.map((f) => h('button.small', { type: 'button', class: f === floor ? 'active' : '', title: tip(f), onclick: () => setFloor(f) }, floorName(f))),
        nUp < MAX_UP ? h('button.small', { type: 'button', title: nUp ? tr('Ein weiteres Stockwerk darüber anlegen') : tr('Obergeschoss anlegen: Räume über dem Erdgeschoss bauen'), onclick: () => setFloor(nUp + 1) }, nUp ? '+' : `+ ${tr('Obergeschoss')}`) : null,
      ]);
    }
    // Anbauen: Links und oben wandert der ganze Inhalt mit, damit nichts neu gesetzt werden muss
    const grow = h('select', { title: tr('Karte an einer Seite um fünf Felder erweitern – der Inhalt bleibt, wo er ist') }, h('option', { value: '' }, tr('Anbauen …')), h('option', { value: 'l' }, tr('links')), h('option', { value: 't' }, tr('oben')), h('option', { value: 'r' }, tr('rechts')), h('option', { value: 'b' }, tr('unten')));
    grow.addEventListener('change', () => {
      const side = grow.value;
      grow.value = '';
      const wide = side === 'l' || side === 'r';
      const c = scene.cols + (wide ? 5 : 0);
      const r = scene.rows + (wide ? 0 : 5);
      if (c > 80 || r > 80 || c * r > 3600) return toast(tr('Die Karte darf höchstens 3600 Felder groß sein.'));
      scene.cols = c;
      scene.rows = r;
      if (side === 'l') shiftScene(5 * CELL, 0);
      if (side === 't') shiftScene(0, 5 * CELL);
      syncTop();
      commit();
      fit();
    });
    const undoBtn = h('button.small', { title: tr('Rückgängig (Strg+Z)'), onclick: () => undo(-1) }, icon('rotateLeft'));
    const redoBtn = h('button.small', { title: tr('Wiederholen (Strg+Y)'), onclick: () => undo(1) }, icon('rotateRight'));
    const alive = h('input', { type: 'checkbox' });
    alive.addEventListener('change', () => {
      scene.still = alive.checked ? undefined : true;
      commit();
      // dasselbe Feld wie in den Karteneinstellungen (map-settings.js): ausschalten wirkt auf den Anzeigen sofort,
      // einschalten, sobald die Bewegung beim Übernehmen berechnet ist
      sync.set(['maps', mapId, 'still'], !alive.checked);
    });
    // Tischrahmen: zeigt am Mauszeiger, wie viel der Karte der Spieltisch auf einmal zeigt (ein Feld = ein Zoll)
    let showTv = false;
    const tvBox = h('input', { type: 'checkbox' });
    tvBox.addEventListener('change', () => ((showTv = tvBox.checked), draw()));
    const bakeBtn = h('button.primary', { onclick: () => bake() }, icon('check'), tr(' Karte übernehmen'));
    const backTo = builderReturn(mapId);
    el.append(
      h(
        'div.mb-top',
        // Aus einer Szene heraus entstanden: zurück in die Session bzw. ins Spiel (mb-templates.js setBuilderReturn)
        backTo ? h('button.small', { onclick: () => leave(backTo.route), title: backTo.label }, icon('chevronLeft'), ` ${backTo.label}`) : h('button.small', { onclick: () => leave(`maps/${mapId}`) }, icon('chevronLeft'), tr(' Karten')),
        name,
        h('span.chip', cols, '×', rows, tr('Felder')),
        grow,
        biome,
        scale,
        undoBtn,
        redoBtn,
        h('button.small', { title: tr('Ganze Karte zeigen'), onclick: () => (fit(), draw()) }, icon('maximize')),
        h('label.inline.small', { title: tr('Auf starken Anzeigen wiegen sich die Bäume, das Wasser bewegt sich und Vögel ziehen vorbei. Schwache Geräte zeigen die Karte unbewegt.') }, alive, tr('Belebt')),
        // (i): Erklärung zum Antippen (am Tablet gibt es kein Überfahren mit der Maus)
        infoTip(tr('Auf starken Anzeigen wiegen sich die Bäume, das Wasser bewegt sich und Vögel ziehen vorbei. Schwache Geräte zeigen die Karte unbewegt.'), { label: tr('Belebt') }),
        h('label.inline.small', { title: tr('Zeigt am Mauszeiger einen Rahmen in der Größe des Spieltischs – so siehst du, was auf einmal aufs Bild passt. Auf Übersichtskarten zeigt der Tisch je nach Vergrößerung mehr.') }, tvBox, tr('Tisch')),
        infoTip(tr('Zeigt am Mauszeiger einen Rahmen in der Größe des Spieltischs – so siehst du, was auf einmal aufs Bild passt. Auf Übersichtskarten zeigt der Tisch je nach Vergrößerung mehr.'), { label: tr('Tisch') }),
        h('span.grow'),
        status,
        h('button.small', { title: tr('Karte übernehmen und im Spiel öffnen'), onclick: async () => (await bake()) && play({ mapId }) }, icon('play'), tr(' Spielen')),
        bakeBtn,
      ),
      h('div.mb-body', toolbar, stage, side),
    );
    for (const [id, ic, label] of TOOLS) {
      toolbar.append(h('button', { dataset: { tool: id }, title: label, onclick: () => setTool(id) }, icon(ic), h('span', label)));
    }

    // --- Szene, Verlauf, Speichern ---------------------------------------------------------------------------------
    let saving = null; // laufendes Speichern (darauf wartet das Neuladen nach einer Änderung von außen)
    const save = debounce(async () => {
      try {
        await (saving = api('PUT', url, root));
        status.textContent = baked ? tr('Gespeichert') : tr('Gespeichert · Kartenbild noch nicht übernommen');
      } catch (err) {
        status.textContent = tr('Speichern fehlgeschlagen: {message}', { message: err.message });
      }
    }, 900);
    /** Änderung abschließen: in den Verlauf, speichern, neu zeichnen. */
    function commit() {
      history.splice(hIndex + 1);
      history.push(JSON.stringify(root));
      if (history.length > 60) history.shift();
      hIndex = history.length - 1;
      touched();
    }
    function touched() {
      baked = false;
      edited = true;
      // gespeichert merkt sich der Bauplan, dass das Kartenbild noch nicht dazu passt (auch für die MCP-Schnittstelle)
      root.unbaked = true;
      status.textContent = tr('Wird gespeichert …');
      save();
      undoBtn.disabled = hIndex <= 0;
      redoBtn.disabled = hIndex >= history.length - 1;
      recompose();
    }
    function undo(dir) {
      if (hIndex + dir < 0 || hIndex + dir >= history.length) return;
      hIndex += dir;
      root = JSON.parse(history[hIndex]);
      link();
      chain = null; // ein angefangener Mauerzug hinge sonst an einem Punkt, den es nicht mehr gibt
      multi = multi.filter((g) => find(g));
      if (multi.length < 2) multi = [];
      if (sel && !find(sel)) sel = null;
      syncTop();
      renderSide();
      touched();
    }
    const listOf = (type) => ({ object: scene.objects, room: scene.rooms, wall: scene.walls, opening: scene.openings, fill: scene.fills, label: scene.labels, field: scene.fields })[type];
    const find = (s) => (s ? listOf(s.type).find((x) => x.id === s.id) : null);
    /**
     * Nach dem Laden oder Zurückholen der Szene: Listen ergänzen und die weiteren Stockwerke anbinden. Größe, Umgebung
     * und Maßstab gehören dem Erdgeschoss – die anderen Stockwerke lesen sie von dort (nicht mitgespeichert). Ein
     * Untergeschoss liegt immer im Fels (Umgebung „Dungeon“, Kampfmaßstab, unbewegt).
     */
    function link() {
      for (const k of ['water', 'paths', 'roads', 'dirt', 'grounds', 'high', 'cave', 'fields', 'rooms', 'walls', 'openings', 'objects', 'fills', 'labels']) root[k] ||= [];
      // Teile ausgeschalteter oder entfernter Asset-Packs: Platzhalter statt Fehler (mb-packs.js)
      ensurePieces(root);
      // ein einzelnes „upper“ aus einem früheren Stand zählt als erstes Obergeschoss
      if (root.upper && typeof root.upper === 'object') root.uppers = [root.upper, ...(Array.isArray(root.uppers) ? root.uppers : [])];
      delete root.upper;
      for (const [key, max] of [['uppers', MAX_UP], ['lowers', MAX_DOWN]]) {
        if (!Array.isArray(root[key]) || !root[key].length) delete root[key];
        else root[key] = root[key].slice(0, max).map((u) => (u && typeof u === 'object' ? u : {}));
      }
      const fixed = (st, k, value) => Object.defineProperty(st, k, { value, enumerable: false, configurable: true });
      const fromRoot = (st, k, get = () => root[k]) => Object.defineProperty(st, k, { get, set: (v) => (root[k] = v), enumerable: false, configurable: true });
      for (const up of root.uppers || []) {
        for (const k of UPPER_LISTS) up[k] = Array.isArray(up[k]) ? up[k] : [];
        for (const k of ['cols', 'rows', 'biome', 'seed', 'scale', 'still']) fromRoot(up, k);
        fixed(up, 'fills', []);
        fixed(up, 'fields', []);
      }
      (root.lowers || []).forEach((low, i) => {
        for (const k of LOWER_LISTS) low[k] = Array.isArray(low[k]) ? low[k] : [];
        for (const k of ['cols', 'rows']) fromRoot(low, k);
        // unter dem Deck eines Schiffs liegt dunkles Wasser statt Fels
        fromRoot(low, 'biome', () => ((low.rooms || []).some((r) => r.k === 'hull') ? 'hold' : 'dungeon'));
        fromRoot(low, 'scale', () => undefined);
        fromRoot(low, 'still', () => true);
        fromRoot(low, 'seed', () => ((root.seed | 0) + 7919 * (i + 1)) | 0);
        for (const k of ['fills', 'water', 'paths', 'roads', 'dirt', 'grounds', 'high', 'fields']) fixed(low, k, []);
      });
      floor = Math.max(-(root.lowers?.length || 0), Math.min(root.uppers?.length || 0, floor));
      scene = floor > 0 ? root.uppers[floor - 1] : floor < 0 ? root.lowers[-floor - 1] : root;
      renderFloors();
      for (const b of toolbar.children) b.disabled = (floor > 0 && b.dataset.tool === 'terrain') || (floor !== 0 && b.dataset.tool === 'fill');
    }
    const emptyFloor = (u, lists) => !lists.some((k) => u[k].length);
    /**
     * Stockwerk wechseln. Ein neues Stockwerk entsteht beim ersten Betreten (f = eins über dem obersten bzw. eins unter
     * dem untersten); leere Stockwerke am äußeren Ende verschwinden wieder, sobald man sie verlässt.
     */
    function setFloor(f) {
      if (!root) return;
      root.uppers ||= [];
      root.lowers ||= [];
      if (f === root.uppers.length + 1 && f <= MAX_UP) root.uppers.push(Object.fromEntries(UPPER_LISTS.map((k) => [k, []])));
      if (f === -root.lowers.length - 1 && -f <= MAX_DOWN) root.lowers.push(Object.fromEntries(LOWER_LISTS.map((k) => [k, []])));
      floor = Math.max(-root.lowers.length, Math.min(root.uppers.length, f));
      while (root.uppers.length > Math.max(floor, 0) && emptyFloor(root.uppers[root.uppers.length - 1], UPPER_LISTS)) root.uppers.pop();
      while (root.lowers.length > Math.max(-floor, 0) && emptyFloor(root.lowers[root.lowers.length - 1], LOWER_LISTS)) root.lowers.pop();
      link();
      sel = null;
      multi = [];
      chain = null;
      // im Untergeschoss malt der Gelände-Pinsel nur Höhlenboden
      if (floor < 0) (opt.terrain = 'cave'), (opt.r = TERRAIN.cave.r), (opt.erase = false);
      if ((floor > 0 && tool === 'terrain') || (floor !== 0 && tool === 'fill')) setTool('select');
      renderSide();
      recompose();
    }
    /** Renderer des Untergeschosses i (1 = erstes); entsteht beim ersten Gebrauch. */
    function lowR(i) {
      if (!lowRenderers[i - 1]) {
        lowRenderers[i - 1] = new SceneRenderer();
        lowRenderers[i - 1].onLoad = onSprites;
      }
      return lowRenderers[i - 1];
    }
    /** Der Renderer des Stockwerks, an dem gebaut wird. */
    const viewR = () => (floor > 0 ? upR(floor) : floor < 0 ? lowR(-floor) : renderer);
    /** Renderer des Obergeschosses i (1 = erstes); entsteht beim ersten Gebrauch. */
    function upR(i) {
      if (!upRenderers[i - 1]) {
        upRenderers[i - 1] = new SceneRenderer();
        upRenderers[i - 1].onLoad = onSprites;
      }
      return upRenderers[i - 1];
    }
    /**
     * Was unter dem Obergeschoss i liegt: das Bild des Stockwerks darunter und die Fläche aller Räume darunter (wird
     * abgedunkelt – je tiefer, desto dunkler, weil jedes Stockwerk noch einmal abdunkelt).
     */
    function underOf(i) {
      const dim = new Path2D();
      for (const sc of [root, ...root.uppers.slice(0, i - 1)]) {
        for (const r of sc.rooms) {
          if (r.k === 'circle') (dim.moveTo(r.cx + r.r + 8, r.cy), dim.arc(r.cx, r.cy, r.r + 8, 0, 7));
          else if (r.k === 'hull') hullGeom(r).poly.forEach(([x, y], k) => (k ? dim.lineTo(x, y) : dim.moveTo(x, y)));
          else dim.rect(r.x - 8, r.y - 8, r.w + 16, r.h + 16);
        }
        // massives Mauerwerk darunter liegt ebenso tiefer
        for (const q of massPolys(sc.rooms, sc.walls, [])) q.pts.forEach(([x, y], k) => (k ? dim.lineTo(x, y) : dim.moveTo(x, y)));
      }
      return { img: i > 1 ? upR(i - 1).out : renderer.out, dim };
    }
    function syncTop() {
      // die Kopfzeile zeigt immer die Werte der Karte (des Erdgeschosses), auch wenn an einem anderen Stockwerk gebaut wird
      cols.value = root.cols;
      rows.value = root.rows;
      biome.value = root.biome;
      alive.checked = !root.still;
      scale.value = root.scale || 'battle';
      // Reisekarten haben eigenen Maßstab und eigene Farbwelt (Farbe/Pergament) – die Auswahl dafür passt nicht
      scale.hidden = biome.hidden = root.scale === 'region';
    }
    /** Verschiebt den gesamten Inhalt der Karte. */
    function shiftScene(dx, dy) {
      for (const key of ['water', 'paths', 'roads', 'dirt', 'grounds', 'high', 'cave', 'fields']) for (const st of root[key] || []) if (st.pts) st.pts = st.pts.map(([x, y]) => [x + dx, y + dy]);
      for (const low of root.lowers || []) for (const st of low.cave) if (st.pts) st.pts = st.pts.map(([x, y]) => [x + dx, y + dy]);
      for (const sc of [root, ...(root.uppers || []), ...(root.lowers || [])]) {
        for (const r of sc.rooms) {
          if (r.k === 'circle') Object.assign(r, { cx: r.cx + dx, cy: r.cy + dy });
          else Object.assign(r, { x: r.x + dx, y: r.y + dy });
        }
        for (const w of sc.walls) Object.assign(w, { x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy });
        for (const o of [...sc.openings, ...sc.objects, ...(sc.labels || [])]) Object.assign(o, { x: o.x + dx, y: o.y + dy });
      }
      for (const f of root.fills) {
        const sh = f.shape;
        moveShape(sh, dx, dy);
      }
    }
    const resize = () => {
      let c = Math.max(6, Math.min(80, parseInt(cols.value, 10) || scene.cols));
      let r = Math.max(6, Math.min(80, parseInt(rows.value, 10) || scene.rows));
      // Zusammen höchstens 3600 Felder (etwa 17 Megapixel) – mehr überfordert Browser und Anzeigen
      if (c * r > 3600) {
        if (c !== scene.cols) c = Math.floor(3600 / r);
        else r = Math.floor(3600 / c);
        toast(tr('Die Karte darf höchstens 3600 Felder groß sein.'));
      }
      cols.value = c;
      rows.value = r;
      if (c === scene.cols && r === scene.rows) return;
      scene.cols = c;
      scene.rows = r;
      commit();
      fit();
    };
    cols.addEventListener('change', resize);
    rows.addEventListener('change', resize);
    biome.addEventListener('change', () => {
      scene.biome = biome.value;
      commit();
      renderSide();
    });

    // --- Zeichnen ---------------------------------------------------------------------------------------------------
    let composed = false;
    // Auf sehr großen Karten mit vielen Gegenständen dauert das Zusammensetzen spürbar: dann wird beim Ziehen nur
    // ein Geisterbild bewegt und erst beim Loslassen neu zusammengesetzt
    let slow = false;
    let ghost = null;
    let lowKey = null; // Stand der Stockwerke unter dem, an dem gebaut wird (deren Bilder liegen fertig bereit)
    /** Kartenbild des Stockwerks, an dem gebaut wird. */
    function composeView(o = {}) {
      if (!floor) {
        lowKey = null;
        return renderer.compose(root, o);
      }
      // Untergeschoss: für sich im Fels, nichts scheint durch
      if (floor < 0) return lowR(-floor).compose(scene, o);
      // Die Stockwerke darunter nur neu zusammensetzen, wenn sich dort etwas geändert hat (z. B. durch Rückgängig)
      const key = JSON.stringify(root, (k, v) => (k === 'uppers' ? v.slice(0, floor - 1) : v));
      if (key !== lowKey) {
        renderer.compose(root);
        for (let i = 1; i < floor; i++) upR(i).compose(root.uppers[i - 1], { under: underOf(i) });
        lowKey = key;
      }
      return upR(floor).compose(root.uppers[floor - 1], { ...o, under: underOf(floor) });
    }
    function recompose(hide) {
      if (!scene) return;
      const t0 = performance.now();
      composeView({ hide });
      slow = performance.now() - t0 > 90;
      composed = true;
      draw();
    }
    function onSprites() {
      lowKey = null;
      if (el.isConnected) recompose();
    }
    renderer.onLoad = onSprites;
    let raf = 0;
    function draw() {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        paint();
      });
    }
    function fit() {
      const { W, H } = sceneSize(scene);
      const cw = stage.clientWidth;
      const ch = stage.clientHeight;
      view.k = Math.min(cw / W, ch / H) * 0.95;
      view.tx = (cw - W * view.k) / 2;
      view.ty = (ch - H * view.k) / 2;
    }
    function paint() {
      if (!scene || !composed) return;
      const dpr = window.devicePixelRatio || 1;
      const cw = stage.clientWidth;
      const ch = stage.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      const c = canvas.getContext('2d');
      const { W, H } = sceneSize(scene);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#0d0c0a';
      c.fillRect(0, 0, cw, ch);
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = view.k < 0.6 ? 'high' : 'medium';
      c.drawImage(viewR().out, view.tx, view.ty, W * view.k, H * view.k);
      c.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.tx, dpr * view.ty);
      const px = 1 / view.k; // ein Bildschirmpixel in Kartenmaß
      // Raster nur beim Bauen
      if (['room', 'floor', 'wall', 'opening'].includes(tool) || sel?.type === 'room') {
        c.strokeStyle = 'rgba(255,255,255,.22)';
        c.lineWidth = px;
        c.beginPath();
        for (let x = 0; x <= W; x += CELL) (c.moveTo(x, 0), c.lineTo(x, H));
        for (let y = 0; y <= H; y += CELL) (c.moveTo(0, y), c.lineTo(W, y));
        c.stroke();
      }
      c.strokeStyle = 'rgba(0,0,0,.6)';
      c.lineWidth = px;
      c.strokeRect(0, 0, W, H);
      const above = floor + 1 > 0 ? root.uppers?.[floor] : floor + 1 < 0 ? root.lowers?.[-floor - 2] : root;
      if (above?.rooms.length && above !== scene) {
        // ein gestrichelter Umriss zeigt, wo das nächste Stockwerk darüber liegt
        c.save();
        c.setLineDash([9 * px, 7 * px]);
        c.strokeStyle = 'rgba(255,213,74,.6)';
        c.lineWidth = 1.6 * px;
        c.beginPath();
        for (const r of above.rooms) {
          if (r.k === 'circle') (c.moveTo(r.cx + r.r, r.cy), c.arc(r.cx, r.cy, r.r, 0, 7));
          else if (r.k === 'hull') (hullGeom(r).poly.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))), c.closePath());
          else c.rect(r.x, r.y, r.w, r.h);
        }
        c.stroke();
        c.restore();
      }
      if (showTv && sync.settings?.table) {
        // Rahmen in Tischgröße, an Feldgrenzen ausgerichtet; ohne Mauszeiger in der Kartenmitte
        const cells = Object.values(S().display.table.views || {}).find((v) => v?.w > 0 && v?.h > 0) || tableCells(sync.settings.table);
        const fw = cells.w * CELL;
        const fh = cells.h * CELL;
        const [mx, my] = hover || [W / 2, H / 2];
        const fx = Math.round((mx - fw / 2) / CELL) * CELL;
        const fy = Math.round((my - fh / 2) / CELL) * CELL;
        c.save();
        c.fillStyle = 'rgba(0,0,0,.35)';
        c.beginPath();
        c.rect(0, 0, W, H);
        c.rect(fx, fy, fw, fh);
        c.fill('evenodd');
        c.setLineDash([10 * px, 6 * px]);
        c.strokeStyle = '#ffd54a';
        c.lineWidth = 2 * px;
        c.strokeRect(fx, fy, fw, fh);
        c.setLineDash([]);
        c.fillStyle = '#ffd54a';
        c.font = `${13 * px}px sans-serif`;
        c.fillText(tr('Spieltisch: {w} × {h} Felder', { w: Math.round(cells.w * 10) / 10, h: Math.round(cells.h * 10) / 10 }), fx + 6 * px, fy - 6 * px);
        c.restore();
      }
      // Füllbereiche
      if (tool === 'fill' || tool === 'select') {
        for (const f of scene.fills) {
          const on = sel?.type === 'fill' && sel.id === f.id;
          c.setLineDash([8 * px, 6 * px]);
          c.strokeStyle = on ? '#ffd54a' : 'rgba(255,255,255,.45)';
          c.lineWidth = (on ? 2 : 1.2) * px;
          shapePath(c, f.shape);
          c.stroke();
          c.setLineDash([]);
        }
      }
      // Namen: stehen nicht im Kartenbild, das Spiel schreibt sie darüber (und kann sie verbergen)
      for (const l of scene.labels || []) drawLabel(c, l, { dm: true, style: root.style });
      // Spruchbänder: nach dem Laden ihrer Schrift einmal neu zeichnen
      if (!bannerFontReady() && (scene.labels || []).some((l) => l.font === 'banner')) loadBannerFont().then(draw);
      // Auswahl (einzeln oder mehrere)
      for (const one of multi.length ? multi : sel ? [sel] : []) {
        const it = find(one);
        if (!it) continue;
        const sel = one; // eslint-disable-line no-shadow
        c.strokeStyle = '#ffd54a';
        c.lineWidth = 2 * px;
        c.setLineDash([6 * px, 4 * px]);
        if (sel.type === 'object') {
          const sp = sprite(it, biomeOf(scene), 1);
          c.save();
          c.translate(it.x, it.y);
          c.rotate(((it.rot || 0) * Math.PI) / 180);
          if (CATALOG[it.t].size) (c.beginPath(), c.arc(0, 0, sp.w * 0.44, 0, 7), c.stroke());
          else c.strokeRect(-sp.w / 2, -sp.h / 2, sp.w, sp.h);
          c.restore();
        } else if (sel.type === 'room') {
          shapePath(c, roomShape(it));
          c.stroke();
          const t = roomThick(it);
          if (t) (shapePath(c, it.k === 'circle' ? { k: 'ellipse', cx: it.cx, cy: it.cy, rx: it.r + t, ry: it.r + t } : { k: 'rect', x: it.x - t, y: it.y - t, w: it.w + 2 * t, h: it.h + 2 * t }), c.stroke());
          c.setLineDash([]);
          c.fillStyle = '#ffd54a';
          if (!multi.length) for (const [x, y] of handles(it)) c.fillRect(x - 5 * px, y - 5 * px, 10 * px, 10 * px);
        } else if (sel.type === 'wall') {
          c.beginPath();
          wallPoints(it).forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy)));
          c.lineWidth = 5 * px;
          c.stroke();
          // massive Mauer: auch das Band zeigen
          if (wallThick(it)) for (const q of massPolys([], [it])) (c.beginPath(), q.pts.forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy))), c.closePath(), (c.lineWidth = 2 * px), c.stroke());
        } else if (sel.type === 'opening') {
          c.beginPath();
          c.arc(it.x, it.y, it.w / 2 + 8, 0, 7);
          c.stroke();
        } else if (sel.type === 'label') {
          const [hw, hh] = labelBox(it);
          c.save();
          c.translate(it.x, it.y);
          c.rotate(((it.rot || 0) * Math.PI) / 180);
          c.strokeRect(-hw, -hh, 2 * hw, 2 * hh);
          c.restore();
        } else if (sel.type === 'fill' && multi.length) {
          shapePath(c, it.shape);
          c.stroke();
        } else if (sel.type === 'field') {
          c.beginPath();
          it.pts.forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy)));
          c.closePath();
          c.lineWidth = 3 * px;
          c.stroke();
        }
        c.setLineDash([]);
      }
      // Mauerzug: Vorschau der nächsten Strecke und der Punkt, an dem es weitergeht
      if (chain && tool === 'wall') {
        c.fillStyle = '#ffd54a';
        c.beginPath();
        c.arc(chain.last[0], chain.last[1], 6 * px, 0, 7);
        c.fill();
        if (hover && !drag) {
          c.strokeStyle = 'rgba(255,213,74,.6)';
          c.lineWidth = 3 * px;
          c.setLineDash([8 * px, 6 * px]);
          c.beginPath();
          wallPoints(chainWall(chain, grabPoint(hover[0], hover[1]))).forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy)));
          c.stroke();
          c.setLineDash([]);
        }
      }
      // Große Karte: der gezogene Gegenstand als Geisterbild an seiner neuen Stelle
      if (ghost) {
        const sp = sprite(ghost, biomeOf(scene), 1);
        if (sp?.img) {
          c.save();
          c.globalAlpha = 0.8;
          c.translate(ghost.x, ghost.y);
          c.rotate(((ghost.rot || 0) * Math.PI) / 180);
          if (ghost.flip) c.scale(-1, 1);
          c.drawImage(sp.img, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
          c.restore();
        }
      }
      // Vorschau des Werkzeugs
      if (drag?.preview) drag.preview(c, px);
      else if (hover && tool === 'terrain') {
        c.strokeStyle = opt.erase ? '#ff8a7a' : `rgb(${TERRAIN[opt.terrain].color})`;
        c.lineWidth = 2 * px;
        c.beginPath();
        c.arc(hover[0], hover[1], opt.r, 0, 7);
        c.stroke();
      } else if (hover && tool === 'object') {
        const o = { ...ghostObj(hover[0], hover[1]), s: CATALOG[opt.obj].size || smallThing(opt.obj) ? zoomOf() : 1 };
        const sp = sprite(o, biomeOf(scene), 1);
        if (sp?.img) {
          c.save();
          c.globalAlpha = 0.75;
          c.translate(o.x, o.y);
          c.rotate((o.rot * Math.PI) / 180);
          if (o.flip) c.scale(-1, 1);
          c.drawImage(sp.img, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
          c.restore();
        } else sp?.promise.then(draw);
      } else if (hover && tool === 'opening') {
        const o = openingAt(hover[0], hover[1], opt.opening);
        if (o && !o.bad) {
          c.strokeStyle = '#ffd54a';
          c.lineWidth = 6 * px;
          c.beginPath();
          c.moveTo(o.x - (Math.cos(o.a) * o.w) / 2, o.y - (Math.sin(o.a) * o.w) / 2);
          c.lineTo(o.x + (Math.cos(o.a) * o.w) / 2, o.y + (Math.sin(o.a) * o.w) / 2);
          c.stroke();
        }
      } else if (hover && tool === 'floor') {
        const r = roomAt(scene.rooms, hover[0], hover[1]);
        if (r) {
          c.fillStyle = 'rgba(255,213,74,.2)';
          shapePath(c, roomShape(r));
          c.fill();
        }
      }
    }
    function shapePath(c, s) {
      c.beginPath();
      if (s.k === 'ellipse') c.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, 7);
      else if (s.k === 'poly') (s.pts.forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy))), c.closePath());
      else c.rect(s.x, s.y, s.w, s.h);
    }
    const handles = (r) => (r.k === 'circle' ? [[r.cx + r.r, r.cy]] : r.k === 'hull' ? [] : [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]);
    /**
     * Wandfackel und Ähnliches: nahe einer Wand rastet das Stück mit dem Rücken an sie und dreht sich zum Raum
     * (auf die Seite, auf der der Mauszeiger steht). Sonst bleibt es, wo es ist.
     */
    function mounted(t, x, y, rot) {
      if (CATALOG[t].snap && !noSnap) return snapModule(t, x, y, rot) || { x, y, rot };
      let depth = CATALOG[t].wallMount;
      const outline = depth && buildingOutline(scene.rooms);
      const w = depth && nearestWall(outline, scene.walls, x, y);
      if (!w || w.d > 45) return { x, y, rot };
      // an einer massiven freistehenden Mauer hängt das Stück an ihrer Seite, nicht auf der Mittellinie
      const tw = scene.walls.find((q) => wallThick(q) && wallDist({ ...q, thick: 0 }, w.x, w.y) < 1);
      if (tw) depth += wallThick(tw) / 2;
      // massive Raummauer: sie reicht vom Raumrand nach außen – draußen hängt das Stück an ihrer Außenseite
      else if (!roomAt(scene.rooms, x, y)) {
        const rw = [...outline.segs, ...outline.arcs].find((q) => q.thick > 0 && (q.r ? Math.abs(Math.hypot(w.x - q.cx, w.y - q.cy) - q.r) < 1 : wallDist({ x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2 }, w.x, w.y) < 1));
        if (rw) depth += rw.thick;
      }
      let nx = x - w.x;
      let ny = y - w.y;
      const L = Math.hypot(nx, ny);
      if (L < 2) [nx, ny] = [-Math.sin(w.a), Math.cos(w.a)];
      else [nx, ny] = [nx / L, ny / L];
      return { x: Math.round(w.x + nx * (depth + 5)), y: Math.round(w.y + ny * (depth + 5)), rot: Math.round((Math.atan2(-nx, ny) * 180) / Math.PI + 360) % 360 };
    }
    /** Feindseite einer freistehenden Mauer an der Stelle (x, y): bei geschlossenen Ringen außen, sonst zur Seite von
     * (cx, cy) – dort, wo man das Teil hinzieht. Liefert den Einheitsvektor. */
    function enemySide(w, x, y, cx, cy, inward = false) {
      const pts = wallLine(w, 6);
      let i = 0;
      for (let k = 1; k < pts.length; k++) if (Math.hypot(pts[k][0] - x, pts[k][1] - y) < Math.hypot(pts[i][0] - x, pts[i][1] - y)) i = k;
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      const ring = ringOutsides(scene.walls.filter((q) => q.kind === w.kind)).get(w);
      // ohne Ring: die Feindseite ist dort, wo man klickt – bei Teilen für die Hofseite (inward) gegenüber
      const sign = ring ? Math.sign(ring[0] * n[0] + ring[1] * n[1]) || 1 : (Math.sign((cx - x) * n[0] + (cy - y) * n[1]) || 1) * (inward ? -1 : 1);
      return [n[0] * sign, n[1] * sign];
    }
    /** Drehwinkel (Grad), bei dem die Bildoberseite eines Teils in Richtung out zeigt. */
    const faceRot = (out) => Math.round((Math.atan2(out[0], -out[1]) * 180) / Math.PI + 360) % 360;
    /**
     * Burg-Baukasten: Lage eines Burgteils an den freistehenden Mauern (MODULES in mb-assets.js) – Türme auf Mauerenden,
     * Torhaus, Schalenturm & Co. auf der Mauerlinie (Torhaus und Pforte mittig zwischen zwei Türmen, wenn man nah dran
     * ist), Zugbrücke und Barbakane vor ein Tor. Liefert { x, y, rot } oder null, wenn nichts in Reichweite ist.
     */
    function snapModule(t, x, y, rot, self = null) {
      const m = CATALOG[t];
      if (SHIP_SNAP.has(m.snap)) return snapShip(t, m, x, y, rot, self);
      const walls = scene.walls;
      const tol = Math.max(60, 24 / view.k);
      if (m.snap === 'end') {
        let best = null;
        for (const w of walls) {
          for (const start of [true, false]) {
            const q = start ? [w.x1, w.y1] : [w.x2, w.y2];
            const d = Math.hypot(q[0] - x, q[1] - y);
            if (d < tol && (!best || d < best.d)) best = { d, q };
          }
        }
        if (!best) return null;
        const [ex, ey] = best.q;
        // alle Mauern an diesem Punkt und die Richtungen, in die sie von hier weglaufen
        const at = [];
        for (const w of walls) {
          if (Math.hypot(w.x1 - ex, w.y1 - ey) < 1) at.push([w, wallEndDir(w, true) + Math.PI]);
          else if (Math.hypot(w.x2 - ex, w.y2 - ey) < 1) at.push([w, wallEndDir(w) + Math.PI]);
        }
        let r = rot;
        if (m.align) r = Math.round(((at[0]?.[1] ?? 0) * 180) / Math.PI + 360) % 360;
        // an massiven Mauern wächst der Turm mit, bis er Mauerenden und Gehrungsecken deckt
        const need = endTowerR(walls, ex, ey, 0);
        const half = need ? (sprite({ t, v: 0, rot: 0 }, biomeOf(scene), 1)?.w || 0) / 2 : 0;
        const grow = half && need > half * 0.92 ? { s: Math.ceil((need / (half * 0.92)) * 20) / 20 } : {};
        if (m.face) {
          // Feindseite: bei Ringen der Mittelwert der Außenseiten, sonst weg von den anschließenden Mauern
          const sides = at.map(([w]) => enemySide(w, ex, ey, x, y));
          let out = sides.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]);
          if (at.length >= 2 && !at.some(([w]) => ringOutsides(walls.filter((q) => q.kind === w.kind)).has(w))) {
            const away = at.reduce((a, [, d]) => [a[0] + Math.cos(d), a[1] + Math.sin(d)], [0, 0]);
            if (Math.hypot(...away) > 0.3) out = [-away[0], -away[1]];
          }
          const L = Math.hypot(...out) || 1;
          out = [out[0] / L, out[1] / L];
          r = faceRot(out);
          return { x: Math.round(ex + out[0] * (m.off || 0)), y: Math.round(ey + out[1] * (m.off || 0)), rot: r, ...grow };
        }
        return { x: ex, y: ey, rot: r, ...grow };
      }
      if (m.snap === 'line') {
        let best = null;
        // Teile, die neben der Mauer stehen (Burggebäude, Treppe), klickt man dorthin, wo sie hin sollen
        const reach = tol + Math.abs(m.off || 0);
        for (const w of walls) {
          const d = wallDist(w, x, y);
          if (d < reach && (!best || d < best.d)) best = { d, w };
        }
        if (!best) return null;
        const w = best.w;
        const pts = wallLine(w, 4);
        const len = [0];
        for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const L = len.at(-1);
        let i = 0;
        for (let k = 1; k < pts.length; k++) if (Math.hypot(pts[k][0] - x, pts[k][1] - y) < Math.hypot(pts[i][0] - x, pts[i][1] - y)) i = k;
        let s = len[i];
        if (m.cut) {
          // Durchgänge: mittig einrasten, wenn nah an der Mitte, und Abstand zu den Türmen an den Enden halten
          if (Math.abs(s - L / 2) < Math.max(50, L * 0.12)) s = L / 2;
          // Abstand zum Turm an jedem Ende: dessen Halbmesser (wächst mit der Mauerstärke, Burgteile dort zählen mit)
          const B = biomeOf(scene);
          const endR = (ex, ey) => Math.max(endTowerR(walls, ex, ey), ...scene.objects.filter((o) => o !== self && CATALOG[o.t]?.snap === 'end' && Math.hypot(o.x - ex, o.y - ey) < 30).map((o) => ((sprite({ v: 0, rot: 0, ...o }, B, 1)?.w || 0) / 2) * 0.92));
          const m0 = m.cut / 2 + endR(w.x1, w.y1) + 6;
          const m1 = m.cut / 2 + endR(w.x2, w.y2) + 6;
          if (L < m0 + m1) return null;
          s = Math.max(m0, Math.min(L - m1, s));
        }
        if (m.row) {
          // Burggebäude reihen sich bündig an andere an derselben Mauer: liegt das neue mit einem anderen überlappend
          // oder dicht daneben, rückt es Kante an Kante (auf die Seite, auf der es schon steht)
          const B = biomeOf(scene);
          const half = (o) => (sprite({ v: 0, rot: 0, ...o }, B, 1)?.w || 0) / 2;
          const hw = half(self || { t, s: 1 });
          const at = (q) => {
            let j = 0;
            for (let k = 1; k < pts.length; k++) if (Math.hypot(pts[k][0] - q.x, pts[k][1] - q.y) < Math.hypot(pts[j][0] - q.x, pts[j][1] - q.y)) j = k;
            return j;
          };
          for (const o of scene.objects) {
            if (o === self || !CATALOG[o.t]?.row) continue;
            const j = at(o);
            // nur Gebäude, die wirklich an dieser Mauer lehnen
            if (Math.hypot(pts[j][0] - o.x, pts[j][1] - o.y) > Math.abs(CATALOG[o.t].off || 0) + 12) continue;
            const gap = hw + half(o);
            if (Math.abs(s - len[j]) < gap + 40) s = len[j] + (s >= len[j] ? gap : -gap);
          }
          s = Math.max(0, Math.min(L, s));
        }
        i = len.findIndex((v) => v >= s);
        const [px, py] = pts[Math.max(0, i)];
        const out = enemySide(w, px, py, x, y, (m.off || 0) < 0);
        // an einer massiven Mauer rücken Teile neben der Mauer um ihre halbe Stärke weiter hinaus
        const off = m.off ? m.off + Math.sign(m.off) * (wallThick(w) / 2) : 0;
        return { x: Math.round(px + out[0] * off), y: Math.round(py + out[1] * off), rot: m.face ? faceRot(out) : rot };
      }
      if (m.snap === 'front') {
        // Tore, vor die man etwas setzen kann: Toröffnungen und Teile mit eigenem Tor
        const gates = [];
        for (const o of scene.openings) {
          if (o.k !== 'gate') continue;
          const w = walls.find((q) => wallDist(q, o.x, o.y) < 8);
          if (w) gates.push({ x: o.x, y: o.y, out: enemySide(w, o.x, o.y, x, y), depth: wallThick(w) ? wallThick(w) / 2 : 15 }); // halbe Stärke der Burgmauer
        }
        for (const o of scene.objects) {
          const g = CATALOG[o.t]?.gate;
          if (!g || o === self) continue;
          const a = ((o.rot || 0) * Math.PI) / 180;
          const out = [Math.sin(a), -Math.cos(a)];
          gates.push({ x: o.x + out[0] * g[0], y: o.y + out[1] * g[0], out, depth: g[1] });
        }
        let best = null;
        for (const g of gates) {
          const d = Math.hypot(g.x - x, g.y - y);
          if (d < Math.max(tol, 260) && (!best || d < best.d)) best = { d, g };
        }
        if (!best) return null;
        const { g } = best;
        const k = g.depth + m.depth - 4;
        return { x: Math.round(g.x + g.out[0] * k), y: Math.round(g.y + g.out[1] * k), rot: faceRot(m.back ? [-g.out[0], -g.out[1]] : g.out) };
      }
      return null;
    }
    // --- Schiffsbaukasten ---------------------------------------------------------------------------------------------
    // Ein Schiff besteht aus Rümpfen (Räume k: 'hull') auf mehreren Stockwerken mit demselben Vorsteven und Kurs:
    // Hauptdeck im Erdgeschoss, Back, Achterdeck und Poop darüber, Batterie- und Orlopdeck darunter. Ändert man Breite,
    // Länge oder Form, ändern sich alle Decks mit, und was daran hängt (Masten, Luken, Kanonen, Wanten, Türen, Schotten)
    // wandert an die entsprechende Stelle.
    const SHIP_SNAP = new Set(['axis', 'rail', 'bow', 'stern', 'break']);
    const sameShip = (a, b) => a.x === b.x && a.y === b.y && (a.rot || 0) === (b.rot || 0);
    /** Alle Decks eines Schiffs auf allen Stockwerken. */
    function shipDecks(anchor) {
      const out = [];
      for (const sc of [root, ...(root.uppers || []), ...(root.lowers || [])]) for (const q of sc.rooms) if (q.k === 'hull' && sameShip(q, anchor)) out.push({ sc, r: q });
      return out;
    }
    /** Der ganze Rumpf (ohne Teilstück und Einzug) – Bezug für alles, was am Schiff hängt. */
    const fullHull = (r) => hullGeom({ k: 'hull', x: r.x, y: r.y, rot: r.rot, beam: r.beam, n: r.n, bow: r.bow, stern: r.stern, taper: r.taper });
    const dist = (g, x, y) => (inPoly(g.poly, x, y) ? 0 : polyDist(g.poly, x, y));
    const r1 = (v) => Math.round(v * 10) / 10;
    /**
     * Liegt ein Stück am Rumpf g: darauf oder knapp außerhalb (Wanten, Rüsten), Bug- und Heckteile (Bugspriet, Ruder) an
     * ihrem Ende – gemessen an der Ausführung, die das Stück wirklich hat.
     */
    function atHull(g, x, y, o = null) {
      if (dist(g, x, y) < 45) return true;
      const sn = o && CATALOG[o.t]?.snap;
      if (sn !== 'bow' && sn !== 'stern') return false;
      const end = sn === 'bow' ? g.stem : g.sternPt;
      const sp = sprite({ t: o.t, v: o.v ?? 0, s: o.s || 1, rot: 0 }, biomeOf(root), 1);
      return Math.hypot(x - end[0], y - end[1]) < Math.max(sp?.w || 0, sp?.h || 0) / 2 + 40;
    }
    /**
     * Was auf einem Stockwerk zum Schiff gehört: Gegenstände mit seiner Kennung (ship: Kennung eines seiner Decks – so
     * setzen sie der Erzeuger und das Einrasten), sonst alles am Rumpf (atHull), dazu Türen und Pforten, Innenwände,
     * Namen und Räume (Mastkorb). Was näher an einem anderen Rumpf liegt, gehört zu dem.
     */
    function shipParts(sc, anchor) {
      const g = fullHull(anchor);
      const others = sc.rooms.filter((q) => q.k === 'hull' && !sameShip(q, anchor)).map(fullHull);
      const ids = new Set(shipDecks(anchor).map((d) => d.r.id));
      const hulls = new Set();
      for (const st of [root, ...(root.uppers || []), ...(root.lowers || [])]) for (const q of st.rooms) if (q.k === 'hull') hulls.add(q.id);
      const mine = (x, y, o = null) => {
        if (o?.ship && hulls.has(o.ship)) return ids.has(o.ship);
        if (!atHull(g, x, y, o)) return false;
        const d = dist(g, x, y);
        return !others.some((q) => dist(q, x, y) < d);
      };
      return {
        objects: sc.objects.filter((o) => !o.fill && mine(o.x, o.y, o)),
        openings: sc.openings.filter((o) => mine(o.x, o.y)),
        walls: sc.walls.filter((w) => mine(w.x1, w.y1) && mine(w.x2, w.y2)),
        labels: (sc.labels || []).filter((l) => mine(l.x, l.y)),
        rooms: sc.rooms.filter((q) => q.k !== 'hull' && mine(...roomMid(q))),
      };
    }
    /** Ein Gegenstand, den man vom Schiff weggezogen hat, gehört nicht mehr dazu. */
    function leaveShip(o) {
      let hull = null;
      for (const st of [root, ...(root.uppers || []), ...(root.lowers || [])]) hull ||= st.rooms.find((q) => q.k === 'hull' && q.id === o.ship);
      if (!hull || !atHull(fullHull(hull), o.x, o.y, o)) delete o.ship;
    }
    const normA = (a) => {
      while (a > Math.PI / 2) a -= Math.PI;
      while (a <= -Math.PI / 2) a += Math.PI;
      return Math.round(a * 1000) / 1000;
    };
    /** Teile eines Schiffs mit pt(x, y) → [x, y] versetzen; turn: Drehung um ein Vielfaches von 90°. */
    function mapParts(parts, pt, turn = 0) {
      for (const o of [...parts.objects, ...parts.labels]) {
        const [x, y] = pt(o.x, o.y);
        Object.assign(o, { x: Math.round(x), y: Math.round(y) });
        if (turn && parts.objects.includes(o)) o.rot = (((o.rot || 0) + turn) % 360 + 360) % 360;
      }
      for (const o of parts.openings) {
        const [x, y] = pt(o.x, o.y);
        Object.assign(o, { x: Math.round(x), y: Math.round(y), a: turn ? normA(o.a + (turn * Math.PI) / 180) : o.a });
      }
      // Wandenden genauer: ein Schott endet auf der Bordwand, ganzzahlig gerundet ließe es dort einen Lichtspalt
      for (const w of parts.walls) {
        const [x1, y1] = pt(w.x1, w.y1);
        const [x2, y2] = pt(w.x2, w.y2);
        Object.assign(w, { x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2) });
      }
      for (const q of parts.rooms) {
        const [mx, my] = roomMid(q);
        const [nx, ny] = pt(mx, my);
        if (q.k === 'circle') Object.assign(q, { cx: snap(nx), cy: snap(ny) });
        else {
          const quarter = Math.abs(turn) % 180 === 90;
          const [w, hh] = quarter ? [q.h, q.w] : [q.w, q.h];
          Object.assign(q, { w, h: hh, x: snap(nx - w / 2), y: snap(ny - hh / 2) });
        }
      }
    }
    /**
     * Schiff auf den anderen Stockwerken mitverschieben (das jetzige ist schon bewegt – die anderen Decks dort hängen am
     * gezogenen Rumpf, siehe attached); here: das jetzige Stockwerk auch.
     */
    function shiftShipFloors(anchor, dx, dy, here = false) {
      if (!dx && !dy) return;
      const decks = shipDecks(anchor).filter((d) => here || d.sc !== scene);
      // erst alle Teile bestimmen, dann bewegen – ein schon versetztes Deck zählte sonst als fremder Rumpf
      const parts = [...new Set(decks.map((d) => d.sc))].map((sc) => shipParts(sc, anchor));
      for (const p of parts) mapParts(p, (x, y) => [x + dx, y + dy]);
      for (const { r } of decks) Object.assign(r, { x: r.x + dx, y: r.y + dy });
    }
    /** Umriss aller Decks eines Schiffs: [x0, y0, x1, y1]. */
    function shipBox(r) {
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const { r: q } of shipDecks(r)) {
        const [x, y, w, hh] = roomBox(q);
        b[0] = Math.min(b[0], x);
        b[1] = Math.min(b[1], y);
        b[2] = Math.max(b[2], x + w);
        b[3] = Math.max(b[3], y + hh);
      }
      return b;
    }
    /**
     * Nach Drehen oder Umformen: Ragt das Schiff aus der Karte, wandert es (möglichst in halben Feldern) zurück hinein.
     * Passt es gar nicht hinein und ist größer geworden, wird die Änderung zurückgenommen (before: Szene davor, box0: Umriss
     * davor). Liefert, ob die Änderung bleibt.
     */
    function fitShip(r, before, box0) {
      const { W, H } = sceneSize(root);
      const b = shipBox(r);
      const move = [0, 0];
      for (const [i, max] of [[0, W], [1, H]]) {
        const [lo, hi] = [b[i], b[i + 2]];
        if (hi - lo > max) {
          if (hi - lo <= box0[i + 2] - box0[i] + 1) continue; // war schon zu groß und ist nicht gewachsen
          root = JSON.parse(before);
          link();
          renderSide();
          recompose();
          toast(tr('Das Schiff passt so nicht auf die Karte.'));
          return false;
        }
        const need = lo < 0 ? -lo : hi > max ? max - hi : 0;
        const grid = Math.sign(need) * Math.ceil(Math.abs(need) / HALF) * HALF;
        move[i] = lo + grid >= 0 && hi + grid <= max ? grid : Math.sign(need) * Math.ceil(Math.abs(need));
      }
      shiftShipFloors({ ...r }, move[0], move[1], true);
      return true;
    }
    /** Schiff samt allen Decks um 90° drehen (dir = 1 rechts, −1 links); der Vorsteven bleibt auf dem Raster. */
    function turnShip(r, dir) {
      const before = JSON.stringify(root);
      const box0 = shipBox(r);
      const anchor = { ...r };
      const decks = shipDecks(anchor);
      const g = fullHull(anchor);
      const [cx, cy] = g.world(g.L / 2, 0);
      const s = dir;
      const rotPt = (x, y) => [cx - (y - cy) * s, cy + (x - cx) * s];
      const ns = rotPt(r.x, r.y);
      const shift = [snap(ns[0]) - ns[0], snap(ns[1]) - ns[1]];
      const pt = (x, y) => {
        const q = rotPt(x, y);
        return [q[0] + shift[0], q[1] + shift[1]];
      };
      const all = [...new Set(decks.map((d) => d.sc))].map((sc) => shipParts(sc, anchor));
      for (const parts of all) mapParts(parts, pt, dir * 90);
      for (const { r: q } of decks) {
        const [x, y] = pt(q.x, q.y);
        Object.assign(q, { x: Math.round(x), y: Math.round(y), rot: (((q.rot || 0) + dir * 90) % 360 + 360) % 360 });
      }
      return fitShip(r, before, box0);
    }
    /**
     * Form eines Schiffs ändern (change: beam, n, bow, stern, taper, ship): alle Decks gleich, und alles, was am Schiff
     * hängt, wandert mit – Teile an der Reling bleiben an der Reling. Liefert, ob die Änderung bleibt (siehe fitShip).
     */
    function reshapeShip(r, change) {
      const before = JSON.stringify(root);
      const box0 = shipBox(r);
      const anchor = { ...r };
      const decks = shipDecks(anchor);
      const g0 = fullHull(anchor);
      const g1 = fullHull({ ...anchor, ...change });
      // Alles wandert gleich: Punkte nach ihrem Abschnitt (Bug, Mitte, Heck), die Kanten der Aufbauten (Ende von Back und
      // Achterdeck, Schott darunter) ebenso; was nahe an einer Kante liegt (Schott, Leiter, Tür, Lücke), behält seinen
      // Abstand zu ihr
      const mapU = (u) => g1.local(...hullPlace(g1, hullAnchor(g0, ...g0.world(u, 0))))[0];
      const edges = [];
      for (const { r: q } of decks) {
        if (q.part === 'fore' && q.len) edges.push(Math.min(g0.L, q.len));
        if (q.part === 'aft' && q.len) edges.push(Math.max(0, g0.L - q.len));
        if (Array.isArray(q.encl) && q.encl[0]) edges.push(q.encl[0]);
        if (Array.isArray(q.encl) && q.encl[1]) edges.push(g0.L - q.encl[1]);
      }
      const A = (x, y) => {
        const a = hullAnchor(g0, x, y);
        const u = g0.local(x, y)[0];
        let e = null;
        if (u >= 0 && u <= g0.L) for (const k of edges) if (Math.abs(k - u) < 210 && (e === null || Math.abs(k - u) < Math.abs(e - u))) e = k;
        return e === null ? a : { ...a, edge: e, du: u - e };
      };
      const floors = [...new Set(decks.map((d) => d.sc))].map((sc) => {
        const p = shipParts(sc, anchor);
        return { sc, objs: p.objects.map((o) => [o, A(o.x, o.y)]), labels: p.labels.map((o) => [o, A(o.x, o.y)]), ops: p.openings.map((o) => [o, A(o.x, o.y)]), walls: p.walls.map((w) => [w, A(w.x1, w.y1), A(w.x2, w.y2)]), rooms: p.rooms.map((q) => [q, A(...roomMid(q))]) };
      });
      for (const { r: q } of decks) {
        Object.assign(q, change);
        if (q.part === 'fore' && q.len) q.len = Math.max(HALF, r1(mapU(Math.min(g0.L, q.len))));
        if (q.part === 'aft' && q.len) q.len = Math.max(HALF, r1(g1.L - mapU(Math.max(0, g0.L - q.len))));
        if (Array.isArray(q.encl)) q.encl = [q.encl[0] ? Math.max(HALF, r1(mapU(q.encl[0]))) : 0, q.encl[1] ? Math.max(HALF, r1(g1.L - mapU(g0.L - q.encl[1]))) : 0];
      }
      const at = (a) => {
        if (a.edge === undefined) return hullPlace(g1, a);
        const u = mapU(a.edge) + a.du;
        const hu = Math.max(1, g1.h(Math.max(0, Math.min(g1.L, u))));
        return g1.world(u, a.side ? a.side * Math.max(0, hu - a.e) : a.f * hu);
      };
      for (const f of floors) {
        for (const [o, a] of [...f.objs, ...f.labels]) {
          [o.x, o.y] = at(a).map(Math.round);
          if (a.side && CATALOG[o.t]?.snap === 'rail') o.rot = hullOutRot(g1, g1.local(o.x, o.y)[0], a.side);
        }
        for (const [w, a, b] of f.walls) [w.x1, w.y1, w.x2, w.y2] = [...at(a), ...at(b)].map(r1);
        for (const [q, a] of f.rooms) {
          const [mx, my] = roomMid(q);
          const [nx, ny] = at(a);
          if (q.k === 'circle') Object.assign(q, { cx: snap(q.cx + nx - mx), cy: snap(q.cy + ny - my) });
          else Object.assign(q, { x: snap(q.x + nx - mx), y: snap(q.y + ny - my) });
        }
        // Türen und Pforten liegen wieder auf ihrer Kante, in deren Richtung
        const outline = buildingOutline(f.sc.rooms);
        for (const [o, a] of f.ops) {
          [o.x, o.y] = at(a).map(Math.round);
          const w = nearestWall(outline, f.sc.walls, o.x, o.y);
          if (w && w.d < 30) Object.assign(o, { x: Math.round(w.x), y: Math.round(w.y), a: normA(w.a) });
        }
      }
      return fitShip(r, before, box0);
    }
    /** Lage eines Schiffsteils (Baukasten: snap axis, rail, bow, stern, break) am nächsten Rumpf dieses Stockwerks. */
    function snapShip(t, m, x, y, rot, self) {
      const hulls = scene.rooms.filter((r) => r.k === 'hull');
      if (!hulls.length) return null;
      const reach = Math.max(80, 24 / view.k) + (m.snap === 'bow' || m.snap === 'stern' ? 260 : 0);
      let best = null;
      for (const r of hulls) {
        const g = hullGeom(r);
        const d = dist(g, x, y);
        if (d < reach && (!best || d < best.d)) best = { d, r, g };
      }
      if (!best) return null;
      const { r, g } = best;
      const sp = sprite({ v: ghostV, rot: 0, ...(self || { t }), s: 1 }, biomeOf(scene), 1);
      const len = sp?.h || CELL;
      const wid = sp?.w || CELL;
      const [u0, v0] = g.local(x, y);
      const rr = r.rot || 0;
      const clampU = (u, half) => Math.max(g.ua + half, Math.min(g.ub - half, u));
      const out = (u, v, deg) => {
        const [px, py] = g.world(u, v);
        return { x: Math.round(px), y: Math.round(py), rot: ((Math.round(deg) % 360) + 360) % 360, ship: r.id };
      };
      if (m.snap === 'axis') {
        const o = out(clampU(snap(u0), Math.min(len / 2, (g.ub - g.ua) / 2)), 0, rr + (m.turn || 0));
        // Mast: Rah passend zum Rumpf (Rahsegel gut eine Breite, Lateinrah gut ein Drittel der Länge)
        if (t === 'shipMast') {
          const lateen = mastInfo((self || { v: ghostV }).v).lateen;
          o.v = mastV(lateen ? 0.4 * g.L : 1.15 * g.B, lateen);
        }
        return o;
      }
      if (m.snap === 'rail') {
        const side = v0 >= 0 ? 1 : -1;
        const u = clampU(snap(u0), Math.min(wid / 2, (g.ub - g.ua) / 2));
        return out(u, side * (g.h(u) - (m.in != null ? m.in - len / 2 : m.off ?? len / 2)), hullOutRot(g, u, side));
      }
      if (m.snap === 'bow') return out(-(len / 2 - (m.off || 0)), 0, rr);
      if (m.snap === 'stern') return out(g.L + len / 2 - (m.off || 0), 0, rr);
      // Kante eines Aufbaus: Schott unter Back und Achterdeck (encl) oder das Ende eines Decks darüber
      const lines = [];
      if (g.ef) lines.push([g.ef, -1]);
      if (g.ea) lines.push([g.L - g.ea, 1]);
      for (const { r: q } of shipDecks(r)) {
        if (q === r) continue;
        if (q.part === 'aft' && q.len) lines.push([g.L - Math.min(g.L, q.len), 1]);
        if (q.part === 'fore' && q.len) lines.push([Math.min(g.L, q.len), -1]);
      }
      if (!lines.length) return null;
      const [lu, dir] = lines.reduce((a, b) => (Math.abs(b[0] - u0) < Math.abs(a[0] - u0) ? b : a));
      const u = lu - dir * (len / 2 - (m.off || 0));
      const lim = Math.max(0, g.h(u) - wid / 2 - 6);
      return out(u, Math.max(-lim, Math.min(lim, snap(v0))), rr + (dir > 0 ? 180 : 0));
    }
    /**
     * Stelle auf der Wand so verschieben, dass eine Öffnung der Breite width Abstand zu den Enden des Wandstücks hält
     * (ein Tor in der Burgmauer braucht Platz für seine Tortürme). Liefert [x, y] oder null, wenn es nicht passt.
     */
    function awayFromEnds(w, width, kind) {
      const outline = buildingOutline(scene.rooms);
      const on = (q) => {
        const dx = q.x2 - q.x1;
        const dy = q.y2 - q.y1;
        const L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((w.x - q.x1) * dx + (w.y - q.y1) * dy) / L2));
        return Math.hypot(q.x1 + dx * t - w.x, q.y1 + dy * t - w.y) < 2 ? t : -1;
      };
      const bent = scene.walls.find((q) => wallArc(q) && wallDist(q, w.x, w.y) < 2);
      if (bent) {
        const a = wallArc(bent);
        const L = (a.a1 - a.a0) * a.r;
        const margin = kind === 'gate' && bent.kind === 'rampart' ? 134 : width / 2 + (kind === 'gate' ? 12 : 6);
        if (L < 2 * margin) return null;
        let t = Math.atan2(w.y - a.cy, w.x - a.cx);
        while (t < a.a0) t += 2 * Math.PI;
        t = Math.max(a.a0 + margin / a.r, Math.min(a.a1 - margin / a.r, t));
        return [a.cx + Math.cos(t) * a.r, a.cy + Math.sin(t) * a.r];
      }
      // Kante eines Schiffsrumpfs: entlang des ganzen Kantenzugs, nicht des kurzen Stücks
      const hs = outline.segs.find((q) => q.hull && on(q) >= 0);
      if (hs) {
        const e = hs.edge;
        const p = edgeNearest(e, w.x, w.y);
        const margin = width / 2 + 6;
        if (!e.closed && e.L < 2 * margin) return null;
        const q = edgeAt(e, e.closed ? p.s : Math.max(margin, Math.min(e.L - margin, p.s)));
        return [q.x, q.y];
      }
      const seg = [...scene.walls.filter((q) => !wallArc(q)), ...outline.segs].find((q) => on(q) >= 0);
      if (!seg) {
        // runde Wand: Tore nur in weiten Bögen
        const arc = outline.arcs.find((c) => Math.abs(Math.hypot(w.x - c.cx, w.y - c.cy) - c.r) < 3);
        return arc && kind === 'gate' && arc.r < 3 * CELL ? null : [w.x, w.y];
      }
      const L = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
      const margin = kind === 'gate' && seg.kind === 'rampart' ? 134 : width / 2 + (kind === 'gate' ? 12 : 6);
      if (L < 2 * margin) return null;
      const t = Math.max(margin / L, Math.min(1 - margin / L, on(seg)));
      return [seg.x1 + (seg.x2 - seg.x1) * t, seg.y1 + (seg.y2 - seg.y1) * t];
    }
    /**
     * Punkt für eine neue Mauer: an einem vorhandenen Mauerende (Turm) einrasten, sonst aufs halbe Feld. Am Mauerende
     * trägt der Punkt die Richtung, in der die Mauer dort weiterliefe (dir) – gebogene Mauern schließen so glatt an.
     */
    function grabPoint(x, y) {
      let best = null;
      const tol = Math.max(16 / view.k, 24);
      for (const w of scene.walls) {
        for (const start of [true, false]) {
          const q = start ? [w.x1, w.y1] : [w.x2, w.y2];
          const d = Math.hypot(q[0] - x, q[1] - y);
          if (d < tol && (!best || d < best.d)) best = { d, q, w, start };
        }
      }
      if (!best) return [snap(x), snap(y)];
      const p = [...best.q];
      p.dir = wallEndDir(best.w, best.start);
      return p;
    }
    /** Nächste Strecke eines Mauerzugs von from.last nach p – im Modus „gebogen“ in Richtung from.dir losgehend. */
    function chainWall(from, p) {
      const w = { x1: from.last[0], y1: from.last[1], x2: p[0], y2: p[1] };
      if (opt.wallShape === 'curved' && from.dir != null && Math.hypot(p[0] - w.x1, p[1] - w.y1) >= HALF) {
        const bend = bendFor(from.last, p, from.dir);
        if (Math.abs(bend) >= 1) w.bend = bend;
      }
      return w;
    }
    /** Mauerstärke für eine neue Wand aus dem Wand-Werkzeug (nur Stein und Burgmauer können massiv sein). */
    const wallThickOpt = () => (opt.thickWall > 0 && (opt.wall === 'stone' || opt.wall === 'rampart') ? { thick: opt.thickWall } : {});
    /** Stärke in Feldern lesbar: 1½, ¾ … */
    const squares = (px) => {
      const q = Math.round((px / CELL) * 4) / 4;
      const whole = Math.floor(q);
      const frac = ['', '¼', '½', '¾'][Math.round((q - whole) * 4)];
      return `${whole || !frac ? whole : ''}${frac}`;
    };
    /**
     * Schieber für die Mauerstärke: 0 = gewöhnliche dünne Wand, sonst massives Mauerwerk bis vier Felder (in Vierteln).
     * set(v) setzt den Wert, live() zeichnet neu (beim Ziehen), done() übernimmt (beim Loslassen).
     */
    function thickControl(get, set, live, done, room) {
      const val = h('span');
      const show = () => (val.textContent = get() > 0 ? (Math.abs(get() - CELL) < 1 ? tr('Mauerstärke: 1 Feld') : tr('Mauerstärke: {n} Felder', { n: squares(get()) })) : tr('Mauerstärke: dünne Wand'));
      const r = h('input', { type: 'range', min: 0, max: 4 * CELL, step: CELL / 4, value: get() || 0 });
      r.addEventListener('input', () => (set(Number(r.value)), show(), live?.()));
      r.addEventListener('change', () => done?.());
      show();
      return h('div', { title: room ? tr('Massive Mauer rund um den Raum (Burgturm, Bergfried, Torbau): sie liegt außen vor der Raumfläche. Türen, Tore, Fenster (als Schießscharten) und Durchgänge gehen ganz hindurch; Licht und Sicht enden an beiden Mauerseiten.') : tr('Massive Mauer (Burgmauer, Wehrmauer): so dick liegt sie mittig auf ihrer Linie. Türen, Tore, Fenster (als Schießscharten) und Durchgänge gehen ganz hindurch; Licht und Sicht enden an beiden Mauerseiten.') }, h('label.small.muted', val), r);
    }
    /** Runde Mauer um c mit Halbmesser R: Bögen von Turm zu Turm, etwa alle vier Felder ein Turm. */
    function roundWalls(c, R, kind) {
      const n = Math.max(4, Math.min(24, Math.round((2 * Math.PI * R) / (4 * CELL))));
      const pts = Array.from({ length: n }, (_, i) => {
        const t = -Math.PI / 2 + (2 * Math.PI * i) / n;
        return [Math.round(c[0] + Math.cos(t) * R), Math.round(c[1] + Math.sin(t) * R)];
      });
      // Pfeilhöhe nach außen (die Punkte laufen im Uhrzeigersinn, „links“ der Richtung ist innen)
      const bend = -Math.round(R * (1 - Math.cos(Math.PI / n)) * 10) / 10;
      return pts.map((q, i) => ({ id: uid(), x1: q[0], y1: q[1], x2: pts[(i + 1) % n][0], y2: pts[(i + 1) % n][1], bend, kind }));
    }
    /**
     * Wo eine Tür, ein Fenster oder ein Tor bei (x, y) säße: auf der nächsten Wand, mit Abstand zu deren Enden; ein Tor
     * in einer freistehenden Mauer rastet mittig zwischen den Türmen ein, wenn man nah an der Mitte ist. Liefert
     * { x, y, a, w } – { bad: true }, wenn das Wandstück zu kurz ist – oder null ohne Wand in der Nähe.
     */
    function openingAt(x, y, kind) {
      const w = wallAt(x, y);
      if (!w) return null;
      const width = kind === 'window' ? 56 : kind === 'gate' ? 140 : 70;
      let at = awayFromEnds(w, width, kind);
      if (!at) return { bad: true };
      if (kind === 'gate') {
        const own = scene.walls.find((q) => wallDist(q, at[0], at[1]) < 3);
        if (own) {
          const pts = wallLine(own, 4);
          const mid = pts[Math.round((pts.length - 1) / 2)];
          const L = pts.slice(1).reduce((sum, q, k) => sum + Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]), 0);
          if (Math.hypot(mid[0] - at[0], mid[1] - at[1]) < Math.max(50, L * 0.12)) at = mid;
        }
      }
      // Die Zeichnung liegt immer „richtig herum“: Winkel auf −90° … 90° bringen
      let a = nearestWall(buildingOutline(scene.rooms), scene.walls, at[0], at[1]).a;
      while (a > Math.PI / 2) a -= Math.PI;
      while (a <= -Math.PI / 2) a += Math.PI;
      return { x: at[0], y: at[1], a, w: width };
    }
    const wallAt = (x, y) => {
      const w = nearestWall(buildingOutline(scene.rooms), scene.walls, x, y);
      return w && w.d < 60 ? w : null;
    };

    // --- Treffer ----------------------------------------------------------------------------------------------------
    function pick(x, y) {
      const B = biomeOf(scene);
      const rank = { top: 2, obj: 1, rug: 0 };
      let best = null;
      scene.objects.forEach((o, i) => {
        const sp = sprite(o, B, 1);
        if (!sp) return;
        const a = (-(o.rot || 0) * Math.PI) / 180;
        const dx = (x - o.x) * Math.cos(a) - (y - o.y) * Math.sin(a);
        const dy = (x - o.x) * Math.sin(a) + (y - o.y) * Math.cos(a);
        const hit = CATALOG[o.t].size ? Math.hypot(dx, dy) < sp.w * 0.42 : Math.abs(dx) < sp.w / 2 && Math.abs(dy) < sp.h / 2;
        const score = rank[sp.layer] * 1e6 + i;
        if (hit && (!best || score > best.score)) best = { type: 'object', id: o.id, score };
      });
      if (best) return best;
      for (const o of scene.openings) if (Math.hypot(o.x - x, o.y - y) < o.w / 2) return { type: 'opening', id: o.id };
      const thickOn = hasThick(scene.rooms, scene.walls);
      if (thickOn) {
        // Öffnung in massiver Mauer: der ganze Durchgang zählt
        const outline = buildingOutline(scene.rooms);
        for (const o of scene.openings) {
          const d = openingDepth(outline, scene.walls, o);
          if (!d) continue;
          const t = (x - o.x) * Math.cos(o.a) + (y - o.y) * Math.sin(o.a);
          const n = -(x - o.x) * Math.sin(o.a) + (y - o.y) * Math.cos(o.a);
          if (Math.abs(t) < o.w / 2 && n > d.lo - 4 && n < d.hi + 4) return { type: 'opening', id: o.id };
        }
      }
      for (const w of scene.walls) if (wallDist(w, x, y) < 8) return { type: 'wall', id: w.id };
      // Mauerwerk eines Raums mit massiver Mauer wählt den Raum
      if (thickOn && !roomAt(scene.rooms, x, y)) {
        const own = [...scene.rooms].reverse().find((q) => roomThick(q) && inRoom(q, x, y, -roomThick(q)) && !inRoom(q, x, y));
        if (own && inMass(massPolys(scene.rooms, [], []), x, y, 2)) return { type: 'room', id: own.id };
      }
      // Namen erst jetzt: was unter einem breiten Viertelnamen steht, bleibt anklickbar
      const label = labelAt(scene.labels, x, y);
      if (label) return { type: 'label', id: label.id };
      const r = roomAt(scene.rooms, x, y);
      if (r) return { type: 'room', id: r.id };
      // Felder genau (Umriss) vor den Füllbereichen, deren Rahmen oft große Teile der Karte überdecken
      for (let i = (scene.fields || []).length - 1; i >= 0; i--) if (inPoly(scene.fields[i].pts, x, y)) return { type: 'field', id: scene.fields[i].id };
      // Vielecke (Stadtviertel) genau, kleine Flächen vor großen
      const hits = scene.fills.filter((f) => {
        if (f.shape.k === 'poly') return inPoly(f.shape.pts, x, y);
        const [bx, by, bw, bh] = shapeBox(f.shape);
        return x >= bx && x <= bx + bw && y >= by && y <= by + bh;
      });
      if (hits.length) {
        const area = (f) => (([, , bw, bh]) => bw * bh)(shapeBox(f.shape));
        return { type: 'fill', id: hits.sort((a, b) => area(a) - area(b))[0].id };
      }
      return null;
    }

    // --- Eingabe ----------------------------------------------------------------------------------------------------
    const toMap = (e) => {
      const r = canvas.getBoundingClientRect();
      return [(e.clientX - r.left - view.tx) / view.k, (e.clientY - r.top - view.ty) / view.k];
    };
    let ghostV = 7;
    let ghostRot = 0; // zufällige Drehung des nächsten Stücks, zusätzlich zur eingestellten
    let ghostFlip = false;
    /** Das nächste Stück vorbereiten: Variante, Drehung und Spiegelung nach den Setz-Optionen. */
    function nextGhost() {
      if (opt.vary) ghostV = Math.floor(Math.random() * 1e6);
      ghostRot = opt.rotMode === 'free' ? Math.floor(Math.random() * 360) : opt.rotMode === 'quarter' ? Math.floor(Math.random() * 4) * 90 : opt.rotMode === 'slight' ? Math.round(Math.random() * 24 - 12) : 0;
      ghostFlip = !!opt.flipRand && Math.random() < 0.5;
    }
    /** Das Stück, das als Nächstes gesetzt wird – so, wie es die Vorschau am Mauszeiger zeigt. */
    const ghostObj = (x, y) => {
      // ein eingerastetes Schiffsteil kann seine Ausführung mitbringen (Rah passend zur Breite des Rumpfs)
      const m = mounted(opt.obj, x, y, (opt.rot + ghostRot + 360) % 360);
      return { t: opt.obj, ...m, v: m.v ?? ghostV, ...(ghostFlip && !CATALOG[opt.obj].lit ? { flip: true } : {}) };
    };
    let spaceDown = false;
    const pointers = new Map();
    let pinch = null;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    let wheelTurn = 0; // Umschalt+Mausrad dreht: Wegstrecke sammeln, je Raste (bzw. Touchpad-Strecke) 15°
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.shiftKey && !e.ctrlKey && (tool === 'object' || sel)) {
        // Manche Systeme machen aus Umschalt+Rad ein waagerechtes Rad (deltaX). Eine Raste des Mausrads (Zeilen-Modus
        // oder ≥ 50 px) dreht genau einen Schritt; kleine Touchpad-Bewegungen werden gesammelt.
        const d = e.deltaY || e.deltaX;
        if (e.deltaMode !== 0 || Math.abs(d) >= 50) {
          wheelTurn = 0;
          if (d) rotate(Math.sign(d) * 15);
          return;
        }
        wheelTurn += d;
        if (Math.abs(wheelTurn) >= 60) {
          rotate(Math.sign(wheelTurn) * 15);
          wheelTurn = 0;
        }
        return;
      }
      wheelTurn = 0;
      const r = canvas.getBoundingClientRect();
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      const k = Math.max(0.05, Math.min(4, view.k * Math.exp(-e.deltaY * 0.0015)));
      view.tx = sx - ((sx - view.tx) / view.k) * k;
      view.ty = sy - ((sy - view.ty) / view.k) * k;
      view.k = k;
      draw();
    }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      if (!scene) return;
      noSnap = e.altKey;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* z. B. bereits beendeter Zeiger */
      }
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 2) {
        // Zwei Finger: verschieben und zoomen; ein begonnener Strich wird verworfen
        drag = null;
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
        return;
      }
      const [x, y] = toMap(e);
      if (e.button === 1 || e.button === 2 || spaceDown) {
        drag = { pan: [e.clientX, e.clientY, view.tx, view.ty] };
        return;
      }
      if (e.button !== 0) return;
      drag = start(x, y, e) || null;
      draw();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!scene) return;
      noSnap = e.altKey;
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const cx = (a[0] + b[0]) / 2;
        const cy = (a[1] + b[1]) / 2;
        const r = canvas.getBoundingClientRect();
        const k = Math.max(0.05, Math.min(4, (view.k * d) / pinch.d));
        view.tx = cx - r.left - ((pinch.cx - r.left - view.tx) / view.k) * k;
        view.ty = cy - r.top - ((pinch.cy - r.top - view.ty) / view.k) * k;
        view.k = k;
        pinch = { d, cx, cy };
        return draw();
      }
      hover = toMap(e);
      if (drag?.pan) {
        view.tx = drag.pan[2] + e.clientX - drag.pan[0];
        view.ty = drag.pan[3] + e.clientY - drag.pan[1];
      } else if (drag?.move) drag.move(hover[0], hover[1], e);
      draw();
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (pinch) {
        if (pointers.size < 2) pinch = null;
        return;
      }
      const d = drag;
      drag = null;
      if (d?.up) d.up(...toMap(e), e);
      draw();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', (e) => {
      pointers.delete(e.pointerId);
      pinch = null;
      drag = null;
      recompose();
    });
    canvas.addEventListener('pointerleave', () => {
      hover = null;
      draw();
    });
    const onKey = (e) => {
      if (!el.isConnected) return window.removeEventListener('keydown', onKey), window.removeEventListener('keyup', onKeyUp);
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      // Offenes Einstellungen-Blatt, Menü oder Dialog: die Taste gilt dort, nicht dem Bauplan dahinter
      if (keyForOverlay(e)) return;
      if (e.code === 'Space') {
        spaceDown = true;
        e.preventDefault();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') (e.preventDefault(), undo(e.shiftKey ? 1 : -1));
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') (e.preventDefault(), undo(1));
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') (e.preventDefault(), duplicate());
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') copySelection();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') paste();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && tool === 'select') (e.preventDefault(), setSelection([...scene.fills.map((f) => ({ type: 'fill', id: f.id })), ...scene.objects.filter((o) => !o.fill).map((o) => ({ type: 'object', id: o.id })), ...(scene.labels || []).map((l) => ({ type: 'label', id: l.id })), ...scene.openings.map((o) => ({ type: 'opening', id: o.id })), ...scene.walls.map((w) => ({ type: 'wall', id: w.id })), ...scene.rooms.map((r) => ({ type: 'room', id: r.id })), ...(scene.fields || []).map((f) => ({ type: 'field', id: f.id }))]));
      else if (e.key === 'Delete' || e.key === 'Backspace') remove();
      else if (e.key === 'Enter' && chain) ((chain = null), renderSide(), draw());
      else if (e.key.toLowerCase() === 'r') rotate(e.shiftKey ? -15 : 15);
      else if (e.key.toLowerCase() === 'f') flip();
      else if (e.key === 'PageUp') (e.preventDefault(), reorder(1));
      else if (e.key === 'PageDown') (e.preventDefault(), reorder(-1));
      else if (e.key.startsWith('Arrow')) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (d && nudge(d[0], d[1], e.shiftKey)) e.preventDefault();
      } else if (e.key === 'Escape') {
        sel = null;
        multi = [];
        setTool('select');
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') spaceDown = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    new ResizeObserver(() => el.isConnected && draw()).observe(stage);

    // --- Werkzeuge --------------------------------------------------------------------------------------------------
    /** Beginnt eine Aktion; liefert { move, up, preview } oder nichts. */
    function start(x, y, e) {
      if (e.altKey && (tool === 'select' || tool === 'object')) {
        // Pipette: den angeklickten Gegenstand als Vorlage nehmen
        const hit = pick(x, y);
        const src = hit?.type === 'object' && find(hit);
        if (src && !CATALOG[src.t]?.missing) {
          opt.obj = src.t;
          opt.rot = src.rot || 0;
          // das nächste Stück gleicht der Vorlage genau; danach gelten wieder die Setz-Optionen
          ghostV = src.v | 0;
          ghostRot = 0;
          ghostFlip = !!src.flip;
          setTool('object');
          renderSide();
          return null;
        }
      }
      if (tool === 'select') return startSelect(x, y, e);
      if (tool === 'terrain' && TERRAIN[opt.terrain].lasso) {
        // Feld: Umriss frei zeichnen (Lasso); Radieren entfernt das Feld unter dem Klick
        if (opt.erase || e.altKey) {
          const i = scene.fields.findLastIndex((f) => inPoly(f.pts, x, y));
          if (i >= 0) (scene.fields.splice(i, 1), commit());
          return null;
        }
        const pts = [[Math.round(x), Math.round(y)]];
        return {
          move: (mx, my) => {
            const [lx, ly] = pts.at(-1);
            if (Math.hypot(mx - lx, my - ly) > 10 / view.k) pts.push([Math.round(mx), Math.round(my)]);
          },
          preview: (c, px) => {
            c.fillStyle = 'rgba(205,182,104,.25)';
            c.strokeStyle = 'rgba(205,182,104,.95)';
            c.lineWidth = 2.5 * px;
            c.beginPath();
            pts.forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy)));
            c.closePath();
            c.fill();
            c.stroke();
          },
          up: () => {
            const ring = simplify(thin(pts, 8), 3).map(([qx, qy]) => [Math.round(qx), Math.round(qy)]);
            const xs = ring.map((q) => q[0]);
            const ys = ring.map((q) => q[1]);
            if (ring.length < 3 || Math.max(...xs) - Math.min(...xs) < 40 || Math.max(...ys) - Math.min(...ys) < 40) return;
            const f = { id: uid(), pts: ring, crop: opt.crop, border: opt.fieldBorder, seed: Math.floor(Math.random() * 1e9) };
            scene.fields.push(f);
            sel = { type: 'field', id: f.id };
            commit();
            renderSide();
          },
        };
      }
      if (tool === 'terrain') {
        const def = TERRAIN[opt.terrain];
        const stroke = { k: 'brush', pts: [[x, y]], r: opt.r, ...(opt.erase || e.altKey ? { sub: true } : {}), ...(opt.terrain === 'high' ? { lvl: opt.lvl } : {}), ...(opt.terrain === 'ground' && !(opt.erase || e.altKey) ? { g: opt.ground || 'forest' } : {}) };
        return {
          move: (mx, my) => stroke.pts.push([mx, my]),
          preview: (c) => {
            c.strokeStyle = stroke.sub ? 'rgba(255,120,100,.5)' : `rgba(${def.color},.6)`;
            c.lineWidth = 2 * stroke.r;
            c.lineCap = c.lineJoin = 'round';
            c.beginPath();
            stroke.pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
            if (stroke.pts.length === 1) c.lineTo(x + 0.1, y);
            c.stroke();
          },
          up: () => {
            stroke.pts = thin(stroke.pts, Math.max(4, stroke.r / 4));
            // Radieren ohne etwas darunter wäre nur Ballast
            if (stroke.sub && !scene[def.key].length) return;
            scene[def.key].push(stroke);
            commit();
          },
        };
      }
      if (tool === 'room' && opt.room === 'hull') {
        // Schiffsrumpf: vom Bug zum Heck ziehen – die Richtung legt den Kurs fest (in 90°-Schritten), die Länge die Zahl
        // der Mittelstücke; ein Klick setzt das Schiff in der gewählten Größe mit dem Bug nach rechts
        const type = SHIP_TYPES[opt.shipType] || SHIP_TYPES.caravel;
        const [beam, n0] = type.sizes[opt.shipSize] || type.sizes.M;
        const base = { k: 'hull', x: snap(x), y: snap(y), rot: 90, beam, n: n0, bow: type.bow, stern: type.stern, ...(type.taper === false ? { taper: false } : {}), ship: opt.shipType, wall: floor < 0 ? 'hull' : 'rail', floor: 'wood' };
        let room = { ...base };
        return {
          move: (mx, my) => {
            const dx = mx - base.x;
            const dy = my - base.y;
            const L = Math.hypot(dx, dy);
            if (L < CELL) return (room = { ...base });
            const rot = Math.round((Math.atan2(-dx, dy) * 180) / Math.PI / 90) * 90;
            const d = hullDims({ ...base, n: 0 });
            room = { ...base, rot: ((rot % 360) + 360) % 360, n: Math.max(0, Math.min(30, Math.round((L - d.bowLen - d.sternLen) / (2 * CELL)))) };
          },
          preview: (c, px) => {
            c.fillStyle = 'rgba(255,213,74,.25)';
            c.strokeStyle = '#ffd54a';
            c.lineWidth = 2 * px;
            shapePath(c, roomShape(room));
            c.fill();
            c.stroke();
          },
          up: () => {
            const id = uid();
            scene.rooms.push({ id, ...room });
            sel = { type: 'room', id };
            setTool('select');
            sel = { type: 'room', id };
            commit();
            renderSide();
          },
        };
      }
      if (tool === 'room') {
        const x0 = snap(x);
        const y0 = snap(y);
        let room = null;
        return {
          move: (mx, my) => {
            if (opt.room === 'circle') {
              const r = Math.max(HALF, snap(Math.hypot(mx - x0, my - y0)));
              room = { k: 'circle', cx: x0, cy: y0, r };
            } else {
              const x1 = snap(mx);
              const y1 = snap(my);
              room = Math.abs(x1 - x0) >= HALF && Math.abs(y1 - y0) >= HALF ? { k: 'rect', x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) } : null;
            }
          },
          preview: (c, px) => {
            if (!room) return;
            c.fillStyle = 'rgba(255,213,74,.25)';
            c.strokeStyle = '#ffd54a';
            c.lineWidth = 2 * px;
            shapePath(c, roomShape(room));
            c.fill();
            c.stroke();
          },
          up: () => {
            if (!room) return;
            const id = uid();
            scene.rooms.push({ id, ...room, floor: opt.floor, ...(opt.open ? { open: true } : {}), ...(opt.ruin ? { ruin: true } : {}), ...(opt.timber ? { timber: true } : {}), ...(opt.rail && !opt.open ? { wall: 'rail' } : {}), ...(opt.thickRoom > 0 && !opt.open && !opt.rail && !opt.timber && room.k !== 'hull' ? { thick: opt.thickRoom } : {}) });
            sel = { type: 'room', id };
            commit();
            renderSide();
          },
        };
      }
      if (tool === 'floor') {
        const r = roomAt(scene.rooms, x, y);
        if (r && r.floor !== opt.floor) {
          r.floor = opt.floor;
          commit();
        }
        return null;
      }
      if (tool === 'wall') {
        if (opt.wallShape === 'round') {
          // Rundmauer: vom Mittelpunkt aus aufziehen – ein Ring aus Bögen, an jeder Fuge ein Turm
          const c0 = grabPoint(x, y);
          let R = 0;
          return {
            move: (mx, my) => (R = snap(Math.hypot(mx - c0[0], my - c0[1]))),
            preview: (c, px) => {
              if (!R) return;
              c.strokeStyle = '#ffd54a';
              c.lineWidth = 5 * px;
              c.beginPath();
              c.arc(c0[0], c0[1], R, 0, 7);
              c.stroke();
            },
            up: () => {
              if (R < CELL) return;
              scene.walls.push(...roundWalls(c0, R, opt.wall).map((q) => ({ ...q, ...wallThickOpt() })));
              commit();
            },
          };
        }
        // Mauerzug: Klick für Klick weiter vom letzten Punkt; Ziehen zieht eine einzelne Strecke. Ein Klick auf den
        // letzten Punkt (Doppelklick) oder Esc/Enter beendet den Zug, ein Klick auf den Anfang schließt den Ring.
        // Neue Mauern rasten an vorhandenen Mauerenden (Türmen) ein; gebogen schließt jede Strecke glatt an.
        let p = grabPoint(x, y);
        // Fangbereich in Bildschirmpixeln: mit dem Finger trifft man den Punkt sonst kaum
        const near = (q) => Math.hypot(q[0] - x, q[1] - y) < 16 / view.k;
        if (chain && near(chain.last)) {
          chain = null;
          renderSide();
          draw();
          return null;
        }
        if (chain && near(chain.start)) p = chain.start;
        const chained = !!chain;
        const from = chain || { last: p, dir: p.dir };
        let w = chainWall(from, p);
        return {
          move: (mx, my) => (w = chainWall(from, grabPoint(mx, my))),
          preview: (c, px) => {
            c.strokeStyle = '#ffd54a';
            c.lineWidth = 5 * px;
            c.beginPath();
            wallPoints(w).forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy)));
            c.stroke();
          },
          up: () => {
            if (Math.hypot(w.x2 - w.x1, w.y2 - w.y1) < HALF) {
              // Klick ohne Ziehen: hier beginnt ein Zug (an einem Mauerende in dessen Richtung weiter)
              if (!chain) chain = { start: p, last: p, dir: p.dir };
              renderSide();
              return draw();
            }
            scene.walls.push({ id: uid(), ...w, kind: opt.wall, ...wallThickOpt() });
            // Nur ein angefangener Zug geht weiter – eine einzeln gezogene Wand bleibt für sich
            if (chained) {
              const end = [w.x2, w.y2];
              // Ring geschlossen? Dann ist der Zug fertig
              chain = end[0] === chain.start[0] && end[1] === chain.start[1] ? null : { start: chain.start, last: end, dir: wallEndDir(w) };
              if (!chain) renderSide();
            }
            commit();
          },
        };
      }
      if (tool === 'label') {
        prompt2(tr('Name auf der Karte'), '', { ok: tr('Beschriften') }).then((text) => {
          if (!text) return;
          const id = uid();
          scene.labels.push({ id, x: Math.round(x), y: Math.round(y), text, size: opt.labelSize, kind: opt.labelKind });
          sel = { type: 'label', id };
          setTool('select');
          sel = { type: 'label', id };
          commit();
          renderSide();
        });
        return null;
      }
      if (tool === 'opening') {
        const o = openingAt(x, y, opt.opening);
        if (!o) return toast(tr('Türen und Fenster sitzen auf einer Wand – erst einen Raum oder eine Wand anlegen.')), null;
        if (o.bad) return toast(opt.opening === 'gate' ? tr('Für ein Tor ist dieses Mauerstück zu kurz oder zu stark gebogen.') : tr('Dieses Wandstück ist dafür zu kurz.')), null;
        scene.openings.push({ id: uid(), k: opt.opening, x: Math.round(o.x), y: Math.round(o.y), a: Math.round(o.a * 1000) / 1000, w: o.w });
        commit();
        return null;
      }
      if (tool === 'object') {
        const def = CATALOG[opt.obj];
        used(opt.obj);
        scene.objects.push({ id: uid(), ...ghostObj(Math.round(x), Math.round(y)), s: def.size ? Math.round((0.8 + Math.random() * 0.5) * zoomOf() * 100) / 100 : def.scalable ? Math.round((0.85 + Math.random() * 0.4) * (smallThing(opt.obj) ? zoomOf() : 1) * 100) / 100 : smallThing(opt.obj) ? zoomOf() : 1 });
        nextGhost();
        commit();
        return null;
      }
      if (tool === 'fill') {
        let shape = null;
        return {
          move: (mx, my) => {
            if (opt.fillShape === 'rect') shape = { k: 'rect', x: Math.min(x, mx), y: Math.min(y, my), w: Math.abs(mx - x), h: Math.abs(my - y) };
            else {
              const r = Math.hypot(mx - x, my - y);
              shape = { k: 'ellipse', cx: x, cy: y, rx: r, ry: r };
            }
          },
          preview: (c, px) => {
            if (!shape) return;
            c.fillStyle = 'rgba(120,200,110,.2)';
            c.strokeStyle = '#bfe7a8';
            c.lineWidth = 2 * px;
            shapePath(c, shape);
            c.fill();
            c.stroke();
          },
          up: () => {
            const [, , bw, bh] = shape ? shapeBox(shape) : [0, 0, 0, 0];
            if (bw < 60 || bh < 60) return;
            for (const k of Object.keys(shape)) if (k !== 'k') shape[k] = Math.round(shape[k]);
            const f = { id: uid(), kind: opt.fill, density: opt.density, seed: Math.floor(Math.random() * 1e9), shape };
            scene.fills.push(f);
            refill(f);
            sel = { type: 'fill', id: f.id };
            commit();
            renderSide();
          },
        };
      }
      return null;
    }
    /** Inhalt eines Füllbereichs (neu) erzeugen – nur auf freiem Boden. */
    function refill(f, quiet = false) {
      scene.objects = scene.objects.filter((o) => o.fill !== f.id);
      // Gelände und Gebäude aktuell, damit das Streuen weiß, wo Platz ist – nur diese beiden Ebenen (zwischengespeichert);
      // das ganze Bild samt Gegenständen neu zu zeichnen kostete bei großen Städten je Füllbereich über eine halbe Sekunde
      renderer.renderTerrain(scene);
      renderer.renderBuild(scene);
      // Wo schon etwas steht (Häuser, Möbel, andere Bäume), bleibt frei
      const taken = scene.objects.map((o) => {
        const sp = sprite(o, biomeOf(scene), 1);
        return sp && sp.layer !== 'rug' ? [o.x, o.y, CATALOG[o.t].size ? sp.w / 2 : Math.max(sp.w, sp.h) * 0.62] : null;
      }).filter(Boolean);
      const z = zoomOf();
      // Häuser weichen den Grundflächen gesetzter Gebäude und anderer Häuser aus (mit etwas Abstand)
      const rects = f.kind !== 'houses' ? [] : scene.objects.map((o) => {
        const sp = sprite(o, biomeOf(scene), 1);
        return sp && sp.layer !== 'rug' && !CATALOG[o.t].size ? { x: o.x, y: o.y, hw: sp.w / 2 + 6, hh: sp.h / 2 + 6, rot: o.rot || 0 } : null;
      }).filter(Boolean);
      const free = (x, y, r, t, foot) => renderer.blocked(scene, x, y, r, t, foot) || (foot ? foot.some(([px, py]) => inRects(rects, px, py)) || rects.some((q) => inRects([{ x, y, hw: r, hh: r * 0.6, rot: 0 }], q.x, q.y)) : taken.some(([ox, oy, or]) => Math.hypot(ox - x, oy - y) < (or + r) * 0.7));
      // Häuser haben ihre eigene Größe; Bäume, Büsche und Felsen richten sich nach dem Maßstab der Karte
      const made = f.kind === 'houses' ? scatterHouses(f, free, [...cutStreets(scene.roads || []), ...cutStreets(scene.paths || [])], { tree: z }) : scatter(f, CELL * z, free);
      if (f.kind !== 'houses') for (const o of made) o.s = Math.round(o.s * z * 100) / 100;
      scene.objects.push(...made);
      if (!made.length && !quiet) toast(tr('Hier ist kein freier Boden zum Füllen.'));
    }

    function startSelect(x, y, e) {
      // Griffe des gewählten Raums zuerst
      const cur = find(sel);
      if (cur && sel.type === 'room') {
        const hs = handles(cur);
        const i = hs.findIndex(([hx, hy]) => Math.hypot(hx - x, hy - y) < 12 / view.k);
        if (i >= 0) {
          const fixed = cur.k === 'circle' ? null : hs[(i + 2) % 4];
          let moved = false;
          return {
            move: (mx, my) => {
              moved = true;
              if (cur.k === 'circle') cur.r = Math.max(HALF, snap(Math.hypot(mx - cur.cx, my - cur.cy)));
              else {
                const nx = snap(mx);
                const ny = snap(my);
                if (Math.abs(nx - fixed[0]) < HALF || Math.abs(ny - fixed[1]) < HALF) return;
                Object.assign(cur, { x: Math.min(nx, fixed[0]), y: Math.min(ny, fixed[1]), w: Math.abs(nx - fixed[0]), h: Math.abs(ny - fixed[1]) });
              }
              recompose();
            },
            up: () => moved && commit(),
          };
        }
      }
      const hit = pick(x, y);
      const same = (a, b) => a.type === b.type && a.id === b.id;
      if (hit && (e?.shiftKey || opt.multiSel)) {
        // Umschalt-Klick (oder Schalter „Mehrfach“): Element zur Auswahl dazunehmen oder wieder herausnehmen
        const one = { type: hit.type, id: hit.id };
        let group = multi.length ? multi : sel ? [sel] : [];
        group = group.some((g) => same(g, one)) ? group.filter((g) => !same(g, one)) : [...group, one];
        setSelection(group);
        return null;
      }
      if (hit && multi.some((g) => same(g, hit))) {
        // Gruppe gemeinsam ziehen
        const mv = movers(multi);
        const grid = mv.rooms.size || mv.walls.size;
        let done = [0, 0];
        let moved = false;
        return {
          move: (mx, my) => {
            let dx = mx - x;
            let dy = my - y;
            if (!moved && Math.hypot(dx, dy) < 4 / view.k) return;
            moved = true;
            if (grid) [dx, dy] = [snap(dx), snap(dy)];
            shiftMovers(mv, Math.round(dx - done[0]), Math.round(dy - done[1]));
            done = [Math.round(dx), Math.round(dy)];
            if (slow) draw();
            else recompose();
          },
          up: () => moved && commit(),
        };
      }
      if (!hit) {
        // Rahmen auf freier Fläche: alles darin auswählen
        let box = null;
        return {
          move: (mx, my) => (box = [Math.min(x, mx), Math.min(y, my), Math.max(x, mx), Math.max(y, my)]),
          preview: (c, px) => {
            if (!box) return;
            c.fillStyle = 'rgba(255,213,74,.12)';
            c.strokeStyle = '#ffd54a';
            c.lineWidth = 1.5 * px;
            c.setLineDash([6 * px, 4 * px]);
            c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
            c.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
            c.setLineDash([]);
          },
          up: () => {
            if (!box || (box[2] - box[0] < 6 / view.k && box[3] - box[1] < 6 / view.k)) return setSelection([]);
            const inBox = (px2, py2) => px2 >= box[0] && px2 <= box[2] && py2 >= box[1] && py2 <= box[3];
            const group = [];
            // Füllbereiche zählen als Ganzes; ihre Bäume und Häuser kommen dann nicht einzeln in die Auswahl
            const fills = new Set();
            for (const f of scene.fills) {
              const [fx, fy, fw, fh] = shapeBox(f.shape);
              if (inBox(fx + fw / 2, fy + fh / 2)) (fills.add(f.id), group.push({ type: 'fill', id: f.id }));
            }
            for (const o of scene.objects) if (!fills.has(o.fill) && inBox(o.x, o.y)) group.push({ type: 'object', id: o.id });
            for (const l of scene.labels || []) if (inBox(l.x, l.y)) group.push({ type: 'label', id: l.id });
            for (const o of scene.openings) if (inBox(o.x, o.y)) group.push({ type: 'opening', id: o.id });
            for (const w of scene.walls) if (inBox((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2)) group.push({ type: 'wall', id: w.id });
            for (const f of scene.fields || []) if (f.pts.every(([qx, qy]) => inBox(qx, qy))) group.push({ type: 'field', id: f.id });
            for (const r of scene.rooms) if (inBox(...roomMid(r))) group.push({ type: 'room', id: r.id });
            setSelection(group);
          },
        };
      }
      multi = [];
      sel = hit && { type: hit.type, id: hit.id };
      renderSide();
      const it = find(sel);
      if (!it) return null;
      const orig = JSON.stringify(it);
      const o0 = JSON.parse(orig);
      const members = sel.type === 'fill' ? scene.objects.filter((o) => o.fill === it.id).map((o) => [o, o.x, o.y]) : [];
      // Raum: Türen, Fenster, Innenwände und Einrichtung wandern mit
      const att = sel.type === 'room' || sel.type === 'wall' ? attached(it, sel.type) : { points: [], walls: [] };
      const att0 = { points: att.points.map((o) => [o, o.x, o.y]), walls: att.walls.map((w) => [w, w.x1, w.y1, w.x2, w.y2]), rooms: (att.rooms || []).map((q) => [q, JSON.parse(JSON.stringify(q))]) };
      let moved = false;
      return {
        move: (mx, my) => {
          let dx = mx - x;
          let dy = my - y;
          if (!moved && Math.hypot(dx, dy) < 4 / view.k) return;
          moved = true;
          if (sel.type === 'object' && CATALOG[it.t]?.snap && !noSnap) {
            // Burgteile rasten beim Verschieben an der Mauer ein (Alt hält das Einrasten an)
            const sn = snapModule(it.t, o0.x + dx, o0.y + dy, it.rot || 0, it);
            Object.assign(it, sn || { x: Math.round(o0.x + dx), y: Math.round(o0.y + dy) });
          } else if (sel.type === 'object' || sel.type === 'label') Object.assign(it, { x: Math.round(o0.x + dx), y: Math.round(o0.y + dy) });
          else if (sel.type === 'room') {
            dx = snap(dx);
            dy = snap(dy);
            if (it.k === 'circle') Object.assign(it, { cx: o0.cx + dx, cy: o0.cy + dy });
            else Object.assign(it, { x: o0.x + dx, y: o0.y + dy });
            for (const [o, ox, oy] of att0.points) Object.assign(o, { x: ox + dx, y: oy + dy });
            for (const [w, x1, y1, x2, y2] of att0.walls) Object.assign(w, { x1: x1 + dx, y1: y1 + dy, x2: x2 + dx, y2: y2 + dy });
            for (const [q, q0] of att0.rooms) q.k === 'circle' ? Object.assign(q, { cx: q0.cx + dx, cy: q0.cy + dy }) : Object.assign(q, { x: q0.x + dx, y: q0.y + dy });
          } else if (sel.type === 'wall') {
            dx = snap(dx);
            dy = snap(dy);
            Object.assign(it, { x1: o0.x1 + dx, y1: o0.y1 + dy, x2: o0.x2 + dx, y2: o0.y2 + dy });
            for (const [o, ox, oy] of att0.points) Object.assign(o, { x: ox + dx, y: oy + dy });
          } else if (sel.type === 'opening') {
            const w = wallAt(mx, my);
            if (!w) return;
            let a = w.a;
            while (a > Math.PI / 2) a -= Math.PI;
            while (a <= -Math.PI / 2) a += Math.PI;
            Object.assign(it, { x: Math.round(w.x), y: Math.round(w.y), a: Math.round(a * 1000) / 1000 });
          } else if (sel.type === 'fill') {
            const s = it.shape;
            if (s.k === 'rect') Object.assign(s, { x: Math.round(o0.shape.x + dx), y: Math.round(o0.shape.y + dy) });
            else if (s.k === 'poly') s.pts = o0.shape.pts.map(([qx, qy]) => [Math.round(qx + dx), Math.round(qy + dy)]);
            else Object.assign(s, { cx: Math.round(o0.shape.cx + dx), cy: Math.round(o0.shape.cy + dy) });
            for (const [o, ox, oy] of members) Object.assign(o, { x: Math.round(ox + dx), y: Math.round(oy + dy) });
          } else if (sel.type === 'field') {
            it.pts = o0.pts.map(([qx, qy]) => [Math.round(qx + dx), Math.round(qy + dy)]);
          }
          if (slow) {
            ghost = sel.type === 'object' ? it : null;
            draw();
          } else recompose();
        },
        up: () => {
          ghost = null;
          // ein Schiff zieht seine Decks auf den anderen Stockwerken mit
          if (moved && sel.type === 'room' && it.k === 'hull') shiftShipFloors(o0, it.x - o0.x, it.y - o0.y);
          if (moved && sel.type === 'object' && it.ship) leaveShip(it);
          if (moved && JSON.stringify(it) !== orig) commit();
        },
      };
    }
    // Zuletzt benutzte Gegenstände – je Gerät gemerkt
    const RECENT = 'mb:recent';
    let recent = [];
    try {
      recent = JSON.parse(localStorage.getItem(RECENT) || '[]').filter((t) => CATALOG[t] || isPackPiece(t));
    } catch {
      /* ohne Speicher eben ohne Liste */
    }
    function used(t) {
      recent = [t, ...recent.filter((x) => x !== t)].slice(0, 8);
      try {
        localStorage.setItem(RECENT, JSON.stringify(recent));
      } catch {
        /* voll oder gesperrt */
      }
    }
    /**
     * Raum nach einem Thema einrichten (oder mit theme = '' wieder leeren). Die erzeugten Stücke gehören zum Raum:
     * „Neu würfeln“ ersetzt sie, alles andere im Raum bleibt stehen und wird umstellt.
     */
    /**
     * Raum einrichten. theme: Name eines Themas, 'custom' (eigene Regeltabelle in room.themeDef, z. B. von der KI) oder
     * leer (Einrichtung entfernen). quiet: ohne Meldung und ohne eigenen Schritt im Verlauf.
     */
    /** Mitte der nächsten Küche im Stockwerk (dorthin rückt der Tresen) oder null. */
    function kitchenNear(room) {
      const isKitchen = (r) => r !== room && (r.theme === 'kitchen' || (r.theme === 'custom' && ['wall', 'center'].some((k) => (r.themeDef?.[k] || []).some((e) => e[0] === 'stove'))));
      const [cx, cy] = roomMid(room);
      const k = scene.rooms.filter(isKitchen).map(roomMid).sort((p, q) => Math.hypot(p[0] - cx, p[1] - cy) - Math.hypot(q[0] - cx, q[1] - cy))[0];
      return k || null;
    }
    function furnishRoom(room, theme, reroll = true, quiet = false) {
      scene.objects = scene.objects.filter((o) => o.theme !== room.id);
      room.theme = theme || undefined;
      if (theme !== 'custom') (delete room.themeDef, delete room.themeName);
      if (!theme) return quiet ? null : commit();
      if (reroll || !room.themeSeed) room.themeSeed = Math.floor(Math.random() * 1e9);
      const B = biomeOf(scene);
      const box = (t) => {
        const sp = sprite({ t, v: 0, s: 1, rot: 0 }, B, 1);
        return sp ? [sp.w, sp.h] : [60, 60];
      };
      const outline = buildingOutline(scene.rooms);
      const taken = scene.objects.filter((o) => inRoom(room, o.x, o.y) && CATALOG[o.t] && CATALOG[o.t].layer !== 'rug').map((o) => {
        const [w, h2] = box(o.t);
        return { x: o.x, y: o.y, hw: w / 2 + 4, hh: h2 / 2 + 4, rot: o.rot || 0 };
      });
      const made = furnish(room, theme === 'custom' ? room.themeDef : theme, room.themeSeed, {
        size: box,
        known: (t) => !!CATALOG[t] && !CATALOG[t].size,
        openings: scene.openings,
        walls: scene.walls.flatMap((w) => {
          const t = w.kind === 'rampart' ? 15 : w.kind === 'stone' ? 7 : w.kind === 'palisade' ? 8 : 4;
          const pts = wallPoints(w);
          return pts.slice(1).map((q, i) => [...pts[i], ...q, t]);
        }),
        isWall: (x, y) => (nearestWall(outline, scene.walls, x, y)?.d ?? 99) < 6,
        taken,
        toward: kitchenNear(room),
      });
      for (const o of made) scene.objects.push({ id: uid(), s: 1, ...o, theme: room.id });
      if (quiet) return made.length;
      if (!made.length) toast(tr('Der Raum ist zu klein oder zu voll für diese Einrichtung.'));
      commit();
      return made.length;
    }

    // --- Sprachmodell: Räume einrichten, ganze Karten entwerfen ---------------------------------------------------------
    /** Was die KI in einen Raum stellen darf: Möbel, Waren, Dungeon- und Schiffsteile (kein Brunnen, kein Karren). */
    const indoorItem = (t) => !!CATALOG[t] && !CATALOG[t].size && (['furniture', 'goods', 'dungeon', 'ship'].includes(CATALOG[t].cat) || !!PLACE[t]);
    let aiBusy = false;
    /** Führt eine Anfrage an das Sprachmodell aus; währenddessen steht in der Statuszeile, was geschieht. */
    async function withAi(label, run) {
      if (aiBusy) return toast(tr('Die KI arbeitet noch.'));
      aiBusy = true;
      status.textContent = label;
      const note = h('div.mb-ai-busy', icon('sparkles'), ` ${label}`);
      stage.append(note);
      try {
        await run(await import('./mb-ai.js'));
      } catch (err) {
        toast(err.message || String(err), 6000);
      } finally {
        aiBusy = false;
        note.remove();
        if (status.textContent === label) status.textContent = '';
      }
    }
    /** Einen Raum nach einer Beschreibung von der KI einrichten lassen. */
    async function aiFurnish(room) {
      const wish = await prompt2(tr('Was ist das für ein Raum? (z. B. „Alchemistenlabor nach einer Explosion“)'), room.themeName || '', { ok: tr('Raum einrichten') });
      if (!wish) return;
      await withAi(tr('Die KI richtet den Raum ein …'), async ({ aiFurniture }) => {
        const size = room.k === 'circle' ? [Math.round((2 * room.r) / CELL), Math.round((2 * room.r) / CELL)] : [Math.round(room.w / CELL), Math.round(room.h / CELL)];
        const def = themeFromPlan(await aiFurniture(wish, size), indoorItem);
        if (!def) throw new Error(tr('Die KI hat nichts Passendes aus dem Katalog gewählt – bitte noch einmal versuchen.'));
        // der Raum kann inzwischen gelöscht oder das Stockwerk gewechselt sein
        if (!scene.rooms.includes(room)) return;
        room.themeDef = def;
        room.themeName = wish.slice(0, 80);
        furnishRoom(room, 'custom');
        renderSide();
      });
    }
    /** Bauplan der KI als Szene übernehmen: Räume und Gelände anlegen, Füllbereiche füllen, Räume einrichten. */
    function applyPlan(plan) {
      // Generator: die KI wählt nur Art und Eckdaten, gebaut wird nach den Regeln des Generators
      const gen = typeof plan.generate === 'string' ? { kind: plan.generate } : plan.generate;
      const alias = gen && typeof gen === 'object' ? genAlias(gen.kind) : null;
      if (alias) {
        const { kind: _raw, ...given } = gen;
        // was das Wort meint („village“ → Größe Dorf), überschreibt aber keine ausdrückliche Angabe
        const params = { ...alias.preset, ...given };
        if (plan.biome && params.biome == null) params.biome = plan.biome;
        if (alias.kind === 'settlement' && !params.name) params.name = plan.name || '';
        return generateMap(alias.kind, params).then(() => ({ scene: root, rooms: [] }));
      }
      // Generator gewünscht, aber unbekannte Art und keine eigenen Räume: nichts ersetzen, lieber melden
      if (plan.generate && ![plan.rooms, plan.objects, plan.areas, plan.grounds].some((l) => Array.isArray(l) && l.length)) throw new Error(tr('Die KI hat eine unbekannte Kartenart gewählt – bitte noch einmal versuchen.'));
      // ältere Form: nur die Eckdaten einer Siedlung
      if (plan.settlement && typeof plan.settlement === 'object') {
        const params = { ...plan.settlement, biome: PLAN_BIOMES_SETTLE.includes(plan.biome) ? plan.biome : 'meadow', name: plan.settlement.name || plan.name || '' };
        // erst nach dem Erzeugen zurückmelden (aiMap prüft, ob etwas entstanden ist)
        return generateMap('settlement', params).then(() => ({ scene: root, rooms: [] }));
      }
      const made = planToScene(plan, { known: (t) => !!CATALOG[t], sized: (t) => !!CATALOG[t]?.size, indoor: indoorItem, floors: FLOORS, themes: Object.keys(THEMES), uid, seed: Math.floor(Math.random() * 1e9), natureScale: plan.scale === 'overview' ? SCALES.overview : 1, small: (t) => !['building', 'fortress'].includes(CATALOG[t]?.cat) });
      root = made.scene;
      floor = 0;
      link();
      sel = null;
      multi = [];
      chain = null;
      syncTop();
      for (const f of root.fills) refill(f, true);
      // erst alle Themen setzen (der Tresen sucht die Küche), dann einrichten
      const todo = [];
      for (const t of made.rooms) {
        const room = root.rooms.find((r) => r.id === t.id);
        if (!room) continue;
        if (t.def) (room.themeDef = t.def), (room.themeName = t.name || tr('KI-Entwurf'));
        room.theme = t.def ? 'custom' : t.theme;
        todo.push(room);
      }
      for (const room of todo) furnishRoom(room, room.theme, true, true);
      commit();
      fit();
      renderSide();
      return made;
    }
    /**
     * Karte erzeugen (gen/index.js): Art und Eckdaten im Dialog wählen, die Szene ersetzt den Inhalt (Strg+Z
     * rückgängig). Erneut erzeugen mit denselben Eckdaten ergibt eine andere Variante.
     */
    let lastGenKind = 'settlement';
    const genLast = {};
    async function generateMap(kind, params) {
      if (aiBusy && !params) return toast(tr('Die KI arbeitet gerade – bitte warten, bis der Entwurf fertig ist.'));
      if (!params) {
        const pick = await askGenerate(lastGenKind, genLast);
        if (!pick) return;
        ({ kind, params } = pick);
      }
      lastGenKind = kind;
      genLast[kind] = params;
      status.textContent = tr('Karte entsteht …');
      await new Promise((r) => setTimeout(r, 30)); // Hinweis erst zeigen, dann rechnen
      try {
        root = await generateScene(kind, params);
        floor = 0;
        link();
        sel = null;
        multi = [];
        chain = null;
        syncTop();
        populate();
        commit();
        fit();
        renderSide();
      } catch (err) {
        // vom Knopf aus: Fehler zeigen (der KI-Weg meldet über withAi selbst)
        if (!aiBusy) toast(err.message || String(err), 6000);
        else throw err;
      } finally {
        if (status.textContent === tr('Karte entsteht …')) status.textContent = '';
      }
    }
    /** Nach dem Erzeugen: leere Füllbereiche füllen, gemeldete Räume nach Thema einrichten. */
    function populate() {
      for (const f of root.fills) if (!root.objects.some((o) => o.fill === f.id)) refill(f, true);
      const todo = (root._furnish || []).map((t) => [root.rooms.find((r) => r.id === t.id), t.theme]).filter(([r, t]) => r && THEMES[t]);
      delete root._furnish;
      for (const [room, theme] of todo) room.theme = theme;
      for (const [room, theme] of todo) furnishRoom(room, theme, true, true);
    }
    /** Ganze Karte von der KI entwerfen lassen (ersetzt den Inhalt; mit Strg+Z rückgängig). */
    async function aiMap(wish) {
      wish ||= await askWish();
      if (!wish) return;
      await withAi(tr('Die KI entwirft die Karte …'), async ({ aiPlan }) => {
        const plan = await aiPlan(wish);
        const made = await applyPlan(plan);
        if (!made.scene.rooms.length && !made.scene.cave.length && !made.scene.objects.length && !made.scene.fills.length) toast(tr('Der Entwurf der KI war leer – bitte noch einmal versuchen oder genauer beschreiben.'), 6000);
        else if (plan.name && /^(Neue Karte|New map)$/i.test(S().maps[mapId]?.name || '')) sync.set(['maps', mapId, 'name'], String(plan.name).slice(0, 60));
      });
    }
    /** Auswahl setzen: kein, ein oder mehrere Elemente. */
    function setSelection(group) {
      multi = group.length > 1 ? group : [];
      sel = group.length === 1 ? group[0] : null;
      renderSide();
      draw();
    }
    /** Alles, was mit einer Auswahl wandert – jedes Stück nur einmal, auch wenn ein Raum samt Einrichtung gewählt ist. */
    function movers(group) {
      const mv = { pts: new Set(), rooms: new Set(), walls: new Set(), shapes: new Set(), fields: new Set() };
      for (const g of group) {
        const it = find(g);
        if (!it) continue;
        // In einer Gruppe wandert eine Tür oder ein Fenster nur mit der Wand, an der sie sitzt – allein mitgezogen
        // läge sie danach mitten im Raum
        if (g.type === 'opening' && group.length > 1) continue;
        if (g.type === 'room') mv.rooms.add(it);
        else if (g.type === 'wall') mv.walls.add(it);
        else if (g.type === 'fill') mv.shapes.add(it.shape);
        else if (g.type === 'field') mv.fields.add(it);
        else mv.pts.add(it);
        const att = attached(it, g.type);
        att.points.forEach((q) => mv.pts.add(q));
        att.walls.forEach((q) => mv.walls.add(q));
        (att.rooms || []).forEach((q) => mv.rooms.add(q));
      }
      return mv;
    }
    function shiftMovers(mv, dx, dy) {
      if (!dx && !dy) return;
      for (const o of mv.pts) Object.assign(o, { x: o.x + dx, y: o.y + dy });
      for (const r of mv.rooms) {
        if (r.k === 'hull') shiftShipFloors({ ...r }, dx, dy);
        if (r.k === 'circle') Object.assign(r, { cx: r.cx + dx, cy: r.cy + dy });
        else Object.assign(r, { x: r.x + dx, y: r.y + dy });
      }
      for (const w of mv.walls) Object.assign(w, { x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy });
      for (const sh of mv.shapes) moveShape(sh, dx, dy);
      for (const f of mv.fields) f.pts = f.pts.map(([x, y]) => [x + dx, y + dy]);
    }
    /** Auswahl samt Anhang als eigenständige Daten (für Verdoppeln und die Zwischenablage). */
    function snapshot(group) {
      const out = { objects: [], rooms: [], walls: [], openings: [], fills: [], labels: [], fields: [] };
      const seen = new Set();
      const add = (key, it) => {
        if (seen.has(it)) return;
        seen.add(it);
        out[key].push(JSON.parse(JSON.stringify(it)));
      };
      for (const g of group) {
        const it = find(g);
        if (!it) continue;
        if (g.type === 'opening' && group.length > 1) continue; // kommt nur mit ihrer Wand mit
        add({ object: 'objects', room: 'rooms', wall: 'walls', opening: 'openings', fill: 'fills', label: 'labels', field: 'fields' }[g.type], it);
        const att = attached(it, g.type);
        for (const q of att.points) add(scene.objects.includes(q) ? 'objects' : scene.openings.includes(q) ? 'openings' : 'labels', q);
        for (const q of att.walls) add('walls', q);
        for (const q of att.rooms || []) add('rooms', q);
      }
      return out;
    }
    /** Daten aus snapshot() um (dx, dy) versetzt in die Szene einfügen; liefert die neue Auswahl. */
    function insert(data, dx, dy) {
      const group = [];
      const fills = new Map();
      // Füllbereiche gibt es nur im Erdgeschoss; ihr Inhalt kommt oben als einzelne Stücke an
      for (const f of floor ? [] : data.fills || []) {
        const id = uid();
        fills.set(f.id, id);
        const sh = f.shape;
        moveShape(sh, dx, dy);
        scene.fills.push({ ...f, id });
        group.push({ type: 'fill', id });
      }
      const rooms = new Map(); // alte → neue Kennung: die mitkopierte Einrichtung gehört zum neuen Raum
      for (const r of data.rooms || []) {
        const id = uid();
        rooms.set(r.id, id);
        scene.rooms.push(r.k === 'circle' ? { ...r, id, cx: r.cx + dx, cy: r.cy + dy } : { ...r, id, x: r.x + dx, y: r.y + dy });
        group.push({ type: 'room', id });
      }
      for (const w of data.walls || []) {
        const id = uid();
        scene.walls.push({ ...w, id, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy });
        group.push({ type: 'wall', id });
      }
      for (const o of data.openings || []) {
        const id = uid();
        scene.openings.push({ ...o, id, x: o.x + dx, y: o.y + dy });
        group.push({ type: 'opening', id });
      }
      for (const o of data.objects || []) {
        if (!CATALOG[o.t]) continue;
        const id = uid();
        const copy = { ...o, id, x: o.x + dx, y: o.y + dy };
        if (fills.has(o.fill)) copy.fill = fills.get(o.fill);
        else delete copy.fill;
        if (rooms.has(o.theme)) copy.theme = rooms.get(o.theme);
        else delete copy.theme;
        if (rooms.has(o.ship)) copy.ship = rooms.get(o.ship);
        else delete copy.ship;
        scene.objects.push(copy);
        if (!copy.fill) group.push({ type: 'object', id });
      }
      for (const l of data.labels || []) {
        const id = uid();
        scene.labels.push({ ...l, id, x: l.x + dx, y: l.y + dy });
        group.push({ type: 'label', id });
      }
      // Felder sind Gelände: nur im Erdgeschoss
      for (const f of floor ? [] : data.fields || []) {
        const id = uid();
        scene.fields.push({ ...f, id, pts: f.pts.map(([x, y]) => [x + dx, y + dy]), seed: Math.floor(Math.random() * 1e9) });
        group.push({ type: 'field', id });
      }
      return group;
    }
    const CLIP = 'mb:clip';
    /** Auswahl in die Zwischenablage (je Gerät gemerkt – so lässt sich auch in eine andere Karte einfügen). */
    function copySelection() {
      const group = multi.length ? multi : sel ? [sel] : [];
      if (!group.length) return;
      const data = snapshot(group);
      // Bezugspunkt: Mitte aller Stücke
      const pts = [...data.objects, ...data.openings, ...data.labels].map((o) => [o.x, o.y]).concat(data.rooms.map(roomMid), data.walls.map((w) => [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2]), data.fills.map((f) => { const b = shapeBox(f.shape); return [b[0] + b[2] / 2, b[1] + b[3] / 2]; }), (data.fields || []).map((f) => f.pts[0]));
      if (!pts.length) return;
      data.at = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length];
      try {
        localStorage.setItem(CLIP, JSON.stringify(data));
        toast(tr('{n} Elemente kopiert – mit Strg+V einfügen, auch in einer anderen Karte', { n: group.length }), 2500);
      } catch {
        toast(tr('Die Auswahl ist zu groß für die Zwischenablage.'));
      }
    }
    function paste() {
      let data = null;
      try {
        data = JSON.parse(localStorage.getItem(CLIP) || 'null');
      } catch {
        /* nichts Brauchbares */
      }
      if (!data?.at) return toast(tr('Die Zwischenablage ist leer – erst etwas auswählen und mit Strg+C kopieren.'));
      const { W, H } = sceneSize(scene);
      // Ziel: der Mauszeiger, aber immer in der Karte
      const [tx, ty] = (hover || [W / 2, H / 2]).map((v, i) => Math.max(40, Math.min((i ? H : W) - 40, v)));
      const grid = (data.rooms?.length || 0) + (data.walls?.length || 0) > 0;
      let dx = tx - data.at[0];
      let dy = ty - data.at[1];
      // Die ganze Gruppe soll in der Karte landen, nicht nur ihr Mittelpunkt
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      const grow = (x, y) => ((box[0] = Math.min(box[0], x)), (box[1] = Math.min(box[1], y)), (box[2] = Math.max(box[2], x)), (box[3] = Math.max(box[3], y)));
      for (const o of [...(data.objects || []), ...(data.openings || []), ...(data.labels || [])]) grow(o.x, o.y);
      for (const r of data.rooms || []) {
        const [bx, by, bw, bh] = roomBox(r);
        grow(bx, by);
        grow(bx + bw, by + bh);
      }
      for (const w of data.walls || []) (grow(w.x1, w.y1), grow(w.x2, w.y2));
      for (const f of data.fields || []) for (const [x, y] of f.pts) grow(x, y);
      for (const f of data.fills || []) {
        const b = shapeBox(f.shape);
        grow(b[0], b[1]);
        grow(b[0] + b[2], b[1] + b[3]);
      }
      if (box[2] >= box[0]) {
        // passt die Gruppe nicht ganz hinein, kommt sie mittig
        dx = box[2] - box[0] > W ? W / 2 - (box[0] + box[2]) / 2 : Math.max(-box[0], Math.min(W - box[2], dx));
        dy = box[3] - box[1] > H ? H / 2 - (box[1] + box[3]) / 2 : Math.max(-box[1], Math.min(H - box[3], dy));
      }
      dx = grid ? snap(dx) : Math.round(dx);
      dy = grid ? snap(dy) : Math.round(dy);
      if (tool !== 'select') setTool('select');
      const group = insert(data, dx, dy);
      commit();
      setSelection(group);
    }
    function remove() {
      if (multi.length) {
        for (const g of multi) {
          const it = find(g);
          if (!it) continue;
          const list = listOf(g.type);
          list.splice(list.indexOf(it), 1);
          if (g.type === 'fill') scene.objects = scene.objects.filter((o) => o.fill !== it.id);
          if (g.type === 'room') scene.objects = scene.objects.filter((o) => o.theme !== it.id);
        }
        multi = [];
        commit();
        return renderSide();
      }
      const it = find(sel);
      if (!it) return;
      const list = listOf(sel.type);
      list.splice(list.indexOf(it), 1);
      if (sel.type === 'fill') scene.objects = scene.objects.filter((o) => o.fill !== it.id);
      if (sel.type === 'room') scene.objects = scene.objects.filter((o) => o.theme !== it.id);
      sel = null;
      commit();
      renderSide();
    }
    function rotate(deg) {
      if (tool === 'object') {
        opt.rot = (opt.rot + deg + 360) % 360;
        return draw();
      }
      const it = find(sel);
      if (it && sel.type === 'room' && it.k === 'hull') return void (turnShip(it, deg > 0 ? 1 : -1) && commit());
      if (!it || (sel.type !== 'object' && sel.type !== 'label')) return;
      it.rot = ((it.rot || 0) + deg + 360) % 360;
      commit();
    }
    /** Gegenstand spiegeln (nicht bei Dächern und Türmen – deren Licht- und Schattenseite stünde sonst falsch). */
    function flip() {
      const it = find(sel);
      if (!it || sel.type !== 'object' || CATALOG[it.t].lit) return;
      it.flip = it.flip ? undefined : true;
      commit();
    }
    /** Gegenstand über (1) oder unter (-1) alle anderen legen. */
    function reorder(dir) {
      const it = find(sel);
      if (!it || sel.type !== 'object') return;
      scene.objects.splice(scene.objects.indexOf(it), 1);
      if (dir > 0) scene.objects.push(it);
      else scene.objects.unshift(it);
      commit();
    }
    /** Auswahl mit den Pfeiltasten schieben: Gegenstände ein halbes Feld (fein: 5 px), Räume und Wände ein ganzes (fein: ein halbes). */
    function nudge(ux, uy, fine) {
      if (multi.length) {
        const mv = movers(multi);
        const step = mv.rooms.size || mv.walls.size ? (fine ? HALF : CELL) : fine ? 5 : HALF;
        shiftMovers(mv, ux * step, uy * step);
        commit();
        return true;
      }
      const it = find(sel);
      if (!it || sel.type === 'opening') return false;
      const step = sel.type === 'object' || sel.type === 'fill' || sel.type === 'label' ? (fine ? 5 : HALF) : fine ? HALF : CELL;
      moveBy(it, sel.type, ux * step, uy * step);
      commit();
      return true;
    }
    /** Verschiebt ein Element; Räume nehmen Türen, Fenster, Innenwände und Einrichtung mit, Füllbereiche ihren Inhalt. */
    function moveBy(it, type, dx, dy, att = attached(it, type)) {
      if (type === 'object' || type === 'label') Object.assign(it, { x: it.x + dx, y: it.y + dy });
      else if (type === 'room') {
        if (it.k === 'circle') Object.assign(it, { cx: it.cx + dx, cy: it.cy + dy });
        else Object.assign(it, { x: it.x + dx, y: it.y + dy });
      } else if (type === 'wall') Object.assign(it, { x1: it.x1 + dx, y1: it.y1 + dy, x2: it.x2 + dx, y2: it.y2 + dy });
      else if (type === 'field') it.pts = it.pts.map(([qx, qy]) => [qx + dx, qy + dy]);
      else if (type === 'fill') {
        const sh = it.shape;
        moveShape(sh, dx, dy);
      }
      for (const o of att.points) Object.assign(o, { x: o.x + dx, y: o.y + dy });
      for (const w of att.walls) Object.assign(w, { x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy });
      for (const q of att.rooms || []) q.k === 'circle' ? Object.assign(q, { cx: q.cx + dx, cy: q.cy + dy }) : Object.assign(q, { x: q.x + dx, y: q.y + dy });
      if (type === 'room' && it.k === 'hull') shiftShipFloors({ ...it, x: it.x - dx, y: it.y - dy }, dx, dy);
    }
    /** Was an einem Element hängt und mitwandert. */
    function attached(it, type) {
      if (type === 'fill') return { points: scene.objects.filter((o) => o.fill === it.id), walls: [] };
      if (type === 'wall') return { points: scene.openings.filter((o) => (nearestWall({ segs: [it], arcs: [] }, [], o.x, o.y)?.d ?? 99) < 8), walls: [] };
      if (type !== 'room') return { points: [], walls: [] };
      if (it.k === 'hull') {
        const p = shipParts(scene, it);
        // Back und Achterdeck auf demselben Stockwerk gehören dazu
        const decks = scene.rooms.filter((q) => q !== it && q.k === 'hull' && sameShip(q, it));
        return { points: [...p.objects, ...p.openings, ...p.labels], walls: p.walls, rooms: [...p.rooms, ...decks] };
      }
      return {
        points: [...scene.objects.filter((o) => !o.fill && inRoom(it, o.x, o.y)), ...scene.openings.filter((o) => inRoom(it, o.x, o.y, -10))],
        walls: scene.walls.filter((w) => inRoom(it, w.x1, w.y1, -4) && inRoom(it, w.x2, w.y2, -4)),
      };
    }
    function duplicate() {
      if (multi.length || (sel && sel.type !== 'object')) {
        // Gruppe oder Raum/Wand/Füllbereich: samt Anhang ein Feld versetzt noch einmal
        const group = insert(snapshot(multi.length ? multi : [sel]), CELL, CELL);
        commit();
        return setSelection(group);
      }
      const it = find(sel);
      if (!it || sel.type !== 'object') return;
      const copy = { ...it, id: uid(), x: it.x + 30, y: it.y + 30 };
      delete copy.fill;
      scene.objects.push(copy);
      sel = { type: 'object', id: copy.id };
      commit();
    }

    // --- Seitenleiste: Einstellungen des Werkzeugs bzw. der Auswahl ---------------------------------------------------
    function setTool(t) {
      if ((floor > 0 && t === 'terrain') || (floor !== 0 && t === 'fill')) return toast(tr('Gelände und Füllbereiche gehören zum Erdgeschoss.'));
      tool = t;
      chain = null;
      if (t !== 'select') (sel = null), (multi = []);
      for (const b of toolbar.children) b.classList.toggle('active', b.dataset.tool === t);
      canvas.style.cursor = t === 'select' ? 'default' : 'crosshair';
      renderSide();
      draw();
    }
    const choice = (items, get, set) => h('div.mb-choice', items.map(([v, label]) => h('button.small', { class: get() === v ? 'active' : '', onclick: () => (set(v), renderSide(), draw()) }, label)));
    const floorPicker = (get, set) => h('div.mb-palette', FLOORS.map((f) => {
      const b = h('button', { class: get() === f ? 'active' : '', title: FLOOR_LABEL[f], onclick: () => (set(f), renderSide()) }, floorSwatch(f, biomeOf(scene)), h('span', FLOOR_LABEL[f]));
      return b;
    }));
    // Scrollstand der Seitenleiste je Werkzeug: Neuaufbau (nach Setzen, Auswahl, Rückgängig, Werkzeugwechsel …) lässt
    // die Liste stehen, wo sie war – auch nach dem Wechsel zu einem anderen Werkzeug und zurück. Im Objekt-Katalog hält
    // ein Anker-Knopf (oberster sichtbarer außerhalb „Zuletzt benutzt“) seine Stelle, auch wenn die Gruppe darüber wächst.
    const sideScroll = {};
    let sideKey = null;
    const sideKeyNow = () => (tool === 'select' ? `select:${multi.length ? 'multi' : sel ? `${sel.type}:${sel.id}` : ''}` : tool);
    const paletteBtn = (sec, obj) => side.querySelector(`.mb-palette[data-sec="${CSS.escape(sec)}"] button[data-obj="${CSS.escape(obj)}"]`);
    function sideAnchor() {
      const top = side.getBoundingClientRect().top;
      for (const b of side.querySelectorAll('.mb-palette:not([data-sec="recent"]) button[data-obj]')) {
        const r = b.getBoundingClientRect();
        if (r.bottom > top + 1) return { sec: b.closest('.mb-palette').dataset.sec, obj: b.dataset.obj, dy: r.top - top };
      }
      return null;
    }
    function saveSideScroll() {
      if (sideKey && side.isConnected && side.clientHeight) sideScroll[sideKey] = { top: side.scrollTop, anchor: sideAnchor() };
    }
    function restoreSideScroll() {
      const m = sideScroll[sideKey];
      if (!m || !side.isConnected) return;
      side.scrollTop = m.top;
      const b = m.anchor && paletteBtn(m.anchor.sec, m.anchor.obj);
      if (b) side.scrollTop += b.getBoundingClientRect().top - side.getBoundingClientRect().top - m.anchor.dy;
    }
    /**
     * Asset-Packs neu laden (Pack installiert, an/aus, entfernt – Meldung „packs“ vom Server oder eigenes Teil
     * hochgeladen): Katalog ersetzen, fehlende Teile als Platzhalter, Bild neu zusammensetzen.
     */
    async function reloadPacks(pick = null) {
      await loadPacks({ fresh: true });
      if (!root) return;
      ensurePieces(root);
      if (pick && CATALOG[pick]) opt.obj = pick;
      if (!CATALOG[opt.obj] || CATALOG[opt.obj].missing) opt.obj = 'tableRound';
      lowKey = null;
      if (el.isConnected) {
        renderSide();
        recompose();
      }
    }
    const onPacks = () => {
      if (!el.isConnected && started) return sync.socket?.off('packs', onPacks);
      reloadPacks();
    };
    let started = false;
    sync.socket?.on('packs', onPacks);
    // Bauplan von außen geändert (MCP-Schnittstelle, server/mcp.js): neu laden – rückgängig machbar wie jede Änderung
    const onScene = async (msg) => {
      if (!el.isConnected && started) return sync.socket?.off('scene', onScene);
      if (msg?.mapId !== mapId || !started) return;
      // während des Backens nicht dazwischenfunken: danach nachladen
      if (baking) return (reloadAfterBake = true);
      // Der Stand von außen gewinnt: ausstehendes Speichern verwerfen, laufendes abwarten (sonst überschriebe es ihn)
      save.cancel();
      await saving?.catch(() => {});
      let next;
      try {
        next = await api('GET', url);
      } catch {
        return;
      }
      if (!next || typeof next !== 'object' || !next.cols) return;
      root = next;
      chain = null;
      sel = null;
      multi = [];
      link();
      if (root._populate) {
        delete root._populate;
        populate();
        save();
      }
      history.splice(hIndex + 1);
      history.push(JSON.stringify(root));
      hIndex = history.length - 1;
      baked = false;
      status.textContent = tr('Gespeichert · Kartenbild noch nicht übernommen');
      undoBtn.disabled = hIndex <= 0;
      redoBtn.disabled = true;
      syncTop();
      renderSide();
      recompose();
      toast(tr('Der Bauplan wurde von außen geändert (MCP) und neu geladen.'), 4000);
    };
    sync.socket?.on('scene', onScene);
    let reloadAfterBake = false;
    async function ownPiece() {
      const res = await ownPieceDialog({ categories: Object.entries(CATEGORIES).filter(([k]) => !k.startsWith('pack:')) });
      if (res?.piece) await reloadPacks(`pack:${res.pack.id}/${res.piece}`);
    }
    function renderSide() {
      if (!scene) return;
      saveSideScroll();
      renderSideNow();
      sideKey = sideKeyNow();
      restoreSideScroll();
    }
    function renderSideNow() {
      const it = find(sel);
      const B = biomeOf(scene);
      const out = [];
      const title = (t) => h('div.section-title', t);
      const hint = (t) => h('p.small.muted', t);
      if (tool === 'select' && multi.length) {
        out.push(
          title(tr('{n} Elemente ausgewählt', { n: multi.length })),
          h('div.row', { style: { flexWrap: 'wrap', gap: '6px' } }, h('button.small', { title: tr('Verdoppeln (Strg+D)'), onclick: duplicate }, icon('copy'), tr(' Verdoppeln')), h('button.small', { title: tr('In die Zwischenablage (Strg+C)'), onclick: copySelection }, icon('clipboard'), tr(' Kopieren')), h('button.small.danger', { title: tr('Löschen (Entf)'), onclick: remove }, icon('trash'), tr(' Löschen'))),
          hint(tr('Ziehen verschiebt alles gemeinsam, die Pfeiltasten schieben. Räume nehmen ihre Türen und Einrichtung mit. Umschalt-Klick nimmt ein Stück dazu oder heraus.')),
          h('button.small', { onclick: () => setSelection([]) }, tr('Auswahl aufheben')),
        );
      } else if (tool === 'select') {
        if (!it) {
          const many = h('input', { type: 'checkbox', checked: !!opt.multiSel });
          many.addEventListener('change', () => (opt.multiSel = many.checked));
          out.push(
            h('div.row', { style: { flexWrap: 'wrap', gap: '6px', marginBottom: '6px' } }, h('label.inline.small', { title: tr('Jeder Klick nimmt ein Stück zur Auswahl dazu – für Geräte ohne Umschalt-Taste') }, many, tr('Mehrfach')), infoTip(tr('Jeder Klick nimmt ein Stück zur Auswahl dazu – für Geräte ohne Umschalt-Taste')), h('button.small', { title: tr('Aus der Zwischenablage einfügen (Strg+V)'), onclick: paste }, icon('clipboard'), tr(' Einfügen'))),
          );
          out.push(
            h('div.row', { style: { flexWrap: 'wrap', gap: '6px', marginBottom: '10px' } },
              h('button.small', { title: tr('Den Bauplan als Datei sichern – zum Aufbewahren oder für eine andere Kampagne'), onclick: () => downloadScene(root, S().maps[mapId]?.name) }, icon('download'), tr(' Bauplan sichern')),
              h('button.small', {
                title: tr('Einen gesicherten Bauplan laden – er ersetzt den Inhalt dieser Karte (mit Strg+Z rückgängig)'),
                onclick: async () => {
                  try {
                    const loaded = await uploadScene();
                    if (!loaded) return;
                    root = loaded;
                    floor = 0;
                    link();
                    sel = null;
                    syncTop();
                    commit();
                    fit();
                    renderSide();
                  } catch (err) {
                    toast(err.message, 4000);
                  }
                },
              }, icon('upload'), tr(' Bauplan laden')),
              !floor ? h('button.small', { title: tr('Reisekarte, Stadt, Dorf, Stadtviertel, Burg, Turm, Taverne, Schiff, Dungeon, Gruft, Höhle, Ruine oder Begegnung im Freien aus wenigen Eckdaten erzeugen – nach Regeln echter Vorbilder und guter Spielkarten. Ersetzt den Inhalt dieser Karte (mit Strg+Z rückgängig); erneut erzeugen ergibt eine andere Variante.'), onclick: () => generateMap() }, icon('home'), tr(' Karte erzeugen …')) : null,
              ai.text && !floor ? h('button.small', { title: tr('Beschreibe, was die Karte zeigen soll – das Sprachmodell entwirft Räume, Einrichtung und Gelände. Der Entwurf ersetzt den Inhalt dieser Karte (mit Strg+Z rückgängig).'), onclick: () => aiMap() }, icon('sparkles'), tr(' Karte mit KI entwerfen …')) : null,
            ),
          );
        }
        if (!it) out.push(title(tr('Auswählen')), hint(tr('Anklicken wählt aus, Ziehen verschiebt – Räume nehmen Türen und Einrichtung mit. Ein Rahmen auf freier Fläche oder Umschalt-Klick wählt mehrere Stücke; Strg+C und Strg+V kopieren sie, auch in eine andere Karte. Pfeiltasten schieben (mit Umschalt fein), R oder Umschalt+Mausrad dreht, F spiegelt, Entf löscht, Strg+D verdoppelt. Alt+Klick nimmt einen Gegenstand als Vorlage. Mausrad zoomt, rechte Maustaste oder Leertaste verschiebt die Ansicht.')));
        else if (sel.type === 'object') {
          // frei skalierbare Pack-Teile (scalable) reichen weiter
          const free = !!CATALOG[it.t]?.scalable;
          const scale = h('input', { type: 'range', min: free ? 0.2 : 0.5, max: free ? 4 : 2, step: 0.05, value: it.s || 1 });
          scale.addEventListener('input', () => ((it.s = Number(scale.value)), slow ? draw() : recompose()));
          scale.addEventListener('change', () => commit());
          const pk = CATALOG[it.t];
          out.push(
            title(pk.label),
            pk.pack ? hint(tr('Aus dem Pack „{name}“ ({version})', { name: pk.pack.name, version: pk.pack.version })) : null,
            pk.missing ? hint(tr('Das Pack dieses Teils ist ausgeschaltet oder entfernt. Im Kartenbauer steht ein Platzhalter; im Kartenbild fehlt das Teil beim nächsten Übernehmen, bis das Pack wieder eingeschaltet ist.')) : null,
            h('div.row', h('button.small', { title: tr('Nach links drehen'), onclick: () => rotate(-15) }, icon('rotateLeft')), h('button.small', { title: tr('Nach rechts drehen (R)'), onclick: () => rotate(15) }, icon('rotateRight')), h('button.small', { title: tr('Andere Variante'), onclick: () => ((it.v = CATALOG[it.t]?.vary ? CATALOG[it.t].vary(it.v, Math.floor(Math.random() * 1e6)) : Math.floor(Math.random() * 1e6)), commit()) }, icon('d20')), h('button.small', { title: tr('Verdoppeln (Strg+D)'), onclick: duplicate }, icon('copy')), h('button.small.danger', { title: tr('Löschen (Entf)'), onclick: remove }, icon('trash'))),
            h('div.row', CATALOG[it.t].lit ? null : h('button.small', { title: tr('Spiegeln (F)'), onclick: flip }, tr('Spiegeln')), h('button.small', { title: tr('Über alle anderen legen (Bild auf)'), onclick: () => reorder(1) }, tr('Nach vorn')), h('button.small', { title: tr('Unter alle anderen legen (Bild ab)'), onclick: () => reorder(-1) }, tr('Nach hinten'))),
            h('label.small.muted', tr('Größe')),
            scale,
          );
          // Siedlung oder Ort einer Regionalkarte: Stadtkarte erzeugen bzw. öffnen, Karte verknüpfen (places-ui.js)
          if (it.settle || it.place) out.push(title(it.settle?.name || it.place?.name || tr('Ort')), ...placeControls({ sync, regionId: mapId, entry: { ...placeFromObject(it), mapId: S().maps[mapId]?.places?.[it.id]?.mapId || null }, open: (id) => leave(S().maps[id]?.built ? `builder/${id}` : `maps/${id}`), edit: (id) => leave(S().maps[id]?.built ? `builder/${id}` : `maps/${id}`), changed: () => renderSide() }));
        } else if (sel.type === 'room' && it.k === 'hull') {
          out.push(...hullSide(it));
        } else if (sel.type === 'room') {
          const rail = h('input', { type: 'checkbox', checked: it.wall === 'rail' });
          rail.addEventListener('change', () => ((it.wall = rail.checked ? 'rail' : undefined), commit()));
          const open = h('input', { type: 'checkbox', checked: !!it.open });
          open.addEventListener('change', () => ((it.open = open.checked || undefined), commit()));
          const ruin = h('input', { type: 'checkbox', checked: !!it.ruin });
          ruin.addEventListener('change', () => ((it.ruin = ruin.checked || undefined), commit()));
          const timber = h('input', { type: 'checkbox', checked: !!it.timber });
          timber.addEventListener('change', () => ((it.timber = timber.checked || undefined), commit()));
          const theme = h('select', { title: tr('Stellt passende Möbel an Wände, in Ecken und in die Mitte – Türen bleiben frei') }, h('option', { value: '' }, tr('– leer lassen –')), Object.keys(THEMES).map((k) => h('option', { value: k }, THEME_LABEL[k])));
          if (it.theme === 'custom') theme.append(h('option', { value: 'custom' }, `✦ ${it.themeName || tr('KI-Entwurf')}`));
          theme.value = it.theme || '';
          theme.addEventListener('change', () => (furnishRoom(it, theme.value), renderSide()));
          const thickRow = it.open || it.wall === 'rail' || it.timber ? null : thickControl(() => it.thick || 0, (v) => (v > 0 ? (it.thick = v) : delete it.thick), () => (slow ? draw() : recompose()), () => commit(), true);
          out.push(title(tr('Raum')), hint(tr('Ziehen verschiebt, die Griffe ändern die Größe.')), floorPicker(() => it.floor, (f) => ((it.floor = f), commit())), thickRow,
            h('label.small.muted', tr('Einrichten als')),
            theme,
            ai.text ? h('button.small', { title: tr('Beschreibe den Raum in eigenen Worten – das Sprachmodell wählt passende Möbel aus dem Katalog, gestellt werden sie nach den üblichen Regeln'), onclick: () => aiFurnish(it) }, icon('sparkles'), tr(' Mit KI einrichten …')) : null,
            it.theme ? h('div.row', h('button.small', { onclick: () => furnishRoom(it, it.theme) }, icon('d20'), tr(' Neu würfeln')), h('button.small', { title: tr('Die Möbel behalten und einzeln weiterbearbeiten'), onclick: () => ((scene.objects.forEach((o) => o.theme === it.id && delete o.theme)), delete it.theme, commit(), renderSide()) }, tr('Auflösen'))) : null, h('label.inline', open, tr('Offen (ohne Wände, z. B. Veranda oder Steg)')), h('label.inline', { title: tr('Niedrige Brüstung statt Wand: hält Figuren auf, die Sicht bleibt frei (halbe Deckung) – für Balkon, Turmplattform, Wehrgang') }, rail, tr('Brüstung statt Wand')), h('label.inline', ruin, tr('Ruine (verfallene Mauern, überwucherter Boden)')), h('label.inline', timber, tr('Holzwände (Blockhaus, Scheune, Hütte)')), h('button.small.danger', { onclick: remove }, icon('trash'), tr(' Raum löschen')));
        } else if (sel.type === 'wall') {
          // Biegung in Prozent der Länge: ±50 % ist ein Halbkreis
          const L = Math.hypot(it.x2 - it.x1, it.y2 - it.y1) || 1;
          const bend = h('input', { type: 'range', min: -50, max: 50, step: 1, value: Math.round(((it.bend || 0) / L) * 100) });
          // Was auf der Wand sitzt (Türen, Tore, eingerastete Burgteile), wandert beim Biegen mit: gleicher Anteil der
          // Länge, gleicher Abstand zur Wand
          const riders = () => {
            const pts = wallLine(it, 4);
            const at = (x, y) => {
              let i = 0;
              for (let k = 1; k < pts.length; k++) if (Math.hypot(pts[k][0] - x, pts[k][1] - y) < Math.hypot(pts[i][0] - x, pts[i][1] - y)) i = k;
              return i / (pts.length - 1);
            };
            const list = [];
            for (const o of scene.openings) if (wallDist(it, o.x, o.y) < 8) list.push({ o, f: at(o.x, o.y), off: 0, opening: true });
            for (const o of scene.objects) {
              const m = CATALOG[o.t];
              if (m?.snap !== 'line' || wallDist(it, o.x, o.y) > Math.abs(m.off || 0) + 10) continue;
              list.push({ o, f: at(o.x, o.y), off: m.off || 0 });
            }
            return list;
          };
          let ride = null;
          const placeRiders = () => {
            const pts = wallLine(it, 4);
            for (const r of ride) {
              const i = Math.max(1, Math.min(pts.length - 1, Math.round(r.f * (pts.length - 1))));
              const [x, y] = pts[i];
              const t = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
              if (r.opening) {
                let a = t;
                while (a > Math.PI / 2) a -= Math.PI;
                while (a <= -Math.PI / 2) a += Math.PI;
                Object.assign(r.o, { x: Math.round(x), y: Math.round(y), a: Math.round(a * 1000) / 1000 });
              } else {
                // Seite behalten: der Abstand zeigt weiter dorthin, wo das Teil vorher stand
                const rad = ((r.o.rot || 0) * Math.PI) / 180;
                const out = [Math.sin(rad), -Math.cos(rad)];
                const nrm = [-Math.sin(t), Math.cos(t)];
                const sg = Math.sign(out[0] * nrm[0] + out[1] * nrm[1]) || 1;
                const o2 = [nrm[0] * sg, nrm[1] * sg];
                Object.assign(r.o, { x: Math.round(x + o2[0] * r.off), y: Math.round(y + o2[1] * r.off), rot: Math.round(((Math.atan2(o2[0], -o2[1]) * 180) / Math.PI + 360) % 360) });
              }
            }
          };
          bend.addEventListener('input', () => {
            ride ||= riders();
            const v = (Number(bend.value) / 100) * L;
            if (Math.abs(v) < 1) delete it.bend;
            else it.bend = Math.round(v * 10) / 10;
            placeRiders();
            slow ? draw() : recompose();
          });
          bend.addEventListener('change', () => commit());
          out.push(title(tr('Wand')), choice([['wood', tr('Holz')], ['stone', tr('Stein')], ['rampart', tr('Burgmauer')], ['palisade', tr('Palisade')], ['rail', tr('Brüstung')]], () => it.kind || 'wood', (v) => ((it.kind = v), commit())),
            it.kind === 'rail' ? h('div', h('label.small.muted', tr('Brüstung aus')), choice([['wood', tr('Holz')], ['stone', tr('Stein')]], () => it.mat || 'wood', (v) => ((it.mat = v === 'stone' ? 'stone' : undefined), commit()))) : null,
            it.kind === 'rail' ? hint(tr('Brüstung (Reling, Geländer, Zinnenbrüstung): hält Figuren auf, die Sicht bleibt frei – halbe Deckung.')) : null,
            it.kind === 'stone' || it.kind === 'rampart' ? thickControl(() => it.thick || 0, (v) => (v > 0 ? (it.thick = v) : delete it.thick), () => (slow ? draw() : recompose()), () => commit()) : null,
            h('label.small.muted', tr('Biegung')),
            h('div.row', bend, h('button.small', { title: tr('Wieder gerade'), onclick: () => ((ride = riders()), delete it.bend, placeRiders(), commit(), renderSide()) }, tr('Gerade'))),
            // der Graben ist Gelände: nur im Erdgeschoss
            !floor && (it.kind === 'rampart' || it.kind === 'palisade')
              ? h('button.small', {
                  title: tr('Malt einen Wassergraben rund um den geschlossenen Mauerring – wie mit dem Wasserpinsel, also danach frei änderbar'),
                  onclick: () => {
                    const ring = ringAround(scene.walls.filter((w) => w.kind === it.kind), it, 124);
                    if (!ring) return toast(tr('Ein Graben braucht einen geschlossenen Mauerring.'));
                    scene.water.push(...moatStrokes(ring, 44, hashStr(`moat${it.id}`)));
                    commit();
                  },
                }, icon('plus'), tr(' Graben um den Ring'))
              : null, h('button.small.danger', { onclick: remove }, icon('trash'), tr(' Wand löschen')));
        } else if (sel.type === 'opening') {
          const locked = h('input', { type: 'checkbox', checked: !!it.locked });
          locked.addEventListener('change', () => ((it.locked = locked.checked || undefined), commit()));
          out.push(title(it.k === 'door' ? tr('Tür') : it.k === 'secret' ? tr('Geheimtür') : it.k === 'gate' ? tr('Tor') : it.k === 'gap' ? tr('Wanddurchbruch') : tr('Fenster')), hint(tr('Ziehen verschiebt entlang der Wände.')), it.k === 'window' || it.k === 'gap' ? null : h('label.inline', { title: tr('Gilt, wenn die Karte zum ersten Mal übernommen wird – im Spiel lässt sich jede Tür auf- und zuschließen') }, locked, tr('Zu Beginn verschlossen')), h('button.small.danger', { onclick: remove }, icon('trash'), tr(' Löschen')));
        } else if (sel.type === 'label') {
          const text = h('input', { type: 'text', value: it.text });
          text.addEventListener('input', () => ((it.text = text.value), draw()));
          text.addEventListener('change', () => (it.text.trim() ? commit() : remove()));
          out.push(
            title(tr('Name')),
            text,
            choice([['place', tr('Ort')], ['area', tr('Viertel')]], () => it.kind || 'place', (v) => ((it.kind = v), (opt.labelKind = v), commit())),
            choice([['s', tr('Klein')], ['m', tr('Mittel')], ['l', tr('Groß')], ['xl', tr('Sehr groß')]], () => it.size || 'm', (v) => ((it.size = v), (opt.labelSize = v), commit())),
            hint(tr('Ziehen verschiebt, R dreht. Namen stehen nicht im Kartenbild: Im Spiel lässt sich jeder einzeln für die Spieler zeigen oder verbergen.')),
            h('button.small.danger', { onclick: remove }, icon('trash'), tr(' Löschen')),
          );
        } else if (sel.type === 'field') {
          const auto = !Number.isFinite(it.dir);
          const dir = h('input', { type: 'range', min: 0, max: 175, step: 5, value: ((fieldDir(it) % 180) + 180) % 180 });
          // Gelände neu malen ist auf großen Karten teuer: erst beim Loslassen
          dir.addEventListener('change', () => ((it.dir = Number(dir.value)), commit(), renderSide()));
          const strip = h('input', { type: 'range', min: 0.4, max: 2.5, step: 0.1, value: it.strip || 1 });
          strip.addEventListener('change', () => ((it.strip = Number(strip.value)), commit()));
          out.push(
            title(tr('Feld')),
            choice(Object.entries(CROP_LABEL), () => it.crop || 'mixed', (v) => ((it.crop = v), (opt.crop = v), commit())),
            h('label.small.muted', tr('Rand')),
            choice(Object.entries(BORDER_LABEL), () => it.border || 'none', (v) => ((it.border = v), (opt.fieldBorder = v), commit())),
            h('label.small.muted', auto ? tr('Richtung der Streifen (automatisch längs des Felds)') : tr('Richtung der Streifen')),
            h('div.row', dir, auto ? null : h('button.small', { title: tr('Richtung wieder aus der Form des Felds ableiten'), onclick: () => (delete it.dir, commit(), renderSide()) }, tr('Auto'))),
            h('label.small.muted', tr('Streifenbreite')),
            strip,
            h('div.row', h('button.small', { title: tr('Andere Aufteilung der Streifen und Früchte'), onclick: () => ((it.seed = Math.floor(Math.random() * 1e9)), commit()) }, icon('d20'), tr(' Neu würfeln')), h('button.small.danger', { onclick: remove }, icon('trash'), tr(' Löschen'))),
            hint(tr('Ziehen verschiebt das Feld. Ein Gewann besteht aus langen, schmalen Streifen mit je eigener Frucht – wie die mittelalterliche Flur. Mehrere Felder nebeneinander mit verschiedenen Richtungen wirken am natürlichsten.')),
          );
        } else if (sel.type === 'fill') {
          const dens = h('input', { type: 'range', min: 0.3, max: 2, step: 0.1, value: it.density });
          dens.addEventListener('change', () => ((it.density = Number(dens.value)), refill(it), commit()));
          out.push(
            title(tr('Füllbereich')),
            choice(Object.entries(REGION_FILL_LABEL[it.kind] ? REGION_FILL_LABEL : FILL_LABEL), () => it.kind, (v) => ((it.kind = v), refill(it), commit())),
            h('label.small.muted', tr('Dichte')),
            dens,
            ...(it.kind === 'houses'
              ? (() => {
                  // Häuserviertel: Ausrichtung der Zeilen und Größe der Häuser
                  const angle = h('input', { type: 'range', min: 0, max: 175, step: 5, value: it.angle || 0 });
                  angle.addEventListener('change', () => ((it.angle = Number(angle.value)), refill(it), commit()));
                  const size = h('input', { type: 'range', min: 0.7, max: 1.8, step: 0.05, value: it.size ?? 1 });
                  size.addEventListener('change', () => ((it.size = Number(size.value)), refill(it), commit()));
                  return [h('label.small.muted', { title: tr('Wirkt abseits der Straßen – an Straßen und Wegen richten sich die Häuser nach diesen') }, tr('Ausrichtung')), angle, h('label.small.muted', tr('Hausgröße')), size];
                })()
              : []),
            h('div.row', h('button.small', { onclick: () => ((it.seed = Math.floor(Math.random() * 1e9)), refill(it), commit()) }, icon('d20'), tr(' Neu würfeln')), h('button.small', { title: tr('Bereich entfernen, Inhalt behalten'), onclick: () => ((scene.objects.forEach((o) => o.fill === it.id && delete o.fill)), scene.fills.splice(scene.fills.indexOf(it), 1), (sel = null), commit(), renderSide()) }, tr('Auflösen')), h('button.small.danger', { title: tr('Bereich samt Inhalt löschen'), onclick: remove }, icon('trash'))),
            hint(tr('Einzelne Bäume, Büsche und Felsen lassen sich danach anklicken und verschieben.')),
          );
        }
      } else if (tool === 'terrain') {
        const size = h('input', { type: 'range', min: 8, max: 200, step: 2, value: opt.r });
        size.addEventListener('input', () => (opt.r = Number(size.value)));
        if (scene?.scale === 'region' && ['dirt', 'high', 'cave'].includes(opt.terrain)) (opt.terrain = 'water'), (opt.r = TERRAIN.water.r);
        const def = TERRAIN[opt.terrain];
        out.push(
          title(tr('Gelände malen')),
          // Reisekarten malen Erde, Erhöhung und Höhle nicht (gen/region-paint.js): dort nicht anbieten
          choice(Object.entries(TERRAIN).filter(([k]) => (floor >= 0 || k === 'cave') && (!floor || k !== 'field') && !(scene?.scale === 'region' && ['dirt', 'high', 'cave'].includes(k))).map(([k, t]) => [k, t.label]), () => opt.terrain, (v) => ((opt.terrain = v), (opt.r = TERRAIN[v].r))),
          opt.terrain === 'high' ? h('div', h('label.small.muted', tr('Höhenstufe')), choice([[1, '1'], [2, '2'], [3, '3']], () => opt.lvl, (v) => (opt.lvl = v))) : null,
          opt.terrain === 'ground' ? h('div', h('label.small.muted', tr('Bodenart')), choice(Object.entries(GROUND_LABEL), () => opt.ground || 'forest', (v) => (opt.ground = v))) : null,
          def.lasso ? h('div', h('label.small.muted', tr('Feldart')), choice(Object.entries(CROP_LABEL), () => opt.crop, (v) => (opt.crop = v)), h('label.small.muted', tr('Rand')), choice(Object.entries(BORDER_LABEL), () => opt.fieldBorder, (v) => (opt.fieldBorder = v))) : null,
          def.lasso ? null : h('label.small.muted', tr('Pinselgröße')),
          def.lasso ? null : size,
          choice([[false, tr('Malen')], [true, tr('Radieren')]], () => opt.erase, (v) => (opt.erase = v)),
          hint(opt.terrain === 'field' ? tr('Feld: Umriss mit gedrückter Maus oder dem Finger frei umfahren – beim Loslassen schließt er sich. Die Fläche wird zu Ackerstreifen (Gewann) mit Furchen und weichem Rand; die Streifen laufen längs der Form. Angeklickt lassen sich Feldart, Richtung, Streifenbreite und Rand ändern. Radieren entfernt ein Feld.') : opt.terrain === 'ground' ? tr('Untergrund legt eine andere Bodenart über die Fläche, die weich in die Umgebung übergeht: Waldboden, Geröll, zerbrochene Bodenplatten einer Ruine, Morast, Laub, Asche oder Schnee. „Düster“ dunkelt alles darin ab, auch Bäume und Gegenstände. Radieren nimmt jede Bodenart weg.') : opt.terrain === 'cave' ? tr('Höhlenboden: In den Umgebungen „Dungeon“ und „Höhle“ ist die Karte massiver Fels – hiermit malst du Gänge und Kavernen hinein. Die Felswand hält Licht auf. Anderswo entsteht eine Senke.') : opt.terrain === 'high' ? tr('Erhöhungen werden zu Felsplateaus mit Kante und Schatten. Stufe 2 und 3 legen Terrassen darauf.') : opt.terrain === 'road' ? tr('Straßen und Plätze sind gepflastert, mit sauberem Rand – für Städte und Burghöfe. Mit großem Pinsel entsteht ein Platz. Häuser aus dem Füllbereich halten Abstand.') : opt.terrain === 'path' ? tr('Wege sind schmale Trampelpfade mit ausgefranstem Rand; „Erde“ ergibt weiche, festgetretene Flächen.') : tr('Mit gedrückter Maustaste malen. Alt radiert.')),
          scene[def.key].length ? h('button.small', { onclick: async () => (await confirm2(tr('Alles von „{label}“ entfernen?', { label: def.label }), { ok: tr('Entfernen'), danger: true })) && ((scene[def.key] = []), commit(), renderSide()) }, icon('trash'), tr(' {label} leeren', { label: def.label })) : null,
        );
      } else if (tool === 'room') {
        const open = h('input', { type: 'checkbox', checked: opt.open });
        open.addEventListener('change', () => (opt.open = open.checked));
        const ruin = h('input', { type: 'checkbox', checked: opt.ruin });
        ruin.addEventListener('change', () => (opt.ruin = ruin.checked));
        const timber = h('input', { type: 'checkbox', checked: opt.timber });
        timber.addEventListener('change', () => (opt.timber = timber.checked));
        const rail = h('input', { type: 'checkbox', checked: opt.rail });
        rail.addEventListener('change', () => (opt.rail = rail.checked));
        const shapes = choice([['rect', tr('Rechteck')], ['circle', tr('Kreis')], ['hull', tr('Schiffsrumpf')]], () => opt.room, (v) => (opt.room = v));
        if (opt.room === 'hull') {
          const type = h('select', { title: tr('Schiffsart: legt Bug- und Heckform fest') }, Object.keys(SHIP_TYPES).map((k) => h('option', { value: k }, SHIP_LABEL[k])));
          type.value = opt.shipType;
          type.addEventListener('change', () => ((opt.shipType = type.value), renderSide()));
          out.push(title(tr('Raum aufziehen')), shapes, h('label.small.muted', tr('Schiffsart')), type, h('label.small.muted', tr('Größe')), choice(Object.keys(SHIP_TYPES[opt.shipType].sizes).map((k) => [k, k]), () => opt.shipSize, (v) => (opt.shipSize = v)), hint(tr('Vom Bug zum Heck ziehen: die Richtung legt den Kurs fest, die Länge die Zahl der Mittelstücke. Ein Klick setzt das Schiff mit dem Bug nach rechts. Danach lassen sich Art, Bug, Heck, Breite und Länge in der Seitenleiste ändern; Masten, Luken, Kanonen, Wanten, Ruder und Bugspriet aus dem Katalog „Schiff & Hafen“ rasten am Rumpf ein.')));
        } else out.push(title(tr('Raum aufziehen')), shapes, floorPicker(() => opt.floor, (f) => (opt.floor = f)), thickControl(() => opt.thickRoom, (v) => (opt.thickRoom = v), null, null, true), h('label.inline', open, tr('Offen (ohne Wände)')), h('label.inline', { title: tr('Niedrige Brüstung statt Wand: hält Figuren auf, die Sicht bleibt frei (halbe Deckung) – für Balkon, Turmplattform, Wehrgang') }, rail, tr('Brüstung statt Wand')), h('label.inline', ruin, tr('Ruine (verfallene Mauern, überwucherter Boden)')), h('label.inline', timber, tr('Holzwände (Blockhaus, Scheune, Hütte)')), hint(tr('Räume rasten auf halbe Felder ein. Überlappende und angrenzende Räume verschmelzen zu einem Gebäude; die Außenwand läuft um den gemeinsamen Umriss.')));
      } else if (tool === 'floor') {
        out.push(title(tr('Boden festlegen')), floorPicker(() => opt.floor, (f) => (opt.floor = f)), hint(tr('Boden wählen und einen Raum anklicken.')));
      } else if (tool === 'wall') {
        out.push(title(tr('Wand ziehen')), choice([['wood', tr('Holz')], ['stone', tr('Stein')], ['rampart', tr('Burgmauer')], ['palisade', tr('Palisade')], ['rail', tr('Brüstung')]], () => opt.wall, (v) => (opt.wall = v)), opt.wall === 'stone' || opt.wall === 'rampart' ? thickControl(() => opt.thickWall, (v) => (opt.thickWall = v)) : null, choice([['straight', tr('Gerade')], ['curved', tr('Gebogen')], ['round', tr('Rund')]], () => opt.wallShape, (v) => ((opt.wallShape = v), (chain = null), renderSide(), draw())), chain ? h('button.small', { onclick: () => ((chain = null), renderSide(), draw()) }, icon('check'), tr(' Mauerzug beenden')) : null, hint(tr('Ziehen zieht eine einzelne Wand. Für einen langen Mauerzug Punkt für Punkt klicken: jeder Klick setzt die nächste Ecke, ein Klick auf den Anfang schließt den Ring, Doppelklick, Enter oder Esc beendet. Außenwände entstehen von selbst um jeden Raum. Burgmauern haben Zinnen und an jeder Ecke einen Turm, Palisaden sind Reihen aus Stämmen; ein Tor entsteht mit „Tür“ auf der Mauer.')), hint(opt.wallShape === 'round' ? tr('Rund: vom Mittelpunkt aus aufziehen – das ergibt einen Mauerring aus Bögen mit gleichmäßig verteilten Türmen.') : opt.wallShape === 'curved' ? tr('Gebogen: Jede Strecke schließt glatt an die vorige an – wie bei einem Mauerzug Punkt für Punkt klicken. An einem vorhandenen Mauerende angesetzt, läuft die neue Mauer in dessen Richtung weiter. Jede Wand lässt sich nachträglich über „Biegung“ krümmen.') : tr('Neue Mauern rasten an vorhandenen Mauerenden und Türmen ein.')));
      } else if (tool === 'opening') {
        out.push(title(tr('Tür oder Fenster setzen')), choice([['door', tr('Tür')], ['window', tr('Fenster')], ['secret', tr('Geheimtür')], ['gate', tr('Tor')], ['gap', tr('Durchgang')]], () => opt.opening, (v) => (opt.opening = v)), hint(tr('Auf eine Wand klicken. Türen öffnen die Wand, Fenster sitzen darauf. Eine Geheimtür sieht aus wie Wand, bis die Spielleitung sie im Spiel öffnet. Ein Tor ist zwei Felder breit und hat zwei Flügel – in der Burgmauer mit zwei Tortürmen.')), hint(tr('Durchgang: offene Lücke ohne Tür (Fallreep in der Reling, Bresche). Ein Fenster in der Bordwand eines Schiffs wird zur Stückpforte.')));
      } else if (tool === 'object') {
        const list = h('div.mb-cats');
        const search = h('input', { type: 'search', placeholder: tr('Katalog durchsuchen …'), value: opt.search });
        // Nur die Liste neu aufbauen – das Suchfeld behält so beim Tippen den Fokus
        // Auswahl: „Zuletzt benutzt“ gleich nachführen, die Liste aber nicht springen lassen – das angeklickte Feld
        // bleibt an derselben Stelle auf dem Bildschirm, auch wenn die Gruppe darüber wächst.
        const pick = (t, btn) => {
          const sec = btn.closest('.mb-palette')?.dataset.sec;
          const top = btn.getBoundingClientRect().top;
          let box = list;
          while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
          opt.obj = t;
          used(t);
          renderList();
          const again = list.querySelector(`.mb-palette[data-sec="${sec}"] button[data-obj="${CSS.escape(t)}"]`);
          if (box && again) box.scrollTop += again.getBoundingClientRect().top - top;
          renderVariants();
          draw();
        };
        const renderList = () => {
          const q = opt.search.trim().toLowerCase();
          const groups = [];
          // Teile aus Asset-Packs nennen ihr Pack im Titel
          const button = ([t, d]) => h('button', { class: opt.obj === t ? 'active' : '', title: d.pack ? `${d.label} – ${d.pack.name}` : d.label, 'data-obj': t, onclick: (e) => pick(t, e.currentTarget) }, h('img', { src: previewUrl(t, B), alt: '', loading: 'lazy' }), h('span', d.label));
          const recentOk = recent.filter((t) => CATALOG[t] && !CATALOG[t].missing);
          if (!q && recentOk.length) groups.push(h('div.small.muted', tr('Zuletzt benutzt')), h('div.mb-palette', { 'data-sec': 'recent' }, recentOk.map((t) => button([t, CATALOG[t]]))));
          // Auf Übersichtskarten stehen die Gebäude vorn
          const front = (c) => (c === 'building' ? 2 : c === 'fortress' ? 1 : 0);
          const cats = Object.entries(CATEGORIES).sort(([a], [b]) => (scene.scale ? front(b) - front(a) : 0));
          for (const [cat, label] of cats) {
            const items = Object.entries(CATALOG).filter(([, d]) => d.cat === cat && (!q || d.label.toLowerCase().includes(q) || label.toLowerCase().includes(q) || (typeof d.tags === 'string' && d.tags.toLowerCase().includes(q))));
            if (!items.length) continue;
            groups.push(h('div.small.muted', `${label} (${items.length})`), h('div.mb-palette', { 'data-sec': cat }, items.map(button)));
          }
          fill(list, groups.length ? groups : h('p.small.muted', tr('Nichts gefunden.')));
        };
        search.addEventListener('input', () => {
          opt.search = search.value;
          renderList();
          // Suche geleert: das gewählte Stück in seiner Gruppe zeigen (nicht irgendwo in der langen Liste landen) – erst
          // nach dem Bild, sonst holt der Browser danach die Schreibmarke des Suchfelds wieder ins Bild
          if (!opt.search.trim()) requestAnimationFrame(() => list.querySelector(`.mb-palette:not([data-sec="recent"]) button[data-obj="${CSS.escape(opt.obj)}"]`)?.scrollIntoView({ block: 'nearest' }));
        });
        // Setz-Optionen: Ausführung wechseln oder festhalten, zufällig drehen und spiegeln
        const vary = h('input', { type: 'checkbox', checked: opt.vary });
        vary.addEventListener('change', () => ((opt.vary = vary.checked), savePlace(), renderVariants()));
        const flipR = h('input', { type: 'checkbox', checked: opt.flipRand });
        flipR.addEventListener('change', () => ((opt.flipRand = flipR.checked), savePlace(), nextGhost(), draw()));
        const variants = h('div');
        const renderVariants = () => {
          const def = CATALOG[opt.obj];
          const vs = variantsOf(opt.obj, B);
          const same = (v) => !opt.vary && (def.size ? v % 18 === ghostV % 18 : v === ghostV);
          fill(variants, vs.length ? [h('div.small.muted', tr('Ausführung')), h('div.mb-palette.mb-var', vs.map((q) => h('button', { class: same(q.v) ? 'active' : '', title: tr('Immer diese Ausführung setzen'), onclick: () => ((ghostV = q.v), (opt.vary = false), (vary.checked = false), savePlace(), renderVariants(), draw()) }, h('img', { src: q.url, alt: '' }))))] : []);
        };
        renderList();
        renderVariants();
        out.push(
          title(tr('Gegenstand setzen')),
          hint(tr('Auswählen und auf die Karte klicken. Umschalt+Mausrad oder R dreht vor dem Setzen (Umschalt+R zurück).')),
          SHIP_SNAP.has(CATALOG[opt.obj]?.snap) ? hint(tr('Schiffs-Baukasten: Masten, Luken, Gangspill und Pumpen rasten auf der Mittellinie des nächsten Rumpfs ein, Kanonen, Drehbassen und Wanten an der Reling (nach außen gedreht), Bugspriet und Galionsfigur am Bug, Ruder und Hecklaterne am Heck, Leitern an der Kante von Back und Achterdeck. Beim Verschieben mit gedrückter Alt-Taste rastet nichts ein.')) : CATALOG[opt.obj]?.snap ? hint(tr('Burg-Baukasten: Türme und Bastionen rasten auf Mauerenden ein und ersetzen dort den Standardturm, Torhaus und Pforte setzen sich mittig in die Mauer und öffnen sie, Schalenturm, Pechnase und Treppe sitzen an der richtigen Mauerseite, Zugbrücke und Barbakane vor einem Tor. Burggebäude lehnen innen an der Mauer und reihen sich bündig aneinander. Beim Verschieben mit gedrückter Alt-Taste rastet nichts ein.')) : null,
          h('div.row', { style: { gap: '4px', flexWrap: 'nowrap' } }, h('label.inline.small', { title: tr('Gibt es einen Gegenstand in mehreren Ausführungen, kommt nach jedem Setzen eine andere. Aus: es bleibt bei der gewählten.') }, vary, tr('Ausführung nach jedem Setzen wechseln')), infoTip(tr('Gibt es einen Gegenstand in mehreren Ausführungen, kommt nach jedem Setzen eine andere. Aus: es bleibt bei der gewählten.'))),
          variants,
          h('div.small.muted', tr('Drehung beim Setzen')),
          choice([['off', tr('Fest')], ['slight', tr('Leicht schief')], ['quarter', tr('In 90°-Schritten')], ['free', tr('Beliebig')]], () => opt.rotMode, (v) => ((opt.rotMode = v), savePlace(), nextGhost())),
          h('div.row', { style: { gap: '4px', flexWrap: 'nowrap' } }, h('label.inline.small', { title: tr('Jedes zweite Stück wird gespiegelt gesetzt (nicht bei Dächern und Türmen)') }, flipR, tr('Zufällig spiegeln')), infoTip(tr('Jedes zweite Stück wird gespiegelt gesetzt (nicht bei Dächern und Türmen)'))),
          h('div.row', { style: { gap: '4px', flexWrap: 'nowrap' } }, search, h('button.small', { type: 'button', title: tr('Eigenes Bild als Teil hochladen (SVG, PNG oder WebP) – es landet im Pack „Eigene Teile“ und steht in allen Kampagnen bereit'), onclick: () => ownPiece() }, icon('upload'), tr(' Eigenes Teil …'))),
          list,
        );
      } else if (tool === 'label') {
        out.push(title(tr('Namen setzen')), choice([['place', tr('Ort')], ['area', tr('Viertel')]], () => opt.labelKind, (v) => (opt.labelKind = v)), choice([['s', tr('Klein')], ['m', tr('Mittel')], ['l', tr('Groß')], ['xl', tr('Sehr groß')]], () => opt.labelSize, (v) => (opt.labelSize = v)), hint(tr('Auf die Karte klicken und den Namen eingeben – für Orte (Rathaus, Zum Eber) oder ganze Viertel und Landstriche (große, gesperrte Schrift). Im Spiel entscheidest du, welche Namen die Spieler sehen.')));
      } else if (tool === 'fill') {
        const dens = h('input', { type: 'range', min: 0.3, max: 2, step: 0.1, value: opt.density });
        dens.addEventListener('input', () => (opt.density = Number(dens.value)));
        // Reisekarten füllen mit Landkarten-Symbolen (Wald, Gebirge …), alle anderen mit Bäumen, Felsen, Häusern
        const fillKinds = root.scale === 'region' ? REGION_FILL_LABEL : FILL_LABEL;
        if (!fillKinds[opt.fill]) opt.fill = Object.keys(fillKinds)[0];
        out.push(title(tr('Fläche füllen')), choice(Object.entries(fillKinds), () => opt.fill, (v) => (opt.fill = v)), choice([['ellipse', tr('Kreis')], ['rect', tr('Rechteck')]], () => opt.fillShape, (v) => (opt.fillShape = v)), h('label.small.muted', tr('Dichte')), dens, hint(opt.fill === 'houses' ? tr('Fläche aufziehen: sie füllt sich mit Häuserzeilen – Straßen, Wege, Wasser und Mauern bleiben frei. Danach lassen sich Ausrichtung, Dichte und Hausgröße des Viertels einstellen und jedes Haus einzeln verschieben.') : tr('Fläche aufziehen: sie füllt sich von selbst – nur auf freiem Boden, nicht in Wasser, Gebäuden oder auf Wegen. Danach lässt sich jedes Stück einzeln verschieben.')));
      }
      fill(side, out);
    }

    /**
     * Weiteres Deck desselben Schiffs anlegen: Back oder Achterdeck auf dem Stockwerk darüber (darunter wird der Raum
     * überdacht und bekommt ein Schott mit Tür an der Kante) oder ein Unterdeck mit Bordwand darunter.
     */
    function addDeck(it, where) {
      const d = hullDims(it);
      const up = where !== 'below';
      const target = floor + (up ? 1 : -1);
      if (up ? target > MAX_UP : -target > MAX_DOWN) return toast(tr('Hier ist kein weiteres Stockwerk mehr frei.'));
      // ein Unterdeck hängt unter dem Hauptdeck, auf einem Aufbau sitzt nur ein kürzerer am selben Ende (Poop auf dem
      // Achterdeck), und jedes Deck gibt es je Stockwerk nur einmal
      if (!up && floor > 0) return toast(tr('Ein Unterdeck legt man vom Hauptdeck aus an.'));
      if (up && it.part && it.part !== where) return toast(tr('Auf einem Aufbau sitzt nur ein weiterer am selben Ende (etwa die Poop auf dem Achterdeck).'));
      const there = target > 0 ? root.uppers?.[target - 1] : target < 0 ? root.lowers?.[-target - 1] : root;
      if ((there?.rooms || []).some((q) => q.k === 'hull' && sameShip(q, it) && (!up || !q.part || q.part === where))) return toast(tr('Dieses Deck hat das Schiff dort schon.'));
      root.uppers ||= [];
      root.lowers ||= [];
      if (up && target > root.uppers.length) root.uppers.push(Object.fromEntries(UPPER_LISTS.map((k) => [k, []])));
      if (!up && -target > root.lowers.length) root.lowers.push(Object.fromEntries(LOWER_LISTS.map((k) => [k, []])));
      const sc = target > 0 ? root.uppers[target - 1] : target < 0 ? root.lowers[-target - 1] : root;
      const full = where === 'fore' ? snap(Math.max(2 * CELL, d.L * 0.15)) : snap(Math.max(d.sternLen + CELL, d.L * 0.3));
      const len = it.part && it.len ? Math.max(CELL, snap(Math.min(full, it.len * 0.5))) : full;
      const keys = ['k', 'x', 'y', 'rot', 'beam', 'n', 'bow', 'stern', 'taper', 'ship'];
      const base = Object.fromEntries(keys.filter((k) => it[k] !== undefined).map((k) => [k, it[k]]));
      sc.rooms.push({ id: uid(), ...base, floor: it.floor || 'wood', wall: up ? 'rail' : 'hull', ...(up ? { part: where, len } : {}) });
      if (up) {
        const e = Array.isArray(it.encl) ? [...it.encl] : [0, 0];
        e[where === 'fore' ? 0 : 1] = len;
        it.encl = e;
        const g = hullGeom(it);
        const u = where === 'fore' ? len : d.L - len;
        const [x1, y1] = g.world(u, -g.h(u));
        const [x2, y2] = g.world(u, g.h(u));
        scene.walls.push({ id: uid(), x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), kind: 'wood' });
        const [dx, dy] = g.world(u, 0);
        scene.openings.push({ id: uid(), k: 'door', x: Math.round(dx), y: Math.round(dy), a: normA(((it.rot || 0) * Math.PI) / 180), w: 70 });
      }
      link();
      commit();
      renderSide();
      toast(up ? tr('Deck auf dem Stockwerk darüber angelegt – Leitern aus dem Katalog rasten an der Kante ein.') : tr('Unterdeck auf dem Stockwerk darunter angelegt – eine offene Luke hier und eine Leiter darunter verbinden die Decks.'), 4000);
    }
    /** Seitenleiste eines Schiffsrumpfs: Art, Bug, Heck, Breite, Länge (für alle Decks) und was nur dieses Deck betrifft. */
    function hullSide(it) {
      const title = (t) => h('div.section-title', t);
      const hint = (t) => h('p.small.muted', t);
      const sq = (v) => Math.round(((v || 0) / CELL) * 2) / 2;
      const num = (value, min, max, step, set, title) => {
        const inp = h('input', { type: 'number', min, max, step, value, style: { width: '64px' }, title });
        inp.addEventListener('change', () => {
          const v = Number(inp.value);
          if (!Number.isFinite(v)) return;
          if (set(Math.max(min, Math.min(max, Math.round(v / step) * step))) === false) return; // abgelehnt (fitShip)
          commit();
          renderSide();
        });
        return inp;
      };
      const reshape = (change) => (reshapeShip(it, change) && commit(), renderSide());
      const type = SHIP_TYPES[it.ship];
      const typeSel = h('select', { title: tr('Schiffsart: setzt Bug- und Heckform') }, h('option', { value: '' }, tr('– eigene Form –')), Object.keys(SHIP_TYPES).map((k) => h('option', { value: k }, SHIP_LABEL[k])));
      typeSel.value = type ? it.ship : '';
      typeSel.addEventListener('change', () => {
        const t = SHIP_TYPES[typeSel.value];
        if (!t) return reshape({ ship: undefined });
        reshape({ ship: typeSel.value, bow: t.bow, stern: t.stern, taper: t.taper === false ? false : undefined });
      });
      const bowSel = h('select', { title: tr('Form des Bugs') }, Object.keys(HULL_BOWS).map((k) => h('option', { value: k }, BOW_LABEL[k])));
      bowSel.value = HULL_BOWS[it.bow] ? it.bow : 'fine';
      bowSel.addEventListener('change', () => reshape({ bow: bowSel.value, ship: undefined }));
      const sternSel = h('select', { title: tr('Form des Hecks') }, Object.keys(HULL_STERNS).map((k) => h('option', { value: k }, STERN_LABEL[k])));
      sternSel.value = HULL_STERNS[it.stern] ? it.stern : 'transom';
      sternSel.addEventListener('change', () => reshape({ stern: sternSel.value, ship: undefined }));
      const d = hullDims(it);
      const taper = h('input', { type: 'checkbox', checked: it.taper !== false });
      taper.addEventListener('change', () => reshape({ taper: taper.checked ? undefined : false }));
      const ruin = h('input', { type: 'checkbox', checked: !!it.ruin });
      ruin.addEventListener('change', () => ((it.ruin = ruin.checked || undefined), commit()));
      const encl = Array.isArray(it.encl) ? it.encl : [0, 0];
      const setEncl = (i, v) => {
        const e = [...encl];
        e[i] = v * CELL;
        it.encl = e[0] || e[1] ? e : undefined;
      };
      return [
        title(tr('Schiffsrumpf')),
        hint(tr('Bug + Mittelstücke (je zwei Felder) + Heck. Art, Form, Breite und Länge gelten für alle Decks des Schiffs (gleicher Bug auf allen Stockwerken); Masten, Kanonen, Türen und Schotten wandern mit. R dreht das Schiff um 90°.')),
        h('label.small.muted', tr('Schiffsart')),
        typeSel,
        type ? choice(Object.entries(type.sizes).map(([k]) => [k, k]), () => Object.entries(type.sizes).find(([, [b, n]]) => b === d.B && n === d.n)?.[0], (k) => reshape({ beam: type.sizes[k][0], n: type.sizes[k][1] })) : null,
        h('label.small.muted', tr('Bug')),
        bowSel,
        h('label.small.muted', tr('Heck')),
        sternSel,
        h('div.row', { style: { gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
          h('label.small.muted', tr('Breite (Felder)')), num(sq(d.B), 1, 12, 0.5, (v) => reshapeShip(it, { beam: v * CELL }), tr('Größte Breite des Rumpfs')),
          h('label.small.muted', tr('Mittelstücke')),
          h('button.small', { title: tr('Ein Mittelstück weniger (zwei Felder kürzer)'), onclick: () => d.n > 0 && reshape({ n: d.n - 1 }) }, '−'),
          h('span', String(d.n)),
          h('button.small', { title: tr('Ein Mittelstück mehr (zwei Felder länger)'), onclick: () => d.n < 30 && reshape({ n: d.n + 1 }) }, '+')),
        hint(tr('Länge {l} × Breite {b} Felder', { l: sq(d.L), b: sq(d.B) })),
        h('label.inline', { title: tr('Ab drei Mittelstücken laufen die äußeren leicht ein – so wirkt der Rumpf nicht wie eine Wurst. Lastkähne und Galeeren sind ganz parallel.') }, taper, tr('Mittelstücke laufen leicht ein')),
        h('div.row', h('button.small', { title: tr('Nach links drehen'), onclick: () => turnShip(it, -1) && commit() }, icon('rotateLeft')), h('button.small', { title: tr('Nach rechts drehen (R)'), onclick: () => turnShip(it, 1) && commit() }, icon('rotateRight'))),
        h('div.section-title', tr('Dieses Deck')),
        h('label.small.muted', tr('Kante')),
        choice([['rail', tr('Reling')], ['hull', tr('Bordwand')], ['none', tr('Keine')]], () => it.wall || 'rail', (v) => ((it.wall = v), commit())),
        hint(tr('Reling: hält Figuren auf, die Sicht bleibt frei (halbe Deckung). Bordwand (unter Deck): sperrt auch Licht und Sicht; Fenster darin werden zu Stückpforten.')),
        h('label.small.muted', tr('Teil des Rumpfs')),
        choice([['', tr('Ganz')], ['fore', tr('Vorn (Back)')], ['aft', tr('Achtern (Achterdeck, Poop)')]], () => it.part || '', (v) => {
          it.part = v || undefined;
          if (v) it.len = it.len || (v === 'fore' ? d.bowLen : d.sternLen + 2 * CELL);
          else delete it.len;
          commit();
        }),
        it.part ? h('div.row', { style: { gap: '6px', alignItems: 'center' } }, h('label.small.muted', tr('Länge (Felder)')), num(sq(it.len || d.L), 0.5, sq(d.L), 0.5, (v) => (it.len = v * CELL), tr('Länge des Decks von Bug bzw. Heck aus'))) : null,
        h('div.row', { style: { gap: '6px', alignItems: 'center' } }, h('label.small.muted', tr('Einzug (Felder)')), num(sq(it.inset), 0, 3, 0.5, (v) => (it.inset = v ? v * CELL : undefined), tr('Deck an allen Seiten schmaler als der Rumpf: Aufbauten (Einzug der Bordwand nach oben) oder Laderaum'))),
        h('div.row', { style: { gap: '6px', alignItems: 'center', flexWrap: 'wrap' } }, h('label.small.muted', { title: tr('So weit von Bug bzw. Heck ist die Seite geschlossene Bordwand und das Deck überdacht – der Raum unter Back und Achterdeck') }, tr('Überdacht vorn / achtern')), num(sq(encl[0]), 0, sq(d.L), 0.5, (v) => setEncl(0, v)), num(sq(encl[1]), 0, sq(d.L), 0.5, (v) => setEncl(1, v))),
        floorPicker(() => it.floor, (f) => ((it.floor = f), commit())),
        h('label.inline', ruin, tr('Wrack: Reling und Bordwand mit Lücken')),
        h('div.small.muted', tr('Weiteres Deck dieses Schiffs')),
        h('div.row', { style: { flexWrap: 'wrap', gap: '6px' } },
          h('button.small', { title: tr('Back auf dem Stockwerk darüber; hier wird der Raum darunter überdacht und bekommt ein Schott mit Tür'), onclick: () => addDeck(it, 'fore') }, tr('+ Back darüber')),
          h('button.small', { title: tr('Achterdeck auf dem Stockwerk darüber; hier wird der Raum darunter überdacht und bekommt ein Schott mit Tür'), onclick: () => addDeck(it, 'aft') }, tr('+ Achterdeck darüber')),
          h('button.small', { title: tr('Unterdeck mit Bordwand auf dem Stockwerk darunter'), onclick: () => addDeck(it, 'below') }, tr('+ Deck darunter'))),
        h('button.small.danger', { onclick: remove }, icon('trash'), tr(' Raum löschen')),
      ];
    }
    // --- Kartenbild übernehmen -----------------------------------------------------------------------------------------
    let baking = false;
    /**
     * Was das Spiel über ein Stockwerk wissen muss: Lichter, Wände, Räume, Türen, Fenster und Namen. map: die Karte,
     * deren Zustand (Türen offen/zu, sichtbare Namen, eigene Lichter) erhalten bleibt.
     */
    function playData(sc, map, W, H, loops, isCave) {
          // Feuerstellen und Laternen leuchten: als Lichtquellen der Karte übernehmen (eigene Lichter der Spielleitung bleiben)
          const lights = Object.fromEntries(Object.entries(map.lights || {}).filter(([k]) => !k.startsWith('mb')));
          for (const o of sc.objects) {
            // Licht je Ausführung möglich (z. B. nur das glühende Gussbett): light als Funktion der Variante
            const def = CATALOG[o.t]?.light;
            const l = typeof def === 'function' ? def(o.v || 0) : def;
            if (!l) continue;
            // Lichtpunkt des Gegenstands (bei der Wandfackel ein Stück vor der Wand), mitgedreht
            const [ax, ay] = CATALOG[o.t].lightAt || [0, 0];
            const ra = ((o.rot || 0) * Math.PI) / 180;
            const fx = o.flip ? -ax : ax;
            lights[`mb${o.id}`] = { id: `mb${o.id}`, x: Math.round(o.x + fx * Math.cos(ra) - ay * Math.sin(ra)), y: Math.round(o.y + fx * Math.sin(ra) + ay * Math.cos(ra)), on: true, seed: (o.v % 97) / 10, ...l };
          }
          // Türen: Zustand (offen/zu, verschlossen) bleibt über das erneute Übernehmen hinweg erhalten
          const walls = wallSegments(sc.rooms, sc.walls, sc.openings, loops, moduleOpenings(sc.objects));
          walls.push(...blockWalls(sc.objects, (o) => sprite(o, biomeOf(root), 1), (t) => !!CATALOG[t]?.block));
          const zones = roomZones(sc.rooms, sc.walls, loops, W, H);
          // Massive Mauern: ihr Mauerwerk zählt weder als Raum noch als Hof
          const thickOn = hasThick(sc.rooms, sc.walls);
          const massP = thickOn ? massPolys(sc.rooms, sc.walls, [], { ruin: false }) : [];
          // Unter freiem Himmel: Flächen, die nur von Mauerzügen umschlossen sind (Burghof, ummauerte Stadt). Sie lassen
          // sich aufdecken wie Räume, gelten für „nur innen dunkel“ aber als draußen.
          for (const z of zones) {
            const xs = z.in.filter((_, k) => k % 2 === 0);
            const ys = z.in.filter((_, k) => k % 2 === 1);
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
            let inside = 0;
            let roofed = 0;
            for (let k = 0; k < 400 && inside < 16; k++) {
              const px = x0 + ((k * 0.618034) % 1) * (x1 - x0);
              const py = y0 + ((k * 0.414214) % 1) * (y1 - y0);
              if (!zoneAt({ zones: [{ id: z.id, pts: z.in, holes: z.holes }] }, px, py)) continue;
              if (massP.length && inMass(massP, px, py)) continue;
              inside++;
              const room = roomAt(sc.rooms, px, py);
              if ((room && roomRoofed(room, px, py)) || isCave(px, py)) roofed++;
            }
            if (inside && roofed * 2 < inside) z.out = true;
          }
          // Was die Spielleitung im Spiel von Hand als Hof oder Innenraum eingestuft hat, bleibt so
          for (const pz of map.zones || []) {
            if (!pz.man || !pz.at) continue;
            const z = zoneAt({ zones }, pz.at[0], pz.at[1]);
            if (!z) continue;
            if (pz.out) z.out = true;
            else delete z.out;
            z.man = 1;
            z.at = pz.at;
          }
          const outline = buildingOutline(sc.rooms);
          const doors = {};
          let orphans = 0;
          for (const o of sc.openings) {
            // Fenster und Wandlücken (gap) sind keine Türen
            if (o.k === 'window' || o.k === 'gap') continue;
            // Eine Tür, die an keiner Wand mehr liegt, würde mitten im Raum das Licht sperren
            if ((nearestWall(outline, sc.walls, o.x, o.y)?.d ?? 99) > 8) {
              orphans++;
              continue;
            }
            const prev = map.doors?.[o.id];
            const inner = sc.walls.find((w) => (nearestWall({ segs: [w], arcs: [] }, [], o.x, o.y)?.d ?? 99) < 8);
            // Tür in Reling, Brüstung oder Bordwand eines Schiffs
            const edge = !inner && [...outline.segs.filter((q) => q.hull || q.rail), ...outline.arcs.filter((q) => q.rail)].find((q) => (nearestWall(q.r ? { segs: [], arcs: [q] } : { segs: [q], arcs: [] }, [], o.x, o.y)?.d ?? 99) < 8);
            const d = { id: o.id, x: o.x, y: o.y, a: o.a, w: o.w, open: !!prev?.open, locked: prev ? !!prev.locked : !!o.locked, secret: o.k === 'secret', gate: o.k === 'gate', found: !!prev?.found, wall: inner ? inner.kind || 'wood' : edge ? (edge.hull === 'hull' ? 'hull' : 'rail') : isTimberWall(sc.rooms, o.x, o.y) ? 'timber' : 'stone' };
            // Tür in massiver Mauer: Laibung zu beiden Seiten (für die Räume dahinter und die Geheimtür im Spiel)
            const dep = thickOn ? openingDepth(outline, sc.walls, o) : null;
            if (dep) d.deep = [Math.round(dep.lo), Math.round(dep.hi)];
            d.seg = sealDoor(d, walls);
            // Geheimtür in massiver Mauer: zu wirkt sie wie Mauerwerk – sie sperrt an beiden Mauerseiten
            if (d.secret && dep) d.segs = [sealDoor(d, walls, undefined, dep.lo), sealDoor(d, walls, undefined, dep.hi)];
            if (d.gate && inner) {
              // Tor im Mauerring: die Flügel schwenken in den Hof
              const n = ringOutsides(sc.walls.filter((w) => w.kind === inner.kind)).get(inner);
              if (n) d.sw = n[0] * Math.sin(o.a) - n[1] * Math.cos(o.a) > 0 ? 1 : -1;
            }
            // Räume beiderseits der Tür (null = draußen): geht sie auf, werden sie aufgedeckt
            const k = (sgn) => 26 + (dep ? (sgn < 0 ? -dep.lo : dep.hi) : 0);
            d.z = [-1, 1].map((sgn) => zoneAt({ zones }, o.x - Math.sin(o.a) * k(sgn) * sgn, o.y + Math.cos(o.a) * k(sgn) * sgn)?.id || null);
            doors[o.id] = d;
          }
          if (orphans) toast(tr('{n} Türen liegen an keiner Wand und fehlen deshalb im Spiel.', { n: orphans }), 5000);
          // Tageslicht: Fenster, die ins Freie gehen. Gemerkt werden ein Punkt knapp vor dem Fenster, seine Richtung und
          // Breite und der Raum dahinter – von dort fällt bei „nur innen dunkel“ das Licht in den Raum.
          const windows = [];
          for (const o of sc.openings) {
            if (o.k !== 'window') continue;
            const nx = -Math.sin(o.a);
            const ny = Math.cos(o.a);
            // Schießscharte in massiver Mauer: die Seiten liegen jenseits der Laibung
            const dep = thickOn ? openingDepth(outline, sc.walls, o) : null;
            const k = (sg) => (dep ? (sg < 0 ? -dep.lo : dep.hi) : 0);
            const side = [-1, 1].map((sg) => {
              const z = zoneAt({ zones }, o.x + nx * (30 + k(sg)) * sg, o.y + ny * (30 + k(sg)) * sg);
              return z && !z.out ? z.id : null;
            });
            if (!side[0] === !side[1]) continue; // Fenster zwischen zwei Räumen oder in einer Hofmauer
            const sg = side[0] ? 1 : -1;
            windows.push([Math.round(o.x + nx * (24 + k(sg)) * sg), Math.round(o.y + ny * (24 + k(sg)) * sg), Math.round(o.a * 1000) / 1000, Math.round(o.w), side[0] || side[1]]);
          }
          // Namen: ob die Spieler sie sehen, bleibt über das erneute Übernehmen hinweg erhalten
          // Bemalte Reisekarte: die Namen tragen den Stil, damit das Spiel sie ebenso schreibt (drawLabel)
          const labels = Object.fromEntries((sc.labels || []).filter((l) => l.text).map((l) => [l.id, { id: l.id, x: l.x, y: l.y, text: l.text, size: l.size || 'm', kind: l.kind || 'place', rot: l.rot || 0, ...(l.tone ? { tone: l.tone } : {}), ...(typeof l.nat === 'boolean' ? { nat: l.nat } : {}), ...(l.font ? { font: l.font } : {}), ...(root.style === 'illustrated' ? { style: 'illustrated' } : {}), shown: map.labels?.[l.id]?.shown !== false }]));
          return { lights, walls, zones, doors, windows, labels };
    }
    /**
     * Weitere Stockwerke fürs Spiel: je Stockwerk ein weiteres Bild derselben Karte mit eigenen Wänden, Türen, Räumen,
     * Lichtern, Namen, eigenem Nebel und eigener Beleuchtung (map.uppers, map.lowers). In einem Obergeschoss scheint
     * alles darunter abgedunkelt durch, ein Untergeschoss liegt für sich im Fels. Gezeigt wird ein Stockwerk erst, wenn
     * die Spielleitung es einblendet. Liefert die Änderungen.
     */
    async function bakeFloors(map, W, H, want = { enabled: false }, groundLight = map.lighting) {
      const used = (list, keys) => {
        let n = list.length;
        while (n && !keys.some((k) => list[n - 1][k].length)) n--;
        return n;
      };
      const ups = root.uppers || [];
      const lows = root.lowers || [];
      const nUp = used(ups, ['rooms', 'objects', 'walls']);
      const nDown = used(lows, ['rooms', 'objects', 'walls', 'cave']);
      const prevUp = Array.isArray(map.uppers) ? map.uppers : [];
      const prevDown = Array.isArray(map.lowers) ? map.lowers : [];
      const image = async (cv, f) => {
        let blob = await new Promise((res) => cv.toBlob(res, 'image/webp', 0.92));
        if (!blob || blob.type !== 'image/webp') blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.92));
        const [asset] = await uploadFiles(cid, [new File([blob], `${map.name} – ${floorLabel(f, nUp, nDown, tr)}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: blob.type })]);
        return asset.id;
      };
      // Nebel, Beleuchtung und Zustände (Türen, sichtbare Namen, eigene Lichter) eines Stockwerks bleiben erhalten; ein
      // neues beginnt mit dem Nebel so, wie er im Erdgeschoss steht (an oder aus)
      const fog = (prev) => prev?.fog || { enabled: !!map.fog?.enabled, ops: [] };
      const upOut = [];
      if (nUp) renderer.compose(root); // unten mit geschlossenen Türen – in den Bildern der Obergeschosse bewegt sich dort nichts
      lowKey = null;
      for (let i = 1; i <= nUp; i++) {
        const up = ups[i - 1];
        const prev = prevUp[i - 1] || null;
        await upR(i).ready(up);
        const assetId = await image(upR(i).compose(up, { noDoors: true, under: underOf(i) }), i);
        // Obergeschosse: ein neues beginnt wie das Erdgeschoss; ein vorhandenes folgt der Tageszeit, solange es von
        // selbst gesetzt ist
        const lighting = prev?.lighting ? autoLight(prev.lighting, want, false) || prev.lighting : { enabled: false, ambient: 0.15, ...(groundLight || {}) };
        upOut.push({ assetId, ...playData(up, prev || {}, W, H, [], () => false), fog: fog(prev), lighting });
        // fürs nächste Stockwerk liegt dieses mit geschlossenen Türen darunter
        if (i < nUp) upR(i).compose(up, { under: underOf(i) });
      }
      const downOut = [];
      for (let i = 1; i <= nDown; i++) {
        const low = lows[i - 1];
        const prev = prevDown[i - 1] || null;
        const R = lowR(i);
        await R.ready(low);
        const assetId = await image(R.compose(low, { noDoors: true }), -i);
        // unter der Erde ist es dunkel: ein neues Untergeschoss beginnt mit eingeschalteter Beleuchtung
        downOut.push({ assetId, ...playData(low, prev || {}, W, H, R.terrain.caveLoops.map((L) => L.pts), (x, y) => R.isCave(x, y)), fog: fog(prev), lighting: prev?.lighting || { enabled: true, ambient: 0.12 } });
        R.compose(low); // im Kartenbauer wieder mit Türen
      }
      // Bilder, die keiner mehr braucht, wieder entfernen
      const keep = new Set([...upOut, ...downOut].map((u) => u.assetId));
      const old = [...prevUp, ...prevDown].map((u) => u?.assetId).filter((id) => id && !keep.has(id));
      const inUse = (id) => Object.values(S().maps).some((m) => m.assetId === id || [...(m.uppers || []), ...(m.lowers || [])].some((u) => u?.assetId === id));
      if (old.length) setTimeout(() => old.forEach((id) => !inUse(id) && api('DELETE', `/api/campaigns/${cid}/assets/${id}`).catch(() => {})), 2000);
      if (!nUp && !nDown && !prevUp.length && !prevDown.length) return [];
      const clampF = (f) => Math.max(-nDown, Math.min(nUp, Math.trunc(Number(f) || 0)));
      const ops = [{ t: 'merge', p: ['maps', mapId], v: { uppers: nUp ? upOut : null, lowers: nDown ? downOut : null, floor: clampF(map.floor) } }];
      // Figuren auf einem Stockwerk, das es nicht mehr gibt, rücken auf das nächste vorhandene
      for (const t of Object.values(map.tokens || {})) if (t.f && clampF(t.f) !== t.f) ops.push({ t: 'set', p: ['maps', mapId, 'tokens', t.id, 'f'], v: clampF(t.f) });
      return ops;
    }
    async function bake() {
      if (baking || !scene) return false;
      baking = true;
      bakeBtn.disabled = true;
      status.textContent = tr('Kartenbild wird erzeugt …');
      try {
        delete root.unbaked;
        await api('PUT', url, root);
        await renderer.ready(root);
        // Teile ausgeschalteter oder entfernter Packs kommen nicht ins Kartenbild (dort bleibt die Stelle leer)
        const lost = [root, ...(root.uppers || []), ...(root.lowers || [])].reduce((n, sc) => n + missingIn(sc.objects || []), 0);
        if (lost) toast(tr('{n} Teile aus ausgeschalteten oder entfernten Packs fehlen im Kartenbild.', { n: lost }), 5000);
        const cv = renderer.compose(root, { noDoors: true }); // Türen zeichnet das Spiel selbst – sie gehen auf und zu
        lowKey = null;
        const { W, H } = sceneSize(root);
        let blob = await new Promise((res) => cv.toBlob(res, 'image/webp', 0.92));
        if (!blob || blob.type !== 'image/webp') blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.92));
        const map = S().maps[mapId];
        const file = new File([blob], `${map.name}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: blob.type });
        const [asset] = await uploadFiles(cid, [file]);
        const old = map.built ? map.assetId : null;
        const { lights, walls, zones, doors, windows, labels } = playData(root, map, W, H, renderer.terrain.caveLoops.map((L) => L.pts), (px, py) => renderer.isCave(px, py));
        // Beleuchtung von selbst: Dungeon und Höhle liegen im Dunkeln, erzeugte Karten am Abend oder bei Nacht ebenso.
        // Gesetzt wird beim ersten Übernehmen, sofern die Beleuchtung noch auf dem Startwert steht – und später nur,
        // solange sie noch so ist, wie sie von selbst gesetzt wurde (auto); hat die Spielleitung sie geändert, bleibt sie.
        const want = biomeOf(root).solid ? { enabled: true, ambient: 0.12 } : root.time === 'evening' ? { enabled: true, ambient: 0.5 } : root.time === 'night' ? { enabled: true, ambient: 0.2 } : { enabled: false };
        const lighting = autoLight(map.lighting, want, !map.assetId);
        const upper = await bakeFloors(map, W, H, want, lighting || map.lighting);
        // Regionalkarte: Sechseckraster in Meilen, Gelände fürs Reisewerkzeug, Orte (region-play.js); sonst null
        const region = await regionPlayData(root, map);
        // Kartenart passend zum Maßstab (Regionalkarte → Reise-/Weltkarte, Übersicht → Ortskarte), solange nicht von Hand geändert
        const kind = autoMapKind(map, root.scale, !map.assetId);
        // Belebt: zuletzt gewählter Wert (Kartenbauer oder Karteneinstellungen); die Bewegung nur für belebte Karten berechnen
        const still = typeof map.still === 'boolean' ? map.still : !!root.still;
        sync.do([
          lighting && { t: 'set', p: ['maps', mapId, 'lighting'], v: lighting },
          { t: 'merge', p: ['maps', mapId], v: { assetId: asset.id, width: W, height: H, built: true, doors, labels, zones, walls, windows, anim: still ? null : renderer.animData(root), still, lights, ...(kind || {}) } },
          // Übersichtskarten zeigen beim ersten Übernehmen kein Raster – es stört auf Stadt- und Landkarten
          { t: 'merge', p: ['maps', mapId, 'grid'], v: { size: CELL, offsetX: 0, offsetY: 0, cols: 0, rows: 0, ...(!map.assetId && root.scale === 'overview' ? { show: false } : {}) } },
          ...regionOps(mapId, map, region),
          ...upper,
        ]);
        if (old && old !== asset.id && !Object.values(S().maps).some((m) => m.id !== mapId && m.assetId === old)) api('DELETE', `/api/campaigns/${cid}/assets/${old}`).catch(() => {});
        baked = true;
        draw();
        status.textContent = tr('Kartenbild übernommen');
        return true;
      } catch (err) {
        root.unbaked = true;
        save();
        status.textContent = '';
        toast(tr('Kartenbild konnte nicht übernommen werden: {message}', { message: err.message }), 5000);
        return false;
      } finally {
        baking = false;
        bakeBtn.disabled = false;
        if (reloadAfterBake) {
          reloadAfterBake = false;
          onScene({ mapId });
        }
      }
    }
    async function leave(route) {
      // Wie bisher: „Nicht übernehmen“ (auch Esc) verlässt den Kartenbauer ohne neues Kartenbild. Gefragt wird nur, wenn
      // es etwas zu übernehmen gibt: nach echten Änderungen – oder wenn die Karte noch gar kein Kartenbild hat (sonst
      // bliebe der Spieltisch mit ihr schwarz).
      const map = S().maps[mapId];
      if (!baked && map && !map.assetId) {
        if (await confirm2(tr('Die Karte hat noch kein Kartenbild. Ohne Kartenbild bleibt der Spieltisch mit ihr schwarz. Jetzt übernehmen?'), { ok: tr('Übernehmen'), cancel: tr('Ohne Kartenbild verlassen') })) await bake();
      } else if (!baked && edited && (await confirm2(tr('Die Karte wurde geändert. Kartenbild jetzt übernehmen?'), { ok: tr('Übernehmen'), cancel: tr('Nicht übernehmen') }))) await bake();
      go(route);
    }

    // --- Start -------------------------------------------------------------------------------------------------------
    (async () => {
      status.textContent = tr('Lädt …');
      // Asset-Packs (mb-packs.js) gleichzeitig mit der Szene holen – ohne Server bleibt der eingebaute Katalog
      const packsReady = loadPacks({ fresh: true });
      try {
        root = await api('GET', url);
      } catch {
        root = null;
      }
      await packsReady;
      started = true;
      let fresh = false;
      if (!root || typeof root !== 'object' || !root.cols) {
        // neue Karte: mit der gewählten Vorlage beginnen, sonst leer
        root = takeTemplate(mapId) || newScene();
        baked = false;
        fresh = !!(root.objects?.length || root.rooms?.length);
      }
      // Bauplan geändert, ohne dass das Kartenbild übernommen wurde (hier oder über die MCP-Schnittstelle)
      if (root.unbaked) baked = false;
      // Über die MCP-Schnittstelle erzeugt: Füllbereiche (und offene Einrichtung) jetzt hier füllen
      const pending = !!root._populate;
      delete root._populate;
      // fehlende Listen älterer Stände ergänzen, Obergeschoss anbinden
      link();
      // „Belebt“ lässt sich auch in den Karteneinstellungen umstellen (map.still) – dann gilt das auch hier
      const stillSet = S().maps[mapId]?.still;
      if (typeof stillSet === 'boolean') root.still = stillSet ? true : undefined;
      // erzeugte Szenen (Generatoren) bringen leere Füllbereiche und einzurichtende Räume mit: jetzt füllen
      if ((fresh || pending) && (root._furnish || root.fills.some((f) => !root.objects.some((o) => o.fill === f.id)))) {
        syncTop();
        status.textContent = tr('Karte entsteht …');
        await new Promise((r) => setTimeout(r, 30));
        populate();
      }
      if (fresh || pending) save();
      history.push(JSON.stringify(root));
      hIndex = 0;
      undoBtn.disabled = redoBtn.disabled = true;
      syncTop();
      setTool('select');
      // Ohne Anzeige: gleich übernehmen (bake speichert die Szene vorher) und melden – kein Einpassen, kein Zeichnen
      if (opts.auto) return opts.auto(await bake());
      await new Promise((r) => requestAnimationFrame(r));
      fit();
      status.textContent = '';
      recompose();
      // neue Karte mit Wunsch an die KI: gleich entwerfen lassen
      const wish = takeWish(mapId);
      if (wish && ai.text) aiMap(wish);
    })();

    return {
      el,
      refresh(changed) {
        if (!S().maps[mapId]) return go('maps');
        if ((changed.has('maps') || changed.has('*')) && document.activeElement !== name) name.value = S().maps[mapId].name;
      },
    };
  };
}
