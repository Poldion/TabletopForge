"""Prüfung von Ed25519-Signaturen (RFC 8032) in reinem Python – für signierte Update-Pakete.

Warum eigener Code: Im Buildroot-Abbild gibt es weder das Programm „openssl“ noch ein Python-Modul mit Ed25519
(das ssl-Modul kann nur TLS, hashlib nur Prüfsummen). Eine weitere Bibliothek nur dafür ins Abbild zu nehmen lohnt
nicht: Die Prüfung läuft einmal je Update über wenige hundert Bytes (das Manifest mit den SHA-256-Prüfsummen der
Teile) und braucht auch auf dem Pi Zero 2 W nur Sekundenbruchteile.

Der Code folgt der Python-Referenz aus RFC 8032 Abschnitt 6 (nur der Teil zum Prüfen) und wird in
kiosk/tests/test_ed25519.py mit den Testvektoren aus RFC 8032 Abschnitt 7.1 sowie gegen OpenSSL geprüft.
Signieren gehört nicht hierher – das macht beim Bauen OpenSSL mit dem privaten Schlüssel (siehe kiosk/update-key.sh).

Zeitkonstanz spielt keine Rolle: Geprüft wird mit öffentlichen Daten, ein Geheimnis gibt es auf dem Gerät nicht.
"""
import base64
import hashlib

# Primkörper, Kurvenkonstante d, Gruppenordnung L (in RFC 8032 „q“ bzw. „L“)
P = 2**255 - 19
L = 2**252 + 27742317777372353535851937790883648493


def _inv(x):
    return pow(x, P - 2, P)


D = -121665 * _inv(121666) % P
SQRT_M1 = pow(2, (P - 1) // 4, P)  # Wurzel aus -1


# Punkte in erweiterten Koordinaten (X, Y, Z, T) mit x = X/Z, y = Y/Z, x*y = T/Z

def _add(p, q):
    a = (p[1] - p[0]) * (q[1] - q[0]) % P
    b = (p[1] + p[0]) * (q[1] + q[0]) % P
    c = 2 * p[3] * q[3] * D % P
    d = 2 * p[2] * q[2] % P
    e, f, g, h = b - a, d - c, d + c, b + a
    return (e * f % P, g * h % P, f * g % P, e * h % P)


def _mul(s, p):
    """s * p (Verdoppeln und Addieren)."""
    q = (0, 1, 1, 0)  # neutrales Element
    while s > 0:
        if s & 1:
            q = _add(q, p)
        p = _add(p, p)
        s >>= 1
    return q


def _equal(p, q):
    # x1/z1 == x2/z2 und y1/z1 == y2/z2, ohne zu dividieren
    return (p[0] * q[2] - q[0] * p[2]) % P == 0 and (p[1] * q[2] - q[1] * p[2]) % P == 0


def _recover_x(y, sign):
    """x zur y-Koordinate mit dem gewünschten niedrigsten Bit; None, wenn es keinen Kurvenpunkt gibt."""
    if y >= P:
        return None  # nicht kanonisch kodiert
    x2 = (y * y - 1) * _inv(D * y * y + 1) % P
    if x2 == 0:
        return None if sign else 0  # x = 0 mit gesetztem Vorzeichenbit ist ungültig (RFC 8032, 5.1.3)
    x = pow(x2, (P + 3) // 8, P)
    if (x * x - x2) % P != 0:
        x = x * SQRT_M1 % P
    if (x * x - x2) % P != 0:
        return None
    if (x & 1) != sign:
        x = P - x
    return x


def _decompress(s):
    if len(s) != 32:
        return None
    y = int.from_bytes(s, "little")
    sign = y >> 255
    y &= (1 << 255) - 1
    x = _recover_x(y, sign)
    if x is None:
        return None
    return (x, y, 1, x * y % P)


_GY = 4 * _inv(5) % P
_GX = _recover_x(_GY, 0)
G = (_GX, _GY, 1, _GX * _GY % P)  # Basispunkt


def verify(public, msg, signature):
    """True, wenn signature (64 Bytes) eine gültige Ed25519-Signatur von msg zum Schlüssel public (32 Bytes) ist."""
    if not isinstance(public, (bytes, bytearray)) or not isinstance(signature, (bytes, bytearray)):
        return False
    if len(public) != 32 or len(signature) != 64:
        return False
    a = _decompress(public)
    if a is None:
        return False
    r_bytes = bytes(signature[:32])
    r = _decompress(r_bytes)
    if r is None:
        return False
    s = int.from_bytes(signature[32:], "little")
    if s >= L:
        return False  # nicht kanonisch (sonst wären Signaturen formbar)
    k = int.from_bytes(hashlib.sha512(r_bytes + bytes(public) + bytes(msg)).digest(), "little") % L
    return _equal(_mul(s, G), _add(r, _mul(k, a)))


# --- Schlüsseldatei -------------------------------------------------------------------------------------------

# Öffentlicher Ed25519-Schlüssel als SubjectPublicKeyInfo (so schreibt ihn „openssl pkey -pubout“): feste 12 Bytes,
# dann die 32 Bytes des Schlüssels
SPKI_PREFIX = bytes.fromhex("302a300506032b6570032100")


def public_key_from_pem(text):
    """32-Byte-Schlüssel aus einer PEM-Datei („-----BEGIN PUBLIC KEY-----“); ValueError bei allem anderen."""
    lines = [line.strip() for line in str(text).strip().splitlines() if line.strip()]
    if len(lines) < 3 or lines[0] != "-----BEGIN PUBLIC KEY-----" or lines[-1] != "-----END PUBLIC KEY-----":
        raise ValueError("keine PEM-Datei mit öffentlichem Schlüssel")
    der = base64.b64decode("".join(lines[1:-1]), validate=True)
    if len(der) != len(SPKI_PREFIX) + 32 or not der.startswith(SPKI_PREFIX):
        raise ValueError("kein Ed25519-Schlüssel")
    return der[len(SPKI_PREFIX):]


def key_id(public):
    """Kurze Kennung eines Schlüssels (erste 16 Hex-Zeichen von SHA-256) – zum Vergleichen in der Oberfläche."""
    return hashlib.sha256(bytes(public)).hexdigest()[:16]
