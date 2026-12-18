// Example generator of the "Smelter Town" pack (Tabletop Forge asset packs, apiVersion 1).
//
// A lane of terraced houses running west to east. Some houses are smithies (furnished by the map builder with the
// built-in "smithy" theme), the others get living or storage rooms. The east end opens into the ironworks yard with
// the blast furnace, the casting bed and the slag heap of this pack; a toll barrier closes the west entrance.
//
// The script is a single ES module without imports. It runs in a sandboxed Web Worker: no network, no DOM, no access
// to the page. Everything it needs comes in through `api` (see docs/asset-packs.md, "Generator API").
// It returns { scene, rooms }: the scene in the map builder's format and the rooms to furnish by theme.

const SIZES = { S: [26, 18], M: [32, 22], L: [40, 26] };

export function generate(params, api) {
  const C = api.CELL; // 70 px = one 5-ft square
  const R = api.random; // seeded random source: R.R() in [0,1), R.int(n), R.pick(list), R.rnd(a, b)
  const [cols, rows] = SIZES[params.size] || SIZES.M;
  const scene = api.newScene(cols, rows, 'town');
  scene.time = params.time; // lighting when the map is applied
  const b = api.builder(scene); // ground floor: rooms, doors, objects without overlaps
  const rooms = []; // [{ id, theme }] for the map builder

  // --- Lane: three squares wide, cobbled, through the middle -------------------------------------------------------
  const laneTop = Math.floor(rows / 2) - 1; // first row of the lane
  const laneY = (laneTop + 1.5) * C; // centre line in px
  const yardW = Math.max(9, Math.round(cols * 0.32)); // ironworks yard at the east end (squares)
  const houseEnd = cols - yardW; // houses stand west of this column
  scene.roads.push({ k: 'brush', r: 1.5 * C, pts: [[0, laneY], [houseEnd * C + C, laneY]] });
  for (let i = 0; i <= houseEnd; i++) b.reserve(i, laneTop + 1); // keep the middle row of the lane free

  // --- Houses on both sides ----------------------------------------------------------------------------------------
  const smithies = Math.max(1, Math.min(4, Math.round(params.forges) || 2));
  const north = { y0: 1, y1: laneTop, door: 2 }; // door on the south wall (side 2)
  const south = { y0: laneTop + 3, y1: rows - 1, door: 0 }; // door on the north wall (side 0)
  const houses = [];
  for (const row of [north, south]) {
    let x = 1 + R.int(2);
    while (x + 4 <= houseEnd) {
      const w = Math.min(houseEnd - x, 4 + R.int(3));
      const h = Math.min(row.y1 - row.y0, 5 + R.int(2));
      const y = row.door === 2 ? row.y1 - h : row.y0;
      const room = b.room(x, y, w, h, R.R() < 0.5 ? 'wood' : 'woodDark');
      // door to the lane, somewhere along the front
      const i = x + 1 + R.int(Math.max(1, w - 2));
      const j = row.door === 2 ? y + h - 1 : y;
      b.door(i, j, row.door);
      if (R.R() < 0.5) b.door(x + R.int(w), j, row.door, 'window', 50);
      houses.push({ room, side: row.door, x, y, w, h });
      x += w + (R.R() < 0.35 ? 1 : 0); // mostly terraced, sometimes a narrow gap
    }
  }
  b.innerWalls('wood');
  // smithies first (spread over both sides), then homes and stores
  api.shuffle(houses);
  houses.forEach((hs, k) => {
    const theme = k < smithies ? 'smithy' : R.R() < 0.6 ? 'bedroom' : 'storage';
    hs.theme = theme;
    if (theme === 'smithy') hs.room.floor = 'stone';
    rooms.push({ id: hs.room.id, theme });
  });

  // Street life: wanted posters on a front wall, lamps, barrels and crates in front of the smithies
  const front = houses.find((hs) => hs.theme !== 'smithy') || houses[0];
  if (front) {
    const wy = front.side === 2 ? (front.y + front.h) * C + 12 : front.y * C - 12;
    b.put(api.piece('wantedPosts'), (front.x + front.w / 2) * C, wy, front.side === 2 ? 0 : 180, { walk: false });
  }
  for (const hs of houses) {
    if (hs.theme !== 'smithy') continue;
    const y = hs.side === 2 ? (hs.y + hs.h) * C + 30 : hs.y * C - 30;
    b.put(R.pick(['barrel', 'crate', 'coalPile', 'grindstone']), (hs.x + 0.6) * C, y, R.int(360), { out: true, walk: false });
  }
  const lamps = params.time === 'day' ? 0 : Math.max(2, Math.round(houseEnd / 8));
  for (let k = 0; k < lamps; k++) {
    const x = ((k + 0.5) / lamps) * houseEnd * C;
    b.put('streetLamp', x, k % 2 ? laneTop * C + 45 : (laneTop + 3) * C - 45, 0, { out: true, walk: false });
  }

  // --- Toll barrier at the west entrance ----------------------------------------------------------------------------
  b.put(api.piece('tollBar'), 0.6 * C, laneY - 0.2 * C, 90, { walk: false, force: true });

  // --- Ironworks yard ---------------------------------------------------------------------------------------------------
  const yx = houseEnd * C + C; // west edge of the yard in px
  const yw = cols * C - yx - C;
  scene.grounds.push({ k: 'brush', g: 'ash', r: 1.3 * C, pts: [[yx + yw * 0.3, laneY], [yx + yw * 0.6, laneY + 0.5 * C]] });
  scene.walls.push(
    { id: api.uid(), x1: yx, y1: C, x2: cols * C - C, y2: C, kind: 'stone' },
    { id: api.uid(), x1: cols * C - C, y1: C, x2: cols * C - C, y2: rows * C - C, kind: 'stone' },
    { id: api.uid(), x1: yx, y1: rows * C - C, x2: cols * C - C, y2: rows * C - C, kind: 'stone' },
  );
  // blast furnace against the back wall, casting bed in front of its tap hole, slag heap in a corner
  const fx = yx + yw * 0.55;
  const fy = 1 * C + 1.7 * C;
  b.put(api.piece('blastFurnace'), fx, fy, 0, { force: true });
  const hot = params.time !== 'day' || R.R() < 0.5;
  b.put(api.piece('castingBed'), fx, fy + 3.1 * C, 0, { v: hot ? 1 : 0, force: true });
  b.put(api.piece('slagHeap'), cols * C - 3.2 * C, rows * C - 3 * C, R.int(360), { s: 0.9 + R.R() * 0.3, force: true });
  // stores of the works: coal, ore (crates), timber, a cart
  const spots = [['coalPile', yx + 1.4 * C, 2.4 * C], ['logPile', yx + 1.3 * C, rows * C - 2.4 * C], ['crateStack', yx + 3.2 * C, rows * C - 2.2 * C], ['cart', yx + yw * 0.35, laneY + 1.6 * C], ['trough', fx + 2.6 * C, fy + 1.2 * C], ['handcart', fx - 2.8 * C, fy + 2.6 * C]];
  for (const [t, x, y] of spots) b.put(t, x, y, R.int(4) * 90 + R.rnd(-10, 10), { out: true });
  scene.labels.push({ id: api.uid(), x: Math.round(houseEnd * C * 0.5), y: Math.round(laneY), text: api.text({ de: 'Schmiedegasse', en: "Smiths' Lane" }), size: 'm', kind: 'area', tone: 'ink' });
  scene.labels.push({ id: api.uid(), x: Math.round(yx + yw * 0.5), y: Math.round(rows * C - 1.5 * C), text: api.text({ de: 'Hüttenwerk', en: 'Ironworks' }), size: 's', kind: 'place' });

  return { scene, rooms };
}
