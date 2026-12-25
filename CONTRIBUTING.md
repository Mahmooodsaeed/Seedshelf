# Contributing to SeedShelf

Thanks for helping! SeedShelf is deliberately simple: plain HTML, CSS and JavaScript modules, with no framework, dependencies or build step. Please keep it that way.

## Run it locally

```sh
node dev-server.mjs
```

- <http://localhost:5178/?demo>: the app with simulated torrents (no qBittorrent needed)
- <http://localhost:5178/login?demo>: the sign-in page

The preview server only answers this computer. To open it on a phone, start it with `HOST=0.0.0.0` and stop it when you're done.

To test against a real qBittorrent, point its **Use alternative WebUI** folder at your checkout and reload its Web UI.

## Before you open a pull request

1. **Bump the asset version.** Change every `?v=N` in `private/index.html` and `public/index.html` to the next number. qBittorrent caches scripts for 12 hours, and without a bump users keep running old code.
2. **Check both themes** (sun/moon button) and a **phone width** (≈ 390 px).
3. **Check both views** (`V` key) and the **details panel**.
4. If the UI changed visibly, **regenerate the screenshots**:
   ```sh
   node tools/screenshots.mjs   # needs Chrome or Edge; set CHROME=/path/to/chrome if needed
   ```
5. Add a line to `CHANGELOG.md`.

## Code notes

- Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first.
- Rendering is keyed: update existing elements in place (`setText`) rather than rebuilding `innerHTML` on every tick.
- Colours come from the theme tokens in `app.css`. Don't hard-code a colour for something that should change with the theme. Poster cards are dark in both themes on purpose.
- Escape anything from qBittorrent or TMDB with `esc()` before it goes into `innerHTML`.
- New torrent-name patterns belong in `titles.js`. Please include a few example names in the PR description.

## Reporting bugs

Use the bug report template. Include your qBittorrent version, browser, what you expected, and any **"Display error: …"** message or browser console output. Please **don't** paste your TMDB key or Web UI password.
