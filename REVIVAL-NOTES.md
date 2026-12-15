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

## Remaining

- [ ] Docker image publishing via GitHub Actions (build is slow: libvips
      compiles from source; let Actions do it and publish to GHCR so the
      server only pulls). Then Watchtower keeps it updated.
- [ ] YamTrack CSV importer (convert export, load via REST API) so existing
      history can move over.
- [ ] Further dependency bumps: client deps, sharp, express 5 evaluation,
      Node base image in Dockerfile (currently node:20-alpine3.20).
- [ ] Trakt import is broken upstream because Trakt paywalled its API;
      consider a Trakt export-zip importer if wanted.
- [ ] Decide on the bundled TMDB key long-term (keep as fallback vs.
      require own key).
