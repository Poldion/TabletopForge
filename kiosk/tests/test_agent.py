"""Tests für Kiosk-Agent und Einrichtungsmodus – laufen ohne Raspberry Pi.

Aufruf aus dem Projektordner:  python kiosk/tests/test_agent.py
Der Abgleich mit dem Server wird nur geprüft, wenn unter http://localhost:3000 ein Server läuft.
"""
import importlib.util
import json
import os
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
KDIR = os.path.join(ROOT, "kiosk", "files", "rootfs", "opt", "kiosk")
sys.path.insert(0, KDIR)
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("agent", os.path.join(KDIR, "agent.py"))
agent = importlib.util.module_from_spec(spec)
spec.loader.exec_module(agent)
import setup_ap  # noqa: E402

ok = lambda cond, msg: print(("  OK   " if cond else "  FEHLER ") + msg) or cond
results = []

# --- 1. Backup und Reparatur -----------------------------------------------------------
print("1. Backup")
tmp = tempfile.mkdtemp()
agent.CONFIG = os.path.join(tmp, "kiosk.json")
agent.BACKUP = agent.CONFIG + ".bak"
agent.sh = lambda *a, **k: ""  # kein mount unter Windows
if not hasattr(os, "sync"):
    os.sync = lambda: None  # gibt es nur unter Linux
cfg = {**agent.DEFAULTS, "serverUrl": "http://srv:4300", "wifi": [{"ssid": "Zuhause", "psk": "geheim123"}]}
agent.write_config(cfg)
results.append(ok(os.path.exists(agent.BACKUP) and json.load(open(agent.BACKUP))["serverUrl"] == "http://srv:4300", "Sicherung wird mitgeschrieben"))
with open(agent.CONFIG, "w") as f:
    f.write('{"serverUrl": "http://srv:43')  # Stromausfall mitten im Schreiben
loaded = agent.load_config()
results.append(ok(loaded["serverUrl"] == "http://srv:4300" and loaded["wifi"][0]["psk"] == "geheim123", "beschädigte kiosk.json → Werte aus der Sicherung"))
results.append(ok(json.load(open(agent.CONFIG))["serverUrl"] == "http://srv:4300", "kiosk.json aus der Sicherung repariert"))
os.remove(agent.CONFIG)
os.remove(agent.BACKUP)
results.append(ok(agent.load_config()["serverUrl"] == "", "beide fehlen → Standardwerte, kein Absturz"))

# --- 2. Einrichtungsseite -------------------------------------------------------------
print("2. Einrichtungsseite")
state = {"cfg": dict(cfg)}
saved = []
networks = [{"ssid": "Zuhause", "signal": 80, "secure": True}, {"ssid": "Spielort", "signal": 55, "secure": True}]
portal = setup_ap.Portal(lambda: state["cfg"], networks, "pi-abcd1234", lambda c: (saved.append(c), state.update(cfg=c)), port=8765, host="127.0.0.1").start()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


opener = urllib.request.build_opener(NoRedirect)


def get(path, host="127.0.0.1"):
    req = urllib.request.Request(f"http://127.0.0.1:8765{path}", headers={"Host": host})
    try:
        r = opener.open(req, timeout=5)
        return r.status, r.read().decode(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), e.headers


def post(data, lang=None):
    body = urllib.parse.urlencode(data).encode()
    req = urllib.request.Request("http://127.0.0.1:8765/save", data=body, method="POST", headers={"Accept-Language": lang} if lang else {})
    try:
        r = urllib.request.urlopen(req, timeout=5)
        return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


code, body, _ = get("/")
results.append(ok(code == 200 and "Spielort (55 %)" in body and 'value="http://srv:4300"' in body, "Formular mit WLAN-Liste und Server-Adresse"))
results.append(ok("geheim123" not in body, "gespeichertes Passwort wird nie angezeigt"))
code, _, headers = get("/generate_204", host="connectivitycheck.gstatic.com")
results.append(ok(code == 302 and headers.get("Location") == "http://10.42.0.1/", "Android-Prüfung → Weiterleitung zur Einrichtung (Captive Portal)"))
code, _, headers = get("/hotspot-detect.html", host="captive.apple.com")
results.append(ok(code == 302, "iOS-Prüfung → Weiterleitung zur Einrichtung"))
results.append(ok('lang="en"' in body and "Set up game table" in body and "Save &amp; connect" in body, "Einrichtungsseite ohne Sprachangabe englisch"))
de_req = urllib.request.Request("http://127.0.0.1:8765/", headers={"Host": "127.0.0.1", "Accept-Language": "de-DE,de;q=0.9,en;q=0.8"})
de_body = opener.open(de_req, timeout=5).read().decode()
results.append(ok('lang="de"' in de_body and "Spieltisch einrichten" in de_body and "Speichern &amp; verbinden" in de_body, "Einrichtungsseite deutsch, wenn das Handy Deutsch nennt"))
results.append(ok(setup_ap.pick_lang("fr-FR,fr;q=0.9") == "en" and setup_ap.pick_lang("fr,de;q=0.8,en;q=0.5") == "de" and setup_ap.pick_lang("en-US,de;q=0.9") == "en" and setup_ap.pick_lang("") == "en", "Sprachwahl: Englisch als Rückfall, sonst die bevorzugte von de/en"))
code, body = post({"ssid": "Spielort", "psk": "kurz", "serverUrl": "http://srv:4300"})
results.append(ok(code == 400 and "at least 8 characters" in body and not saved, "zu kurzes Passwort wird abgelehnt (englisch)"))
code, body = post({"ssid": "Spielort", "psk": "kurz", "serverUrl": "http://srv:4300"}, lang="de")
results.append(ok(code == 400 and "mindestens 8 Zeichen" in body and not saved, "zu kurzes Passwort wird abgelehnt (deutsch)"))
code, body = post({"ssid": "", "psk": "", "serverUrl": ""})
results.append(ok(code == 400 and not saved, "leere Pflichtfelder werden abgelehnt"))
code, body = post({"ssid": "Spielort", "psk": "spielort-pw", "serverUrl": "192.168.1.10:3000", "hostname": "Tisch-2"})
new = saved[-1] if saved else {}
results.append(ok(code == 200 and portal.saved.is_set(), "Speichern beendet den Einrichtungsmodus"))
results.append(ok([w["ssid"] for w in new.get("wifi", [])] == ["Spielort", "Zuhause"], "gewähltes WLAN steht vorn, bisherige bleiben erhalten"))
results.append(ok(new.get("wifi", [{}, {}])[1].get("psk") == "geheim123", "Passwort des alten WLANs bleibt erhalten"))
results.append(ok(new.get("serverUrl") == "http://192.168.1.10:3000" and new.get("hostname") == "tisch-2", "http:// ergänzt, Hostname normalisiert"))
results.append(ok(new.get("localChange") is True, "Änderung wird für den Server markiert"))
n_saved = len(saved)
code, body = post({"ssid": "Zuhause", "psk": "", "serverUrl": "http://srv:4300"})
results.append(ok(code == 200 and len(saved) == n_saved, "doppelt abgeschickt → nur einmal gespeichert"))
again = setup_ap.apply_form(saved[-1], {"ssid": "Zuhause", "psk": "", "serverUrl": "http://srv:4300"})
results.append(ok(again["wifi"][0] == {"ssid": "Zuhause", "psk": "geheim123"}, "leeres Passwortfeld behält das gespeicherte"))
portal.stop()
results.append(ok(setup_ap.ap_credentials("pi-abcd1234") == ("DnD-Kiosk-1234", "dnd-abcd1234"), "Hotspot-Name und -Passwort aus der Geräte-ID"))

# --- 2b. Werte vom Server und Hotspot-Passwort ------------------------------------------
print("2b. Werte vom Server")
import re  # noqa: E402
import subprocess  # noqa: E402

agent.RUN = tmp
agent.write_start_page({**agent.DEFAULTS, "serverUrl": "http://srv:4300"}, "Searching for Wi-Fi …", setup=("DnD-Kiosk-1234", "abc-def-ghj-kmn"), early=True)
start_page = open(os.path.join(tmp, "start.html"), encoding="utf-8").read()
results.append(ok('<html lang="en">' in start_page and "Setup mode" in start_page and '<div class="setup" lang="de" hidden>' in start_page and "Einrichtungsmodus" in start_page and "Searching for Wi-Fi …" in start_page, "Startseite: englisch, deutsche Fassung der Anleitung dabei"))
results.append(ok("Geräte-ID" not in start_page.split("<script>")[0].replace('data-de="Geräte-ID"', ""), "Startseite: Gerätedaten englisch beschriftet"))
marker = os.path.join(tmp, "PWNED")
evil = {**agent.DEFAULTS, "monitor": {"output": f'1280x720@60"; touch {marker}; echo "'}, "browser": {"engine": "cog", "flags": '--a"; touch x'}}
agent.write_browser_env(evil)
subprocess.run(["sh", "-c", f". {os.path.join(tmp, 'browser.env')}"], check=False)
results.append(ok(not os.path.exists(marker), "browser.env: eingeschleuster Befehl im HDMI-Modus läuft nicht"))
env = open(os.path.join(tmp, "browser.env")).read()
results.append(ok("KIOSK_MODE=" in env and "touch" not in env, "ungültiger HDMI-Modus wird zu „auto“"))
good = {**agent.DEFAULTS, "monitor": {"output": "1920x1080@60"}, "browser": {"engine": "cog", "flags": "--enable-x --y=1"}}
agent.write_browser_env(good)
out = subprocess.run(["sh", "-c", f'. {os.path.join(tmp, "browser.env")}; printf "%s|%s" "$KIOSK_MODE" "$KIOSK_EXTRA_FLAGS"'], capture_output=True, text=True).stdout
results.append(ok(out == "1920x1080@60|--enable-x --y=1", f"gültige Werte kommen unverändert im Startskript an ({out})"))
results.append(ok(agent.output_mode({"monitor": {"output": "1280x720@60 init=/bin/sh"}}) == "auto", "Kernel-Parameter im HDMI-Modus werden verworfen"))
results.append(ok(agent.output_mode({"monitor": {"output": "3840x2160@30"}}) == "3840x2160@30", "gültiger HDMI-Modus bleibt"))
base = {**agent.DEFAULTS, "serverUrl": "http://srv:4300", "hostname": "tisch", "country": "DE"}
bad = agent.merge_desired(base, {"rev": 5, "serverUrl": "http://x'; alert(1)//", "hostname": "x\n1.2.3.4 evil", "country": "DE; reboot", "wifi": []})
results.append(ok((bad["serverUrl"], bad["hostname"], bad["country"]) == ("http://srv:4300", "tisch", "DE"), "ungültige Server-Adresse, Hostname und Land vom Server werden nicht übernommen"))
fine = agent.merge_desired(base, {"rev": 6, "serverUrl": "https://forge.example:443", "hostname": "dnd-tisch", "country": "AT", "wifi": []})
results.append(ok((fine["serverUrl"], fine["hostname"], fine["country"]) == ("https://forge.example:443", "dnd-tisch", "AT"), "gültige Werte vom Server werden übernommen"))
hc = {**agent.DEFAULTS}
agent.write_config(hc)
pw = agent.hotspot_password(hc)
results.append(ok(re.fullmatch(r"[a-z2-9]{3}(-[a-z2-9]{3}){3}", pw) is not None, f"Hotspot-Passwort ist zufällig ({pw})"))
results.append(ok(json.load(open(agent.CONFIG)).get("apPassword") == pw and agent.hotspot_password(agent.load_config()) == pw, "Hotspot-Passwort bleibt in kiosk.json"))
results.append(ok(setup_ap.ap_credentials("pi-abcd1234", pw) == ("DnD-Kiosk-1234", pw), "Hotspot nutzt das gespeicherte Passwort"))
results.append(ok("apPassword" not in agent.public_config(agent.load_config()), "Hotspot-Passwort geht nicht an den Server"))

# --- 2c. Update-Schlüssel melden (signierte Updates) ------------------------------------
print("2c. Update-Schlüssel")
import base64  # noqa: E402
import hashlib  # noqa: E402
pub = bytes.fromhex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")  # RFC 8032, TEST 1
agent.ota.PUBKEY = os.path.join(tmp, "update.pub")
with open(agent.ota.PUBKEY, "w") as f:
    f.write("-----BEGIN PUBLIC KEY-----\n" + base64.b64encode(bytes.fromhex("302a300506032b6570032100") + pub).decode() + "\n-----END PUBLIC KEY-----\n")
results.append(ok(agent.platform()["updateKey"] == hashlib.sha256(pub).hexdigest()[:16], "Plattform meldet die Kennung des eingebauten Update-Schlüssels"))
os.remove(agent.ota.PUBKEY)
results.append(ok(agent.platform()["updateKey"] is None, "ohne Schlüssel im Abbild: keine Kennung (nimmt auch unsignierte Pakete)"))

# --- 3. Lokale Änderung an den Server melden -------------------------------------------
print("3. Abgleich mit dem Server")
try:
    urllib.request.urlopen("http://localhost:3000/api/version", timeout=2)
except OSError:
    print("  (übersprungen – kein lokaler Server)")
    print(f"\n{sum(results)}/{len(results)} Prüfungen bestanden")
    sys.exit(0 if all(results) else 1)
agent.device_id = lambda: "pi-abcd1234"
agent.current_ssid = lambda: "Spielort"
agent.RUN = tmp
agent.AUTH_STATE = os.path.join(tmp, "auth.json")
# Altes Gerät mit derselben ID aus früheren Läufen entfernen (sonst passt der Schlüssel nicht)
try:
    urllib.request.urlopen(urllib.request.Request("http://localhost:3000/api/kiosks/pi-abcd1234", method="DELETE"))
except urllib.error.HTTPError:
    pass
local = dict(new, serverUrl="http://localhost:3000")
res = agent.heartbeat(local)
key = local.get("deviceKey")
results.append(ok(isinstance(key, str) and len(key) >= 32 and json.load(open(agent.CONFIG)).get("deviceKey") == key, "Geräteschlüssel erzeugt und in kiosk.json gespeichert"))
state = json.load(open(agent.AUTH_STATE))
results.append(ok(state.get("state") in ("open", "ok"), f"Anmeldestatus für die Startseite geschrieben ({state.get('state')})"))
results.append(ok(isinstance(res.get("ack"), int) and res["ack"] >= 1, f"Server bestätigt lokale Änderung (Stand {res.get('ack')})"))
kiosks = json.load(urllib.request.urlopen("http://localhost:3000/api/kiosks"))
k = next(x for x in kiosks if x["id"] == "pi-abcd1234")
results.append(ok([w["ssid"] for w in k["desired"]["wifi"]] == ["Spielort", "Zuhause"] and all(w["hasPsk"] for w in k["desired"]["wifi"]), "Server kennt die neuen Netze (ohne Passwörter)"))
acked = dict(local, rev=res["ack"])
acked.pop("localChange")
res2 = agent.heartbeat(acked)
results.append(ok(res2.get("desired") is None and res2.get("ack") is None, "danach kein erneuter Abgleich nötig"))
try:
    agent.heartbeat(dict(acked, deviceKey="x" * 43))
    results.append(ok(False, "fremder Schlüssel für dieselbe Geräte-ID wird abgelehnt"))
except urllib.error.HTTPError as exc:
    results.append(ok(exc.code == 401, "fremder Schlüssel für dieselbe Geräte-ID wird abgelehnt"))
urllib.request.urlopen(urllib.request.Request("http://localhost:3000/api/kiosks/pi-abcd1234", method="DELETE"))

print(f"\n{sum(results)}/{len(results)} Prüfungen bestanden")
sys.exit(0 if all(results) else 1)
