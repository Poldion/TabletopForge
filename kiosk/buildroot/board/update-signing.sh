# Signierte Update-Pakete – gemeinsame Teile für post-build.sh (öffentlicher Schlüssel ins Abbild) und post-image.sh
# (Manifest signieren). Wird mit „.“ eingebunden, deshalb nur POSIX-sh (post-build.sh läuft unter /bin/sh).
#
# Der private Schlüssel kommt aus KIOSK_UPDATE_KEY – build.sh prüft ihn vor dem Bauen und setzt die Variable. Er liegt
# nie im Repository (Schlüssel anlegen: kiosk/update-key.sh). Ohne Schlüssel entstehen Abbild und Paket wie bisher:
# kein /etc/kiosk/update.pub, kein manifest.sig – solche Geräte installieren auch unsignierte Pakete.
#
# Signatur: Ed25519 über die Bytes von manifest.json (darin Größe und SHA-256 von boot.tar und rootfs.squashfs), als
# manifest.sig direkt hinter dem Manifest im .kup:  {"format":1,"alg":"ed25519","key":"<Kennung>","sig":"<Base64>"}
# Kennung = erste 16 Hex-Zeichen von SHA-256 der 32 Bytes des öffentlichen Schlüssels (wie ota.key_id im Agenten).

# Kennung des Schlüssels aus KIOSK_UPDATE_KEY
kiosk_update_key_id() {
  _kid_tmp="$(mktemp)"
  openssl pkey -in "$KIOSK_UPDATE_KEY" -pubout -outform DER -out "$_kid_tmp"
  # Ed25519 als SubjectPublicKeyInfo: 12 Bytes Kopf + 32 Bytes Schlüssel
  if [ "$(wc -c < "$_kid_tmp")" -ne 44 ]; then
    rm -f "$_kid_tmp"
    echo "!! $KIOSK_UPDATE_KEY is not an Ed25519 key" >&2
    return 1
  fi
  tail -c 32 "$_kid_tmp" | sha256sum | cut -c1-16
  rm -f "$_kid_tmp"
}

# Öffentlichen Schlüssel ins Abbild legen – ohne Schlüssel einen alten entfernen (Buildroot behält das
# Zielverzeichnis zwischen zwei Läufen, ein früher eingebauter Schlüssel bliebe sonst stehen)
kiosk_install_update_key() { # kiosk_install_update_key <TARGET_DIR>
  _iuk_dest="$1/etc/kiosk/update.pub"
  if [ -n "${KIOSK_UPDATE_KEY:-}" ]; then
    mkdir -p "$1/etc/kiosk"
    openssl pkey -in "$KIOSK_UPDATE_KEY" -pubout -out "$_iuk_dest"
    chmod 644 "$_iuk_dest"
    echo ">> Update key $(kiosk_update_key_id) built into the image (/etc/kiosk/update.pub): devices only install signed packages"
  else
    rm -f "$_iuk_dest"
    rmdir "$1/etc/kiosk" 2>/dev/null || true
    echo "!! No update key: this image also installs UNSIGNED update packages"
  fi
}

# manifest.sig neben manifest.json schreiben (ohne Schlüssel: keine Signatur, eine alte wird entfernt)
kiosk_sign_manifest() { # kiosk_sign_manifest <Ordner mit manifest.json>
  rm -f "$1/manifest.sig"
  [ -n "${KIOSK_UPDATE_KEY:-}" ] || return 0
  _sm_tmp="$(mktemp -d)"
  openssl pkeyutl -sign -inkey "$KIOSK_UPDATE_KEY" -rawin -in "$1/manifest.json" -out "$_sm_tmp/sig.bin"
  # Gegenprobe mit dem öffentlichen Schlüssel, bevor das Paket entsteht
  openssl pkey -in "$KIOSK_UPDATE_KEY" -pubout -out "$_sm_tmp/pub.pem"
  openssl pkeyutl -verify -pubin -inkey "$_sm_tmp/pub.pem" -rawin -in "$1/manifest.json" -sigfile "$_sm_tmp/sig.bin" >/dev/null
  _sm_id="$(kiosk_update_key_id)"
  printf '{"format":1,"alg":"ed25519","key":"%s","sig":"%s"}\n' "$_sm_id" "$(base64 -w0 < "$_sm_tmp/sig.bin")" > "$1/manifest.sig"
  rm -rf "$_sm_tmp"
}
