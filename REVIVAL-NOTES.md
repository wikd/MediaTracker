# Revival notes

Fork of bonukai/MediaTracker (MIT), revived 2026-12-15 after upstream went
quiet in Feb 2025 (v0.2.11). Goal: a lightweight, maintained, single-container
tracker for movies / TV / games / books.

## First pass (2026-12-15)

### Fixed: upstream issue #704 — movie check-ins not registering as watched

Root cause: HTTP query parameters arrive as strings, but the seen and
progress controllers treated them as numbers.

- `PUT /api/seen?date=<epoch-ms>` did `new Date('<epoch-ms>')`, which is an
  Invalid Date, so check-ins were stored with `date = NULL` (no last-seen
  date, missing from history/stats). Reproduced in a test, then fixed by
  coercing numeric query params with `Number(...)` in
  `server/src/controllers/seen.ts`. This also fixes `lastSeenEpisodeId`,
  whose strict `===` comparison against numeric episode ids could never
  match a string.
- Same class of bug in `server/src/controllers/progress.ts`:
  `progress === 1` (which creates the seen entry when you finish something)
  never matched the string `"1"`, so finishing a movie via progress never
  marked it watched. TV via the by-external-id JSON body was unaffected,
  matching the report that "series still work".
- Added regression tests using string query params in
  `server/__tests__/controllers/seenController.test.ts`.

### API keys

- TMDB: the key was hardcoded in `server/src/metadata/provider/tmdb.ts`.
  It now reads `TMDB_API_KEY` from the environment, falling back to the
  bundled key so existing installs keep working. Set your own free key
  from themoviedb.org to avoid sharing the bundled one.
- IGDB: already env-configurable — `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET`
  via `server/src/config.ts` into the global configuration used by
  `server/src/metadata/provider/igdb.ts`. No change needed. (Games need a
  Twitch developer app for these.)

### Dependency bumps (server)

- axios `^0.29.0` → `^1.22.0` (only `get`/`post` used; no breaking usage).
- date-fns `^2.30.0` → `^4.4.0`. One breaking change bit: v4 `parseISO`
  throws on `null` where v2 returned an Invalid Date. Guarded the nullable
  `releaseDate` call sites in `updateMetadata.ts`, `controllers/seen.ts`,
  and `TvEpisodeFilters.withReleaseDateEpisodes`.
- `package-lock.json` updated accordingly.

### Verified

- Server test suite: 216/216 passing (49 suites), including the two new
  #704 regression tests. Baseline before changes was 214/214.
- Environment note: tests were run in a scratch copy with
  `npm install --ignore-scripts` plus a manual better-sqlite3 build,
  because this sandbox blocks npm's chown and has a small /tmp. A normal
  `npm install` on a regular machine / in Docker should just work.

## RAWG games provider (2026-12-15)

IGDB needs a Twitch developer app, and Twitch locks developer
registration behind SMS 2FA. RAWG (rawg.io) is now an alternative games
provider whose free API key only needs an email signup.

- Enable it: get a key at https://rawg.io/apidocs and set the
  `RAWG_API_KEY` environment variable (wired through `config.ts` →
  global configuration, same as `IGDB_CLIENT_ID`/`IGDB_CLIENT_SECRET`).
- Provider selection: IGDB stays the default games provider when Twitch
  credentials are configured. When only `RAWG_API_KEY` is set, RAWG is
  used for game search. Either way, items already tracked from one
  provider keep refreshing from that provider (lookup by source name).
- New `rawgId` column on `mediaItem` (migration
  `20261215000000_rawgId.ts`, unique per media type like the other
  external ids). Search results are marked `needsDetails` because RAWG
  search responses have no description/developer; details are fetched
  when the item is opened/added.
- `findByExternalId` gained a `video_game` branch (it had none):
  resolves by `igdbId` via IGDB or `rawgId` via RAWG.
- Without a key, RAWG search throws a clear "RAWG API key is not
  configured" error instead of failing obscurely.

## Dark UI restyle (clean minimal neutral)

Daniel picked mockup C: near-black neutral background `#101012`,
surface `#17181a`, border `#26272a`, text `#f2f2f2`, white/near-white
accents only (no neon). CSS/Tailwind-level only:

- `dark.css`: palette, heading hierarchy, neutral focus rings,
  selection color, slim neutral scrollbar.
- `tailwind.config.js`: `ink`/`surface` colors; dark links and
  `.btn-blue` now neutral white instead of blue; buttons slightly
  larger with 8px radius.
- Poster cards: 12px radius, subtle dark border, gentle hover lift.
- Grid: wider item/page margins for breathing room; progress bars
  neutral (`#e8e8e8` on `#26272a`); modal/menu/nav drawer on surface
  color with border; rating badge dark translucent.
- Light theme untouched. Client builds clean (webpack, warnings only).

## Audiobooks removed, anime added (2026-12-15)

Media types are now `movie`, `tv`, `anime`, `video_game`, `book`
(was: movie, tv, video_game, book, audiobook).

### Where media types / audiobook were referenced (map)

- Server: `entity/mediaItem.ts` (`MediaType`, `ExternalIds`,
  `mediaItemColumns`), `metadata/metadataProviders.ts` (provider per
  type), `metadata/provider/*` (tmdb, igdb, rawg, openlibrary,
  audible), `metadata/findByExternalId.ts`, `repository/mediaItem.ts`
  (external-id lookup), `knex/queries/items.ts` + `details.ts`,
  `controllers/progress.ts` (by-external-id), `controllers/
  statisticsController.ts` (generic, grouped by mediaType),
  `controllers/calendar.ts` (generic), `config.ts` (`AUDIBLE_LANG`),
  `entity/configuration.ts` + `server.ts` (audibleLang plumbing),
  `utils.ts` (`generateExternalUrl`), generated
  `generated/routes/routes.ts` + `openapi.json` (regenerated via
  `build:routes`), migrations (historical ones left untouched).
- Client: `Router.tsx` (route per type), `components/Nav.tsx`,
  `components/GridItem.tsx` (type label), `components/Poster.tsx`
  (audiobook square posters), `utils.ts` (`isAudiobook`,
  `canMetadataBeUpdated`), `components/FilterBy.tsx`,
  `components/SetProgress.tsx`, `components/StatisticsSummary.tsx`,
  `components/AddAndRemoveFromSeenHistoryButton.tsx`,
  `components/SelectSeenDate.tsx`, `pages/Details.tsx`,
  `pages/SeenHistory.tsx`, `pages/Calendar.tsx` (event colors),
  `pages/settings/Configuration.tsx` (Audible language setting),
  i18n locale JSONs.

### Audiobook removal

- Audible provider, its tests/mocks, and `client/public/logo/audible.png`
  deleted. `AUDIBLE_LANG` env var and the Audible-language setting are
  gone (remove `AUDIBLE_LANG` from compose; it's ignored if left).
- **Migration `20261215000001_animeRemoveAudiobooks.ts` DELETES DATA:**
  every `mediaItem` with `mediaType = 'audiobook'` and its dependent
  rows (`seen`, `userRating`, `listItem`, `progress`,
  `notificationsHistory`, `watchlist` if present, plus any
  `season`/`episode` rows pointing at it) are deleted. There is
  no undo for the deleted rows. Back up the database before
  deploying if audiobook history matters. Verified by
  `__tests__/migrations/animeRemoveAudiobooks.test.ts` on databases
  with and without audiobook rows.
- **The `audibleId` / `audibleCountryCode` columns are NOT dropped**
  (values are nulled instead). The first version of the migration
  dropped them, which on SQLite makes knex rebuild `mediaItem`
  (temp table, copy, `DROP TABLE mediaItem`, rename); with
  foreign-key enforcement on (better-sqlite3's default) that DROP
  fails whenever surviving items have dependent rows — production
  hit `SqliteError: DROP TABLE "mediaItem" - FOREIGN KEY constraint
  failed` on 2026-12-15. The migration runs in a transaction, so it
  rolled back fully and left the DB pre-migration. Keeping the dead
  columns keeps the migration atomic and idempotent; don't drop
  them without disabling FK checks outside a transaction.
- i18n: audiobook strings were left in the locale JSON files
  (client + server). They're unused but harmless; removing them from
  every locale risks breaking the lingui compile for no user-visible
  gain. The `narrators` column/field was also left in place.
- Historical migrations and their tests still mention audible —
  they describe old schema states and must stay as-is.

### Anime + AniList provider

- New media type `anime`: nav entry, `/anime` route, search, lists,
  statistics (runtime-based, like movies), calendar (pink events),
  details page with AniList external link.
- Provider `server/src/metadata/provider/anilist.ts`: AniList GraphQL
  API (`https://graphql.anilist.co`), **no API key needed**. Search by
  title (`type: ANIME`), details by id. Maps `anilistId`, title
  (english, falling back to romaji), native title as originalTitle,
  cover `extraLarge`/`large` → poster, banner → backdrop,
  `startDate` → releaseDate, genres, description with HTML stripped,
  `episodes` → episode count, `duration` (minutes/episode) →
  runtime, `siteUrl` → website. Requests paced at 700ms via
  RequestQueue (AniList limit ~90/min).
- New columns (same migration as above): `anilistId` (unique per
  media type) and `numberOfEpisodes` on `mediaItem`, plumbed through
  ExternalIds/mediaItemColumns/repository/findByExternalId/
  generateExternalUrl like `rawgId`. Note: `numberOfEpisodes` was
  previously only a computed TV episode count; it's now also a real
  column holding the AniList episode total for anime. The items
  query qualifies the computed count to avoid ambiguity; TV behavior
  is unchanged.
- **Episode tracking limitation:** anime is single-item tracking,
  not per-episode like TV. AniList doesn't reliably provide
  per-episode titles/dates, and reusing the TV season/episode
  infrastructure would have risked breaking TV. Instead, progress
  works like other types, and the Set Progress dialog accepts an
  episodes-watched count (converted to a progress fraction using the
  AniList episode total). Marking finished creates a seen entry,
  same as movies.
- Tests: AniList provider tests with mocked GraphQL responses
  (`__tests__/metadata/provider/anilist.test.ts`); audible tests
  removed; statistics/external-url/repository/config tests updated.
  Server suite 224/224 (51 suites; baseline was 221/221), client webpack
  build clean apart from bundle-size warnings.

## Details page hero layout (2026-12-15)

- `client/src/pages/Details.tsx` reworked to a YamTrack-style layout for
  **all** media types (movie, TV, anime, video_game, book): full-width
  backdrop hero with gradient fade into the page background, poster
  overlapping the hero's bottom-left, title + facts line (year,
  runtime/episodes/seasons/pages, genres) + rating badge beside it,
  two-column body (overview + existing action buttons | "Your tracking"
  and "Details" panels), TV next/first-unwatched episode pointers below.
  Columns stack on narrow screens.
- Backdrop comes from the existing details API (`backdrop` field). Items
  without one (common for books/games/anime) or with a broken image get a
  plain gradient surface hero instead — same structure, no broken image.
- No features removed: seen/watchlist/list/progress buttons, update
  metadata, where-to-watch, external links, review, seen-history link all
  preserved (rearranged only). Light theme kept via `dark:` variants.
- Cast row skipped: no cast data exists anywhere in the server/API
  (checked entity, details query, client). Adding it would need TMDB
  credits fetching + storage server-side; possible future pass.

## Similar strip on details page (2026-12-15)

- New endpoint `GET /api/details/:mediaItemId/similar` returns up to 20
  similar items in the same shape as search results
  (`MediaItemItemsResponse[]`). Results are merged with existing
  library items exactly like search (`mergeSearchResultWithExistingItems`),
  so every card has a local id, links to its details page, and carries
  the user's seen/watchlist/rating state. Provider failures return `[]`
  (logged server-side), never a 500.
- `MetadataProvider.similar()` added (default: empty). Implementations:
  TMDB movie/TV `/similar`; AniList recommendations (RATING_DESC,
  anime only, self filtered); RAWG `/games/{id}/suggested` (empty when
  no RAWG key); IGDB `similar_games` (empty without Twitch credentials,
  ordering preserved); OpenLibrary has no recommendations API, so books
  approximate via a subject search on the work's first subject (empty
  when the work has no subjects). Items missing the provider's external
  id return empty without a request.
- Caching: merged item ids cached in memory per media item for 6 hours
  in the controller, so details-page views don't hammer providers;
  tracking state is still read fresh per request. Client react-query
  staleTime 1 hour.
- Client: strip at the very bottom of Details for all media types,
  heading per type ("Similar movies/shows/anime/games/books"),
  horizontally scrollable poster cards reusing `GridItem` (details link,
  watchlist/mark-as-seen add buttons, seen check + watchlist bookmark
  for already-tracked items). Subtle loading text; strip hides itself
  on error or zero results.
- Tests: `__tests__/metadata/provider/similar.test.ts` (10 tests, mocked
  HTTP, all providers incl. no-key/no-id fallbacks). Server suite
  236/236 (53 suites; baseline 226/226), client webpack build clean
  apart from bundle-size warnings. Routes/OpenAPI regenerated via
  `build:routes`; lingui extract also picked up previously unextracted
  strings from the anime/hero passes.

## Lint job fixed (2026-12-15)

- Root cause: the date-fns 2→4 bump left server TypeScript at 4.9.5,
  which cannot resolve date-fns v4's type declarations (they re-export
  via `./add.ts`-style paths), so every date-fns import errored with
  "has no exported member" (parseISO/addHours/subHours/milliseconds/…)
  in `tsc --noEmit`. Runtime (Babel) and tests were unaffected.
- Fix: server `typescript` ^4.9.5 → ^5.5.4 (lock resolves 5.9.3).
  `@lingui/cli` 3.x declares a peer range of typescript 2||3||4, which
  would fail `npm install`, so `server/package.json` carries an
  `overrides` entry pinning @lingui/cli's typescript peer to the
  project's version. Lingui extract/compile verified working under
  TS 5.9.3; no lingui major upgrade needed.
- `Duration` was a date-fns v2 global type; `src/utils.ts` now imports
  it explicitly (`import type { Duration } from 'date-fns'`).
- Two test-typing fixes surfaced by the newer compiler: the historical
  configuration-migration test no longer types its update with the
  current `Configuration` entity (audibleLang column is gone from it),
  and `externalPosterUrl`/`externalBackdropUrl` are typed
  `string | null` (providers already assign null), with an explicit
  annotation in one repository test.
- Verified by replicating the CI Lint job: root `npm run build`
  (server + client) then root `npm run lint` (client eslint+tsc, then
  server eslint+tsc) — all pass. Server suite 236/236.

## Up-next episode card + cast strip (2026-12-16)

Details page, above the Similar strip, in this order: "Up next"
episode card, then Cast strip (mockup A).

- Cast storage: JSON text column `mediaItem.cast` (migration
  `20261216000000_castAndEpisodeStill`, additive only — no
  dropColumn/table rebuilds, see the anime migration note).
  `null` = never fetched, `[]` = provider had none. Existing items
  lazy-fill on first details view (controller fetches via the
  item's provider and persists with `updateCast`; failure leaves
  the strip hidden, never a 500). Metadata refresh also updates
  cast because provider `details()` now includes it.
- Sources: TMDB movie `credits` / TV `aggregate_credits`
  (top 15 billed, actor + character + w185 profile image);
  AniList characters (character name/image primary, Japanese
  voice actor as the secondary line). Games/books have no cast
  section.
- Episode stills: `episode.externalStillUrl` (additive column),
  filled from TMDB `still_path` (w500) plus episode runtime on
  metadata refresh; existing episodes get stills on their next
  refresh, and the card falls back to the show backdrop until
  then. Up-next data itself (`firstUnwatchedEpisode`,
  unseen/total counts) already came from the details query.
- Anime has no per-episode descriptions/stills on AniList, so its
  card shows episode progress (next episode N of total, watched
  count, progress bar) with a "Mark episode N watched" button
  that advances progress by one episode; hidden when finished.
  TV card's Mark watched uses the existing SelectSeenDate flow.
- The old "First unwatched episode" text pointer was removed
  (the card replaces it); the upcoming-episode pointer remains.
- `cast` is excluded from list/search item queries so it only
  ships with details responses.
- Tests: cast provider mapping + storage/details round-trip +
  FK-safe migration test; suite 247/247, client build and
  eslint/tsc clean.
- Layout tweak (Daniel's screenshot): the Up next card now sits
  in the left column below where-to-watch/review, filling the
  empty space beside the right-hand tracking/details panels
  instead of spanning full width below them. Cast and Similar
  remain full-width below, in that order. On narrow screens the
  single column reads overview/buttons, Up next, then the
  panels, then Cast/Similar.
- Cast pictures link to the person's provider page in a new
  tab: `CastMember.url` (TMDB `/person/<id>`, AniList
  `/character/<id>`; AniList query now requests character id).
  Stored cast predating links (no member has a url) is
  re-fetched once on details view to backfill; a failed/empty
  backfill leaves existing cast untouched.

## Search bar: filter as you type, Enter to search online (2026-12-16)

- On media pages (movies/TV/anime/games/books), typing in the search
  bar now filters the library live via the existing server-side title
  `filter` param on the paginated items query (200 ms debounce), so it
  covers every page of the library, not just the loaded one; the item
  count and pagination reflect the filtered set. Typing does not touch
  the URL.
- Provider/online search (TMDB/AniList/RAWG/OpenLibrary) only runs on
  Enter or the Search button, which sets `?search=` (refresh/back
  restore it, as before). Enter with an empty query does nothing.
- Typing after a submitted online search switches back to library
  filtering; clearing the input or pressing Escape restores the normal
  grid and strips `?search=`. Placeholder hints at the behavior.
- `useItems` loading now means "no data yet" (keepPreviousData), so
  filtering doesn't flash the Loading state between keystrokes.

## Content rating badge on details page (2026-12-16)

- Daniel asked for the content rating (ESRB/MPAA/TV) on details
  pages, picked mockup A: boxed badge (1.5px border, bold) at
  the end of the hero facts line under the title, all types
  that have one; hidden when absent.
- Storage mirrors cast: `mediaItem.contentRating` text,
  null = never fetched (lazy-filled on details view, failure
  leaves null for retry, never 500), '' = fetched and none
  available. Migration `20261216000001_contentRating` is
  additive-only, down() no-op, FK-safe test with dependent
  rows. Excluded from list/search payloads (details-only).
- Sources: TMDB movies US certification from `release_dates`
  (appended to details; theatrical type preferred, then
  limited/premiere/digital/physical/TV); TMDB TV US rating
  from `content_ratings`; RAWG `esrb_rating` mapped to badge
  letters (E / E10+ / T / M / AO / RP, slug then name;
  search results carry it so new games settle immediately;
  missing API key throws so the rating stays unsettled until
  a key exists); AniList has only an `isAdult` flag, so adult
  anime shows "18+" and everything else no badge. Books: none.
- IGDB left empty: its age-rating enum fields are deprecated
  in favor of organization/rating_category table references
  whose shape couldn't be verified without Twitch
  credentials; RAWG covers games for installs without them.
  IGDB-sourced games settle to '' on first details view.
- Provider `details()` settles the rating ('' when none) so
  metadata refresh keeps it current; standalone
  `MetadataProvider.contentRating()` lazy-fills existing
  library items. 261/261 tests, client build/lint clean.

## Aesthetic pass (2026-12-17)

- Ambient glow on details pages: the backdrop image repeated
  behind the hero, blur-3xl + saturate, masked fade top/bottom,
  lower opacity in light theme; no backdrop, no glow. Details
  root clips horizontal overflow so the bleed can't scroll.
- Home segments are horizontal scroll rows (up to 20 items)
  instead of wrapping grids of 5.
- Skeleton loading (poster-shaped shimmer, motion-safe) on home
  segments, paginated grids, list page, details page, and the
  similar strip, replacing blank/"Loading" states.
- Poster hover lift + title/year/content-rating reveal on grid
  cards, guarded by `@media (hover: hover) and (pointer: fine)`
  in tailwind.css so touch never gets stuck hover; reduced
  motion disables the lift. Rating badge sits under the existing
  rating/top-bar overlays.
- Server: `contentRating` now included in items list/search
  payloads for the hover badge (short string); `cast` still
  excluded as bulky/details-only. Test added in getItems.test.

## External search link on details page (2026-12-18)

- Magnifying-glass button beside the title (mockup A) opens a
  title search in a new tab: games → IGDB, movies/TV → IMDb
  (title + year), anime → AniList, books → Goodreads.
  Client-only (`Details.tsx`, inline SVG icon).

## Trakt import credentials (2026-12-18)

- Bundled upstream Trakt client id/secret removed: Trakt returns
  HTTP 403 for them, which left the import page stuck on
  "Uninitialized" forever (device-token request failed silently).
- `TRAKT_CLIENT_ID` env var wired through (secret optional/legacy:
  Trakt stopped issuing client secrets for new apps in Oct 2026,
  PKCE era; sent only if set). OAuth device code/token requests go
  to `auth.trakt.tv`, data calls stay on `api.trakt.tv`. Env vars
  wired through
  Config -> Configuration/GlobalConfiguration like RAWG/IGDB. No
  bundled fallback. TraktTvExport reads GlobalConfiguration (explicit
  credentials injectable for tests) and throws
  TraktNotConfiguredError before any request when unset.
- Device-token endpoint catches auth errors: 400 + RequestError body
  when not configured, 502 with the Trakt HTTP status otherwise;
  import state becomes `error` with the message, and retry from the
  error state is allowed. Client page displays the error (from SSE
  state or the device-code query) with a Start over button.
- Only Trakt API usage in the codebase is the import (export/
  trakttv.ts); traktId fields elsewhere are just external ids.

## Release v0.3.0 (2026-12-18)

- First release of this fork. The Trakt import fix above (Daniel
  confirmed working on his deployment) is included in v0.3.0 rather
  than a separate patch release, since no earlier fork release was
  published. CHANGELOG and release notes cover everything in one
  v0.3.0 entry.

## Remaining

- [ ] Docker image publishing via GitHub Actions (build is slow: libvips
      compiles from source; let Actions do it and publish to GHCR so the
      server only pulls). Then Watchtower keeps it updated.
- [ ] YamTrack CSV importer (convert export, load via REST API) so existing
      history can move over.
- [ ] Further dependency bumps: client deps, sharp, express 5 evaluation,
      Node base image in Dockerfile (currently node:20-alpine3.20).
- [ ] Trakt import now needs the user's own Trakt API app credentials
      (bundled upstream ones revoked); if Trakt's API paywall blocks
      free apps too, consider a Trakt export-zip importer.
- [ ] Decide on the bundled TMDB key long-term (keep as fallback vs.
      require own key).
