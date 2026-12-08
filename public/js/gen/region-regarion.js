// Feste Beschreibung der Reisekarte des Kontinents „Regarion“ (bemalter Stil) mit dem Stadtstaat Elfen Lande im Westen:
// Küste im Südwesten und Süden, großer See rechts der
// Mitte mit Seeschlange, verschneites Gebirge mit Höhle und Bergsee oben links (Drache darüber), Schnee und Nebel oben,
// darunter ein Band Ödnis mit kahlen Bäumen, gelbgrüne Sumpfheide unten rechts. Koordinaten in Pixeln eines Bildes von
// 2212 × 1659 (ref); buildSketch streckt sie auf die Karte. Gebaut wird mit regarion({ seed, uid, lang }).
import { buildSketch } from './region-sketch.js';

const S = (de, en) => ({ de, en });

export const REGARION = {
  ref: [2212, 1659],
  cols: 68,
  rows: 51,
  scale: 'realm',
  style: 'illustrated',
  seed: 4711,
  title: 'Regarion',
  // dezente Grenze um den Stadtstaat Elfen Lande (vom Kartenrand bis zur Küste)
  borders: [[[-30, 650], [120, 660], [260, 690], [372, 760], [420, 880], [410, 1010], [352, 1110], [300, 1200], [268, 1250]]],
  sea: [[-40, 1062], [100, 1108], [190, 1178], [262, 1238], [334, 1290], [420, 1338], [482, 1388], [526, 1432], [600, 1488], [700, 1502], [820, 1490], [960, 1494], [1100, 1506], [1250, 1516], [1338, 1546], [1420, 1562], [1500, 1556], [1580, 1546], [1650, 1536], [1722, 1566], [1800, 1612], [1840, 1700], [-40, 1700]],
  lakes: [
    // großer See
    { pts: [[1216, 656], [1266, 628], [1332, 632], [1386, 655], [1442, 668], [1500, 690], [1560, 700], [1612, 690], [1652, 730], [1700, 790], [1738, 850], [1742, 915], [1708, 955], [1678, 984], [1628, 1010], [1568, 1040], [1510, 1062], [1452, 1050], [1402, 1030], [1372, 1000], [1386, 950], [1372, 890], [1340, 840], [1290, 800], [1240, 762], [1214, 702]] },
    // Bergsee
    { pts: [[40, 300], [92, 284], [150, 290], [206, 302], [202, 340], [170, 370], [110, 378], [60, 360], [38, 330]] },
  ],
  rivers: [
    { id: 'A', r: [5, 9], name: S('Nebelbach', 'Mistbrook'), pts: [[190, 356], [300, 460], [420, 598], [500, 640], [620, 610], [740, 500], [860, 580], [960, 650], [1080, 700], [1230, 702]] },
    { id: 'B', r: [4, 5.5], join: 'A', pts: [[720, 280], [702, 380], [745, 495]] },
    { id: 'C', r: [7, 8], from: 'A', pts: [[872, 588], [1000, 592], [1150, 585], [1270, 600], [1370, 648]] },
    { id: 'D', r: [4, 5.5], join: 'A', pts: [[780, 830], [820, 760], [900, 690], [960, 652]] },
    { id: 'E', r: [6, 9], pts: [[1832, -20], [1790, 100], [1760, 230], [1720, 380], [1680, 520], [1620, 620], [1575, 712]] },
    { id: 'F', r: [5, 8], pts: [[2130, 640], [2080, 720], [2030, 820], [2040, 930], [2080, 1000], [1980, 1045], [1820, 1030], [1690, 978]] },
    { id: 'G', r: [9.5, 10], pts: [[1488, 1040], [1500, 1130], [1550, 1210], [1590, 1270], [1630, 1380], [1645, 1580]] },
    { id: 'H', r: [8.5, 10], name: S('Silberlauf', 'Silverrun'), pts: [[1385, 1022], [1200, 1035], [1090, 1045], [960, 1090], [880, 1140], [870, 1180], [950, 1160], [980, 1190], [920, 1250], [820, 1300], [700, 1360], [600, 1410], [520, 1470]] },
  ],
  grounds: [
    // Schnee und Nebel oben
    { g: 'snow', pts: [[-40, -40], [2252, -40], [2252, 100], [1900, 130], [1700, 120], [1500, 104], [1300, 124], [1100, 150], [900, 196], [720, 246], [560, 296], [420, 350], [300, 424], [200, 470], [100, 492], [-40, 500]] },
    // Ödnis darunter
    { g: 'ruin', pts: [[-40, 470], [140, 470], [300, 410], [460, 330], [640, 260], [880, 200], [1100, 168], [1320, 140], [1520, 126], [1720, 140], [1920, 150], [2252, 120], [2252, 310], [2060, 296], [1840, 300], [1640, 318], [1440, 334], [1280, 360], [1120, 420], [960, 480], [800, 520], [620, 556], [420, 572], [220, 566], [-40, 560]] },
    // gelbgrüne Heide mit Sumpf unten rechts
    { g: 'mud', pts: [[1770, 1700], [1792, 1500], [1840, 1360], [1950, 1252], [2080, 1182], [2252, 1150], [2252, 1700]] },
    // Fels unter den Gebirgen
    { g: 'ash', pts: [[-40, -40], [300, -40], [470, 230], [450, 300], [330, 300], [210, 260], [60, 250], [-40, 240]] },
    { g: 'gravel', pts: [[1880, 420], [1990, 380], [2120, 400], [2252, 470], [2252, 690], [2150, 690], [2040, 640], [1920, 600], [1870, 520]] },
  ],
  forests: [
    { kind: 'rgForest', trees: 'elf', pts: [[-40, 762], [120, 742], [262, 772], [342, 822], [362, 920], [332, 1040], [252, 1120], [120, 1150], [-40, 1112]] },
    { kind: 'rgPinewood', trees: 'pine', pts: [[1800, 662], [1900, 642], [2000, 690], [2080, 760], [2104, 860], [2040, 902], [1950, 884], [1860, 852], [1802, 782]] },
    { kind: 'rgForest', trees: 'mixed', pts: [[1520, 1074], [1650, 1052], [1800, 1080], [1902, 1132], [1950, 1250], [1850, 1332], [1700, 1362], [1600, 1302], [1540, 1200]] },
    { kind: 'rgForest', trees: 'mixed', pts: [[1160, 472], [1240, 462], [1290, 500], [1270, 548], [1190, 556], [1150, 520]] },
  ],
  // Gebirge als Ketten aus wenigen großen Massiven (vorne größer und tiefer, jedes deckt den Fuß des hinteren):
  // oben links ein Hauptmassiv mit vier kleiner werdenden Nachbarn bis zur Höhle; um die Bergstadt sechs braune Berge
  mountains: [
    ['mtn', 42, 118, 2.9, true, 10],
    ['mtn', 150, 138, 4.8, true, 6],
    ['mtn', 268, 200, 3.3, true, 7],
    ['mtn', 352, 236, 2.6, true, 9],
    ['mtn', 226, 262, 1.7, true, 8],
    ['mtn', 428, 270, 1.9, true, 11],
    ['mtn', 2098, 456, 3.2, false, 2],
    ['mtn', 1976, 470, 2.6, false, 0],
    ['mtn', 1914, 548, 2.0, false, 4],
    ['mtn', 2162, 556, 2.6, false, 5],
    ['mtn', 2150, 632, 1.6, false, 3],
    ['mtn', 1912, 628, 1.3, false, 1],
  ],
  places: [
    { id: 'elf', name: 'Elfen Lande', t: 'rgElfCity', x: 132, y: 892, s: 2.3, v: 1, culture: 'elf', banner: [172, 724], settle: { size: 'medium', site: 'plain', castle: 'none', roads: 2, wealth: 0.75, biome: 'magic' } },
    { id: 'bor', name: 'Borarim', t: 'rgCastle', x: 1060, y: 862, s: 5.4, v: 0, place: 'castle', banner: [1090, 770] },
    { id: 'ruk', name: 'Ruk Ramur', t: 'rgOrcCamp', x: 1120, y: 332, s: 2, place: 'orc_camp', banner: [1112, 268] },
    { id: 'berg', name: 'Bergstadt', t: 'rgDwarfHold', x: 2030, y: 552, s: 2.9, culture: 'dwarf', banner: [2008, 356], settle: { size: 'medium', site: 'spur', castle: 'corner', roads: 2, wealth: 0.65, biome: 'shire' } },
    { id: 'obl', name: 'Oblecks Fleck', t: 'rgVillage', x: 1962, y: 994, s: 6.2, v: 8, banner: [1965, 905], settle: { size: 'village', site: 'river', castle: 'none', roads: 3, wealth: 0.4, biome: 'meadow' } },
    { id: 'sta', name: 'Stahlheim', t: 'rgCity', x: 1412, y: 1210, s: 3.1, v: 0, banner: [1440, 1112], settle: { size: 'medium', site: 'river', castle: 'none', roads: 3, wealth: 0.6, biome: 'meadow' } },
    { id: 'wal', name: 'Walgard', t: 'rgCity', x: 640, y: 1468, s: 2.9, v: 2, banner: [652, 1374], settle: { size: 'medium', site: 'river', castle: 'none', roads: 2, wealth: 0.55, biome: 'meadow' } },
    // kleinere Orte
    { id: 'hof', name: S('Ellerhof', 'Alder Farm'), t: 'rgHamlet', x: 384, y: 984, s: 6, settle: { size: 'village', site: 'plain', castle: 'none', roads: 2, wealth: 0.3, biome: 'meadow' } },
    { id: 'inn', name: S('Gasthaus Zum Grauen Ochsen', 'The Grey Ox Inn'), t: 'rgInn', x: 772, y: 914, s: 2.2, place: 'inn' },
    { id: 'mill', name: S('Kehrmühle', 'Weir Mill'), t: 'rgMill', x: 1004, y: 1022, s: 2.2, place: 'mill' },
    { id: 'shrine', name: S('Schrein der Quelle', 'Shrine of the Spring'), t: 'rgShrine', x: 1522, y: 468, s: 2.2, place: 'shrine' },
    { id: 'birk', name: S('Birkenau', 'Birchmere'), t: 'rgHamlet', x: 1336, y: 566, s: 6.2, v: 4, settle: { size: 'village', site: 'plain', castle: 'none', roads: 2, wealth: 0.35, biome: 'meadow' } },
    { id: 'see', name: S('Seewinkel', 'Lakeside'), t: 'rgHamlet', x: 1806, y: 928, s: 6.2, v: 4, settle: { size: 'village', site: 'river', castle: 'none', roads: 2, wealth: 0.35, biome: 'meadow' } },
    { id: 'dorn', name: S('Dornfeld', 'Thornfield'), t: 'rgHamlet', x: 1286, y: 1268, s: 6, settle: { size: 'village', site: 'plain', castle: 'none', roads: 2, wealth: 0.3, biome: 'meadow' } },
    { id: 'weid', name: S('Weidenhof', 'Willow Farm'), t: 'rgHamlet', x: 902, y: 1448, s: 6, settle: { size: 'village', site: 'plain', castle: 'none', roads: 2, wealth: 0.3, biome: 'meadow' } },
    // Abenteuerorte
    { id: 't1', name: S('Nordwacht', 'North Watch'), t: 'rgTower', x: 1136, y: 466, s: 2.1, v: 0, place: 'tower' },
    { id: 't2', name: S('Westwacht', 'West Watch'), t: 'rgTower', x: 468, y: 856, s: 2.1, v: 0, place: 'tower' },
    { id: 'u1', name: S('Ruine Grauwacht', 'Greywatch Ruins'), t: 'rgRuin', x: 700, y: 722, s: 4, v: 0, place: 'ruin' },
    { id: 'u2', name: S('Trümmer von Harl', 'Ruins of Harl'), t: 'rgRuin', x: 1112, y: 1236, s: 4, v: 1, place: 'ruin' },
    { id: 'u3', name: S('Alte Feste', 'Old Keep'), t: 'rgRuin', x: 930, y: 468, s: 4, v: 2, place: 'ruin' },
    { id: 'u4', name: S('Steinmauern', 'Stonewalls'), t: 'rgRuin', x: 500, y: 1250, s: 4, v: 0, place: 'ruin' },
    { id: 'u5', name: S('Ruine Falkeneck', 'Falconcrag Ruins'), t: 'rgRuin', x: 1772, y: 568, s: 4, v: 1, place: 'ruin' },
    { id: 'u6', name: S('Verfallener Hof', 'Fallen Manor'), t: 'rgRuin', x: 1248, y: 1378, s: 4, v: 2, place: 'ruin' },
    { id: 'k1', name: S('Sternenfall', 'Starfall'), t: 'rgCrater', x: 1392, y: 458, s: 2.4, place: 'crater' },
    { id: 'k2', name: S('Der Schlund', 'The Maw'), t: 'rgCrater', x: 712, y: 968, s: 2.4, place: 'crater' },
    { id: 'c1', name: S('Die Neun Steine', 'The Nine Stones'), t: 'rgStones', x: 560, y: 826, s: 3, place: 'stones' },
    { id: 'c2', name: S('Hünenring', "Giant's Ring"), t: 'rgStones', x: 2010, y: 1290, s: 3, place: 'stones' },
    { id: 'camp', name: S('Räuberlager', 'Outlaw Camp'), t: 'rgCamp', x: 1722, y: 1098, s: 3.8, place: 'camp' },
    { id: 'lh', name: S('Südfeuer', 'Southlight'), t: 'rgTower', x: 1426, y: 1492, s: 4.2, v: 2, place: 'lighthouse' },
    { id: 'wreck', name: S('Wrack der Seemöwe', 'Wreck of the Gull'), t: 'rgWreck', x: 1452, y: 1606, s: 3, place: 'wreck' },
    { id: 'cave', name: S('Frosthöhle', 'Frost Cave'), t: 'rgCave', x: 306, y: 266, s: 2.8, place: 'dungeon' },
  ],
  deco: [
    // elfische Bauten rings um den großen Baum, im Wald verteilt
    { t: 'rgElfHome', x: 262, y: 772, s: 2.8, v: 1 },
    { t: 'rgElfHome', x: 34, y: 752, s: 2.6, v: 0 },
    { t: 'rgElfHome', x: 266, y: 968, s: 3.3, v: 2 },
    { t: 'rgElfHome', x: 84, y: 1070, s: 2.8, v: 3 },
    { t: 'rgDragon', x: 470, y: 178, s: 1.6 },
    { t: 'rgSeaMonster', x: 1522, y: 904, s: 2.2 },
    { t: 'rgShip', x: 400, y: 1505, s: 1.8 },
  ],
  roads: [
    { main: true, pts: ['elf', [250, 928], [330, 936], [450, 906], [600, 882], [700, 874], [850, 890], [980, 880], 'bor'] },
    { main: true, pts: ['bor', [1080, 792], [1085, 700], [1088, 620], [1110, 520], [1146, 470], [1150, 410], 'ruk'] },
    { main: true, pts: [[1144, 478], [1220, 500], [1300, 522], [1450, 550], [1600, 575], [1750, 600], [1900, 640], [1994, 646], 'berg'] },
    { main: true, pts: ['obl', [1965, 1045], [1945, 1105], [1820, 1150], [1700, 1200], [1585, 1265], [1500, 1268], 'sta'] },
    { main: true, pts: ['berg', [2050, 650], [2085, 725], [2140, 800], [2162, 900], [2140, 1000], [2066, 1088], [1948, 1108]] },
    { main: true, pts: ['bor', [1080, 960], [1085, 1040], [1056, 1140], [1040, 1225], [1090, 1305], [1250, 1318], [1420, 1290], 'sta'] },
    { main: true, pts: ['wal', [720, 1440], [850, 1402], [1000, 1362], [1150, 1335], [1252, 1318]] },
    // Wege zu den kleinen Orten, Pfade zwischen den elfischen Bauten
    { pts: [[150, 920], [205, 860], [248, 800]] },
    { pts: [[110, 915], [62, 850], [40, 785]] },
    { pts: [[150, 925], [200, 960], [245, 975]] },
    { pts: [[245, 985], [170, 1030], [95, 1065]] },
    { pts: [[70, 905], [55, 980], [80, 1055]] },
    { pts: ['hof', [392, 930]] },
    { pts: ['mill', [1082, 992]] },
    { pts: ['shrine', [1500, 520], [1520, 556]] },
    { pts: ['birk', [1312, 524]] },
    { pts: ['see', [1880, 958], 'obl'] },
    { pts: ['dorn', [1270, 1316]] },
    { pts: ['weid', [880, 1398]] },
    { pts: ['camp', [1740, 1180]] },
  ],
  fields: [
    [975, 914, 46, 16, -10], [1046, 946, 52, 18, 0], [1132, 912, 48, 16, 15], [1190, 914, 40, 14, 0], [1096, 970, 44, 16, -20], [984, 966, 40, 16, 10], [1186, 966, 42, 16, 0],
    [1364, 1258, 54, 18, 0], [1426, 1276, 30, 14, 0], [1500, 1274, 40, 16, 0], [1880, 992, 34, 16, -10], [1902, 1030, 30, 14, 8], [2030, 1010, 30, 14, 12], [1886, 958, 28, 13, -4],
  ],
  labels: [
    { text: S('Graue See', 'Grey Sea'), x: 250, y: 1392, size: 'l', rot: 33, tone: null },
    { text: S('Schlangensee', 'Serpent Lake'), x: 1560, y: 786, size: 'm', tone: null },
    { text: S('Gelbe Heide', 'Yellow Heath'), x: 2010, y: 1452, size: 'm', rot: -18 },
    { text: S('Ödmark', 'Wastemarch'), x: 1460, y: 228, size: 'm', rot: -4 },
    { text: S('Nebelgrenze', 'Mistmarch'), x: 1060, y: 66, size: 'm' },
    { text: S('Frostzinnen', 'Frostpeaks'), x: 640, y: 92, size: 's' },
  ],
  // Nebel im Norden und über der Ödnis: als Schleier über der Landschaft
  fog: [
    [1106, 287, 4.76, 1],
  ],
  furniture: [
    { t: 'rgCartouche', x: 236, y: 1582, s: 0.78, v: 1 },
    { t: 'rgCompass', x: 2110, y: 1560, s: 0.75 },
    { t: 'rgScale', x: 860, y: 1618, s: 0.8 },
  ],
  trees: { forest: 38, meadow: 0.035, size: 1.25 },
};

/** Szene „Regarion“ bauen. o: { seed, uid(), lang ('de' | 'en': Sprache der erfundenen Namen) }. */
export function regarion(o = {}) {
  return buildSketch(REGARION, o);
}
