# Tabletop Forge – Handbuch

🇬🇧 [English](manual.md) · 🇩🇪 Deutsch

Selbst gehostete Web-Anwendung für Dungeon Master: Kampagnen vorbereiten, Sessions leiten und
einen digitalen Spieltisch (einen liegenden Fernseher) sowie ein Spieler-Display aus einem Browser heraus steuern.

## Funktionen

- **Übersichtliche Oberfläche:** zwei Modi, oben umschaltbar – **Vorbereiten** und **Spielen** (Karte mit
  Kartenleiste, daneben die Panels Ablauf · Kampf · Kreaturen · Karte, dazu Notizen, Lore und Regeln). Startseite,
  Einstellungen und Spielleitung haben dieselbe Kopfzeile: Logo „Kampagnen“, Pfad, **Lupe** (Suche über Inhalte und
  Einstellungen, Strg+K), Chip **„Anzeigen“** (Schnellmenü für Spieltisch und Spieler-Display), Regel-Code,
  Verbindungspunkt und **Zahnrad** (Einstellungen, Mein Konto, Handbuch, Abmelden). Alle Einstellungen stehen an einer
  Stelle, siehe „Kopfzeile, Navigation und Einstellungen“. Rückfragen (Löschen, Leeren, Kartenbild übernehmen …)
  erscheinen als Dialog der App, nicht als Browser-Fenster. Auf dem Handy: Navigation unten, Listen und Details
  nacheinander.
  - **Spielen am Handy:** Die Karte steht oben, die Panels liegen darunter als **Blatt zum Hochziehen** – eingeklappt
    (nur die Reiter), halb oder fast ganz. Die Reiterleiste ist der Griff: Ziehen ändert die Höhe und rastet beim
    Loslassen ein, ein kurzer Tipp wählt den Reiter. Der Pfeil ⌄ klappt ein und aus. Ein Tipp auf einen Reiter oder
    eine Szene, ein Stegreif-NSC oder der Beginn eines Kampfes zieht das Blatt halb hoch (ein Stegreif-NSC öffnet dabei
    gleich den Reiter Kreaturen); gemerkt wird nur, was du selbst ziehst oder mit ⌄ wählst. Reiter: Ablauf · Kampf ·
    Kreaturen · Karte · **Mehr** (Notizen, Lore, Regeln und die Aufteilung dieses Geräts). Ist das Blatt hochgezogen,
    verschwindet die Kartenleiste und die Leiste unter der Karte zeigt nur Symbole – die Karte bleibt so etwa doppelt
    so groß; Karten wechselst du mit eingeklapptem Blatt oder unter Mehr › Karte. In der Szenenleiste stehen die Szenen
    in voller Breite (der Session-Name steht in der Kopfzeile), „Stegreif“ und „Beenden“ erscheinen als Symbole, ebenso
    die Optionen des Auswahl-Werkzeugs (Mehrfach, Alle verdeckten, Alle Gegner). Die **Kartenwerkzeuge** stehen am Handy
    als waagerechte Leiste über der Karte: Auswahl, Tischausschnitt, Aufdecken, Verdecken, Token und Messen; **„…“
    (Mehr)** klappt die übrigen (Rechteck, Raum, Licht, Zauber, Stift, Radierer, Zeigen, Reise, Tischansicht) als zweite
    Reihe auf. Am PC bleibt die senkrechte Leiste. Ein Handy quer (wenig Höhe) bekommt dieselbe Handy-Darstellung mit
    unterer Leiste statt der Seitenleiste.
- **Mehrere Kampagnen**, strikt getrennt gespeichert, gegliedert in Abenteuer und Sessions; jede lässt sich als eine
  ZIP-Datei mit allen Dateien sichern, wieder importieren und als Vorlage duplizieren (siehe „Sicherung, Import und
  Vorlagen“)
- **Ebenen statt einer langen Leiste:** Die Vorbereitung ist gegliedert in **Kampagne › Abenteuer › Session**. Oben
  zeigt der Pfad, wo du bist (Abenteuer und Session dort direkt wechselbar; am Handy ein Knopf mit dem Namen der
  aktuellen Ebene, der ein Auswahlblatt öffnet), die Seitenleiste nur die Seiten der aktuellen Ebene, am Desktop mit
  „‹ Kampagne“ bzw. „‹ Abenteuer“ zur Ebene darüber.
  - **Kampagne:** Übersicht (erste Schritte, aktive Session, Abenteuer mit Fortschritt, Gruppe), Abenteuer, Gruppe, Lore
    (alle Lore-Einträge), Kreaturen (alle Kreaturen und Begegnungen), Mediathek (alle Karten, Bilder und Dokumente, nach
    Tag/Woche/Monat gruppiert, Filter nach Art und Abenteuer), Anzeigen (bedienen, was Spieltisch und Spieler-Display
    zeigen), Regeln (nur mit Regelwerk) und Einstellungen (öffnet die Einstellungen der Kampagne als Blatt, u. a. mit
    **Sicherung**, siehe „Sicherung, Import und Vorlagen“). Eine neue Kampagne öffnet die Übersicht mit „Erste
    Schritte“; unter „Für den Spieltisch“ stehen dort auch „Anzeigen verbinden“ (führt zur Seite Anzeigen),
    „Spieltisch-Maße eintragen“ und „Dienste einrichten (optional)“ (beide öffnen den passenden Bereich der
    Einstellungen als Blatt) – für Spielleitungen ohne Adminrecht nur als Hinweis, dass ein Admin das einrichtet.
  - **Abenteuer:** Übersicht (worum es geht, Sessions als Zeitleiste, Inhalte), Karten, Handouts, Lore, Kreaturen &
    Begegnungen – jeweils nur, was zum Abenteuer gehört. Neues (auch Uploads, KI- und Basalt-Bilder) landet automatisch
    darin; ein Element kann zu mehreren Abenteuern gehören („Abenteuer:“-Knöpfe, „+ Aus der Kampagne hinzufügen“). In
    der Abenteuerliste hat jedes Abenteuer „Öffnen“, auch das aktuelle (Chip „aktuell“).
  - **Session:** **Ablauf** als Folge von Szenen (Vorlesetext, Notizen für dich, Karte, Handouts, Begegnung, NSCs, Lore;
    sortierbar, „erledigt“ abhakbar; mit KI vorschlagen lassen) mit dem **Material der Session** darunter, **Bereit?**
    (prüft Szenen, Gruppe, Raster der Karten, Schwierigkeit der Begegnungen, verbundene Anzeigen) mit „Session starten“
    und **Nachbereitung**. Die Auswahllisten einer Szene (Karte, Begegnung, Handouts, NSCs, Lore) haben zwei Gruppen:
    „In diesem Abenteuer“ und „Aus der Kampagne“ (Kreaturen, Lore, Mediathek, andere Abenteuer); was man aus der
    Kampagne wählt, gehört danach auch zum Abenteuer. „Bereit?“ meldet jede Karte nur einmal, zusammen mit allen
    Szenen, die sie nutzen; im Kartenbauer gebaute Karten lösen keine Rasterwarnung aus. Eine Karte ohne Kartenbild
    (im Kartenbauer nie übernommen) meldet „Bereit?“ als fehlend, mit „Im Kartenbauer übernehmen“.
  - **Einrichtung einer Szene** (aufklappbar unter jeder Szene): Stockwerk, Tageszeit/Licht (nur für diese Szene, die
    Karte bleibt unverändert; der Nebel gehört zur Karte), LED-Stimmung, Tischausschnitt und was das Spieler-Display
    zeigt (Übersichtskarte wie die Weltkarte mit Ausschnitt und Nebel, ein Handout, leer oder unverändert). Eine Szene
    kann mehrere Begegnungen haben, jede auf einem Stockwerk. **„Probe ansehen“** zeigt Tisch und Spieler-Display der
    Szene, ohne das Spiel zu verändern (mit Licht und Tageszeit der Szene). Im Spiel lädt **„Szene beginnen“** alles auf
    einmal; läuft dabei ein Kampf, fragt die App und beendet ihn auf Wunsch als **Flucht**. Unter „Spieler-Display“ steht
    bei „Übersichtskarte …“ die Szenenkarte oben als „(= Szenenkarte)“; ohne Vorgabe zeigt das Spieler-Display das erste
    Handout, bei einer Reise-/Weltkarte ohne Handout die Szenenkarte. Die Kartenleiste zeigt im Spiel nur
    die Karten der Szene; andere Karten über eine **Stegreif-Szene**.
  - **„+ Neu …“ in jeder Szenen-Auswahl:** Jede Auswahl hat oben „+ Neue Karte anlegen …“, „+ Neue Begegnung anlegen …“,
    „+ Neues Handout anlegen …“, „+ Neuen NSC / neue Kreatur anlegen …“ bzw. „+ Neuen Lore-Eintrag anlegen …“ (die
    Auswahlen für Handouts, NSCs und Lore stehen auch da, wenn es noch nichts gibt). Ein kleiner Dialog öffnet sich; was
    dort entsteht, gehört sofort zur Szene und zum Abenteuer der Session, und man bleibt im Ablauf.
    - *Karte:* Name, Kartentyp und Bild („Hochladen & anlegen“) – oder „Im Kartenbauer bauen …“ mit derselben Auswahl
      wie bei „Karte selbst bauen“ (leer, Vorlage, erzeugen, KI). Die Karte ist sofort Karte der Szene; der eingegebene
      Name ist beim Erzeugen die Vorgabe für „Name der Karte“. Im Kartenbauer heißt der Knopf oben links dann „‹ Zurück
      zur Session“ (aus dem Spiel „‹ Zurück zum Spiel“). Nach einem Neuladen im Kartenbauer führt er wieder zu „Karten“.
    - *NSC/Kreatur:* Name, Art (NSC oder Monster), Rolle bzw. Herausforderungsgrad. „Würfeln“ erzeugt einen zufälligen
      NSC mit Persönlichkeit und Werten; ein eingetippter Name und die Rolle bleiben (auch für Hinweis und Porträt).
      „Mit KI …“ gibt es nur mit eingerichtetem Sprachmodell.
    - *Begegnung:* Name und Gegner aus den Kreaturen („In diesem Abenteuer“/„Aus der Kampagne“) mit Anzahl; die
      Schwierigkeit für die Gruppe steht gleich dabei. **„Aus der Datenbank …“** sucht ein Monster in den SRD-Daten,
      legt es in der Kartei an und nimmt es gleich in die Begegnung (braucht Internet).
  - **Begegnung direkt in der Szene:** Unter „Begegnung“ jeder Szene stehen **„Neue Begegnung“** (Dialog wie oben) und
    **„Würfeln …“** (Zufallsbegegnung ohne KI); das Ergebnis gehört sofort zur Szene, bei Karten mit Stockwerken auf
    dem Stockwerk der Einrichtung.
    - *Handout:* Datei hochladen (Bild oder PDF, auch mehrere) oder „Text schreiben“. Ein Text-Handout wird als Bild auf
      Pergament gespeichert und lässt sich beim Spielen wie jedes Bild-Handout mit einem Tipp den Spielern zeigen.
    - *Lore:* Titel, Kategorie, Text (Markdown).
  - **Kopf des Ablaufs:** Das **Zahnrad** öffnet Name, Datum, Status und Abenteuer der Session sowie „Session
    löschen …“ (mit Rückfrage); Änderungen gelten sofort, wer das Abenteuer wechselt, sieht Pfad und Seitenleiste
    mitziehen. Daneben stehen **„Bereit?“** und **„Spielen“**: Spielen macht die Session für alle Geräte zur aktiven
    und wechselt ins Spiel. Am Handy steht der Titel über die volle Breite, die Knöpfe darunter.
  - **Material der Session** (unter den Szenen): „Aus den Szenen“ listet Karten, Handouts, Lore, Kreaturen und
    Begegnungen, die die Szenen nutzen, mit Szenennummer. Das Fach **„Ohne Szene“** nimmt Karten, Handouts und Lore
    auf, die griffbereit sein sollen, ohne zu einer Szene zu gehören: hinzufügen (auch „Aus der Kampagne“), mit ×
    entfernen, Handouts hochladen. Eine Karte, die aus einer Szene entfernt wird, bleibt bei der Session und steht dann
    hier. Darunter die **„Notizen zur Session“** (Markdown mit Vorschau/Bearbeiten, mit Sprachmodell auch der Knopf
    KI). Eine eigene Seite „Material“ gibt es nicht mehr; alte Links darauf führen hierher.
  - **Weiterschieben:** Nicht fertig geworden? **„Offene Szenen weiterschieben“** (auch beim „Beenden“) setzt die
    Planung der offenen Szenen (Titel, Vorlesetext, Notizen, Karte, Handouts, Begegnung, NSCs, Lore) an den Anfang der
    nächsten Session, legt sie bei Bedarf an und markiert die aktuelle als gespielt. Die gespielte Session behält die
    Szenen samt den Notizen des Abends („Was ist passiert?“) – Nachbereitung und Recap haben sie weiter. Dort tragen sie
    statt „offen“ den Zustand „weiter in „Session 2““, und der Kopf des Ablaufs zählt „… · 3 weitergeschoben“.
    Beim Spielen gilt das Abenteuer der aktiven Session.
- **Spielen nach Drehbuch:** Über der Karte die **Szenenleiste** der aktiven Session; das Panel **Ablauf** zeigt die
  aktuelle Szene mit allem, was du brauchst: „Szene beginnen“ (Karte auf den Tisch), Vorlesetext aufs Spieler-Display,
  Begegnung „verdeckt setzen & Kampf“, Handouts, NSCs und Lore mit einem Tipp, Stichworte „Was ist passiert?“ und
  „Erledigt & weiter“ (beginnt die nächste Szene gleich). Die Szenenleiste scrollt von selbst zur aktuellen Szene.
  - **Ansehen und Beginnen sind getrennt:** Ein Tipp auf eine Szene in der Leiste (oder die Pfeile im Panel, „Aufrufen“
    in der Suche) zeigt sie nur als **Vorschau** – gestrichelt markiert, mit dem Band „Vorschau – auf dem Tisch läuft
    „…““. Am Tisch und auf der Karte ändert sich nichts, es gibt keine Flucht-Rückfrage. Erst **„Szene beginnen“** im
    Band aktiviert sie; „Zur laufenden Szene“ springt zurück. Läuft die Szene, steht statt des Knopfs der Status
    „Läuft auf dem Tisch“.
  - **Gespielt oder offen:** Wer eine andere Szene beginnt, hat die vorige gespielt – sie wird automatisch als erledigt
    markiert (auch Stegreif-Szenen; Flucht-Szenen behalten die Marke „Flucht“ und bekommen keine EP für die
    Begegnung). Nur angesehene Szenen bleiben offen. Beim Beenden gilt die laufende Szene ebenfalls als gespielt;
    weitergeschoben werden nur nie begonnene.
  - **Begegnung ohne Karte:** Hat weder die Szene noch die Begegnung eine Karte, fragt „Verdeckt setzen & Kampf“, auf
    welche Karte die Gegner sollen (Vorgabe: die Tischkarte; sie kommt dafür auf den Tisch) – oder „nur Kampf ohne
    Tokens“. „Bereit?“ warnt vorher. Läuft der Kampf einer Begegnung, steht dort nur noch **„Zum Kampf“**. Hat die Karte einer Szene noch kein
  Kartenbild, legt „Szene beginnen“ sie nicht auf den Tisch, sondern bietet „Im Kartenbauer öffnen“ an (Rückweg „‹
  Zurück zum Spiel“); die Kartenleiste zeigt dafür einen Platzhalter.
  - **Stegreif** (Menü in der Szenenleiste; in Aufteilungen ohne Karte im Panel), wenn die Spieler vom Weg abweichen; ein
    Eintrag schließt das Menü:
    - *Stegreif-Szene* hinter der aktuellen (sie übernimmt die Karte, die gerade auf dem Spieltisch liegt).
    - *Karte erzeugen:* Art und Eckdaten wählen wie im Kartenbauer (Begegnung im Freien, Höhle, Dorf, Reisekarte …).
      Ein Fortschrittsdialog zeigt die Schritte; die Karte entsteht, wird übernommen, kommt als neue Stegreif-Szene
      „Stegreif: <Name>“ hinter die aktuelle (auch ins Material der Session) und liegt sofort auf dem Spieltisch – ohne
      den Spielmodus zu verlassen. Die bisherige Karte bleibt unverändert. Je nach Art dauert das einige Sekunden
      (Begegnung im Freien etwa 5 s, Stadt bis etwa 15 s); die zuletzt gewählte Art samt Eckdaten merkt sich das Gerät.
      Ohne aktive Session liegt die Karte auf dem Tisch, es entsteht aber keine Szene. Geht etwas schief, bietet der
      Dialog „Im Kartenbauer öffnen“ an.
    - *Stegreif-NSC (KI)* bzw. *(würfeln)*; öffnet gleich den Reiter Kreaturen.
    - *Zufallsbegegnung (KI)* (mit Sprachmodell, siehe „KI-Dienste“) und *Zufallsbegegnung (würfeln)* – ohne KI und
      ohne Internet: Gelände (vorgeschlagen aus dem Namen der Tischkarte, sonst die letzte Wahl) und Schwierigkeit
      wählen, die Gruppe kommt aus der Kampagne. Herausforderungsgrade und Anzahl werden wie bei der KI-Variante auf
      Gruppe und Schwierigkeit ausgelegt. Die Gegner kommen aus den eigenen **Monstern** der Kampagne (keine NSCs); das
      Gelände wird an Name und Typ erkannt (z. B. Wolf → Wald, Skelett → Gruft). Passt keine Kreatur zum Gelände,
      würfelt der Dialog aus Kreaturen ohne festes Gelände bzw. allen mit passender Stufe und sagt das; passt keine zur
      Stufe, nennt eine Meldung die nötige Spanne der Herausforderungsgrade. Monster legt man unter Kreaturen an oder
      importiert sie (der Import braucht Internet). Knöpfe: „Neu würfeln“, „In die Szene“, „Verdeckt setzen & Kampf“.
    - *Schnellsuche:* öffnet die Suche (siehe „Suchen“).
  - **„+ Neu für diese Szene …“** im Panel „Ablauf“: Begegnung, NSC/Kreatur, Handout, Lore oder Karte anlegen (dieselben
    Dialoge wie in der Vorbereitung); das Neue kommt in die aktuelle Szene. Eine neue Karte bildet eine Stegreif-Szene,
    wenn die Szene schon eine Karte hat. Auch die Kartenauswahl der Szene hat „+ Neue Karte anlegen …“ und ersetzt dann
    deren Karte.
  - **Beenden** öffnet den Dialog „Session beenden?“ (mit der Zeile „Gespielt: n Szenen · noch offen: m“) mit Häkchen:
    „{n} offene Szenen in die nächste Session schieben“,
    „Anzeigen pausieren“ (Spieltisch verdunkeln mit Pausenbildschirm, Spieler-Display leeren), „Kampf beenden“ (nur,
    wenn einer läuft; Teilnehmer und Protokoll bleiben) und „„Session X“ als aktive Session setzen“ (die nächste
    geplante bzw. die beim Weiterschieben neu angelegte). Vorbelegt sind die ersten drei; jedes Gerät merkt sich die
    letzte Wahl, „Abbrechen“ ändert nichts. Ohne das letzte Häkchen ist danach keine Session aktiv, und „Spielen“
    bietet die nächste geplante an. Danach öffnet sich die **Nachbereitung**: Szenen mit Stichworten (die Notizen des
    Abends bleiben dort), Notizen aus dem Spiel, Erfahrungspunkte der erledigten Begegnungen, Recap „Was bisher
    geschah“ per KI (den Spielern zeigen oder als Session-Notiz an BasaltNotes schicken – braucht ein Token mit Recht
    „Eingang“), nächste Session vorbereiten.
  - **Ohne aktive Session** bieten Szenenleiste und Panel „Ablauf“ die nächste geplante Session an („„Session 3“
    starten“; laufende vor geplanten, zuerst im aktuellen Abenteuer). Gibt es keine, führt „Session planen“ ins
    Abenteuer. Die Auswahl der aktiven Session in der Kopfzeile ist nach Abenteuern gruppiert; am Handy wählt man sie
    im Pfad-Blatt („Aktive Session (für alle Geräte)“).
  - **Kartenleiste:** Die gerade offene Karte steht immer darin – gehört sie nicht zur Session, gestrichelt vorn. Links
    davor stehen dann „Zur Szene“ und „Zur Session“ (am Handy kurz „Szene“ und „Session“). „Zur Szene“ ordnet die
    Karte der aktuellen Szene zu; hat die Szene schon eine andere Karte, entsteht dahinter eine Stegreif-Szene mit
    dieser Karte, und die geplante Szene bleibt unverändert. „Karten zuordnen“ führt zum Material der Session im
    Ablauf.
  - **Leiste unter der Karte:** „Spieltisch“ (diese Karte auf den Tisch, Verdunkeln/Einblenden, Spieltisch hierher,
    Ganze Karte, Größe) und „Spieler-Display“ (Karte zeigen, leeren), die LED-Stimmung und rechts der Knopf
    **„Aufteilung“** (Karte + Seitenpanel, Nur Karte, Nur Panel, Begleit-Instanz – gilt für dieses Gerät, siehe
    „Kopfzeile, Navigation und Einstellungen“). Am Tablet zeigt „Aufteilung“ nur das Symbol, am Handy stehen auch
    „Spieltisch“ und „Spieler-Display“ nur als Symbol.
  - **Panel-Reiter:** Ablauf · Kampf · Kreaturen · Karte stehen immer da. Ist das Panel neben der Karte schmal (bis
    etwa 560 px), stehen Karte, Lore und Regeln unter „Mehr“, dort auch die Aufteilung; mit „Begleit-Instanz“ und „Nur
    Panel“ stehen alle Reiter einzeln da.
  - **Karte im Panel „Ablauf“:** Bei einer Szene ohne Karte steht dort eine Kartenauswahl, bei einer Szene mit Karte
    ändert der Stift sie („Karte der Szene ändern“). Die Auswahl zeigt zuerst die Karten der Session, dann die des
    Abenteuers, dann „Aus der Kampagne“.
  - **Weitergeschobene Szenen:** Wählt man eine beendete Session und öffnet eine weitergeschobene Szene, sagt das Panel
    „Diese Szene geht in „Session 2“ weiter …“ und bietet „Dort weiterspielen“ an (aktiviert die neue Session an
    derselben Szene).
- **KI-Erstellung:** NSCs, Monster und Charaktere der Gruppe aus einem Satz („mürrische Zwergenschmiedin, HG 2“) – mit
  regelkonformem Statblock bzw. Werten (TP, RK, passive Wahrnehmung), Hintergrund und auf Wunsch **Porträt und rundem
  Token** (Token liegt getrennt als Token-Bild der Kreatur). Auch beim Spielen im Kreaturen-Tab für Stegreif-NSCs.
- **Porträts und Tokens** stehen groß im Bogen der Kreatur bzw. des Charakters (Spielern zeigen, optional „In Handouts“).
  Bei den Handouts erscheinen sie nur, wenn du das so wählst; in der Mediathek sind sie als „Porträt“/„Token“ gekennzeichnet.
  Ältere Kampagnen werden beim Update einmal Abenteuern zugeordnet (eins: alles dorthin; mehrere: was die Sessions
  verknüpft haben).
- **Material der Session:** Karten, Handouts und Lore einer Session griffbereit – aus den Szenen oder im Fach „Ohne
  Szene“ im Ablauf (siehe „Session“ oben)
- **Karten:** Kampf-, Orts- und Reise-/Weltkarten, Raster über Spalten/Zeilen oder per Rechteck ausrichten
- **Karteneinstellungen:** Raster, Nebel, Licht, Stimmung und Reise einer Karte stehen in einem Baustein, der in der
  Vorbereitung und im Spiel gleich aussieht. Vorbereitung: Abenteuer › Karten › Karte bearbeiten – die Abschnitte stehen
  unter der Vorschau, „Raster per Rechteck ausrichten“ bleibt an der Vorschau. Spiel: im Panel Karte der Knopf
  **„Karte einstellen“** mit einer Kurzzeile daneben (z. B. „Nebel an · Nacht · Raster an“); die Optionsleisten der
  Werkzeuge Aufdecken/Verdecken, Raum und Reise haben ein Zahnrad zum selben Blatt. Beim Spielen öffnet es sich rechts
  neben der Karte (die Karte bleibt sichtbar), am Handy von unten; es schließt mit ×, Esc oder Tipp daneben, und jede
  Änderung wirkt sofort auf Spieltisch und Spieler-Display. Die Abschnitte lassen sich einklappen; jedes Gerät
  merkt sich das getrennt für Vorbereitung und Spiel (im Spiel ist das Raster anfangs zugeklappt).
  - **Raster:** Quadrate oder Sechsecke, Ausrichtung, Einheit (Kampfkarte oder Meilen), Spalten/Zeilen oder
    Rastergröße mit +/−, Versatz, Fuß/Meter bzw. Meilen pro Feld, Linienfarbe, Deckkraft, „Raster anzeigen“, dazu die
    Bildmaße.
  - **Nebel:** Nebel des Krieges an/aus, Nebelstil, weicher Rand, „Türen decken auf“ (nur bei Karten mit Türen), alles
    aufdecken bzw. verdecken.
  - **Licht:** Dynamische Beleuchtung, Umgebungslicht, Tag · Dämmerung · Nacht · Unter der Erde, „nur innen dunkel“
    (bei Karten mit Räumen) und die Lichtquellen der Karte, jede mit eigenem Schalter („Lichtquelle 1, 2 …“, Fackeln
    mit dem Namen der Figur). Wer das Umgebungslicht verschiebt, schaltet die Beleuchtung damit ein.
  - **Stimmung:** LED-Stimmung der Karte und „Belebt“ (nur bei gebauten Karten).
  - **Reise** (nur auf Reisekarten): Tempo, Regeln 2014/2024 und „Straßen folgen“, siehe „Sechseckraster und Reisen“.
  - Nebel und Licht gelten für das gezeigte Stockwerk; das Blatt sagt, welches es ist.
- **Kartenbauer** (Karten → „Karte selbst bauen“): Karten im gezeichneten Stil selbst zusammenstellen, ohne Bilddatei.
  - **Vorlagen:** Eine neue Karte beginnt leer, mit einer Vorlage oder mit „Karte erzeugen“ (siehe unten). Die
    Vorlagen stammen aus den Generatoren: Landgasthof an der Straße, Hafenkneipe, Marktplatz, Burg auf dem Hügel,
    Zauberturm, Entergefecht, Kulttempel in der Tiefe, Katakombe, Höhle mit Goblinlager, Tempelruine am Waldrand,
    Lager im Wald, Dorf am Fluss, Stadt am Fluss, Burgstadt auf dem Sporn, Reich an der Küste und Regarion (bemalte Reisekarte). Burg, Turm und die beiden Reisekarten
    entstehen beim Laden aus ihrem Generator, damit Raum- und Ortsnamen der Sprache der Oberfläche folgen. Die Vorlage ist nur der Anfang; alles lässt sich danach ändern. Im Auswahl-Werkzeug sichert
    „Bauplan sichern“ die Karte als Datei, „Bauplan laden“ holt sie zurück – auch in eine andere Kampagne.
  - **Gelände** mit dem Pinsel malen: Wasser (mit Sandsaum und Uferlinie), Wege (schmale Trampelpfade), Erde (weiche,
    festgetretene Flächen) und Erhöhungen – Felsplateaus mit Kante und Schatten, in bis zu drei Stufen als Terrassen.
    „Radieren“ (oder Alt) nimmt wieder weg.
  - **Räume** als Rechteck oder Kreis aufziehen; sie rasten auf halbe Felder ein. Überlappende und angrenzende Räume
    verschmelzen zu einem Gebäude, die Steinwand läuft von selbst um den gemeinsamen Umriss (runde Türme inklusive).
    **Boden** je Raum mit einem Klick: Dielen (drei Töne), Steinplatten, Kopfstein, Erde. „Offen“ ergibt eine Fläche
    ohne Wände (Veranda, Steg). Innenwände (Holz oder Stein) zieht man von Punkt zu Punkt, **Türen, Fenster und
    Geheimtüren** setzt man per Klick auf eine Wand. Wer einen Raum verschiebt, nimmt dessen Türen, Fenster,
    Innenwände und Einrichtung mit.
  - **Gegenstände** aus dem Katalog (rund 150 Stück in den Gruppen Möbel, Vorräte, Dungeon, Gebäude, Draußen, Natur,
    Schiff & Hafen, mit **Suchfeld** und der Reihe „Zuletzt benutzt“; die Liste bleibt beim Setzen, Rückgängig,
    Auswählen und beim Werkzeugwechsel an ihrer Stelle, nach dem Leeren der Suche steht das gewählte Stück im Bild):
    anklicken, platzieren, mit R oder Umschalt+Mausrad drehen, mit F
    spiegeln, in der Größe ändern, verdoppeln (Strg+D), andere Variante würfeln, nach vorn oder hinten legen
    (Bild auf/ab). Die Pfeiltasten schieben die Auswahl (mit Umschalt in feinen Schritten); Alt+Klick auf einen
    Gegenstand nimmt ihn als Vorlage für den nächsten.
  - **Tischrahmen und Anbauen:** „Tisch“ in der Kopfzeile zeigt am Mauszeiger einen Rahmen in der Größe des
    Spieltischs – so sieht man, was auf einmal aufs Bild passt. „Anbauen …“ erweitert die Karte an einer Seite um
    fünf Felder; links und oben wandert der Inhalt mit.
  - **Dungeons und Höhlen:** In den Umgebungen „Dungeon“ und „Höhle“ ist die Karte massiver Fels. Räume und Gänge
    zieht man als Räume auf (sie verschmelzen wie bei Gebäuden); natürliche Gänge und Kavernen malt man mit dem
    Geländepinsel **Höhle** hinein – mit Felsrand, Schatten der Wand und Felsinseln, wo man sie stehen lässt. Die
    Felswand hält Licht auf. Bäume werden dort zu Riesenpilzen. Im Katalog „Dungeon“: Säulen, Sarkophag, Altar, Thron,
    Käfig, Skelett, Fallen (Grube, Stacheln, Druckplatte, Falltür), Hebel, Fallgitter, Wendeltreppe, Schatz, Kristalle,
    Tropfsteine, magischer Kreis und mehr.
  - **Ruinen:** Ein Raum mit „Ruine“ bekommt verfallene Mauern mit Lücken und losen Steinen, der Boden ist stellenweise
    überwuchert, und das Licht fällt durch die Lücken.
  - **Holzwände:** Ein Raum mit „Holzwände“ bekommt statt der Steinmauer kräftige Balken und Eckpfosten – für
    Blockhaus, Scheune oder Hütte. Grenzt er an einen gemauerten Raum, wechselt die Wand genau an der Nahtstelle.
  - **Übersichtskarten** (Maßstab oben auf „Übersichtskarte“): für Dörfer, Städte, Burgen und Landstriche. Bäume,
    Büsche und Felsen werden klein gesetzt; im Katalog „Gebäude“ stehen Häuser mit Stroh-, Ziegel- und Schieferdach,
    Winkelhaus, Scheune, Kirche, Windmühle, Rundturm, Bergfried, Mauerturm, Torhaus, Steinbrücke, Felder, Schiff u. a.
    Die helle Dachseite zeigt beim Drehen immer zum Licht. Mit dem Wandwerkzeug **Burgmauer** zieht man Stadt- und
    Burgmauern mit Zinnen und Türmen an den Enden; „Tür“ auf der Mauer ergibt ein Tor. Karten dürfen bis 80 Felder
    breit bzw. hoch sein (zusammen höchstens 3600 Felder).
  - **Städte und Festungen:** Der Geländepinsel **Straße** malt gepflasterte Straßen und – mit großem Pinsel –
    Plätze. Der Füllbereich **Häuser** füllt eine aufgezogene Fläche mit Häuserzeilen: kleine Stadthäuser in sieben
    Dachtönen und mehreren Formen, die Front zur Gasse, Nachbarn oft im selben Ton; Straßen, Wege, Wasser und Mauern
    bleiben frei. Ausrichtung, Dichte und Hausgröße des Viertels lassen sich danach einstellen, jedes Haus einzeln
    verschieben. Im Wandwerkzeug setzt man lange **Mauerzüge** Punkt für Punkt: jeder Klick eine Ecke, ein Klick auf
    den Anfang schließt den Ring, Doppelklick, Enter oder Esc beendet. Neben der Burgmauer (mit Turm an jeder Ecke)
    gibt es die **Palisade**. Geschlossene Mauerringe tragen ihre Zinnen nur außen. Ein **Tor** (bei Tür/Fenster) ist
    zwei Felder breit, hat zwei Flügel und in der Burgmauer zwei Tortürme; es geht im Spiel auf und zu wie eine Tür.
    Ist ein Stück eines geschlossenen Mauerrings ausgewählt, malt „Graben um den Ring“ einen Wassergraben außen herum.
    Häuser aus dem Füllbereich stellen sich zuerst als Front an Straßen und Wege; die Zeilen dahinter laufen in
    derselben Richtung wie ihre Straße, und in den Höfen wachsen kleine Bäume und Büsche. Im Katalog „Gebäude“ neu: Stadthaus, Häuserzeile, Haus mit Innenhof, Rathaus, Große
    Halle, Lagerhaus, Markthalle, Stall, eckiger Turm, großer Rundturm, Bastion, Zugbrücke. Wege, Erde und Straßen
    liegen jetzt auch auf Erhöhungen – so bekommt der Burgberg Zufahrt und Hof. Wo ein Weg oder eine Straße die
    Felskante quert, ist die Kante ausgespart: Der Weg läuft als Rampe hinauf. Ummauerte Höfe und Städte lassen sich
    mit dem Raum-Werkzeug aufdecken, gelten bei „nur innen dunkel“ aber als draußen. Auch Karten mit 80 × 45 Feldern
    und weit über tausend Gegenständen bleiben am PC flüssig; auf sehr großen Karten bewegt sich beim Ziehen ein
    Geisterbild, und erst beim Loslassen wird neu gezeichnet.
  - **Gebogene und von Hand gebaute Mauern:** Das Wand-Werkzeug zieht Mauern **gerade**, **gebogen** (jede Strecke
    schließt glatt an die vorige an) oder **rund** (vom Mittelpunkt aus aufziehen: ein Mauerring aus Bögen mit
    gleichmäßig verteilten Türmen). Neue Mauern rasten an vorhandenen Mauerenden und Türmen ein. Jede Wand lässt sich
    nachträglich über „Biegung“ krümmen. Burgmauern, Steinmauern und Palisaden sind leicht unregelmäßig gezeichnet, wie
    von Hand gebaut – kleine Dellen, wechselnde Stärke, ungleiche Zinnen, nicht ganz runde Türme. „Graben um den Ring“
    malt einen unregelmäßigen Graben.
  - **Mauerstärke und Brüstung:** Im Wand- und im Raum-Werkzeug stellt der Schieber „Mauerstärke“ massive Mauern ein
    (bis 4 Felder). Sie werden als Mauerwerk gezeichnet; Türen, Tore, Fenster (als Schießscharten) und Durchgänge
    gehen ganz hindurch, Licht und Sicht enden an beiden Mauerseiten. Die Wandart **Brüstung** (Reling, Geländer,
    Zinnenbrüstung) hält Figuren nach den Regeln auf, lässt aber die Sicht frei (halbe Deckung) – für Wehrgang,
    Turmplattform, Balkon und Schiffsdeck. Ein Raum kann statt Wänden eine Brüstung haben.
  - **Schiffsrumpf** (Raum-Werkzeug, Form „Schiffsrumpf“): vom Bug zum Heck ziehen. Der Rumpf besteht aus Bug,
    Mittelstücken (je zwei Felder) und Heck; in der Seitenleiste lassen sich Schiffsart, Bug- und Heckform, Breite und
    Zahl der Mittelstücke ändern und das Schiff drehen (R). „+ Back darüber“, „+ Achterdeck darüber“ und „+ Deck
    darunter“ legen weitere Decks als Stockwerke an. Masten, Luken, Gangspill, Kanonen, Wanten, Ruder, Bugspriet und
    Leitern aus dem Katalog „Schiff & Hafen“ rasten am Rumpf ein und wandern beim Umbauen mit. Die Reling ist eine
    Brüstung, die Bordwand unter Deck sperrt Licht und Sicht, Fenster darin werden Stückpforten. Für Luftschiffe gibt
    es die Umgebung „Himmel“.
  - **Burg-Baukasten** (Katalog „Burg & Festung“): Türme und Bastionen rasten auf Mauerenden ein und ersetzen dort den
    Standardturm; Torhaus und Pforte setzen sich mittig in ein Mauerstück und öffnen es; Schalenturm und Pechnase sitzen
    auf der Feindseite, die Treppe zum Wehrgang auf der Hofseite; Zugbrücke und Barbakane rasten vor einem Tor ein.
    Burggebäude – Palas, Kapelle, Mannschaftshaus, Stall, Schmiede, Küche, Zeughaus – lehnen innen an der Mauer und
    reihen sich bündig aneinander. Dazu gibt es einen großen Bergfried mit Ecktürmen. Mit gedrückter Alt-Taste lässt
    sich ein Teil frei verschieben. Auf Übersichtskarten schrumpft Kleinkram (Marktstände, Karren, Brunnen) von selbst
    auf den Kartenmaßstab.
  - **Felder:** Der Geländepinsel **Feld** umfährt den Umriss eines Felds frei. Daraus wird eine Gewannflur aus langen,
    schmalen Streifen (jeder mit eigener Frucht), leicht S-förmig wie vom Ochsenpflug, mit Furchen, grasigem
    Vorgewende und weichem Übergang in die Wiese. Angeklickt lassen sich Feldart (Gewann, Getreide, gepflügt, Wiese,
    Brache, Beete, Weinberg), Richtung und Breite der Streifen sowie ein Rand aus Hecke, Feldsteinmauer oder Zaun
    einstellen.
  - **Karte erzeugen** (Auswahl-Werkzeug „Karte erzeugen …“, oder „Karte erzeugen“ bei einer neuen Karte): eine
    vollständige Karte aus wenigen Eckdaten, nach Regeln echter Vorbilder und guter Spielkarten. Im Dialog wählt man
    oben die Kartenart und darunter ihre Eckdaten. Die erzeugte Karte ersetzt den Inhalt (Strg+Z holt den alten
    zurück). Erneut erzeugen ergibt eine andere Variante. Das Ergebnis ist eine gewöhnliche Karte zum Weiterbauen.
    Der Name, der beim Anlegen der Karte eingegeben wurde, ist die Vorgabe für „Name der Karte“ (Kartusche der
    Reisekarte, Name der Stadt). Beim Spielen erzeugt Stegreif › „Karte erzeugen“ eine neue Karte, ohne den Spielmodus
    zu verlassen (siehe „Spielen nach Drehbuch“).
    - **Regional- oder Reisekarte:** Landschaft für Reisen in Tagen, in vier Maßstäben – Umland (30 Meilen, ein
      Sechseck = 1 Meile), Grafschaft (90 Meilen, 3 Meilen), Reich (180 Meilen, 6 Meilen) und Kontinent (720 Meilen,
      24 Meilen = 1 Tagesreise) –, wahlweise farbig, als Tusche auf Pergament oder **bemalt** (sattes Grün mit
      Ödnis- und Schneeverläufen, einzeln gemalte Bäume, große gemalte Gebirge, Orte als farbige Bild-Symbole wie
      Elfenstadt, Zwergenstadt im Berg oder Orklager, Namen auf Spruchbändern, Drache und Seeschlange). Dazu Landform (Binnenland mit
      großem Fluss, Küste, Bucht, Halbinsel, Inseln, Seenland), Klima, Besiedlung (Kernland, Grenzland, Wildnis),
      Anteil an Wald und Abenteuerorten sowie der Name. Flüsse fließen nur bergab und vereinigen sich, Seen haben einen
      Abfluss, Gebirge bilden Ketten mit Pässen; Orte entstehen an Furten, Zusammenflüssen, Küsten und Pässen, nach
      Rang und mit echten Abständen, verbunden durch Straßen. Namen werden in der Sprache der Oberfläche erfunden.
      Kompassrose, Maßstab (Meilen und km, mit „1 Tag“) und Kartusche gehören dazu. Im Spiel liegt ein Sechseckraster
      darüber (siehe „Sechseckraster und Reisen“). Der Stil „bemalt“ ist überarbeitet: warmes Wiesengrün, Nadelbäume
      in Flammen- und Laubbäume in Eiform mit einheitlicher dunkler Kontur, knorrige kahle Bäume, Gebirge als große
      Massive mit weichem Schatten, Äcker als kleine Parzellen mit Zaun und Heuballen, zerklüftete Seeufer; Häuser
      sind überall gleich groß (kleinere Orte haben weniger davon). Die Namen stehen in dunkelbrauner Schrift mit
      schmalem Pergamentrand, Naturorte (Wälder, Seen, Meere, Gebirge, Heiden, Flüsse) kursiv; Namen auf dem Wasser
      bleiben hell. Die Spruchbänder stehen über oder unter ihrem Ort und tragen eine alte Druckschrift, die
      mitgelieferte **IM Fell English SC** (SIL Open Font License, lädt vom eigenen Server, kein Internet nötig). Die
      Vorlage **„Regarion“** ist in diesem Stil neu gezeichnet (Gebirge als Ketten großer Massive, größere Dörfer und
      Weiler, ein Nebelschleier im Norden). Bemalte Karten, die mit einer älteren Version übernommen wurden, zeigen
      Beschriftung und Zeichnung im Spiel erst nach erneutem „Karte übernehmen“ im Kartenbauer.
      Seit 0.65 ist der Stil noch feiner gezeichnet: alle Symbole mit derselben dunklen Kontur, Licht von links oben
      und zwei bis drei Tonstufen – kantige Gebirge mit Graten, Burg und Städte in Schrägansicht, Zwergentor im Fels,
      Elfenbauten, Krater, Ruinen, Bogenbrücken, Klippe mit Wracks, Feld-Parzellen, Tannen, kahle und verschneite
      Bäume in mehreren Formen; Flüsse und Seen graublau mit hellen Uferlinien, das Meer mit hellem Schelf am Ufer,
      der Nebel im Norden in Schwaden, Spruchbänder als Pergamentrolle mit zerrissenem Ende. Alle Symbole stehen im
      Katalog „Landkarte“ und lassen sich von Hand setzen; mit einzeln gesetzten Bäumen statt gefüllter Wälder und
      Farbzonen für Ödnis, Heide und Schnee lässt sich so auch eine vorhandene gemalte Karte Stück für Stück
      nachbauen und als Bauplan sichern.
    - **Stadt oder Dorf** (Übersichtskarte): Größe, Lage (Ebene, am Fluss, Burg auf dem Sporn über der
      Flussschleife), Burg, gewachsen oder gegründet, Zahl der Fernstraßen, Wohlstand und Name. Der Generator folgt
      dem Aufbau echter Städte:
      - unregelmäßige Mauer als Vieleck, die dem Fluss folgt; Tore nur, wo Straßen ankommen;
      - die Hauptstraße von Tor zu Tor mit Knicken, der Markt als Aufweitung abseits der Mitte, die Kirche einen
        Block abseits, Gassen als T- und Y-Abzweige;
      - dichte Bebauung am Markt, Gärten zur Mauer, Vorstädte vor den Toren, die Burg an der stärksten Ecke als Teil
        der Mauer;
      - Ackerflur in Gewannen, Wald erst in einigem Abstand.
    - **Stadtviertel** (Kampfkarte): Markt, Handwerkerviertel, reiches Viertel, Elendsviertel, Hafen oder Dorfanger
      auf Straßenhöhe. Die Hauptstraße knickt, Gassen münden schräg, Häuser stehen leicht gedreht an der Straße mit
      Höfen dahinter. Häuser, die man nicht betritt, zeigen ihr Dach – im Spiel sperrt es Licht und Sicht wie eine
      Mauer. Ein bis vier Häuser (Laden, Werkstatt, Kaufmannshaus, Mietshaus, Hofstelle, Speicher, Rathaus) sind
      eingerichtet und haben Vorder-, Hinter- und Dachausgang. Die Dächer bilden zusätzlich ein Obergeschoss für
      Verfolgungsjagden, mit Brettern über die Gassen und Leitern hinauf. Dazu Größe, Wohlstand, Betrieb, Tageszeit
      und Glanzstücke (Kirche am Platz, Stadtmauer mit Tor, Fluss mit Kai und Brücke, Rathaus, Brandstelle, Haus im
      Bau).
    - **Burg** (Kampfkarte mit Stockwerken): Ringmauer mit Ecktürmen, Bergfried im Burghof, Spornburg auf dem Fels
      oder doppelter Mauerring; Lage in der Ebene mit Wassergraben, auf dem Hügel oder am Wasser; besetzt, belagert,
      verlassen oder verfallen. Massive Mauern mit Wehrgang im Obergeschoss, Torhaus mit Fallgittern, Mordlöchern und
      Windenstube, Gebäude an der Mauer, Bergfried mit Eingang im ersten Stock, Keller und Verlies mit Angstloch im
      Untergeschoss. Glanzstücke: Bresche, Festsaal mit Galerie, Verlies mit Angstloch und Zellen, Brand im Stall,
      Wurfmaschine auf dem Turm, Wassertor, Fluchttunnel, Fallgitter-Falle im Torweg.
    - **Turm** (Kampfkarte mit Stockwerken): Zauberturm, Wachturm, Leuchtturm, Glockenturm oder Turmwindmühle, rund
      oder eckig, mit 3–5 Etagen, Keller oder Kerker darunter und eigenem Programm je Etage. Die Wendeltreppe liegt
      auf jeder Etage an derselben Stelle, dazu gibt es einen zweiten Weg nach oben. Auf Wunsch verfallen.
    - **Taverne oder Gebäude:** Landgasthof, Stadtschenke, Hafenkneipe, Spelunke, Schmiede, Kapelle, Wachposten
      oder Bauernhaus, jeweils mit echtem Raumprogramm, etwa Schankraum mit Theke, Küche, Keller, Gästezimmer, Stall
      und Hof. Dazu Größe, Tageszeit, Betrieb (leer bis voll), Wohlstand und Umgebung.
    - **Schiff** (Kampfkarte mit Decks als Stockwerken): Ruderboot, Flusskahn, Langschiff, Kogge, Karavelle,
      Karacke, Galeone, Galeere oder Luftschiff, nach echten Vorbildern; Besatzung (Händler, Marine, Piraten, Adel,
      Schmuggler); auf See, beim Entern (zwei Schiffe Bord an Bord mit Planken und Enterhaken), am Steg, vor Anker oder
      als Wrack auf Riff oder Strand. Glanzstücke wie Krake, Feuer an Bord, gebrochener Mast, Sturm, Arrestzelle,
      Kampf in der Takelage oder Geisterschiff.
    - **Dungeon:** Tempel, Festung, Versteck, Schatzkammer, Mine oder Halle eines Herrschers. Die Räume sind nach
      ihrem Zweck eingerichtet; dazu kommen Engstellen und Geheimtüren. Einstellbar sind Verfall, Bewohner,
      Wegeführung (linear, verzweigt, mit Rundwegen, um eine Halle), Wasser und bis zu drei Glanzstücke (Schlucht
      mit Brücke, Säulenhalle, überfluteter Flügel, Einsturz, Statuengalerie, Fallgruben-Gang, Zisterne, Schmiede mit
      Lavarinne, Portal, Kampfgrube). Als eigene Art gibt es die **Kanalisation**: Sammler mit Rinne und Laufstegen,
      Einstiegsschächte, Gitter, Schütz, Überlaufwehr, Zisterne und Auslass zum Fluss, dazu ein Diebesversteck.
    - **Gruft oder Katakombe:** Hallenkrypta, Grabachse mit falschem Grab, Katakombe mit Grabnischen, Rundgrab,
      Mausoleum oder Beinhaus. Dazu Verfall, Bewohner und Glanzstücke wie Brunnenschacht-Falle, Knochengalerie,
      überflutete Gruft, Lichtschacht oder Einbalsamierungshalle.
    - **Höhle:** verzweigt entlang eines Bachs, Labyrinth aus Klüften, große Halle mit Inseln, Lavaröhre,
      Meeresgrotte oder Versturzhöhle. Höhere Felsterrassen sind Höhenstufen. Dazu Wasser, Bewohner und Glanzstücke
      wie Felsbrücke, Kristallgrotte, Pilzwald, Tropfsteinwald, Wasserfall, Einsturzloch mit Tageslicht oder
      ausgebaute Halle. Als eigene Art gibt es das **Unterreich**: eine Riesenhalle mit Abgrund und Brücken,
      mehreren Höhenstufen, Pilzhainen, leuchtendem See und einer in die Wand gehauenen Felsensiedlung.
    - **Ruine:** Tempel, Burgturm mit Mauer, verlassenes Dorf, Steinkreis oder Kloster. Der Generator baut erst das
      intakte Bauwerk und lässt es dann verfallen, je nach Regler: Ecken stehen am längsten, Wände sinken, Schutt
      fällt nach außen, Pflanzen wachsen hinein.
    - **Begegnung im Freien:** Waldlichtung, Hinterhalt an der Straße, Flussübergang, Lager, Sumpf, Bergpass,
      Friedhof (Gräberreihen, Kirche, Beinhaus, Mausoleum mit Gruft darunter), Heerlager (römisch mit Wall und
      Zeltreihen), Belagerungslager (vor der belagerten Mauer, mit Wurfmaschinen) oder Arena (Ränge, Tore, Zellen,
      Falltüren mit Gängen darunter; klein als Kampfgrube). Jede Karte hat zwei bis drei Zonen mit Deckung,
      Höhenstufen, Wasser und Wegen.

    Dunkle Karten (Dungeon, Gruft, Höhle) sowie Abend- und Nachtkarten bekommen beim Übernehmen die passende
    Beleuchtung. Wer die Beleuchtung danach selbst einstellt, behält seine Einstellung. Mit eingerichtetem
    Sprachmodell nutzt „Karte mit KI entwerfen …“ die Generatoren: Die KI wählt Kartenart und Eckdaten, alles Weitere
    entsteht nach den Regeln.
  - **Räume einrichten:** Einen Raum auswählen und unter „Einrichten als“ ein Thema wählen – Schankraum, Küche,
    Schlafkammer, Lagerraum, Schmiede, Bibliothek, Kapelle, Wachstube, Gruft oder Kerkerzelle. Passende Möbel stehen dann
    mit dem Rücken an der Wand, in den Ecken und in der Mitte (Tische mit Hockern oder Stühlen), Türen bleiben frei,
    und was schon im Raum steht, wird umstellt. „Neu würfeln“ stellt anders, „Auflösen“ gibt die Möbel zum Bearbeiten
    frei.
  - **Namen auf der Karte:** Das Werkzeug **Text** setzt Ortsnamen (kräftige Schrift) und Namen für Viertel oder
    Landstriche (groß, gesperrt). Namen stehen nicht im Kartenbild: Im Spiel klickt die Spielleitung einen Namen an
    und zeigt oder verbirgt ihn für die Spieler – so erscheint ein Ort erst, wenn die Gruppe ihn kennt.
  - **Mehrere Stücke auf einmal:** Ein Rahmen auf freier Fläche oder Umschalt-Klick wählt mehrere Elemente (am Tablet
    der Schalter „Mehrfach“). Die Auswahl lässt sich gemeinsam ziehen, mit den Pfeiltasten schieben, verdoppeln,
    löschen und mit Strg+C / Strg+V kopieren – auch in eine andere Karte. Räume nehmen Türen, Innenwände und
    Einrichtung mit.
  - **Gegenstände setzen:** Viele Gegenstände gibt es in mehreren Ausführungen (Bettwäsche, Fässer, Bäume). Beim
    Setzen wechselt die Ausführung von selbst; wer immer dieselbe will, klickt sie unter „Ausführung“ an. Unter
    „Drehung beim Setzen“ lässt sich jedes neue Stück leicht schief, in 90°-Schritten oder beliebig gedreht setzen,
    auf Wunsch auch zufällig gespiegelt – so wirken Tische, Kisten und Fässer nicht wie aufgereiht. Ein antippbares (i)
    erklärt die Optionen; dieselben Setz-Optionen stehen unter Einstellungen › Dieses Gerät › Kartenbauer und gelten
    für diesen Browser.
  - **Stockwerke:** Über der Zeichenfläche legt „+ Obergeschoss“ ein Stockwerk über dem Erdgeschoss an, „+“ weitere
    darüber (bis zu vier); „+ Untergeschoss“ baut nach unten (bis zu drei). In einem Obergeschoss baust du Räume,
    Wände, Türen und Möbel – ein Turmzimmer, eine Empore, einen Dachboden. Was darunter nicht überbaut ist, bleibt
    sichtbar, aber abgedunkelt – je tiefer, desto dunkler. Ein Untergeschoss liegt für sich im Fels: Keller, Gruft
    oder Gänge; der Gelände-Pinsel malt dort Höhlenboden. Ein gestrichelter Umriss zeigt, wo das Stockwerk darüber
    liegt. Gelände gehört sonst zum Erdgeschoss; ein leeres äußerstes Stockwerk verschwindet von selbst.
    Im Spiel zeigt die Karte zunächst das Erdgeschoss, unverdeckt. Unten in der Kartenansicht der Spielleitung stehen
    alle Stockwerke zur Auswahl: Nimmt die Gruppe die Treppe, blendest du das nächste ein – auch auf dem Spieltisch.
    Jedes Stockwerk hat seine eigenen Türen, Lichter, Namen, seinen eigenen Nebel und seine eigene Beleuchtung (ein
    Keller beginnt dunkel). **Figuren gehören zu einem Stockwerk** und sind nur dort zu sehen: Neue Figuren stehen
    auf dem gezeigten Stockwerk; im Inspektor einer Figur (oder mehrerer ausgewählter) versetzt die Auswahl
    „Stockwerk“ sie nach oben oder unten.
  - **Mit KI bauen** (nur mit eingerichtetem Sprachmodell unter Einstellungen › Dienste): „Mit KI einrichten …“ am Raum nimmt
    eine Beschreibung in eigenen Worten („Alchemistenlabor nach einer Explosion“) und wählt passende Möbel aus dem
    Katalog. „Karte mit KI entwerfen …“ (oder „Von der KI entwerfen lassen“ bei einer neuen Karte) baut aus einer
    Beschreibung einen ganzen Entwurf: Räume mit Türen und Fenstern, Einrichtung, Wasser, Wege, Baumgruppen und
    Ortsnamen. Die KI liefert nur den Plan – gebaut wird nach den Regeln des Kartenbauers, und alles lässt sich
    danach frei ändern. Je nach Rechner dauert ein Entwurf ein bis drei Minuten.
  - **Füllen:** eine Fläche aufziehen (Kreis oder Rechteck) – sie füllt sich von selbst mit Bäumen, Büschen, Felsen
    oder einer Mischung, aber nur auf freiem Boden (nicht in Wasser, Gebäuden, auf Wegen oder Felskanten). Dichte
    einstellbar, „Neu würfeln“ verteilt neu; danach lässt sich jedes Stück einzeln anklicken und verschieben.
  - **Umgebung** oben wählbar: Wiese, Wüste (Palmen), Tundra (Nadelbäume), magischer Wald, Auenland, Stadt, Dungeon, Höhle – Boden,
    Fels, Wasser und Bäume wechseln mit. Alles wirft einen gemeinsamen, harten Schatten in eine Richtung.
  - **Karte übernehmen** erzeugt das Kartenbild (70 Pixel je Feld, Raster passt sofort) – Spieltisch und
    Spieler-Display zeigen es wie jede andere Karte. Die Szene bleibt gespeichert und lässt sich jederzeit im
    Kartenbauer weiterbearbeiten („Im Kartenbauer bearbeiten“ bei der Karte). Rückgängig mit Strg+Z. Eine neu gebaute
    Karte bekommt dabei die passende Kartenart: Regionalkarte → Reise-/Weltkarte, Übersichtskarte (z. B. Stadt oder Dorf) →
    Ortskarte, sonst Kampfkarte. Hat man die Kartenart von Hand geändert, bleibt sie; schon früher gebaute Karten
    behalten ihre Kartenart. Beim Verlassen fragt der Kartenbauer nur nach echten Änderungen („Übernehmen“ / „Nicht
    übernehmen“ – Esc verlässt wie „Nicht übernehmen“ ohne neues Kartenbild). Hat die Karte noch gar kein Kartenbild,
    fragt er ausdrücklich danach („Ohne Kartenbild verlassen“ ist möglich; die Karte bleibt dann an ihrer Szene, und
    „Bereit?“ meldet sie).
  - **Dächer:** Gegenstände wie die Dächer geschlossener Häuser sperren im Spiel Licht und Sicht wie eine Mauer. Auf
    einer Dachebene (Obergeschoss) sind dieselben Dächer begehbar.
  - **Wände halten Licht auf:** Bei gebauten Karten endet das Licht an den Wänden und fällt durch Türen und Fenster.
    Kamin, Lagerfeuer, Feuerschale, Laterne, Wandfackel, Kerzen, Straßenlaterne und andere leuchtende Dinge werden zu
    Lichtquellen der Karte (einschalten in den Karteneinstellungen unter Licht › „Dynamische Beleuchtung“; dort lässt
    sich auch jede Lichtquelle einzeln an- und ausschalten); eigene Lichter bleiben beim erneuten Übernehmen erhalten.
    Dungeon und Höhle starten gleich mit eingeschalteter Beleuchtung.
  - **Türen im Spiel:** Türen stehen nicht fest im Kartenbild. Ein Klick der Spielleitung auf eine Tür (Werkzeug
    „Auswahl“) öffnet oder schließt sie – auf allen Anzeigen. Eine geschlossene Tür hält das Licht auf, durch die
    offene fällt es hinaus. Rechts lässt sich die Tür abschließen (Schloss-Zeichen, nur für die Spielleitung).
    Der Zustand bleibt erhalten, auch wenn die Karte im Kartenbauer geändert und neu übernommen wird.
  - **Geheimtüren** sehen am Spieltisch aus wie Wand; die Spielleitung sieht sie gestrichelt markiert. Ein Klick
    öffnet sie: Der Durchgang erscheint, ein Stück Wand schwenkt zur Seite. Danach gilt sie als entdeckt – wieder
    geschlossen bleibt eine feine Fuge in der Wand sichtbar (rechts abschaltbar).
  - **Raumweise aufdecken:** Gebaute Karten kennen ihre Räume. Das Nebel-Werkzeug **Raum** deckt mit einem Klick
    den ganzen Raum auf, in dem man klickt (Wände und Türrahmen inklusive); mit Umschalt verdeckt es ihn wieder.
    Türen, Fenster und Innenwände trennen Räume; das Freie deckt man weiter mit Pinsel oder Rechteck auf.
    Ist der Nebel an, deckt auch das **Öffnen einer Tür** die Räume beiderseits auf (abschaltbar mit „Türen decken
    auf“ – in der Leiste des Raum-Werkzeugs, wo sich auch zwischen Aufdecken und Verdecken umschalten lässt, und in den
    Karteneinstellungen unter Nebel).
  - **Lichtstimmungen:** In den Karteneinstellungen unter **Licht** schalten Knöpfe zwischen Tag, Dämmerung, Nacht und
    „Unter der Erde“. „Nur innen dunkel“ lässt es draußen hell und verdunkelt nur Räume und Höhlen – etwa für den Keller unter
    der Taverne oder den Höhleneingang am Tag. Durch Fenster, die ins Freie gehen, fällt dann Tageslicht in den Raum
    und streut dort: Der ganze Raum wird heller, am Fenster am meisten.
    Welche Bereiche als draußen gelten, lässt sich nachbessern: Im Raum-Werkzeug „Hof“ wählen und den Bereich
    anklicken (Innenhof, Garten) – nützlich vor allem bei eingelesenen Karten.
  - **Belebte Karte:** Auf starken Anzeigen (Darstellung „Flüssig“, siehe „Darstellung je Gerät“, z. B. Orange Pi
    Zero 2W oder ein PC) biegen sich die Bäume im Wind – die Böen laufen als Welle über die Karte –, auf dem
    Wasser laufen Wellen ans Ufer und glitzert es, Wolkenschatten ziehen über die Karte und ab und zu fliegt ein Vogel
    vorbei. Schwache Geräte (Pi Zero 2 W) zeigen dieselbe Karte unbewegt. Je Karte abschaltbar mit „Belebt“ – im
    Kartenbauer oder in den Karteneinstellungen unter Stimmung; beide zeigen und ändern denselben Wert. Ausschalten
    wirkt sofort. Wurde die Karte unbewegt übernommen, entsteht die Bewegung erst beim nächsten „Karte übernehmen“ im
    Kartenbauer; ein Hinweis sagt das. Zu sehen ist die Bewegung auf Spieltisch und Spieler-Display, nicht in der
    Ansicht der Spielleitung.
    Kiosk-Geräte (Einplatinenrechner) bekommen auf dem Spieltisch eine schlanke Fassung (Experte „Belebung und
    Lichteffekte“: Schlank): weniger wiegende Kronen, keine Wolkenschatten, Fackeln ohne flackernden Schein – dafür
    läuft die Karte dort um ein Mehrfaches flüssiger. Den größten Einfluss auf die Bildrate hat die Auflösung des
    Kiosk: Auf dem Orange Pi Zero 2W schafft die Tischansicht mit Figuren und Nebel etwa 27 Bilder pro Sekunde in
    1080p, 38 in 1600 × 900 und 57 in 720p (HDMI-Ausgabe unter Einstellungen › Anzeigen & Geräte › Geräte › Monitor).
    Auf dem Orange Pi zeigt der Kiosk höchstens 30 Bilder pro Sekunde (Geräte › Netz und WLAN › Bildrate, auf 60
    umstellbar): Das halbiert die Arbeit des Grafikchips, und das Gerät bleibt einige Grad kühler.
    Wird ein Kiosk-Gerät zu heiß (ab 87 °C), pausiert die Belebung von selbst, bis es abgekühlt ist – die Karte
    steht dann still, alles andere läuft weiter. Die Geräteliste zeigt die Temperatur und den Hitzeschutz an.
- **Asset-Packs** (Einstellungen › Asset-Packs): zusätzliche Teile für den Kartenbauer – Möbel, Gebäude, Pflanzen,
  Effekte – als ZIP-Datei mit `pack.json` und Bildern (SVG, PNG, WebP), unabhängig von App-Updates. Packs gelten für
  alle Kampagnen und lassen sich einzeln ein- und ausschalten, aktualisieren und entfernen; Teile eines fehlenden
  Packs zeigt der Kartenbauer als Platzhalter. Einzelne Bilder lädt man im Kartenbauer hoch (Werkzeug „Gegenstand“ ›
  „Eigenes Teil …“, Pack „Eigene Teile“). Ein Pack kann zusätzlich **Kartengeneratoren** mitbringen: Sie erscheinen
  im Dialog „Karte erzeugen“ neben den eingebauten Arten. Weil sie Programmcode enthalten, dürfen nur Admins solche
  Packs installieren; der Code läuft abgeschottet (eigener Web Worker ohne Netz, ohne Zugriff auf Seite und Anmeldung,
  Zeitgrenze 20 Sekunden), und sein Ergebnis wird vor dem Übernehmen geprüft. Packs gehören nicht zur
  Kampagnen-Sicherung. Eigene Packs bauen: [docs/asset-packs.de.md](asset-packs.de.md) (Aufbau, alle Felder,
  Generator-Schnittstelle, Beispiel-Pack „Hüttenstadt“ unter `examples/packs/huettenstadt`).
- **Karten mit einem Sprachmodell bauen (MCP):** Sprachmodelle können Kartenbauer-Karten über die
  MCP-Schnittstelle unter `/mcp` lesen und bauen – Räume, Wände, Türen, Einrichtung, Gelände, Generatoren und eine
  schematische Vorschau. Setzt Konten voraus; jede Person legt unter Einstellungen › Mein Konto API-Schlüssel an
  (einmal angezeigt, widerrufbar). Ein Schlüssel kann nur Karten lesen und bauen (nichts löschen, keine anderen
  Einstellungen). Das Kartenbild entsteht weiter im Browser: Karte im Kartenbauer öffnen und „Karte übernehmen“.
  Einrichtung und alle Werkzeuge: [docs/mcp.de.md](mcp.de.md).
- **Karten mit Wänden einlesen:** Dateien im Universal-VTT-Format (`.dd2vtt`, `.uvtt`, `.df2vtt`), wie sie viele
  Kartenzeichner und Kartenpakete mitbringen, lassen sich bei „Neue Karte“ wie ein Bild hochladen. Das Kartenbild wird
  herausgelöst; Raster, Wände, Türen und Lichtquellen kommen mit. Türen öffnet und schließt die Spielleitung per
  Klick, das Raum-Werkzeug deckt eingeschlossene Räume auf.
- **Sechseckraster und Reisen:** In den Karteneinstellungen unter „Raster“ lässt sich statt Quadraten ein
  **Sechseckraster** wählen (flache Seite oder Spitze oben, Feldgröße, Versatz, Farbe), auf Reisekarten in Meilen je
  Feld. Figuren rasten auf die
  Feldmitte ein. Das Lineal misst auf Reisekarten die Luftlinie in Meilen und km mit der Reisezeit im normalen
  Tempo, die Zahl der Felder steht ungefähr dabei. Eine im Kartenbauer erzeugte Reisekarte bringt Raster, Gelände
  und Orte beim Übernehmen selbst mit.
  - **Reise** (Werkzeug, Taste R, nur auf Karten mit Meilen-Raster): Wegpunkte setzen (Entf bzw. Rücktaste nimmt den
    letzten zurück). Tempo (schnell 30, normal 24, langsam 18 Meilen am Tag), die Regeln von 2014 oder 2024 und
    „Straßen folgen“ gelten **je Karte** und lassen sich auch ohne Route vorab festlegen – in der Optionsleiste des
    Werkzeugs (Kurzform) oder über ihr Zahnrad in den Karteneinstellungen unter Reise. Wer bei einer Karte nichts
    wählt, rechnet mit der **Regelversion der Kampagne** (Einstellungen › Kampagne › Regeln & Kampf). Ändert man die
    Werte, wird eine vorhandene Route sofort neu berechnet. Mit „Straßen folgen“ nimmt jede Etappe den schnellsten Weg
    über das Gelände – entlang der Straßen, über Brücken und Furten; Wald, Hügel, Gebirge, Sumpf und Schnee
    verlangsamen. Rechts erscheinen Strecke, Tage und Gelände je Etappe, auf der Karte markieren Kreise das Ende jedes
    Reisetags. Auf Wunsch sehen Spieltisch und Spieler-Display die Route.
  - **Orte:** Ein Klick auf eine Siedlung der Reisekarte bietet „Stadtkarte erzeugen“: Der Siedlungsgenerator baut
    die Stadt mit den Eckdaten des Orts (Größe, Lage, Burg, Straßen, Wohlstand). Danach führt „Stadtkarte öffnen“
    hin und „‹ Region …“ zurück. Jeder Ort lässt sich auch von Hand mit einer Karte verknüpfen.
- **Nebel des Krieges:** pinselbasiert, rechteckig oder raumweise, dauerhaft gespeichert über Sessions hinweg; Stil und
  weicher Rand in den Karteneinstellungen
- **Spieltisch-Maße:** Auflösung, Bildformat, Diagonale oder physische Maße – ein Rasterfeld ist auf dem Spieltisch
  immer exakt 1″ × 1″ (siehe „Spieltisch-Maße einstellen“)
- **Begegnungen:** Gegner/NSCs vorab verdeckt platzieren und mit einem Tipp aufdecken
- **Licht:** statische und flackernde Lichtquellen, Fackeln an Tokens, Umgebungslicht
- **Zauber:** Kreis/Sphäre, Kegel, Würfel, Linie. Standard ist ein *Effekt*: er leuchtet auf Tisch, Spieler-Display und
  DM-Ansicht kurz in der gewählten Farbe auf (Feuerball-Welle, aufgefächerter Kegel, auflodernder Würfel; Linie als
  Geschoss oder Strahl) – sechs Farben oder eine eigene. *Bereich markieren* lässt ihn wie bisher mit Hervorhebung der
  betroffenen Felder auf der Karte stehen (z.B. Feuerwand); „Effekt abspielen“ lässt ihn erneut aufleuchten.
- **Kreaturen-Kartei (NSCs und Monster):** Kreaturen mit vollständigem 5e-Statblock, Hintergrund und Porträt. Import per Copy & Paste eines Statblocks (z.B. aus D&D Beyond, deutsch oder englisch) oder per Suche in frei lizenzierten 5e-Daten (SRD über open5e.com). Beim Spielen direkt als Token setzen oder in die Initiative nehmen (W20 + GE automatisch).
- **NSC-Generator:** würfelt Name (passend zum Volk), Beruf, Aussehen, Persönlichkeit, Eigenheit, Stimme, Ideal, Bindung, Makel, Motivation und Geheimnis – einzeln neu würfelbar, mit passenden SRD-Spielwerten. Im Spiel als „Stegreif-NSC“ auf Knopfdruck.
- **Monster-Datenbank:** Suche auch mit deutschen Namen („Eulenbär“, „roter Drache“), Filter nach Typ und Herausforderungsgrad, Vorschau des Statblocks vor dem Übernehmen.
- **Kreaturen-Bilder:** Beim Import aus der Monster-Datenbank wird das Bild mit übernommen, sofern Open5e eins hat
  (alle Monster aus „Tome of Beasts 2023“, im SRD nur wenige). Für NSCs und Monster gibt es eine **Porträt-Bibliothek**
  (70 Bilder, nach Volk und Geschlecht sortiert) – der NSC-Generator schlägt passende Bilder daraus vor, dazu
  selbst gezeichnete Porträts; in der Kartei über „Porträt wählen“.
- **Begegnungs-Planer** (Kreaturen bzw. Kreaturen & Begegnungen → „Neue Begegnung“ oben in der Liste): Gegner aus der
  Kartei zusammenstellen (fehlt eins: „Aus der Datenbank …“ holt es aus den SRD-Daten direkt in die Begegnung), Gruppe mit Stufen hinterlegen; die Schwierigkeit (trivial bis tödlich) wird nach dem Spielleiterhandbuch berechnet (EP × Multiplikator
  für die Gegneranzahl, angepasst an die Gruppengröße, gegen die EP-Schwellen der Gruppe), dazu die EP-Belohnung.
  Ein Klick setzt die Gegner verdeckt auf die Tischkarte und nimmt sie samt Gruppe in den Kampf.
- **Kampf-Manager** (5e-Regeln, SRD): Initiative würfeln („Gegner würfeln“ würfelt alle Gegner und NSCs neu und
  schreibt jeden Wurf ins Protokoll), Züge mit automatischen Effekten zu Zugbeginn/-ende
  (Zustände mit Dauer und Rettungswurf, Reaktion, legendäre Aktionen, Aufladung 5–6, Regeneration),
  Schaden mit Resistenz/Anfälligkeit/Immunität und temporären TP, Konzentrationswürfe, 0 TP mit
  Todesrettungswürfen und Massivschaden, Angriffe und Schaden direkt aus dem Statblock würfeln und auf ein Ziel
  anwenden (mit Treffer-Prüfung gegen die RK), Kampfprotokoll. Auf der Karte TP-Balken über dem Token und
  Zustandsmarken; Spieler sehen wahlweise nichts, nur ein „Blutend“-Symbol (ab 25 % bzw. 50 %) oder den Balken.
  - **Einstellungen des Kampfs** stehen unter Einstellungen › Kampagne › Regeln & Kampf: was Spieler sehen (TP der
    Gegner, ab wann ein Token als „blutend“ gilt, Zustände zeigen) und wer für die Gegner würfelt (am Tisch: du
    würfelst selbst und trägst das Ergebnis ein; digital: der Manager würfelt Angriffe und Schaden). Im Kampf-Panel
    zeigt eine Kurzzeile die Wahl (z. B. „Blutend ab 25 % · Zustände verborgen · Würfel am Tisch“); **„Einstellen …“**
    öffnet sie als Blatt, auch mitten im Kampf.
  - **Kampfprotokoll in der eigenen Sprache:** Protokoll und Abfragen (Todesrettungswurf, Konzentration,
    Rettungswurf) erscheinen in der Sprache der jeweiligen Ansicht, auch wenn eine Spielleitung mit anderer Sprache
    sie ausgelöst hat. Zustände und Schadensarten heißen in der englischen Oberfläche Blinded, Poisoned, Fire usw. –
    auch in Chips und Auswahllisten. Ältere Protokollzeilen werden übersetzt, wo jeder Teil bekannt ist; sonst bleiben
    sie unverändert stehen.
- **Pausenbildschirm:** Verdunkelt die Spielleitung den Tisch, erscheint dort „Kurze Pause“ mit wechselnden Sprüchen
  („Bitte warten – der DM räumt gerade ein paar Sachen um.“) oder einer eigenen Nachricht (Einstellungen › Kampagne ›
  Anzeigen, dort auch abschaltbar). Zum Auftritt fällt ein Würfel auf die Karte, eine Druckwelle färbt den Tisch
  schwarz; zum Ende taucht er in den Tisch ab und eine Welle legt die Karte wieder frei.
- **Darstellung je Gerät:** *Flüssig* (60 Bilder/s, der Nebel folgt beim Aufdecken direkt dem Pinsel und blendet
  weich aus) oder *Sparsam* für schwache Geräte (30 Bilder/s, Nebel in Schritten). *Automatisch* (Standard):
  Spieltisch flüssig, auf Kiosk-Geräten je nach Hardware (Pi Zero 2 W/Pi 3 sparsam, Orange Pi und Pi 4/5 flüssig);
  Spieler-Display sparsam. Eingestellt wird je Gerät, für Spieltisch und Spieler-Display:
  - für **diesen Browser** unter Einstellungen › Dieses Gerät › „Darstellung als Anzeige“ (z. B. ein Fernseher mit
    Browser; gilt beim nächsten Öffnen von Spieltisch oder Spieler-Display),
  - für **Kiosks und freigegebene Anzeigen** in der Geräteliste › Darstellung (nur Admins; erst sammeln, dann
    „Übernehmen“ – die Anzeige lädt dann einmal von selbst neu: ein Kiosk nach etwa 5 s, eine Browser-Anzeige sofort).
  - **Experten** (aufklappbar): Belebung und Lichteffekte (Automatisch – Kiosk-Spieltisch schlank, sonst voll –, Voll,
    Schlank), höchste Bildrate der Karte (Automatisch, 30, 60, ohne Grenze) und Zeichenauflösung (100, 75, 50 %;
    weniger Pixel entlasten schwache Geräte). Sie ersetzen im Alltag die Adressparameter `?perf=low|high`, `?anim=lean`,
    `?maxfps=<Zahl>` und `?scale=<Faktor>`, die weiter wirken und vorgehen – jetzt auch auf dem Spieler-Display.
  - Es gilt der erste gesetzte Wert: Adresse › Gerät (Geräteliste) › dieser Browser › ältere Vorgabe der Kampagne
    (nur Spieltisch) › Hardware des Kiosks (nur Spieltisch) › Vorgabe. Früher wurde die Darstellung je Kampagne
    gewählt; ein so gesetzter Wert bleibt als Vorgabe für Anzeigen ohne eigene Darstellung und steht unter
    Einstellungen › Kampagne › Anzeigen nur noch als Hinweis („Ältere Vorgabe dieser Kampagne: …“).
- **LED-Streifen (WLED):** Beliebig viele WLED-Controller (ESP32/ESP8266), z.B. um den Tisch und an der Decke.
  Jeder Streifen folgt entweder dem Spiel – Kampf leuchtet rot, beim Verdunkeln wird es ruhig, jede Karte kann eine
  eigene Stimmung haben (Karteneinstellungen › Stimmung: Taverne, Kerzenschein, Lagerfeuer, Wald, Höhle, Nacht,
  Gewitter, Magie, Unterwasser) – oder hält immer dieselbe Stimmung, etwa „Leselicht“ zum Notizenlesen. Einrichten
  unter Einstellungen › Anzeigen & Geräte › LED-Streifen (WLED) (Name, IP des Geräts, „Verbindung testen“; mit Konten
  nur Admins, Spielleitungen sehen dort eine Kurzansicht mit dem Zustand). Die Stimmung der mitlaufenden Streifen wählt man auf der Seite
  Anzeigen oder beim Spielen in der Leiste unter der Karte von Hand. Der Server muss die Geräte im Netz erreichen können (feste IP empfohlen).
  Die Effekte berechnet der Server selbst und streamt sie live per DDP (UDP-Port 4048, in WLED unter Sync
  „Receive UDP realtime“ – ab Werk an); Wechsel werden weich übergeblendet. Kommt der Stream nicht an, lässt sich je
  Streifen auf „WLED-Effekte“ umstellen.
- **Alles zur Karte an einem Ort:** Im Panel „Karte“ stehen Notizen, Handouts und Lore der geöffneten Karte – direkt bearbeitbar, Handouts mit einem Tipp auf dem Spieler-Display –, dazu „Karte einstellen“ (siehe „Karteneinstellungen“)
- **Notizen:** Kartennotizen, laufende Session-Notizen, Kampagnen-Notizblock, handschriftlicher Notizblock
- **Lore:** Einträge mit Kategorien, angepinnt oder mit Karten/Sessions verknüpft – erscheinen kontextbezogen
- **Spieler-Display:** Handouts, Karten, Lore-Einträge oder Vorlesetexte mit weicher Überblendung
- **Tablet & Stift:** Touch-optimiert, Pinch-Zoom, Stiftdruck, Handballen-Erkennung (Finger verschieben, Stift zeichnet)
- **Mehrere Geräte:** Laptop oder Tablet allein – oder beide parallel (Aufteilung „Begleit-Instanz“), alles in Echtzeit synchron

## Start mit Docker

Fertiges Image von Docker Hub (`linux/amd64` und `linux/arm64`), direkt über die veröffentlichte Compose-Datei:

```bash
docker compose -f oci://docker.io/poldion/tabletop-forge-compose:latest up -d
```

Oder mit der `docker-compose.yml` aus diesem Repository:

```bash
docker compose up -d
```

Selbst aus dem Quellcode bauen:

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

Für **TrueNAS SCALE** liegt unter [`deploy/truenas/docker-compose.yml`](../deploy/truenas/docker-compose.yml) eine Vorlage für „Install via YAML“ (Daten im automatisch angelegten App-Volume, optional eigenes Dataset).

Danach im Browser `http://<server-ip>:3000` öffnen. Alle Daten (Kampagnen, Uploads, Spieltisch-Maße, Konten und
Geräte) liegen im Volume `forge-data` unter `/data` (in der TrueNAS-Vorlage aus Kompatibilitätsgründen `dnd-data`).
Beim ersten Start mit leerem Datenordner entsteht eine Beispielkampagne zum Ausprobieren (`DEMO_CAMPAIGN=en` auf
Englisch, `0` schaltet das ab).

**Update von 0.63.0 oder älter:** Hinter einem Reverse-Proxy auf einem anderen Rechner oder in einem anderen Container
vorher `TRUST_PROXY` auf dessen Adresse setzen; läuft der Server ohne Konto unter einem eigenen Domainnamen,
`ALLOWED_HOSTS` setzen (siehe „Anmeldung und Zugriff aus dem Internet“). Mit Konten ändern nur noch Admins die Technik
(Anzeigen, Geräte, Spieltisch-Maße, Kiosk-Updates, LED-Streifen). Signierte Kiosk-Updates und die englische
Kiosk-Einrichtung gibt es erst mit dem neuen Kiosk-Image.

## Kopfzeile, Navigation und Einstellungen

### Kopfzeile

Startseite, Einstellungen und alle Seiten der Spielleitung (Vorbereiten, Spielen, Kartenbauer, Regeln) haben dieselbe
Kopfzeile:

- **Logo „Kampagnen“** führt zur Kampagnenliste (bei sehr schmalen Handys nur das Symbol).
- In einer Kampagne: Modus **Vorbereiten/Spielen** (am Tablet zwischen 801 und 1199 px nur als Symbol, der Name steht
  im Tooltip) und der **Pfad** Kampagne › Abenteuer › Session, beim Spielen mit der Auswahl der aktiven Session. Lange
  Namen werden mit „…“ gekürzt, der volle Name steht im Tooltip. Am Handy ist der Pfad ein Knopf mit dem Namen der
  aktuellen Ebene; er öffnet ein Auswahlblatt mit allen Kampagnen, der Kampagne, den Abenteuern (+ Neues Abenteuer …)
  und den Sessions des Abenteuers – beim Spielen stattdessen „Aktive Session (für alle Geräte)“.
- **Lupe** öffnet die Suche (auch Strg+K bzw. ⌘K, siehe „Suchen“). Am Handy ist in der Kopfzeile der Spielleitung
  kein Platz dafür; dort steht „Suchen …“ oben im Zahnrad-Menü.
- Chip **„Anzeigen“** (in einer Kampagne) mit zwei Punkten für Spieltisch und Spieler-Display (grün = verbunden). Sind
  die „Folgt mir“-Anzeigen festgehalten, zeigt der Chip ein Schloss (am Handy anstelle des Bildschirm-Symbols); der
  Tooltip nennt die Kampagne. Ein Tipp öffnet ein Schnellmenü (am Handy als Blatt von unten); Spiel und Ansicht bleiben
  dabei offen:
  - Spieltisch: verbunden?, was er zeigt, Verdunkeln/Einblenden, Ganze Karte, Karte auf dem Spieltisch
  - Spieler-Display: verbunden?, was es zeigt, Leer, „Karte vom Spieltisch“, Karte auf dem Spieler-Display
  - **„Folgt mir“-Anzeigen:** Schalter „Anzeigen festhalten“, „Zeigen gerade: …“ bzw. „Festgehalten bei: …“, bei
    Festhalten in einer anderen Kampagne „Hierher holen“ (die Karte steht dann ganz oben), aufklappbar die „Folgt
    mir“-Links mit QR-Codes (siehe „Anmeldung und Zugriff“)
  - Kiosk-Geräte, die online sind, mit „Neu laden“
  - Links „Spieltisch öffnen“ und „Spieler-Display öffnen“
  - unten „Alle Anzeigen“ (Seite Anzeigen) und „Einrichten …“ (Einstellungen › Anzeigen & Geräte)
- **Regel-Code** („Regeln: 1234“) – nur, solange die Regelseite für Spieler eingeschaltet ist.
- **Verbindungspunkt:** Text („offline“) erscheint nur bei einer Störung; am Handy sitzt er als kleiner Punkt am Zahnrad.
- **Zahnrad:** oben (mit Konten) „Angemeldet als …“, dann Einstellungen, Mein Konto, Handbuch (öffnet dieses Handbuch auf GitHub
  in einem neuen Tab, braucht Internet) und Abmelden; ohne Konten steht statt „Mein Konto“ und „Abmelden“ „Anmeldung
  einrichten“. Unten steht die Version.

Menüs und Blätter schließen mit ×, Esc oder einem Tipp daneben. Solange ein Menü, ein Blatt oder ein Dialog offen ist,
wirken Tasten nur dort: Entf und Rücktaste löschen kein gewähltes Token und keinen Reise-Wegpunkt, Buchstaben wechseln
kein Werkzeug, und Esc schließt nur das Blatt – das gewählte Kartenwerkzeug bleibt. Das gilt auch im Kartenbauer.

**Rückfragen und Dialoge** erscheinen im Stil der App, nicht als Browser-Fenster: Titel oben, „Abbrechen“ links, der
Hauptknopf rechts und nach der Aktion benannt („Löschen“, „Anlegen“, „Umbenennen“, „Übernehmen“ …), Gefährliches mit
rotem Knopf. Esc bricht ab, Enter bestätigt. Am Handy erscheinen sie als Blatt unten mit gleich breiten Knöpfen.
Findet „Kopieren“ keine Zwischenablage, zeigt ein Dialog die Adresse markiert zum Kopieren.

### Suchen

Die **Lupe** in der Kopfzeile oder **Strg+K** (Mac: ⌘K) öffnet die Suche – auf Startseite, Einstellungen-Seite, in
Vorbereitung, Spiel und Kartenbauer. Stegreif › „Schnellsuche“ öffnet dieselbe Suche.

- **Inhalte:** Karten, Szenen (auch über den Vorlesetext), Sessions, Abenteuer, Kreaturen (Name, Typ, Rolle),
  Begegnungen, Lore (Titel, Kategorie, Text) und Handouts. „Suchen in: Dieses Abenteuer | Ganze Kampagne“ steht über
  dem Feld; ein Hinweis nennt weitere Treffer in der ganzen Kampagne.
- **Einstellungen**, deutsch und englisch, unabhängig von der Sprache der Oberfläche – z. B. „Nebel“/„fog“, „WLAN“/
  „wifi“, „Regelversion“, „Passwort“ (nur mit Konten). Jeder Treffer zeigt, wo die Einstellung liegt (z. B. „Kampagne ›
  Regeln & Kampf“). Karteneinstellungen (Raster, Nebel, Licht, Stimmung, Reise) öffnen sich für die offene Karte bzw.
  die auf dem Spieltisch direkt am passenden Abschnitt; „Karten“ führt zur Kartenliste.
- **Beim Spielen** hat jeder Treffer seine Spiel-Aktionen: Karte öffnen, „Auf den Tisch“, „Zur Szene“; Handout oder
  Lore „Spielern zeigen“; Kreatur „Werte“; Begegnung „Verdeckt setzen & Kampf“; eine Szene der laufenden Session
  „Aufrufen“ (als Vorschau im Panel „Ablauf“), eine Session „Spielen“. Was man über „Ganze Kampagne“ einer Szene zuordnet, gehört danach auch zum
  Abenteuer.
- **In der Vorbereitung** führt ein Treffer zur passenden Seite, eine Szene direkt an ihre Stelle im Ablauf.
- Auf **Startseite und Einstellungen-Seite** findet die Suche Kampagnen und Einstellungen; Kampagnen-Einstellungen
  fragen per Knopf, welche Kampagne gemeint ist.
- Bedienung: Pfeiltasten und Enter, Esc oder ein Tipp daneben schließt. Passt eine Einstellung besser als ein Inhalt,
  steht sie oben.

### Seitenleiste und Handy

- Die Seitenleiste zeigt die Seiten der aktuellen Ebene (siehe „Ebenen statt einer langen Leiste“). Im Kartenbauer ist
  „Karten“ markiert und die Seitenleiste auf Symbole eingeklappt (der Name steht im Tooltip). Die Adressen der Seiten
  sind gleich geblieben, Lesezeichen gelten weiter.
- **Handy:** Die untere Leiste hat höchstens fünf Einträge mit voller Beschriftung. Auf Kampagnen-Ebene: Übersicht ·
  Abenteuer · Gruppe · Kreaturen · **Mehr** (Lore, Mediathek, Anzeigen, Regeln, Einstellungen). Auf Abenteuer-Ebene
  stehen alle fünf Seiten da („Kreaturen“ als Kurzform), in der Session alle drei. Den Rücksprung zur Ebene darüber
  übernimmt der Pfad-Knopf oben. Auf Detailseiten (Karte, Lore, Kreatur …) steht „‹ Zurück zur Liste“ über dem
  Inhalt.
- Die Seite lässt sich mit zwei Fingern vergrößern; auf der Karte zoomt das weiter nur die Karte.
- **Erklärungen zum Antippen (i):** Was früher nur beim Überfahren mit der Maus erschien, hat ein (i) – etwa die
  Hilfe zur Mehrfach-Auswahl über der Karte, die Größe im Menü „Ausschnitt“ und im Kartenbauer „Belebt“, „Tisch“,
  „Mehrfach“, „Ausführung nach jedem Setzen wechseln“ und „Zufällig spiegeln“.

### Startseite

- Jede **Kampagnenkarte** hat „Kampagne öffnen“, die Links „Spieltisch“ und „Spieler-Display“ (neuer Tab) und ein
  Menü **„…“** mit „Einstellungen“ (Einstellungen der Kampagne) und „Kampagne löschen …“. Zum Löschen tippt man den
  Namen in das Feld „Name der Kampagne“; der rote Knopf „Löschen“ wird erst aktiv, wenn der Name stimmt.
- Die Karte **„Noch einzurichten“** (ohne Konten und für Admins; Spielleitungen sehen sie nicht) nennt Anmeldung,
  Sprachmodell und Spieltisch-Maße. Ohne Konto steht die Anmeldung als Warnung darin („Noch ohne Anmeldung: Jeder im
  Heimnetz kann alles lesen und ändern.“, am Handy steht die Erklärung hinter „Mehr“). Erledigtes bleibt abgehakt
  stehen; Sprachmodell und Spieltisch-Maße lassen sich je Browser „Ausblenden“, die Anmeldung nicht. Die
  Spieltisch-Maße gelten als erledigt, sobald sie von der Vorgabe abweichen. Ist alles erledigt, verschwindet die
  Karte.
- Am Handy stehen die Kampagnen vor dem Formular „Kampagne anlegen“; am breiten Bildschirm (ab 1100 px) stehen „Noch
  einzurichten“ und „Diese Geräte freigeben?“ (siehe „Kiosks aus der Zeit ohne Konto“) nebeneinander.

### Einstellungen

Alle Einstellungen stehen auf einer Seite mit Bereichen. Zu erreichen über Zahnrad › Einstellungen, auf der Startseite
über das „…“ einer Kampagne, in der Kampagne über die Seitenleiste „Einstellungen“, im Kampf-Panel über „Einstellen …“
und auf der Seite Anzeigen über die Knöpfe „Einrichten …“; einzelne Einstellungen findet auch die Suche (siehe
„Suchen“). Links stehen die Bereiche, am Handy eine Liste mit Inhalt und Geltungsbereich, die in den Bereich führt („‹
Alle Einstellungen“ führt zurück). Jeder Bereich sagt oben, wofür er gilt („Gilt für: nur dieser Browser“, „dein Konto
…“, „diese Kampagne“, „alle Kampagnen · nur Admins“).

Aus einer Kampagne heraus – auch mitten im Spiel – öffnen sich die Einstellungen als **Blatt** über der aktuellen
Ansicht. Schließen mit ×, Esc, einem Klick neben das Blatt oder der Zurück-Taste führt genau dorthin zurück, wo du
warst. Von der Startseite aus sind sie eine eigene Seite (`/settings.html`); dort bleibt die Kopfzeile beim Scrollen
oben.

| Bereich | Gilt für | Inhalt |
| --- | --- | --- |
| **Dieses Gerät** | nur dieser Browser | Sprache der Oberfläche · Spielen: Aufteilung beim Spielen, Werkzeugleiste kompakt (nur Symbole), Lineal standardmäßig den Spielern zeigen · Darstellung als Anzeige (siehe „Darstellung je Gerät“) · Kartenbauer: Ausführung nach jedem Setzen wechseln, Drehung beim Setzen, zufällig spiegeln |
| **Mein Konto** (nur mit Anmeldung) | dein Konto | „Angemeldet als … (Rolle)“ · Passwort ändern · „Folgt mir“-Links mit QR-Code und „Anzeigen festhalten“ · Abmelden |
| **Kampagne „…“** (nur mit gewählter Kampagne) | diese Kampagne | **Allgemein:** Name, Pitch, Umfang (auf der Seite auch „Kampagne öffnen“) · **Anzeigen:** Sprache für Spieltisch & Spieler-Display, Einheiten, Pausenbildschirm und Nachricht beim Verdunkeln, Hinweis zur Darstellung (je Gerät), Link zu den Spieltisch-Maßen · **Regeln & Kampf:** Regelversion, Anzeige für Spieler (TP der Gegner, Blutend-Schwelle, Zustände zeigen), Würfel für Gegner · **BasaltNotes:** Vault und Kampagne (nur mit BasaltNotes) · **Sicherung** · **Gefahrenzone:** „Kampagne löschen …“ |
| **Anzeigen & Geräte** | alle Kampagnen · nur Admins | Sprungliste zu Spieltisch-Maße · Geräte (Kiosks und freigegebene Anzeigen, mit „Code eingeben“) · Kiosk-Updates · LED-Streifen (WLED) |
| **Dienste** | alle Kampagnen · nur Admins | Sprachmodell, Bildgenerator, BasaltNotes samt Regelwerk (siehe „KI-Dienste“); Spielleitungen sehen nur, was aktiv ist |
| **System** | alle Kampagnen · nur Admins | Benutzer & Rollen · Regelseite für Spieler · Anmeldung (ohne Konten: „Erstes Konto anlegen“) · Version und Serverwerte |

- **Rechte:** Spielleitungen sehen die Admin-Bereiche mit einem Schloss in der Navigation, oben einmal den Hinweis
  „Nur Admins ändern diesen Bereich …“ und in den Abschnitten nur Schlösser (die Erklärung steht im Tooltip). Bedienen
  können sie, was Spielleitungen dürfen (siehe „Rollen“). Ohne Konten zeigen diese Bereiche „Ohne Anmeldung kann jeder
  im Heimnetz alles ändern.“
- **Kampagnenwerte** gelten auf allen Geräten und folgen Änderungen anderer Geräte sofort – außer in dem Feld, in dem
  du gerade schreibst.
- **Aufteilung beim Spielen** (Karte + Seitenpanel, Nur Karte, Nur Panel, Begleit-Instanz) gilt für alle Kampagnen auf
  diesem Gerät. Beim ersten Öffnen einer Kampagne nach dem Update wird ihre bisherige Wahl übernommen. Umschalten geht
  auch beim Spielen mit dem Knopf „Aufteilung“ unter der Karte oder unter Mehr in den Panel-Reitern; die Spielansicht
  baut sich sofort um. Der Adresszusatz `?layout=` (z. B. der Link „Reine DM-Anzeige (nur Panel) öffnen“) stellt die
  Aufteilung des Geräts für alle Kampagnen um.
- **Regelversion:** 2014 oder 2024. Bestehende und neue Kampagnen stehen auf 2014. Die Wahl ist die Vorgabe für neue
  Reise-Routen; jede Karte und Route lässt sich einzeln umstellen (siehe „Sechseckraster und Reisen“).
- **Version und Serverwerte** (nur Admins, nur zum Ansehen): Version und Node, Port, Datenordner, Upload- und
  Import-Grenze, `TRUST_PROXY` (mit Warnung bei einer Zahl oder `true`), `ALLOWED_HOSTS` (mit Hinweis, ob die Prüfung
  gerade gilt), `PUBLIC_URL` und ob der Update-Schlüssel der Kiosks gesetzt ist. Geheimnisse stehen dort nicht.
  Geändert werden die Werte nur über die Umgebungsvariablen des Servers (danach neu starten).
- Ein Sprachwechsel lädt die Seite neu, das Blatt ist danach zu. Wer im Blatt einer offenen Kampagne Dienste ändert,
  bekommt den Hinweis, die Seite neu zu laden – erst dann nutzt die Kampagne die geänderten Dienste.
- Kann ein Bereich nicht geladen werden, erscheint ein roter Hinweis mit der Meldung des Servers und „Erneut laden“.

### Anzeigen

Die Seite **Anzeigen** (Seitenleiste der Kampagne) dient zum Bedienen, eingerichtet wird unter Einstellungen:

- **Spieltisch:** verbunden?, was er zeigt, Karte auf dem Tisch, Verdunkeln/Wieder einblenden, Ganze Karte, Zoom (1:1
  = 1 Feld je Zoll), „Auf meine Ansicht zentrieren“, „Spieltisch öffnen“.
- **Spieler-Display:** verbunden?, was es zeigt, Leer, Text, Karte zeigen, Text für das Spieler-Display, „Spieler-Display
  öffnen“.
- **Folgt mir** mit dem Schalter „Anzeigen festhalten“ (siehe „Anmeldung und Zugriff“) und **weitere Geräte der
  Spielleitung** („Spielleitung auf weiterem Gerät öffnen“, „Reine DM-Anzeige (nur Panel) öffnen“).
- **Kiosk-Geräte** in Kurzform: was sie zeigen, „Diese Kampagne“, Neu laden, Browser und Gerät neu starten; ausstehende
  Befehle stehen lesbar da („Ausstehend: Gerät neu starten“).
- **LED-Streifen:** die Stimmung am Tisch.

Adressen stehen vollständig in einer eigenen Zeile, darunter Öffnen, Kopieren und QR-Code. Die Knöpfe „Einrichten …“
bzw. „Pausenbildschirm …“ und „Spieltisch-Maße …“ führen zum Pausenbildschirm (Einstellungen › Kampagne › Anzeigen),
zu Spieltisch-Maßen, Geräteliste und LED-Streifen (Einstellungen › Anzeigen & Geräte) und zur Aufteilung dieses Geräts
(Einstellungen › Dieses Gerät).

### Geräte (Einstellungen › Anzeigen & Geräte)

Kiosks und freigegebene Browser-Anzeigen (z. B. ein Fernseher mit Browser) stehen in **einer Liste „Geräte“**, nach
Namen sortiert. Ein Kiosk, der zugleich als Anzeige freigegeben ist, steht nur einmal darin (ein Kiosk mit älterer
Software ohne Geräteschlüssel erscheint als Browser-Anzeige mit „Kiosk-ID …“). Über der Liste steht
„Code eingeben“ (nur mit Konten). Ohne Konten erscheinen nur Kiosks – Browser-Anzeigen zeigen dann ohne Freigabe an,
ihre Darstellung stellt man im jeweiligen Browser unter Dieses Gerät ein. Die Liste aktualisiert sich live, sobald
sich eine Anzeige verbindet, etwas anderes zeigt oder trennt. Alte Links (`#displays/kiosks`, `#displays/devices`)
führen hierher.

Je Gerät:

- **Kopf:** Name (Admins ändern ihn), Art (Kiosk oder Browser), „online“ bzw. „offline · vor …“.
- **Kurzzeile:** was eine Browser-Anzeige gerade zeigt (Spieltisch oder Spieler-Display, Kampagne, „folgt <Konto>“),
  Monitor (Spieltisch-Maße oder eigene Maße) und Darstellung; darunter eine Infozeile (bei Freigaben „freigegeben am
  … von …“) und Warnungen zu Unterspannung, Hitze und Updates. Meldungen der Kiosks (z. B. „Update fehlgeschlagen:
  Prüfsumme … stimmt nicht“) erscheinen in der Sprache der Oberfläche.
- **Zeigt** (nur Kiosk): feste Kampagne oder „folgt <Konto>“, dazu Spieltisch, Spieler-Display oder Testmuster;
  „Diese Kampagne“ weist die offene Kampagne zu.
- **Bedienen:** beim Kiosk Neu laden, Browser neu starten, Gerät neu starten und Update installieren (nur Admins); bei
  einer Browser-Anzeige „Neu laden“, solange sie verbunden ist.
- **Bereiche** (je einer offen):
  - *Monitor:* Umschalter „Spieltisch-Maße (Standard) / Eigene Monitordaten“. Eigene Monitordaten nutzen dasselbe
    Formular wie die Spieltisch-Maße (siehe „Spieltisch-Maße einstellen“), beim Kiosk zusätzlich die HDMI-Ausgabe
    (eigene Zeile, mit Hinweis zum Pi Zero). Zurück auf Standard fragt nach. „Testmuster zeigen/beenden“ schaltet
    genau diesen Kiosk (das dürfen auch Spielleitungen); bei einer Browser-Anzeige öffnet man das Testmuster dort mit
    `/table.html?calibrate=1`.
  - *Darstellung:* Flüssig/Sparsam/Automatisch und Experten (siehe „Darstellung je Gerät“), mit „Übernehmen“.
  - *Netz und WLAN* (nur Kiosk): Server-Adresse, Hostname, WLAN-Land und WLAN-Netze, Browser auf dem Gerät,
    Grafikbeschleunigung und Bildrate; „Speichern & übertragen“. Passwörter werden nur übertragen, nie wieder
    angezeigt.
- **Ganz unten** (nur Admins, rot abgesetzt): „Freigabe entziehen“ (die Anzeige muss neu gekoppelt werden; ein Kiosk
  bleibt in der Liste und zeigt wieder seinen QR-Code) und beim Kiosk „Aus der Liste entfernen“ (meldet er sich
  wieder, erscheint er erneut).

Ändert ein Admin Darstellung oder Monitordaten, lädt die Anzeige von selbst neu: ein Kiosk innerhalb von etwa 5 s,
eine Browser-Anzeige sofort (Anzeigen, die noch mit einer älteren Version offen sind, erst nach einem Neuladen von
Hand). Spielleitungen sehen alle Werte in gesperrten Feldern und bedienen „Zeigt“, Neu laden, Neustarts und Testmuster.

## Anmeldung und Zugriff aus dem Internet

Ohne Konto ist die App für alle im Heimnetz offen: Jeder kann alles lesen und ändern – alle Kampagnen, die
Spieltisch-Maße, Kiosk-Geräte samt WLAN und Updates. Die Startseite warnt deshalb in der Karte „Noch einzurichten“
und bietet „Anmeldung einrichten“ an (am Handy steht die Erklärung hinter „Mehr“), und die Admin-Bereiche der
Einstellungen (Anzeigen & Geräte, Dienste, System) sagen: „Ohne Anmeldung kann jeder im Heimnetz alles ändern.“
Außerdem antwortet der Server ohne Konto nur unter lokalen Namen (siehe „Hostnamen ohne Konto“ unten). Sobald das
**erste Konto** existiert, ist die App geschützt:

- **Erstes Konto:** `/login.html` öffnen (oder Zahnrad › Anmeldung einrichten bzw. Einstellungen › System ›
  Anmeldung › „Erstes Konto anlegen“) und den **Einrichtungscode** eingeben, der beim Start im Server-Protokoll steht
  (TrueNAS: App → Logs; alternativ fest über die Umgebungsvariable `SETUP_CODE`). So kann niemand sonst einen frisch
  erreichbaren Server übernehmen. Das erste Konto ist Admin.
- **Benutzerverwaltung** unter Einstellungen › System › Benutzer & Rollen: Konten anlegen, Rolle (*Admin* oder
  *Spielleitung*), Passwort setzen, löschen. Sein eigenes Passwort ändert jeder unter Zahnrad › Mein Konto.
- **Rollen – wer darf was:**
  - *Spielleitung:* Kampagnen vorbereiten und spielen, sichern, importieren und duplizieren. Die Anzeigen bedienen:
    was Spieltisch, Spieler-Display und Kiosks zeigen (Kampagne, „folgt“, Anzeigeart, auch Testmuster und „Diese
    Kampagne“), Neu laden (auch freigegebene Browser-Anzeigen), Browser und Gerät neu starten, „Anzeigen festhalten“
    für das eigene Konto, LED-Stimmung wählen, Regel-Code und QR-Code zeigen, „Neuer Code“.
  - *Admin:* zusätzlich Konten, Dienste (KI, BasaltNotes) und die Technik: Anzeigen freigeben (QR-Code bzw. „Code
    eingeben“), umbenennen und die Freigabe entziehen; Geräte einrichten (Name, Monitordaten samt HDMI-Ausgabe,
    Darstellung, beim Kiosk Server-Adresse, Hostname, WLAN, Browser, Grafikbeschleunigung, Bildrate) und Kiosks aus der
    Liste entfernen; Kiosk-Updates hochladen, löschen und installieren; Spieltisch-Maße; LED-Streifen einrichten und
    testen; Regelseite für Spieler an- und ausschalten und den Wechsel des Codes festlegen; Version und Serverwerte
    ansehen.
  - Spielleitungen sehen die Werte. Gesperrte Felder sind gestrichelt und gedämpft, gesperrte Knöpfe tragen ein
    Schloss mit „… nur Admins“. Der Server prüft dieselben Rechte selbst. Ohne Konten bleibt alles offen.
- **„Folgt mir“-Anzeigen:** Auf der Seite **Anzeigen**, unter Zahnrad › Mein Konto und im Schnellmenü „Anzeigen“ gibt
  es je einen Link für Spieltisch und Spieler-Display (Öffnen, Kopieren, QR-Code), der immer die Kampagne zeigt, die
  du gerade in der Spielleitung geöffnet hast. Öffnest du eine andere, wechseln die Anzeigen innerhalb einer Sekunde mit; ist keine offen, zeigen sie „Warte auf die Spielleitung …“.
  Kiosk-Geräte lassen sich ebenso auf „folgt <Konto>“ stellen statt auf eine feste Kampagne. Jedes Konto hat eigene
  Links; „Neue Links erzeugen“ macht die alten ungültig (Kiosks übernehmen den neuen von selbst). Ohne Konten gibt es
  einen gemeinsamen Link, der der zuletzt geöffneten Kampagne folgt. Ein neues Gerät muss trotzdem einmal per QR-Code
  freigegeben werden. Die Zuordnung liegt in `/data/follow.json` (mitsichern).
  - **Anzeigen festhalten:** Der Schalter im Schnellmenü „Anzeigen“ (Karte „„Folgt mir“-Anzeigen“), unter Mein Konto
    und auf der Seite Anzeigen hält die „Folgt mir“-Anzeigen – auch Kiosks, die dem Konto folgen – bei der Kampagne,
    die sie gerade zeigen; Öffnen oder Anklicken einer anderen Kampagne wechselt sie dann nicht mehr. „Hierher holen“
    zeigt die Anzeigen in der Kampagne, die du gerade offen hast, und sie bleiben festgehalten. Ausschalten im
    Schnellmenü einer Kampagne holt sie sofort dorthin; unter Mein Konto ausgeschaltet wechseln sie mit der nächsten
    geöffneten Kampagne. Der Zustand gilt für das Konto (ohne Konten für den gemeinsamen Link) auf allen Geräten und
    übersteht einen Neustart; der Chip „Anzeigen“ zeigt ihn mit einem Schloss. Wird die festgehaltene Kampagne
    gelöscht, gilt wieder die nächste geöffnete.
- **Anzeigen (Spieltisch, Spieler-Display, Kiosk):** Ein nicht freigegebenes Gerät zeigt einen Code und QR-Code. Ein
  Admin scannt ihn mit dem Handy, meldet sich an, vergibt einen Namen und tippt „Freigeben“ – fertig (oder gibt den Code
  unter Einstellungen › Anzeigen & Geräte › Geräte › „Code eingeben“ ein). Scannt eine Spielleitung den
  QR-Code, zeigt die Seite den Code und bittet, einen Admin zu fragen. Die Anzeige bleibt angemeldet, bis die Freigabe
  dort entzogen wird (dann wechselt sie sofort zurück zum QR-Code). Anzeigen dürfen nur lesen, was sie zum Darstellen brauchen.
- **Kiosk-Pi:** Jedes Gerät hat einen eigenen geheimen Geräteschlüssel. Einmal per QR-Code freigegeben, meldet es seinen
  Browser nach jedem Neustart selbst an; Einstellungen wie WLAN-Passwörter bekommt nur ein freigegebenes Gerät mit
  passendem Schlüssel. **Wichtig:** Kiosks erst auf die aktuelle Kiosk-Software aktualisieren und *dann* das erste Konto
  anlegen – ältere Kiosk-Software kennt die Anmeldung nicht und kann danach keine Updates mehr laden. Ein sehr alter
  Kiosk, der noch ohne Geräteschlüssel per QR-Code gekoppelt wurde, muss nach dem Server-Update einmal neu gekoppelt
  werden.
- **Kiosks aus der Zeit ohne Konto:** Ohne Konto konnte sich jeder im Netz als Kiosk eintragen. Kiosks, die sich vor dem
  ersten Konto gemeldet haben, werden deshalb nicht automatisch freigegeben. Nach dem Anlegen des Kontos fragt die
  Anmeldeseite einmal **„Diese Geräte freigeben?“** – je Gerät mit Name, „vom Gerät gemeldet: IP, Hostname“, „gesendet
  von <Adresse>“ und „zuletzt gesehen“; weichen gemeldete und sendende Adresse ab, erscheint ein Warnhinweis. Möglich
  sind „Freigeben“ je Gerät, „Alle freigeben“, „Keins freigeben“ (nach der ersten Freigabe „Übrige nicht freigeben“)
  und „Später entscheiden“ – dann fragt die Startseite Admins erneut, bis die Liste erledigt ist. In der Geräteliste
  steht bei solchen Geräten „Hat sich gemeldet, bevor es ein Konto gab“, Admins haben dort einen Knopf „Freigeben“.
  Ein Eintrag gilt nur für das Gerät mit dem Geräteschlüssel, den es beim Anlegen des Kontos hatte; meldet sich unter
  derselben Kennung ein anderes Gerät, braucht es den QR-Code. Wird ein Kiosk per QR-Code freigegeben oder seine
  Freigabe entzogen, fällt er von der Liste; nach dem Entziehen braucht er wieder den QR-Code. Nicht freigegebene Kiosks
  zeigen wie gewohnt ihren QR-Code.

Sitzungen gelten 30 Tage (verlängern sich bei Nutzung), Passwörter und Sitzungen werden nur als Hash gespeichert
(`/data/auth.json`), wiederholte Fehlversuche bremsen die Anmeldung und den Gastcode der Regelseite – gezählt nach der
Absenderadresse (hinter einem Reverse-Proxy siehe `TRUST_PROXY` unten).

**Hochgeladene Dateien:** HTML-, SVG- und XML-Dateien (Handouts, Anhänge aus BasaltNotes) öffnen in einer abgeschotteten
Ansicht ohne Skripte – Text, Bilder und eingebettete Stile funktionieren, Schaltflächen oder Animationen per JavaScript
nicht. Dateien wie `.js`, `.css` oder `.wasm` werden nur heruntergeladen, nicht im Browser geöffnet. So kann eine
hochgeladene Datei keine Befehle im Namen des Betrachters ausführen.

**Im Internet betreiben:** nur mit Konto und hinter einem Reverse-Proxy mit **HTTPS** (z.B. Caddy, Nginx Proxy Manager,
Traefik oder ein Cloudflare-Tunnel) – ohne HTTPS gehen Passwort und Anmelde-Cookie unverschlüsselt durchs Netz.
WebSockets müssen durchgereicht werden. Stimmt die Adresse im QR-Code nicht (Proxy reicht den Hostnamen nicht weiter),
`PUBLIC_URL` setzen, z.B. `https://dnd.example.de`. Für den Import großer Sicherungen muss auch die Upload-Grenze des
Proxys passen (z.B. `client_max_body_size` bei nginx, siehe „Sicherung, Import und Vorlagen“).

**`TRUST_PROXY` – wichtig hinter einem Reverse-Proxy:** Der Server glaubt `X-Forwarded-For` und `X-Forwarded-Proto` nur
einem eingetragenen Proxy. Ohne Eintrag gilt nur ein Proxy auf demselben Rechner (loopback). Läuft der Proxy auf einem
anderen Rechner oder in einem anderen Container, **seine Adresse eintragen**, z.B. `TRUST_PROXY=192.168.1.20` (mehrere
durch Komma getrennt; Netze wie `10.0.0.0/24` und `loopback` gehen auch). Ohne passenden Eintrag gilt:

- Alle Zugriffe über den Proxy zählen für die Fehlversuchsbremse als ein Absender – Fehlversuche mit einem Namen
  sperren diesen Namen für alle, die über den Proxy kommen.
- HTTPS wird nicht erkannt: kein Secure-Cookie, QR-Codes mit `http://` (dagegen hilft auch `PUBLIC_URL`).
- Der Server meldet das einmal im Protokoll: „Ignoring X-Forwarded-For/-Proto headers from <Adresse> … Set
  TRUST_PROXY=<Adresse> …“ – die genannte Adresse ist die des Proxys. Ein Proxy, der als anderer Container auf
  demselben Rechner läuft (z. B. eine andere TrueNAS-App), kommt oft als Gateway des Docker-Netzes dieser App an
  (etwa `172.16.15.1`), nicht mit seiner eigenen IP – die Adresse aus dem Protokoll eintragen.

Keine Zahl (wie `1`) und kein `true` eintragen: Das zählt nur Proxys davor und vertraut damit jedem, der den Server-Port
direkt erreicht – er könnte eine andere Absenderadresse (an der Bremse vorbei) und HTTPS vortäuschen. Der Server warnt
in diesem Fall beim Start. Ein ungültiger Wert legt den Server nicht lahm: Er meldet einen Fehler und vertraut dann nur
loopback.

**Hostnamen ohne Konto (Schutz vor DNS-Rebinding):** Solange kein Konto existiert, antwortet der Server nur unter
lokalen Namen, damit fremde Webseiten die offene App nicht über einen umgebogenen Domainnamen erreichen:

- IP-Adressen, `localhost` und Namen ohne Punkt (z.B. `nas`)
- Namen auf `.lan`, `.local`, `.home.arpa`, `.internal`, `.localdomain` und `.localhost`
- der Hostname aus `PUBLIC_URL` (auch ohne `https://` angegeben)
- die Einträge in **`ALLOWED_HOSTS`**: Komma-Liste, z.B. `ALLOWED_HOSTS=dnd.example.org, *.example.net`. `*.domain`
  gilt für die Domain selbst und alles darunter, `*` schaltet die Prüfung ab. Kopierte Adressen wie
  `https://dnd.example.org/` oder `dnd.example.org:443` gelten mit ihrem Hostnamen; was kein Hostname ist, ignoriert
  der Server und meldet es beim Start.

Andere Namen bekommen eine kurze Erklärung (im Browser eine kleine Seite auf Deutsch oder Englisch) mit den Abhilfen:
Konto anlegen (empfohlen), `ALLOWED_HOSTS` oder `PUBLIC_URL`. Mit Konto entfällt die Prüfung. Kiosk-Agenten
(Lebenszeichen, Update-Download) sind ausgenommen; die Anzeigeseite eines Kiosks, der den Server ohne Konto über einen
eigenen Domainnamen lädt, braucht aber `ALLOWED_HOSTS`.

Beispiel Caddy:

```
dnd.example.de {
    reverse_proxy 192.168.1.10:3000
}
```

Läuft Caddy nicht auf demselben Rechner wie der Server, dazu `TRUST_PROXY=<Adresse des Caddy-Rechners>` setzen.

## Sprache und Einheiten

Die Oberfläche gibt es auf Englisch und Deutsch. Die Sprache wählt jedes Gerät selbst (Einstellungen › Dieses Gerät,
außerdem auf der Anmeldeseite und auf der Regelseite). Ohne Auswahl gilt Deutsch, wenn der Browser Deutsch vor
Englisch nennt, sonst **Englisch** – auch bei jeder anderen Browsersprache (z. B. Französisch oder Spanisch).
Spieltisch und Spieler-Display folgen der **Anzeigesprache** der Kampagne („Sprache für Spieltisch & Spieler-Display“
unter Einstellungen › Kampagne › Anzeigen). Sie ist fest je Kampagne: Die Anzeigen wechseln nicht, wenn jemand mit
einer anderen Sprache die Kampagne öffnet. Eine Kampagne ohne Anzeigesprache bekommt beim ersten Öffnen in der
Spielleitung deren Sprache und die passenden Einheiten. Ältere Kampagnen mit der früheren Wahl „wie die Spielleitung“
bekommen beim ersten Laden die zuletzt genutzte Sprache fest eingetragen, die Einheiten so, wie sie bisher angezeigt
wurden. Das Kampfprotokoll erscheint in der Sprache der jeweiligen Ansicht (siehe „Kampf-Manager“), ebenso die
Meldungen der Kiosks. Meldungen des Servers folgen der Sprache des Browsers mit derselben Regel (andere Sprachen:
Englisch); Werkzeuge ohne Sprachangabe bekommen die Ausgangstexte. NSC-Generator, Funfacts und Pausensprüche gibt es
auf Deutsch und Englisch. Die Sprachpakete liegen unter `public/i18n/` (Schlüssel ist der deutsche Text).

Entfernungen (Lineal, Flächeneffekte, Licht, Rasterweite, Statblöcke, Zustände) zeigt jede Kampagne **metrisch**
(1,5 m je Feld) oder **imperial** (5 ft je Feld) – einstellbar unter Einstellungen › Kampagne › Anzeigen, unabhängig
von der Sprache.
Gespeichert wird immer in Fuß, ein Wechsel ändert also keine Daten.

## Sicherung, Import und Vorlagen

Unter **Einstellungen › Kampagne › Sicherung** (in der Kampagne über die Seitenleiste „Einstellungen“, auf der
Startseite über das „…“ der Kampagne):

- **Sicherung herunterladen** lädt die Kampagne als **eine ZIP-Datei** mit allen Inhalten und Dateien: Abenteuer,
  Sessions, Karten, Bilder, Handouts, Porträts und Token, Dokumente und die Szenen des Kartenbauers. Die Größe steht
  vorab daneben („ZIP, 180 KB · 6 Dateien“), den Fortschritt zeigt der Browser. Der Dateiname lautet
  „<Kampagnenname> JJJJ-MM-TT.zip“. Die Datei lässt sich auch mit normalen Programmen öffnen: `uploads/` enthält die
  Dateien, `campaign.json` die Daten, `scenes/` die Kartenbauer-Szenen und `manifest.json` Angaben zur Sicherung.
  Verkleinerte Vorschaubilder fehlen bewusst, der Server erzeugt sie bei Bedarf neu.
- **Kampagne importieren** (in den Einstellungen und auf der Startseite neben „Kampagne anlegen“): eine `.zip` oder
  eine ältere `.json`-Sicherung wählen. Ein Import legt **immer eine neue Kampagne** an und überschreibt nie etwas;
  gibt es den Namen schon, heißt die neue „Name (2)“. Beim Hochladen läuft ein Fortschrittsbalken, danach „Wird
  entpackt und geprüft …“, am Ende eine Meldung mit „Öffnen“. Alte JSON-Sicherungen bringen keine Dateien mit – die
  Meldung sagt, wie viele Bilder und Dokumente neu hochgeladen werden müssen. Dateien unbekannter Art (z.B. `.exe`,
  `.html`) werden übersprungen und genannt; die Einstellungen weisen schon vor dem Herunterladen darauf hin.
  Beschädigte oder manipulierte Sicherungen werden mit einer Meldung abgewiesen; `campaign.json` darf höchstens 64 MB
  groß sein und höchstens 2 Millionen Werte enthalten. Große Dateien prüft der Server im Hintergrund und bleibt
  währenddessen bedienbar.
- **Als Vorlage duplizieren …** öffnet einen Dialog mit Name (Vorschlag „<Name> (Vorlage)“) und dem Schalter **„Mit
  Spielstand“**:
  - *Ohne Spielstand:* Sessions gelten als ungespielt (ohne Live-Notizen, Spielnotizen der Szenen und Recap), Kampf
    und aufgedeckter Nebel sind zurückgesetzt, Spieltisch und Spieler-Display zeigen nichts, die Gruppe ist leer.
    Weitergeschobene Szenen gibt es nur einmal – in der Session, in die sie zuletzt geschoben wurden, mit der neuesten
    Planung und ohne Weiterschiebe-Markierung. Abenteuer, Sessions mit Szenen, Karten (mit Tokens, Türen, Licht),
    Kreaturen, Begegnungen, Lore, Handouts, Notizblock und alle Dateien kommen mit.
  - *Mit Spielstand:* eine vollständige Kopie („<Name> (Kopie)“).

Sichern, importieren und duplizieren dürfen alle Spielleitungen und Admins, Anzeigegeräte nie. Höchstens zwei Importe
bzw. Kopien laufen gleichzeitig.

**Kampagne löschen:** unter Einstellungen › Kampagne › Gefahrenzone oder im Menü „…“ der Kampagnenkarte auf der
Startseite. Zur Sicherheit tippt man den Namen der Kampagne ein; erst dann wird der rote Knopf „Löschen“ aktiv. Das
Löschen gilt für alle Geräte und lässt sich nicht rückgängig machen – vorher eine Sicherung herunterladen.

**Betrieb:** Die Umgebungsvariable `MAX_IMPORT_MB` begrenzt hochgeladene Sicherungen (ohne Angabe 4096 MB bzw.
`MAX_UPLOAD_MB`, falls das größer ist); entpackt darf eine Sicherung höchstens doppelt so groß sein. Hinter einem Reverse-Proxy muss dessen
Upload-Grenze ebenfalls passen (z.B. `client_max_body_size` bei nginx). Uploads dürfen bis zu zwei Stunden dauern.
Arbeitsdateien liegen kurz unter `DATA_DIR/tmp` und werden automatisch entfernt.

## KI-Dienste (optional)

Unter **Einstellungen › Dienste** (nur Admins) lassen sich Sprachmodell, Bildgenerator und BasaltNotes eintragen;
Spielleitungen sehen dort nur, was aktiv ist. Was dort nicht aktiv ist, erscheint nirgends in der Oberfläche. Eine
Kampagne, die gerade offen ist, nutzt geänderte Dienste nach dem Neuladen der Seite.

- **Sprachmodell** – jede OpenAI-kompatible Schnittstelle (`/v1/chat/completions`), z.B. ein Ollama-Proxy, Ollama
  selbst oder ein Cloud-Dienst. Adresse, Modell (per „Verbindung testen“ auswählbar) und optional ein Schlüssel.
  Ergibt einen Knopf **KI** an den Notizen von Sessions und Karten, an Lore-Einträgen und am Hintergrund von
  Kreaturen: ausformulieren, Vorlesetext, Ideen, Stichpunkte, NSC ausarbeiten oder eine eigene Anweisung. Der
  Vorschlag lässt sich vor dem Übernehmen bearbeiten, dann ersetzen oder anhängen.
- **Bildgenerator** – Anbieter wählbar: die eigene Bild-App (ComfyUI) über ihre API (`/api/v1/workflows`,
  `/api/v1/generate`, `/api/v1/jobs`) mit einem dort erzeugten Schlüssel (`ig_…`), oder ohne eigene KI ein **öffentlicher
  Dienst** mit OpenAI-kompatibler Schnittstelle (`/v1/images/generations`, für „Token aus Bild“ `/v1/images/edits`):
  Adresse (z.B. `https://api.openai.com`), Schlüssel und Modell eintragen. Dort kostet jedes Bild Geld, und die
  Beschreibungen gehen an diesen Dienst. Ergibt **KI-Bild** bei Kreaturen (Token/Porträt,
  auch „Token aus Bild“ aus dem vorhandenen Porträt) und **Bild mit KI erzeugen** bei den Handouts. Der passende
  Workflow ist vorgewählt (Token, Illustration). Karten entstehen nicht mehr über den Bildgenerator, sondern im
  Kartenbauer („Karte selbst bauen“, dort auch mit dem Sprachmodell).
  Erzeugt wird im Hintergrund; fertige Bilder landen als Datei in der Kampagne (mit Workflow und Prompt), auch wenn
  der Dialog vorher geschlossen wird.

**Zufallsbegegnung** (Kreaturen bzw. Kreaturen & Begegnungen → „Zufallsbegegnung“, beim Spielen Stegreif ›
„Zufallsbegegnung (KI)“; braucht das Sprachmodell – ohne KI gibt es Stegreif › „Zufallsbegegnung (würfeln)“): Ort,
Art (Kampf, NSCs, Hindernis) und Schwierigkeit wählen – die KI entwirft Szene, Vorlesetext, Gegner aus dem SRD (bevorzugt aus der eigenen Kartei), NSCs,
Taktik, Wendung und Beute. Die Gegner passen immer zur Gruppe: Herausforderungsgrade werden aus Stufe und Größe der
Gruppe vorgegeben, danach wird die Anzahl nach den Regeln des Spielleiterhandbuchs auf die gewählte Schwierigkeit
gebracht (bei Bedarf mit verwandten Gegnern, z.B. Hobgoblin zu Goblins; lieber etwas leichter als zu schwer). Mit
Bildgenerator entsteht dazu im Hintergrund ein Szenenbild; es hängt an der Begegnung und an der aktiven Session.

Adressen und Schlüssel liegen in `data/ai.json` auf dem Server; die Oberfläche bekommt die Schlüssel nie zu sehen.
Ein gespeicherter Schlüssel gehört zu seiner Adresse: Wer die Adresse eines Dienstes ändert, muss den Schlüssel neu
eingeben (sonst wird er verworfen). Auch „Verbindung testen“ schickt den gespeicherten Schlüssel nur an die gespeicherte
Adresse. So lässt sich ein Schlüssel nicht an einen fremden Server umleiten.

## Gruppe und BasaltNotes

Unter **Gruppe** (Vorbereitung) stehen die Spielercharaktere der Kampagne: Name, Spieler:in, Volk, Klasse, Stufe, TP,
RK, passive Wahrnehmung, Porträt (hochladen, aus den Handouts oder per KI) und Hintergrund. Stufe und Anzahl gelten für
die Schwierigkeit von Begegnungen und Zufallsbegegnungen, TP und RK für den Kampf.

**Gruppe heute (Abwesende):** Fehlt jemand an einem Abend (krank o. ä.), nimmt man ihn nicht aus der Gruppe, sondern
meldet ihn nur für diese Session ab – über den Knopf **„Gruppe heute 4/5“** in der Szenenleiste beim Spielen, im Kopf
der Session-Vorbereitung, bei „Bereit?“ und in der Nachbereitung (ein Haken je Spieler, „Alle dabei“ setzt zurück).
Wer fehlt, zählt für die Schwierigkeit von Begegnungen, Zufallsbegegnungen und KI-Vorschläge nicht, kommt beim
Kampfstart nicht in die Initiative, und seine Figur (Token mit seinem Namen bzw. seinem Token-Bild) ist auf Spieltisch
und Spieler-Display ausgeblendet – samt Licht, das an ihr hängt; in der Karte der Spielleitung steht sie blass da.
Erfahrungspunkte: Gesamt-EP ÷ Anwesende, und diesen Anteil bekommen **alle**, auch die Fehlenden, damit die Gruppe
auf einer Stufe bleibt. Die Abmeldung gehört zur Session (`absentIds`); die nächste Session beginnt wieder mit allen.

**BasaltNotes** (optional, unter Einstellungen › Dienste: Adresse, API-Token mit Leserecht, Vault): Charaktere lassen
sich aus der Basalt-Kampagne übernehmen oder einzeln verknüpfen. Der Hintergrund wird dann aus der Charakter-Notiz
angezeigt (Links öffnen BasaltNotes, bearbeitet wird dort), Bilder der Notiz lassen sich als Porträt übernehmen. Vault
und Basalt-Kampagne wählt jede Kampagne unter Einstellungen › Kampagne › BasaltNotes (ohne Auswahl der Standard-Vault
aus den Diensten bzw. die gleichnamige Kampagne); verknüpfte Charaktere merken sich ihren Vault. Der Standard-Vault darf
leer bleiben – dann wählt jede Kampagne ihren Vault selbst, und eine Kampagne ohne Auswahl weist darauf hin. Trägt kein
Charakter des Vaults die gewählte Kampagne (z. B. ein Vault je Gruppe mit hochgeladenen Charakterbögen ohne
Kampagnen-Zuordnung), bietet die Auswahl die Charaktere des Vaults ohne Kampagne an. Hochgeladene Bögen erscheinen
ohne Dateizusatz („Mira_Charakterbogen_komplett“ → „Mira“); der Link zur Originaldatei öffnet sie über den Server.
Charakter-Steckbriefe von BasaltNotes (ab 0.33, Vorlage mit Abschnitten wie „Kampfwerte“) liefern zusätzlich
**Rüstungsklasse, Trefferpunkte (Maximum) und passive Wahrnehmung** – beim Übernehmen aus BasaltNotes und über
„Angaben übernehmen“; Werte, die nicht eindeutig im Steckbrief stehen, bleiben leer. Hintergrund, Gesinnung und Status
des Steckbriefs stehen über dem Text der Notiz. Das Token liegt in `data/basalt.json` und erreicht
die Oberfläche nie; Bilder laufen über den Server. Wie bei den KI-Diensten gilt das Token nur für die gespeicherte
Adresse: Nach einer Adressänderung muss es neu eingegeben werden.

### Regeln (Regelwerk aus BasaltNotes)

Liegen die Spielregeln (Zauber, Zustände, Regelkapitel …) als eigener Vault in BasaltNotes, trägt man ihn unter
**Einstellungen › Dienste › BasaltNotes › Regelwerk-Vault** ein. Dann gibt es einen Tab **Regeln** – als Seite auf der Kampagnen-Ebene
und als Panel beim Spielen:

- **Suchen:** Volltextsuche im Regelwerk mit Treffer-Ausschnitten. Ein Treffer öffnet den Regeltext direkt im Tab;
  Verweise auf andere Regeln bleiben im Tab, ↗ öffnet die Notiz in BasaltNotes.
- **KI fragen:** nur wenn in BasaltNotes unter *Einstellungen → Funktionen* der KI-Chat an ist. Man stellt eine Frage
  („Wie funktioniert der Zauber Feuerwand und wie wende ich ihn an?“), BasaltNotes sucht die passenden Einträge heraus
  und das Sprachmodell erklärt sie. Unter jeder Antwort stehen die Quellen zum Nachlesen; Rückfragen beziehen sich auf
  das vorige Thema, **Neu** beginnt ein neues Gespräch.

Ohne Regelwerk-Vault erscheint der Tab nicht. Das Token braucht nur Leserecht auf diesen Vault.

**Regelseite für Spieler:** Spieler öffnen auf dem Handy die Adresse `…/regeln` und geben einen vierstelligen Code ein.
Danach können sie im Regelwerk suchen, Regeln lesen und der KI Regelfragen stellen – sonst nichts in der App.
Eingeschaltet wird die Regelseite unter Einstellungen › System › Regelseite für Spieler (Schalter „Regelseite
freigegeben“); dort stehen auch QR-Code, Adresse, **Neuer Code** und der Wechsel des Codes (täglich um 5 Uhr,
wöchentlich montags um 5 Uhr oder nur von Hand). Solange sie an ist, zeigt die Kopfzeile den Code („Regeln: 1234“); ein
Klick darauf öffnet dieselbe Verwaltung. Mit Konten stellen nur Admins den Schalter und den Wechsel um; Code, QR-Code
und „Neuer Code“ hat jede Spielleitung. Mit jedem neuen Code müssen alle den Code neu eingeben – wer nicht mehr am Tisch sitzt,
kommt so nicht dauerhaft hinein. Falsche Codes werden wie Passwörter gebremst, und jeder Gast kann höchstens 20 Fragen
in 10 Minuten stellen. Wer als Spielleitung angemeldet ist, braucht auf der Seite keinen Code. Die Uhrzeit des
Wechsels richtet sich nach der Zeitzone des Servers (`TZ`).

## Kiosk-Gerät für den Spieltisch (Raspberry Pi)

Unter [`kiosk/`](../kiosk/README.md) liegt ein schreibgeschütztes Raspberry-Pi-Image (z.B. Pi Zero 2 W), das direkt den
Spieltisch startet. Kampagne und Anzeigeart, Monitor, Darstellung, WLAN und Server-Adresse werden unter
**Einstellungen › Anzeigen & Geräte › Geräte** eingestellt (siehe „Geräte“). Was ein Kiosk zeigt, „Diese Kampagne“,
Neu laden und die Neustarts gibt es auch kurz auf der Seite **Anzeigen**, „Neu laden“ zusätzlich im Schnellmenü
„Anzeigen“ (mit Konten: Bedienen jede Spielleitung, die Einrichtung des Geräts nur Admins). Die Kiosk-Software ist
englisch mit deutscher Übersetzung: Die Einrichtungsseite am Handy (Hotspot) folgt der Sprache des Handys, Startseite
und Einrichtungsanleitung am Fernseher der Sprache des Geräts; ohne Deutsch gilt Englisch. Dafür ist das Kiosk-Image
dieser Version nötig, ebenso für signierte Updates (siehe unten).

**Kiosk-Updates** (Buildroot-Images mit zwei Systemplätzen) lädt ein Admin unter **Einstellungen › Anzeigen & Geräte ›
Kiosk-Updates** hoch und installiert sie am Gerät; Spielleitungen sehen Paketliste und „Update verfügbar“. Bis zu drei
Pakete bleiben liegen. Ein älteres Paket lässt sich jederzeit hochladen, z.B. als Rückweg, wenn ein neues fehlerhaft
läuft; es bleibt erhalten, aufgeräumt wird das älteste der übrigen. Der Server lehnt Pakete ab, die auch das Gerät
ablehnen würde (fremdes Gerät, doppelte Einträge, `manifest.json` nicht am Anfang, fehlende oder unvollständige
Systemteile).

**Signierte Updates:** Wird das Kiosk-Image mit einem Update-Schlüssel gebaut (siehe
[Kiosk-README](../kiosk/README.md#updates-über-das-netz-buildroot)), installiert das Gerät nur noch Pakete, die mit
diesem Schlüssel signiert sind. Ein untergeschobenes oder verändertes Paket lehnt es ab, bevor es etwas auf die Karte
schreibt, und die Gerätekarte nennt den Grund (z.B. „Update fehlgeschlagen: Update-Paket ist nicht signiert – dieses
Gerät installiert nur signierte Updates“). Ältere Images ohne Schlüssel nehmen weiter auch unsignierte Pakete; ein
Update auf ein signiert gebautes Image bringt den Schlüssel mit, danach gilt die Prüfung. Jedes Paket trägt in der
Liste ein Kennzeichen: „✓ signiert“ (vom Server geprüft), „signiert“, „nicht signiert“ oder „Signatur ungültig“. Ein
Gerät bekommt nur Updates angeboten, die es auch installiert; steht ein neueres Paket deshalb nicht zur Wahl, sagt die
Gerätekarte „Update X wird nicht angeboten: …“ mit dem Grund.

Optional nimmt der Server mit **`KIOSK_UPDATE_PUBKEY`** nur gültig signierte Pakete an: den öffentlichen Schlüssel als
Zeile aus der `.pub`-Datei (Base64), als PEM-Text oder als Pfad zur `.pub`-Datei. Früher hochgeladene unsignierte Pakete
gelten dann als nicht bestätigt und werden keinem Gerät mehr angeboten, auch alten Geräten ohne Schlüssel nicht. Ist
der Wert ungültig, nimmt der Server gar keine Pakete an und meldet das beim Start im Protokoll.

## Start ohne Docker

```bash
npm install
npm start
```

Umgebungsvariablen (gelten auch für Docker):

| Variable | Standard | Zweck |
| --- | --- | --- |
| `PORT` | `3000` | Port des Servers |
| `DATA_DIR` | `./data` | Datenordner |
| `MAX_UPLOAD_MB` | `200` | größter Upload |
| `MAX_IMPORT_MB` | `4096` (bzw. `MAX_UPLOAD_MB`, falls größer) | größte Sicherung beim Import, siehe „Sicherung, Import und Vorlagen“ |
| `SETUP_CODE` | zufällig, steht im Protokoll | fester Einrichtungscode fürs erste Konto |
| `TRUST_PROXY` | `loopback` | Adresse(n) des Reverse-Proxys, siehe „Anmeldung und Zugriff aus dem Internet“ |
| `PUBLIC_URL` | – | öffentliche Adresse für QR-Codes hinter einem Reverse-Proxy; ihr Hostname gilt auch ohne Konto |
| `ALLOWED_HOSTS` | – | weitere Hostnamen ohne Konto (Komma-Liste, `*.domain`, `*` = alle) |
| `KIOSK_UPDATE_PUBKEY` | – | öffentlicher Update-Schlüssel: nur damit signierte Kiosk-Updates annehmen (Zeile aus der `.pub`-Datei, PEM-Text oder Pfad) |
| `DEMO_CAMPAIGN` | `1` | Beispielkampagne beim ersten Start mit leerem Datenordner (`en` = englisch, `0` = keine) |
| `TZ` | Zeitzone des Systems | Zeitzone, z. B. `Europe/Berlin` – bestimmt die Uhrzeit, zu der der Code der Regelseite wechselt |

Hinter einem Reverse-Proxy `TRUST_PROXY` setzen; ohne Konto unter einem eigenen Domainnamen `ALLOWED_HOSTS` (oder
`PUBLIC_URL`). Die aktuellen Werte (ohne Geheimnisse) sieht ein Admin unter Einstellungen › System › Version und
Serverwerte.

## Geräte einrichten

| Gerät / Seite | Adresse |
| --- | --- |
| Spielleitung inkl. Vorbereitung (Laptop/Tablet) | `/dm.html?c=<kampagne>` |
| Reine DM-Anzeige (nur Panel, z.B. zweites Tablet) | `/dm.html?c=<kampagne>&layout=panel` – stellt die Aufteilung dieses Geräts für alle Kampagnen um |
| Spieltisch (liegender Fernseher) | `/table.html?c=<kampagne>` – optional `&name=Tisch` als Beschriftung |
| Spieler-Display | `/player.html?c=<kampagne>` |
| Spieltisch und Spieler-Display, die der Spielleitung folgen | „Folgt mir“-Links auf der Seite Anzeigen, im Schnellmenü „Anzeigen“ bzw. unter Zahnrad › Mein Konto |
| Einstellungen | `/settings.html#overview`; Bereiche `#device` (Darstellung als Anzeige: `#device/display`), `#account`, `#campaign/<kampagne>`, `#displays` (Geräteliste: `#displays/devices`), `#services`, `#system` |
| Spieltisch-Maße | `/settings.html#displays/table` (auch `/settings.html` ohne Bereich) – Testmuster unter `/table.html?calibrate=1` |
| Regelseite für Spieler | `/regeln` |

Spieltisch und Spieler-Display verstehen zusätzlich die Expertenwerte `?perf=low|high`, `?anim=lean`,
`?maxfps=<Zahl>` (0 = ohne Grenze) und `?scale=<Faktor>` (z. B. `0.75`); sie gehen allen Einstellungen vor (siehe
„Darstellung je Gerät“).

**Alte Adressen** führen weiter: `/ai.html` zu Einstellungen › Dienste; `/users.html` zu Benutzer & Rollen (Admins),
Mein Konto (Spielleitung) bzw. Anmeldung (ohne Konten); `dm.html#campaign` öffnet die Einstellungen der Kampagne als
Blatt; `dm.html#material/<session>` öffnet den Ablauf der Session beim Material; `#displays/kiosks` führt zur
Geräteliste.

Jeder verbundene Spieltisch meldet seinen tatsächlich sichtbaren Ausschnitt; die DM-Ansicht zeigt dafür je einen
beschrifteten Rahmen, z. B. „Spieltisch · 47 × 26 Felder“ (mehrere Tische: „Spieltisch 2 · …“, mit Beschriftung
`&name=`: „Spieltisch: <Name> · …“; am Handy kurz am unteren Rand des Rahmens). Steht am Rahmen „berechnet“, ist kein
Spieltisch verbunden. Verschoben und vergrößert wird der Ausschnitt mit dem Werkzeug „Tischausschnitt“.

**Für Technik und Skripte:** Die Darstellung eines Kiosks liegt in `kiosks.json` (`render`), die einer freigegebenen
Anzeige samt eigener Monitordaten in `auth.json` (`devices[].render`, `devices[].monitor`), die dieses Browsers im
localStorage-Schlüssel `display:render`, der Zustand „Anzeigen festhalten“ in `follow.json`. Schnittstellen:
`GET /api/devices/me` (eigene Einrichtung einer gekoppelten Anzeige), `PUT /api/devices/<id>/setup` mit `{ render,
monitor }` und `render` an `PUT /api/kiosks/<id>` (nur Admins), `POST /api/devices/<id>/reload` (alle Spielleitungen),
`POST /api/follow/hold` mit `{ held, campaignId? }` (angemeldete Personen bzw. offener Betrieb; Anzeigen nie). Zum
Nachsehen setzen Spieltisch und Spieler-Display die Attribute `data-perf` und `data-anim` am `<body>`.

Die Links stehen auch auf der Startseite bei jeder Kampagne. Auf den Anzeigen einmal „Vollbild“ wählen
(Schaltfläche erscheint bei Mausbewegung).

### Spieltisch-Maße einstellen

Die Spieltisch-Maße sind der Standard für alle Tische und Anzeigen ohne eigene Monitordaten. Dasselbe Formular –
Bildschirm (Auflösung, Bildformat, Drehung), physische Größe (Diagonale oder Breite/Höhe der Bildfläche), Raster,
Zusammenfassung und „Feinkorrektur durch Nachmessen“ – dient auch für die eigenen Monitordaten eines Geräts (siehe
„Geräte“; beim Kiosk zusätzlich die HDMI-Ausgabe).

1. Unter **Einstellungen › Anzeigen & Geräte › Spieltisch-Maße** Auflösung, Bildformat und Diagonale (oder
   Breite/Höhe der Bildfläche) eintragen.
2. Mit „Testmuster auf dem Spieltisch öffnen“ das Testmuster auf dem Spieltisch zeigen und die 10-Felder-Linie
   nachmessen (Soll: 25,4 cm). Für einen Kiosk mit eigenen Monitordaten schaltet „Testmuster zeigen“ in der
   Geräteliste genau dieses Gerät um.
3. Unter „Feinkorrektur durch Nachmessen“ den gemessenen Wert eintragen, „Korrektur übernehmen“ und speichern – der
   Korrekturfaktor gilt sofort.

Unsinnige Werte (auch Text, leere Felder oder eine falsche Drehung) werden beim Speichern abgewiesen: Das Feld wird rot
markiert und angesprungen, die Meldung steht direkt darunter in der Sprache der Ansicht, z.B. „Diagonale: bitte 5 bis
300 Zoll angeben.“ Mit Konten ändern nur Admins die Spieltisch-Maße; Spielleitungen sehen die Werte in gesperrten
Feldern (der Sperrhinweis steht oben im Bereich Anzeigen & Geräte).

### Tastenkürzel in der Kartenansicht

`V` Auswahl · `T` Tischausschnitt · `F` Nebel aufdecken · `H` Nebel verdecken · `K` Token · `L` Licht · `A` Zauberradius ·
`D` Zeichnen · `E` Radierer · `M` Messen · `P` Ping · `R` Reise (nur Reisekarten) · `Entf` Auswahl löschen (beim
Reisen: letzter Wegpunkt; bei Tokens mit Rückfrage) · `Esc` Abbrechen · `Strg+K` bzw. `⌘K` Suchen (auf allen Seiten mit
Kopfzeile; überdeckt dort das Kürzel des Browsers)

Ist ein Dialog, ein Menü oder das Einstellungen- bzw. Karteneinstellungen-Blatt offen, gehen die Tasten dorthin und nicht
an die Karte.

## Entwicklung

```bash
npm run dev   # Server mit automatischem Neustart
npm test      # Unit-Tests
```

Aufbau: `server/` (Express, Socket.IO, JSON-Persistenz je Kampagne), `shared/` (Zustandsoperationen und
Kalibrierung, von Server und Browser genutzt), `public/` (Oberfläche ohne Build-Schritt).

## Bildnachweis

Die Porträts unter `public/portraits/orchidrabbit/` stammen aus „Fantasy Character Portraits vol.1“ von
**orchidrabbit (remy ripple)**, <https://orchidrabbit.itch.io/portraitsvol1>, lizenziert unter
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die Bilder sind unverändert (nur umbenannt).
