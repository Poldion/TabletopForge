"""Nur für Tests: Ed25519 signieren (RFC 8032, Abschnitt 6) – mit der Punktarithmetik aus ed25519.py.

Auf dem Gerät wird nur geprüft; signiert wird beim Bauen mit OpenSSL. Die Tests brauchen trotzdem Signaturen –
mit diesem Helfer und den Testvektoren aus RFC 8032 werden Signieren und Prüfen gegeneinander abgesichert.
"""
import base64
import hashlib
import json

import ed25519


def _compress(p):
    zinv = ed25519._inv(p[2])
    x = p[0] * zinv % ed25519.P
    y = p[1] * zinv % ed25519.P
    return int.to_bytes(y | ((x & 1) << 255), 32, "little")


def _expand(secret):
    h = hashlib.sha512(secret).digest()
    a = int.from_bytes(h[:32], "little")
    a &= (1 << 254) - 8
    a |= 1 << 254
    return a, h[32:]


def public_key(secret):
    a, _ = _expand(secret)
    return _compress(ed25519._mul(a, ed25519.G))


def sign(secret, msg):
    a, prefix = _expand(secret)
    pub = _compress(ed25519._mul(a, ed25519.G))
    r = int.from_bytes(hashlib.sha512(prefix + msg).digest(), "little") % ed25519.L
    rs = _compress(ed25519._mul(r, ed25519.G))
    k = int.from_bytes(hashlib.sha512(rs + pub + msg).digest(), "little") % ed25519.L
    s = (r + k * a) % ed25519.L
    return rs + int.to_bytes(s, 32, "little")


def pem(public):
    """Öffentlichen Schlüssel als PEM, wie „openssl pkey -pubout“ ihn schreibt."""
    body = base64.b64encode(ed25519.SPKI_PREFIX + public).decode()
    return f"-----BEGIN PUBLIC KEY-----\n{body}\n-----END PUBLIC KEY-----\n"


def manifest_sig(secret, manifest_raw):
    """Inhalt von manifest.sig wie aus kiosk/buildroot/board/update-signing.sh."""
    sig = base64.b64encode(sign(secret, manifest_raw)).decode()
    return (json.dumps({"format": 1, "alg": "ed25519", "key": ed25519.key_id(public_key(secret)), "sig": sig}) + "\n").encode()
