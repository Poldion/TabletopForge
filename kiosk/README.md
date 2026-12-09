# Kiosk-Image für den Spieltisch (Raspberry Pi, Orange Pi Zero 2W)

🇬🇧 [English](README.en.md) · 🇩🇪 Deutsch

Ein schlankes, **schreibgeschütztes** System, das direkt nach dem Start die Spieltisch-Anzeige im Vollbild zeigt.
Gesteuert wird alles aus der Spielleitung unter **Einstellungen › Anzeigen & Geräte › Geräte** (siehe Handbuch,
„Geräte“). Die Kiosk-Software ist englisch mit deutscher Übersetzung: Einrichtungsseite, Startseite und Anleitung am
Fernseher erscheinen deutsch, wenn Handy bzw. Gerät Deutsch vor Englisch nennen, sonst englisch.

Geeignet für Raspberry Pi Zero 2 W, 3, 4 und 5 (64-bit) sowie den **Orange Pi Zero 2W**. Der Zero 2 W gibt maximal
1080p aus – für den Spieltisch reicht das, die 1″-Kalibrierung rechnet automatisch richtig.

## Varianten

| | **Buildroot – Pi Zero 2 W** | **Buildroot – Orange Pi Zero 2W** | **Raspberry Pi OS Lite** |
| --- | --- | --- | --- |
| Inhalt | nur Kernel, Grafiktreiber, WPE WebKit/cog, NetworkManager, Python für den Agenten | wie links, dazu Armbian-Kernel und Wayland-Kiosk cage | komplettes Debian-System, zusätzlich Chromium |
| Image | `tabletop-forge-kiosk-<version>-buildroot-<datum>.img.xz` | `tabletop-forge-kiosk-orangepi-zero2w-<version>-buildroot-<datum>.img.xz` | `tabletop-forge-kiosk-<version>-<datum>.img.xz` |
| Start | schreibgeschützt ab dem ersten Start | schreibgeschützt ab dem ersten Start | einmalige Ersteinrichtung mit Neustart |
| Updates über das Netz | ja (A/B, Probestart) | ja (A/B, Probestart über U-Boot) | nein |
| Darstellung (Vorgabe, je Gerät umstellbar) | sparsam (30 Bilder/s) | flüssig (60 Bilder/s) | je nach Gerät |
| Bauen | `build-buildroot.ps1` | `build-buildroot.ps1 opizero2w` | `build.ps1` (Docker, ca. 30 min) |

Alle verwenden denselben Kiosk-Agenten, dieselbe `kiosk.json` und lassen sich gleich aus der Spielleitung steuern.
In den Buildroot-Varianten gibt es nur cog als Browser. Der Orange Pi Zero 2W (4 Kerne, Mali-G31, 1 GB) ist für den
Tisch die stärkere Wahl: Im Betrieb sind rund 700 MB Arbeitsspeicher frei für Karten und Effekte.

## Funktionsweise

| Bereich | Verhalten |
| --- | --- |
| Root-Dateisystem | läuft als **Overlay im RAM** – die SD-Karte wird im Betrieb nie beschrieben, Strom weg ist kein Problem |
| Boot-Partition | **schreibgeschützt** eingehängt; enthält `kiosk.json` mit den Geräte-Einstellungen |
| Einstellungen ändern | der Kiosk-Agent hängt die Boot-Partition kurz **beschreibbar** ein, speichert `kiosk.json` und hängt sie sofort wieder **schreibgeschützt** ein |
| Anzeige | *cog* (WPE WebKit) direkt per DRM/KMS im Vollbild, ohne Desktop – Chromium unter *cage* als Alternative |
| Steuerung | der Agent meldet sich alle 15 s beim Server, übernimmt geänderte Einstellungen und Befehle |
| Startbild | (Buildroot) wenige Sekunden nach dem Einschalten schreibt `kiosk-splash` das Startbild („Preparing the table …“) direkt in den Bildspeicher; Startseite, Kiosk-Seite und Ladebildschirm des Tischs sehen genauso aus (Würfel in der Mitte, Text zu allen vier Tischseiten) – bis die Karte oder die Einrichtungs-Anleitung erscheint. Neu erzeugen: `DEJAVU_DIR=<Ordner mit DejaVuSerif*.ttf> node kiosk/splash/make-splash.mjs` |
| Sprache | Statusmeldungen des Agenten englisch; Einrichtungsseite am Handy nach der Sprache des Handys, Startseite und Einrichtungsanleitung am TV nach der Sprache des Geräts (Deutsch, wenn es vor Englisch genannt wird, sonst Englisch); `kiosk-hotspot.txt` englisch mit deutschem Absatz. Meldungen des Servers fragt der Agent englisch an; Update-Meldungen übersetzt die Geräteliste in die Sprache der Ansicht |
| Startreihenfolge | (Buildroot) `kiosk-prepare` legt ohne Netzwerk Browser-Einstellungen und Startseite an, der Browser startet parallel zum WLAN-Aufbau |
| Systemabbild | (Buildroot) Root-Dateisystem als **SquashFS (zstd)** – von der SD-Karte muss nur rund ein Drittel gelesen werden; zwei Systemplätze A/B für Updates über das Netz |
| Grafik | (Buildroot) Grafiktreiber fest im Kernel, Grafikchip mit 400 statt 300 MHz (`config.txt`), Schriften-Cache schon im Image |
| Watchdog | (Buildroot) hängt das System, startet der Pi nach 14 s von selbst neu |
| Stromversorgung | der Agent meldet Unterspannung und Temperatur – Warnung in der Geräteliste beim Gerät |
| Bildrate | höchstens 30 Bilder pro Sekunde (`CAGE_MAX_FPS`, Patch in `buildroot/patches/cage`) – halbiert die Arbeit des Grafikchips; je Gerät auf 60 umstellbar |
| Hitzeschutz | ab 87 °C (wärmster Fühler, zwei Messungen in Folge) pausiert die Tischanzeige die Belebung der Karte, bis das Gerät auf 82 °C abgekühlt ist – die Wärme kommt vor allem vom Grafikchip; ab 90 °C begrenzt der Agent zusätzlich den Prozessortakt, ab 94 °C auf das Minimum (der Kernel des Orange Pi Zero 2W drosselt nicht von selbst und schaltet erst bei 100 °C ab) |
| Anmeldung | (ab Kiosk-Software 1.7) eigener geheimer Geräteschlüssel in `kiosk.json` (`deviceKey`); ist auf dem Server die Anmeldung eingerichtet, zeigt ein neues Gerät einmal einen QR-Code, den ein Admin freigibt. Danach holt der Agent nach jedem Start eine Einmal-Anmeldung für den Browser (`/run/kiosk/auth.json`, über die lokale Startseite). Geräte, die sich vor dem ersten Konto gemeldet haben, gibt der Server nicht von selbst frei: Ein Admin bestätigt sie nach dem Anlegen des Kontos in einer Liste oder per QR-Code (siehe Handbuch, „Anmeldung und Zugriff aus dem Internet“) |
| Update-Schlüssel | (Buildroot, bei signiert gebautem Image) öffentlicher Schlüssel in `/etc/kiosk/update.pub` – das Gerät installiert nur damit signierte Update-Pakete und meldet die Schlüsselkennung mit dem Lebenszeichen (siehe „Updates über das Netz“) |

Was das Gerät anzeigt (Kampagne, Spieltisch oder Spieler-Display) und seine Darstellung (flüssig/sparsam, Experten)
werden **nur auf dem Server** gespeichert – dafür muss auf dem Pi gar nichts geschrieben werden.

## Einrichtungsmodus (eigener Hotspot)

Findet der Pi sein WLAN oder den Server nicht, öffnet er einen eigenen Hotspot – die Anleitung
erscheint groß auf dem TV:

| Situation | Hotspot nach |
| --- | --- |
| kein WLAN eingetragen | ca. 20 Sekunden |
| WLAN eingetragen, aber nicht verbunden | 90 Sekunden |
| WLAN verbunden, Server nicht erreichbar | 3 Minuten |

1. Mit dem Handy mit dem WLAN **DnD-Kiosk-xxxx** verbinden (Passwort steht auf dem TV).
2. Die Einrichtungsseite öffnet sich automatisch (sonst `http://10.42.0.1` aufrufen) – auf Deutsch oder Englisch,
   je nach Sprache des Handys.
3. WLAN aus der Liste wählen, Passwort und Server-Adresse eintragen, speichern.

Die Einstellungen werden wie immer kurz beschreibbar → gespeichert → schreibgeschützt gesichert
und beim nächsten Kontakt an den Server gemeldet. Trägt niemand etwas ein, versucht der Pi es nach
5 Minuten erneut mit den bisherigen Daten.

## Sicherung der Einstellungen

Jede Änderung wird nacheinander in `kiosk.json.bak` und `kiosk.json` geschrieben – bei einem
Stromausfall genau im Speichermoment ist immer mindestens eine Datei vollständig. Ist `kiosk.json`
beschädigt, lädt der Agent die Sicherung und repariert die Hauptdatei automatisch.

## Einrichtung

1. **Image flashen:** `dist/tabletop-forge-kiosk-<version>-<datum>.img.xz` mit dem *Raspberry Pi Imager*
   („Eigenes Image verwenden“) oder balenaEtcher auf eine microSD-Karte schreiben.
   Im Imager **keine** Anpassungen (Benutzer/WLAN) setzen – das übernimmt `kiosk.json`.
2. **`kiosk.json` anpassen:** Die Karte erscheint am PC als Laufwerk „bootfs“. Dort `kiosk.json`
   öffnen und eintragen:
   ```json
   {
     "rev": 0,
     "serverUrl": "http://192.168.1.10:3000",
     "hostname": "dnd-tisch",
     "country": "DE",
     "wifi": [{ "ssid": "MEIN-WLAN", "psk": "MEIN-PASSWORT" }],
     "sshKeys": []
   }
   ```
3. **Starten:** Karte in den Pi, HDMI an den TV, Strom an. Der erste Start dauert einige Minuten:
   Dateisystem vergrößern → schreibgeschützten Betrieb aktivieren → automatischer Neustart.
4. **Zuweisen:** Unter **Einstellungen › Anzeigen & Geräte › Geräte** erscheint das Gerät (ist auf dem Server die
   Anmeldung eingerichtet, zeigt der TV zuerst einen QR-Code, den ein Admin freigibt). Dort unter „Zeigt“ Kampagne
   und Anzeige (Spieltisch / Spieler-Display) wählen – der TV wechselt sofort.

## In der Spielleitung steuerbar

In der Geräteliste (Einstellungen › Anzeigen & Geräte › Geräte), kurz auch auf der Seite „Anzeigen“ der Kampagne:

- **Zeigt:** Kampagne (auch „folgt <Konto>“) und Anzeigeart (Spieltisch, Spieler-Display, Testmuster)
- **Neu laden** (Seite), **Browser neu starten**, **Gerät neu starten**, **Update installieren**
- Name und die Bereiche **Monitor** (Spieltisch-Maße oder eigene Monitordaten samt HDMI-Ausgabe, Testmuster),
  **Darstellung** (flüssig/sparsam, Experten) und **Netz und WLAN** (Server-Adresse, Hostname, WLAN-Land und
  WLAN-Netze, Browser, Grafikbeschleunigung, Bildrate). Passwörter werden nur übertragen, nie wieder angezeigt; ein
  leeres Passwortfeld behält das gespeicherte.
- **Kiosk-Updates** hochladen, löschen und installieren (eigener Abschnitt unter Anzeigen & Geräte)
- **Freigabe entziehen** und **Aus der Liste entfernen**

Ist auf dem Server die Anmeldung eingerichtet, darf jede Spielleitung die ersten beiden Punkte und das Testmuster
bedienen. Name, Monitor, Darstellung, Netz und WLAN, Updates, das Entziehen der Freigabe und das Entfernen eines
Geräts sind Admins vorbehalten; Spielleitungen sehen die Werte und bei gesperrten Knöpfen „… nur Admins“. Ändert ein
Admin Darstellung oder Monitordaten, lädt die Anzeige nach etwa 5 Sekunden von selbst neu.

## Monitordaten (Kalibrierung pro Gerät)

In der Geräteliste unter **Monitor** schaltet man zwischen „Spieltisch-Maße (Standard)“ und „Eigene Monitordaten“
um. Eigene Monitordaten nutzen dasselbe Formular wie die Spieltisch-Maße: Auflösung, Bildformat, Diagonale oder
Breite/Höhe in mm, Drehung, Feinkorrektur und dazu der **HDMI-Ausgabemodus**. Die Werte werden auf dem Gerät in
`kiosk.json` gespeichert (kurz rw → ro); die Spieltisch-Anzeige dieses Geräts rechnet damit die 1″-Felder.

- Ohne eigene Monitordaten gelten die Spieltisch-Maße (Einstellungen › Anzeigen & Geräte › Spieltisch-Maße).
- **Testmuster zeigen** blendet auf genau diesem Gerät die 10-Felder-Linie ein; den gemessenen
  Wert eintragen → **Korrektur übernehmen** → speichern.
- Ein geänderter HDMI-Modus wird in `cmdline.txt` eingetragen und das Gerät startet einmal neu.
- Meldet sich das Gerät bei einem neu aufgesetzten Server, übernimmt dieser die Monitordaten vom Gerät.
- Vorbelegen beim Bauen: `"monitor": { … }` in `kiosk.local.json` (siehe Beispieldatei).

## Browser: cog oder Chromium

Standard ist **cog** (WPE WebKit): ein schlanker Browser für Embedded-Geräte, der ohne Compositor direkt
auf den Bildschirm zeichnet. Auf dem Pi Zero 2 W (512 MB RAM) startet er deutlich schneller und braucht
nur einen Bruchteil des Speichers von Chromium. Chromium ist weiter im Image und lässt sich pro Gerät
einschalten (**Geräte › Netz und WLAN › Browser auf dem Gerät**).

Weitere Sparmaßnahmen im Image: Grafikspeicher (CMA) 128 statt 256 MB, Bluetooth und Wartungs-Timer
(apt, man-db, fstrim …) abgeschaltet, Journal nur im RAM, Swap ausschließlich über zram.

## Bild weiß oder flackert? – Grafikbeschleunigung

Der Grafikchip des Pi Zero 2 W und Pi 3 (VideoCore IV) kann nur OpenGL ES 2.0. Aktuelles Chromium
zeichnet damit oft nur eine weiße Fläche. Darum ist die Grafikbeschleunigung im Browser dort
**automatisch aus** (Software-Darstellung), auf Pi 4/5 an. Umstellen lässt sich das
in der Geräteliste (**Geräte › Netz und WLAN › Grafikbeschleunigung**) oder in `kiosk.json`:

```json
"browser": { "engine": "cog", "gpu": "auto", "fps": "auto", "flags": "" }
```

`engine`: `cog` · `chromium`. `gpu`: `auto` · `on` · `off` (bei cog: beschleunigtes Canvas).
`fps`: `auto` · `30` · `60` – Obergrenze der Bildrate auf Geräten, deren Browser im Wayland-Kiosk cage läuft
(Orange Pi, Chromium). Solange sich etwas bewegt, setzt der Browser sonst 60-mal pro Sekunde das ganze Bild neu
zusammen; mit 30 hat der Grafikchip die halbe Arbeit und bleibt kühler (Orange Pi Zero 2W, Tischansicht in 720p:
80–81 statt 83–84 °C – die belebte Karte läuft durch, statt bei Hitze zu pausieren). `auto` heißt auf dem Orange Pi
30, mit Chromium unbegrenzt (**Geräte › Netz und WLAN › Bildrate**). Davon unabhängig begrenzt die Darstellung
(Experte „Höchste Bildrate der Karte“) die Bildrate der Karte selbst.
In `flags` können zusätzliche Schalter (`--…`) für den gewählten Browser stehen.

## Updates über das Netz (Buildroot)

Die SD-Karte hat zwei Systemplätze: Kernel & Co. in `a/` bzw. `b/` auf der Boot-Partition, das
Root-Dateisystem auf Partition 2 bzw. 3. Welcher Platz startet, steht beim Pi in `config.txt`
(`os_prefix=a/`), beim Orange Pi in `kiosk-boot.txt` (`slot=a`; das U-Boot-Startskript `boot.scr` wertet sie aus).
Ablauf:

1. Beim Bauen entsteht neben dem Image `dist/tabletop-forge-kiosk-<version>.kup` (Orange Pi:
   `tabletop-forge-kiosk-orangepi-zero2w-<version>.kup`) – ohne private Daten. Jedes Paket gilt nur für sein Gerät:
   Die Geräteliste bietet es nur passenden Geräten an, Server und Gerät lehnen fremde Pakete ab.
2. Unter **Einstellungen › Anzeigen & Geräte › Kiosk-Updates** hochladen (mit Konten nur Admins). Bis zu drei
   Pakete bleiben liegen; ein älteres Paket lässt sich jederzeit hochladen (Rückweg, wenn ein neues fehlerhaft läuft)
   und bleibt erhalten, aufgeräumt wird das älteste der übrigen. Der Server lehnt Pakete ab, die auch das Gerät
   ablehnen würde: doppelte Einträge, `manifest.json` nicht am Anfang, fehlende oder unvollständige Systemteile.
3. Beim Gerät **Update installieren** (mit Konten nur Admins): der Agent lädt das Paket direkt in den freien Platz,
   prüft Signatur (siehe unten) und Prüfsummen und startet einmalig **zur Probe** ins neue System (Pi: `tryboot.txt`;
   Orange Pi: `trial=b` in `kiosk-boot.txt`, das Startskript löscht den Eintrag beim Probestart sofort wieder).
4. Erreicht das neue System den Server, wird es dauerhaft (`config.txt` umgestellt). Startet es nicht,
   hängt es (Watchdog) oder meldet es sich nicht binnen 10 Minuten (`kiosk-trial-guard`), landet der
   Pi beim Neustart automatisch wieder im bisherigen System – die Geräteliste zeigt das als Fehler an.

`kiosk.json` (WLAN, Server, Monitordaten) bleibt bei Updates unverändert. Geräte mit älterem Image
(ohne Systemplätze) müssen einmal neu geflasht werden.

### Signierte Updates

Wird das Image mit einem **Update-Schlüssel** gebaut, steckt dessen öffentlicher Teil im Image
(`/etc/kiosk/update.pub`). Solche Geräte installieren nur noch Pakete, die mit diesem Schlüssel signiert sind. Ein
untergeschobenes oder verändertes Paket lehnen sie ab, **bevor** sie den Zielplatz löschen oder beschreiben; der Grund
erscheint in der Gerätekarte in der Sprache der Ansicht (z.B. „Update fehlgeschlagen: Update-Paket ist nicht
signiert – dieses Gerät installiert nur signierte Updates“). Ist `update.pub` auf dem Gerät beschädigt, installiert es gar kein Update. Images ohne
Schlüssel verhalten sich wie bisher und nehmen auch unsignierte Pakete. Nachrüsten geht ohne neues Flashen: Ein
Update auf ein signiert gebautes Image bringt den Schlüssel mit, danach gilt die Prüfung.

- **Schlüssel einmalig anlegen** auf dem Rechner, der die Images baut:
  `wsl -d dnd-buildroot -- bash kiosk/update-key.sh` (unter Linux: `kiosk/update-key.sh`). Es entstehen
  `~/.config/tabletop-forge/kiosk-update.key` (privat, Rechte 600) und `kiosk-update.pub` (öffentlich). Das Skript
  überschreibt nie einen vorhandenen Schlüssel, verweigert Pfade im Repository und gibt die Zeile für
  `KIOSK_UPDATE_PUBKEY` aus.
- **Den privaten Schlüssel sichern und nie ins Repository legen** (`*.key` steht in `kiosk/.gitignore`). Geht er
  verloren, lassen sich Geräte, deren Image ihn kennt, nur noch durch neues Flashen aktualisieren. Wer ihn hat, kann
  Updates für diese Geräte bauen. Ab dem ersten signierten Image müssen alle späteren Pakete mit demselben Schlüssel
  gebaut werden.
- **Bauen:** `build-buildroot.ps1` bzw. `buildroot/build.sh` findet den Schlüssel am Standardort selbst; einen anderen
  Ort gibt `KIOSK_UPDATE_KEY` an (unter Windows auch als Windows-Pfad). Der Bau prüft den Schlüssel gleich zu Beginn
  (vorhanden, Ed25519, nicht im Repository, `openssl` da) und meldet `>> Signing update packages with key <Kennung>`;
  am Ende steht `Update package signed with key …`. Ohne Schlüssel baut er weiter, warnt aber am Anfang und am Ende
  deutlich: Image und Paket sind dann unsigniert.
- **Server (optional):** `KIOSK_UPDATE_PUBKEY` mit dem öffentlichen Schlüssel (Zeile aus der `.pub`-Datei, PEM-Text
  oder Pfad zur `.pub`-Datei). Dann nimmt der Server beim Hochladen nur gültig signierte Pakete an; früher
  hochgeladene unsignierte bietet er keinem Gerät mehr an. Ein ungültiger Wert sperrt alle Uploads und steht beim Start
  im Protokoll.
- **In der Spielleitung** trägt jedes Paket ein Kennzeichen: „✓ signiert“ (vom Server geprüft), „signiert“, „nicht
  signiert“ oder „Signatur ungültig“. Ein Gerät bekommt nur Pakete angeboten, die es installieren würde; sonst sagt
  die Gerätekarte „Update X wird nicht angeboten: …“ mit dem Grund.

Aufbau eines `.kup` (tar): `manifest.json`, `manifest.sig` (nur bei signierten Paketen, direkt nach dem Manifest),
`boot.tar`, `rootfs.squashfs`. `manifest.json` enthält Größe und SHA-256 der beiden Systemteile; `manifest.sig` ist
`{"format":1,"alg":"ed25519","key":"<Kennung>","sig":"<Base64>"}` – eine Ed25519-Signatur über die Bytes von
`manifest.json`. Die Kennung sind die ersten 16 Hex-Zeichen des SHA-256 des öffentlichen Schlüssels; sie dient nur der
Anzeige und Vorauswahl, geprüft wird immer mit dem vollen Schlüssel. Das Gerät prüft die Signatur in reinem Python
(`/opt/kiosk/ed25519.py`, nach RFC 8032), weil das Image kein `openssl`-Programm enthält. Ältere, echt signierte
Pakete lassen sich bewusst wieder einspielen (Rückweg) – es gibt keinen Schutz gegen das Zurückgehen auf eine ältere
Version.

## Hotspot-Passwort ohne Bildschirm

Öffnet der Pi seinen Einrichtungs-Hotspot, schreibt er Name und Passwort zusätzlich in
**`kiosk-hotspot.txt`** auf die SD-Karte (Laufwerk „bootfs“ am PC; englischer Text mit deutschem Absatz).

Das Passwort ist zufällig (12 Zeichen in Dreiergruppen, z. B. `k7m-pqr-2st-9wx`). Der Pi erzeugt es beim ersten Öffnen
des Hotspots und speichert es in `kiosk.json` (`apPassword`) – danach bleibt es gleich. Wer ein eigenes Passwort möchte,
trägt dort 12 bis 63 Zeichen ein. (Ältere Kiosk-Software leitete das Passwort aus der Geräte-ID ab, die im Hotspot-Namen
teilweise sichtbar ist.)

## Fehlersuche ohne Bildschirm-Zugriff

Weil das System im RAM läuft, sind Logs nach einem Neustart weg. Für die Fehlersuche:

1. SD-Karte am PC öffnen (Laufwerk „bootfs“) und dort eine leere Datei **`kiosk-debug.txt`** anlegen.
2. Karte zurück in den Pi, starten und einige Minuten laufen lassen.
3. Karte wieder am PC öffnen: In **`kiosk-log.txt`** steht ein ausführliches Protokoll (Dienste,
   Netzwerk, Speicher, Stromversorgung, Grafik, Fehlermeldungen des Browsers). Es wird jede Minute
   aktualisiert – wie immer kurz beschreibbar → schreibgeschützt.
4. Zum Abschalten `kiosk-debug.txt` wieder löschen.

## Wartung

- **SSH** ist ausgeschaltet. Für Wartung öffentliche SSH-Schlüssel in `sshKeys` eintragen –
  dann startet SSH mit Schlüssel-Anmeldung (Benutzer `kiosk`, kein Passwort-Login).
- `sudo kiosk-rw` macht Boot-Partition und das darunterliegende Root-Dateisystem
  (`/media/root-ro`) beschreibbar, `sudo kiosk-ro` schaltet zurück.
- Dauerhafte Änderungen am System: `sudo overlayroot-chroot` oder Overlay abschalten mit
  `sudo raspi-config nonint do_overlayfs 1` (danach Neustart).
- **Buildroot-Variante:** Das Overlay richtet `/sbin/overlay-init` ein. Das Root-Dateisystem ist
  SquashFS und grundsätzlich nur lesbar – Änderungen am System nur per Update-Paket. `kiosk-rw`
  macht dort nur die Boot-Partition beschreibbar.

## Tests

```bash
python kiosk/tests/test_agent.py
python kiosk/tests/test_ota.py       # Update über das Netz (A/B, Probestart, Rückfall, Signatur)
python kiosk/tests/test_ed25519.py   # Signaturprüfung (RFC-8032-Testvektoren, Negativfälle)
python kiosk/tests/test_monitor.py   # benötigt laufenden Server (npm start), schreibt nur in den Testordner
```

Prüft Sicherung/Reparatur, die Einrichtungsseite (inkl. Captive-Portal-Weiterleitung) und – wenn
lokal ein Server unter `http://localhost:3000` läuft – den Abgleich lokaler Änderungen.

## Image selbst bauen

### Buildroot-Variante

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build-buildroot.ps1
```

Gebaut wird in einer eigenen WSL-Distribution `dnd-buildroot` unter `D:\WSL\dnd-buildroot`
(anderer Ort: Umgebungsvariable `KIOSK_WSL_DIR`). Fehlt sie, legt das Skript sie aus dem
Docker-Image `debian:trixie-slim` an. Quellen, Zwischenstände und Compiler-Cache (rund 30 GB)
liegen darin – nicht auf C:. Der erste Lauf übersetzt WebKit und dauert mehrere Stunden,
spätere Läufe nur wenige Minuten. Liegt ein Update-Schlüssel am Standardort (oder in `KIOSK_UPDATE_KEY`), werden Image
und Update-Paket signiert – vorher einmal anlegen, siehe „Signierte Updates“.

| Datei | Zweck |
| --- | --- |
| `buildroot/configs/dnd_kiosk_zero2w_defconfig` | Paketauswahl (Buildroot 2026.02 LTS) |
| `buildroot/board/zero2w/config.txt`, `cmdline.txt` | Firmware- und Kernel-Parameter |
| `buildroot/board/zero2w/overlay/` | Overlay-Init, Browser-, zram- und NetworkManager-Einstellungen |
| `buildroot/board/zero2w/post-build.sh` | Dienste aktivieren, fstab, Rechte, öffentlicher Update-Schlüssel ins Image |
| `buildroot/board/zero2w/post-image.sh`, `genimage.cfg` | SD-Karten-Image inkl. `kiosk.json`, Systemplätze A/B, Update-Paket `.kup` (mit Schlüssel signiert) |
| `buildroot/board/update-signing.sh` | gemeinsame Schritte für signierte Updates (Pi und Orange Pi) |
| `update-key.sh` | legt das Schlüsselpaar für signierte Updates an (siehe „Signierte Updates“) |
| `buildroot/board/zero2w/linux.fragment` | Kernel: SquashFS, Grafiktreiber fest eingebaut (Änderungen erkennt `build.sh` und baut den Kernel neu) |

Agent, Startseite und Kiosk-Dienste kommen aus `files/rootfs` – gemeinsam mit der
Raspberry-Pi-OS-Variante.

### Raspberry-Pi-OS-Variante

Benötigt Docker (unter Windows Docker Desktop).

### WLAN und Server-Adresse vorbelegen

Damit der Pi ohne Nacharbeit direkt ins WLAN geht, liest der Build die Datei
`kiosk.local.json` (Vorlage: `kiosk.local.example.json`) und legt sie über die Standardwerte:

```json
{
  "serverUrl": "http://192.168.1.10:3000",
  "hostname": "dnd-tisch",
  "country": "DE",
  "wifi": [{ "ssid": "MEIN-WLAN", "psk": "MEIN-WLAN-PASSWORT" }]
}
```

Fehlt die Datei, fragen `build.ps1` bzw. `build.sh` die Werte ab (Passwort verdeckt) und legen sie an.
`kiosk.local.json` steht in `.gitignore` und wird nie eingecheckt. Images mit vorbelegtem WLAN
heißen `…-privat.img.xz` – sie enthalten das WLAN-Passwort und sollten nicht weitergegeben werden.

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

```bash
cd kiosk && ./build.sh
```

Der Build lädt das aktuelle *Raspberry Pi OS Lite (64-bit)*, vergrößert es, installiert per
ARM-Emulation `cog`, `cage`, Chromium, `overlayroot` und `zram-tools`, spielt die Dateien aus
`files/` ein und schreibt das Ergebnis nach `dist/`. Dauer je nach Rechner 20–60 Minuten.

| Pfad | Inhalt |
| --- | --- |
| `files/boot/kiosk.json` | Vorlage der Geräte-Einstellungen |
| `files/rootfs/opt/kiosk/agent.py` | Kiosk-Agent (Python, nur Standardbibliothek) |
| `files/rootfs/opt/kiosk/start.html` | lokale Startseite (wartet auf den Server) |
| `files/rootfs/usr/local/bin/kiosk-browser` | Start von cog bzw. Chromium unter cage |
| `files/rootfs/usr/local/sbin/kiosk-firstboot` | Ersteinrichtung: Overlay + schreibgeschützte Boot-Partition |
| `files/rootfs/etc/systemd/system/` | Dienste `kiosk-setup`, `kiosk-agent`, `kiosk-browser`, `kiosk-firstboot` |
| `build/` | Docker-Build-Umgebung |

### Orange Pi Zero 2W (Buildroot, empfohlen)

Der Kernel stammt aus Armbian: HDMI, Grafik (Panfrost) und der WLAN-Treiber (AW859A/UWE5622) des H618 stecken nur in
Armbians Kernel-Patches. Er wird einmal mit Armbians eigenem Build-System gebaut – **als root** in der
Build-Distribution (Armbian installiert dafür Werkzeuge und hängt Dateisysteme ein), auf einem festgelegten
Armbian-Stand:

```bash
wsl -d dnd-buildroot -u root -- bash -c "cd /home/br/dnd-kiosk && git clone https://github.com/armbian/build.git armbian && cd armbian && git checkout 45fdf1c7fa68 && ./compile.sh kernel BOARD=orangepizero2w BRANCH=current KERNEL_CONFIGURE=no NO_HOST_RELEASE_CHECK=yes KERNELBRANCH=tag:v6.18.64"
```

Der Kernel ist auf `v6.18.64` festgelegt (`KERNELBRANCH=tag:v6.18.64`): Ohne Vorgabe holt Armbian die neueste 6.18.y,
in der einige Patches dieses Armbian-Stands schon enthalten sind – dann bricht der Bau ab.

Die Pakete landen in `~/dnd-kiosk/armbian/output/debs` (anderer Ort: `KIOSK_ARMBIAN_DEBS`). Danach wie gewohnt:

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build-buildroot.ps1 opizero2w
```

**Auf einem Linux-Rechner statt in der WSL** (z. B. einer Build-VM mit Debian 13) gehen dieselben Schritte ohne
`wsl …`: Armbian mit `sudo` im Arbeitsordner bauen, danach `KIOSK_WORK=<arbeitsordner> bash kiosk/buildroot/build.sh opizero2w`.
Dafür werden u. a. `gawk`, `bc`, `mtools` und die Pakete aus `build-buildroot.ps1` gebraucht. WebKit braucht je Job bis zu
gut 4 GB Arbeitsspeicher; `build.sh` wählt die Zahl der Jobs selbst (Arbeitsspeicher/3, mit `KIOSK_JOBS` änderbar), etwas
Swap (z. B. zram) schadet nicht. Der erste Bau dauert auf 16 Kernen mit 16 GB rund 7 Stunden, spätere wenige Minuten.

Der erste Lauf dauert mehrere Stunden: Mesas Panfrost-Treiber braucht beim Bauen LLVM/clang (die nur zur Laufzeit
unnötigen Teile entfernt `post-build.sh` wieder). Spätere Läufe dauern wenige Minuten.

| Bereich | Orange Pi Zero 2W |
| --- | --- |
| SD-Karte | U-Boot ab 8 KB, Partition 1: FAT `KIOSK` (`boot.scr`, `kiosk-boot.txt`, `kiosk.json`, Systemplätze `a/` `b/` mit Kernel, Gerätebaum, `cmdline.txt`), Partition 2/3: System A/B (SquashFS) |
| Startskript | `buildroot/board/opizero2w/boot.cmd` – Platzwahl und Probestart (`trial=`) aus `kiosk-boot.txt`, HDMI-Modus und Kernel-Optionen aus `<platz>/cmdline.txt` (Format `bootargs=…`) |
| Browser | cog im Wayland-Kiosk **cage** mit seatd: Bildschirmausgabe (sun4i-drm) und Grafikchip (Panfrost) sind getrennte Geräte, damit kommt cog direkt auf dem Bildschirm nicht zurecht. Mauszeiger unsichtbar |
| WLAN | Treiber wird beim Start geladen (`/etc/modules-load.d/uwe5622.conf`), Firmware aus dem Armbian-Firmware-Archiv |
| Kernel-Module | `post-build.sh` behält nur die benötigten (rund 20 von 2680) |
| Darstellung | Vorgabe flüssig: 60 Bilder/s, Nebel folgt dem Pinsel (je Gerät umstellbar) |

Fehlersuche wie beim Pi: `kiosk-debug.txt` auf die Partition `KIOSK` legen, nach einigen Minuten liegt dort
`kiosk-log.txt`. Mit SSH-Schlüssel in `kiosk.json` (`sshKeys`) ist der Zugang als `root` möglich (die
Buildroot-Variante hat kein sudo).

### Orange Pi Zero 2W (Armbian, zum Ausprobieren)

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build.ps1 orangepi
```

```bash
cd kiosk && ./build.sh orangepi
```

Grundlage ist das offizielle *Armbian minimal* (Debian Trixie, aktueller Kernel), Ergebnis
`tabletop-forge-kiosk-orangepi-zero2w-<version>-<datum>.img.xz`. Gleiche Pakete wie die Raspberry-Pi-OS-Variante
(cog, Chromium/cage, NetworkManager), Mesa aus Debian (die Entwicklerfassung aus dem Armbian-Paketlager ist
gesperrt). Ohne Updates über das Netz. Unterschiede zur Raspberry-Pi-OS-Variante:

| Bereich | Orange Pi Zero 2W (Armbian) |
| --- | --- |
| SD-Karte | Partition 1: System (ext4, feste Größe), Partition 2: FAT `KIOSK` mit `kiosk.json`, `cmdline.txt`, Diagnose |
| Overlay | eigenes initramfs-Skript `build/armbian/kiosk-overlay`, aktiv nach der Ersteinrichtung (Original unter `/media/root-ro`); mit `kiosk.overlay=0` in `extraargs` von `/boot/armbianEnv.txt` abschaltbar |
| HDMI-Modus | der Agent schreibt `video=HDMI-A-1:…` in `cmdline.txt` auf `KIOSK`, das Armbian-Startskript liest es ein; ausgewählt wird der Modus beim Start des Browsers über `CAGE_MODE` (Patch in `buildroot/patches/cage`) – ohne ihn bliebe es beim bevorzugten Modus des Bildschirms |
| Netzwerk | NetworkManager statt systemd-networkd/netplan; zram über `armbian-zram-config` |

## Images weitergeben (Lizenzen)

Die Images enthalten freie Software unter GPL, LGPL und anderen Lizenzen (Linux-Kernel, BusyBox, WPE WebKit, cog …).
**Wer ein fertiges Image weitergibt oder veröffentlicht, muss deren Pflichten erfüllen** – vor allem den Quellcode der
GPL-Komponenten anbieten.

- **Buildroot-Image:** `build.sh` legt automatisch `dist/tabletop-forge-kiosk-<version>-legal-info.tar` neben das Image
  (Buildroot `make legal-info`: Lizenztexte, Quellen und Patches aller Pakete). Dieses Archiv zusammen mit dem Image
  anbieten. Abschalten für reine Testbauten: `KIOSK_LEGAL_INFO=0`.
- **Orange Pi (Buildroot):** zusätzlich zum `legal-info`-Archiv auf die Kernel-Quellen verweisen – Linux von
  kernel.org mit den Armbian-Patches des verwendeten Stands (<https://github.com/armbian/build>, Commit in diesem README).
  Die WLAN-Firmware (UWE5622) stammt aus <https://github.com/armbian/firmware>.
- **Raspberry-Pi-OS-Image:** Grundlage ist das offizielle Raspberry Pi OS Lite; die Quellen der enthaltenen Pakete stellt
  Raspberry Pi bzw. Debian bereit (<https://archive.raspberrypi.com/debian/>, <https://sources.debian.org/>). Beim
  Weitergeben auf diese Quellen verweisen bzw. sie mit anbieten.
- **Private Daten:** Images mit vorbelegtem WLAN (`kiosk.local.json`, Dateiname endet auf `-privat`) nie weitergeben.
