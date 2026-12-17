# Shelf UI/UX and brand recommendations

## Review summary

Shelf already has a compelling visual direction: it feels like a personal media library instead of a conventional, table-heavy torrent client. The poster-card view, dark glass treatment, add flow, details sheet, search, shortcuts, and settings are a strong foundation.

The recommendations below focus on making it more useful for larger queues without losing that distinctive character.

## Highest-priority UX improvements

### 1. Clarify the filter model

The current **Completed** and **Stopped** filters can overlap: a completed torrent that is stopped appears in both. This makes the status model harder to understand at a glance.

Recommended top-level filters:

- All
- Active
- Downloading
- Seeding
- Paused
- Finished
- Problems

If both a lifecycle state and transfer state matter, show them as separate facets rather than overlapping tabs.

### 2. Add a dense list view and batch controls

Cards are ideal for browsing a small library, but large queues need faster scanning and management. Add a view switcher:

- **Shelf view:** the current poster/card experience.
- **List view:** compact rows with name, state, progress, speed, ETA, size, ratio, and category.

List view should support multi-select and bulk actions: start, pause, recheck, change category, and remove. Include queue position and availability where qBittorrent exposes them.

### 3. Make filtering easier on phones

At phone widths the tab row becomes horizontally scrollable, which makes less-visible filters harder to discover. Keep the essential filters visible and move the rest into a single **Filter** button/bottom sheet with status, category, and sort controls.

### 4. Improve the torrent details panel

The details sheet is visually strong. Refine the information hierarchy:

- Shorten the displayed save path; offer **Copy path** and **Reveal full path** actions.
- Put primary information first: progress, ETA, speed, peers/seeds, and availability.
- Group destructive or maintenance actions behind an overflow menu on smaller screens.
- Consider file priority controls and a clearer skipped-file indicator for multi-file torrents.

### 5. Reduce poster-setup friction

The TMDB banner is helpful, but it occupies prominent space each session before setup. Keep the feature discoverable while reducing its weight:

- Use a compact onboarding card or an empty-state prompt.
- Explain the payoff with one visual preview.
- Preserve a clear **Not now** choice.

### 6. Add a library-health summary

Give the interface an operational overview without making it dashboard-heavy:

- Active downloads and seeds
- Aggregate down/up rate
- Remaining download size
- Free disk space
- Warnings for stalled, errored, or missing-file torrents

This can live as a compact summary near the top bar or in a collapsible status panel.

## Polishing opportunities

- Add an obvious indication that settings save immediately, plus a reset-to-defaults action.
- Preserve the excellent keyboard support, then add a shortcut/help overlay (`?`).
- Make quick actions available on touch devices through a card menu, not only hover.
- Let users choose between generated covers, poster art, and a neutral data-forward card style.
- Consider saved filter views such as “Active now,” “Needs attention,” and “Recently finished.”

## Naming recommendation

### Recommended: SeedShelf

**SeedShelf** retains the library metaphor that makes the current design distinctive while immediately signaling its torrent purpose.

Suggested product line:

> SeedShelf — a visual qBittorrent Web UI

Other viable directions:

- **Shelf:** the cleanest and most premium option, but generic. Pair it with the qBittorrent descriptor.
- **TorrentShelf:** clearest, but less distinctive.
- **Harbor:** calm and polished, though more abstract.

Before committing to a public product name, check domain and trademark availability.

## Logo direction

The current three-bar mark is simple, readable, and works well as a favicon. It currently has a slight audio-equalizer feel, however.

Refine it into a recognisable shelf mark:

- Retain the three rounded vertical spines.
- Add a very subtle horizontal shelf/baseline beneath them.
- Keep the existing palette: violet for active transfer, off-white for the library, and green for seeding/complete.
- Use a dark rounded-square app icon with the mark at small sizes.
- Pair it with a restrained semibold wordmark in Geist or a similarly neutral grotesk.

This preserves visual continuity while giving the symbol a clearer connection to the product concept.

## Suggested delivery order

1. Clarify filters and improve mobile filtering.
2. Shorten details-path presentation and refine action hierarchy.
3. Add library-health summary.
4. Build compact list view, selection, and batch actions.
5. Finalize SeedShelf/Shelf naming and a production logo asset set.
