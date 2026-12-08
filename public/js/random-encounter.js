// Zufallsbegegnung ohne KI (Stegreif › Zufallsbegegnung würfeln): Gegner aus den Kreaturen der Kampagne, passend zu
// Gelände, Gruppenstufe und Schwierigkeit. Herausforderungsgrade und Ausbalancieren wie bei der KI-Zufallsbegegnung
// (encounter.js: crRange, balance). Läuft ohne Internet: Im Programm liegen keine SRD-Monsterwerte (nur deutsche Namen
// in monster-names-de.js, die Monster-Datenbank fragt Open5e im Internet) – gewürfelt wird deshalb nur aus den eigenen
// Kreaturen. Das Gelände erkennt eine Stichwortliste an Name, deutschem Namen und Typ. Ohne DOM.
import { tr } from './i18n.js';
import { balance, crRange, parseCr } from './encounter.js';
import { germanName } from './monster-names-de.js';

// Stichworte je Gelände (englisch wie im SRD, dazu deutsch für eigene Namen). Kurze Wörter (bis 3 Zeichen) und solche
// mit „=“ davor zählen nur als ganzes Wort, auch in der Mehrzahl („orc“, „Orks“ – nicht „sorcerer“; „=eule“ nicht in
// „Keule“), längere und solche mit „~“ davor auch mitten im Wort („Steppenwolf“, „Hügelriese“, „~bär“ in „Schwarzbär“).
const WORDS = {
  forest: ['wolf', 'wölf', 'bear', '~bär', 'boar', 'keiler', 'wildschwein', 'deer', 'hirsch', 'elk', 'elch', 'spider', 'spinne', 'owl', 'owlbear', 'eulenbär', '=eule', 'goblin', 'bugbear', 'grottenschrat', 'dryad', 'satyr', 'pixie', 'sprite', 'blink dog', 'blinkhund', 'ettercap', 'treant', 'baumhirte', 'blight', 'plage', 'centaur', 'zentaur', 'elf', 'elfe', 'fey', 'feenwesen', 'plant', 'pflanze', 'druid', 'werewolf', 'werwolf', 'worg', 'warg', 'panther', 'tiger', 'ape', '=affe', 'badger', 'dachs', 'unicorn', 'einhorn', 'wood', 'wald', 'scout', 'späher'],
  grassland: ['gnoll', 'hyena', 'hyäne', 'jackal', 'schakal', 'lion', 'löwe', 'horse', 'pferd', 'schlachtross', 'streitross', 'centaur', 'zentaur', 'orc', 'ork', 'ogre', 'oger', 'bandit', 'räuber', 'hobgoblin', 'elk', 'elch', 'eagle', 'adler', 'ankheg', 'bulette', 'cockatrice', 'kokatrix', 'vulture', 'geier', 'boar', 'wildschwein', 'griffon', 'greif', 'hippogriff', 'hippogreif', 'pegasus', 'wolf', 'goblin', 'tribal', 'stammes', 'berserker', 'scout', 'späher'],
  hills: ['ogre', 'oger', 'goblin', 'orc', 'ork', 'hill giant', 'hügelriese', 'giant', 'riese', 'wolf', 'eagle', 'adler', 'griffon', 'greif', 'hippogriff', 'hippogreif', 'bandit', 'räuber', 'werewolf', 'werwolf', 'dwarf', 'zwerg', 'worg', 'warg', 'bugbear', 'grottenschrat', 'hobgoblin', 'manticore', 'mantikor', 'wyvern', 'lindwurm', 'boar', 'berserker', 'troll'],
  mountain: ['giant', 'riese', 'eagle', 'adler', 'griffon', 'greif', 'wyvern', 'lindwurm', 'roc', 'harpy', 'harpyie', 'orc', 'ork', 'goat', 'ziege', 'ogre', 'oger', 'troll', 'dragon', 'drache', 'stone', 'stein', 'earth elemental', 'erdelementar', 'manticore', 'mantikor', 'peryton', 'gargoyle', 'gargyl', 'dwarf', 'zwerg', 'duergar', 'basilisk', 'chimera', 'chimäre', 'yeti'],
  swamp: ['lizard', 'echse', 'crocodile', 'krokodil', 'toad', 'kröte', 'frog', 'frosch', 'hag', 'vettel', 'bullywug', 'will-o', 'irrlicht', 'shambling', 'schlurf', 'troll', 'hydra', 'snake', 'schlange', 'constrictor', 'stirge', 'blutmücke', 'ghoul', 'ghul', 'zombie', 'black dragon', 'schwarzer drache', 'naga', 'ooze', 'schlick', 'schleim', 'pudding', 'swamp', 'sumpf', 'moor', 'mücke'],
  desert: ['scorpion', 'skorpion', 'snake', 'schlange', 'jackal', 'schakal', 'gnoll', 'mummy', 'mumie', 'lamia', 'sphinx', 'camel', 'kamel', 'vulture', 'geier', 'hyena', 'hyäne', 'blue dragon', 'blauer drache', 'yuan-ti', 'lizard', 'echse', 'dust', 'staub', 'fire elemental', 'feuerelementar', 'sand', 'efreeti', 'djinni', 'purple worm', 'purpurwurm', 'bandit', 'räuber'],
  arctic: ['winter wolf', 'winterwolf', 'polar', 'eisbär', 'eisriese', 'frostriese', 'yeti', 'remorhaz', 'frost', 'ice', 'eis', 'white dragon', 'weißer drache', 'mammoth', 'mammut', 'saber-tooth', 'säbelzahn', 'snow', 'schnee', 'wolf', 'orc', 'ork', 'troll', 'berserker', 'owl', '=eule'],
  coast: ['merfolk', 'meervolk', 'sahuagin', 'shark', '~hai', 'crab', 'krabbe', 'octopus', 'oktopus', 'kraken', 'krake', 'harpy', 'harpyie', 'pirate', 'pirat', 'plesiosaur', 'water elemental', 'wasserelementar', 'sea hag', 'seevettel', 'eel', 'aal', 'reef', 'riff', 'sea', 'meer', 'water', 'wasser', 'merrow', 'quipper', 'piranha', 'bandit', 'scout', 'späher'],
  underground: ['ooze', 'schlick', 'schleim', 'pudding', 'jelly', 'cube', 'würfel', 'kobold', 'goblin', 'drow', 'duergar', 'spider', 'spinne', 'grimlock', 'hook horror', 'carrion crawler', 'aaskriecher', 'mimic', 'mimik', 'rust monster', 'rostmonster', 'troglodyte', 'troglodyt', 'darkmantle', 'dunkelmantel', 'piercer', 'roper', 'mind flayer', 'gedankenschinder', 'bat', 'fledermaus', 'rat', 'ratte', 'umber hulk', 'gelatinous', 'gallert', 'myconid', 'cloaker', 'mantler', 'aberration', 'chuul', 'gibbering', 'brabbel', 'otyugh', 'bugbear', 'grottenschrat', 'minotaur', 'purple worm', 'purpurwurm', 'construct', 'konstrukt', 'animated', 'belebt', 'gnome', 'gnom', 'cave', 'höhle'],
  urban: ['bandit', 'räuber', 'thug', 'schläger', 'guard', 'wache', 'cultist', 'kultist', 'spy', 'spion', 'assassin', 'assassine', 'noble', 'adelig', 'veteran', 'knight', 'ritter', 'priest', 'priester', 'mage', 'magier', 'rat', 'ratte', 'wererat', 'werratte', 'doppelganger', 'doppelgänger', 'imp', 'commoner', 'bürger', 'acolyte', 'akolyth', 'gladiator', 'scout', 'späher', 'mastiff', 'dogge', 'cat', 'katze', 'thief', 'dieb', 'pirate', 'pirat', 'soldier', 'soldat', 'mob'],
  crypt: ['skeleton', 'skelett', 'zombie', 'ghoul', 'ghul', 'ghast', 'wight', 'grabunhold', 'wraith', 'todesalb', 'specter', 'spectre', 'gespenst', 'ghost', 'geist', 'mummy', 'mumie', 'vampire', 'vampir', 'banshee', 'shadow', 'schatten', 'undead', 'untot', 'cultist', 'kultist', 'rat', 'ratte', 'bat', 'fledermaus', '=lich', 'leichnam', 'crawling claw', 'necromancer', 'nekromant', 'grave', 'grab'],
};

/** Gelände zur Auswahl (Reihenfolge der Liste). */
export const TERRAINS = {
  any: () => tr('Beliebig'),
  forest: () => tr('Wald'),
  grassland: () => tr('Ebene & Grasland'),
  hills: () => tr('Hügel'),
  mountain: () => tr('Gebirge'),
  swamp: () => tr('Sumpf'),
  desert: () => tr('Wüste'),
  arctic: () => tr('Schnee & Eis'),
  coast: () => tr('Küste & Wasser'),
  underground: () => tr('Höhle & Dungeon'),
  urban: () => tr('Stadt & Straße'),
  crypt: () => tr('Gruft & Friedhof'),
};

const norm = (s) => String(s || '').toLowerCase();
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
/** Stelle, an der das Stichwort im Text steht (-1: gar nicht). */
const wordAt = (text, w) => {
  const whole = w.startsWith('=') || (w.length <= 3 && !w.startsWith('~'));
  const word = w.replace(/^[=~]/, '');
  if (!whole) return text.indexOf(word);
  const m = new RegExp(`(^|[^a-zäöüß])${esc(word)}(s|es|e|en|n)?(?=[^a-zäöüß]|$)`).exec(text);
  return m ? m.index + m[1].length : -1;
};
const hasWord = (text, w) => wordAt(text, w) >= 0;

/** Gelände, zu denen eine Kreatur passt (Menge der Schlüssel; leer = kein festes Gelände erkennbar). */
export function terrainsOf(c) {
  const text = [c?.name, germanName(c?.name), c?.type].map(norm).join(' | ');
  const out = new Set();
  for (const [key, words] of Object.entries(WORDS)) if (words.some((w) => hasWord(text, w))) out.add(key);
  return out;
}

// Ortsangaben (Kartenname) → Gelände; die erste passende Zeile gilt
const PLACE_HINTS = [
  ['crypt', ['gruft', 'friedhof', 'krypt', 'katakomb', 'crypt', 'tomb', 'grave', 'catacomb', 'cemetery', 'mausoleum']],
  ['underground', ['höhle', 'dungeon', 'mine', 'bergwerk', 'unterreich', 'kanal', 'keller', 'verlies', 'cave', 'cavern', 'underdark', 'sewer', 'cellar', 'grotte', 'grotto']],
  ['swamp', ['sumpf', 'moor', 'marsch', 'swamp', 'marsh', 'bog', 'fen']],
  ['desert', ['wüste', 'oase', 'düne', 'desert', 'oasis', 'dune']],
  ['arctic', ['schnee', 'eis', 'gletscher', 'tundra', 'snow', 'ice', 'glacier', 'frost']],
  ['coast', ['küste', 'strand', 'hafen', 'meer', 'schiff', 'riff', 'coast', 'beach', 'harbour', 'harbor', 'ship', 'reef', 'sea', 'pier', 'steg']],
  ['mountain', ['gebirge', '=berg', 'bergpass', '=pass', 'gipfel', 'mountain', 'peak', 'cliff', 'klippe']],
  ['hills', ['hügel', 'hill']],
  ['forest', ['wald', 'lichtung', 'hain', 'forest', 'wood', 'clearing', 'grove', 'jungle', 'dschungel']],
  ['urban', ['stadt', 'dorf', 'markt', 'gasse', 'viertel', 'taverne', 'gasthof', 'burg', 'town', 'city', 'village', 'market', 'street', 'alley', 'tavern', 'inn', 'castle']],
  ['grassland', ['ebene', 'steppe', 'wiese', 'feld', 'straße', 'plain', 'meadow', 'grass', 'field', 'road', 'savanna']],
];

/**
 * Fundstelle eines Ortsstichworts: { at, head } – head: Das Stichwort beginnt ein Wort („village“, „Dorf|platz“,
 * „Wald|lichtung“), statt nur hinten in einem Namen zu stecken („Mist|moor“, „Nebel|moor“).
 */
function placeMatch(text, w) {
  const at = wordAt(text, w);
  if (at < 0) return null;
  const word = w.replace(/^[=~]/, '');
  const m = new RegExp(`(^|[^a-zäöüß])${esc(word)}`).exec(text);
  return m ? { at: m.index + m[1].length, head: true } : { at, head: false };
}

/**
 * Gelände aus einem Text (z.B. dem Namen der Karte auf dem Tisch) erraten; 'any', wenn nichts passt. Ein Stichwort am
 * Wortanfang geht einem vor, das nur hinten in einem Namen steckt („Mistmoor village square“ ist ein Dorf: „village“
 * zählt vor „moor“ in „Mistmoor“); sonst zählt das Stichwort, das am weitesten vorn steht („Dorfplatz von Nebelmoor“
 * ist ein Dorf, kein Moor), bei Gleichstand die Liste.
 */
export function terrainFromText(text) {
  const t = norm(text);
  if (!t) return 'any';
  let best = null;
  for (const [key, words] of PLACE_HINTS) {
    for (const w of words) {
      const m = placeMatch(t, w);
      if (!m) continue;
      if (!best || (m.head && !best.head) || (m.head === best.head && m.at < best.at)) best = { key, ...m };
    }
  }
  return best?.key || 'any';
}

/** Mischen (Fisher–Yates) mit eigener Zufallsquelle (Tests: fester Ablauf). */
function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Zufallsbegegnung würfeln. creatures: Kreaturen der Kampagne (Objekt oder Liste), levels: Stufen der Gruppe,
 * target: 'easy' | 'medium' | 'hard' | 'deadly', terrain: Schlüssel aus TERRAINS, rand: Zufallsquelle (0 ≤ x < 1).
 * Rückgabe: { items: [{ creatureId, name, cr, count }], result (evaluate), fits, fit, range: [min, max], counts }
 * fit: 'terrain' (passt zum Gelände), 'any' (Gelände beliebig), 'neutral' (keine passt zum Gelände – Kreaturen ohne
 * festes Gelände), 'other' (nur Kreaturen anderer Gelände), 'none' (keine passende Stufe – items ist leer).
 * counts: { withCr: Kreaturen mit Herausforderungsgrad, inRange: davon in der passenden Spanne, pool: gewürfelt aus }.
 */
export function rollEncounter(creatures, { levels, target = 'medium', terrain = 'any', rand = Math.random } = {}) {
  const lv = (levels || []).length ? levels : [1, 1, 1, 1];
  const [min, max] = crRange(lv, target);
  const all = Array.isArray(creatures) ? creatures : Object.values(creatures || {});
  const withCr = all.filter((c) => c && c.kind !== 'npc' && parseCr(c.cr) != null);
  const inRange = withCr.filter((c) => parseCr(c.cr) >= min && parseCr(c.cr) <= max);
  let pool = inRange;
  let fit = 'any';
  if (terrain && terrain !== 'any') {
    const exact = inRange.filter((c) => terrainsOf(c).has(terrain));
    const neutral = inRange.filter((c) => !terrainsOf(c).size);
    if (exact.length) [pool, fit] = [exact, 'terrain'];
    else if (neutral.length) [pool, fit] = [neutral, 'neutral'];
    else fit = 'other';
  }
  const counts = { withCr: withCr.length, inRange: inRange.length, pool: pool.length };
  if (!pool.length) return { items: [], result: null, fits: false, fit: 'none', range: [min, max], counts };
  // 1 bis 3 Arten (meist eine Gruppe mit Anführer oder Begleitern), Anzahl danach auf die Schwierigkeit gebracht
  const mixed = shuffle(pool, rand);
  const n = Math.min(mixed.length, 1 + (rand() < 0.55 ? 1 : 0) + (rand() < 0.2 ? 1 : 0));
  const pick = (c) => ({ creatureId: c.id, name: c.name, cr: c.cr });
  const items = mixed.slice(0, n).map((c) => ({ ...pick(c), count: 1 + Math.floor(rand() * 3) }));
  const b = balance(items, lv, target, mixed.slice(n).map(pick));
  return { items: b.items, result: b.result, fits: b.fits, fit, range: [min, max], counts };
}
