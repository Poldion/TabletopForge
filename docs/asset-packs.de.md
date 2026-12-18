# Eigene Asset-Packs bauen

*English version: [asset-packs.md](asset-packs.md)*

Ein **Asset-Pack** bringt zusätzliche Teile in den Kartenbauer von Tabletop Forge – Möbel, Gebäude, Pflanzen,
Effekte – ohne App-Update. Ein Pack kann außerdem **Kartengeneratoren** enthalten: neue Kartenarten im Dialog „Karte
erzeugen“. Diese Anleitung beschreibt alles, was ein Pack enthalten darf, mit allen Feldern, Grenzen und Vorgaben – so
dass du (oder ein anderes Sprachmodell) ohne Blick in den Quelltext ein funktionierendes Pack bauen kannst. Ein
vollständiges Beispiel liegt unter [`examples/packs/huettenstadt`](../examples/packs/huettenstadt) („Hüttenstadt“),
am Ende Schritt für Schritt erklärt.

Inhalt: [Was ist ein Pack](#was-ist-ein-pack) · [Aufbau der ZIP](#aufbau-der-zip) · [pack.json](#packjson)
· [Teile](#teile) · [Bilder und SVG-Regeln](#bilder-und-svg-regeln) · [Licht](#licht) · [Ebenen, Höhe, Sicht](#ebenen-höhe-sicht)
· [Animation](#animation) · [Kartengeneratoren](#kartengeneratoren) · [Generator-Schnittstelle](#generator-schnittstelle-apiversion-1)
· [Szenenformat](#szenenformat) · [Installieren, Aktualisieren, Versionen](#installieren-aktualisieren-versionen)
· [Fehlermeldungen und häufige Fehler](#fehlermeldungen-und-häufige-fehler) · [Beispiel-Pack Schritt für Schritt](#beispiel-pack-schritt-für-schritt)

## Was ist ein Pack

- Eine ZIP-Datei mit `pack.json` und Bildern (SVG, PNG, WebP), für Kartengeneratoren zusätzlich JavaScript-Dateien.
- Installiert unter **Einstellungen › Asset-Packs › Pack installieren (ZIP)**. Packs gelten für **alle Kampagnen**
  des Servers und lassen sich einzeln ein- und ausschalten. Ausgeschaltete oder entfernte Packs hinterlassen
  Platzhalter (gestrichelter Rahmen mit Namen), wo ihre Teile gesetzt waren – nichts geht kaputt.
- Jedes Teil steht im Katalog des Kartenbauers unter der Kennung `pack:<Pack-Kennung>/<Teil-Kennung>` in seiner
  Kategorie und ist über Namen, Tags und den Pack-Namen auffindbar.
- **Bild-Packs** (nur Teile) darf jede Spielleitung installieren. **Generator-Packs** enthalten Programmcode und
  dürfen nur **Admins** installieren (ohne eingerichtete Konten gilt jeder als Admin). Siehe [Sicherheit](#sicherheit).
- Packs liegen auf dem Server (`DATA_DIR/packs/`) und gehören **nicht** zur Kampagnen-Sicherung. Eine Kampagne, die auf
  einem anderen Server eingespielt wird, zeigt Platzhalter, bis dort dieselben Packs installiert sind. Schon
  übernommene Kartenbilder behalten ihre Teile.
- Einzelne Bilder lassen sich auch direkt im Kartenbauer hochladen (Werkzeug „Gegenstand“ › „Eigenes Teil …“). Sie
  landen im Pack „Eigene Teile“ (Kennung `eigene`, reserviert).

## Aufbau der ZIP

```
huettenstadt-1.0.0.zip
├── pack.json                 ← Pflicht, ganz oben (oder in genau einem Ordner)
├── images/
│   ├── blast-furnace.svg
│   └── casting-bed-hot.svg
└── gen/
    └── smiths-quarter.js     ← nur für Kartengeneratoren
```

- Pfade in `pack.json` sind relativ zu `pack.json`, mit `/`, höchstens drei Ordner tief, jeder Teil aus Buchstaben,
  Ziffern, `_`, `.`, `-` (kein Punkt am Anfang, höchstens 80 Zeichen). Bilder enden auf `.svg`, `.png` oder `.webp`,
  Skripte auf `.js`. `..`, absolute Pfade, Verknüpfungen und andere Dateien werden nicht angenommen; Dateien, die
  `pack.json` nicht nennt, werden ignoriert.
- Grenzen: Archiv 50 MB, höchstens 1000 Einträge, entpackt 250 MB, `pack.json` 1 MB, SVG 2 MB, PNG/WebP 10 MB
  (animierte Bilder 20 MB), höchstens 4096 Pixel je Seite, Skripte je 1 MB. Alle Packs zusammen: höchstens 100 Packs
  und 1 GB.
- Jedes ZIP-Programm geht. Im Repository liegt ein Helfer ohne Abhängigkeiten:
  `node examples/packs/tools/zip-pack.mjs <Ordner> [ziel.zip]` (pack.json landet oben, versteckte Dateien bleiben weg).

## pack.json

Texte, die Nutzer sehen, sind eine Zeichenkette oder ein Objekt `{ "de": "…", "en": "…" }` (mindestens eins; die
andere Sprache fällt darauf zurück). Gezeigt wird die Sprache der Oberfläche.

| Feld | Typ | Pflicht | Regeln / Vorgabe |
|---|---|---|---|
| `packFormat` | Zahl | nein | `1` (bisher das einzige Format; eine höhere Zahl wird mit „bitte aktualisieren“ abgelehnt) |
| `id` | Text | **ja** | Kleinbuchstaben, Ziffern, `-`; 1–40 Zeichen; kein `-` am Anfang oder Ende; `eigene` ist reserviert. Gleiche Kennung = gleiches Pack (Aktualisierung) |
| `name` | Text (de/en) | **ja** | ≤ 80 Zeichen |
| `version` | Text | **ja** | Versionsnummer `HAUPT.NEBEN.PATCH`, optional `-zusatz` (z. B. `1.2.0`, `2.0.0-beta.1`) |
| `author` | Text | **ja** | ≤ 80 Zeichen |
| `description` | Text (de/en) | nein | ≤ 500 Zeichen, steht in der Pack-Liste |
| `license` | Text | nein | ≤ 80 Zeichen (z. B. `CC-BY-4.0`) |
| `categories` | Liste | nein | eigene Katalog-Kategorien, ≤ 40, siehe unten |
| `pieces` | Liste | ja¹ | 1–500 Teile, siehe [Teile](#teile) |
| `generators` | Liste | nein | ≤ 20 Kartengeneratoren, siehe [Kartengeneratoren](#kartengeneratoren) – nur Admins |

¹ Ein Pack mit mindestens einem Generator darf ohne Teile auskommen (`pieces` fehlt oder `[]`).

Unbekannte Felder sind überall Fehler (Tippfehler wie `hieght` werden gemeldet statt still übergangen).

**Eigene Kategorien** – `{ "id": "ironworks", "name": { "de": "Hüttenwerk", "en": "Ironworks" } }`. Die Kennung folgt
den Regeln der Teile-Kennungen und darf keine eingebaute Kategorie sein. Eingebaut: `furniture`, `goods`, `dungeon`,
`building`, `fortress`, `outdoor`, `nature`, `ship`, `region`. Der Katalog zeigt eine eigene Kategorie als „Name ·
Pack-Name“.

## Teile

| Feld | Typ | Pflicht | Regeln / Vorgabe |
|---|---|---|---|
| `id` | Text | **ja** | Buchstaben, Ziffern, `_`, `-`; beginnt mit Buchstabe oder Ziffer; ≤ 40 Zeichen; eindeutig im Pack |
| `name` | Text (de/en) | **ja** | ≤ 60 Zeichen |
| `category` | Text | **ja** | eingebaute Kategorie oder eine aus `categories` des Packs |
| `tags` | Liste von Texten | nein | ≤ 20 Suchwörter, je ≤ 30 Zeichen |
| `size` | `[b, h]` | eins von beiden | Größe in Feldern (1 Feld = 5 Fuß = 70 Pixel), je 0,1–40 |
| `sizePx` | `[b, h]` | eins von beiden | Größe in Kartenpixeln, je 4–2800 |
| `scalable` | bool | nein | `false`; `true` = im Kartenbauer frei skalierbar (0,2–4) |
| `images` | Liste | eins von beiden | 1–16 Bildpfade; jedes Bild ist eine Ausführung |
| `variants` | Liste | eins von beiden | 1–16 Objekte `{ image, name?, light? }`, siehe unten |
| `layer` | Text | nein | `normal` (Vorgabe), `rug` (am Boden, unter allem), `roof` (über allen anderen Teilen, wie Dächer oder Baumkronen) |
| `height` | Zahl | nein | 0–120 Fuß; Vorgabe 10 (`rug`: 0). Bestimmt den Schlagschatten |
| `blocksSight` | bool | nein | `false`; `true` = sperrt im Spiel Licht und Sicht wie ein geschlossenes Gebäude (außer das gesetzte Objekt ist als offen markiert) |
| `wallMount` | bool oder Zahl | nein | `false`; `true` = die Rückseite liegt an der Wand, wenn man es an eine Wand stellt; Zahl (0–140 Pixel) = Abstand der Mitte von der Wand |
| `noFlip` | bool | nein | `false`; `true` = wird nie gespiegelt (Bilder mit fester Licht- und Schattenseite) |
| `light` | Objekt | nein | Lichtquelle, siehe [Licht](#licht) |
| `animation` | Objekt | nein | siehe [Animation](#animation) |

**Ausführungen.** Mit `images` ist Ausführung *n* einfach das *n*-te Bild. Mit `variants` hat jede Ausführung einen
Namen (im Kartenbauer sichtbar) und eigenes Licht: `"light": { … }` ersetzt das Licht des Teils für diese
Ausführung, `"light": null` heißt: diese Ausführung leuchtet nicht. Ein gesetztes Objekt wählt seine Ausführung über
seine Nummer `v` (`v` modulo Anzahl). Beispiel – ein Gussbett, das nur glühend leuchtet:

```json
"variants": [
  { "image": "images/casting-bed-cold.svg", "name": { "de": "erkaltet", "en": "cold" }, "light": null },
  { "image": "images/casting-bed-hot.svg", "name": { "de": "glühend", "en": "glowing" }, "light": { "bright": 5, "dim": 10, "color": "#ff8a3a", "flicker": true } }
]
```

## Bilder und SVG-Regeln

- Teile **von oben gesehen** zeichnen, Hintergrund durchsichtig. Das Bild wird auf die Teilgröße gestreckt; das
  Seitenverhältnis von `size`/`sizePx` einhalten. Der eingebaute Katalog nutzt eine dunkle Kontur, gedeckte Farben und
  Licht von links oben – Teile in diesem Stil passen am besten.
- **SVG** ist erste Wahl (scharf in jeder Vergrößerung). Jedes SVG wird beim Installieren aus einer Liste erlaubter
  Bestandteile neu aufgebaut:
  - bleibt: Formen, Pfade, Text, Gruppen, `defs`/`use`/`symbol`, Verläufe, Muster, Schnittpfade, Masken, Marker,
    `style`, alle SVG-Filter (`filter`, `fe…`), eingebettete Rasterbilder als `data:image/png|jpeg|gif|webp;base64,…`;
  - fliegt raus: `script`, `foreignObject`, Animationselemente (`animate`, `set` …), Links (`a`), Ereignis-Attribute
    (`on…`), fremde Namensräume (Inkscape, Sodipodi …), `DOCTYPE`/Entitäten, jeder Verweis auf eine andere Datei oder
    Adresse (`href` nur auf `#id`, `url(#id)` nur intern), CSS `@import`, `@font-face`, `image-set`, CSS-Deklarationen
    mit Backslash-Escapes (`u\72l(…)`);
  - gegen „Render-Bomben“: höchstens 100 `<use>` je Datei und kein `<use>`, dessen Ziel selbst ein `<use>` ist oder
    eines enthält (verschachtelte `<use>` vervielfachen sich exponentiell); solche `<use>` werden mit Hinweis entfernt.
    Mehr als 20 000 Elemente werden abgelehnt („Bild … ist zu aufwendig“). Wiederholte Teile direkt zeichnen oder nur
    auf einfache Formen verweisen.
  - Wurde etwas entfernt, meldet das Installieren „Bild …: n unerlaubte Bestandteile entfernt“. Inkscape: als
    „Normales SVG“ speichern.
- **PNG** und **WebP** werden mit einer Bildbibliothek geprüft (echtes Bild, ≤ 4096 Pixel je Seite). Gut für gemalte
  Teile; etwa 70 Pixel je Feld, für Schärfe bis doppelt so viel.
- Bilder liefert der Server nur an die App selbst aus (mit `nosniff` und Sandbox-Richtlinie); sie laufen nie als Seite.

## Licht

`"light": { "bright": 15, "dim": 30, "color": "#ff8a3a", "flicker": true, "at": [0, -20] }`

| Feld | Regeln / Vorgabe |
|---|---|
| `bright` | Radius hellen Lichts in Fuß, 0–200 |
| `dim` | Radius dämmrigen Lichts in Fuß, 0–200 (mindestens eins von `bright`/`dim`) |
| `color` | `#rrggbb`, Vorgabe `#ffd9a0` (warmes Kerzenlicht) |
| `flicker` | `true` = flackerndes Feuer, Vorgabe `false` |
| `at` | `[x, y]` Lage des Lichts gegenüber der Mitte des Teils in Pixeln (−1400…1400), dreht und spiegelt mit |

Licht wirkt im Spiel bei eingeschalteter dynamischer Beleuchtung (Karteneinstellungen). Ausführungen können das Licht
ersetzen (siehe oben).

## Ebenen, Höhe, Sicht

- `layer: "rug"` liegt flach unter allem (Teppiche, Gussbetten, Pfützen); `normal` ist Möbelhöhe; `roof` liegt über
  allen anderen Teilen wie Dächer und Baumkronen.
- `height` (Fuß) bestimmt die Länge des Schlagschattens im Kartenbild.
- `blocksSight: true` macht den gedrehten Umriss des Teils im Spiel zu Wänden für Licht und Sicht (wie ein
  geschlossenes Haus von außen).

## Animation

`"animation": { "effect": "glow", "speed": 0.8, "color": "#ff8a3a", "at": [0, 0] }` – oder ein eigenes animiertes Bild:
`"animation": { "image": "images/rad-anim.webp", "speed": 1 }`.

| Feld | Regeln |
|---|---|
| `effect` | `sway` (wiegt sich, wie Bäume oder Fahnen), `glow` (pulsierendes Leuchten; `pulse` ist dasselbe), `spin` (dreht sich, wie Mühlräder), `bob` (schaukelt, wie Boote), `smoke` (aufsteigender Rauch) |
| `image` | animiertes WebP oder PNG (APNG) im Pack, liegt statt eines Effekts über dem Teil (entweder `effect` oder `image`) |
| `speed` | 0,25–4, Vorgabe 1 |
| `at` | `[x, y]` Pixel gegenüber der Mitte (Vorgabe: Lage des Lichts, sonst die Mitte) |
| `color` | `#rrggbb` für `glow` und `smoke` |

Animationen laufen, wenn die Karte belebt ist (Kartenbauer-Häkchen „Belebt“, auch in den Karteneinstellungen). Auf
schwachen Tischgeräten (sparsame Darstellung, z. B. Raspberry Pi oder Orange Pi als Kiosk) laufen höchstens 30
Effekte, eigene animierte Bilder bleiben still; auf normalen Geräten bis zu 200 Effekte und 60 animierte Bilder. Wird
ein Kiosk zu heiß, pausiert die Belebung. Im Kartenbild selbst ist immer das unbewegte Teil.

## Kartengeneratoren

Ein Generator ist ein ES-Modul (`.js`) im Pack, das aus wenigen Eckdaten eine ganze Karte baut. Er erscheint als
weiterer Reiter im Dialog „Karte erzeugen“ (Kartenbauer › Auswahl-Werkzeug › „Karte erzeugen …“, „Karte erzeugen“
bei einer neuen Karte und im Spiel unter Stegreif › Karte erzeugen), neben den eingebauten Arten, mit dem Pack-Namen in
der Beschreibung. Dem KI-Kartenentwurf werden Pack-Generatoren nicht angeboten.

```json
"generators": [
  {
    "id": "smithsQuarter",
    "apiVersion": 1,
    "name": { "de": "Schmiedeviertel", "en": "Smiths' quarter" },
    "description": { "de": "Gasse mit Schmieden …", "en": "A lane with smithies …" },
    "script": "gen/smiths-quarter.js",
    "uses": ["anvil", "barrel", "streetLamp"],
    "params": [
      { "id": "size", "type": "select", "label": { "de": "Größe", "en": "Size" }, "default": "M",
        "options": [ { "value": "S", "label": "Klein" }, { "value": "M", "label": "Mittel" } ] },
      { "id": "forges", "type": "number", "label": "Schmieden", "min": 1, "max": 4, "step": 1, "default": 2 },
      { "id": "night", "type": "bool", "label": "Nacht", "default": false },
      { "id": "name", "type": "text", "label": "Name", "default": "" }
    ]
  }
]
```

| Feld | Typ | Pflicht | Regeln / Vorgabe |
|---|---|---|---|
| `id` | Text | **ja** | wie eine Teile-Kennung; eindeutig im Pack. Die Kartenart heißt `pack:<Pack>/<id>` |
| `apiVersion` | Zahl | **ja** | `1` – Version der [Generator-Schnittstelle](#generator-schnittstelle-apiversion-1). Andere Werte werden abgelehnt |
| `name` | Text (de/en) | **ja** | ≤ 60 Zeichen, Reiter im Dialog |
| `description` | Text (de/en) | nein | ≤ 300 Zeichen, steht unter den Reitern |
| `script` | Text | **ja** | Pfad der `.js`-Datei im Pack |
| `uses` | Liste | nein | ≤ 300 Katalog-Kennungen, deren **Größe** der Generator braucht (`api.size`), z. B. `"anvil"` oder `"pack:anderes/kiste"`. Die Größen der eigenen Pack-Teile kommen immer mit |
| `params` | Liste | nein | ≤ 12 Eckdaten für den Dialog, siehe unten |

**Eckdaten (`params`)** – je `{ id, type, label, … }`; `id`: Buchstabe, dann Buchstaben, Ziffern, `_` (≤ 30 Zeichen,
eindeutig); `label`: Text ≤ 60 Zeichen.

| `type` | weitere Felder | im Dialog | Wert für `generate` |
|---|---|---|---|
| `select` | `options`: 1–30 × `{ value, label }` (`value` = Kennung ≤ 40 Zeichen oder Zahl), `default` (einer der Werte; Vorgabe: der erste) | Knopfreihe | der gewählte `value` |
| `number` | `min`, `max` (min < max), `step` (> 0, Vorgabe 1), `default` (Vorgabe: `min`) | Schieberegler mit Zahl | Zahl, auf min…max begrenzt |
| `bool` | `default` (`true`/`false`, Vorgabe `false`) | Knöpfe Nein / Ja | `true` oder `false` |
| `text` | `default` (Text ≤ 60, Vorgabe `""`) | Textfeld | Text ≤ 60 Zeichen |

Unpassende Werte fallen auf die Vorgabe zurück. Eine Eckdate mit der Kennung `time` und den Werten `day`, `evening`,
`night` stellt zusätzlich die Beleuchtung der übernommenen Karte ein (alternativ selbst `scene.time` setzen).

### Das Skript

Ein ES-Modul **ohne Importe**, das `generate` exportiert (oder eine Standardfunktion):

```js
export function generate(params, api) {
  const scene = api.newScene(30, 20, 'town');
  const b = api.builder(scene);
  const room = b.room(2, 2, 6, 5, 'wood');  // Felder
  b.door(4, 6, 2);                           // Tür in der unteren Wand
  b.put('anvil', 5 * api.CELL, 4 * api.CELL);
  return { scene, rooms: [{ id: room.id, theme: 'smithy' }] };
}
```

- `params`: die Werte der Eckdaten (Tabelle oben). `api`: das Hilfsobjekt, siehe unten.
- Rückgabe `{ scene, rooms? }` (oder nur die Szene). Darf `async` sein.
- Zufall **nur** über `api.random` / `api.rng(seed)`, nie `Math.random`: Jeder Klick auf „Erzeugen“ bringt einen neuen
  Startwert (eine neue Variante); derselbe Startwert muss dieselbe Karte ergeben.
- Muss nach **20 Sekunden** fertig sein; das Ergebnis darf als JSON höchstens 8 MB groß sein.
- `console.log` geht und erscheint in den Entwicklerwerkzeugen des Browsers (Konsole des Workers). Fehler sieht die
  Spielleitung mit Zeile im Skript, z. B. `Fehler im Generator: … (smiths-quarter.js:42:7)`.

### Sicherheit

Generator-Code ist fremder Code. Tabletop Forge behandelt ihn so:

1. **Nur Admins.** `POST /api/packs` lehnt Packs mit `generators` für Spielleitungen ohne Admin-Recht ab (HTTP 403,
   „Dieses Pack enthält Kartengeneratoren (Programmcode) – nur Admins dürfen es installieren.“). Bild-Packs bleiben
   für jede Spielleitung offen. Generator-Packs nur aus vertrauenswürdiger Quelle installieren.
2. **Skript als Text.** Skripte liefert `/api/packs/<id>/scripts/<pfad>` nur aus, wenn `generators[].script` sie nennt,
   nur an angemeldete Spielleitungen, als `text/plain` mit `nosniff` – der Browser führt sie nie als Seitenskript aus.
3. **Sandbox.** Der Kartenbauer startet einen eigenen Web Worker aus `/js/pack-sandbox.js`. Dieses Worker-Skript trägt
   eine eigene Content-Security-Policy `default-src 'none'; script-src blob:` – kein `fetch`, XHR, WebSocket,
   EventSource, keine weiteren Worker, kein Nachladen von Skripten der App oder fremder Server, kein `eval`/`new
   Function`. Bevor dein Modul geladen wird, entfernt der Worker zusätzlich `fetch`, `XMLHttpRequest`, `WebSocket`,
   `EventSource`, `importScripts`, `indexedDB`, `caches`, `BroadcastChannel`, `Worker`, `postMessage`,
   `navigator.storage` und Ähnliches. Es gibt kein DOM, kein `window`, kein `document`, keine Cookies, kein
   `localStorage`. Das Modul wird von einer `blob:`-Adresse geladen – relative Importe gehen darum nicht; alles gehört
   in eine Datei.
4. **Zeitgrenze.** Nach 20 Sekunden ohne Antwort wird der Worker beendet; die Seite bleibt die ganze Zeit bedienbar
   (eine Endlosschleife blockiert nur den Worker).
5. **Prüfung des Ergebnisses.** Die gelieferte Szene wird Feld für Feld neu aufgebaut (siehe [Szenenformat](#szenenformat)):
   nur bekannte Felder mit gültigen Werten, endliche Zahlen in Grenzen, begrenzte Listenlängen, gültige und eindeutige
   Kennungen; unbekannte Katalog-Kennungen fallen weg (Hinweis „n unbekannte Teile ausgelassen (…)“), Texte verlieren
   Steuerzeichen und spitze Klammern und gelten als reiner Text. Erst dann ersetzt die Szene den Inhalt des
   Kartenbauers (Strg+Z macht es rückgängig). Schlägt der Generator fehl, bleibt die Karte, wie sie war.

**Bekannte Grenze:** Browser begrenzen den Speicher eines Workers nicht. Ein Generator, der riesige Mengen Speicher
belegt, kann den Browser-Tab abstürzen lassen, bevor die Zeitgrenze greift – ein Grund mehr, Generator-Packs nur aus
vertrauenswürdiger Quelle zu installieren.

## Generator-Schnittstelle (apiVersion 1)

`api` ist eingefroren; alles Folgende bleibt für `apiVersion: 1` stabil.

| Bestandteil | Beschreibung |
|---|---|
| `api.apiVersion` | `1` |
| `api.CELL` | `70` – Pixel je Feld (5 Fuß) |
| `api.seed` | Startwert dieses Laufs (ganze Zahl) |
| `api.lang` | `'de'` oder `'en'` – Sprache der Oberfläche (für Raum- oder Ortsnamen) |
| `api.params` | die Werte der Eckdaten (wie das erste Argument) |
| `api.random` | Zufallsquelle dieses Laufs: `R()` → [0, 1), `rnd(a, b)` → [a, b), `int(n)` → 0…n−1, `pick(liste)` |
| `api.rng(seed)` | neue, unabhängige Zufallsquelle mit denselben Methoden |
| `api.shuffle(liste, P = api.random)` | mischt an Ort und Stelle (Fisher–Yates), liefert die Liste |
| `api.uid()` | neue Kennung für Elemente der Szene |
| `api.known(t)` | gibt es das Katalog-Teil `t` (und ist sein Pack eingeschaltet)? |
| `api.size(t)` | `[b, h]` in Pixeln von `t` bei Maßstab 1 – für die eigenen Pack-Teile und die in `uses`; sonst `[70, 70]` |
| `api.pieces()` | alle Katalog-Kennungen |
| `api.packId` | Kennung dieses Packs; `api.piece(id)` → `'pack:<Pack>/<id>'` |
| `api.text(t)` | Text aus `{ de, en }` in der Sprache der Oberfläche |
| `api.newScene(cols = 30, rows = 20, biome = 'meadow')` | leere Szene (siehe [Szenenformat](#szenenformat)), `seed` = `api.seed` |
| `api.storey(scene, 'upper' \| 'lower')` | fügt der Szene ein Ober- bzw. Untergeschoss hinzu und liefert es |
| `api.builder(scene, stockwerk = scene)` | Baukasten für das Erdgeschoss (oder ein Stockwerk aus `api.storey`), siehe unten |
| `api.geom` | Geometrie: `polyArea(pts)`, `inPoly(pts, x, y)`, `chaikin(pts, closed, iter)`, `spline(pts, seg, closed)`, `resample(pts, step, closed)`, `simplify(pts, tol)`, `thin(pts, minDist)`, `normals(pts, closed)`, `roomBox(raum)`, `roomMid(raum)`, `inRoom(raum, x, y, rand)`, `valueNoise(seed)` → `(x, y) → 0…1`, `hashStr(s)`, `mulberry(seed)`, `obbHit(a, b, pad)` |

**Baukasten** (`const b = api.builder(scene)`) – dieselben Werkzeuge wie die eingebauten Gebäude- und
Stadtviertel-Generatoren. Räume und Türen in **Feldern**, Gegenstände in **Pixeln**.

| Methode | Beschreibung |
|---|---|
| `b.room(x, y, w, h, floor = 'wood', { open, timber, ruin })` | rechteckiger Raum in Feldern; liefert den Raum (Pixel) |
| `b.round(cx, cy, r, floor = 'stone')` | runder Raum, Mitte und Radius in Feldern |
| `b.door(i, j, side, kind = 'door', w = 70)` | Öffnung am Rand von Feld (i, j): `side` 0 oben, 1 rechts, 2 unten, 3 links; `kind` `door`, `window`, `secret`, `gate` (w 140), `gap`. Hält die Felder davor und dahinter frei |
| `b.innerWalls(kind = 'wood')` | Wände zwischen allen sich berührenden geschlossenen Räumen (`'wood'`, `'stone'` oder Funktion `(a, b) → Art`) |
| `b.put(t, x, y, rot = 0, opt)` | Katalog-Teil `t` bei (x, y) Pixel setzen, Drehung in Grad. Prüft Überschneidungen; liefert das Objekt oder `null`. `opt`: `s` Maßstab, `v` Ausführung, `room` (muss in diesem Raum bleiben), `out: true` (außerhalb von Gebäuden), `walk: false` (darf auf freigehaltenen Wegen stehen), `flat` (liegt flach), `force: true` (ohne Prüfung), `pad`, `dims: [b, h]` |
| `b.against(raum, side, u, t, opt)` | `t` mit dem Rücken an eine Wand von `raum` stellen (`u` = Lage längs der Wand in Pixeln); `opt.with`: Begleiter davor (Stuhl am Schreibtisch) |
| `b.remove(obj)` | gesetztes Objekt wieder entfernen |
| `b.blocked(t, x, y, rot, opt)` | würde `t` hier anstoßen? (`null` = frei, sonst ein Grund) |
| `b.reserve(i, j)`, `b.reserveRect(i0, j0, i1, j1)` | Felder als Laufweg freihalten |
| `b.cellFree(i, j)` | ist das Feld frei von festen Gegenständen? |
| `b.floor` | das zugrunde liegende Stockwerk (Listen geteilt mit der Szene) |

In der Sandbox nicht verfügbar: der Zeichencode des Katalogs (`MODULES`), die eingebauten Generatoren selbst und alles,
was die Seite braucht. Räume im Stil des Katalogs einrichten lassen: im Rückgabewert unter `rooms` mit einem Thema
nennen – der Kartenbauer richtet sie nach der Prüfung ein: `tavern`, `kitchen`, `bedroom`, `storage`, `smithy`,
`library`, `chapel`, `barracks`, `crypt`, `cell`. Leere Füllbereiche (`scene.fills`) füllt der Kartenbauer ebenfalls
(Bäume, Häuser …).

## Szenenformat

Alle Maße in Kartenpixeln (`CELL` = 70 Pixel = ein 5-Fuß-Feld), Ursprung oben links. Die Prüfung nimmt die folgenden
Felder an; alles andere fällt weg. Grenzen in Klammern.

| Feld | Inhalt |
|---|---|
| `cols`, `rows` | Kartengröße in Feldern (je 6–80, cols × rows ≤ 3600) |
| `biome` | `meadow shire desert tundra swamp magic town dungeon cave sky hold` (sonst `meadow`); `dungeon`/`cave` = Fels überall außer Räumen und Höhlenboden |
| `scale` | fehlt = Kampfkarte; `'overview'` = kleine Bäume und Häuser (Ortsübersicht). Reisekarten sind für Pack-Generatoren nicht möglich |
| `seed` | Startwert der Bodentexturen |
| `time` | `day`, `evening`, `night` – Beleuchtung beim Übernehmen |
| `still` | `true` = kein bewegtes Wasser |
| `rooms` (400) | `{ id, k: 'rect', x, y, w, h }` oder `{ id, k: 'circle', cx, cy, r }`, dazu `floor` (`wood woodDark woodLight stone cobble earth`), Schalter `open` (ohne Wände), `ruin`, `timber`, `cren`, `thick` (0–560 Pixel Wandstärke), `wall: 'rail'`, `mat` (`stone`/`wood`). Sich berührende Räume werden ein Gebäude |
| `walls` (1500) | freie Wände `{ id, x1, y1, x2, y2, kind }`, `kind` `wood stone rampart palisade rail`; optional `bend`, `thick`, `mat`, `cren` (1/−1) |
| `openings` (800) | `{ id, k, x, y, a, w, locked? }`, `k` `door window secret gate gap`; `a` = Wandrichtung im Bogenmaß (0 waagrecht, π/2 senkrecht), `w` = Breite in Pixeln (10–420; Tür 70, Tor 140) |
| `objects` (6000 je Stockwerk, 12000 insgesamt) | `{ id, t, x, y, rot?, s?, v?, flip?, open?, fill?, theme? }` – `t` Katalog-Kennung (`pack:<Pack>/<Teil>` für Pack-Teile), `rot` Grad, `s` Maßstab 0,1–10, `v` Ausführung, `open: true` = ein sichtsperrendes Teil sperrt nicht |
| `water paths roads dirt grounds high` (je 600) | Pinselstriche `{ k: 'brush', r, pts: [[x, y], …] }` (r 1–400 Pixel, ≤ 4000 Punkte; ein Punkt = runder Fleck, `sub: true` radiert); `grounds` brauchen `g`: `forest gravel ruin mud leaves ash snow gloom`; `high` hat `lvl` 1–3 (erhöhtes Plateau) |
| `cave` | Höhlenboden-Striche wie oben (`r` 46–400), für Biome `dungeon`/`cave` und Untergeschosse |
| `fields` (200) | Äcker `{ id, pts (≥ 3 Punkte), crop?, border?, dir?, strip?, seed }`, `crop` `grain young plowed meadow fallow beds vineyard`, `border` `none hedge stone fence` |
| `fills` (200) | Füllbereiche `{ id, kind, density (0,2–3), seed, shape }`, `kind` `trees bushes rocks mixed ruins deadwood graves swamp houses`, `shape` `{ k: 'rect', x, y, w, h }`, `{ k: 'ellipse', cx, cy, rx, ry }` oder `{ k: 'poly', pts }` |
| `labels` (300) | `{ id, x, y, text (≤ 80), size: s\|m\|l\|xl, kind: place\|area, tone?: 'ink' }` |
| `uppers` (4), `lowers` (3) | weitere Stockwerke `{ rooms, walls, openings, objects, labels }` (+ `cave` für Untergeschosse) |

Koordinaten müssen endlich sein und innerhalb ±100000 liegen. Kennungen müssen `[A-Za-z0-9][A-Za-z0-9_-]*` (≤ 40)
entsprechen und eindeutig sein, sonst werden neue vergeben (Verweise aus `objects[].theme`/`fill` und `rooms` werden
mitgeführt). `rooms` im Rückgabewert: `[{ id, theme }]` mit Kennungen von Räumen des Erdgeschosses und einem der oben
genannten Themen.

## Installieren, Aktualisieren, Versionen

- **Installieren:** Einstellungen › Asset-Packs › „Pack installieren (ZIP) …“. Das Pack wird erst vollständig geprüft;
  stimmt etwas nicht, wird nichts installiert, und jedes Problem steht mit Ort in der Liste („Teil castingBed: …“).
- **Aktualisieren:** ZIP mit derselben `id` hochladen. Eine höhere (oder gleiche) `version` ersetzt das installierte
  Pack; eine ältere nur nach Rückfrage und nur durch einen Admin.
- **Wer ein Pack verwalten darf:** Packs, die ein Admin installiert hat, und Packs mit Generatoren dürfen nur Admins
  aktualisieren, ein- und ausschalten und entfernen (für Spielleitungen ausgegraut, „nur Admins“). Packs einer
  Spielleitung und „Eigene Teile“ darf jede Spielleitung verwalten. Gesetzte Teile funktionieren weiter, solange ihre Kennungen gleich bleiben –
  eine Teile-Kennung in einer späteren Version nie umbenennen, lieber ein neues Teil anlegen.
- **Ausschalten / Entfernen:** Teile werden im Kartenbauer zu Platzhaltern; beim nächsten Übernehmen fehlen sie im
  Kartenbild. Wieder einschalten bringt sie zurück.
- Offene Kartenbauer laden den Katalog von selbst neu, wenn sich ein Pack ändert.

## Fehlermeldungen und häufige Fehler

| Meldung (gekürzt) | Ursache |
|---|---|
| `pack.json fehlt im Archiv` | `pack.json` liegt nicht oben und nicht in genau einem Ordner |
| `pack.json: unbekanntes Feld „…“` / `Teil x: unbekanntes Feld „…“` | Tippfehler oder Feld aus einem anderen Format |
| `Kennung (id) fehlt oder ist ungültig` | Großbuchstaben oder Leerzeichen in der Pack-Kennung (`Hütten Stadt` → `huetten-stadt`) |
| `Teil x: Bild … fehlt` | Pfad in `pack.json` und in der ZIP weichen ab (Groß-/Kleinschreibung zählt!) |
| `Teil x: entweder size oder sizePx angeben, nicht beides` | nur eine Größe angeben |
| `Bild …: n unerlaubte Bestandteile entfernt` | das SVG enthielt Skripte, Links oder Editor-Daten – nur ein Hinweis, das Pack wird installiert |
| `Bild … ist kein gültiges PNG-Bild` | falsche Endung (z. B. ein umbenanntes JPEG) |
| `Dieses Pack enthält Kartengeneratoren (Programmcode) – nur Admins dürfen es installieren.` | als Admin installieren oder `generators` entfernen |
| `Generator x: apiVersion … wird nicht unterstützt` | das Pack braucht ein neueres Tabletop Forge (oder `apiVersion` fehlt) |
| `Generator x: Skript … fehlt` | `script`-Pfad passt nicht zur ZIP |
| `Fehler im Generator: … (datei.js:12:5)` | Ausnahme im Skript in dieser Zeile |
| `Der Generator hat nach 20 Sekunden nicht geantwortet` | Endlosschleife oder zu viel Arbeit – Kartengröße oder Schleifen verkleinern |
| `Der Generator hat keine Szene geliefert` | `generate` muss `{ scene }` mit `cols` und `rows` liefern |
| `n unbekannte Teile ausgelassen (…)` | Katalog-Kennungen, die es nicht gibt oder deren Pack aus ist – vorher mit `api.known(t)` prüfen |
| `Evaluating a string as JavaScript violates … Content Security Policy` | `eval`/`new Function` sind nicht erlaubt |

## Beispiel-Pack Schritt für Schritt

Im Repository liegt das vollständige Pack **Hüttenstadt** (`examples/packs/huettenstadt/`): die fünf Teile des
Stahlheim-Satzes als SVG und der Generator „Schmiedeviertel“. (Die fest eingebauten Stahlheim-Teile bleiben für
bestehende Karten im Katalog; das Pack hat eigene Kennungen `pack:huettenstadt/…`, es gibt keinen Konflikt.)

1. **Bilder.** `examples/packs/tools/export-stahlheim-svg.mjs` schreibt die Zeichnungen des eingebauten Katalogs als
   SVG-Dateien nach `images/` (`node examples/packs/tools/export-stahlheim-svg.mjs`). Jedes Zeichenprogramm geht
   genauso – eine Datei je Teil bzw. Ausführung, von oben gesehen, durchsichtiger Hintergrund.
2. **pack.json.** Kennung `huettenstadt`, eigene Kategorie `ironworks` („Hüttenwerk“), fünf Teile:
   - `blastFurnace` 210 × 210 Pixel (3 × 3 Felder), Höhe 40 Fuß, sperrt die Sicht, oranges flackerndes Licht,
     Animation `glow`;
   - `castingBed` 280 × 140 Pixel auf der Ebene `rug` mit zwei Ausführungen: erkaltet (ohne Licht) und glühend (eigenes
     Licht);
   - `slagHeap` 280 × 220 Pixel, skalierbar, Animation `smoke` etwas neben der Mitte (`at`);
   - `tollBar` und `wantedPosts` (mit `wallMount`) in der eingebauten Kategorie `outdoor`.
3. **Generator.** `gen/smiths-quarter.js` (rund 100 Zeilen, kommentiert) mit drei Eckdaten – Größe (select),
   Schmieden (number 1–4), Tageszeit (select `day/evening/night`, stellt auch die Beleuchtung ein). Er
   - legt eine Szene mit Biom `town` und eine gepflasterte Gasse (Pinselstrich in `roads`) durch die Mitte an,
   - baut Reihenhäuser auf beiden Seiten mit `b.room`, Türen zur Gasse mit `b.door`, Wände dazwischen mit
     `b.innerWalls`,
   - meldet die ersten *n* Häuser als Räume mit Thema `smithy` (der Kartenbauer richtet Esse und Amboss ein), die
     übrigen als `bedroom` oder `storage`,
   - setzt die Pack-Teile mit `api.piece('blastFurnace')` usw. in einen ummauerten Hüttenhof (`scene.walls`), das
     Gussbett abends und nachts glühend (Ausführung 1), einen Schlagbaum an der Einfahrt, eine Steckbriefwand an einer
     Hauswand, nachts Laternen, dazu Kohle, Holz und Karren aus dem eingebauten Katalog (in `uses` genannt),
   - beschriftet Gasse und Hüttenwerk mit `api.text({ de, en })`.
4. **Zippen und installieren.** `node examples/packs/tools/zip-pack.mjs examples/packs/huettenstadt` →
   `huettenstadt-1.0.0.zip`; als Admin: Einstellungen › Asset-Packs › Pack installieren. Die Liste zeigt „enthält Code ·
   Kartengeneratoren: Schmiedeviertel“.
5. **Benutzen.** Kartenbauer › „Karte erzeugen …“ › Reiter „Schmiedeviertel“ › Eckdaten wählen › Erzeugen › „Karte
   übernehmen“.

Für einen eigenen Generator den Beispielordner kopieren, `id`, `name` und die Teile ändern und den Inhalt von
`generate` ersetzen. `apiVersion: 1` beibehalten.
