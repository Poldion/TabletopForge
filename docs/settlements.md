# Medieval settlements – rules behind the generator

The settlement generator (`public/js/mb-settle.js`) and the AI map planner (`public/js/mb-ai.js`) follow how real
central and western European towns, villages and castles of about 1100–1500 were laid out. This page condenses the
research behind it (town plans such as Merian's engravings of Rothenburg and Nördlingen, the plans of Conwy and
Carcassonne, aerial photos of Monpazier and Burghausen, urban morphology after M.R.G. Conzen, castle and field-system
typology). Numbers are metres; on overview maps the generator uses about 5.5 map pixels per metre.

## Anti-patterns and the rule that avoids each

| Looks artificial | Rule |
|---|---|
| Perfect circle or ellipse wall | Polygon of straight runs (30–120 m) with towers at the turns; sides pinned to the river or slope break |
| Market in the exact centre | On the through-road, 20–40 % of the radius off-centre towards the castle, ford or church |
| Cross of streets, gates at the compass points | Gates only where long-distance roads arrive; the main street bends 1–4 times; junctions are T or Y |
| Castle isolated in a meadow | Castle at the strongest corner (spur, river side), its wall part of the town wall |
| Houses scattered evenly | Continuous frontage on narrow plots; dense at market and main street, gardens towards the wall |
| Blob-shaped fields | Blocks (furlongs) of long strips (≥ 10 : 1), neighbouring blocks at different angles, balks between |
| Everything inside the wall | Suburbs along the roads outside the gates, mills on the river, farmsteads in the fields |
| Church on the market | Church one block back or at a corner of the market, with a churchyard |
| Forest up to the wall | Gardens, meadows and fields first; forest at a distance or on steep ground |

## Siting

- Towns grow at a river crossing (ford, later bridge) or below a castle, on the dry bank above the floodplain.
- The castle takes the strongest point at the edge: spur tip, hill top or the river corner. Its curtain is part of
  the town wall; its gate faces into the town.
- Villages sit at the dry edge of the bottomland: meadows by the water, fields on the higher ground.

## Town wall, towers and gates

- Outline: rounded polygon on the plain, following the slope break or river bank elsewhere; never a smooth ellipse.
- Size: small town 10–25 ha (2–4 gates), medium 25–80 ha (4–6 gates), large 80+ ha. Perimeter ≈ 2√(πA) × 1.05–1.25.
- Towers every 40–70 m on exposed sides, 70–150 m along river or cliff; always at sharp turns; half-round or D-shaped
  shell towers open to the town, 6–9 m across.
- One gate per arriving long-distance road; a postern or water gate on the river side; gates rarely opposite.
- Later towns: a lower outer wall (Zwinger) 8–15 m in front, a ditch or moat outside it.
- Growth rings: older wall lines survive as curved streets, sometimes with an old gate tower inside the town.

## Streets and market

- Main street = old trade route from gate to gate through the market, gently bent.
- Market forms: widened street (Zähringer and Bavarian towns, 18–35 m wide, 100–330 m long); funnel or triangle where
  streets meet (up to about 36 m across); square of a founded town (45–75 m, entered at the corners).
- Widths: main streets 8–14 m, side lanes 3–6 m, alleys 1.5–3 m; a wall lane (3–5 m) runs inside the wall in stretches.
- Organic towns: lanes follow contours and old paths, junctions at 50–130°, 10–20 % dead ends.
- Founded towns: 1–2 streets parallel to the main axis 40–80 m apart, cross lanes every 60–150 m; even these bend a little.

## Plots and buildings

- Plots 8–16 m wide (German towns 12–16 m, English and bastides 8–9 m), 3–6 times as deep, perpendicular to the street;
  on curves they fan into wedges.
- Houses stand on the street line; plots at the market are 70–90 % built over, edge plots 20–40 % with gardens.
- Church in its own churchyard off the market; town hall on the market; friaries and hospitals at the wall or a gate.

## Surroundings

- Belts from the wall outward: ditch, gardens and orchards (50–300 m), meadows on the floodplain, open fields
  (2–4 km), common pasture on poorer ground, woodland further out or on steep ground.
- Open fields: furlongs 100–400 m, each with its own strip direction (ideally downslope); strips 5–20 m wide, at least
  ten times as long, slightly reversed-S; headlands 5–10 m at the strip ends; tracks along furlong edges.
- Villages: cluster village (Haufendorf), street village (two rows, gables to the street), green village (Angerdorf,
  farms around a lens-shaped green with pond and church), Rundling, forest-strip village (Waldhufendorf).
- Roads follow contours, converge on bridges and gates, switch back up slopes.

## Castles

- Spur castle: neck ditch at the narrow approach, outer ward (stables, workshops, chapel) on the approach side, inner
  ward at the tip. Keep (Bergfried) behind the shield wall on the attack side or at the highest point; palas on the
  safe side.
- Lowland water castle: compact ward on an island in a wide moat, outer ward on its own island.
- Sizes: inner ward 20–80 m, keep 6–12 m across, curtain 1.5–3 m thick, neck ditch 8–20 m wide.
- Approach: a long path along the walls under fire, several gates in sequence.

## How the generator applies this

1. Site: core point, main axis, castle side; a river along the castle side (or around the spur).
2. Wall: a noisy radial outline stretched along the main axis, sampled into runs of about 35–95 m, corners kept away
   from the roads, pulled back from the river bank.
3. Castle at the wall on the castle side: its own ring (5–6 corners); the town wall connects to it. Keep on the enemy
   side, castle buildings against the inside of the castle wall, gatehouse towards the town; a hill on a spur site, a
   water moat on the plain.
4. Gates where the roads cross the wall (gatehouses on the main road when wealthy, a barbican when rich).
5. Main street through the market point; market as street widening, funnel or square (founded towns); other gates
   join as T junctions; lanes branch off at irregular angles, some end blind; founded towns get parallel streets; a
   wall lane in stretches.
6. Town hall, well and stalls on the market, the church one block away, a market hall when wealthy.
7. Houses: a dense core around the market and a looser fill up to the wall (the house filler fronts houses on the
   streets); suburbs as house strips along the roads outside the main gates.
8. Surroundings: forest at the map edges away from the roads, groves, then the field zone split into furlongs
   (Voronoi blocks with balks between them), meadows by the river, a few blocks left as common pasture, farmsteads
   along the roads, a windmill, stone bridges where roads cross the river.

The AI planner only chooses the key settings (`settlement` in the plan): size, site, castle, layout, number of roads,
wealth and name; everything else is derived by the rules above.
