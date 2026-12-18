// Kartenbauer: Verzeichnis der Kartengeneratoren. Jeder Generator baut aus wenigen Eckdaten eine gewöhnliche Szene
// (frei weiterbearbeitbar) nach Regeln echter Vorbilder bzw. guter Spielkarten (docs/mapbuilder-generators.md).
// Die Eckdaten sind hier beschrieben – daraus entstehen der Dialog „Karte erzeugen“ und die Anweisung an das
// Sprachmodell. Ein Generator-Modul exportiert generate(params, o) → { scene, rooms }:
//   params: Werte zu den Eckdaten unten (fehlende = Voreinstellung)
//   o: { seed, uid(), mod (MODULES aus mb-assets.js), size(t) → [Breite, Höhe] in px eines Gegenstands bei s = 1,
//        known(t) → gibt es den Gegenstand im Katalog }
//   scene: Szene wie newScene() (mb-geom.js); Füllbereiche dürfen leer sein, der Kartenbauer füllt sie danach
//   rooms: optional [{ id, theme }] – Räume, die der Kartenbauer danach nach einem Thema (mb-themes.js) einrichtet
import { tr } from '../i18n.js';

const SIZE = { key: 'size', label: () => tr('Größe'), type: 'choice', def: 'M', options: () => [['S', tr('Klein')], ['M', tr('Mittel')], ['L', tr('Groß')]] };
const RUIN = { key: 'ruin', label: () => tr('Verfall'), type: 'choice', def: 1, options: () => [[0, tr('Intakt')], [1, tr('Alt')], [2, tr('Verfallen')], [3, tr('Ruine')]] };
const TIME = { key: 'time', label: () => tr('Tageszeit'), type: 'choice', def: 'day', options: () => [['day', tr('Tag')], ['evening', tr('Abend')], ['night', tr('Nacht')]] };
const BIOME = { key: 'biome', label: () => tr('Umgebung'), type: 'choice', def: 'meadow', options: () => [['meadow', tr('Wiese')], ['shire', tr('Hügelland')], ['desert', tr('Wüste')], ['tundra', tr('Schnee')], ['swamp', tr('Sumpf')], ['magic', tr('Zauberwald')]] };

/**
 * Generatoren: Kennung → { label, hint, params, load } (load lädt das Modul erst bei Bedarf). Generatoren aus Asset-Packs
 * trägt public/js/pack-gen.js zur Laufzeit als „pack:<Pack>/<Generator>“ mit pack: { id, name, version } ein – sie
 * erscheinen im Dialog, aber nicht in der Anweisung an die KI (genSchemaText, genAlias).
 */
export const GENERATORS = {
  settlement: {
    label: () => tr('Stadt oder Dorf'),
    hint: () => tr('Übersichtskarte: Mauer, Tore, Markt, Gassen, Burg, Felder und Wald nach dem Vorbild echter Städte'),
    load: () => import('../mb-settle.js').then((m) => ({ generate: (p, o) => ({ scene: m.generateSettlement(p, o), rooms: [] }) })),
    params: [
      { key: 'size', label: () => tr('Größe'), type: 'choice', def: 'medium', options: () => [['village', tr('Dorf')], ['small', tr('Kleine Stadt')], ['medium', tr('Mittlere Stadt')], ['large', tr('Große Stadt')]] },
      { key: 'site', label: () => tr('Lage'), type: 'choice', def: 'river', options: () => [['plain', tr('Ebene')], ['river', tr('Am Fluss')], ['spur', tr('Burg auf dem Sporn über der Flussschleife')]] },
      { key: 'castle', label: () => tr('Burg'), type: 'choice', def: 'corner', options: () => [['none', tr('Keine')], ['corner', tr('An der Stadtmauer')]] },
      { key: 'origin', label: () => tr('Anlage'), type: 'choice', def: 'organic', options: () => [['organic', tr('Gewachsen (krumme Gassen)')], ['planted', tr('Gegründet (Planstadt)')]] },
      { key: 'roads', label: () => tr('Fernstraßen (2–5)'), type: 'range', def: 3, min: 2, max: 5, step: 1 },
      { key: 'wealth', label: () => tr('Wohlstand (arm: Palisade, einfache Tore – reich: Torhäuser, Türme, Markthalle)'), type: 'range', def: 0.6, min: 0, max: 1, step: 0.05 },
      { key: 'name', label: () => tr('Name (wird auf die Karte geschrieben, darf leer bleiben)'), type: 'text', def: '' },
      // nur für die KI (Wüstenstadt, Dorf im Schnee); im Dialog nicht gezeigt
      { ...BIOME, hidden: true },
    ],
  },
  building: {
    label: () => tr('Taverne oder Gebäude'),
    hint: () => tr('Kampfkarte eines Gebäudes mit echtem Raumprogramm: Schankraum, Theke, Küche, Keller, Gästezimmer, Stall und Hof'),
    load: () => import('./building.js'),
    params: [
      { key: 'archetype', label: () => tr('Art'), type: 'choice', def: 'inn', options: () => [['inn', tr('Landgasthof')], ['city_tavern', tr('Stadtschenke')], ['dock_tavern', tr('Hafenkneipe')], ['seedy', tr('Spelunke')], ['smithy', tr('Schmiede')], ['chapel', tr('Kapelle')], ['guardpost', tr('Wachposten')], ['farmhouse', tr('Bauernhaus')]] },
      SIZE,
      TIME,
      { key: 'crowd', label: () => tr('Betrieb'), type: 'choice', def: 'some', options: () => [['empty', tr('Leer')], ['some', tr('Einige Gäste')], ['full', tr('Voll')]] },
      { key: 'wealth', label: () => tr('Wohlstand'), type: 'range', def: 0.5, min: 0, max: 1, step: 0.05 },
      BIOME,
    ],
  },
  dungeon: {
    label: () => tr('Dungeon'),
    hint: () => tr('Gemauerte Anlage mit Rundwegen, Engstellen, Geheimtüren, Räumen nach Zweck und Verfall'),
    load: () => import('./dungeon.js'),
    params: [
      { key: 'archetype', label: () => tr('Art'), type: 'choice', def: 'temple', options: () => [['temple', tr('Tempel')], ['fortress', tr('Festung')], ['lair', tr('Versteck')], ['vault', tr('Schatzkammer')], ['mine', tr('Mine')], ['palace', tr('Halle eines Herrschers')], ['sewer', tr('Kanalisation')]] },
      SIZE,
      RUIN,
      { key: 'inhabitants', label: () => tr('Bewohner'), type: 'choice', def: 'tribe', options: () => [['none', tr('Keine')], ['vermin', tr('Ungeziefer')], ['tribe', tr('Stamm (Goblins, Orks)')], ['undead', tr('Untote')], ['beast', tr('Bestie')], ['cult', tr('Kult')], ['thieves', tr('Diebe oder Schmuggler')]] },
      { key: 'connectivity', label: () => tr('Wege'), type: 'choice', def: 'looping', options: () => [['linear', tr('Linear')], ['branching', tr('Verzweigt')], ['looping', tr('Mit Rundwegen')], ['hub', tr('Um eine Halle')]] },
      { key: 'water', label: () => tr('Wasser'), type: 'choice', def: 'damp', options: () => [['dry', tr('Trocken')], ['damp', tr('Feucht')], ['stream', tr('Bach')], ['flooded', tr('Teils überflutet')]] },
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['chasm_bridge', tr('Schlucht mit Brücke')], ['pillared_hall', tr('Säulenhalle')], ['flooded_wing', tr('Überfluteter Flügel')], ['collapsed', tr('Eingestürzter Teil')], ['statue_gallery', tr('Statuengalerie')], ['pit_corridor', tr('Fallgruben-Gang')], ['cistern', tr('Zisterne')], ['forge', tr('Schmiede mit Lavarinne')], ['portal', tr('Portal oder Zauberkreis')], ['fighting_pit', tr('Kampfgrube (Versteck, Festung, Herrscherhalle, Kanalisation)')], ['sluice', tr('Schütz mit Winde (Kanalisation)')], ['outfall', tr('Auslass zum Fluss (Kanalisation)')], ['hideout', tr('Diebesversteck (Kanalisation)')], ['weir', tr('Überlaufwehr (Kanalisation)')], ['settling_basin', tr('Absetzbecken (Kanalisation)')]] },
    ],
  },
  crypt: {
    label: () => tr('Gruft oder Katakombe'),
    hint: () => tr('Grabanlage nach echten Vorbildern: Hallenkrypta, Grabachse, Katakomben mit Grabnischen, Rundgrab, Beinhaus'),
    load: () => import('./crypt.js'),
    params: [
      { key: 'archetype', label: () => tr('Art'), type: 'choice', def: 'catacomb', options: () => [['hall_crypt', tr('Hallenkrypta')], ['axial_tomb', tr('Grabachse mit falschem Grab')], ['catacomb', tr('Katakombe mit Grabnischen')], ['radial_tomb', tr('Rundgrab')], ['mausoleum', tr('Mausoleum')], ['ossuary', tr('Beinhaus')]] },
      SIZE,
      RUIN,
      { key: 'inhabitants', label: () => tr('Bewohner'), type: 'choice', def: 'undead', options: () => [['none', tr('Keine')], ['undead', tr('Untote')], ['robbers', tr('Grabräuber')], ['cult', tr('Kult')]] },
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['well_shaft', tr('Brunnenschacht-Falle')], ['false_tomb', tr('Falsches Grab')], ['bone_gallery', tr('Knochengalerie')], ['flooded', tr('Überflutete Gruft')], ['light_shaft', tr('Lichtschacht')], ['embalming', tr('Einbalsamierungshalle')]] },
    ],
  },
  cave: {
    label: () => tr('Höhle'),
    hint: () => tr('Natürliche Höhle: Kammern und Gänge, Felsinseln, Terrassen, Bach und Tümpel, Tropfsteine'),
    load: () => import('./cave.js'),
    params: [
      { key: 'pattern', label: () => tr('Art'), type: 'choice', def: 'branchwork', options: () => [['branchwork', tr('Verzweigt entlang eines Bachs')], ['maze', tr('Labyrinth aus Klüften')], ['great_cavern', tr('Große Halle mit Inseln')], ['lava_tube', tr('Lavaröhre')], ['sea_grotto', tr('Meeresgrotte')], ['breakdown', tr('Versturzhöhle')], ['underdark', tr('Unterreich (Riesenhöhle mit Abgrund)')]] },
      SIZE,
      { key: 'water', label: () => tr('Wasser'), type: 'choice', def: 'pools', options: () => [['dry', tr('Trocken')], ['pools', tr('Tümpel')], ['stream', tr('Bach')], ['lake', tr('See')]] },
      { key: 'inhabitants', label: () => tr('Bewohner'), type: 'choice', def: 'beasts', options: () => [['none', tr('Keine')], ['beasts', tr('Tiere')], ['goblins', tr('Goblins')], ['bandits', tr('Banditen')], ['cult', tr('Kult')], ['underfolk', tr('Unterreichvolk (Drow, Duergar, Tiefengnome)')]] },
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['natural_bridge', tr('Felsbrücke')], ['crystal_grotto', tr('Kristallgrotte')], ['fungus_forest', tr('Pilzwald')], ['stalagmite_forest', tr('Tropfsteinwald')], ['waterfall', tr('Wasserfall')], ['sinkhole', tr('Einsturzloch mit Tageslicht')], ['worked_hall', tr('Ausgebaute Halle')], ['chasm', tr('Abgrund mit Brücken')], ['rock_town', tr('Felsensiedlung')], ['glow_lake', tr('Leuchtender See')], ['spore_field', tr('Sporenfeld')]] },
    ],
  },
  ruin: {
    label: () => tr('Ruine'),
    hint: () => tr('Verfallenes Bauwerk im Freien: erst das intakte Gebäude, dann Verfall – Ecken stehen, Wände sinken, Schutt, Bewuchs'),
    load: () => import('./ruin.js'),
    params: [
      { key: 'archetype', label: () => tr('Art'), type: 'choice', def: 'temple', options: () => [['temple', tr('Tempel')], ['keep', tr('Burgturm mit Mauer')], ['village', tr('Verlassenes Dorf')], ['stone_circle', tr('Steinkreis')], ['monastery', tr('Kloster')]] },
      SIZE,
      { key: 'decay', label: () => tr('Verfall (wenig – viel)'), type: 'range', def: 0.6, min: 0.2, max: 1, step: 0.05 },
      BIOME,
      { key: 'inhabitants', label: () => tr('Bewohner'), type: 'choice', def: 'none', options: () => [['none', tr('Keine')], ['bandits', tr('Banditen')], ['beasts', tr('Tiere')], ['cult', tr('Kult')]] },
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['toppled_statue', tr('Umgestürzte Statue')], ['sinkhole_crypt', tr('Einbruch in eine Gruft')], ['fallen_tower', tr('Umgestürzter Turm')], ['altar_offerings', tr('Altar mit frischen Opfergaben')], ['well', tr('Brunnen')], ['campfire', tr('Lagerfeuer')]] },
    ],
  },
  outdoor: {
    label: () => tr('Begegnung im Freien'),
    hint: () => tr('Kampfkarte draußen mit zwei bis drei Zonen, Deckung, Höhenstufen, Wasser und Wegen'),
    load: () => import('./outdoor.js'),
    params: [
      { key: 'archetype', label: () => tr('Art'), type: 'choice', def: 'clearing', options: () => [['clearing', tr('Waldlichtung')], ['road_ambush', tr('Hinterhalt an der Straße')], ['river_crossing', tr('Flussübergang')], ['camp', tr('Lager')], ['swamp', tr('Sumpf')], ['mountain_pass', tr('Bergpass')], ['graveyard', tr('Friedhof')], ['army_camp', tr('Heerlager')], ['siege_camp', tr('Belagerungslager')], ['arena', tr('Arena')]] },
      SIZE,
      BIOME,
      TIME,
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['landmark_tree', tr('Mächtiger Baum')], ['ruin_fragment', tr('Mauerreste')], ['shrine', tr('Schrein')], ['barricade', tr('Barrikade aus Stämmen')], ['waterfall', tr('Wasserfall')], ['wagon_wreck', tr('Umgestürzter Wagen')], ['mausoleum', tr('Mausoleum mit Gruftabgang (Friedhof)')], ['open_graves', tr('Offene Gräber (Friedhof)')], ['ossuary', tr('Beinhaus (Friedhof)')], ['watch_house', tr('Wachhäuschen (Friedhof)')], ['siege_engines', tr('Belagerungsmaschinen (Lager)')], ['command_tent', tr('Feldherrenzelt (Lager)')], ['horse_lines', tr('Pferdereihen (Lager)')], ['wagon_fort', tr('Wagenburg (Lager)')], ['stake_field', tr('Fallgruben und Pfähle (Lager)')], ['watchtower', tr('Wachturm (Lager)')], ['hypogeum', tr('Falltüren mit Aufzügen (Arena)')], ['beast_cages', tr('Tierkäfige (Arena)')], ['spike_pits', tr('Stachelgruben (Arena)')], ['water_channel', tr('Wassergraben (Arena)')]] },
    ],
  },
  quarter: {
    label: () => tr('Stadtviertel'),
    hint: () => tr('Kampfkarte eines Stadtviertels oder Dorfangers: Straßen und Gassen, Platz mit Brunnen, Marktstände, Häuser mit Höfen, einige begehbare Häuser und eine Dachebene für Verfolgungsjagden'),
    load: () => import('./town.js'),
    params: [
      { key: 'quarter', label: () => tr('Viertel'), type: 'choice', def: 'market', options: () => [['market', tr('Markt')], ['craftsmen', tr('Handwerkerviertel')], ['rich', tr('Reiches Viertel')], ['slum', tr('Elendsviertel')], ['harbour', tr('Hafen')], ['village_green', tr('Dorfanger')]] },
      SIZE,
      { key: 'wealth', label: () => tr('Wohlstand'), type: 'range', def: 0.5, min: 0, max: 1, step: 0.05 },
      { key: 'crowd', label: () => tr('Betrieb'), type: 'choice', def: 'some', options: () => [['empty', tr('Leer')], ['some', tr('Einige Leute')], ['full', tr('Gedränge')]] },
      TIME,
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['church_square', tr('Kirche am Platz')], ['city_wall', tr('Stadtmauer mit Tor')], ['river', tr('Fluss mit Kai und Brücke')], ['town_hall', tr('Rathaus mit Laube')], ['burnt_plot', tr('Brandstelle')], ['scaffold', tr('Haus im Bau mit Gerüst')]] },
      // nur für die KI (Stadt in der Wüste, Dorf im Schnee); im Dialog nicht gezeigt
      { ...BIOME, hidden: true },
    ],
  },
  ship: {
    label: () => tr('Schiff'),
    hint: () => tr('Schiff als Kampfkarte: Rumpf aus Bug, Mittelstücken und Heck, Decks als Stockwerke, Masten, Geschütze, Kajüten und Laderaum nach echten Vorbildern – auf See, beim Entern, am Steg, vor Anker oder als Wrack'),
    load: () => import('./ship.js'),
    params: [
      { key: 'type', label: () => tr('Art'), type: 'choice', def: 'galleon', options: () => [['galleon', tr('Galeone')], ['caravel', tr('Karavelle')], ['cog', tr('Kogge')], ['carrack', tr('Karacke')], ['longship', tr('Langschiff')], ['galley', tr('Galeere')], ['barge', tr('Flusskahn')], ['boat', tr('Ruderboot')], ['airship', tr('Luftschiff')]] },
      { key: 'size', label: () => tr('Größe'), type: 'choice', def: 'M', options: () => [['S', tr('Klein')], ['M', tr('Mittel')], ['L', tr('Groß')], ['XL', tr('Sehr groß (nur Galeone)')]] },
      { key: 'role', label: () => tr('Besatzung'), type: 'choice', def: 'merchant', options: () => [['merchant', tr('Händler')], ['navy', tr('Kriegsmarine')], ['pirate', tr('Piraten')], ['noble', tr('Adel')], ['smuggler', tr('Schmuggler')]] },
      { key: 'setting', label: () => tr('Lage'), type: 'choice', def: 'sea', options: () => [['sea', tr('Auf See')], ['boarding', tr('Entern (zwei Schiffe Bord an Bord)')], ['pier', tr('Am Steg')], ['anchor', tr('Vor Anker an der Küste')], ['wreck_reef', tr('Wrack auf dem Riff')], ['wreck_beach', tr('Wrack am Strand')]] },
      { key: 'decks', label: () => tr('Decks'), type: 'choice', def: 'below', options: () => [['deck', tr('Nur Oberdeck und Aufbauten')], ['below', tr('Mit einem Unterdeck')], ['all', tr('Alle Decks und Mastkörbe')]] },
      TIME,
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['kraken', tr('Krake')], ['fire', tr('Feuer an Bord')], ['broken_mast', tr('Gebrochener Mast')], ['storm', tr('Sturm')], ['brig', tr('Arrestzelle mit Gefangenen')], ['treasure', tr('Schatzkammer')], ['ghost_ship', tr('Geisterschiff')], ['rigging_fight', tr('Kampf in der Takelage')], ['cargo_spill', tr('Verrutschte Ladung')], ['battle_damage', tr('Gefechtsschäden')]] },
    ],
  },
  castle: {
    label: () => tr('Burg'),
    hint: () => tr('Kampfkarte einer Burg mit Stockwerken nach echten Vorbildern: massive Ringmauer mit Türmen und Wehrgang, Torhaus mit Fallgittern und Mordlöchern, Gebäude an der Mauer, Bergfried, Keller und Verlies'),
    // Beschriftungen in der Sprache der Oberfläche
    load: () => Promise.all([import('./castle.js'), import('../i18n.js')]).then(([m, i]) => ({ generate: (p, o) => m.generate(p, { ...o, lang: i.lang }) })),
    params: [
      SIZE,
      { key: 'plan', label: () => tr('Anlage'), type: 'choice', def: 'enclosure', options: () => [['enclosure', tr('Ringmauer mit Ecktürmen')], ['keep', tr('Bergfried im Burghof')], ['spur', tr('Spornburg auf dem Fels')], ['concentric', tr('Doppelter Mauerring')]] },
      { key: 'site', label: () => tr('Lage'), type: 'choice', def: 'plain', options: () => [['plain', tr('Ebene mit Wassergraben')], ['hill', tr('Hügel mit Trockengraben')], ['water', tr('Am Wasser (Wassertor, Anleger)')]] },
      { key: 'state', label: () => tr('Zustand'), type: 'choice', def: 'garrisoned', options: () => [['garrisoned', tr('Besetzt')], ['besieged', tr('Belagert')], ['abandoned', tr('Verlassen')], ['ruined', tr('Ruine')]] },
      { key: 'wealth', label: () => tr('Wohlstand'), type: 'range', def: 0.5, min: 0, max: 1, step: 0.05 },
      TIME,
      { key: 'set_pieces', label: () => tr('Glanzstücke'), type: 'multi', def: [], options: () => [['breach', tr('Bresche in der Mauer')], ['feast', tr('Festsaal mit Galerie')], ['prison_break', tr('Verlies mit Angstloch und Zellen')], ['stable_fire', tr('Brand im Stall')], ['siege_engine', tr('Wurfmaschine auf dem Turm')], ['water_gate', tr('Wassertor mit Anleger')], ['escape_tunnel', tr('Fluchttunnel')], ['portcullis_trap', tr('Fallgitter-Falle im Torweg')]] },
    ],
  },
  tower: {
    label: () => tr('Turm'),
    hint: () => tr('Turm als Kampfkarte mit Stockwerken: Zauberturm, Wachturm, Leuchtturm, Glockenturm oder Turmwindmühle – Wendeltreppe, ein zweiter Weg nach oben, eigenes Programm je Etage, auf Wunsch verfallen'),
    load: () => Promise.all([import('./tower.js'), import('../i18n.js')]).then(([m, i]) => ({ generate: (p, o) => m.generate(p, { ...o, lang: i.lang }) })),
    params: [
      { key: 'type', label: () => tr('Art'), type: 'choice', def: 'wizard', options: () => [['wizard', tr('Zauberturm')], ['watch', tr('Wachturm')], ['lighthouse', tr('Leuchtturm')], ['bell', tr('Glockenturm')], ['mill', tr('Turmwindmühle')]] },
      { key: 'shape', label: () => tr('Form'), type: 'choice', def: 'auto', options: () => [['auto', tr('Passend zur Art')], ['round', tr('Rund')], ['square', tr('Eckig')]] },
      SIZE,
      { key: 'floors', label: () => tr('Etagen samt Dach (3–5)'), type: 'range', def: 4, min: 3, max: 5, step: 1 },
      { key: 'below', label: () => tr('Darunter'), type: 'choice', def: 'cellar', options: () => [['none', tr('Nichts')], ['cellar', tr('Keller')], ['dungeon', tr('Kerker mit Fluchttunnel')]] },
      { key: 'site', label: () => tr('Lage'), type: 'choice', def: 'auto', options: () => [['auto', tr('Passend zur Art')], ['open', tr('Freies Feld')], ['yard', tr('Hof mit Mauer oder Palisade')], ['coast', tr('Küste mit Klippe')]] },
      { key: 'state', label: () => tr('Zustand'), type: 'choice', def: 'intact', options: () => [['intact', tr('Intakt')], ['inhabited', tr('Bewohnt (Hort eines Ungeheuers)')], ['abandoned', tr('Verlassen')], ['ruined', tr('Ruine')]] },
    ],
  },
  region: {
    label: () => tr('Regional- oder Reisekarte'),
    hint: () => tr('Landschaft für Reisen in Tagen: Flüsse, Küsten, Gebirge mit Pässen, Wälder, Orte nach Rang, Straßen, Burgen und Abenteuerorte – im Spiel mit Sechseckraster'),
    // Namen in der Sprache der Oberfläche
    load: () => Promise.all([import('./region.js'), import('../i18n.js')]).then(([m, i]) => ({ generate: (p, o) => m.generate(p, { ...o, lang: i.lang }) })),
    params: [
      { key: 'scale', label: () => tr('Maßstab'), type: 'choice', def: 'realm', options: () => [['local', tr('Umland (30 Meilen, Feld 1 Meile)')], ['county', tr('Grafschaft (90 Meilen, Feld 3 Meilen)')], ['realm', tr('Reich (180 Meilen, Feld 6 Meilen)')], ['continent', tr('Kontinent (720 Meilen, Feld 24 Meilen = 1 Tag)')]] },
      { key: 'style', label: () => tr('Stil'), type: 'choice', def: 'colour', options: () => [['colour', tr('Farbig')], ['parchment', tr('Tusche auf Pergament')], ['illustrated', tr('Bemalt')]] },
      { key: 'land', label: () => tr('Landform'), type: 'choice', def: 'coast', options: () => [['inland', tr('Binnenland mit großem Fluss')], ['coast', tr('Küste')], ['bay', tr('Bucht')], ['peninsula', tr('Halbinsel')], ['islands', tr('Inseln')], ['lakes', tr('Seenland')]] },
      { key: 'climate', label: () => tr('Klima'), type: 'choice', def: 'temperate', options: () => [['temperate', tr('Gemäßigt')], ['cold', tr('Kalt (Taiga, Tundra)')], ['dry', tr('Trocken (Steppe, Wüste)')], ['wet', tr('Feucht (Moore, dichte Wälder)')]] },
      { key: 'settlement', label: () => tr('Besiedlung'), type: 'choice', def: 'settled', options: () => [['settled', tr('Kernland')], ['frontier', tr('Grenzland')], ['wild', tr('Wildnis')]] },
      { key: 'wildness', label: () => tr('Abenteuerorte und Wald (wenig – viel)'), type: 'range', def: 0.5, min: 0, max: 1, step: 0.05 },
      { key: 'name', label: () => tr('Name der Karte (leer: wird erfunden)'), type: 'text', def: '' },
      // nur für die KI: Gebirge und Hügel (sonst zufällig nach Maßstab)
      { key: 'relief', label: () => tr('Gelände'), type: 'choice', def: 'auto', hidden: true, options: () => [['auto', tr('Zufällig')], ['lowland', tr('Flachland')], ['hills', tr('Hügelland')], ['range_edge', tr('Gebirge am Rand')], ['range', tr('Gebirge quer durch')], ['highland', tr('Hochland')]] },
    ],
  },
};

/** Voreinstellungen eines Generators, ergänzt um gegebene Werte (unbekannte Werte fallen auf die Voreinstellung). */
export function genParams(kind, given = {}) {
  const g = GENERATORS[kind];
  const out = {};
  for (const p of g?.params || []) {
    const v = given?.[p.key];
    // Werte der KI großzügig lesen: Groß-/Kleinschreibung egal, Zahlen auch als Text, ein einzelnes Glanzstück auch
    // ohne Liste, doppelte Glanzstücke nur einmal
    const same = (k, x) => String(k).toLowerCase() === String(x).trim().toLowerCase();
    if (p.type === 'choice') out[p.key] = v == null ? p.def : (p.options().find(([k]) => same(k, v))?.[0] ?? p.def);
    else if (p.type === 'range') {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      out[p.key] = Number.isFinite(n) ? Math.max(p.min, Math.min(p.max, n)) : p.def;
    } else if (p.type === 'multi') {
      const list = Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? [v] : null;
      out[p.key] = list ? [...new Set(list.map((x) => p.options().find(([k]) => same(k, x))?.[0]).filter(Boolean))].slice(0, 3) : p.def;
    } else out[p.key] = typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 60) : p.def;
  }
  return out;
}

// Verwandte Wörter für Kartenarten, mit Voreinstellungen, die das Wort meint („village“ ist eine Siedlung der Größe Dorf)
const ALIAS = {
  town: ['settlement'], city: ['settlement', { size: 'large' }], village: ['settlement', { size: 'village' }], hamlet: ['settlement', { size: 'village' }],
  keep: ['castle', { plan: 'keep' }], citadel: ['castle', { size: 'L' }], stronghold: ['castle'], bailey: ['castle', { plan: 'keep' }], castle_ward: ['castle'],
  wizard_tower: ['tower', { type: 'wizard' }], mage_tower: ['tower', { type: 'wizard' }], watchtower: ['tower', { type: 'watch' }], watch_tower: ['tower', { type: 'watch' }], lighthouse: ['tower', { type: 'lighthouse' }],
  belltower: ['tower', { type: 'bell' }], bell_tower: ['tower', { type: 'bell' }], belfry: ['tower', { type: 'bell' }], mill: ['tower', { type: 'mill' }], windmill: ['tower', { type: 'mill' }], spire: ['tower'],
  tavern: ['building'], house: ['building'], church: ['building', { archetype: 'chapel' }], blacksmith: ['building', { archetype: 'smithy' }],
  farm: ['building', { archetype: 'farmhouse' }], outpost: ['building', { archetype: 'guardpost' }],
  tomb: ['crypt'], catacombs: ['crypt', { archetype: 'catacomb' }], cavern: ['cave'], caves: ['cave'], grotto: ['cave', { pattern: 'sea_grotto' }],
  encounter: ['outdoor'], wilderness: ['outdoor'], forest: ['outdoor', { archetype: 'clearing' }], ambush: ['outdoor', { archetype: 'road_ambush' }],
  ford: ['outdoor', { archetype: 'river_crossing' }], crossing: ['outdoor', { archetype: 'river_crossing' }], pass: ['outdoor', { archetype: 'mountain_pass' }],
  ruins: ['ruin'],
  sewers: ['dungeon', { archetype: 'sewer' }], drains: ['dungeon', { archetype: 'sewer' }],
  cemetery: ['outdoor', { archetype: 'graveyard' }], churchyard: ['outdoor', { archetype: 'graveyard' }], necropolis: ['outdoor', { archetype: 'graveyard', size: 'L' }],
  war_camp: ['outdoor', { archetype: 'army_camp' }], military_camp: ['outdoor', { archetype: 'army_camp' }], legion_camp: ['outdoor', { archetype: 'army_camp' }], siege: ['outdoor', { archetype: 'siege_camp' }],
  colosseum: ['outdoor', { archetype: 'arena' }], amphitheatre: ['outdoor', { archetype: 'arena' }], amphitheater: ['outdoor', { archetype: 'arena' }], pit_fight: ['outdoor', { archetype: 'arena', size: 'S' }],
  deep_caverns: ['cave', { pattern: 'underdark' }], mushroom_forest: ['cave', { pattern: 'underdark' }],
  street: ['quarter'], streets: ['quarter'], square: ['quarter'], district: ['quarter'], rooftops: ['quarter'], chase: ['quarter'],
  market: ['quarter', { quarter: 'market' }], marketplace: ['quarter', { quarter: 'market' }], market_square: ['quarter', { quarter: 'market' }],
  alley: ['quarter', { quarter: 'slum' }], alleys: ['quarter', { quarter: 'slum' }], slum: ['quarter', { quarter: 'slum' }], slums: ['quarter', { quarter: 'slum' }],
  craftsmen: ['quarter', { quarter: 'craftsmen' }], harbour: ['quarter', { quarter: 'harbour' }], harbor: ['quarter', { quarter: 'harbour' }], docks: ['quarter', { quarter: 'harbour' }], port: ['quarter', { quarter: 'harbour' }],
  village_green: ['quarter', { quarter: 'village_green' }], village_square: ['quarter', { quarter: 'village_green' }],
  vessel: ['ship'], sailing_ship: ['ship'], boat: ['ship', { type: 'boat' }], rowboat: ['ship', { type: 'boat' }], rowing_boat: ['ship', { type: 'boat' }],
  galleon: ['ship', { type: 'galleon' }], caravel: ['ship', { type: 'caravel' }], cog: ['ship', { type: 'cog' }], carrack: ['ship', { type: 'carrack' }], nao: ['ship', { type: 'carrack', size: 'S' }],
  longship: ['ship', { type: 'longship' }], drakkar: ['ship', { type: 'longship' }], viking_ship: ['ship', { type: 'longship' }], knarr: ['ship', { type: 'longship', role: 'merchant' }],
  galley: ['ship', { type: 'galley' }], barge: ['ship', { type: 'barge' }], river_barge: ['ship', { type: 'barge' }], keelboat: ['ship', { type: 'barge', size: 'M' }],
  airship: ['ship', { type: 'airship' }], skyship: ['ship', { type: 'airship' }], sky_ship: ['ship', { type: 'airship' }], flying_ship: ['ship', { type: 'airship' }],
  pirate_ship: ['ship', { type: 'galleon', role: 'pirate' }], warship: ['ship', { type: 'galleon', role: 'navy' }], man_o_war: ['ship', { type: 'galleon', role: 'navy', size: 'XL' }],
  merchant_ship: ['ship', { role: 'merchant' }], shipwreck: ['ship', { setting: 'wreck_reef' }], wreck: ['ship', { setting: 'wreck_reef' }], naval_battle: ['ship', { setting: 'boarding' }], boarding: ['ship', { setting: 'boarding' }],
  kingdom: ['region', { scale: 'realm' }], realm: ['region', { scale: 'realm' }], county: ['region', { scale: 'county' }], duchy: ['region', { scale: 'county' }], province: ['region', { scale: 'county' }], barony: ['region', { scale: 'local' }],
  continent: ['region', { scale: 'continent' }], world: ['region', { scale: 'continent' }], world_map: ['region', { scale: 'continent' }],
  travel: ['region'], travel_map: ['region'], overland: ['region'], overland_map: ['region'], regional_map: ['region'], region_map: ['region'], hexcrawl: ['region'], hex_map: ['region'],
  vale: ['region', { scale: 'local' }], valley: ['region', { scale: 'local' }], archipelago: ['region', { land: 'islands' }], islands: ['region', { land: 'islands' }], peninsula: ['region', { land: 'peninsula' }],
  lake_district: ['region', { land: 'lakes' }], mountains: ['region', { relief: 'range' }], mountain_range: ['region', { relief: 'range' }], borderlands: ['region', { settlement: 'frontier' }], marches: ['region', { settlement: 'frontier' }], frontier: ['region', { settlement: 'frontier' }], wilds: ['region', { settlement: 'wild' }],
};

/**
 * Kartenart aus einer Angabe der KI: Kennung (auch in anderer Schreibweise), verwandtes Wort oder der Name einer Art
 * („dock_tavern“, „mine“, „camp“). Liefert { kind, preset } – preset sind die Eckdaten, die das Wort meint – oder null.
 */
export function genAlias(k) {
  const s = String(k || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!s) return null;
  if (GENERATORS[s] && !GENERATORS[s].pack) return { kind: s, preset: {} };
  if (ALIAS[s]) return { kind: ALIAS[s][0], preset: { ...(ALIAS[s][1] || {}) } };
  for (const [kind, g] of Object.entries(GENERATORS)) {
    if (g.pack) continue;
    const p = g.params.find((q) => (q.key === 'archetype' || q.key === 'pattern') && q.options().some(([v]) => v === s));
    if (p) return { kind, preset: { [p.key]: s } };
  }
  return null;
}

/** Nur die Kartenart (siehe genAlias). */
export const genKind = (k) => genAlias(k)?.kind || null;

/** Beschreibung der Eckdaten für das Sprachmodell (englisch, Werte als Kennungen). */
export function genSchemaText() {
  return Object.entries(GENERATORS)
    .filter(([, g]) => !g.pack)
    .map(([k, g]) => `- "${k}": ${g.params.map((p) => `"${p.key}": ${p.type === 'range' ? `${p.min}..${p.max}` : p.type === 'text' ? 'text' : `${p.type === 'multi' ? 'up to 3 of ' : ''}${p.options().map(([v]) => v).join(' | ')}`}`).join(', ')}`)
    .join('\n');
}
