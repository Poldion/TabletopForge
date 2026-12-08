#!/bin/bash
# SD-Karten-Image für den Orange Pi Zero 2W: Boot-Partition (boot.scr, kiosk-boot.txt, kiosk.json, Systemplatz a/
# mit Kernel) + Root-Dateisystem (Platz A) – und das Update-Paket für die Verteilung über den Server.
set -euo pipefail
BOARD_DIR="$(dirname "$0")"
KIOSK_DIR="$BR2_EXTERNAL_DND_KIOSK_PATH/kiosk-files"
DTB=sun50i-h618-orangepi-zero2w.dtb

# kiosk.json: Vorlage, optional mit privaten Voreinstellungen (WLAN, Server) aus kiosk.local.json
if [ -f "$KIOSK_DIR/kiosk.local.json" ]; then
  echo ">> Übernehme private Voreinstellungen aus kiosk.local.json"
  jq -s '.[0] * .[1]' "$KIOSK_DIR/boot/kiosk.json" "$KIOSK_DIR/kiosk.local.json" > "$BINARIES_DIR/kiosk.json"
else
  cp "$KIOSK_DIR/boot/kiosk.json" "$BINARIES_DIR/kiosk.json"
fi
cp "$BINARIES_DIR/kiosk.json" "$BINARIES_DIR/kiosk.json.bak"
jq '{serverUrl, hostname, country, wifi: [.wifi[]? | {ssid}]}' "$BINARIES_DIR/kiosk.json"

# Startskript und Platzwahl
mkimage -C none -A arm64 -T script -d "$BOARD_DIR/boot.cmd" "$BINARIES_DIR/boot.scr" >/dev/null
printf 'slot=a\n' > "$BINARIES_DIR/kiosk-boot.txt"

# Systemplatz A: Kernel, Gerätebaum, cmdline.txt
SLOT="$BINARIES_DIR/slot-a"
rm -rf "$SLOT"
mkdir -p "$SLOT"
cp "$BINARIES_DIR/Image" "$BINARIES_DIR/$DTB" "$SLOT/"
cp "$BOARD_DIR/cmdline.txt" "$SLOT/cmdline.txt"

# Update-Paket (tar): manifest.json zuerst, dann boot.tar (Platzinhalt ohne cmdline.txt – die schreibt der Agent
# passend zum Zielplatz) und rootfs.squashfs. Enthält keine privaten Daten.
UPD="$BINARIES_DIR/update"
rm -rf "$UPD"
mkdir -p "$UPD"
tar -C "$SLOT" --exclude=./cmdline.txt --owner=0 --group=0 -cf "$UPD/boot.tar" .
cp "$BINARIES_DIR/rootfs.squashfs" "$UPD/rootfs.squashfs"
VERSION="$(cat "$TARGET_DIR/opt/kiosk/VERSION" 2>/dev/null || echo 0)"
entry() { # entry <datei>
  printf '{ "file": "%s", "size": %s, "sha256": "%s" }' "$1" "$(stat -c %s "$UPD/$1")" "$(sha256sum "$UPD/$1" | cut -d' ' -f1)"
}
printf '{\n  "format": 1,\n  "board": "opizero2w",\n  "version": "%s",\n  "created": "%s",\n  "boot": %s,\n  "rootfs": %s\n}\n' \
  "$VERSION" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(entry boot.tar)" "$(entry rootfs.squashfs)" > "$UPD/manifest.json"
# Signatur über das Manifest (nur mit Update-Schlüssel, siehe board/update-signing.sh) als zweiter Eintrag
. "$BR2_EXTERNAL_DND_KIOSK_PATH/board/update-signing.sh"
kiosk_sign_manifest "$UPD"
SIG=""
[ -f "$UPD/manifest.sig" ] && SIG=manifest.sig
tar -C "$UPD" --owner=0 --group=0 -cf "$BINARIES_DIR/kiosk-update.kup" manifest.json $SIG boot.tar rootfs.squashfs
rm -rf "$UPD"
echo ">> Update-Paket $VERSION: $(du -h "$BINARIES_DIR/kiosk-update.kup" | cut -f1) ($([ -n "$SIG" ] && echo signed || echo NOT signed))"

GENIMAGE_TMP="${BUILD_DIR}/genimage.tmp"
ROOTPATH_TMP="$(mktemp -d)"
trap 'rm -rf "${ROOTPATH_TMP}"' EXIT
rm -rf "${GENIMAGE_TMP}"
genimage \
  --rootpath "${ROOTPATH_TMP}" \
  --tmppath "${GENIMAGE_TMP}" \
  --inputpath "${BINARIES_DIR}" \
  --outputpath "${BINARIES_DIR}" \
  --config "${BOARD_DIR}/genimage.cfg"
