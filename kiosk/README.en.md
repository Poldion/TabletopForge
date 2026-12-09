# Kiosk image for the game table (Raspberry Pi, Orange Pi Zero 2W)

🇬🇧 English · 🇩🇪 [Deutsch](README.md)

A lean, **read-only** system that shows the game table display in full screen right after booting. Everything is
controlled from the game master app under **Settings › Displays & devices › Devices** (see the manual, “Devices”). The
kiosk software is English with a German translation: the setup page, the start page and the instructions on the TV
appear in German if the phone or device lists German before English, otherwise in English.

Suitable for Raspberry Pi Zero 2 W, 3, 4 and 5 (64-bit) and the **Orange Pi Zero 2W**. The Zero 2 W outputs at most
1080p – enough for the game table, and the 1″ calibration calculates correctly by itself.

## Variants

| | **Buildroot – Pi Zero 2 W** | **Buildroot – Orange Pi Zero 2W** | **Raspberry Pi OS Lite** |
| --- | --- | --- | --- |
| Contents | only kernel, graphics driver, WPE WebKit/cog, NetworkManager, Python for the agent | as on the left, plus Armbian kernel and the Wayland kiosk cage | complete Debian system, plus Chromium |
| Image | `tabletop-forge-kiosk-<version>-buildroot-<date>.img.xz` | `tabletop-forge-kiosk-orangepi-zero2w-<version>-buildroot-<date>.img.xz` | `tabletop-forge-kiosk-<version>-<date>.img.xz` |
| Start | read-only from the first boot | read-only from the first boot | one-time initial setup with a reboot |
| Updates over the network | yes (A/B, trial start) | yes (A/B, trial start via U-Boot) | no |
| Rendering (default, can be changed per device) | economical (30 frames/s) | smooth (60 frames/s) | depends on the device |
| Build | `build-buildroot.ps1` | `build-buildroot.ps1 opizero2w` | `build.ps1` (Docker, about 30 min) |

All use the same kiosk agent and the same `kiosk.json` and are controlled the same way from the game master app.
The Buildroot variants only have cog as their browser. The Orange Pi Zero 2W (4 cores, Mali-G31, 1 GB) is the
stronger choice for the table: about 700 MB of memory stay free for maps and effects while it runs.

## How it works

| Area | Behaviour |
| --- | --- |
| Root file system | runs as an **overlay in RAM** – the SD card is never written during operation, a power cut is no problem |
| Boot partition | mounted **read-only**; holds `kiosk.json` with the device settings |
| Changing settings | the kiosk agent briefly remounts the boot partition **writable**, saves `kiosk.json` and immediately mounts it **read-only** again |
| Display | *cog* (WPE WebKit) directly via DRM/KMS in full screen, without a desktop – Chromium under *cage* as an alternative |
| Control | the agent checks in with the server every 15 s and applies changed settings and commands |
| Boot image | (Buildroot) a few seconds after power-on `kiosk-splash` writes the boot image (“Preparing the table …”) straight into the frame buffer; start page, kiosk page and the table's loading screen look the same (dice in the middle, text facing all four sides of the table) – until the map or the setup instructions appear. Regenerate: `DEJAVU_DIR=<folder with DejaVuSerif*.ttf> node kiosk/splash/make-splash.mjs` |
| Language | agent status messages in English; the setup page on the phone follows the phone's language, the start page and setup instructions on the TV follow the device's language (German if it is listed before English, otherwise English); `kiosk-hotspot.txt` in English with a German paragraph. The agent asks the server for English messages; the device list translates update messages into the viewer's language |
| Boot order | (Buildroot) `kiosk-prepare` creates browser settings and start page without network, the browser starts in parallel with Wi-Fi |
| System image | (Buildroot) root file system as **SquashFS (zstd)** – only about a third has to be read from the SD card; two system slots A/B for updates over the network |
| Graphics | (Buildroot) graphics driver built into the kernel, graphics chip at 400 instead of 300 MHz (`config.txt`), font cache already in the image |
| Watchdog | (Buildroot) if the system hangs, the Pi restarts by itself after 14 s |
| Power supply | the agent reports undervoltage and temperature – warning in the device list at the device |
| Frame rate | at most 30 frames per second (`CAGE_MAX_FPS`, patch in `buildroot/patches/cage`) – halves the work of the graphics chip; can be set to 60 per device |
| Heat protection | from 87 °C (warmest sensor, two readings in a row) the table display pauses the animation of the map until the device has cooled down to 82 °C – the heat comes mostly from the graphics chip; from 90 °C the agent also limits the processor clock, from 94 °C to the minimum (the kernel of the Orange Pi Zero 2W does not throttle on its own and only switches off at 100 °C) |
| Sign-in | (from kiosk software 1.7) own secret device key in `kiosk.json` (`deviceKey`); if sign-in is set up on the server, a new device shows a QR code once, which an admin approves. After that the agent fetches a one-time sign-in for the browser on every start (`/run/kiosk/auth.json`, via the local start page). Devices that checked in before the first account are not approved by the server on its own: an admin confirms them in a list after creating the account, or via QR code (see the manual, “Sign-in and access from the internet”) |
| Update key | (Buildroot, image built with a key) public key in `/etc/kiosk/update.pub` – the device only installs update packages signed with it and reports the key ID with its heartbeat (see “Updates over the network”) |

What the device shows (campaign, game table or player display) and its rendering (smooth/economical, expert settings)
are stored **only on the server** – nothing has to be written on the Pi for that.

## Setup mode (own hotspot)

If the Pi cannot find its Wi-Fi or the server, it opens its own hotspot – the instructions appear large on the TV:

| Situation | Hotspot after |
| --- | --- |
| no Wi-Fi entered | about 20 seconds |
| Wi-Fi entered but not connected | 90 seconds |
| Wi-Fi connected, server not reachable | 3 minutes |

1. Connect your phone to the Wi-Fi **DnD-Kiosk-xxxx** (the password is shown on the TV).
2. The setup page opens automatically (otherwise open `http://10.42.0.1`) – in English or German, depending on the
   phone's language.
3. Choose the Wi-Fi from the list, enter password and server address, save.

As always, the settings are saved briefly writable → stored → read-only and reported to the server at the next
contact. If nobody enters anything, the Pi tries again with the previous data after 5 minutes.

## Backup of the settings

Every change is written to `kiosk.json.bak` and then `kiosk.json` – if the power fails exactly while saving, at least
one file is always complete. If `kiosk.json` is damaged, the agent loads the backup and repairs the main file
automatically.

## Setup

1. **Flash the image:** write `dist/tabletop-forge-kiosk-<version>-<date>.img.xz` to a microSD card with the
   *Raspberry Pi Imager* (“Use custom”) or balenaEtcher. Do **not** set any customisation (user/Wi-Fi) in the
   Imager – `kiosk.json` takes care of that.
2. **Adjust `kiosk.json`:** the card shows up on the PC as the drive “bootfs”. Open `kiosk.json` there and enter:
   ```json
   {
     "rev": 0,
     "serverUrl": "http://192.168.1.10:3000",
     "hostname": "dnd-table",
     "country": "DE",
     "wifi": [{ "ssid": "MY-WIFI", "psk": "MY-PASSWORD" }],
     "sshKeys": []
   }
   ```
3. **Start:** card into the Pi, HDMI to the TV, power on. The first start takes a few minutes: grow the file system →
   enable read-only operation → automatic reboot.
4. **Assign:** the device appears under **Settings › Displays & devices › Devices** (if sign-in is set up on the
   server, the TV first shows a QR code that an admin approves). Choose campaign and display (game table / player
   display) under “Shows” there – the TV switches immediately.

## Controllable from the game master app

In the device list (Settings › Displays & devices › Devices), in short also on the campaign's “Displays” page:

- **Shows:** campaign (also “follows <account>”) and display type (game table, player display, test pattern)
- **Reload** (page), **restart browser**, **restart device**, **install update**
- Name and the sections **Monitor** (game table dimensions or custom monitor data including the HDMI output, test
  pattern), **Rendering** (smooth/economical, expert settings) and **Network and Wi-Fi** (server address, host name,
  Wi-Fi country and Wi-Fi networks, browser, graphics acceleration, frame rate). Passwords are only transmitted, never
  shown again; an empty password field keeps the stored one.
- Upload, delete and install **kiosk updates** (a section of its own under Displays & devices)
- **Revoke approval** and **Remove from the list**

If sign-in is set up on the server, every game master may use the first two points and the test pattern. Name,
monitor, rendering, network and Wi-Fi, updates, revoking the approval and removing a device are reserved for admins;
game masters see the values and “… admins only” on locked buttons. When an admin changes rendering or monitor data,
the display reloads by itself after about 5 seconds.

## Monitor data (calibration per device)

Under **Monitor** in the device list you switch between “Game table dimensions (default)” and “Custom monitor data”.
Custom monitor data use the same form as the game table dimensions: resolution, aspect ratio, diagonal or width/height
in mm, rotation, fine correction and, in addition, the **HDMI output mode**. The values are stored on the device in
`kiosk.json` (briefly rw → ro); the game table display of this device uses them to calculate the 1″ squares.

- Without custom monitor data the game table dimensions apply (Settings › Displays & devices › Game table
  dimensions).
- **Show test pattern** displays the 10-square line on exactly this device; enter the measured value → **Apply
  correction** → save.
- A changed HDMI mode is written to `cmdline.txt` and the device reboots once.
- If the device checks in with a newly set up server, the server takes over the monitor data from the device.
- Preset while building: `"monitor": { … }` in `kiosk.local.json` (see the example file).

## Browser: cog or Chromium

The default is **cog** (WPE WebKit): a lean browser for embedded devices that draws directly on the screen without a
compositor. On the Pi Zero 2 W (512 MB RAM) it starts much faster and needs only a fraction of Chromium's memory.
Chromium is still in the image and can be switched on per device (**Devices › Network and Wi-Fi › Browser on the
device**).

Further savings in the image: graphics memory (CMA) 128 instead of 256 MB, Bluetooth and maintenance timers (apt,
man-db, fstrim …) switched off, journal in RAM only, swap via zram only.

## White or flickering picture? – Graphics acceleration

The graphics chip of the Pi Zero 2 W and Pi 3 (VideoCore IV) only supports OpenGL ES 2.0. Current Chromium often draws
just a white area with it. That is why graphics acceleration in the browser is **automatically off** there (software
rendering) and on for Pi 4/5. It can be changed in the device list (**Devices › Network and Wi-Fi › Graphics
acceleration**) or in `kiosk.json`:

```json
"browser": { "engine": "cog", "gpu": "auto", "fps": "auto", "flags": "" }
```

`engine`: `cog` · `chromium`. `gpu`: `auto` · `on` · `off` (with cog: accelerated canvas).
`fps`: `auto` · `30` · `60` – upper limit of the frame rate on devices whose browser runs in the Wayland kiosk cage
(Orange Pi, Chromium). As long as something moves, the browser otherwise recomposes the whole picture 60 times per
second; with 30 the graphics chip has half the work and stays cooler (Orange Pi Zero 2W, table view at 720p: 80–81
instead of 83–84 °C – the animated map keeps running instead of pausing when hot). `auto` means 30 on the Orange Pi
and unlimited with Chromium (**Devices › Network and Wi-Fi › Frame rate**). Independently of this, the rendering
(expert setting “Maximum frame rate of the map”) limits the frame rate of the map itself.
`flags` can hold additional switches (`--…`) for the chosen browser.

## Updates over the network (Buildroot)

The SD card has two system slots: kernel etc. in `a/` and `b/` on the boot partition, the root file system on
partition 2 and 3. Which slot boots is set in `config.txt` (`os_prefix=a/`) on the Pi, in `kiosk-boot.txt` (`slot=a`, read by the
U-Boot script `boot.scr`) on the Orange Pi. Process:

1. The build creates `dist/tabletop-forge-kiosk-<version>.kup` next to the image (Orange Pi:
   `tabletop-forge-kiosk-orangepi-zero2w-<version>.kup`) – without private data. Each package only fits its board:
   the device list only offers it to matching devices, server and device reject other packages.
2. Upload it under **Settings › Displays & devices › Kiosk updates** (with accounts admins only). Up
   to three packages are kept; an older package can be uploaded at any time (a way back if a new one runs badly) and is
   kept, the oldest of the others is removed. The server rejects packages the device would reject as well: duplicate
   entries, `manifest.json` not first, missing or incomplete system parts.
3. At the device, **install update** (with accounts admins only): the agent downloads the package straight into the
   free slot, checks the signature (see below) and the checksums and boots once **on trial** into the new system (Pi:
   `tryboot.txt`; Orange Pi: `trial=b` in `kiosk-boot.txt`, which the boot script removes again right away).
4. If the new system reaches the server, it becomes permanent (`config.txt` switched). If it does not start, hangs
   (watchdog) or does not check in within 10 minutes (`kiosk-trial-guard`), the Pi automatically falls back to the
   previous system on restart – the device list shows this as an error.

`kiosk.json` (Wi-Fi, server, monitor data) stays unchanged during updates. Devices with an older image (without
system slots) have to be flashed once more.

### Signed updates

If the image is built with an **update key**, its public part is stored in the image (`/etc/kiosk/update.pub`). Such
devices only install packages signed with that key. They reject a planted or modified package **before** clearing or
writing the target slot; the reason appears on the device card in the viewer's language (e.g. “Update failed: the
update package is not signed – this device only installs signed updates”). If `update.pub` on the device is damaged, it installs no update at all.
Images without a key behave as before and also accept unsigned packages. Retrofitting needs no new flashing: an update
to an image built with a key brings the key along, and from then on the check applies.

- **Create the key once** on the machine that builds the images: `wsl -d dnd-buildroot -- bash kiosk/update-key.sh`
  (on Linux: `kiosk/update-key.sh`). This creates `~/.config/tabletop-forge/kiosk-update.key` (private, mode 600) and
  `kiosk-update.pub` (public). The script never overwrites an existing key, refuses paths inside the repository and
  prints the line for `KIOSK_UPDATE_PUBKEY`.
- **Back up the private key and never put it into the repository** (`*.key` is in `kiosk/.gitignore`). If it is lost,
  devices whose image knows it can only be updated by flashing them again. Whoever has it can build updates for these
  devices. From the first signed image on, all later packages have to be built with the same key.
- **Building:** `build-buildroot.ps1` or `buildroot/build.sh` finds the key at the default location by itself; another
  location is given with `KIOSK_UPDATE_KEY` (on Windows also as a Windows path). The build checks the key right at the
  start (present, Ed25519, not inside the repository, `openssl` available) and reports `>> Signing update packages with
  key <ID>`; at the end it says `Update package signed with key …`. Without a key it keeps building but warns clearly at
  the start and at the end: image and package are then unsigned.
- **Server (optional):** `KIOSK_UPDATE_PUBKEY` with the public key (the line from the `.pub` file, PEM text or the path
  to the `.pub` file). The server then only accepts validly signed packages on upload; unsigned packages uploaded
  earlier are no longer offered to any device. An invalid value blocks all uploads and is reported in the log at start.
- **In the game master app** every package carries a mark: “✓ signed” (checked by the server), “signed”, “not signed”
  or “Invalid signature”. A device is only offered packages it would install; otherwise the device card says “Update X
  is not offered: …” with the reason.

Structure of a `.kup` (tar): `manifest.json`, `manifest.sig` (only in signed packages, right after the manifest),
`boot.tar`, `rootfs.squashfs`. `manifest.json` holds size and SHA-256 of both system parts; `manifest.sig` is
`{"format":1,"alg":"ed25519","key":"<ID>","sig":"<Base64>"}` – an Ed25519 signature over the bytes of `manifest.json`.
The key ID is the first 16 hex characters of the SHA-256 of the public key; it is only used for display and
preselection, the check always uses the full key. The device verifies the signature in pure Python
(`/opt/kiosk/ed25519.py`, following RFC 8032) because the image contains no `openssl` program. Older, genuinely signed
packages can deliberately be installed again (a way back) – there is no protection against going back to an older
version.

## Hotspot password without a screen

When the Pi opens its setup hotspot, it also writes name and password to **`kiosk-hotspot.txt`** on the SD card (drive
“bootfs” on the PC; English text with a German paragraph).

The password is random (12 characters in groups of three, e.g. `k7m-pqr-2st-9wx`). The Pi creates it the first time it
opens the hotspot and stores it in `kiosk.json` (`apPassword`) – after that it stays the same. If you want your own
password, enter 12 to 63 characters there. (Older kiosk software derived the password from the device ID, which is
partly visible in the hotspot name.)

## Troubleshooting without screen access

Because the system runs in RAM, logs are gone after a restart. For troubleshooting:

1. Open the SD card on the PC (drive “bootfs”) and create an empty file **`kiosk-debug.txt`** there.
2. Put the card back into the Pi, start it and let it run for a few minutes.
3. Open the card on the PC again: **`kiosk-log.txt`** contains a detailed log (services, network, memory, power supply,
   graphics, browser error messages). It is updated every minute – as always briefly writable → read-only.
4. To switch it off, delete `kiosk-debug.txt` again.

## Maintenance

- **SSH** is switched off. For maintenance enter public SSH keys in `sshKeys` – then SSH starts with key login (user
  `kiosk`, no password login).
- `sudo kiosk-rw` makes the boot partition and the underlying root file system (`/media/root-ro`) writable,
  `sudo kiosk-ro` switches back.
- Permanent changes to the system: `sudo overlayroot-chroot`, or switch the overlay off with
  `sudo raspi-config nonint do_overlayfs 1` (then reboot).
- **Buildroot variant:** the overlay is set up by `/sbin/overlay-init`. The root file system is SquashFS and always
  read-only – changes to the system only via an update package. There `kiosk-rw` only makes the boot partition writable.

## Tests

```bash
python kiosk/tests/test_agent.py
python kiosk/tests/test_ota.py       # update over the network (A/B, trial boot, fallback, signature)
python kiosk/tests/test_ed25519.py   # signature check (RFC 8032 test vectors, negative cases)
python kiosk/tests/test_monitor.py   # needs a running server (npm start), writes only to the test folder
```

Checks backup/repair, the setup page (including captive portal redirect) and – if a server runs locally at
`http://localhost:3000` – the synchronisation of local changes.

## Building the image yourself

### Buildroot variant

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build-buildroot.ps1
```

The build runs in its own WSL distribution `dnd-buildroot` under `D:\WSL\dnd-buildroot` (another location: environment
variable `KIOSK_WSL_DIR`). If it is missing, the script creates it from the Docker image `debian:trixie-slim`. Sources,
intermediate results and compiler cache (around 30 GB) live there – not on C:. The first run compiles WebKit and takes
several hours, later runs only a few minutes. If an update key is at the default location (or in `KIOSK_UPDATE_KEY`),
image and update package are signed – create it once beforehand, see “Signed updates”.

| File | Purpose |
| --- | --- |
| `buildroot/configs/dnd_kiosk_zero2w_defconfig` | package selection (Buildroot 2026.02 LTS) |
| `buildroot/board/zero2w/config.txt`, `cmdline.txt` | firmware and kernel parameters |
| `buildroot/board/zero2w/overlay/` | overlay init, browser, zram and NetworkManager settings |
| `buildroot/board/zero2w/post-build.sh` | enable services, fstab, permissions, public update key into the image |
| `buildroot/board/zero2w/post-image.sh`, `genimage.cfg` | SD card image incl. `kiosk.json`, system slots A/B, update package `.kup` (signed with the key) |
| `buildroot/board/update-signing.sh` | shared steps for signed updates (Pi and Orange Pi) |
| `update-key.sh` | creates the key pair for signed updates (see “Signed updates”) |
| `buildroot/board/zero2w/linux.fragment` | kernel: SquashFS, graphics driver built in (`build.sh` detects changes and rebuilds the kernel) |

Agent, start page and kiosk services come from `files/rootfs` – shared with the Raspberry Pi OS variant.

### Raspberry Pi OS variant

Needs Docker (on Windows: Docker Desktop).

### Presetting Wi-Fi and server address

So that the Pi joins the Wi-Fi without further work, the build reads the file `kiosk.local.json` (template:
`kiosk.local.example.json`) and lays it over the defaults:

```json
{
  "serverUrl": "http://192.168.1.10:3000",
  "hostname": "dnd-table",
  "country": "DE",
  "wifi": [{ "ssid": "MY-WIFI", "psk": "MY-WIFI-PASSWORD" }]
}
```

If the file is missing, `build.ps1` or `build.sh` asks for the values (password hidden) and creates it.
`kiosk.local.json` is in `.gitignore` and never checked in. Images with a preset Wi-Fi are called `…-privat.img.xz` –
they contain the Wi-Fi password and should not be passed on.

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

```bash
cd kiosk && ./build.sh
```

The build downloads the current *Raspberry Pi OS Lite (64-bit)*, enlarges it, installs `cog`, `cage`, Chromium,
`overlayroot` and `zram-tools` via ARM emulation, adds the files from `files/` and writes the result to `dist/`.
Duration 20–60 minutes depending on the machine.

| Path | Contents |
| --- | --- |
| `files/boot/kiosk.json` | template of the device settings |
| `files/rootfs/opt/kiosk/agent.py` | kiosk agent (Python, standard library only) |
| `files/rootfs/opt/kiosk/start.html` | local start page (waits for the server) |
| `files/rootfs/usr/local/bin/kiosk-browser` | starts cog or Chromium under cage |
| `files/rootfs/usr/local/sbin/kiosk-firstboot` | initial setup: overlay + read-only boot partition |
| `files/rootfs/etc/systemd/system/` | services `kiosk-setup`, `kiosk-agent`, `kiosk-browser`, `kiosk-firstboot` |
| `build/` | Docker build environment |

### Orange Pi Zero 2W (Buildroot, recommended)

The kernel comes from Armbian: HDMI, graphics (Panfrost) and the Wi-Fi driver (AW859A/UWE5622) of the H618 only exist
in Armbian's kernel patches. It is built once with Armbian's own build system – **as root** in the build distribution
(Armbian installs tools for it and mounts file systems), at a fixed Armbian revision:

```bash
wsl -d dnd-buildroot -u root -- bash -c "cd /home/br/dnd-kiosk && git clone https://github.com/armbian/build.git armbian && cd armbian && git checkout 45fdf1c7fa68 && ./compile.sh kernel BOARD=orangepizero2w BRANCH=current KERNEL_CONFIGURE=no NO_HOST_RELEASE_CHECK=yes KERNELBRANCH=tag:v6.18.64"
```

The kernel is pinned to `v6.18.64` (`KERNELBRANCH=tag:v6.18.64`): without it Armbian fetches the newest 6.18.y, which
already contains some of this Armbian revision's patches – the build then stops.

The packages end up in `~/dnd-kiosk/armbian/output/debs` (other location: `KIOSK_ARMBIAN_DEBS`). Then as usual:

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build-buildroot.ps1 opizero2w
```

**On a Linux machine instead of WSL** (e.g. a build VM with Debian 13) the same steps work without `wsl …`: build
Armbian with `sudo` in the work folder, then run `KIOSK_WORK=<work folder> bash kiosk/buildroot/build.sh opizero2w`.
You need `gawk`, `bc`, `mtools` and the packages listed in `build-buildroot.ps1`, among others. WebKit needs up to a
good 4 GB of memory per job; `build.sh` picks the number of jobs itself (memory/3, override with `KIOSK_JOBS`), and
some swap (e.g. zram) does no harm. The first build takes about 7 hours on 16 cores with 16 GB, later ones a few minutes.

The first run takes several hours: Mesa's Panfrost driver needs LLVM/clang while building (`post-build.sh` removes
the parts that aren't needed at runtime). Later runs take a few minutes.

| Area | Orange Pi Zero 2W |
| --- | --- |
| SD card | U-Boot from 8 KB, partition 1: FAT `KIOSK` (`boot.scr`, `kiosk-boot.txt`, `kiosk.json`, system slots `a/` `b/` with kernel, device tree, `cmdline.txt`), partitions 2/3: system A/B (SquashFS) |
| Boot script | `buildroot/board/opizero2w/boot.cmd` – slot choice and trial start (`trial=`) from `kiosk-boot.txt`, HDMI mode and kernel options from `<slot>/cmdline.txt` (format `bootargs=…`) |
| Browser | cog inside the Wayland kiosk **cage** with seatd: display output (sun4i-drm) and graphics chip (Panfrost) are separate devices, which cog can't handle directly on the screen. Mouse pointer hidden |
| Wi-Fi | driver loaded at boot (`/etc/modules-load.d/uwe5622.conf`), firmware from the Armbian firmware archive |
| Kernel modules | `post-build.sh` keeps only the needed ones (about 20 of 2680) |
| Rendering | default smooth: 60 frames/s, fog follows the brush (can be changed per device) |

Troubleshooting as on the Pi: put `kiosk-debug.txt` on the `KIOSK` partition, after a few minutes `kiosk-log.txt`
appears there. With an SSH key in `kiosk.json` (`sshKeys`), access as `root` is possible (the Buildroot variant has
no sudo).

### Orange Pi Zero 2W (Armbian, for trying out)

```powershell
cd kiosk
powershell -ExecutionPolicy Bypass -File .\build.ps1 orangepi
```

```bash
cd kiosk && ./build.sh orangepi
```

Based on the official *Armbian minimal* (Debian Trixie, current kernel), result
`tabletop-forge-kiosk-orangepi-zero2w-<version>-<date>.img.xz`. Same packages as the Raspberry Pi OS variant (cog,
Chromium/cage, NetworkManager), Mesa from Debian (the development build from Armbian's package archive is blocked).
No updates over the network. Differences from the Raspberry Pi OS variant:

| Area | Orange Pi Zero 2W (Armbian) |
| --- | --- |
| SD card | partition 1: system (ext4, fixed size), partition 2: FAT `KIOSK` with `kiosk.json`, `cmdline.txt`, diagnostics |
| Overlay | own initramfs script `build/armbian/kiosk-overlay`, active after the initial setup (original under `/media/root-ro`); can be switched off with `kiosk.overlay=0` in `extraargs` of `/boot/armbianEnv.txt` |
| HDMI mode | the agent writes `video=HDMI-A-1:…` into `cmdline.txt` on `KIOSK`, the Armbian boot script reads it; the mode is selected when the browser starts via `CAGE_MODE` (patch in `buildroot/patches/cage`) – without it the screen would stay at its preferred mode |
| Network | NetworkManager instead of systemd-networkd/netplan; zram via `armbian-zram-config` |

## Passing on images (licenses)

The images contain free software under GPL, LGPL and other licenses (Linux kernel, BusyBox, WPE WebKit, cog …).
**Anyone who passes on or publishes a finished image must fulfil their obligations** – above all offer the source code
of the GPL components.

- **Buildroot image:** `build.sh` automatically puts `dist/tabletop-forge-kiosk-<version>-legal-info.tar` next to the
  image (Buildroot `make legal-info`: license texts, sources and patches of all packages). Offer this archive together
  with the image. Switch it off for pure test builds: `KIOSK_LEGAL_INFO=0`.
- **Orange Pi (Buildroot):** in addition to the `legal-info` archive, point to the kernel sources – Linux from
  kernel.org with the Armbian patches of the revision used (<https://github.com/armbian/build>, commit in this README).
  The Wi-Fi firmware (UWE5622) comes from <https://github.com/armbian/firmware>.
- **Raspberry Pi OS image:** based on the official Raspberry Pi OS Lite; the sources of the included packages are
  provided by Raspberry Pi and Debian (<https://archive.raspberrypi.com/debian/>, <https://sources.debian.org/>). When
  passing it on, refer to these sources or offer them as well.
- **Private data:** never pass on images with a preset Wi-Fi (`kiosk.local.json`, file name ends in `-privat`).
