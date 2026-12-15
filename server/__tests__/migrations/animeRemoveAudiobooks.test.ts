import { Config } from 'src/config';
import { Database } from 'src/dbconfig';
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
    expect(await Database.knex.schema.hasColumn('mediaItem', 'audibleId')).toBe(
      false
    );
    expect(
      await Database.knex.schema.hasColumn('mediaItem', 'audibleCountryCode')
    ).toBe(false);
  });

  test('deletes audiobook items and their dependent rows', async () => {
    await Database.knex.migrate.down({
      directory: Config.MIGRATIONS_DIRECTORY,
    });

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
    });
    const [movieId] = await Database.knex('mediaItem').insert({
      title: 'Some Movie',
      mediaType: 'movie',
      source: 'tmdb',
      tmdbId: 42,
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
    expect(await Database.knex.schema.hasColumn('mediaItem', 'audibleId')).toBe(
      false
    );
    expect(await Database.knex.schema.hasColumn('mediaItem', 'anilistId')).toBe(
      true
    );
  });
});
