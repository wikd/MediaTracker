# MediaTracker

[![GitHub license](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/wikd/MediaTracker/blob/main/LICENSE.md)
[![Docker image](https://img.shields.io/badge/ghcr.io-wikd%2Fmediatracker-blue)](https://github.com/wikd/MediaTracker/pkgs/container/mediatracker)

Self-hosted platform for tracking **movies, TV shows, anime, video games
and books** in a single lightweight container (SQLite by default, no
worker queue, no Redis).

This is a maintained fork of
[bonukai/MediaTracker](https://github.com/bonukai/MediaTracker), revived
in December 2025 after upstream went quiet at v0.2.11. The original was
highly inspired by [flox](https://github.com/devfake/flox). All credit
for the foundation goes to bonukai; this fork fixes bugs, swaps
audiobooks for anime, adds a RAWG games provider, and reworks the UI.
See [CHANGELOG.md](CHANGELOG.md) and [REVIVAL-NOTES.md](REVIVAL-NOTES.md)
for details.

> **Note:** audiobook tracking was removed in this fork (replaced by
> anime). Upgrading an existing upstream database deletes audiobook
> items and their history — back up first if that matters to you.

## Features

- Track movies, TV shows (per-episode), anime (episode progress),
  games and books: watchlist, seen/read/played history, ratings,
  reviews, custom lists
- Details pages with backdrop hero and ambient glow, up-next episode
  card (still, description, mark watched), cast strip with links to
  provider person pages, content rating badge (MPAA / TV / ESRB /
  18+), where-to-watch, and a similar-titles strip
- External search button beside the title (IGDB for games, IMDb for
  movies/TV, AniList for anime, Goodreads for books)
- Search bar filters your library as you type; press Enter to search
  online providers
- Home page with upcoming / next-episode / recently-released scroll
  rows and a statistics summary
- Calendar, statistics, multiple users, REST API
- Notifications via gotify, ntfy, Pushbullet, Discord, Pushover and
  Pushsafer
- Import from [Trakt](https://trakt.tv) (bring your own free Trakt API
  app credentials, see below) and [Goodreads](https://www.goodreads.com)
- Clean neutral dark theme (light theme also available), skeleton
  loading states, poster hover reveal on desktop
- Plex webhook and Jellyfin/Kodi plugin integrations inherited from
  upstream

## Metadata providers

| Provider                                | Media type     | API key                                              |
| --------------------------------------- | -------------- | ---------------------------------------------------- |
| [TMDB](https://www.themoviedb.org/)     | movie, tv show | Bundled fallback key; set `TMDB_API_KEY` to use your own |
| [AniList](https://anilist.co/)          | anime          | None needed                                          |
| [RAWG](https://rawg.io/)                | video game     | Free key from [rawg.io/apidocs](https://rawg.io/apidocs) (email signup) |
| [IGDB](https://www.igdb.com/)           | video game     | Twitch developer app (`IGDB_CLIENT_ID`/`IGDB_CLIENT_SECRET`) |
| [Open Library](https://openlibrary.org/) | books         | None needed                                          |

For games: if only `RAWG_API_KEY` is set, RAWG is used for search; if
IGDB credentials are configured, IGDB is the default. Items already
tracked from one provider keep refreshing from that provider.

## Installation

### Docker Compose (recommended)

```yaml
services:
  mediatracker:
    image: ghcr.io/wikd/mediatracker:latest
    container_name: mediatracker
    restart: unless-stopped
    ports:
      - 7481:7481
    volumes:
      - ./data:/storage
      - ./assets:/assets
      - ./logs:/logs
    environment:
      TZ: Europe/London
      SERVER_LANG: en
      TMDB_LANG: en
      # Optional, recommended for games:
      # RAWG_API_KEY: your-rawg-key
      # Optional overrides:
      # TMDB_API_KEY: your-tmdb-key
      # IGDB_CLIENT_ID: your-igdb-client-id
      # IGDB_CLIENT_SECRET: your-igdb-client-secret
      # Optional, only for Trakt import (free app:
      # https://trakt.tv/oauth/applications — new apps get a
      # client id only, no secret):
      # TRAKT_CLIENT_ID: your-trakt-client-id
      # TRAKT_CLIENT_SECRET: your-trakt-client-secret  # legacy apps only
```

Then open http://localhost:7481 and create an account.

### Docker

```bash
docker run -d \
    --name mediatracker \
    -p 7481:7481 \
    -v /path/to/data:/storage \
    -v /path/to/assets:/assets \
    -v /path/to/logs:/logs \
    -e TZ=Europe/London \
    ghcr.io/wikd/mediatracker:latest
```

### Building from source

```bash
git clone https://github.com/wikd/MediaTracker.git
cd MediaTracker
npm install
npm run build
npm run start
```

Or build the Docker image yourself:

```bash
docker build --tag mediatracker:latest .
docker run -p 7481:7481 mediatracker
```

## Parameters

| Parameter   | Function                |
| ----------- | ----------------------- |
| `-p 7481`   | Port for the web UI/API |
| `-v /storage` | Directory with database |
| `-v /assets`  | Posters/backdrops directory |
| `-v /logs`    | Logs directory          |

## Environment variables

| Name                 | Description                                                                 |
| -------------------- | --------------------------------------------------------------------------- |
| `TZ`                 | Timezone, e.g. `Europe/London` ([full list](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)) |
| `SERVER_LANG`        | UI/server language, one of: `da`, `de`, `en`, `es`, `fr`, `ko`, `pt`        |
| `TMDB_LANG`          | Language for TMDB metadata (ISO 639-1 code, e.g. `en`)                      |
| `TMDB_API_KEY`       | Optional. Your own TMDB API key; a bundled fallback is used if unset        |
| `RAWG_API_KEY`       | RAWG API key for game lookup (free, email signup at rawg.io/apidocs)        |
| `IGDB_CLIENT_ID`     | Optional IGDB/Twitch client id for game lookup                              |
| `IGDB_CLIENT_SECRET` | Optional IGDB/Twitch client secret                                          |
| `TRAKT_CLIENT_ID`    | Optional. Your own Trakt API app client id, required for Trakt import (free app at [trakt.tv/oauth/applications](https://trakt.tv/oauth/applications)) |
| `TRAKT_CLIENT_SECRET` | Optional, legacy only. New Trakt apps are issued a client id only (no secret); set this only if your older app has one |
| `DATABASE_CLIENT`    | `better-sqlite3` (default) or `pg`                                          |
| `DATABASE_PATH`      | SQLite database path                                                        |
| `DATABASE_URL`       | Postgres connection string                                                  |
| `DATABASE_HOST` / `DATABASE_PORT` / `DATABASE_USER` / `DATABASE_PASSWORD` / `DATABASE_DATABASE` | Postgres connection settings |
| `PUID` / `PGID`      | User/group id the container runs as                                         |
| `ASSETS_PATH`        | Posters/backdrops directory (defaults under `$HOME/.mediatracker`)          |
| `LOGS_PATH`          | Logs directory (defaults under `$HOME/.mediatracker`)                       |
| `HOSTNAME` / `PORT`  | Address/port the server listens on                                          |

## License

MIT, same as upstream. See [LICENSE.md](LICENSE.md).
