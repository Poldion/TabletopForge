// Gehäuse für den Kiosk: Orange Pi Zero 2W (65 × 32 mm, aus STEP vermessen) mit 30-mm-Lüfter (30 × 30 × 6,8 mm, M2,5, Lochabstand 23 mm)
// im Deckel und eigenem Fach für die mitgelieferte Stabantenne neben der Platine. Glatter Boden zum Ankleben (z. B.
// hinten am Fernseher), Luft tritt seitlich aus. Zwei Teile: Unterteil und Deckel,
// beide ohne Stützmaterial druckbar (Deckel mit der Oberseite nach unten).
//
// Ausgabe: openscad -D 'teil="unten"' -o unterteil.stl orangepi-zero2w-gehaeuse.scad
//          openscad -D 'teil="deckel"' -o deckel.stl     orangepi-zero2w-gehaeuse.scad
// Vorschau beider Teile nebeneinander: teil="beide", zusammengesetzt: teil="zusammen".

teil = "beide";

// --- Maße, die man anpassen kann ---------------------------------------------------------------------------------------
antenne_laenge = 66;   // Stabantenne, etwa so lang wie die Platine
antenne_dicke  = 6.5;  // Durchmesser der Antenne (gemessen am Teil)
kuehlkoerper   = 6;    // Höhe des Kühlkörpers auf dem Chip (abgeleitet: Deckel schließt mit ~1 mm Luft darüber)
soc_hoehe      = 1;    // der Chip ragt etwa 1 mm über die Platine, darauf der Kühlkörper
header_bestueckt = false; // 40-Pin-Header gelötet? (wird unbestückt geliefert) – nur für die Passprüfung
laschen        = false; // Laschen zum Anschrauben; aus, weil das Gehäuse mit dem glatten Boden an den Fernseher geklebt wird
spiel          = 0.3;  // Passung Deckel/Unterteil – bei zu strammem Sitz erhöhen

// Anschlüsse an der vorderen Längsseite: [Mitte-x (0 = Speicherkarten-Ende), Buchsenbreite, Buchsenhöhe ab Platinenoberkante]
// Exakt aus dem STEP-Modell des Orange Pi Zero 2W gemessen (FreeCAD, Bounding-Box je Buchse). Der Ausschnitt bekommt
// ringsum Zuschlag (anschluss_rand seitlich, anschluss_luft oben für den Stecker).
anschluesse = [[12.4, 11.4, 3.1],   // Mini-HDMI
               [41.4,  8.9, 2.9],   // USB-C
               [54.0,  8.9, 2.9]];  // USB-C
anschluss_rand = 2.5;   // seitlicher Zuschlag je Seite (großzügig, damit auch dicke Stecker/Kabeltüllen durchpassen)
anschluss_luft = 4.5;   // Zuschlag nach oben – so hoch, dass der Ausschnitt oben bis zur Gehäusekante offen ist (kein Steg)

clips = true;          // Schnapp-Clips an den Längsseiten (Deckel rastet ins Unterteil, wiederöffenbar)
schraube_aussen = true; // zusätzlich zwei M3-Schrauben an den kurzen Enden (kleine Laschen außen) zum festen Verschrauben
m3_loch = 3.4;         // Durchgangsloch für M3 (im Deckel-Ohr)
m3_kern = 2.6;         // Kernloch für selbstschneidende M3 (im Unterteil-Ohr)
ohr_x = 8;             // Auskragung der Schraublasche nach außen
ohr_y = 14;            // Breite der Schraublasche

// --- feste Maße --------------------------------------------------------------------------------------------------------
pcb = [65, 32, 1.2];   // aus dem STEP-Modell: 65 × 32 mm (nicht 30!)
loecher = [[3.5, 4.5], [61.5, 4.5], [3.5, 27.5], [61.5, 27.5]]; // Befestigungslöcher aus dem Modell (Abstand 58 × 23 mm)
abstandshalter = 3;     // Platine sitzt 3 mm über dem Boden
wand = 2;
boden = 2;
luft = 1;               // Luft um die Platine
trenn = 1.6;            // Trennwand zum Antennenfach
fach = antenne_dicke + 1;
lang = max(pcb.x, antenne_laenge) + 2 * luft + 4;          // Innenlänge
breit = luft + pcb.y + luft + trenn + fach + luft;          // Innenbreite
h_unten = abstandshalter + pcb.z + 7;                      // Innenhöhe Unterteil: Anschlüsse liegen ganz darin
luefter = [30, 30, 6.8];
// Innenhöhe des Deckels: GEMESSEN passend – der gedruckte Deckel mit h_deckel=7.8 schließt mit ~1 mm Luft über dem
// Kühlkörper. Nicht ändern, sonst passt der Lüfter nicht mehr. (Lüfter-Unterkante liegt dann ~1 mm über dem Kühler.)
h_deckel = 7.8;
decke = 2;
px = (lang - pcb.x) / 2;   // Lage der Platine im Innenraum
py = luft;
lx = px + pcb.x / 2;      // Lüfter über der Mitte der Platine
ly = py + pcb.y / 2;
clip_x = [lang * 0.30, lang * 0.70];   // x-Mitten der Schnapp-Clips (vom Innenraum-Anfang)
ohr_yc = wand + breit - ohr_y / 2 - 2; // y-Mitte der Schraublaschen: zur Antennenseite, damit sie den SD-Schlitz freilassen
$fn = 40;

// Ein Clip-Höcker: kleine Rampe an der Deckel-Lippe, die unter eine Nut in der Unterteil-Wand schnappt.
// 'seite': -1 = vordere Längswand (−y), +1 = hintere Längswand (+y). Lokale Deckel-Koordinaten.
nub_tief = 0.8;    // wie weit der Höcker nach außen steht (in die Unterteil-Nut)
nub_h = 1.2;       // Höhe der Rastfläche

bt_abs = boden + abstandshalter + pcb.z;   // Platinenoberkante (absolute Höhe im Unterteil)
stift_d = 2.6;                             // Durchmesser der Lokalisierstifte (ins M2,5-Platinenloch, etwas Spiel)
// Schnapphalter (Hold-down) NUR auf den freien Schraubloch-Ecken: SD-Ende nahe Loch (3,5|27,5), fernes Ende nahe
// Loch (61,5|4,5) – nicht in der Mitte des fernen Endes (dort sitzt der FPC-Stecker, der im STEP fehlt).
board_klammer_y = [[1, 27.5], [-1, 4.5]];  // je [dir, y-Mitte ab Platinenursprung]

module abgerundet(g, r = 2) {
  hull() for (x = [r, g.x - r], y = [r, g.y - r]) translate([x, y, 0]) cylinder(r = r, h = g.z);
}

// Schnappklammer, die über eine kurze Platinenkante greift und die Platine auf die Standoffs drückt (ohne Schraube).
// xtip = x der Platinenkante, dir = +1 (Pfosten außen bei kleinerem x, Haken ragt in +x) / -1 (umgekehrt), yc = y-Mitte.
module board_klammer(xtip, dir, yc) {
  br = 6; th = 1.2; ue = 0.5;          // Breite, Pfostendicke (dünn=flext leicht), Auskragung der Barbe (klein=leicht reindrücken)
  pf = xtip;                           // Pfosten-Innenfläche = Platinenkante
  tip = xtip + dir * ue;               // Spitze der Barbe über der Platine
  union() {
    // Pfosten (außen an der Platinenkante, vom Boden hoch)
    translate([(dir > 0) ? xtip - th : xtip, yc - br / 2, boden - 0.01]) cube([th, br, bt_abs + 1.8 - boden + 0.01]);
    // Barbe: beidseitig 45° → unten Rastfläche, oben Einführschräge. Wächst vom Pfosten aus mit ≤45° → voll druckbar
    // (aufrecht gedruckt), hängt nicht in der Luft.
    hull() {
      translate([pf, yc - br / 2, bt_abs]) cube([0.01, br, 0.01]);           // unten an der Pfostenkante (auf Platinenhöhe)
      translate([tip, yc - br / 2, bt_abs + 0.9]) cube([0.01, br, 0.01]);    // Spitze über der Platine (Rastpunkt)
      translate([pf, yc - br / 2, bt_abs + 1.8]) cube([0.01, br, 0.01]);     // oben zurück an die Pfostenkante
    }
  }
}

// --- Unterteil ---------------------------------------------------------------------------------------------------------
module unterteil() {
  difference() {
    union() {
      difference() {
        abgerundet([lang + 2 * wand, breit + 2 * wand, boden + h_unten], 3);
        translate([wand, wand, boden]) cube([lang, breit, h_unten + 1]);
      }
      // Abstandshalter für die Platine (Loch für M2,5-Schrauben, die sich selbst ins Plastik schneiden)
      // Standoffs: zwei diagonale mit Lokalisierstift (fixieren die Platine in X+Y, damit die Buchsen vorne bleiben
      // und beim Einstecken nichts zurückrutscht), die anderen zwei mit Pilotloch für optionale M2,5-Schrauben.
      for (i = [0:len(loecher) - 1]) {
        p = loecher[i];
        translate([wand + px + p.x, wand + py + p.y, boden - 0.01])
          if (i == 0 || i == 3) union() {
            cylinder(d = 5.5, h = abstandshalter);
            translate([0, 0, abstandshalter - 0.02]) cylinder(d = stift_d, h = pcb.z + 1.4);   // Lokalisierstift ins Platinenloch
          } else difference() {
            cylinder(d = 5.5, h = abstandshalter);
            translate([0, 0, 0.8]) cylinder(d = 2.2, h = abstandshalter);
          }
      }
      // Trennwand zum Antennenfach, niedrig, damit das Antennenkabel darüber passt
      translate([wand + 4, wand + py + pcb.y + luft, boden - 0.01]) cube([lang - 8, trenn, 5]);
      // Klemmnasen halten die Antenne im Fach
      for (x = [lang * 0.3, lang * 0.7]) translate([wand + x, wand + breit - 0.01, boden + antenne_dicke * 0.75]) rotate([0, 90, 0]) cylinder(d = 1.6, h = 6, center = true);
      // Schraublaschen außen an den kurzen Enden: volle Höhe bis zur Trennfuge, Kernloch für M3 von oben
      if (schraube_aussen) for (ex = [0, lang + 2 * wand]) {
        dir = (ex == 0) ? -1 : 1;
        hull() {
          translate([ex, ohr_yc - ohr_y / 2, 0]) cube([0.01, ohr_y, boden + h_unten]);
          translate([ex + dir * ohr_x, ohr_yc - ohr_y / 2 + 2, 0]) cube([0.01, ohr_y - 4, boden + h_unten]);
        }
      }
      // Board-Schnappklammern an den kurzen Platinenenden (halten die Platine ohne Schrauben auf den Standoffs)
      board_klammer(wand + px, 1, wand + py + board_klammer_y[0][1]);
      board_klammer(wand + px + pcb.x, -1, wand + py + board_klammer_y[1][1]);
      // (alte) Laschen zum Anschrauben an den kurzen Seiten
      if (laschen) for (x = [-9, lang + 2 * wand]) translate([x, (breit + 2 * wand) / 2 - 8, 0]) difference() {
        abgerundet([9, 16, 3], 2);
        translate([x < 0 ? 4.5 : 4.5, 8, -1]) cylinder(d = 4.2, h = 5);
      }
    }
    // Anschlüsse: je Buchse ein eigener Ausschnitt in der vorderen Längswand (aus 'anschluesse', Buchsenmaß + Zuschlag)
    for (a = anschluesse) translate([wand + px + a[0] - a[1] / 2 - anschluss_rand, -1, boden + abstandshalter + pcb.z - 0.8])
      cube([a[1] + 2 * anschluss_rand, wand + py + 1.5, a[2] + anschluss_luft + 0.8]);
    // Speicherkarte an der kurzen Seite (Schlitz unter der Platine)
    translate([-1, wand + py + 6, boden + abstandshalter - 2.5]) cube([wand + px + 1, 18, 7.5]);  // SD-Schlitz höher: Karte lässt sich rein/raus
    // Kernlöcher für die M3-Schrauben in den Ohren (von der Trennfuge nach unten, selbstschneidend)
    if (schraube_aussen) for (ex = [0, lang + 2 * wand]) {
      dir = (ex == 0) ? -1 : 1;
      translate([ex + dir * (ohr_x - 3.5), ohr_yc, boden + h_unten - 9]) cylinder(d = m3_kern, h = 10);
    }
    // Clip-Nuten innen in beiden Längswänden – die Deckel-Höcker schnappen hier ein
    if (clips) for (cx = clip_x) {
      translate([wand + cx - 4, wand - 0.5, boden + h_unten - 2.8]) cube([8, 1.5, 1.4]);                 // vorn
      translate([wand + cx - 4, wand + breit - 1.0, boden + h_unten - 2.8]) cube([8, 1.5, 1.4]);         // hinten
    }
    // Der Boden bleibt glatt (wird an den Fernseher geklebt): Luft geht seitlich hinaus – Schlitze in der kurzen Seite
    // gegenüber der Speicherkarte und oben in der Längswand über dem Antennenfach
    for (i = [0:3]) translate([wand + lang - 1, wand + py + 4 + i * 6.5, boden + 2]) cube([wand + 2, 3, h_unten - 3]);
    for (i = [0:4]) translate([wand + 12 + i * 11, wand + breit - 1, boden + antenne_dicke + 1.5]) cube([6, wand + 2, max(1.5, h_unten - antenne_dicke - 2)]);
  }
}

// --- Deckel ------------------------------------------------------------------------------------------------------------
module luefter_raster() {
  // runde Öffnung mit Speichen als Fingerschutz
  difference() {
    cylinder(d = 28, h = decke + 2);
    for (a = [0, 60, 120]) rotate([0, 0, a]) translate([-0.9, -15, -1]) cube([1.8, 30, decke + 4]);
    translate([0, 0, -1]) cylinder(d = 9, h = decke + 4);
  }
}
// Ein Clip-Höcker an der Deckel-Lippe (lokale Deckel-Koordinaten). s=0 vorn (−y), s=1 hinten (+y).
// Unten an der Lippenspitze (z=-3) ohne Auskragung → beim Einsetzen gleitet er über die Wand; auf Rasthöhe volle
// Auskragung mit flacher Oberkante, die unter die Nut im Unterteil schnappt.
module clip_nub(cx, s) {
  yf = (s == 0) ? wand + spiel : wand + breit - spiel;   // Außenfläche der Lippe
  x0 = wand + cx - 3;
  hull() {
    translate([x0, yf, -3]) cube([6, 0.01, 0.01]);
    translate([x0, (s == 0) ? yf - nub_tief : yf, -2.8]) cube([6, nub_tief, nub_h]);
  }
}

module deckel() {
  aussen = [lang + 2 * wand, breit + 2 * wand, h_deckel + decke];
  difference() {
    union() {
      difference() {
        abgerundet(aussen, 3);
        translate([wand, wand, -1]) cube([lang, breit, h_deckel + 1]);
      }
      // Kragen (Lippe), der ins Unterteil greift. Oben mit einer 45°-Fase an die Deckel-Innenwand angebunden,
      // sonst hat die Stufe beim Druck (Deckel mit Oberseite nach unten) nichts unter sich und wird in die Luft
      // gedruckt. Unten gerade, mit Spiel für die Passung ins Unterteil.
      union() {
        // gerader Einschub (mit Spiel), 1,6 mm Wand
        translate([wand + spiel, wand + spiel, -3]) difference() {
          cube([lang - 2 * spiel, breit - 2 * spiel, 3]);
          translate([1.6, 1.6, -1]) cube([lang - 2 * spiel - 3.2, breit - 2 * spiel - 3.2, 5]);
        }
        // Anbindungs-Fase: läuft nur IM Deckelkörper (z > 0), bindet die Lippe an die Innenwand an und stützt sie
        // beim Druck. Keine Kollision mit dem Unterteil, weil sie oberhalb der Trennfuge (z = 0) sitzt.
        difference() {
          hull() {
            translate([wand + spiel, wand + spiel, 0]) cube([lang - 2 * spiel, breit - 2 * spiel, 0.01]);
            translate([wand - 0.5, wand - 0.5, 0.8]) cube([lang + 1.0, breit + 1.0, 0.01]);
          }
          translate([wand + spiel + 1.6, wand + spiel + 1.6, -1]) cube([lang - 2 * spiel - 3.2, breit - 2 * spiel - 3.2, 3]);
        }
      }
      // Lüfter sitzt direkt unter dem Gitter in einer tiefen Tasche, die ihn ganz aufnimmt und seitlich fasst.
      // Rahmen rund um das Lüftermaß, ragt tasche_tief von der Decke herunter (Lüfter 6,8 mm liegt komplett darin).
      tasche_tief = 7.6;
      difference() {
        translate([wand + lx - (luefter.x / 2 + 1.6), wand + ly - (luefter.y / 2 + 1.6), h_deckel - tasche_tief])
          cube([luefter.x + 3.2, luefter.y + 3.2, tasche_tief + 0.01]);
        translate([wand + lx - (luefter.x / 2 + 0.3), wand + ly - (luefter.y / 2 + 0.3), h_deckel - tasche_tief - 0.5])
          cube([luefter.x + 0.6, luefter.y + 0.6, tasche_tief + 1]);
      }
      // Rast-Keile unter dem Lüfterboden (z = h_deckel - 6.8): flache Rastfläche oben, 45°-Spitze nach unten an der
      // Taschenwand → beim kopfüber-Druck wächst der Keil mit ≤45° von der Wand, kein Überhang. Lüfter schnappt darüber.
      fanbot = h_deckel - luefter.z;
      for (sy = [-1, 1]) {
        ywall = wand + ly + sy * (luefter.y / 2 + 0.3);   // Taschen-Innenwand an dieser Lüfterseite
        hull() {
          translate([wand + lx - 4, ywall, fanbot]) cube([8, 0.01, 0.01]);                     // oben an der Wand
          translate([wand + lx - 4, ywall - sy * (0.3 + 0.8), fanbot]) cube([8, 0.01, 0.01]);  // Rastkante 0,8 mm unter den Lüfter
          translate([wand + lx - 4, ywall, fanbot - 0.8]) cube([8, 0.01, 0.01]);               // Spitze unten an der Wand
        }
      }
      // Schnapp-Höcker an der Lippe (beide Längsseiten)
      if (clips) for (cx = clip_x) { clip_nub(cx, 0); clip_nub(cx, 1); }
      // Schraublaschen am Deckelrand über den Unterteil-Ohren: VOLLE Deckelhöhe, damit sie beim kopfüber-Druck
      // auf der Platte stehen (kein Überhang in der Luft). Schraubenkopf wird oben versenkt.
      if (schraube_aussen) for (ex = [0, lang + 2 * wand]) {
        dir = (ex == 0) ? -1 : 1;
        hull() {
          translate([ex, ohr_yc - ohr_y / 2, 0]) cube([0.01, ohr_y, h_deckel + decke]);
          translate([ex + dir * ohr_x, ohr_yc - ohr_y / 2 + 2, 0]) cube([0.01, ohr_y - 4, h_deckel + decke]);
        }
      }
    }
    translate([wand + lx, wand + ly, h_deckel - 1]) luefter_raster();
    // Schraub-Pilotlöcher für den Lüfter durch die Decke (M2,5 von unten, die Tasche hält ihn zusätzlich seitlich)
    for (dx = [-11.5, 11.5], dy = [-11.5, 11.5]) translate([wand + lx + dx, wand + ly + dy, h_deckel - 1]) cylinder(d = 2.3, h = decke + 2);
    // (Buchsen liegen mit ~3 mm Höhe komplett im Unterteil – kein Kragen-Freischnitt am Deckel nötig.)
    // Durchgangslöcher + Kopfsenkung in den Deckel-Ohren
    if (schraube_aussen) for (ex = [0, lang + 2 * wand]) {
      dir = (ex == 0) ? -1 : 1;
      translate([ex + dir * (ohr_x - 3.5), ohr_yc, -1]) cylinder(d = m3_loch, h = h_deckel + decke + 2);     // Durchgang
      translate([ex + dir * (ohr_x - 3.5), ohr_yc, h_deckel + decke - 2.6]) cylinder(d = 6.2, h = 2.7);      // Kopf versenkt (oben)
    }
    // Luft hinaus: Schlitze an der Längsseite über dem Antennenfach
    for (i = [0:6]) translate([wand + 8 + i * 8, aussen.y - wand - 1, 1.5]) cube([3, wand + 2, h_deckel - 3]);
    // Kabel des Lüfters bleibt innen (an 5 V und Masse der Stiftleiste)
  }
}

// --- Referenzmodelle (NUR zur Passprüfung, werden nicht gedruckt) ------------------------------------------------------
module ref_orangepi() {
  // Platine
  color("#1b6b32") cube(pcb);
  // SoC (H618) mittig + Kühlkörper darauf – darauf bläst der Lüfter
  translate([pcb.x / 2 - 7, pcb.y / 2 - 7, pcb.z]) color("#444") cube([14, 14, soc_hoehe]);
  translate([pcb.x / 2 - 7.5, pcb.y / 2 - 7.5, pcb.z + soc_hoehe]) color("#aaa") cube([15, 15, kuehlkoerper]);
  // Anschlüsse an der Längsseite (Mini-HDMI + 2× USB-C) aus 'anschluesse' – zeigt Lage, Breite und Höhe
  for (a = anschluesse) translate([a[0] - a[1] / 2, -1.5, pcb.z]) color("#888") cube([a[1], 2.5, a[2]]);
  // microSD an der kurzen Seite
  translate([-1, 8, pcb.z]) color("#888") cube([5, 11, 1.8]);
  // 40-Pin-Header (unbestückt geliefert) – nur falls gelötet, dann 8,5 mm hoch
  if (header_bestueckt) translate([6, pcb.y - 5, pcb.z]) color("#222") cube([51, 5, 8.5]);
}
// Echtes Orange-Pi-Modell (aus dem STEP gemeshtes STL). Ursprung des Exports: SD-Ende X=-44.38, Anschlusskante
// Y=-3.80, Platinenunterkante Z=-1.20 → hierher auf (0,0,0) = Platinen-Eckpunkt (SD/Anschluss/Unterkante) geschoben.
echt = false;   // teil="real": echtes Modell statt Klötzchen in der Prüfansicht
module ref_real() { translate([44.38, 3.80, 1.20]) import("orpi-ref.stl", convexity = 10); }
module ref_luefter() {
  difference() {
    color("#333") cube(luefter);
    translate([luefter.x / 2, luefter.y / 2, -1]) cylinder(d = 27.5, h = luefter.z + 2);     // Rotor
    for (dx = [-11.5, 11.5], dy = [-11.5, 11.5]) translate([luefter.x / 2 + dx, luefter.y / 2 + dy, -1]) cylinder(d = 2.8, h = luefter.z + 2);
  }
}

module zusammen() {
  color("#5c6470") unterteil();
  color("#8a93a0", 0.6) translate([0, 0, boden + h_unten]) deckel();
  color("#2f7d3a") translate([wand + px, wand + py, boden + abstandshalter]) cube(pcb);
  color("#333") translate([wand + 4, wand + py + pcb.y + luft + trenn + 0.5 + antenne_dicke / 2, boden + antenne_dicke / 2]) rotate([0, 90, 0]) cylinder(d = antenne_dicke - 2, h = antenne_laenge);
}

// Passprüfung: Gehäuse (halbtransparent) mit eingebautem Pi, Kühlkörper und Lüfter – zeigt die Höhenverhältnisse.
module pruefen() {
  color("#5c6470", 0.25) unterteil();
  translate([wand + px, wand + py, boden + abstandshalter]) if (echt) color("#2f7d3a") ref_real(); else ref_orangepi();
  color("#8a93a0", 0.22) translate([0, 0, boden + h_unten]) deckel();
  // Lüfter unter dem Gitter im Deckel (Oberkante an der Decke)
  translate([wand + lx - luefter.x / 2, wand + ly - luefter.y / 2, boden + h_unten + h_deckel - luefter.z])
    color("#222", 0.9) ref_luefter();
}

// --- Prüf-Lehre: nur die Anschlusswand zum Anhalten an die echte Platine --------------------------------------------
// Hinstellen (Fußsteg unten), Platine mit der Anschluss-Längskante an die Wand und dem Speicherkarten-Ende an den
// Anschlag (x=0) schieben. Dann prüfen, ob Mini-HDMI und beide USB-C sauber durch die Fenster passen. Kerben auf der
// Oberkante sind alle 5 mm (tiefe alle 10 mm) ab x=0 – damit lässt sich ein Versatz ablesen und in 'anschluesse' eintragen.
module lehre() {
  hmax = max([for (a = anschluesse) a[2]]);
  H = pcb.z + hmax + anschluss_luft + 2.5;
  xend = max([for (a = anschluesse) a[0] + a[1] / 2]) + 6;
  difference() {
    union() {
      translate([-wand, 0, 0]) cube([xend + wand, wand, H]);        // Frontwand-Streifen
      translate([-wand, 0, 0]) cube([xend + wand, wand + 6, 2]);    // Fußsteg zum Hinstellen
      translate([-wand, 0, 0]) cube([wand, wand + 6, H]);           // Anschlag, Innenfläche bei x=0 (SD-Ende)
    }
    // Buchsen-Ausschnitte – identisch zum Gehäuse (Höhe ab Platinenoberkante = z = pcb.z)
    for (a = anschluesse) translate([a[0] - a[1] / 2 - anschluss_rand, -1, pcb.z - 0.8]) cube([a[1] + 2 * anschluss_rand, wand + 2, a[2] + anschluss_luft + 0.8]);
    // Höhenmarke: Platinenoberkante
    translate([-wand - 0.1, wand, pcb.z - 0.3]) cube([1.2, 0.6, 0.6]);
    // Millimeter-Kerben auf der Oberkante
    for (x = [0 : 5 : xend]) translate([x - 0.3, wand - 1.2, H - (x % 10 == 0 ? 2.2 : 1.2)]) cube([0.6, 1.3, 3]);
  }
}

if (teil == "lehre") lehre();
else if (teil == "unten") unterteil();
else if (teil == "deckel") translate([0, 0, h_deckel + decke]) rotate([180, 0, 0]) translate([0, -(breit + 2 * wand), 0]) deckel();
else if (teil == "zusammen") zusammen();
else if (teil == "pruefen") pruefen();
else {
  unterteil();
  translate([0, breit + 2 * wand + 12, h_deckel + decke]) rotate([180, 0, 0]) translate([0, -(breit + 2 * wand), 0]) deckel();
}
