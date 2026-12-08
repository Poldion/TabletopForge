# Tabletop Forge – Handbuch

🇬🇧 [English](manual.md) · 🇩🇪 Deutsch

Selbst gehostete Web-Anwendung für Dungeon Master: Kampagnen vorbereiten, Sessions leiten und
einen digitalen Spieltisch (liegender TV) sowie ein Spieler-Display aus einem Browser heraus steuern.

## Funktionen

- **Übersichtliche Oberfläche:** zwei Modi, oben umschaltbar – **Vorbereiten** und **Spielen** (Karte mit Kartenleiste, daneben Szene · Kampf · Kreaturen · Notizen · Lore). In der Kopfzeile siehst du jederzeit, was auf Spieltisch und Spieler-Display läuft. Auf dem Handy: Navigation unten, Listen und Details nacheinander.
- **Mehrere Kampagnen**, strikt getrennt gespeichert, gegliedert in Abenteuer und Sessions
- **Ebenen statt einer langen Leiste:** Die Vorbereitung ist gegliedert in **Kampagne › Abenteuer › Session**. Oben
  zeigt eine Pfadleiste, wo du bist (Abenteuer und Session dort direkt wechselbar), die Seitenleiste nur die Seiten der
  aktuellen Ebene, mit „‹ zurück“ zur Ebene darüber.
  - **Kampagne:** Übersicht (erste Schritte, aktive Session, Abenteuer mit Fortschritt, Gruppe), Abenteuer, Gruppe, Welt
    (alle Lore), Bestiarium (alle Kreaturen), Mediathek (alle Karten, Bilder und Dokumente, nach Tag/Woche/Monat
    gruppiert, Filter nach Art und Abenteuer), Bildschirme, Einstellungen.
  - **Abenteuer:** Übersicht (worum es geht, Sessions als Zeitleiste, Inhalte), Karten, Handouts, Lore, NSCs & Encounter –
    jeweils nur, was zum Abenteuer gehört. Neues (auch Uploads, KI- und Basalt-Bilder) landet automatisch darin; ein
    Element kann zu mehreren Abenteuern gehören („Abenteuer:“-Knöpfe, „+ Aus der Kampagne hinzufügen“).
  - **Session:** **Ablauf** als Folge von Szenen (Vorlesetext, Notizen für dich, Karte, Handouts, Begegnung, NSCs, Lore;
    sortierbar, „erledigt“ abhakbar; mit KI vorschlagen lassen), **Material** (Notizen und Schnellauswahl) und **Bereit?**
    (prüft Szenen, Gruppe, Raster der Karten, Schwierigkeit der Begegnungen, verbundene Bildschirme) mit „Session
    starten“. Nicht fertig geworden? **„Offene Szenen weiterschieben“** setzt sie an den Anfang der nächsten Session
    (legt sie bei Bedarf an) und markiert die aktuelle als gespielt. Beim Spielen gilt das Abenteuer der aktiven Session.
- **Spielen nach Drehbuch:** Über der Karte die **Szenenleiste** der aktiven Session; das Panel **Ablauf** zeigt die
  aktuelle Szene mit allem, was du brauchst: „Szene beginnen“ (Karte auf den Tisch), Vorlesetext aufs Spieler-Display,
  Begegnung „verdeckt setzen & Kampf“, Handouts, NSCs und Lore mit einem Tipp, Stichworte „Was ist passiert?“ und
  „Erledigt & weiter“. **Stegreif** (in der Leiste und im Panel), wenn die Spieler vom Weg abweichen: Stegreif-Szene
  hinter der aktuellen, Spontan-NSC (KI oder gewürfelt), Zufallsbegegnung, **Schnellsuche** (Strg+K) über Karten,
  Handouts, Lore, Kreaturen und Begegnungen des Abenteuers bzw. der Kampagne – mit „Zur Szene“. **Beenden** schiebt
  offene Szenen auf Wunsch weiter und öffnet die **Nachbereitung**: Szenen mit Stichworten, Notizen aus dem Spiel,
  Erfahrungspunkte der erledigten Begegnungen, Recap „Was bisher geschah“ per KI (den Spielern zeigen oder als
  Session-Notiz an BasaltNotes schicken – braucht ein Token mit Recht „Eingang“), nächste Session vorbereiten.
- **KI-Erstellung:** NSCs, Monster und Charaktere der Gruppe aus einem Satz („mürrische Zwergenschmiedin, HG 2“) – mit
  regelkonformem Statblock bzw. Werten (TP, RK, passive Wahrnehmung), Hintergrund und auf Wunsch **Porträt und rundem
  Token** (Token liegt getrennt als Token-Bild der Kreatur). Auch beim Spielen im Kreaturen-Tab für Spontan-NSCs.
- **Porträts und Tokens** stehen groß im Bogen der Kreatur bzw. des Charakters (Spielern zeigen, optional „In Handouts“).
  Bei den Handouts erscheinen sie nur, wenn du das so wählst; in der Mediathek sind sie als „Porträt“/„Token“ gekennzeichnet.
  Ältere Kampagnen werden beim Update einmal Abenteuern zugeordnet (eins: alles dorthin; mehrere: was die Sessions
  verknüpft haben).
- **Vorbereitung (Prep-Mode):** Karten, Handouts und Lore einer Session als Schnellauswahl bündeln
- **Karten:** Kampf-, Orts- und Reise-/Weltkarten, Raster über Spalten/Zeilen oder per Rechteck ausrichten
- **Kartenbauer** (Karten → „Karte selbst bauen“): Karten im gezeichneten Stil selbst zusammenstellen, ohne Bilddatei.
  - **Vorlagen:** Eine neue Karte beginnt leer, mit einer Vorlage oder mit „Karte erzeugen“ (siehe unten). Die
    Vorlagen stammen aus den Generatoren: Landgasthof an der Straße, Hafenkneipe, Marktplatz, Burg auf dem Hügel,
    Zauberturm, Entergefecht, Kulttempel in der Tiefe, Katakombe, Höhle mit Goblinlager, Tempelruine am Waldrand,
    Lager im Wald, Dorf am Fluss, Stadt am Fluss, Burgstadt auf dem Sporn, Reich an der Küste und Regarion (bemalte Reisekarte). Burg, Turm und die beiden Reisekarten
    entstehen beim Laden aus ihrem Generator, damit Raum- und Ortsnamen der Sprache der Oberfläche folgen. Die Vorlage ist nur der Anfang; alles lässt sich danach ändern. Im Auswahl-Werkzeug sichert
    „Szene sichern“ die Karte als Datei, „Szene laden“ holt sie zurück – auch in eine andere Kampagne.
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
    Schiff & Hafen, mit **Suchfeld** und der Reihe „Zuletzt benutzt“): anklicken, platzieren, mit R drehen, mit F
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
      darüber (siehe „Sechseckraster und Reisen“).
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
    Schlafkammer, Lager, Schmiede, Bibliothek, Kapelle, Wachstube, Gruft oder Kerkerzelle. Passende Möbel stehen dann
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
    auf Wunsch auch zufällig gespiegelt – so wirken Tische, Kisten und Fässer nicht wie aufgereiht.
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
  - **Mit KI bauen** (nur mit eingerichtetem Sprachmodell unter „KI-Dienste“): „Mit KI einrichten …“ am Raum nimmt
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
    Kartenbauer weiterbearbeiten („Im Kartenbauer bearbeiten“ bei der Karte). Rückgängig mit Strg+Z.
  - **Dächer:** Gegenstände wie die Dächer geschlossener Häuser sperren im Spiel Licht und Sicht wie eine Mauer. Auf
    einer Dachebene (Obergeschoss) sind dieselben Dächer begehbar.
  - **Wände halten Licht auf:** Bei gebauten Karten endet das Licht an den Wänden und fällt durch Türen und Fenster.
    Kamin, Lagerfeuer, Feuerschale, Laterne, Wandfackel, Kerzen, Straßenlaterne und andere leuchtende Dinge werden zu
    Lichtquellen der Karte (einschalten unter Karte → „Dynamische Beleuchtung“); eigene Lichter bleiben beim erneuten
    Übernehmen erhalten. Dungeon und Höhle starten gleich mit eingeschalteter Beleuchtung.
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
    auf“ in der Leiste des Raum-Werkzeugs; dort lässt sich auch zwischen Aufdecken und Verdecken umschalten).
  - **Lichtstimmungen:** Unter „Nebel, Licht & Raster“ schalten Knöpfe zwischen Tag, Dämmerung, Nacht und „Unter der
    Erde“. „Nur innen dunkel“ lässt es draußen hell und verdunkelt nur Räume und Höhlen – etwa für den Keller unter
    der Taverne oder den Höhleneingang am Tag. Durch Fenster, die ins Freie gehen, fällt dann Tageslicht in den Raum
    und streut dort: Der ganze Raum wird heller, am Fenster am meisten.
    Welche Bereiche als draußen gelten, lässt sich nachbessern: Im Raum-Werkzeug „Hof“ wählen und den Bereich
    anklicken (Innenhof, Garten) – nützlich vor allem bei eingelesenen Karten.
  - **Belebte Karte:** Auf starken Anzeigen (Darstellung „Flüssig“ unter Bildschirme, z. B. Orange Pi Zero 2W oder ein
    PC) biegen sich die Bäume im Wind – die Böen laufen als Welle über die Karte –, auf dem Wasser laufen Wellen ans
    Ufer und glitzert es, Wolkenschatten ziehen über die Karte und ab und zu fliegt ein Vogel vorbei. Schwache Geräte
    (Pi Zero 2 W) zeigen dieselbe Karte unbewegt. Je Karte abschaltbar („Belebt“ im Kartenbauer). Zu sehen ist die
    Bewegung auf Spieltisch und Spieler-Display, nicht in der Ansicht der Spielleitung.
    Kiosk-Geräte (Einplatinenrechner) bekommen eine schlanke Fassung: weniger wiegende Kronen, keine Wolkenschatten,
    Fackeln ohne flackernden Schein – dafür läuft die Karte dort um ein Mehrfaches flüssiger. Den größten Einfluss
    auf die Bildrate hat die Auflösung des Kiosk: Auf dem Orange Pi Zero 2W schafft die Tischansicht mit Figuren und
    Nebel etwa 27 Bilder pro Sekunde in 1080p, 38 in 1600 × 900 und 57 in 720p (Bildschirm-Modus in der
    Kiosk-Verwaltung; wirksam ab dem Kiosk-Image mit dieser Version).
    Auf dem Orange Pi zeigt der Kiosk höchstens 30 Bilder pro Sekunde (Kiosk-Geräte → Einstellungen → Bildrate, auf
    60 umstellbar): Das halbiert die Arbeit des Grafikchips, und das Gerät bleibt einige Grad kühler.
    Wird ein Kiosk-Gerät zu heiß (ab 87 °C), pausiert die Belebung von selbst, bis es abgekühlt ist – die Karte
    steht dann still, alles andere läuft weiter. Die Kiosk-Verwaltung zeigt die Temperatur und den Hitzeschutz an.
- **Karten mit Wänden einlesen:** Dateien im Universal-VTT-Format (`.dd2vtt`, `.uvtt`, `.df2vtt`), wie sie viele
  Kartenzeichner und Kartenpakete mitbringen, lassen sich bei „Neue Karte“ wie ein Bild hochladen. Das Kartenbild wird
  herausgelöst; Raster, Wände, Türen und Lichtquellen kommen mit. Türen öffnet und schließt die Spielleitung per
  Klick, das Raum-Werkzeug deckt eingeschlossene Räume auf.
- **Sechseckraster und Reisen:** Unter „Raster“ lässt sich statt Quadraten ein **Sechseckraster** wählen (flache
  Seite oder Spitze oben, Feldgröße, Versatz, Farbe), auf Reisekarten in Meilen je Feld. Figuren rasten auf die
  Feldmitte ein. Das Lineal misst auf Reisekarten die Luftlinie in Meilen und km mit der Reisezeit im normalen
  Tempo, die Zahl der Felder steht ungefähr dabei. Eine im Kartenbauer erzeugte Reisekarte bringt Raster, Gelände
  und Orte beim Übernehmen selbst mit.
  - **Reise** (Werkzeug, Taste R, nur auf Karten mit Meilen-Raster): Wegpunkte setzen, Tempo wählen (schnell 30,
    normal 24, langsam 18 Meilen am Tag) und die Regeln von 2014 oder 2024. Mit „Straßen folgen“ nimmt jede Etappe
    den schnellsten Weg über das Gelände – entlang der Straßen, über Brücken und Furten; Wald, Hügel, Gebirge, Sumpf
    und Schnee verlangsamen. Rechts erscheinen Strecke, Tage und Gelände je Etappe, auf der Karte markieren Kreise
    das Ende jedes Reisetags. Auf Wunsch sehen Tisch und Spieler die Route.
  - **Orte:** Ein Klick auf eine Siedlung der Reisekarte bietet „Stadtkarte erzeugen“: Der Siedlungsgenerator baut
    die Stadt mit den Eckdaten des Orts (Größe, Lage, Burg, Straßen, Wohlstand). Danach führt „Stadtkarte öffnen“
    hin und „‹ Region …“ zurück. Jeder Ort lässt sich auch von Hand mit einer Karte verknüpfen.
- **Nebel des Krieges:** pinselbasiert oder rechteckig, dauerhaft gespeichert über Sessions hinweg
- **Spieltisch-Kalibrierung:** Auflösung, Bildformat, Diagonale oder physische Maße – ein Rasterfeld ist auf dem TV immer exakt 1″ × 1″
- **Encounter:** Gegner/NSCs vorab verdeckt platzieren und mit einem Tipp aufdecken
- **Licht:** statische und flackernde Lichtquellen, Fackeln an Tokens, Umgebungslicht
- **Zauber:** Kreis/Sphäre, Kegel, Würfel, Linie. Standard ist ein *Effekt*: er leuchtet auf Tisch, Spieler-Display und
  DM-Ansicht kurz in der gewählten Farbe auf (Feuerball-Welle, aufgefächerter Kegel, auflodernder Würfel; Linie als
  Geschoss oder Strahl) – sechs Farben oder eine eigene. *Bereich markieren* lässt ihn wie bisher mit Hervorhebung der
  betroffenen Felder auf der Karte stehen (z.B. Feuerwand); „Effekt abspielen“ lässt ihn erneut aufleuchten.
- **NPC- & Monster-Kartei:** Kreaturen mit vollständigem 5e-Statblock, Hintergrund und Porträt. Import per Copy & Paste eines Statblocks (z.B. aus D&D Beyond, deutsch oder englisch) oder per Suche in frei lizenzierten 5e-Daten (SRD über open5e.com). Beim Spielen direkt als Token setzen oder in die Initiative nehmen (W20 + GE automatisch).
- **NSC-Generator:** würfelt Name (passend zum Volk), Beruf, Aussehen, Persönlichkeit, Eigenheit, Stimme, Ideal, Bindung, Makel, Motivation und Geheimnis – einzeln neu würfelbar, mit passenden SRD-Spielwerten. Im Spiel als „Spontan-NSC“ auf Knopfdruck.
- **Monster-Datenbank:** Suche auch mit deutschen Namen („Eulenbär“, „roter Drache“), Filter nach Typ und Herausforderungsgrad, Vorschau des Statblocks vor dem Übernehmen.
- **Kreaturen-Bilder:** Beim Import aus der Monster-Datenbank wird das Bild mit übernommen, sofern Open5e eins hat
  (alle Monster aus „Tome of Beasts 2023“, im SRD nur wenige). Für NSCs und Monster gibt es eine **Porträt-Bibliothek**
  (70 Bilder, nach Volk und Geschlecht sortiert) – der NSC-Generator schlägt passende Bilder daraus vor, dazu
  selbst gezeichnete Porträts; in der Kartei über „Porträt wählen“.
- **Encounter-Planer** (Kreaturen → Encounter): Gegner aus der Kartei zusammenstellen, Gruppe mit Stufen
  hinterlegen; die Schwierigkeit (trivial bis tödlich) wird nach dem Spielleiterhandbuch berechnet (EP × Multiplikator
  für die Gegneranzahl, angepasst an die Gruppengröße, gegen die EP-Schwellen der Gruppe), dazu die EP-Belohnung.
  Ein Klick setzt die Gegner verdeckt auf die Tischkarte und nimmt sie samt Gruppe in den Kampf.
- **Kampf-Manager** (5e-Regeln, SRD): Initiative würfeln, Züge mit automatischen Effekten zu Zugbeginn/-ende
  (Zustände mit Dauer und Rettungswurf, Reaktion, legendäre Aktionen, Aufladung 5–6, Regeneration),
  Schaden mit Resistenz/Anfälligkeit/Immunität und temporären TP, Konzentrationswürfe, 0 TP mit
  Todesrettungswürfen und Massivschaden, Angriffe und Schaden direkt aus dem Statblock würfeln und auf ein Ziel
  anwenden (mit Treffer-Prüfung gegen die RK), Kampfprotokoll. Auf der Karte TP-Balken über dem Token und
  Zustandsmarken; Spieler sehen wahlweise nichts, nur ein „Blutend“-Symbol (ab 25 % bzw. 50 %) oder den Balken.
- **Pausenbildschirm:** Verdunkelt die Spielleitung den Tisch, erscheint dort „Kurze Pause“ mit wechselnden Sprüchen
  („Bitte warten – der DM räumt gerade ein paar Sachen um.“) oder einer eigenen Nachricht (Bildschirme → Spieltisch).
  Zum Auftritt fällt ein Würfel auf die Karte, eine Druckwelle färbt den Tisch schwarz; zum Ende taucht er in den Tisch
  ab und eine Welle legt die Karte wieder frei.
- **Darstellung des Tischs:** *Flüssig* (60 Bilder/s, der Nebel folgt beim Aufdecken direkt dem Pinsel und blendet
  weich aus) oder *Sparsam* für schwache Geräte (30 Bilder/s, Nebel in Schritten). *Automatisch* (Standard): Kiosk-Geräte
  je nach Hardware – Pi Zero 2 W/Pi 3 sparsam, Orange Pi und Pi 4/5 flüssig –, alle anderen Browser flüssig.
  Umschalten unter Bildschirme → Spieltisch, für einen einzelnen Browser auch mit `?perf=low` bzw. `?perf=high` in der Adresse.
- **LED-Streifen (WLED):** Beliebig viele WLED-Controller (ESP32/ESP8266), z.B. um den Tisch und an der Decke.
  Jeder Streifen folgt entweder dem Spiel – Kampf leuchtet rot, beim Verdunkeln wird es ruhig, jede Karte kann eine
  eigene Stimmung haben (Taverne, Kerzenschein, Lagerfeuer, Wald, Höhle, Nacht, Gewitter, Magie, Unterwasser) – oder
  hält immer dieselbe Stimmung, etwa „Leselicht“ zum Notizenlesen. Einrichten unter Bildschirme → LED-Beleuchtung
  (Name, IP des Geräts, „Verbindung testen“); beim Spielen lässt sich die Stimmung der mitlaufenden Streifen in der
  Leiste unter der Karte auch von Hand wählen. Der Server muss die Geräte im Netz erreichen können (feste IP empfohlen).
  Die Effekte berechnet der Server selbst und streamt sie live per DDP (UDP-Port 4048, in WLED unter Sync
  „Receive UDP realtime“ – ab Werk an); Wechsel werden weich übergeblendet. Kommt der Stream nicht an, lässt sich je
  Streifen auf „WLED-Effekte“ umstellen.
- **Alles zur Karte an einem Ort:** Im Panel „Karte“ stehen Notizen, Handouts und Lore der geöffneten Karte – direkt bearbeitbar, Handouts mit einem Tipp auf dem Spieler-Display
- **Notizen:** Kartennotizen, laufende Session-Notizen, Kampagnen-Notizblock, handschriftlicher Notizblock
- **Lore:** Einträge mit Kategorien, angepinnt oder mit Karten/Sessions verknüpft – erscheinen kontextbezogen
- **Spieler-Display:** Handouts, Karten, Lore-Einträge oder Vorlesetexte mit weicher Überblendung
- **Tablet & Stift:** Touch-optimiert, Pinch-Zoom, Stiftdruck, Handballen-Erkennung (Finger verschieben, Stift zeichnet)
- **Mehrere Geräte:** Laptop oder Tablet allein – oder beide parallel (Layout „Begleit-Instanz“), alles in Echtzeit synchron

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

Danach im Browser `http://<server-ip>:3000` öffnen. Alle Daten (Kampagnen, Uploads, Kalibrierung)
liegen im Volume `forge-data` unter `/data` (in der TrueNAS-Vorlage aus Kompatibilitätsgründen `dnd-data`).
Beim ersten Start mit leerem Datenordner entsteht eine Beispielkampagne zum Ausprobieren (`DEMO_CAMPAIGN=0` schaltet das ab).

## Anmeldung und Zugriff aus dem Internet

Ohne Konto ist die App wie bisher für alle im Netz offen. Sobald das **erste Konto** existiert, ist sie geschützt:

- **Erstes Konto:** `/login.html` öffnen und den **Einrichtungscode** eingeben, der beim Start im Server-Protokoll steht
  (TrueNAS: App → Logs; alternativ fest über die Umgebungsvariable `SETUP_CODE`). So kann niemand sonst einen frisch
  erreichbaren Server übernehmen. Das erste Konto ist Admin.
- **Benutzerverwaltung** unter „Benutzer & Geräte“ (Kopfzeile bzw. „Konto“ in der Seitenleiste): Konten anlegen,
  Rolle (*Admin* oder *Spielleitung*), Passwort setzen, löschen; jeder kann sein eigenes Passwort ändern.
- **„Folgt mir“-Anzeigen:** Unter **Bildschirme** gibt es je einen Link für Spieltisch und Spieler-Display (Öffnen,
  Kopieren, QR-Code), der immer die Kampagne zeigt, die du gerade in der Spielleitung geöffnet hast. Öffnest du eine
  andere, wechseln die Anzeigen innerhalb einer Sekunde mit; ist keine offen, zeigen sie „Warte auf die Spielleitung …“.
  Kiosk-Geräte lassen sich ebenso auf „folgt <Konto>“ stellen statt auf eine feste Kampagne. Jedes Konto hat eigene
  Links; „Neue Links erzeugen“ macht die alten ungültig (Kiosks übernehmen den neuen von selbst). Ohne Konten gibt es
  einen gemeinsamen Link, der der zuletzt geöffneten Kampagne folgt. Ein neues Gerät muss trotzdem einmal per QR-Code
  freigegeben werden. Die Zuordnung liegt in `/data/follow.json` (mitsichern).
- **Anzeigen (Spieltisch, Spieler-Display, Kiosk):** Ein nicht freigegebenes Gerät zeigt einen Code und QR-Code. Mit dem
  Handy scannen, anmelden, Namen vergeben, „Freigeben“ – fertig. Die Anzeige bleibt angemeldet, bis die Freigabe unter
  „Benutzer & Geräte“ entzogen wird (dann wechselt sie sofort zurück zum QR-Code). Anzeigen dürfen nur lesen, was sie
  zum Darstellen brauchen.
- **Kiosk-Pi:** Jedes Gerät hat einen eigenen geheimen Geräteschlüssel. Einmal per QR-Code freigegeben, meldet es seinen
  Browser nach jedem Neustart selbst an; Einstellungen wie WLAN-Passwörter bekommt nur ein freigegebenes Gerät mit
  passendem Schlüssel. **Wichtig:** Kiosks erst auf die aktuelle Kiosk-Software aktualisieren und *dann* das erste Konto
  anlegen – ältere Kiosk-Software kennt die Anmeldung nicht und kann danach keine Updates mehr laden. Kiosks, die beim
  Anlegen des ersten Kontos schon die neue Software haben, gelten als freigegeben. Ein sehr alter Kiosk, der noch ohne
  Geräteschlüssel per QR-Code gekoppelt wurde, muss nach dem Server-Update einmal neu gekoppelt werden.

Sitzungen gelten 30 Tage (verlängern sich bei Nutzung), Passwörter und Sitzungen werden nur als Hash gespeichert
(`/data/auth.json`), wiederholte Fehlversuche bremsen die Anmeldung.

**Hochgeladene Dateien:** HTML-, SVG- und XML-Dateien (Handouts, Anhänge aus BasaltNotes) öffnen in einer abgeschotteten
Ansicht ohne Skripte – Text, Bilder und eingebettete Stile funktionieren, Schaltflächen oder Animationen per JavaScript
nicht. Dateien wie `.js`, `.css` oder `.wasm` werden nur heruntergeladen, nicht im Browser geöffnet. So kann eine
hochgeladene Datei keine Befehle im Namen des Betrachters ausführen.

**Im Internet betreiben:** nur hinter einem Reverse-Proxy mit **HTTPS** (z.B. Caddy, Nginx Proxy Manager, Traefik oder
ein Cloudflare-Tunnel) – ohne HTTPS gehen Passwort und Anmelde-Cookie unverschlüsselt durchs Netz. WebSockets müssen
durchgereicht werden. Der Server wertet `X-Forwarded-Proto` und `X-Forwarded-For` von Proxys im eigenen Netz aus;
sonst die Variable `TRUST_PROXY` setzen (Express-Syntax, z.B. `1` für genau einen Proxy davor). Stimmt die Adresse im
QR-Code nicht (Proxy reicht den Hostnamen nicht weiter), `PUBLIC_URL` setzen, z.B. `https://dnd.example.de`.

Beispiel Caddy:

```
dnd.example.de {
    reverse_proxy 192.168.1.10:3000
}
```

## Sprache und Einheiten

Die Oberfläche gibt es auf Deutsch und Englisch. Die Sprache wählt jedes Gerät selbst (Auswahl im Kopf, auf der
Anmeldeseite und unter **Kampagne**); ohne Auswahl gilt die Sprache des Browsers. Spieltisch und Spieleransicht folgen
der **Anzeigesprache** der Kampagne. Meldungen des Servers kommen in der Sprache des Browsers. Die Sprachpakete liegen
unter `public/i18n/` (Schlüssel ist der deutsche Text; fehlt eine Übersetzung, erscheint der deutsche Text).
NSC-Generator, Funfacts und Pausensprüche sind vorerst nur auf Deutsch.

Entfernungen (Lineal, Flächeneffekte, Licht, Rasterweite, Statblöcke, Zustände) zeigt jede Kampagne **metrisch**
(1,5 m je Feld) oder **imperial** (5 ft je Feld) – einstellbar unter **Kampagne**, unabhängig von der Sprache.
Gespeichert wird immer in Fuß, ein Wechsel ändert also keine Daten.

## KI-Dienste (optional)

Unter **Dienste** (Kopfzeile, nur Admins) lassen sich Sprachmodell, Bildgenerator und BasaltNotes eintragen. Was dort
nicht aktiv ist, erscheint nirgends in der Oberfläche.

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

**Zufallsbegegnung** (Kreaturen → Encounter, braucht das Sprachmodell): Ort, Art (Kampf, NSCs, Hindernis) und
Schwierigkeit wählen – die KI entwirft Szene, Vorlesetext, Gegner aus dem SRD (bevorzugt aus der eigenen Kartei), NSCs,
Taktik, Wendung und Beute. Die Gegner passen immer zur Gruppe: Herausforderungsgrade werden aus Stufe und Größe der
Gruppe vorgegeben, danach wird die Anzahl nach den Regeln des Spielleiterhandbuchs auf die gewählte Schwierigkeit
gebracht (bei Bedarf mit verwandten Gegnern, z.B. Hobgoblin zu Goblins; lieber etwas leichter als zu schwer). Mit
Bildgenerator entsteht dazu im Hintergrund ein Szenenbild; es hängt am Encounter und an der aktiven Session.

Adressen und Schlüssel liegen in `data/ai.json` auf dem Server; die Oberfläche bekommt die Schlüssel nie zu sehen.
Ein gespeicherter Schlüssel gehört zu seiner Adresse: Wer die Adresse eines Dienstes ändert, muss den Schlüssel neu
eingeben (sonst wird er verworfen). Auch „Verbindung testen“ schickt den gespeicherten Schlüssel nur an die gespeicherte
Adresse. So lässt sich ein Schlüssel nicht an einen fremden Server umleiten.

## Gruppe und BasaltNotes

Unter **Gruppe** (Vorbereitung) stehen die Spielercharaktere der Kampagne: Name, Spieler:in, Volk, Klasse, Stufe, TP,
RK, passive Wahrnehmung, Porträt (hochladen, aus den Handouts oder per KI) und Hintergrund. Stufe und Anzahl gelten für
die Schwierigkeit von Encountern und Zufallsbegegnungen, TP und RK für den Kampf.

**BasaltNotes** (optional, unter **Dienste**: Adresse, API-Token mit Leserecht, Vault): Charaktere lassen sich aus der
Basalt-Kampagne übernehmen oder einzeln verknüpfen. Der Hintergrund wird dann aus der Charakter-Notiz angezeigt (Links
öffnen BasaltNotes, bearbeitet wird dort), Bilder der Notiz lassen sich als Porträt übernehmen. Vault und Basalt-Kampagne
wählt jede Kampagne auf der Kampagnenseite (ohne Auswahl der Standard-Vault aus den Diensten bzw. die gleichnamige
Kampagne); verknüpfte Charaktere merken sich ihren Vault. Das Token liegt in `data/basalt.json` und erreicht
die Oberfläche nie; Bilder laufen über den Server. Wie bei den KI-Diensten gilt das Token nur für die gespeicherte
Adresse: Nach einer Adressänderung muss es neu eingegeben werden.

### Regeln (Regelwerk aus BasaltNotes)

Liegen die Spielregeln (Zauber, Zustände, Regelkapitel …) als eigener Vault in BasaltNotes, trägt man ihn unter
**Dienste → BasaltNotes → Regelwerk-Vault** ein. Dann gibt es einen Tab **Regeln** – als Seite auf der Kampagnen-Ebene
und als Panel beim Spielen:

- **Suchen:** Volltextsuche im Regelwerk mit Treffer-Ausschnitten. Ein Treffer öffnet den Regeltext direkt im Tab;
  Verweise auf andere Regeln bleiben im Tab, ↗ öffnet die Notiz in BasaltNotes.
- **KI fragen:** nur wenn in BasaltNotes unter *Einstellungen → Funktionen* der KI-Chat an ist. Man stellt eine Frage
  („Wie funktioniert der Zauber Feuerwand und wie wende ich ihn an?“), BasaltNotes sucht die passenden Einträge heraus
  und das Sprachmodell erklärt sie. Unter jeder Antwort stehen die Quellen zum Nachlesen; Rückfragen beziehen sich auf
  das vorige Thema, **Neu** beginnt ein neues Gespräch.

Ohne Regelwerk-Vault erscheint der Tab nicht. Das Token braucht nur Leserecht auf diesen Vault.

**Regelseite für Spieler:** Spieler öffnen auf dem Handy die Adresse `…/regeln` und geben einen vierstelligen Code ein.
Danach können sie im Regelwerk suchen, Regeln lesen und der KI Regelfragen stellen – sonst nichts in der App. Den Code
zeigt die Kopfzeile der Spielleitung („Regeln: 1234“); ein Klick darauf öffnet QR-Code, Adresse, **Neuer Code**, den
Wechsel des Codes (täglich um 5 Uhr, wöchentlich montags um 5 Uhr oder nur von Hand) und den Schalter
„Regelseite freigegeben“. Mit jedem neuen Code müssen alle den Code neu eingeben – wer nicht mehr am Tisch sitzt,
kommt so nicht dauerhaft hinein. Falsche Codes werden wie Passwörter gebremst, und jeder Gast kann höchstens 20 Fragen
in 10 Minuten stellen. Wer als Spielleitung angemeldet ist, braucht auf der Seite keinen Code. Die Uhrzeit des
Wechsels richtet sich nach der Zeitzone des Servers (`TZ`).

## Kiosk-Gerät für den Spieltisch (Raspberry Pi)

Unter [`kiosk/`](../kiosk/README.md) liegt ein schreibgeschütztes Raspberry-Pi-Image (z.B. Pi Zero 2 W), das direkt die
Spieltisch-Anzeige startet. WLAN, Server-Adresse, Kampagne und Anzeigeart werden im DM-System unter
**Bildschirme → Kiosk-Geräte** gesteuert.

## Start ohne Docker

```bash
npm install
npm start
```

Umgebungsvariablen: `PORT` (Standard 3000), `DATA_DIR` (Standard `./data`), `MAX_UPLOAD_MB` (Standard 200),
`SETUP_CODE` (fester Einrichtungscode fürs erste Konto), `TRUST_PROXY` und `PUBLIC_URL` (Betrieb hinter einem
Reverse-Proxy, siehe „Anmeldung“).

## Geräte einrichten

| Gerät | Adresse |
| --- | --- |
| Spielleitung inkl. Vorbereitung (Laptop/Tablet) | `/dm.html?c=<kampagne>` |
| Reine DM-Anzeige (nur Panel, z.B. zweites Tablet) | `/dm.html?c=<kampagne>&layout=panel` |
| Spieltisch (liegender TV) | `/table.html?c=<kampagne>` – optional `&name=Tisch` als Beschriftung |
| Spieler-Display | `/player.html?c=<kampagne>` |
| TV-Kalibrierung | `/settings.html` – Testmuster unter `/table.html?calibrate=1` |

Jede verbundene Tischanzeige meldet ihren tatsächlich sichtbaren Ausschnitt; die DM-Ansicht zeigt dafür je einen
beschrifteten Rahmen. Steht am Rahmen „berechnet“, ist keine Tischanzeige verbunden.

Die Links stehen auch auf der Startseite bei jeder Kampagne. Auf den Anzeigen einmal „Vollbild“ wählen
(Schaltfläche erscheint bei Mausbewegung).

### Kalibrierung des Spieltisches

1. Unter **TV-Kalibrierung** Auflösung, Bildformat und Diagonale (oder Breite/Höhe der Bildfläche) eintragen.
2. Auf dem TV das Testmuster öffnen und die 10-Felder-Linie nachmessen (Soll: 25,4 cm).
3. Gemessenen Wert eintragen – der Korrekturfaktor wird berechnet und nach dem Speichern sofort übernommen.

### Tastenkürzel in der Kartenansicht

`V` Auswahl · `T` TV-Ausschnitt · `F` Nebel aufdecken · `H` Nebel verdecken · `K` Token · `L` Licht · `A` Zauberradius ·
`D` Zeichnen · `E` Radierer · `M` Messen · `P` Ping · `Entf` Auswahl löschen · `Esc` Abbrechen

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
