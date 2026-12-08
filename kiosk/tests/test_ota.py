"""Tests für Updates über das Netz (A/B-Systemplätze) – laufen ohne Raspberry Pi.

Aufruf aus dem Projektordner:  python kiosk/tests/test_ota.py
Spielt ein komplettes Update durch: Paket vom (lokalen Test-)Server laden, in Platz B schreiben, Probestart
vorbereiten, Bestätigung bzw. Rückfall auf Platz A – dazu ein beschädigtes Paket und signierte bzw. gefälschte Pakete
für Geräte mit Update-Schlüssel.
"""
import contextlib
import hashlib
import http.server
import io
import json
import os
import sys
import tarfile
import tempfile
import threading
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "kiosk", "files", "rootfs", "opt", "kiosk"))
sys.path.insert(1, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import ed25519  # noqa: E402
import ed25519_sign  # noqa: E402
import ota  # noqa: E402

ok = lambda cond, msg: print(("  OK   " if cond else "  FEHLER ") + msg) or cond
results = []
tmp = tempfile.mkdtemp()
boot = os.path.join(tmp, "boot")
os.makedirs(os.path.join(boot, "a"))
with open(os.path.join(boot, "config.txt"), "w") as f:
    f.write("kernel=Image\n\nos_prefix=a/\n\ndtoverlay=vc4-kms-v3d\n")
with open(os.path.join(boot, "a", "cmdline.txt"), "w") as f:
    f.write("root=/dev/mmcblk0p2 rootfstype=squashfs ro quiet video=HDMI-A-1:1600x900@60\n")

# Partition von Platz B als Datei; kein mount, kein Neustart
ota.DISK = os.path.join(tmp, "mmc")
ota._block_size = lambda dev: 4 << 20
ota.CONFIRMED = os.path.join(tmp, "run", "update-confirmed")
ota.PUBKEY = os.path.join(tmp, "kein-schluessel.pub")  # Abschnitte 1–5: Abbild ohne Update-Schlüssel (wie bisher)
reboots = []
ota.subprocess.run = lambda args, **k: reboots.append(args)
ota.time.sleep = lambda s: None
logs = []
inst = ota.Ota(boot, lambda *a: logs.append(" ".join(map(str, a))), contextlib.nullcontext)
slot = {"cur": "a", "trial": False}
inst.current_slot = lambda: slot["cur"]
ota.Ota.trial = staticmethod(lambda: slot["trial"])
ota.Ota.board = staticmethod(lambda: "zero2w")


def bundle(version, rootfs, corrupt=False, corrupt_boot=False, board="zero2w"):
    """Update-Paket wie aus post-image.sh."""
    return pack(entries(version, rootfs, corrupt, corrupt_boot, board))


def pack(items):
    """tar aus (Name, Inhalt) in dieser Reihenfolge."""
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w") as t:
        for name, data in items:
            info = tarfile.TarInfo(name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    return out.getvalue()


def entries(version, rootfs, corrupt=False, corrupt_boot=False, board="zero2w"):
    """Einträge eines Pakets: manifest.json, boot.tar, rootfs.squashfs."""
    bt = io.BytesIO()
    with tarfile.open(fileobj=bt, mode="w") as t:
        for name, data in (("./Image", b"kernel-" + version.encode()), ("./bcm2710-rpi-zero-2-w.dtb", b"dtb"), ("./overlays/vc4-kms-v3d.dtbo", b"ov")):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    boot_tar = bt.getvalue()
    entry = lambda f, d: {"file": f, "size": len(d), "sha256": hashlib.sha256(d).hexdigest()}
    manifest = {"format": 1, "board": board, "version": version, "boot": entry("boot.tar", boot_tar), "rootfs": entry("rootfs.squashfs", rootfs)}
    if corrupt:
        rootfs = rootfs[:-1] + b"X"
    if corrupt_boot:
        boot_tar = boot_tar.replace(b"kernel-", b"kernel+")
    return [("manifest.json", json.dumps(manifest).encode()), ("boot.tar", boot_tar), ("rootfs.squashfs", rootfs)]


files = {}


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        data = files.get(self.path)
        self.send_response(200 if data else 404)
        self.send_header("Content-Length", str(len(data or b"")))
        self.end_headers()
        self.wfile.write(data or b"")

    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_port}"
rootfs = os.urandom(3 << 20)
files["/u/0.18.0"] = bundle("0.18.0", rootfs)
files["/u/kaputt"] = bundle("0.18.1", rootfs, corrupt=True)
files["/u/kaputt-boot"] = bundle("0.18.2", rootfs, corrupt_boot=True)
read = lambda *p: open(os.path.join(boot, *p), encoding="utf-8").read()

print("1. Update installieren")
inst._install(f"{base}/u/0.18.0", "0.18.0")
results.append(ok(open(os.path.join(boot, "b", "Image"), "rb").read() == b"kernel-0.18.0", "Kernel liegt in Platz b/"))
results.append(ok(os.path.exists(os.path.join(boot, "b", "overlays", "vc4-kms-v3d.dtbo")), "Overlays in b/overlays"))
cmd = read("b", "cmdline.txt")
results.append(ok(f"root={ota.DISK}p3" in cmd and "video=HDMI-A-1:1600x900@60" in cmd, "cmdline.txt: neue Root-Partition, HDMI-Modus übernommen"))
results.append(ok(open(ota.DISK + "p3", "rb").read() == rootfs, "Root-Dateisystem in Partition 3 geschrieben"))
results.append(ok("os_prefix=b/" in read("tryboot.txt") and "dtoverlay=vc4-kms-v3d" in read("tryboot.txt"), "tryboot.txt startet Platz b, sonst wie config.txt"))
results.append(ok("os_prefix=a/" in read("config.txt"), "config.txt bleibt bei Platz a (Rückfall möglich)"))
results.append(ok(reboots and "--reboot-argument=0 tryboot" in reboots[-1], "Neustart zur Probe (tryboot)"))
results.append(ok(not os.path.exists(os.path.join(boot, "b.new")) and not os.path.exists(os.path.join(boot, ".ota-boot.tar")), "keine Zwischendateien übrig"))

print("2. Probestart bestätigen")
slot.update(cur="b", trial=True)
inst.boot_check()
results.append(ok(ota.status["state"] == "trial", "Probestart wird erkannt"))
inst.confirm()
results.append(ok("os_prefix=b/" in read("config.txt") and not os.path.exists(os.path.join(boot, "tryboot.txt")), "config.txt startet jetzt dauerhaft Platz b"))
results.append(ok(ota.status["state"] == "done" and os.path.exists(ota.CONFIRMED), "Update als installiert gemeldet, Wächter bestätigt"))

print("3. Rückfall, wenn das neue System nicht startet")
reboots.clear()
inst._install(f"{base}/u/0.18.0", "0.18.0")  # von b nach a
results.append(ok("os_prefix=a/" in read("tryboot.txt") and f"root={ota.DISK}p2" in read("a", "cmdline.txt"), "zweites Update geht in Platz a"))
slot.update(cur="b", trial=False)  # Firmware hat beim Neustart wieder config.txt (Platz b) genommen
inst.boot_check()
results.append(ok(ota.status["state"] == "error" and "nicht gestartet" in ota.status["message"], "Rückfall wird als Fehler gemeldet"))
results.append(ok(not os.path.exists(os.path.join(boot, "tryboot.txt")) and "os_prefix=b/" in read("config.txt"), "altes System bleibt aktiv, Probestart aufgeräumt"))

print("4. Beschädigtes Paket")
before = read("config.txt")
inst._run(f"{base}/u/kaputt", "0.18.1")
results.append(ok(ota.status["state"] == "error" and "Prüfsumme" in ota.status["message"], "Prüfsummenfehler wird gemeldet"))
results.append(ok(read("config.txt") == before and not os.path.exists(os.path.join(boot, "tryboot.txt")), "kein Probestart, nichts umgestellt"))

inst._run(f"{base}/u/kaputt-boot", "0.18.2")
results.append(ok(ota.status["state"] == "error" and not os.path.exists(os.path.join(boot, "a.new")), "beschädigter Kernel-Teil: Fehler, halber Ordner entfernt"))
results.append(ok(open(os.path.join(boot, "b", "Image"), "rb").read() == b"kernel-0.18.0" and "os_prefix=b/" in read("config.txt"), "laufender Platz und config.txt bleiben unverändert"))

files["/u/opi"] = bundle("0.19.0", rootfs, board="opizero2w")
inst._run(f"{base}/u/opi", "0.19.0")
results.append(ok(ota.status["state"] == "error" and "passt nicht" in ota.status["message"], "Paket für ein anderes Gerät wird abgelehnt"))

# --- Orange Pi (U-Boot): Platzwahl in kiosk-boot.txt, Probestart über trial=<Platz> ---------------------
print("5. Orange Pi (U-Boot): Update, Probestart, Bestätigung, Rückfall")
uboot = os.path.join(tmp, "boot-opi")
os.makedirs(os.path.join(uboot, "a"))
with open(os.path.join(uboot, "kiosk-boot.txt"), "w") as f:
    f.write("slot=a\n")
with open(os.path.join(uboot, "a", "cmdline.txt"), "w") as f:
    f.write("bootargs=root=/dev/mmcblk0p2 rootfstype=squashfs ro quiet\n")
uread = lambda *p: open(os.path.join(uboot, *p), encoding="utf-8").read()
opi = ota.Ota(uboot, lambda *a: logs.append(" ".join(map(str, a))), contextlib.nullcontext)
opi.current_slot = lambda: slot["cur"]
ota.Ota.board = staticmethod(lambda: "opizero2w")
slot.update(cur="a", trial=False)
results.append(ok(opi.uboot() and opi.configured_slot() == "a" and opi.supported(), "U-Boot-Gerät erkannt, Platz a aktiv"))
reboots.clear()
opi._install(f"{base}/u/opi", "0.19.0")
results.append(ok(uread("kiosk-boot.txt") == "slot=a\ntrial=b\n", "kiosk-boot.txt: fester Platz a, Probestart b"))
results.append(ok(uread("b", "cmdline.txt").startswith(f"bootargs=root={ota.DISK}p3 "), "cmdline.txt (U-Boot-Format) mit neuer Root-Partition"))
results.append(ok(reboots and reboots[-1] == ["systemctl", "reboot"], "normaler Neustart (U-Boot wertet trial= aus)"))
slot.update(cur="b", trial=True)
opi.boot_check()
opi.confirm()
results.append(ok(uread("kiosk-boot.txt") == "slot=b\n" and ota.status["state"] == "done", "bestätigt: Platz b startet dauerhaft"))
opi._install(f"{base}/u/opi", "0.19.0")  # von b nach a
slot.update(cur="b", trial=False)  # U-Boot hat beim Probestart trial= gelöscht, Neustart landet wieder in b
with open(os.path.join(uboot, "kiosk-boot.txt"), "w") as f:
    f.write("slot=b\n")
opi.boot_check()
results.append(ok(ota.status["state"] == "error" and uread("kiosk-boot.txt") == "slot=b\n", "Rückfall gemeldet, Platz b bleibt"))
files["/u/pi"] = bundle("0.19.1", rootfs)
opi._run(f"{base}/u/pi", "0.19.1")
results.append(ok(ota.status["state"] == "error" and "passt nicht" in ota.status["message"] and uread("kiosk-boot.txt") == "slot=b\n", "Pi-Paket auf dem Orange Pi abgelehnt"))

# --- Signierte Pakete: Abbild mit Update-Schlüssel (/etc/kiosk/update.pub) -------------------------------
print("6. Signierte Pakete")
ota.Ota.board = staticmethod(lambda: "zero2w")
slot.update(cur="b", trial=False)
secret, other = os.urandom(32), os.urandom(32)
keyfile = os.path.join(tmp, "update.pub")
with open(keyfile, "w") as f:
    f.write(ed25519_sign.pem(ed25519_sign.public_key(secret)))
rootfs2 = os.urandom(2 << 20)
good = entries("0.20.0", rootfs2)
evil = entries("0.20.0", os.urandom(2 << 20))  # gleiche Version, fremder Inhalt
sig_good = ed25519_sign.manifest_sig(secret, good[0][1])
forged = json.loads(sig_good)
forged["sig"] = json.loads(ed25519_sign.manifest_sig(other, good[0][1]))["sig"]  # passende Kennung, falscher Schlüssel
files["/s/signed"] = pack([good[0], ("manifest.sig", sig_good), *good[1:]])


def snapshot():
    """Boot-Partition und beide Systemplätze – nach einem abgelehnten Paket muss alles gleich sein."""
    state = {}
    for root, _dirs, names in os.walk(boot):
        for n in names:
            p = os.path.join(root, n)
            with open(p, "rb") as f:
                state[os.path.relpath(p, boot)] = f.read()
    for part in ("p2", "p3"):
        p = ota.DISK + part
        state[part] = open(p, "rb").read() if os.path.exists(p) else None
    return state


ota.PUBKEY = keyfile
results.append(ok(ota.key_id() == ed25519.key_id(ed25519_sign.public_key(secret)), "Kennung des eingebauten Schlüssels wird gemeldet"))
for path, items, why, what in (
    ("/s/unsigned", good, "nicht signiert", "Paket ohne Signatur"),
    ("/s/other", [good[0], ("manifest.sig", ed25519_sign.manifest_sig(other, good[0][1])), *good[1:]], "anderen Schlüssel", "mit fremdem Schlüssel signiert"),
    ("/s/forged", [good[0], ("manifest.sig", json.dumps(forged).encode()), *good[1:]], "ungültig", "gefälschte Signatur mit passender Kennung"),
    ("/s/swapped", [evil[0], ("manifest.sig", sig_good), *evil[1:]], "ungültig", "fremdes Manifest mit echter Signatur"),
    ("/s/double", [good[0], ("manifest.sig", sig_good), evil[0], *evil[1:]], "doppelt", "zweites Manifest nach der geprüften Signatur"),
    ("/s/sig-first", [("manifest.sig", sig_good), *good], "fehlt am Anfang", "Signatur vor dem Manifest"),
    ("/s/sig-last", [*good, ("manifest.sig", sig_good)], "nicht signiert", "Signatur erst nach den Systemteilen"),
    ("/s/garbage", [good[0], ("manifest.sig", b"kaputt"), *good[1:]], "unlesbar", "unlesbare Signatur"),
):
    files[path] = pack(items)
    before = snapshot()
    reboots.clear()
    inst._run(f"{base}{path}", "0.20.0")
    msg = ota.status["message"]
    results.append(ok(ota.status["state"] == "error" and why in msg and snapshot() == before and not reboots, f"{what}: abgelehnt, nichts geschrieben ({msg})"))

with open(keyfile, "w") as f:
    f.write("kein Schlüssel")
before = snapshot()
inst._run(f"{base}/s/signed", "0.20.0")
results.append(ok(ota.status["state"] == "error" and "beschädigt" in ota.status["message"] and snapshot() == before, "beschädigte Schlüsseldatei: nichts installiert (lieber kein Update als ein ungeprüftes)"))
results.append(ok(ota.key_id() is None, "beschädigte Schlüsseldatei: keine Kennung gemeldet"))
with open(keyfile, "w") as f:
    f.write(ed25519_sign.pem(ed25519_sign.public_key(secret)))

reboots.clear()
inst._install(f"{base}/s/signed", "0.20.0")
results.append(ok(open(os.path.join(boot, "a", "Image"), "rb").read() == b"kernel-0.20.0" and open(ota.DISK + "p2", "rb").read() == rootfs2, "gültig signiertes Paket wird installiert"))
results.append(ok("os_prefix=a/" in read("tryboot.txt") and reboots and "tryboot" in reboots[-1][-1], "Probestart wie bei unsignierten Paketen"))
inst.boot_check()  # Neustart landet wieder in Platz b (Rückfall) – aufräumen für die nächsten Schritte

ota.PUBKEY = os.path.join(tmp, "kein-schluessel.pub")
results.append(ok(ota.key_id() is None, "ohne Schlüssel im Abbild: keine Kennung"))
inst._install(f"{base}/s/signed", "0.20.0")
results.append(ok(ota.status["state"] == "reboot" and open(ota.DISK + "p2", "rb").read() == rootfs2, "ohne Schlüssel im Abbild: signiertes Paket wird wie bisher installiert (Signatur übergangen)"))
inst.boot_check()

srv.shutdown()

# --- Download mit Aussetzern: abgebrochene und stockende Verbindungen werden fortgesetzt ---------------
print("Download mit Aussetzern")
blob = os.urandom(5 * 1024 * 1024 + 123)
calls = {"n": 0, "ranges": []}


class Flaky(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        calls["n"] += 1
        rng = self.headers.get("Range")
        start = int(rng.split("=")[1].split("-")[0]) if rng else 0
        calls["ranges"].append(start)
        part = blob[start:]
        self.send_response(206 if rng else 200)
        if rng:
            self.send_header("Content-Range", f"bytes {start}-{len(blob) - 1}/{len(blob)}")
        self.send_header("Content-Length", str(len(part)))
        self.end_headers()
        try:
            if calls["n"] == 1:
                self.wfile.write(part[: 1024 * 1024])  # 1. Versuch: Verbindung bricht ab
                return
            if calls["n"] == 2:
                self.wfile.write(part[: 512 * 1024])
                self.wfile.flush()
                time.sleep(1.5)  # 2. Versuch: Verbindung stockt (länger als die Wartezeit)
                return
            self.wfile.write(part)
        except OSError:
            pass

    def log_message(self, *a):
        pass


fsrv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Flaky)
threading.Thread(target=fsrv.serve_forever, daemon=True).start()
ota.READ_TIMEOUT = 0.5
real_sleep = ota.time.sleep
ota.time.sleep = lambda s: None  # keine echten Pausen zwischen den Versuchen
try:
    r = ota._Resumable(f"http://127.0.0.1:{fsrv.server_port}/x", {}, lambda *a: None)
    got = bytearray()
    while True:
        chunk = r.read(64 * 1024)
        if not chunk:
            break
        got += chunk
finally:
    ota.time.sleep = real_sleep
    fsrv.shutdown()
results.append(ok(bytes(got) == blob, f"vollständig und unverändert nach Abbruch und Stocken ({calls['n']} Verbindungen)"))
results.append(ok(calls["ranges"][0] == 0 and all(x > 0 for x in calls["ranges"][1:]), "setzt jeweils beim letzten Byte fort statt von vorn"))
results.append(ok(not ota.busy(), "kein Update als laufend gemeldet"))

print(f"\n{sum(results)}/{len(results)} Prüfungen bestanden")
sys.exit(0 if all(results) else 1)
