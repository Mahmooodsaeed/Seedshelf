# How SeedShelf works

SeedShelf is a static front end for qBittorrent's Web API. It has no server code, no dependencies and no build step. These notes are for contributors and for anyone (or any AI assistant) reading the code.

## How qBittorrent serves it

With **Use alternative WebUI** turned on, qBittorrent serves files from the chosen folder:

| Request | Not signed in | Signed in |
|---|---|---|
| `/` | `public/index.html` (sign-in page) | `private/index.html` (the app) |
| any other path | looked up in `public/` | looked up in `private/`, then `public/` |

All shared assets therefore live in `public/assets/`. `dev-server.mjs` copies this lookup so local previews behave the same way.

For alternative WebUIs, qBittorrent sends no restrictive `Content-Security-Policy` (only `frame-ancestors`), which is why TMDB images and Google Fonts load. It caches static files for 12 hours (`Cache-Control: private, max-age=43200`), and the HTML is `no-store`.

### Cache busting

Both HTML pages load every asset with a `?v=N` query. ES module imports inside the scripts (`import './api.js'`) are mapped to versioned URLs by an [import map](https://developer.mozilla.org/docs/Web/HTML/Element/script/type/importmap) in each page. **Bump `v=` in both HTML files whenever any asset changes**, or browsers keep running the old code for up to 12 hours.

## Files

| File | Role |
|---|---|
| `private/index.html` | App shell: top bar, toolbar, summary line, grid, list, dialogs (details, actions, filters, add, delete, settings, shortcuts) |
| `public/index.html` | Sign-in page |
| `public/assets/app.js` | State, sync loop, rendering (cards and rows), filters and sorting, selection and bulk actions, dialogs, theme, keyboard |
| `public/assets/api.js` | Thin wrapper over `/api/v2/…`; picks `demo.js` when the URL has `?demo` |
| `public/assets/demo.js` | Fake backend: simulated torrents, files and categories, plus built-in poster matches |
| `public/assets/titles.js` | Parses torrent names into `{ title, year, season, episode, kind }` |
| `public/assets/posters.js` | TMDB search, matching, caching (localStorage), manual overrides |
| `public/assets/icons.js` | Inline SVG line icons |
| `public/assets/login.js` | Sign-in form |
| `public/assets/app.css` | All styles; theme tokens in `:root` and `[data-theme='light']` |

## Data flow

1. `tick()` calls `GET sync/maindata?rid=N` every 1.5 s (configurable; slower while the tab is hidden). The first response is a full snapshot and later ones are diffs.
2. `apply()` merges the diff into a `Map` of torrents, plus categories and server state.
3. `render()` works out tab counts and the summary, filters and sorts (`visibleList()`), then renders **keyed DOM**: each torrent keeps its card or row element, which is updated in place and only moved when the order changes. Nothing is rebuilt from scratch, so focus, hover and images stay stable.
4. A network failure shows "Can't reach qBittorrent". An exception while rendering shows "Display error" and forces a full resync, so a bug is never mistaken for a connection problem.

### Grouping

Each torrent belongs to exactly one group:

- **Problems**: state `error` or `missingFiles`
- **Paused**: state starts with `paused` or `stopped` (4.x and 5.x names)
- **Seeding**: otherwise, `progress >= 1`
- **Downloading**: everything else (including stalled, queued, checking and fetching metadata)

### API calls

| Action | Endpoint |
|---|---|
| Live data | `GET sync/maindata` |
| Version | `GET app/version` |
| Files | `GET torrents/files` |
| Resume / pause | `POST torrents/start` / `torrents/stop` (5.x), falling back to `resume` / `pause` on 404 (4.x) |
| Remove | `POST torrents/delete` (`deleteFiles` true/false) |
| Recheck / reannounce | `POST torrents/recheck` / `torrents/reannounce` |
| Category | `POST torrents/setCategory` |
| Skip / download a file | `POST torrents/filePrio` (priority 0 / 1) |
| Add | `POST torrents/add` (multipart: `urls`, `torrents`, `category`, `savepath`, `stopped`/`paused`, `sequentialDownload`, `firstLastPiecePrio`) |
| Sign in / out | `POST auth/login` / `auth/logout` |

A 401 or 403 from any call reloads the page, and qBittorrent then serves the sign-in page.

## Poster matching

1. `titles.js` normalises the name: it strips the extension and `[group]` tags, turns dots and underscores into spaces, and finds `SxxEyy` / `1x02` / `Season N` / anime `- 12` episode markers, the release year (the last year before quality tags) and quality tags (`1080p`, `WEB-DL`, `x265`…). It then guesses the kind (movie, tv, music, game, software, book, other) from tokens and the file extension.
2. For `movie` and `tv` only, `posters.js` searches TMDB: with the year first, then without it, then `search/multi`. It prefers an exact title match among the first results.
3. Results (and misses, retried after 3 days) are cached by `kind|title|year` in `localStorage['shelf.posters.v1']`. Manual picks are stored per torrent hash and survive **Clear poster cache**. Demo mode never writes to this cache.
4. At most 3 requests run at once. A 401 stops all lookups and shows one warning. A rate limit (429), server error or lost connection pauses every lookup for at least 30 seconds (longer if TMDB sends `Retry-After`), and the title that failed waits 2 minutes.

v3 API keys go in an `api_key` query parameter. v4 read access tokens (they start with `eyJ`) go in an `Authorization: Bearer` header.

## Settings storage

`localStorage['shelf.settings.v1']`: TMDB key, posters on/off, card size, refresh interval, sort and direction, filter, category, view (`shelf`/`list`) and theme (`system`/`light`/`dark`). A small inline script in each page applies the theme before first paint.

## Accessibility and motion

- Native `<dialog>` elements for every panel (focus handling, Esc to close).
- Cards and rows are keyboard-focusable, and the list supports arrows, Space, Enter and Delete.
- Animations use `transform` and `opacity` only and are switched off under `prefers-reduced-motion`.
- The TMDB key field is a masked text input outside any `<form>`, so password managers don't offer to save it.
