# Baut das schlanke Kiosk-Image (Buildroot) unter Windows.
# Aufruf im Ordner kiosk:  powershell -ExecutionPolicy Bypass -File .\build-buildroot.ps1
#
# Gebaut wird in einer eigenen WSL-Distribution („dnd-buildroot“), die unter D:\WSL liegt –
# Quellen, Zwischenstände und Cache (rund 30 GB) landen also nicht auf C:.
# Fehlt die Distribution, wird sie aus dem Docker-Image debian:trixie-slim angelegt.
# Orange Pi Zero 2W:  ... -File .\build-buildroot.ps1 opizero2w
#
# Signierte Updates: Der private Schlüssel liegt außerhalb des Repos. Standard ist ~/.config/tabletop-forge/kiosk-update.key
# in der WSL-Distribution (einmalig anlegen: wsl -d dnd-buildroot -- bash kiosk/update-key.sh); ein anderer Ort über
# $env:KIOSK_UPDATE_KEY (Windows- oder WSL-Pfad). Ohne Schlüssel entstehen Image und Update-Paket unsigniert.
param([ValidateSet('zero2w', 'opizero2w')][string]$Board = 'zero2w')
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$distro = 'dnd-buildroot'
$target = if ($env:KIOSK_WSL_DIR) { $env:KIOSK_WSL_DIR } else { 'D:\WSL\dnd-buildroot' }

$known = (wsl -l -q) -replace "`0", '' | Where-Object { $_.Trim() -eq $distro }
if (-not $known) {
  Write-Host "Lege WSL-Distribution $distro unter $target an …"
  New-Item -ItemType Directory -Force $target | Out-Null
  $tar = Join-Path $target 'rootfs.tar'
  $cid = docker create debian:trixie-slim
  docker export $cid -o $tar
  docker rm $cid | Out-Null
  wsl --import $distro $target $tar --version 2
  Remove-Item $tar
  wsl -d $distro -u root -- bash -c "export DEBIAN_FRONTEND=noninteractive; apt-get update -qq && apt-get install -y -qq --no-install-recommends build-essential gcc g++ make patch perl python3 rsync cpio unzip bc file wget curl ca-certificates git which bzip2 xz-utils gzip libncurses-dev jq libssl-dev openssl gawk mtools && useradd -m -s /bin/bash br && printf '[user]\ndefault=br\n[interop]\nappendWindowsPath=false\n' > /etc/wsl.conf"
  wsl --terminate $distro
}

$script = (wsl -d $distro -- wslpath -a ($here -replace '\\', '/')).Trim() + '/buildroot/build.sh'
# Umgebungsvariablen aus Windows kommen in WSL nicht von selbst an – den Schlüsselpfad ausdrücklich mitgeben
$keyEnv = @()
if ($env:KIOSK_UPDATE_KEY) {
  $keyPath = if ($env:KIOSK_UPDATE_KEY.StartsWith('/')) { $env:KIOSK_UPDATE_KEY } else { (wsl -d $distro -- wslpath -a ($env:KIOSK_UPDATE_KEY -replace '\\', '/')).Trim() }
  $keyEnv = @('env', "KIOSK_UPDATE_KEY=$keyPath")
}
wsl -d $distro -- @keyEnv bash "$script" $Board
if ($LASTEXITCODE -ne 0) { throw "Build fehlgeschlagen" }
Write-Host "Fertig: $here\dist"
Write-Host 'Hinweis: Ein Image mit "-privat" im Namen enthält dein WLAN-Passwort – nicht weitergeben.'
