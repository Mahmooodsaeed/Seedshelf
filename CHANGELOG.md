# Changelog

## 1.0.1 (2026-12-25)

Bug fixes. If you run `dev-server.mjs` on Windows, please update: see the last item.

- **Posters:** when TMDB is rate limiting, down or unreachable, lookups now pause instead of retrying hundreds of times a second.
- **Posters:** titles in Japanese, Korean, Cyrillic, Arabic and other scripts, and titles with accents, now match exactly instead of taking an unrelated result.
- **Posters:** "Clear poster cache" keeps posters you picked by hand.
- **Names:** films with "Web", "Cam", "Uncut" or "Dual" in the title (*Madame Web*, *Uncut Gems*) are read correctly. Albums, single tracks and film sequels are no longer mistaken for anime episodes, and WEB-sourced FLAC albums are no longer shown as films.
- **List view:** a poster that fails to load shows the type icon instead of a blank tile.
- **Demo:** `.torrent` uploads and "Add paused" work, rechecks finish, and demo posters are no longer saved to the browser.
- **Preview server (`dev-server.mjs`):** fixed a path traversal on Windows that could expose other files on the drive, stopped malformed URLs from crashing it, and limited it to this computer by default. qBittorrent itself was never affected.

## 1.0.0 (2026-12-17)

First release.

- **Shelf view:** poster cards with TMDB movie and TV posters matched from torrent names, and generated covers for music, games, software and books.
- **List view:** sortable columns (status, progress, speeds, ETA, size, ratio, queue position, availability), multi-select, Shift-click ranges, Ctrl+A, and bulk resume, pause, recheck, category and remove.
- **Filters:** All, Downloading, Seeding, Paused and Problems, where each torrent is in exactly one. Plus a category filter, search and 11 sort orders.
- **Summary line:** downloading and seeding counts, size left, free space, stalled count and a problems shortcut.
- **Details panel:** artwork, speeds, peers, availability, tracker, queue, save path with copy, a per-file skip/download list, category change, recheck, reannounce, copy magnet link and poster rematch.
- **Adding torrents:** magnet links and URLs, `.torrent` upload or drag-and-drop, and paste a magnet link anywhere.
- **Themes:** light, dark and system, with no flash on load.
- **Phones:** bottom-sheet filters and menus, and two-line list rows.
- **Keyboard shortcuts:** with a `?` help panel.
- **Demo mode:** `node dev-server.mjs` with simulated torrents and built-in posters.
- **Compatibility:** qBittorrent 4.4+ and 5.x.
