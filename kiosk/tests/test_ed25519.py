"""Tests für die Ed25519-Prüfung auf dem Kiosk (kiosk/files/rootfs/opt/kiosk/ed25519.py) – laufen ohne Gerät.

Aufruf aus dem Projektordner:  python kiosk/tests/test_ed25519.py
Prüft mit den Testvektoren aus RFC 8032 (Abschnitt 7.1), mit absichtlich falschen und nicht kanonischen Signaturen
und – wenn das Programm openssl da ist – mit Schlüsseln und Signaturen von OpenSSL (so wie beim Bauen der Pakete).
"""
import os
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "kiosk", "files", "rootfs", "opt", "kiosk"))
sys.path.insert(1, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import ed25519  # noqa: E402
import ed25519_sign  # noqa: E402

ok = lambda cond, msg: print(("  OK   " if cond else "  FEHLER ") + msg) or cond
results = []
h = bytes.fromhex

# RFC 8032, Abschnitt 7.1: geheimer Schlüssel, öffentlicher Schlüssel, Nachricht, Signatur
VECTORS = [
    ("TEST 1",
     "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
     "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
     "",
     "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b"),
    ("TEST 2",
     "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb",
     "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c",
     "72",
     "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00"),
    ("TEST 3",
     "c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7",
     "fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025",
     "af82",
     "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a"),
    ("TEST SHA(abc)",
     "833fe62409237b9d62ec77587520911e9a759cec1d19755b7da901b96dca3d42",
     "ec172b93ad5e563bf4932c70e1245034c35467ef2efd4d64ebf819683467e2bf",
     "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
     "dc2a4459e7369633a52b1bf277839a00201009a3efbf3ecb69bea2186c26b58909351fc9ac90b3ecfdfbc7c66431e0303dca179c138ac17ad9bef1177331a704"),
]

print("1. Testvektoren aus RFC 8032")
for name, sk, pk, msg, sig in VECTORS:
    sk, pk, msg, sig = h(sk), h(pk), h(msg), h(sig)
    results.append(ok(ed25519.verify(pk, msg, sig), f"{name}: Signatur gültig"))
    results.append(ok(ed25519_sign.public_key(sk) == pk and ed25519_sign.sign(sk, msg) == sig, f"{name}: Test-Signierer liefert Schlüssel und Signatur aus dem RFC"))

print("2. Falsche Signaturen werden abgelehnt")
_, sk, pk, msg, sig = VECTORS[2]
sk, pk, msg, sig = h(sk), h(pk), h(msg), h(sig)
other_pk = h(VECTORS[1][2])
flip = lambda b, i: b[:i] + bytes([b[i] ^ 1]) + b[i + 1:]
results.append(ok(not ed25519.verify(pk, msg + b"x", sig), "veränderte Nachricht"))
results.append(ok(not ed25519.verify(pk, flip(msg, 0), sig), "ein Bit der Nachricht gekippt"))
results.append(ok(not ed25519.verify(pk, msg, flip(sig, 3)), "ein Bit von R gekippt"))
results.append(ok(not ed25519.verify(pk, msg, flip(sig, 40)), "ein Bit von S gekippt"))
results.append(ok(not ed25519.verify(other_pk, msg, sig), "anderer Schlüssel"))
s = int.from_bytes(sig[32:], "little")
results.append(ok(not ed25519.verify(pk, msg, sig[:32] + (s + ed25519.L).to_bytes(32, "little")), "S + L (nicht kanonisch, sonst formbar) abgelehnt"))
results.append(ok(not ed25519.verify(pk, msg, sig[:63]) and not ed25519.verify(pk[:31], msg, sig) and not ed25519.verify(pk, msg, b""), "falsche Längen"))
results.append(ok(not ed25519.verify("x" * 32, msg, sig) and not ed25519.verify(pk, msg, None), "falsche Typen"))
results.append(ok(not ed25519.verify(ed25519.P.to_bytes(32, "little"), msg, sig), "Schlüssel mit y ≥ p (nicht kanonisch)"))
results.append(ok(not ed25519.verify((1 | 1 << 255).to_bytes(32, "little"), msg, sig), "Schlüssel x = 0 mit Vorzeichenbit"))
results.append(ok(not ed25519.verify(((ed25519.P - 1) | 1 << 255).to_bytes(32, "little"), msg, sig), "Schlüssel y = p−1 mit Vorzeichenbit"))
results.append(ok(not ed25519.verify(pk, msg, ed25519.P.to_bytes(32, "little") + sig[32:]), "R mit y ≥ p"))
results.append(ok(not ed25519.verify(pk, msg, bytes(64)), "Signatur nur aus Nullen"))

print("3. Schlüsseldatei (PEM) und Kennung")
pem = ed25519_sign.pem(pk)
results.append(ok(ed25519.public_key_from_pem(pem) == pk, "PEM wird gelesen"))
results.append(ok(ed25519.public_key_from_pem("\r\n" + pem.replace("\n", "\r\n") + "\n\n") == pk, "Windows-Zeilenenden und Leerzeilen stören nicht"))
for bad, what in (
    ("", "leere Datei"),
    ("-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----\n", "zu kurz"),
    (pem.replace("MCowBQYDK2VwAyEA", "MCowBQYDK2VxAyEA"), "anderes Verfahren (falsche Kennung im Kopf)"),
    (pem.replace("PUBLIC KEY", "PRIVATE KEY"), "privater Schlüssel"),
    (pem.replace(pem.splitlines()[1], pem.splitlines()[1][:-4] + "!!!!"), "kein Base64"),
):
    try:
        ed25519.public_key_from_pem(bad)
        results.append(ok(False, f"abgelehnt: {what}"))
    except ValueError:
        results.append(ok(True, f"abgelehnt: {what}"))
results.append(ok(ed25519.key_id(pk) == __import__("hashlib").sha256(pk).hexdigest()[:16] and len(ed25519.key_id(pk)) == 16, "Kennung = erste 16 Hex-Zeichen von SHA-256"))

print("4. Zusammenspiel mit OpenSSL (wie beim Bauen)")
if shutil.which("openssl"):
    tmp = tempfile.mkdtemp()
    try:
        key, pub, data, sigf = (os.path.join(tmp, n) for n in ("k.key", "k.pub", "manifest.json", "sig.bin"))
        run = lambda *a: subprocess.run(["openssl", *a], check=True, capture_output=True)
        run("genpkey", "-algorithm", "ed25519", "-out", key)
        run("pkey", "-in", key, "-pubout", "-out", pub)
        with open(data, "wb") as f:
            f.write(b'{\n  "format": 1,\n  "board": "zero2w",\n  "version": "1.2.3"\n}\n')
        run("pkeyutl", "-sign", "-inkey", key, "-rawin", "-in", data, "-out", sigf)
        okey = ed25519.public_key_from_pem(open(pub).read())
        osig = open(sigf, "rb").read()
        odata = open(data, "rb").read()
        results.append(ok(ed25519.verify(okey, odata, osig), "Signatur von OpenSSL wird angenommen"))
        results.append(ok(not ed25519.verify(okey, odata.replace(b"1.2.3", b"1.2.4"), osig), "…und nach Änderung am Manifest abgelehnt"))
        der = subprocess.run(["openssl", "pkey", "-in", key, "-pubout", "-outform", "DER"], check=True, capture_output=True).stdout
        results.append(ok(der[12:] == okey, "Schlüssel aus PEM gleich dem aus OpenSSL (DER)"))
        # Gegenrichtung: Signatur des Test-Signierers mit OpenSSL prüfen
        with open(sigf, "wb") as f:
            f.write(ed25519_sign.sign(sk, odata))
        with open(pub, "w") as f:
            f.write(ed25519_sign.pem(pk))
        res = subprocess.run(["openssl", "pkeyutl", "-verify", "-pubin", "-inkey", pub, "-rawin", "-in", data, "-sigfile", sigf], capture_output=True)
        results.append(ok(res.returncode == 0, "OpenSSL nimmt die Signatur des Test-Signierers an"))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
else:
    print("  (übersprungen – openssl nicht vorhanden)")

print("5. Dauer")
t0 = time.perf_counter()
for _ in range(5):
    ed25519.verify(pk, msg, sig)
ms = (time.perf_counter() - t0) / 5 * 1000
results.append(ok(ms < 1000, f"eine Prüfung dauert {ms:.0f} ms (auf dem Pi Zero 2 W etwa zehnmal so lang)"))

print(f"\n{sum(results)}/{len(results)} Prüfungen bestanden")
sys.exit(0 if all(results) else 1)
