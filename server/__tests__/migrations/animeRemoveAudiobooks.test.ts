import { Config } from 'src/config';
import { Database } from 'src/dbconfig';
import { up } from 'src/migrations/20261215000001_animeRemoveAudiobooks';
import { clearDatabase, runMigrations } from '../__utils__/utils';

describe('20261215000001_animeRemoveAudiobooks', () => {
  beforeAll(async () => {
    await runMigrations();
  });

  afterAll(async () => {
    await clearDatabase();
  });

  test('runs cleanly on a database without audiobooks', async () => {
    expect(await Database.knex.schema.hasColumn('mediaItem', 'anilistId')).toBe(
      true
    );
    expect(
      await Database.knex.schema.hasColumn('mediaItem', 'numberOfEpisodes')
    ).toBe(true);
    // audible columns are deliberately kept (dropping them rebuilds
    // mediaItem on SQLite and fails under FK enforcement); see the
    // migration's header comment
    expect(await Database.knex.schema.hasColumn('mediaItem', 'audibleId')).toBe(
      true
    );
    expect(
      await Database.knex.schema.hasColumn('mediaItem', 'audibleCountryCode')
    ).toBe(true);
  });

  test('deletes audiobook items and their dependent rows', async () => {
    // Roll back until this migration itself is pending (newer
    // migrations may have been added after it)
    const migrationName = `20261215000001_animeRemoveAudiobooks.${Config.MIGRATIONS_EXTENSION}`;
    while (
      await Database.knex('knex_migrations')
        .where({ name: migrationName })
        .first()
    ) {
      await Database.knex.migrate.down({
        directory: Config.MIGRATIONS_DIRECTORY,
      });
    }

    expect(await Database.knex.schema.hasColumn('mediaItem', 'audibleId')).toBe(
      true
    );

    await Database.knex('user').insert({
      id: 1,
      name: 'admin',
      admin: true,
      password: 'password',
      publicReviews: false,
    });

    const [audiobookId] = await Database.knex('mediaItem').insert({
      title: 'Some Audiobook',
      mediaType: 'audiobook',
      source: 'audible',
      audibleId: 'B012345678',
      audibleCountryCode: 'us',
    });
    const [movieId] = await Database.knex('mediaItem').insert({
      title: 'Some Movie',
      mediaType: 'movie',
      source: 'tmdb',
      tmdbId: 42,
    });
    const [tvId] = await Database.knex('mediaItem').insert({
      title: 'Some Show',
      mediaType: 'tv',
      source: 'tmdb',
      tmdbId: 43,
    });

    await Database.knex('seen').insert({
      mediaItemId: audiobookId,
      userId: 1,
      date: Date.now(),
    });
    await Database.knex('userRating').insert({
      mediaItemId: audiobookId,
      userId: 1,
      rating: 8,
    });
    await Database.knex('progress').insert({
      mediaItemId: audiobookId,
      userId: 1,
      progress: 0.5,
      date: Date.now(),
    });
    const [listId] = await Database.knex('list').insert({
      name: 'test list',
      userId: 1,
      privacy: 'private',
      sortBy: 'title',
      sortOrder: 'asc',
      isWatchlist: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await Database.knex('listItem').insert({
      listId,
      mediaItemId: audiobookId,
      addedAt: Date.now(),
    });
    await Database.knex('notificationsHistory').insert({
      mediaItemId: audiobookId,
      sendDate: Date.now(),
    });

    // Dependent rows on SURVIVING items, as in production. The
    // original version of this migration dropped the audible
    // columns, which rebuilds mediaItem on SQLite and failed with
    // "DROP TABLE mediaItem - FOREIGN KEY constraint failed"
    // whenever rows like these existed.
    await Database.knex('seen').insert({
      mediaItemId: movieId,
      userId: 1,
      date: Date.now(),
    });
    await Database.knex('listItem').insert({
      listId,
      mediaItemId: movieId,
      addedAt: Date.now(),
    });
    const [seasonId] = await Database.knex('season').insert({
      tvShowId: tvId,
      seasonNumber: 1,
      title: 'Season 1',
      numberOfEpisodes: 2,
      isSpecialSeason: false,
    });
    await Database.knex('episode').insert({
      tvShowId: tvId,
      seasonId,
      seasonNumber: 1,
      episodeNumber: 1,
      title: 'Episode 1',
      seasonAndEpisodeNumber: 1001,
      isSpecialEpisode: false,
    });

    await Database.knex.migrate.up({
      name: `20261215000001_animeRemoveAudiobooks.${Config.MIGRATIONS_EXTENSION}`,
      directory: Config.MIGRATIONS_DIRECTORY,
    });

    expect(
      await Database.knex('mediaItem').where({ id: audiobookId })
    ).toHaveLength(0);
    expect(
      await Database.knex('mediaItem').where({ id: movieId })
    ).toHaveLength(1);
    expect(await Database.knex('mediaItem').where({ id: tvId })).toHaveLength(
      1
    );
    for (const table of [
      'seen',
      'userRating',
      'progress',
      'listItem',
      'notificationsHistory',
    ]) {
      expect(
        await Database.knex(table).where({ mediaItemId: audiobookId })
      ).toHaveLength(0);
    }
    // surviving items keep their dependent rows
    expect(
      await Database.knex('seen').where({ mediaItemId: movieId })
    ).toHaveLength(1);
    expect(
      await Database.knex('listItem').where({ mediaItemId: movieId })
    ).toHaveLength(1);
    expect(await Database.knex('season').where({ tvShowId: tvId })).toHaveLength(
      1
    );
    expect(
      await Database.knex('episode').where({ tvShowId: tvId })
    ).toHaveLength(1);
    expect(await Database.knex.schema.hasColumn('mediaItem', 'anilistId')).toBe(
      true
    );
    // audible columns remain but hold no data
    expect(
      await Database.knex('mediaItem').whereNotNull('audibleId')
    ).toHaveLength(0);
    expect(
      await Database.knex('mediaItem').whereNotNull('audibleCountryCode')
    ).toHaveLength(0);
  });

  test('is idempotent and resumable from a partial state', async () => {
    // Re-running up() on an already-migrated database is a no-op
    await up(Database.knex);
    await up(Database.knex);

    // Simulate a partial state: a leftover audiobook row appears
    // after the new columns already exist; up() still cleans it up
    const [audiobookId] = await Database.knex('mediaItem').insert({
      title: 'Leftover Audiobook',
      mediaType: 'audiobook',
      source: 'audible',
      audibleId: 'B087654321',
    });
    await Database.knex('seen').insert({
      mediaItemId: audiobookId,
      userId: 1,
      date: Date.now(),
    });

    await up(Database.knex);

    expect(
      await Database.knex('mediaItem').where({ id: audiobookId })
    ).toHaveLength(0);
    expect(
      await Database.knex('seen').where({ mediaItemId: audiobookId })
    ).toHaveLength(0);
    expect(await Database.knex.schema.hasColumn('mediaItem', 'anilistId')).toBe(
      true
    );
  });
});
