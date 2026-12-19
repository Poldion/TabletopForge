# Karten mit einem Sprachmodell bauen (MCP)

[English](mcp.md)

Tabletop Forge bietet eine Schnittstelle für Sprachmodelle: Über das
[Model Context Protocol](https://modelcontextprotocol.io) (MCP) liest und baut ein Modell **Kartenbauer-Karten** –
Räume, Wände, Türen und Fenster, Einrichtung, Gelände, Beschriftungen, Stockwerke – oder lässt einen der eingebauten
Generatoren eine ganze Karte bauen. Es arbeitet auf dem **Bauplan** einer Karte, also denselben Daten, die der
Kartenbauer im Browser bearbeitet. Das fertige Kartenbild (Texturen, Schatten, Licht) erzeugt weiterhin der Browser:
Karte im Kartenbauer öffnen und **„Karte übernehmen“** drücken.

Inhalt: [Einrichtung](#einrichtung) · [Ablauf](#ablauf) · [Koordinaten](#koordinaten) · [Werkzeuge](#werkzeuge) ·
[Operationen von edit_plan](#operationen-von-edit_plan) · [Grenzen](#grenzen) · [Sicherheit](#sicherheit) ·
[Fehlersuche](#fehlersuche)

## Einrichtung

1. **Konten sind Voraussetzung.** Ohne Konten (offener Betrieb) ist die Schnittstelle aus – sonst könnte jeder im
   Netz Karten bauen. Anmeldung einrichten unter Einstellungen › System › Anmeldung.
2. **API-Schlüssel anlegen:** Einstellungen › Mein Konto › „API-Schlüssel (MCP)“ › Namen eingeben (z. B. „Sprachmodell
   am Laptop“) › „Schlüssel erzeugen“. Der Schlüssel (`tfk_…`) wird **nur einmal** angezeigt – gleich kopieren. Die
   Liste zeigt Name, die letzten vier Zeichen, Anlage und „zuletzt benutzt“; „Widerrufen“ sperrt einen Schlüssel
   sofort. Jede Person verwaltet nur ihre eigenen Schlüssel (höchstens 20).
3. **Adresse:** `https://<dein Server>/mcp` (steht auf derselben Seite). Transport: *Streamable HTTP*, Anmeldung:
   Kopfzeile `Authorization: Bearer <Schlüssel>`.

**MCP-Clients** mit HTTP-Transport (Konfiguration als JSON, z. B. in `.mcp.json`):

```json
{
  "mcpServers": {
    "tabletop-forge": {
      "type": "http",
      "url": "https://forge.example.org/mcp",
      "headers": { "Authorization": "Bearer tfk_…" }
    }
  }
}
```

Clients, die nur stdio sprechen, nutzen eine Brücke wie `npx mcp-remote https://forge.example.org/mcp --header
"Authorization: Bearer tfk_…"`.

Hinter einem Reverse-Proxy muss `/mcp` wie der Rest der App weitergeleitet werden (gewöhnliches HTTP-POST, kein
WebSocket nötig). Ist der Server aus dem Internet erreichbar, HTTPS nutzen – der Schlüssel steht in einer Kopfzeile.

## Ablauf

1. `list_campaigns` → `list_maps`. Nur Karten mit `built: true` (mit dem Kartenbauer gebaut) haben einen Bauplan;
   hochgeladene Kartenbilder lassen sich nicht bearbeiten.
2. Neue Karte: `create_map` (Name, Größe in Feldern, Umgebung; auf Wunsch das Abenteuer). Die Karte erscheint sofort
   in der Kampagne.
3. `edit_plan` mit einer Liste von Operationen – am besten in dieser Reihenfolge: Räume → `inner_walls` → Türen und
   Fenster → Einrichtung (`furnish_room` mit Thema, `place` für einzelne Teile) → Gelände, Füllbereiche,
   Beschriftungen. Oder `generate` mit einem eingebauten Generator und das Ergebnis mit `edit_plan` verfeinern.
4. `preview` – schematisches PNG zur Kontrolle (auch direkt mit `edit_plan … "preview": true`).
5. Im Browser: die Karte im Kartenbauer öffnen (wie bei jeder Karte muss ein Abenteuer geöffnet sein) und
   **„Karte übernehmen“** drücken. Bis dahin zeigt der Spieltisch das bisherige Bild (oder keins). Ein schon offener
   Kartenbauer lädt den Bauplan selbst neu, wenn das Modell ihn ändert (Hinweis „Der Bauplan wurde von außen geändert
   (MCP)“); die Änderung lässt sich mit Strg+Z zurücknehmen.

Das Werkzeug `guide` (auch als Ressource `tabletop-forge://guide`) gibt dem Modell denselben Ablauf, Faustregeln für
gute Kampfkarten und ein vollständiges Beispiel.

## Koordinaten

- Einheit: **Felder**. 1 Feld = 5 ft = 70 Kartenpixel. Ursprung (0, 0) = linke obere Ecke; x wächst nach Osten
  (rechts), y nach Süden (unten). Brüche sind erlaubt: 3,5 ist die Mitte des vierten Felds.
- Räume: linke obere Ecke `x, y` und Größe `w, h` (oder `cx, cy, r` für runde Räume).
- Gegenstände: `x, y` = Mitte. `rot` = Grad im Uhrzeigersinn. Bei `rot` 0 zeigt die Rückseite eines Teils (Oberkante
  seines Bilds) nach Norden – ein Bett mit rot 0 steht mit dem Kopfende an der Nordwand, ein Stuhl mit rot 0 schaut
  nach Süden. `place` mit `{ room, against: "east" }` dreht und schiebt das Teil selbst an die Wand.
- Grundflächen liefert `catalog` (`size: [w, h]` in Feldern bei Maßstab 1, w längs der Rückseite).
- Stockwerke: `floor` 0 = Erdgeschoss, 1…4 Obergeschosse, −1…−3 Untergeschosse.

## Werkzeuge

| Werkzeug | Parameter | Ergebnis |
|---|---|---|
| `list_campaigns` | – | Kampagnen: Kennung, Name, Zahl der Karten |
| `list_maps` | `campaign`, `adventure?` | Karten: Kennung, Name, Art, `built`, Größe in Feldern, `has_plan`, `image`, `image_current`, Abenteuer |
| `catalog` | `query?`, `category?`, `limit?` (50), `offset?` | Teile: Kennung, englischer/deutscher Name, `size` in Feldern, Kategorie, `light`, `layer` (floor/above), `wall_mounted`; ohne Suche und Kategorie auch die Kategorien; die Raumthemen |
| `create_map` | `campaign`, `name`, `cols?` (30), `rows?` (20), `biome?`, `time?`, `scale?`, `adventure?` | Kennung der neuen Kartenbauer-Karte mit leerem Bauplan |
| `get_plan` | `campaign`, `map`, `floor?`, `detail?` (full/summary), `region?`, `limit?` (400) | Räume, Wände, Türen/Fenster, Gegenstände, Beschriftungen; im Erdgeschoss auch Geländestriche (`water#0` …), Füllbereiche und Felder; Kennungen; ob das Kartenbild aktuell ist |
| `edit_plan` | `campaign`, `map`, `floor?`, `operations[]`, `preview?` | Kennungen neuer Elemente, Warnungen (z. B. überlappende Möbel) – atomar, siehe unten |
| `preview` | `campaign`, `map`, `floor?`, `scale?` (28 px je Feld), `include_map_image?` | PNG (MCP-Inhalt `image`) und Legende; auf Wunsch das zuletzt übernommene Kartenbild |
| `list_generators` | – | eingebaute Generatoren mit Eckdaten und erlaubten Werten |
| `generate` | `campaign`, `map`, `kind`, `params?`, `seed?`, `replace?`, `preview?` | ersetzt den Bauplan durch eine erzeugte Karte (bei vorhandenem Inhalt nur mit `replace: true`) |
| `guide` | – | Kurzanleitung für das Modell |

`campaign` und `map` nehmen die Kennung oder den genauen Namen. Fehler kommen als Werkzeugergebnis mit
`isError: true` und einer Meldung, die das Problem nennt (z. B. Nummer der Operation und Grund). Beschreibungen und
Meldungen der Schnittstelle sind Englisch (sie gehen an das Modell).

**Vorschau:** Raster mit Feldnummern am Rand, Räume nach Boden gefüllt und R1, R2 … nummeriert, dicke Wände, Türen
braun, Fenster blau, Geheimtüren lila, Tore dunkel, Gegenstände als Rechtecke in echter Grundfläche und Drehung mit
einer Nummer je Teilart (dunkle Kante = Rückseite, gelber Rand = Lichtquelle), Wasser, Straßen, Wege, Füllbereiche
gestrichelt, Beschriftungen. Die Legende (Räume und Teile je Nummer) steht im Textteil der Antwort.

**Generatoren:** Stadt/Dorf, Gebäude (Taverne, Schmiede …), Dungeon, Gruft, Höhle, Ruine, Begegnung im Freien,
Stadtviertel, Schiff, Burg, Turm, Regionalkarte – dieselben wie „Karte erzeugen“ im Kartenbauer. Sie rechnen auf dem
Server in einem eigenen Thread (höchstens zwei gleichzeitig, 60 Sekunden). Räume mit Thema werden gleich
eingerichtet; Füllbereiche (Wald, Felsen, Häuser) füllt der Kartenbauer beim Öffnen. Generatoren aus Asset-Packs
laufen nur im Browser.

## Operationen von edit_plan

Alle Operationen eines Aufrufs werden der Reihe nach **atomar** angewandt: Scheitert eine, wird nichts gespeichert,
und die Antwort sagt z. B. `Operation 3 (place): unknown piece "tabel". Similar: … Nothing was changed.` Jede
Operation darf `floor` (anderes Stockwerk) und bei neuen Elementen eine eigene `id` tragen, auf die spätere
Operationen desselben Aufrufs verweisen. Höchstens 500 Operationen je Aufruf.

| Operation | Felder | Hinweise |
|---|---|---|
| `set_map` | `cols?`, `rows?`, `biome?`, `time?`, `scale?`, `still?` | je 6–80 Felder, cols × rows ≤ 3600; Umgebung `meadow shire desert tundra swamp magic town dungeon cave sky hold`; Tageszeit `day evening night none`; Maßstab `battle overview` |
| `add_floor` | `which`: `upper` / `basement` | liefert die Nummer des neuen Stockwerks |
| `add_room` | `x, y, w, h` oder `shape: "circle", cx, cy, r`; `surface?`, `open?`, `ruin?`, `timber?`, `rail?`, `wall_thickness?`, `material?`, `theme?` / `items?` | Boden `wood woodDark woodLight stone cobble earth`; Wände an den Rändern kommen von selbst (`open`: keine); sich berührende Räume werden ein Gebäude |
| `update_room` | `id` und geänderte Felder, `move_contents?` | beim Verschieben wandern Einrichtung, Türen und Beschriftungen mit |
| `furnish_room` | `id`, `theme` (`tavern kitchen bedroom storage smithy library chapel barracks crypt cell`, `""` leert) oder `items: [{ piece, count?, at?: wall/corner/center/floor, seats?, seat_count? }]`, `seed?` | wie „Raum einrichten“ im Kartenbauer; Türen bleiben frei; läuft am Ende des Aufrufs |
| `inner_walls` | `kind?` (`wood`/`stone`) | Wände auf allen gemeinsamen Kanten sich berührender geschlossener Rechteckräume |
| `add_wall` | `x1, y1, x2, y2` oder `points`, `kind?` (`wood stone rampart palisade rail`), `thickness?`, `material?` | freistehende Wände |
| `add_opening` | `room, side` (`north east south west`), `at?` oder `x, y, orientation` (`horizontal`/`vertical`) oder `angle`; `kind?` (`door window secret gate gap`), `width?`, `locked?` | muss auf einem Raumrand oder einer Wand liegen; `at` = Abstand vom West- bzw. Nordende zur Mitte |
| `place` | `piece, x, y` oder `piece, room, against, at?` oder `piece, room, at_center`; `rot?`, `scale?`, `variant?`, `flip?`, `open?` | unbekannte Teile sind Fehler mit Vorschlägen; überlappende feste Teile geben eine Warnung |
| `move` | `id`; `x, y` oder `dx, dy`; `rot?`, `turn?`, `scale?`, `variant?`, `flip?`, `open?`, `width?`, `locked?`, `text?` | Gegenstände, Beschriftungen, Türen; Räume, Wände, Füllbereiche, Felder mit `dx, dy` |
| `remove` | `id`, `keep_furniture?` | entfernt ein Element; ein Raum nimmt seine Einrichtung mit |
| `add_terrain` | `kind` (`water path road dirt ground high cave`), `points`, `width?`, `ground?`, `level?`, `erase?` | Pinselstrich; liefert `water#0` usw. |
| `remove_terrain` | `ref` | z. B. `water#0`; nach dem Entfernen rücken die Nummern nach |
| `add_fill` | `kind` (`trees bushes rocks mixed ruins deadwood graves swamp houses`), `shape` (`rect ellipse polygon`) mit seinen Feldern, `density?` | füllt der Kartenbauer beim Öffnen |
| `add_field` | `points`, `crop?`, `border?` | Acker |
| `add_label` | `text, x, y`, `size?` (`s m l xl`), `kind?` (`place`/`area`), `tone?` | Name auf der Karte (im Spiel ein- und ausblendbar) |

Beispiel – eine kleine Taverne auf einer Karte von 20 × 14 Feldern:

```json
{
  "campaign": "Meine Kampagne", "map": "Zum tänzelnden Pony", "preview": true,
  "operations": [
    {"op": "add_room", "id": "hall", "x": 3, "y": 3, "w": 8, "h": 6, "surface": "wood"},
    {"op": "add_room", "id": "kitchen", "x": 11, "y": 3, "w": 4, "h": 6, "surface": "stone"},
    {"op": "inner_walls"},
    {"op": "add_opening", "room": "hall", "side": "south", "at": 4},
    {"op": "add_opening", "room": "kitchen", "side": "west", "at": 5},
    {"op": "add_opening", "kind": "window", "room": "hall", "side": "north", "at": 2},
    {"op": "place", "piece": "bar", "room": "hall", "against": "east", "at": 2.5},
    {"op": "place", "piece": "fireplace", "room": "hall", "against": "west", "at": 3},
    {"op": "place", "piece": "tableRound", "x": 6, "y": 5.5},
    {"op": "place", "piece": "stool", "x": 5, "y": 5.5},
    {"op": "place", "piece": "stool", "x": 7, "y": 5.5},
    {"op": "furnish_room", "id": "kitchen", "theme": "kitchen"},
    {"op": "add_terrain", "kind": "path", "points": [[7, 9], [7, 12]]},
    {"op": "add_label", "text": "Zum tänzelnden Pony", "x": 9, "y": 1.5, "size": "l"}
  ]
}
```

## Grenzen

Wie im Szenenformat des Kartenbauers ([asset-packs.de.md › Szenenformat](asset-packs.de.md#szenenformat)): Karte je
Seite 6–80 Felder und höchstens 3600 Felder; je Stockwerk 400 Räume, 1500 Wände, 800 Türen/Fenster,
300 Beschriftungen, 6000 Gegenstände (12000 in der ganzen Karte); je Geländeart 600 Striche, 4000 Punkte je Strich,
200 Füllbereiche und Felder; 4 Obergeschosse, 3 Untergeschosse. Je Aufruf 500 Operationen; je Schlüssel 240 Aufrufe
pro Minute. Vorschaubilder höchstens 2000 px breit.

## Sicherheit

- Nur mit Konten; ein Schlüssel gehört zu einem Konto und wird nur als SHA-256-Hash gespeichert. Er wird einmal
  angezeigt; Widerrufen wirkt sofort; wird ein Konto gelöscht, fallen seine Schlüssel mit weg.
- Ein Schlüssel öffnet **nur** `/mcp` – keine der übrigen Schnittstellen oder Seiten. Umgekehrt zählen Sitzungen von
  Personen und gekoppelte Anzeigen (Cookies) für `/mcp` nicht.
- Rechte: Karten lesen und bauen in allen Kampagnen (wie eine Spielleitung sie sieht). Einzelne Elemente im Bauplan
  entfernen ist erlaubt; es gibt kein Werkzeug, das Karten oder Kampagnen löscht, und keins für Konten,
  Einstellungen, Asset-Packs oder Sicherungen. Generatoren aus Asset-Packs (Programmcode) laufen nicht auf dem Server.
- Falsche Schlüssel bremst dieselbe Sperre wie falsche Passwörter (ab dem 5. Fehlversuch je Absender zunehmend lange
  Sperren bis 15 Minuten). Anfragen fremder Webseiten (Browser-`Origin` eines anderen Hosts) werden abgelehnt.
  Schlüssel landen nie im Protokoll.

## Fehlersuche

| Meldung | Ursache |
|---|---|
| `The MCP interface needs accounts …` (HTTP 403) | offener Betrieb – erst die Anmeldung einrichten |
| `Missing API key …` / `Invalid API key.` (HTTP 401) | Kopfzeile fehlt, Tippfehler oder der Schlüssel wurde widerrufen |
| `Too many wrong API keys – try again in … s.` (HTTP 429) | Sperre nach mehreren falschen Schlüsseln von dieser Adresse |
| `Map "…" is an uploaded image, not a map-builder map` | nur Kartenbauer-Karten haben einen Bauplan – `create_map` nutzen |
| `Operation n (…): … Nothing was changed.` | die genannte Operation ist falsch; korrigieren und die ganze Liste erneut schicken |
| `there is no wall at (x, y)` | Türen und Fenster gehören auf einen Raumrand oder eine Wand – `{ room, side, at }` nutzen |
| Bauplan geändert, aber der Spieltisch zeigt die alte Karte | Karte im Kartenbauer öffnen und „Karte übernehmen“ |
