# Security

SeedShelf runs entirely in your browser and talks only to:

- **your qBittorrent Web UI**, with the session cookie qBittorrent issues at sign-in. SeedShelf never stores your password.
- **TMDB** (`api.themoviedb.org`, `image.tmdb.org`), only if you add a key, and only to look up cleaned-up movie and TV titles.
- **Google Fonts**, for the Geist typeface.

Your TMDB key is stored in your browser's `localStorage` for the qBittorrent Web UI address. Anyone who can use that browser profile can read it.

If you expose qBittorrent's Web UI to the internet, use HTTPS and a strong password, and consider a reverse proxy with extra authentication. That's qBittorrent's own security model, and SeedShelf doesn't change it.

## Reporting a vulnerability

Please **don't** open a public issue. Use GitHub's **Security → Report a vulnerability** on this repository (private vulnerability reporting), with steps to reproduce. You'll get a reply as soon as possible.
