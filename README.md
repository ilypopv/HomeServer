# Mac mini M4 Home Server — Operations Guide

## Stack & Storage

- **Host:** Mac mini M4 (**16 GB** unified memory, **256 GB** internal SSD) with automatic login and auto-start enabled.
- **External Storage:** Samsung 970 NVMe (`/Volumes/SAMSUNG_SSD/HomeServer`)
  - `docker-compose.yml` — unified Compose stack on the `media_net` bridge network
  - `immich/docker-compose.yml` — separate official Immich Compose stack
  - `.env` — secrets and `HOMEPAGE_VAR_*` variables (`chmod 600`, never commit)
  - `immich/.env` — Immich secrets and storage paths (`chmod 600`, never commit)
  - `config/` — persistent configs and databases (isolated from `/data`):
    - `homepage/`, `prowlarr/`, `radarr/`, `sonarr/`, `navidrome/`, `beets/`
    - `jellyfin/` — symlinked from `~/Library/Application Support/jellyfin` -> `config/jellyfin/data`
  - `assets/branding/homeserver/` — Homepage logo (`homeserver-logo.png`), icon (`homeserver-icon.png`), editable `.pxd` sources, and circular `favicon/` assets mounted into `/app/public/`
  - `data/` — unified media and download root (mounted as `/data` in `*arr` so **hardlinks** work without duplicating files):
    - `data/Cinema/` (`Movies/`, `Series/`) — exposed as SMB share `Cinema`
    - `data/Music/` — exposed as SMB share `Music`
    - `data/downloads/` — Transmission download directory
  - `/Volumes/TOSHIBA_HDD/HomeServerData/papra/app-data/` — Papra database and document archive (encrypted by Papra)
  - `/Volumes/TOSHIBA_HDD/HomeServerData/open-webui/` — Open WebUI data (SQLite DB, uploads, settings)
  - `/Volumes/TOSHIBA_HDD/HomeServerData/immich/` — Immich media library
  - `immich/postgres/` — Immich database on the Samsung SSD

### Services

| Service | Runtime | Port | Access | Notes |
| --- | --- | --- | --- | --- |
| **Homepage** | Docker (`media_net`) | `3000` | `http://100.102.128.17:3000` | Dashboard (`HOMEPAGE_ALLOWED_HOSTS` restricted) |
| **Navidrome** | Docker (`media_net`) | `4533` | `http://100.102.128.17:4533` | Music server (`data/Music` `:ro`) |
| **Radarr** | Docker (`media_net`) | `7878` | `http://100.102.128.17:7878` | Movie automation |
| **Sonarr** | Docker (`media_net`) | `8989` | `http://100.102.128.17:8989` | TV show automation |
| **Prowlarr** | Docker (`media_net`) | `9696` | `http://100.102.128.17:9696` | Indexer manager |
| **Flaresolverr** | Docker (`media_net`) | — | Internal only (`http://flaresolverr:8191`) | Cloudflare solver for Prowlarr |
| **Papra** | Docker (`media_net`) | `1221` | `http://100.102.128.17:1221` | Private document archive; persistent data on Toshiba HDD |
| **Open WebUI** | Docker (`media_net`) | `8080` | `http://100.102.128.17:8080` | Chat UI for native Ollama (`host.docker.internal:11434`); data on Toshiba HDD |
| **Immich** | Docker Compose (`immich`) | `2283` | `http://100.102.128.17:2283` | Photo and video library on Toshiba HDD; database on Samsung SSD |
| **Ollama** | Native macOS (`brew --cask`) | `11434` | `http://127.0.0.1:11434` (`http://host.docker.internal:11434` in Docker) | Local LLM inference (Metal GPU); `OLLAMA_MAX_LOADED_MODELS=1` |
| **Jellyfin** | Native macOS | `8096` | `http://100.102.128.17:8096` | VideoToolbox & Metal hardware transcoding |
| **Transmission** | Native macOS (`brew`) | `9091` | `http://100.102.128.17:9091` | Torrent client (`data/downloads`) |
| **macmon** | Native macOS (`brew`) | `9090` | `http://100.102.128.17:9090/json` | M4 power, CPU, memory & thermals |
| **Flacora** | Native macOS (`.dmg`) | — | Screen Sharing only | Music downloader (save into `data/Music`) |
| **OrbStack** | Native macOS | — | Local / CLI | Container runtime |
| **Tailscale** | Native macOS | — | `100.102.128.17` | Overlay VPN for remote access |

---

## Remote Access (MacBook -> Mac mini)

1. Connect both Mac mini and MacBook to **Tailscale**.
2. **Terminal:** `ssh-mac-mini`
3. **GUI (Flacora / macOS settings):** connect via **Screen Sharing** to the Mac mini's Tailscale IP (`100.102.128.17`) or MagicDNS name.
4. **Media shares (Finder / Infuse / VLC):** `data/Cinema` and `data/Music` are shared via **File Sharing** (*System Settings -> General -> Sharing*).

---

## Day-to-Day Operations

All Docker commands run from the server root:

```bash
cd /Volumes/SAMSUNG_SSD/HomeServer
```

Immich is a separate Compose project; run its commands from `immich/`.

### Docker Stack (OrbStack)

```bash
# Check status of all containers
docker compose ps

# View logs (follow a specific service)
docker compose logs -f radarr

# Start / recreate stack
docker compose up -d

# Restart a single service or the whole stack
docker compose restart navidrome
docker compose restart

# Stop stack cleanly
docker compose down
```

### Native Apps

```bash
# Jellyfin
open -a Jellyfin
osascript -e 'quit app "Jellyfin"'
osascript -e 'quit app "Jellyfin"' && sleep 2 && open -a Jellyfin

# Transmission & Flacora
open -a Transmission
open -a Flacora
osascript -e 'quit app "Transmission"'
osascript -e 'quit app "Flacora"'

# Tailscale & OrbStack
open -a OrbStack
open -a Tailscale
tailscale status

# Ollama (native macOS cask on port 11434)
open -a Ollama
osascript -e 'quit app "Ollama"'
```

### Ollama Configuration (`brew` cask)

Ollama is installed as a Homebrew cask (`brew install --cask ollama`) and listens on port `11434` (accessed by Open WebUI via `http://host.docker.internal:11434`). To limit loaded models to 1 in 16 GB unified memory:

```bash
defaults write com.ollama.ollama OLLAMA_MAX_LOADED_MODELS -int 1
defaults read com.ollama.ollama OLLAMA_MAX_LOADED_MODELS
```

Restart the Ollama app after changing `defaults` so the setting takes effect.

### Mac mini Reboot

```bash
sudo shutdown -r now
```

---

## Updates

### Docker Images (One-Liner)

```bash
# Main stack
cd /Volumes/SAMSUNG_SSD/HomeServer && docker compose pull && docker compose up -d --remove-orphans && docker image prune -f

# Immich stack
cd /Volumes/SAMSUNG_SSD/HomeServer/immich && docker compose pull && docker compose up -d --remove-orphans && docker image prune -f
```

### Native Applications

- **OrbStack & Tailscale:** Update via each app's updater (or package manager), then verify `docker compose ps` and `tailscale status`.
- **Jellyfin:** Quit `Jellyfin` (`osascript -e 'quit app "Jellyfin"'`) before installing a new macOS build.
- **Transmission, macmon & Ollama:** Updated by `brew` during `upd-all -y` (`Ollama` is installed as a `brew` cask).
- **Flacora:** Check in-app updates or replace the app in `/Applications` from a new `.dmg`, eject the `.dmg`, and reopen.

---

## Maintenance & Checks

### Media Library Scans

```bash
# Navidrome incremental scan
docker exec navidrome navidrome scan

# Navidrome full scan (deletions or unchanged timestamps)
docker exec navidrome navidrome scan --full
```

For **Jellyfin**, Radarr/Sonarr handle new imports in `/Volumes/SAMSUNG_SSD/HomeServer/data/Cinema`, or you can trigger **Scan All Libraries** in the Jellyfin dashboard.

### Verify Hardlinks

Files imported from `data/downloads` into `data/Cinema` should share the same inode number (no duplicate disk usage):

```bash
ls -li /Volumes/SAMSUNG_SSD/HomeServer/data/downloads/
ls -li "/Volumes/SAMSUNG_SSD/HomeServer/data/Cinema/Movies/<Movie Folder>/"
```

### Backups

Keep copies of `docker-compose.yml`, `.env`, and `config/` (especially `config/*/Backups` and `config/jellyfin/data` / `config/navidrome/navidrome.db`) on a separate physical drive or encrypted cloud storage.

---

## Music Library Maintenance (`beets` + `clean_tags.py`)

Music organization and tag hygiene live in `config/beets/`:

- `config/beets/config.yaml` — `musicbrainz`, `duplicates` (per-album only), `scrub`, `incremental: yes`, `quiet: yes`, `strong_rec_thresh: 0.10`, layout `$albumartist/$album%aunique{}/$track $title`.
- `config/beets/clean_tags.py` — strips HTML entities (`&amp;`, `&nbsp;`, `\xa0`), `[Explicit]`, `[Clean]`, `(24-Bit/...)`, and `MUSICBRAINZ_ALBUMCOMMENT` (`albumdisambig`). Files that are already clean are never modified.

### Routine: Adding New Music (Incremental — existing tracks untouched)

1. **Clean tag noise** (dry-run first by omitting `--apply`, or target a specific folder with `--root`):

   ```bash
   /Users/ilyapopov/.local/share/uv/tools/beets/bin/python /Volumes/SAMSUNG_SSD/HomeServer/config/beets/clean_tags.py --apply
   ```

   *(Optional fast scope: add `--root "/Volumes/SAMSUNG_SSD/HomeServer/data/Music/<NewFolder>"`)*
2. **Import only new albums** (`incremental: yes` skips already-imported folders):

   ```bash
   beet -c /Volumes/SAMSUNG_SSD/HomeServer/config/beets/config.yaml import -q /Volumes/SAMSUNG_SSD/HomeServer/data/Music
   ```

3. **Post-clean MusicBrainz quirks & sync `beets` DB:**

   ```bash
   /Users/ilyapopov/.local/share/uv/tools/beets/bin/python /Volumes/SAMSUNG_SSD/HomeServer/config/beets/clean_tags.py --apply
   beet -c /Volumes/SAMSUNG_SSD/HomeServer/config/beets/config.yaml update
   ```

4. **Check duplicates inside albums & update Navidrome:**

   ```bash
   beet -c /Volumes/SAMSUNG_SSD/HomeServer/config/beets/config.yaml duplicates
   docker exec navidrome navidrome scan
   ```

   *(To actually delete confirmed duplicates inside the same album, run `duplicates -d`.)*

### Full Re-run (When changing grouping rules or re-processing everything)

- **Re-apply new `paths:` layout to all already-imported tracks:**

  ```bash
  # Dry-run (-p)
  beet -c /Volumes/SAMSUNG_SSD/HomeServer/config/beets/config.yaml move -p
  # Apply
  beet -c /Volumes/SAMSUNG_SSD/HomeServer/config/beets/config.yaml move
  ```

- **Force full re-import from scratch (ignoring `incremental: yes`):**

  ```bash
  # Dry-run (-p)
  beet -c /Volumes/SAMSUNG_SSD/HomeServer/config/beets/config.yaml import -p -q --noincremental /Volumes/SAMSUNG_SSD/HomeServer/data/Music
  ```

  *(Drop `-p` to apply, then run `docker exec navidrome navidrome scan --full`.)*
