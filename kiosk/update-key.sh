#!/bin/bash
# Legt einmalig das Schlüsselpaar für signierte Kiosk-Updates an (Ed25519, mit OpenSSL).
#
#   kiosk/update-key.sh [pfad]
#     Standard: $KIOSK_UPDATE_KEY, sonst ~/.config/tabletop-forge/kiosk-update.key – dort findet ihn
#     kiosk/buildroot/build.sh von selbst.
#   Unter Windows in der Build-Distribution:  wsl -d dnd-buildroot -- bash kiosk/update-key.sh
#
# Es entstehen der private Schlüssel (…/kiosk-update.key) und daneben der öffentliche (…/kiosk-update.pub).
# - Der private Schlüssel bleibt auf dem Rechner, der die Images baut, und gehört NIE ins Repository.
#   Unbedingt sichern: Geht er verloren, lassen sich Geräte, deren Image ihn kennt, nur noch durch neues Flashen
#   aktualisieren. Wer ihn hat, kann Updates für diese Geräte bauen.
# - Der öffentliche Schlüssel kommt beim Bauen ins Image (/etc/kiosk/update.pub). Auf dem Server optional als
#   KIOSK_UPDATE_PUBKEY – dann nimmt er nur damit signierte Pakete an.
set -euo pipefail
REPO="$(realpath -m "$(dirname "$0")/..")"
KEY="$(realpath -m "${1:-${KIOSK_UPDATE_KEY:-$HOME/.config/tabletop-forge/kiosk-update.key}}")"
case "$KEY" in
  "$REPO"/*) echo "!! The private key must not be stored inside the repository ($REPO) – choose a path outside." >&2; exit 1 ;;
esac
if [ -e "$KEY" ]; then
  echo "!! $KEY already exists and is left unchanged." >&2
  echo "   Devices whose image contains that key only install packages signed with it." >&2
  exit 1
fi
command -v openssl >/dev/null || { echo "!! openssl is missing (sudo apt-get install openssl)" >&2; exit 1; }
PUB="${KEY%.key}.pub"
[ "$PUB" != "$KEY" ] || PUB="$KEY.pub"

(umask 077 && mkdir -p "$(dirname "$KEY")" && openssl genpkey -algorithm ed25519 -out "$KEY")
openssl pkey -in "$KEY" -pubout -out "$PUB"
ID="$(openssl pkey -in "$KEY" -pubout -outform DER | tail -c 32 | sha256sum | cut -c1-16)"

echo "Private key: $KEY"
echo "             keep it secret, back it up – never commit it"
echo "Public key:  $PUB (key id $ID)"
echo
echo "Image build: kiosk/buildroot/build.sh signs with it automatically"
[ "$KEY" = "$(realpath -m "$HOME/.config/tabletop-forge/kiosk-update.key")" ] || echo "             (this is not the default path: set KIOSK_UPDATE_KEY=$KEY)"
echo "Server (optional, only accepts packages signed with this key):"
echo "             KIOSK_UPDATE_PUBKEY=$(sed -n 2p "$PUB")"
