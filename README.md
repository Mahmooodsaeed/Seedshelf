<div align="center">

<img src="public/assets/favicon.svg" width="72" height="72" alt="SeedShelf logo">

# SeedShelf

**A visual, poster-based Web UI for qBittorrent.**<br>
Browse your torrents as a movie shelf, manage big queues in a fast list, and do it all from your phone.

[Features](#features) · [Screenshots](#screenshots) · [Install](#install) · [Posters](#posters-optional-free) · [Demo](#try-it-without-qbittorrent) · [FAQ](#faq) · [Support](#-support)

![License: MIT](https://img.shields.io/badge/license-MIT-8f80ff)
![qBittorrent 4.4+ and 5.x](https://img.shields.io/badge/qBittorrent-4.4%2B%20%7C%205.x-3ddc97)
![No build step](https://img.shields.io/badge/build-none-5ab8ff)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-f3b54a)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-Patreon-6B4F3A?logo=patreon&logoColor=white)](https://www.patreon.com/Moodisaeed/posts/buy-me-coffee-177606544)

<img src="docs/screenshots/shelf-dark.webp" alt="SeedShelf shelf view: poster cards for each torrent with status, progress, speed and time left" width="100%">

</div>

SeedShelf is an **alternative WebUI for qBittorrent**. It replaces the stock table with a **poster grid**: every torrent becomes a card with its movie or TV poster, progress bar, download speed, ETA and status. Switch to the **list view** to sort, multi-select and run bulk actions on hundreds of torrents. It works on desktop and mobile, in light and dark mode.

It's a folder of plain HTML, CSS and JavaScript. There's no server of its own, nothing to install with npm and no build step: point qBittorrent at the folder and reload.

## Features

**Shelf view**
- One card per torrent with **movie and TV posters from TMDB**, matched automatically from the torrent name (`Some.Movie.2023.1080p.WEB` → *Some Movie (2023)*).
- **Generated covers** in their own colours for music, games, software, books and anything without a poster.
- Live progress, download/upload speed, ETA, ratio and a colour-coded status chip.
- Hover (or tap ⋯ on touch screens) to pause, resume or remove.

**List view**
- Sortable columns: name, status, progress, down speed, up speed, ETA, size, ratio, **queue position** and **availability**.
- **Multi-select** with checkboxes, **Shift-click ranges** and **Ctrl+A**.
- **Bulk actions**: resume, pause, recheck, change category and remove.
- Columns adapt to the window. On phones, rows become two lines.

**Filters and overview**
- Tabs where every torrent is in exactly one: **All, Downloading, Seeding, Paused, Problems**.
- Category filter, search, and 11 sort orders, ascending or descending.
- A summary line: downloading and seeding counts, **size left to download**, **free disk space**, stalled count and a one-click **problems** shortcut.

**Torrent details**
- Backdrop art, rating, year and season/episode for TV.
- Speeds, ETA, seeds/peers, availability, ratio, tracker, queue position and dates.
- **File list with per-file skip/download** checkboxes.
- Save path, shortened, with **Show full path** and **Copy**.
- Change the category, recheck, reannounce, copy the magnet link, or pick a different poster.

**Adding torrents**
- Paste **magnet links** or `.torrent` URLs, **drop `.torrent` files** anywhere on the page, or **paste a magnet link anywhere**.
- Category, save folder, add paused, sequential download, first and last pieces first.

**Everything else**
- **Light and dark mode** (or follow the system), applied before first paint so there's no flash.
- **Works on phones**: bottom-sheet filters and menus, touch-friendly buttons.
- **Keyboard shortcuts**: `/` search, `N` add, `V` switch view, `?` help, and arrows, Space and Delete in the list.
- Card size (compact / comfortable / large) and refresh rate settings.
- Works with **qBittorrent 4.4+ and 5.x**: start/stop and pause/resume are both handled.
- **Private by design**: the TMDB key stays in your browser, and only cleaned-up movie and TV titles are sent to TMDB.

## Screenshots

| Shelf, light | List with bulk actions |
|---|---|
| <img src="docs/screenshots/shelf-light.webp" alt="Shelf view in light mode"> | <img src="docs/screenshots/list-dark.webp" alt="List view with four torrents selected and the bulk action bar"> |
| **Torrent details** | **Details, light** |
| <img src="docs/screenshots/details-dark.webp" alt="Details panel with backdrop, progress, peers, file list and save path"> | <img src="docs/screenshots/details-light.webp" alt="Details panel in light mode"> |
| **List, light, sorted by size** | **Problems filter** |
| <img src="docs/screenshots/list-light.webp" alt="List view in light mode sorted by size"> | <img src="docs/screenshots/problems-filter.webp" alt="Problems tab showing a torrent with missing files"> |
| **Add torrents** | **Settings** |
| <img src="docs/screenshots/add-torrent.webp" alt="Add torrents dialog with a magnet link"> | <img src="docs/screenshots/settings.webp" alt="Settings: TMDB key, posters, appearance, card size, refresh rate"> |
| **Keyboard shortcuts** | **Sign-in** |
| <img src="docs/screenshots/shortcuts.webp" alt="Keyboard shortcuts dialog"> | <img src="docs/screenshots/sign-in.webp" alt="SeedShelf sign-in page"> |

**On a phone**

<p>
<img src="docs/screenshots/mobile-shelf.webp" width="24%" alt="Shelf on a phone">
<img src="docs/screenshots/mobile-list.webp" width="24%" alt="List view on a phone with two rows selected">
<img src="docs/screenshots/mobile-filters.webp" width="24%" alt="Filter and sort bottom sheet on a phone">
<img src="docs/screenshots/mobile-actions.webp" width="24%" alt="Per-torrent action menu on a phone">
</p>

> The screenshots use demo mode with open-licence films from the Blender Studio and public-domain classics. Poster images come from TMDB.

## Install

1. **Download SeedShelf**: get **Source code (zip)** from the [latest release](https://github.com/Mahmooodsaeed/seedshelf/releases/latest), or `git clone https://github.com/Mahmooodsaeed/seedshelf.git`. Unzip it somewhere permanent, for example `C:\SeedShelf` or `/opt/seedshelf`.
2. In qBittorrent, open **Tools → Options → Web UI**.
3. Tick **Web User Interface (Remote control)** and set a username and password.
4. Tick **Use alternative WebUI** and set **Files location** to the SeedShelf folder, the one that *contains* `public` and `private`.
5. Click **Apply**, open `http://localhost:8080` (or your Web UI address) and sign in.

To go back to the stock interface, untick **Use alternative WebUI**.

> **Tip:** in Chrome or Edge, choose **Install page as app** (or **Apps → Install this site as an app**) to give SeedShelf its own window and taskbar icon.

**Docker / headless qBittorrent (qbittorrent-nox):** mount the SeedShelf folder into the container and set `WebUI\AlternativeUIEnabled=true` and `WebUI\RootFolder=/path/to/seedshelf` in `qBittorrent.conf`, or set them from the stock Web UI's options page.

**Updating:** replace the folder's contents with the new version and reload the page. No hard refresh is needed: every asset is versioned.

## Posters (optional, free)

1. Create a free account at <https://www.themoviedb.org/signup>.
2. Request an API key at <https://www.themoviedb.org/settings/api> ("Developer", personal use).
3. In SeedShelf, open **Settings** (the sliders button), paste the **API Key** or the **API Read Access Token**, and click **Test**.

Matches are cached in your browser, so each title is looked up once. If a poster is wrong, open the torrent and use **Poster → Find** to pick another, or switch it back to the generated cover. If the key is ever rejected, SeedShelf stops looking things up and tells you, instead of retrying.

## Try it without qBittorrent

Requires [Node.js](https://nodejs.org/) 18 or newer:

```sh
node dev-server.mjs
# then open http://localhost:5178/?demo
```

Demo mode runs on simulated torrents that download, seed and change state on their own. Every feature works there, including posters, which are built into the demo.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `/` | Search |
| `N` | Add torrents |
| `V` | Switch between shelf and list |
| `?` | Show shortcuts |
| `↑` `↓` | Move between list rows |
| `Space` | Select the focused row |
| `Shift` + click | Select a range |
| `Ctrl` `A` | Select everything shown |
| `Enter` | Open details |
| `Del` | Remove the selection |
| `Esc` | Clear the selection or close a panel |

## FAQ

**Does it change the desktop qBittorrent window?**
No. SeedShelf is the *Web UI*: you use it in a browser, or as an installed browser app. The desktop app keeps its normal look.

**Where do the posters come from? Are they in the torrent or magnet link?**
Magnet links and torrents don't contain images. SeedShelf reads the torrent name, works out the title, year and season/episode, and looks the poster up on TMDB. Without a key, every card gets a generated cover.

**What about games, music and software?**
They get generated covers with a type label (Game, Music, Software, Book). TMDB only covers films and TV.

**Is my data sent anywhere?**
Only to your own qBittorrent, plus cleaned-up movie and TV titles to TMDB if you add a key. Fonts load from Google Fonts. There's no analytics and no tracking.

**Can I use it remotely or over HTTPS?**
Yes. SeedShelf works wherever qBittorrent's Web UI works: LAN, a reverse proxy or HTTPS. All paths are relative, so it also works under a sub-path.

**Why does the browser keep old versions?**
qBittorrent tells browsers to cache scripts for 12 hours. SeedShelf's pages are never cached and load every asset with a `?v=` tag, so updates show up straight away.

## Project layout

```
public/              served before sign-in: sign-in page and shared assets
  index.html         sign-in page
  assets/            app.css · app.js · api.js · posters.js · titles.js · icons.js · demo.js · login.js
private/
  index.html         the app, served after sign-in
dev-server.mjs       local preview that serves files the way qBittorrent does
tools/screenshots.mjs   regenerates the README screenshots (headless Chrome)
docs/                screenshots and architecture notes
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how it works and which qBittorrent API calls it makes, and [CONTRIBUTING.md](CONTRIBUTING.md) to help out.

## Troubleshooting

- **You still see the stock qBittorrent UI.** Files location must point at the folder that contains `public` and `private`. Then reload.
- **Posters don't load.** Use **Test** in Settings. If you've added custom HTTP headers in qBittorrent's Web UI options, make sure none of them is a `Content-Security-Policy` that blocks `image.tmdb.org` or `api.themoviedb.org`.
- **"Can't reach qBittorrent".** qBittorrent was closed or restarted. The page reconnects on its own.
- **"Display error: …"** is a SeedShelf bug, not a connection problem. Please [open an issue](https://github.com/Mahmooodsaeed/seedshelf/issues) with the message shown and your browser's console output.

## ☕ Support

If this saved you time, you can [buy me a coffee](https://www.patreon.com/Moodisaeed/posts/buy-me-coffee-177606544). It's a one-time tip on Patreon, no subscription.

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-Patreon-6B4F3A?style=for-the-badge&logo=patreon&logoColor=white)](https://www.patreon.com/Moodisaeed/posts/buy-me-coffee-177606544)

## Credits

- Movie and TV metadata and images are provided by [TMDB](https://www.themoviedb.org/). *This product uses the TMDB API but is not endorsed or certified by TMDB.*
- Demo films: *Big Buck Bunny*, *Sintel*, *Tears of Steel*, *Elephants Dream*, *Cosmos Laundromat*, *Agent 327* and *Spring* by the [Blender Studio](https://studio.blender.org/) (CC BY), plus public-domain classics.
- Typeface: [Geist](https://vercel.com/font) by Vercel (SIL Open Font License).
- SeedShelf is an independent project and is not affiliated with the qBittorrent project.

## License

[MIT](LICENSE) © 2026 Mahmood Saeed

<sub>Keywords: qBittorrent Web UI, qBittorrent alternative WebUI, qBittorrent theme, qBittorrent skin, torrent web interface, torrent poster grid, TMDB posters, self-hosted torrent dashboard, qbittorrent-nox web UI, VueTorrent alternative, mobile torrent UI, dark mode torrent client.</sub>
