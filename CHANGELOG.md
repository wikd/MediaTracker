# Changelog

## v0.3.1 — 2026-12-18

### Fixed

- **Trakt import no longer hangs on "Uninitialized".** The bundled
  upstream Trakt credentials were revoked (Trakt returns HTTP 403), so
  they have been removed. Trakt import now uses your own free Trakt API
  app credentials via `TRAKT_CLIENT_ID` (create an app at
  https://trakt.tv/oauth/applications; new apps get an id only, no
  secret — `TRAKT_CLIENT_SECRET` is optional for legacy apps).
  OAuth requests now go to `auth.trakt.tv` per Trakt's current docs.
  Without
  them, the import page shows a clear "not configured" error instead
  of hanging; Trakt API errors are surfaced with their HTTP status.

## v0.3.0 — 2026-12-18

First release of this fork, based on upstream
[bonukai/MediaTracker](https://github.com/bonukai/MediaTracker) v0.2.11.
Everything below is new or changed relative to upstream. Development
detail lives in [REVIVAL-NOTES.md](REVIVAL-NOTES.md).

### Added

- **Anime tracking** via [AniList](https://anilist.co/) (no API key
  needed): search, details, episode progress, calendar, statistics.
- **RAWG games provider** as an alternative to IGDB — free API key
  with email signup (`RAWG_API_KEY`), no Twitch developer app or SMS
  2FA required. IGDB remains supported and is the default when its
  credentials are configured.
- **Cast strip** on details pages: top-billed cast with headshots and
  character names (TMDB for movies/TV, characters + voice actors for
  anime), pictures link to the provider's person/character page.
  Existing library items fill in automatically on first view.
- **Content rating badge** in the details hero: MPAA (PG-13, R, …),
  TV (TV-MA, …), ESRB (E, T, M, …), 18+ for adult anime.
- **Up-next episode card**: next unwatched episode with still,
  description, runtime/air date, mark-watched button and progress
  bar (anime shows episode progress).
- **Similar titles strip** at the bottom of details pages (TMDB
  similar, AniList recommendations, RAWG suggested, IGDB
  similar_games, OpenLibrary subject approximation for books).
- **External search button** beside the title: IGDB (games), IMDb
  (movies/TV), AniList (anime), Goodreads (books).
- `TMDB_API_KEY` environment variable to use your own TMDB key
  instead of the bundled fallback.
- Docker image published to GHCR: `ghcr.io/wikd/mediatracker`.

### Changed

- **Details page redesigned** for all media types: backdrop hero
  with ambient glow, poster overlap, facts line, two-column body
  with "Your tracking" and "Details" panels.
- **Clean neutral dark theme** (near-black, white accents, no neon);
  light theme preserved.
- **Home page**: horizontal scroll rows (up to 20 posters per
  section), statistics summary moved to the bottom.
- **Search bar**: typing filters your whole library live; online
  provider search only runs on Enter.
- Skeleton loading placeholders and desktop poster hover
  lift/title/year/rating reveal.

### Fixed

- Movie check-ins not registering as watched (upstream issue #704):
  numeric query parameters were treated as strings, storing seen
  entries with a null date and never matching `progress === 1`.
- Lint/CI typechecking broken by the date-fns v4 type declarations
  (server TypeScript upgraded to 5.x).
- Dependencies updated (axios 1.x, date-fns 4.x).

### Removed

- **Audiobook tracking** (Audible provider), replaced by anime.
  **Upgrading deletes existing audiobook items and their history** —
  back up your database first if that matters. The `AUDIBLE_LANG`
  environment variable no longer does anything.
