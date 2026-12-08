// Regionalkarte: Namen für Orte, Flüsse, Wälder, Gebirge, Landstriche und Meere – deutsch oder englisch, aus Silben-
// und Worttafeln, die mittelalterlich-fantastisch klingen. Gleicher Startwert ergibt dieselben Namen. Eigenes Modul,
// damit später auch eine KI die Namen liefern kann: makeNamer() gibt ein Objekt mit denselben Methoden zurück, das
// sich durch eine eigene Liste ersetzen lässt (siehe namesFrom).
import { rng } from '../mb-geom.js';

const DE = {
  stem: ['Alten', 'Bären', 'Birken', 'Eich', 'Eschen', 'Erlen', 'Falken', 'Fels', 'Frei', 'Gold', 'Grün', 'Hagen', 'Hasel', 'Hohen', 'Kalten', 'Kirch', 'Königs', 'Linden', 'Marien', 'Mühl', 'Neu', 'Raben', 'Rosen', 'Roth', 'Salz', 'Schön', 'Schwarzen', 'Stein', 'Sonnen', 'Tannen', 'Weiden', 'Weißen', 'Wolfs', 'Buchen', 'Eisen', 'Hirsch', 'Kranich', 'Lerchen', 'Moos', 'Ried', 'Schwanen', 'Silber', 'Dornen', 'Greifen', 'Adler', 'Nebel', 'Brunn', 'Hasen'],
  // erfundene Silben: alt und fremd genug für eine Fantasywelt, aber deutsch aussprechbar
  syl1: ['Al', 'Bal', 'Bren', 'Dar', 'Dorn', 'El', 'Eld', 'Gund', 'Hal', 'Hel', 'Hun', 'Il', 'Is', 'Kar', 'Kel', 'Lan', 'Lod', 'Mar', 'Mel', 'Nor', 'Od', 'Ost', 'Ran', 'Ren', 'Sig', 'Thur', 'Ul', 'Wal', 'Wen', 'Wer', 'Wil', 'Gar', 'Brann', 'Ask', 'Rhed', 'Stav', 'Tor', 'Har'],
  syl2: ['', '', '', 'en', 'el', 'er', 'in', 'an', 'ing', 'ol', 'ar', 'is'],
  suf: ['dorf', 'heim', 'hausen', 'bach', 'feld', 'berg', 'stein', 'au', 'ingen', 'stedt', 'rode', 'hof', 'tal', 'born', 'hagen', 'leben', 'wang', 'kirchen', 'lingen', 'stätt', 'wald', 'brunn', 'weiler', 'grund'],
  town: ['burg', 'stadt', 'berg', 'stein', 'heim', 'feld', 'au', 'hausen', 'ingen'],
  ford: ['furt'],
  bridge: ['brück', 'brücken'],
  mouth: ['münde', 'hafen', 'siel'],
  coast: ['hafen', 'sund', 'wik', 'strand'],
  pass: ['klause', 'tor', 'paß'],
  river: ['a', 'e', 'er', 'ach', 'au', 'ra', 'el', 'is', 'ne', 'ar'],
  brook: ['bach', 'bach', 'graben', 'fließ', 'born'],
  forest: ['wald', 'forst', 'holz', 'hain', 'wald', 'tann'],
  forestAdj: ['Dunkel', 'Schwarz', 'Tief', 'Alt', 'Grau', 'Finster', 'Hoch', 'Wild', 'Moos', 'Nebel', 'Eichen', 'Tannen', 'Buchen', 'Hexen', 'Wolfs', 'Elfen'],
  range: ['gebirge', 'berge', 'kamm', 'zacken', 'höhen', 'alpen', 'wand'],
  rangeAdj: ['Grauen', 'Eisernen', 'Weißen', 'Roten', 'Schwarzen', 'Hohen', 'Kalten', 'Wolkigen', 'Zerrissenen', 'Silbernen', 'Stillen', 'Drachen'],
  hills: ['höhen', 'hügel', 'buckel', 'leiten', 'heide'],
  marsh: ['moor', 'bruch', 'sumpf', 'fenn', 'ried'],
  desert: ['wüste', 'öde', 'sande', 'steppe'],
  lake: ['see', 'see', 'weiher', 'meer'],
  sea: ['meer', 'see', 'sund'],
  seaAdj: ['Graue', 'Stille', 'Dunkle', 'Kalte', 'Silberne', 'Weite', 'Neblige'],
  seaStem: ['Nebel', 'Sturm', 'Bernstein', 'Salz', 'Perlen', 'Wal', 'Möwen'],
  saint: ['Ansgar', 'Benno', 'Gallus', 'Hildegard', 'Kilian', 'Lioba', 'Odilia', 'Severin', 'Ulrich', 'Walburga', 'Wendelin', 'Gertrud', 'Bonifaz', 'Ottilie', 'Florian', 'Agnes'],
  innA: ['Grünen', 'Goldenen', 'Roten', 'Schwarzen', 'Weißen', 'Lahmen', 'Lustigen', 'Alten', 'Blauen', 'Silbernen'],
  innB: ['Drachen', 'Hirsch', 'Ochsen', 'Löwen', 'Adler', 'Krug', 'Hahn', 'Bären', 'Eber', 'Greif', 'Schwan', 'Hund'],
};

const EN = {
  stem: ['Ash', 'Black', 'Bram', 'Brook', 'Cold', 'Crow', 'Elder', 'Fair', 'Fern', 'Gold', 'Green', 'Grey', 'Hawk', 'High', 'Holly', 'Kings', 'Long', 'Mill', 'Moor', 'North', 'Oak', 'Raven', 'Red', 'Rose', 'Salt', 'Silver', 'Stone', 'Thorn', 'Water', 'West', 'White', 'Wolf', 'Wych', 'Alder', 'Birch', 'Hart', 'Hazel', 'Iron', 'Lark', 'Marsh', 'Swan', 'Willow', 'Briar', 'Fox', 'Elm', 'Mist', 'Wren', 'East'],
  syl1: ['Ald', 'Bar', 'Bel', 'Cal', 'Dor', 'Dun', 'Ell', 'Gar', 'Hal', 'Ken', 'Lan', 'Mor', 'Pen', 'Ros', 'Tam', 'Wen', 'Har', 'Eld', 'Ash', 'Brin', 'Cor', 'Fal', 'Gal', 'Hel', 'Ith', 'Kel', 'Lor', 'Myr', 'Nor', 'Os', 'Ryn', 'Sel', 'Tor', 'Ul', 'Vor', 'Wyn', 'Thal', 'Bryn'],
  syl2: ['', '', '', 'en', 'el', 'er', 'in', 'an', 'ing', 'ow', 'ar', 'is'],
  suf: ['ton', 'by', 'ham', 'wick', 'stead', 'thorpe', 'wood', 'field', 'dale', 'ley', 'well', 'worth', 'burn', 'hurst', 'combe', 'holt', 'den', 'cote', 'stow', 'bury', 'hill', 'wold', 'more', 'hay'],
  town: ['bury', 'ton', 'ham', 'cester', 'borough', 'wick', 'hold', 'stead', 'gate'],
  ford: ['ford'],
  bridge: ['bridge', 'bridge'],
  mouth: ['mouth', 'port', 'haven'],
  coast: ['port', 'haven', 'wick', 'strand'],
  pass: ['gate', 'pass', 'notch'],
  river: ['a', 'e', 'er', 'en', 'ow', 'ey', 'an', 'is', 'el', 'on'],
  brook: ['brook', 'beck', 'burn', 'water', 'rill'],
  forest: ['wood', 'wood', 'weald', 'holt', 'forest', 'shaw'],
  forestAdj: ['Dark', 'Black', 'Deep', 'Old', 'Grey', 'Gloom', 'High', 'Wild', 'Moss', 'Mist', 'Oak', 'Pine', 'Beech', 'Witch', 'Wolf', 'Elf'],
  range: ['Mountains', 'Peaks', 'Fells', 'Range', 'Crags', 'Heights', 'Spires'],
  rangeAdj: ['Grey', 'Iron', 'White', 'Red', 'Black', 'High', 'Cold', 'Cloud', 'Broken', 'Silver', 'Silent', 'Dragon'],
  hills: ['Hills', 'Downs', 'Wolds', 'Heights', 'Knolls'],
  marsh: ['Fen', 'Marsh', 'Moss', 'Mire', 'Carr'],
  desert: ['Waste', 'Sands', 'Barrens', 'Steppe'],
  lake: ['Mere', 'Water', 'Lake'],
  sea: ['Sea', 'Sea', 'Sound'],
  seaAdj: ['Grey', 'Still', 'Misty', 'Stormy', 'Amber', 'Salt', 'Pearl', 'Dark', 'Cold', 'Silver'],
  saint: ['Aldhelm', 'Bede', 'Brigid', 'Cuthbert', 'Dunstan', 'Edmund', 'Hilda', 'Oswald', 'Swithun', 'Wilfrid', 'Etheldreda', 'Chad', 'Aidan', 'Frideswide', 'Guthlac', 'Werburgh'],
  innA: ['Green', 'Golden', 'Red', 'Black', 'White', 'Lame', 'Merry', 'Old', 'Blue', 'Silver'],
  innB: ['Dragon', 'Hart', 'Ox', 'Lion', 'Eagle', 'Flagon', 'Cockerel', 'Bear', 'Boar', 'Griffin', 'Swan', 'Hound'],
};

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Doppelte Buchstaben an der Fuge glätten (Eichhagen bleibt, „Steinnau“ → „Steinau“)
const join = (a, b) => (a.slice(-1).toLowerCase() === b.charAt(0) && a.slice(-2, -1).toLowerCase() === b.charAt(0) ? a + b.slice(1) : a.slice(-1).toLowerCase() === b.charAt(0) && /[aeiouäöü]/.test(b.charAt(0)) ? a + b.slice(1) : a + b);

/**
 * Namensgeber für eine Karte. seed: Startwert, lang: 'de' oder 'en' (sonst Englisch). Alle Methoden liefern fertige
 * Beschriftungen; kein Name kommt zweimal vor.
 */
export function makeNamer(seed, lang = 'en') {
  const P = rng(((seed >>> 0) ^ 0x5bd1e995) >>> 0);
  const de = lang === 'de';
  const T = de ? DE : EN;
  const used = new Set();
  const uniq = (make) => {
    for (let k = 0; k < 40; k++) {
      const s = make();
      if (!used.has(s)) {
        used.add(s);
        return s;
      }
    }
    const s = `${make()} ${['II', 'III', 'IV'][P.int(3)]}`;
    used.add(s);
    return s;
  };
  // Stamm: echtes Wort (Eichen-, Raven-) oder erfundene Silbe (Gund-, Thal-)
  const stem = () => (P.R() < 0.55 ? P.pick(T.stem) : P.pick(T.syl1) + P.pick(T.syl2));
  const word = (suf) => {
    const s = stem();
    return cap(join(s, P.pick(suf)));
  };
  // Grundwort eines Orts, das andere Namen aufgreifen (Burg Eichstein über Eichdorf)
  const core = () => (P.R() < 0.5 ? P.pick(T.syl1) + P.pick(T.syl2) : P.pick(T.stem));
  return {
    lang: de ? 'de' : 'en',
    /** Ort: rank village|small|medium|large|hamlet, site: ford|bridge|mouth|coast|pass|plain|river|hill. */
    settlement(rank = 'village', site = 'plain') {
      return uniq(() => {
        const r = P.R();
        if (site === 'ford' && r < 0.22) return word(T.ford);
        if (site === 'bridge' && r < 0.16) return word(T.bridge);
        if (site === 'mouth' && r < 0.5) return word(T.mouth);
        if (site === 'coast' && r < 0.35) return word(T.coast);
        if (site === 'pass' && r < 0.4) return word(T.pass);
        if ((rank === 'medium' || rank === 'large') && r < 0.7) return word(T.town);
        if (rank === 'hamlet') return word(de ? ['weiler', 'hof', 'rode', 'hausen', 'au'] : ['cote', 'thorpe', 'stead', 'end', 'hay']);
        return word(T.suf);
      });
    },
    /** Fluss: big = Hauptfluss (kurzer, alter Name), sonst Bach. */
    river(big = true) {
      return uniq(() => {
        if (big) {
          const n = cap(P.pick(T.syl1).toLowerCase() + P.pick(T.river));
          return de ? n : P.R() < 0.6 ? `River ${n}` : `The ${n}`;
        }
        const n = word(T.brook);
        return de ? n : n;
      });
    },
    forest() {
      return uniq(() => {
        const r = P.R();
        if (de) return r < 0.6 ? cap(join(P.pick(T.forestAdj), P.pick(T.forest))) : r < 0.85 ? `${word(T.forest)}` : `${cap(core())}er ${P.pick(['Wald', 'Forst', 'Hain'])}`;
        return r < 0.45 ? `The ${P.pick(T.forestAdj)}${P.pick(['wood', 'weald', 'holt'])}` : r < 0.75 ? `${cap(core())} ${P.pick(['Wood', 'Forest', 'Weald'])}` : `Forest of ${cap(core())}`;
      });
    },
    range() {
      return uniq(() => {
        const r = P.R();
        if (de) return r < 0.55 ? `Die ${P.pick(T.rangeAdj)} ${P.pick(['Berge', 'Zacken', 'Höhen', 'Gipfel'])}` : cap(join(core(), P.pick(T.range)));
        return r < 0.55 ? `The ${P.pick(T.rangeAdj)} ${P.pick(T.range)}` : `The ${cap(core())} ${P.pick(T.range)}`;
      });
    },
    hills() {
      return uniq(() => (de ? cap(join(core(), P.pick(T.hills))) : `The ${cap(core())} ${P.pick(T.hills)}`));
    },
    marsh() {
      return uniq(() => (de ? cap(join(stem(), P.pick(T.marsh))) : P.R() < 0.5 ? `${cap(core())} ${P.pick(T.marsh)}` : `The ${P.pick(T.stem)} ${P.pick(T.marsh)}`));
    },
    desert() {
      return uniq(() => (de ? (P.R() < 0.5 ? `${P.pick(['Rote', 'Gelbe', 'Brennende', 'Stille', 'Weiße'])} ${cap(P.pick(T.desert))}` : cap(join(core(), P.pick(T.desert)))) : `The ${P.pick(['Red', 'Yellow', 'Burning', 'Silent', 'White'])} ${P.pick(T.desert)}`));
    },
    lake() {
      return uniq(() => (de ? cap(join(stem(), P.pick(T.lake))) : P.R() < 0.5 ? `Lake ${cap(core())}` : `${cap(stem())}${P.pick(['mere', ' Water', 'mere'])}`));
    },
    sea(kind = 'sea') {
      return uniq(() => {
        const r = P.R();
        if (kind === 'bay') return de ? (r < 0.5 ? `Bucht von ${cap(core())}` : cap(join(core(), P.pick(['bucht', 'förde', 'bai'])))) : r < 0.5 ? `Bay of ${cap(core())}` : `${cap(core())} Bay`;
        if (de) return r < 0.25 ? `${P.pick(T.seaAdj)} See` : r < 0.45 ? `${P.pick(T.seaStem)}${P.pick(['meer', 'see'])}` : r < 0.7 ? cap(join(core(), P.pick(T.sea))) : `Meer von ${cap(core())}`;
        return r < 0.4 ? `The ${P.pick(T.seaAdj)} Sea` : r < 0.7 ? `${cap(core())} ${P.pick(T.sea)}` : `Sea of ${cap(core())}`;
      });
    },
    /** Landstrich: kind local|county|realm|duchy|march|free. */
    region(kind = 'realm', base) {
      return uniq(() => {
        const b = base || cap(core());
        const D = { local: [`${b}tal`, `Mark ${b}`, `${b}er Land`], county: [`Grafschaft ${b}`, `${b}gau`], realm: [`Königreich ${b}`, `Reich ${b}`], duchy: [`Herzogtum ${b}`, `Fürstentum ${b}`], march: [`Mark ${b}`, `${b}mark`], free: [`Freie Städte von ${b}`, `Bund von ${b}`] };
        const E = { local: [`${b} Vale`, `The ${b} March`, `${b}dale`], county: [`County of ${b}`, `${b}shire`], realm: [`Kingdom of ${b}`, `Realm of ${b}`], duchy: [`Duchy of ${b}`, `Principality of ${b}`], march: [`The ${b} March`, `${b} Marches`], free: [`Free Cities of ${b}`, `League of ${b}`] };
        return P.pick((de ? D : E)[kind] || (de ? D.realm : E.realm));
      });
    },
    /** Name einer Elfenstadt, Zwergenstadt oder eines Orklagers (eigene Lautgestalt, in beiden Sprachen gleich). */
    culture(kind) {
      return uniq(() => {
        if (kind === 'elf') return cap(P.pick(['ael', 'ith', 'lor', 'sil', 'thal', 'cael', 'eryn', 'nim', 'lin', 'ar']) + P.pick(['ien', 'ondel', 'adel', 'iel', 'oril', 'anor', 'wen', 'dris']));
        if (kind === 'dwarf') return cap(P.pick(['khaz', 'dur', 'bar', 'grim', 'thor', 'kar', 'dvar', 'gund']) + P.pick(['dum', 'ak', 'grund', 'heim', 'bor', 'zul', 'dor']));
        return `${cap(P.pick(['ruk', 'gash', 'mor', 'ugl', 'krag', 'zug', 'grot', 'snag']))} ${cap(P.pick(['ramur', 'gor', 'thak', 'bur', 'naz', 'dush', 'kul']))}`;
      });
    },
    /** Name eines Erdteils oder Kartentitel. */
    land() {
      return uniq(() => cap(P.pick(T.syl1).toLowerCase() + P.pick(['ia', 'or', 'ion', 'heim', 'land', 'mar', 'dor', 'ara', 'enn'])));
    },
    /** Burgen, Klöster und besondere Orte: kind castle|monastery|ruin|tower|lighthouse|dungeon|lair|shrine|stones|mine|camp|inn|battle|pass|fort. */
    place(kind, near) {
      return uniq(() => {
        const n = near || cap(core());
        const s = P.pick(T.saint);
        const D = {
          castle: [`Burg ${cap(join(core(), P.pick(['stein', 'fels', 'eck', 'burg', 'hagen'])))}`, `Burg ${n}`, `Schloss ${n}`],
          fort: [`Feste ${n}`, `Wachfeste ${cap(core())}`, `Grenzburg ${n}`],
          monastery: [`Kloster St. ${s}`, `Abtei ${n}`, `Kloster ${n}`],
          ruin: [`Ruine ${cap(core())}`, `Alte Feste ${cap(core())}`, `Trümmer von ${cap(core())}`],
          tower: [`${cap(core())}turm`, `Wachturm ${cap(core())}`, `Turm des ${P.pick(['Magiers', 'Sehers', 'Alchimisten', 'Grafen'])}`],
          lighthouse: [`Leuchtturm ${cap(core())}`, `${cap(core())}feuer`],
          dungeon: [`Höhlen von ${cap(core())}`, `Grotte ${cap(core())}`, `Gewölbe von ${cap(core())}`, `Die Tiefen von ${cap(core())}`],
          lair: [`Drachenhort`, `Wyrmhort ${cap(core())}`, `Lindwurmhöhle`, `Trollgrube`, `Bestienbau ${cap(core())}`],
          shrine: [`Schrein der ${P.pick(['Mondgöttin', 'Quelle', 'Mutter', 'Sterne', 'Ahnen'])}`, `Kapelle St. ${s}`, `Heiliger Born`],
          stones: [`Steinkreis ${cap(core())}`, `Die ${P.pick(['Wächter', 'Tänzer', 'Alten', 'Neun Steine'])}`, `Hünensteine`],
          mine: [`${cap(core())}grube`, `Mine ${cap(core())}`, `${P.pick(['Silber', 'Eisen', 'Zinn', 'Kupfer'])}mine`],
          camp: [`${cap(core())}lager`, `Räuberlager`, `Holzfällerlager`],
          inn: [`Gasthaus Zum ${P.pick(T.innA)} ${P.pick(T.innB)}`, `Herberge ${cap(core())}`],
          battle: [`Schlachtfeld von ${cap(core())}`, `${cap(core())}er Feld`],
          pass: [`${cap(core())}pass`, `${cap(core())}joch`, `${cap(core())}klause`],
          crater: [`${cap(core())}krater`, `Sternenfall`, `Der Schlund von ${cap(core())}`],
          mill: [`${cap(core())}mühle`, `Mühle ${cap(core())}`],
        };
        const E = {
          castle: [`${cap(join(core(), P.pick(['stone', 'crag', 'keep', 'hold', 'guard'])))}`, `${n} Castle`, `Castle ${n}`],
          fort: [`Fort ${n}`, `${cap(core())} Watch`, `${n} Garrison`],
          monastery: [`St ${s}'s Abbey`, `${n} Priory`, `${n} Abbey`],
          ruin: [`Ruins of ${cap(core())}`, `Old ${cap(core())}`, `${cap(core())} Ruins`],
          tower: [`${cap(core())} Tower`, `${cap(core())} Watchtower`, `The ${P.pick(['Wizard', 'Seer', 'Alchemist', 'Hermit'])}'s Tower`],
          lighthouse: [`${cap(core())} Light`, `${cap(core())} Lighthouse`],
          dungeon: [`Caves of ${cap(core())}`, `${cap(core())} Grotto`, `Vaults of ${cap(core())}`, `The Deeps of ${cap(core())}`],
          lair: [`Dragon's Hoard`, `Wyrm's Lair`, `The ${cap(core())} Den`, `Troll Hole`, `Beast Barrow`],
          shrine: [`Shrine of the ${P.pick(['Moon', 'Spring', 'Mother', 'Stars', 'Ancestors'])}`, `St ${s}'s Chapel`, `Holy Well`],
          stones: [`${cap(core())} Stones`, `The ${P.pick(['Watchers', 'Dancers', 'Old Men', 'Nine Stones'])}`, `Giant's Ring`],
          mine: [`${cap(core())} Mine`, `${P.pick(['Silver', 'Iron', 'Tin', 'Copper'])} Delve`, `${cap(core())} Pits`],
          camp: [`${cap(core())} Camp`, `Outlaw Camp`, `Woodcutters' Camp`],
          inn: [`The ${P.pick(T.innA)} ${P.pick(T.innB)}`, `${cap(core())} Inn`],
          battle: [`Field of ${cap(core())}`, `${cap(core())} Field`],
          pass: [`${cap(core())} Pass`, `${cap(core())} Gap`, `${cap(core())} Notch`],
          crater: [`${cap(core())} Crater`, `Starfall`, `The Maw of ${cap(core())}`],
          mill: [`${cap(core())} Mill`, `Old ${cap(core())} Mill`],
        };
        return P.pick((de ? D : E)[kind] || (de ? D.ruin : E.ruin));
      });
    },
  };
}

/**
 * Namen aus einer fertigen Liste (z. B. von der KI) vor die erzeugten setzen: list = { settlements: [], rivers: [],
 * forests: [], ranges: [], seas: [], regions: [], title } – was fehlt, erzeugt namer.
 */
export function namesFrom(list, namer) {
  const take = (k) => (Array.isArray(list?.[k]) ? list[k].filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim().slice(0, 40)) : []);
  const q = { settlement: take('settlements'), river: take('rivers'), forest: take('forests'), range: take('ranges'), sea: take('seas'), region: take('regions') };
  const out = { ...namer };
  for (const [k, arr] of Object.entries(q)) if (arr.length) out[k] = (...a) => (arr.length ? arr.shift() : namer[k](...a));
  return out;
}
