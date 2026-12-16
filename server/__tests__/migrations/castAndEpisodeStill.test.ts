import { Database } from 'src/dbconfig';
import { up } from 'src/migrations/20261216000000_castAndEpisodeStill';
import { clearDatabase, runMigrations } from '../__utils__/utils';

describe('20261216000000_castAndEpisodeStill', () => {
  beforeAll(async () => {
    await runMigrations();
  });

  afterAll(async () => {
    await clearDatabase();
  });

  test('adds cast and externalStillUrl columns', async () => {
    expect(await Database.knex.schema.hasColumn('mediaItem', 'cast')).toBe(
      true
    );
    expect(
      await Database.knex.schema.hasColumn('episode', 'externalStillUrl')
    ).toBe(true);
  });

  test('is idempotent with dependent rows present (FK enforcement on)', async () => {
    await Database.knex('user').insert({
      id: 1,
      name: 'admin',
      admin: true,
      password: 'password',
      publicReviews: false,
    });
    const [tvId] = await Database.knex('mediaItem').insert({
      title: 'Some Show',
      mediaType: 'tv',
      source: 'tmdb',
      tmdbId: 42,
    });
    const [seasonId] = await Database.knex('season').insert({
      tvShowId: tvId,
      seasonNumber: 1,
      title: 'Season 1',
      numberOfEpisodes: 1,
      isSpecialSeason: false,
    });
    const [episodeId] = await Database.knex('episode').insert({
      tvShowId: tvId,
      seasonId,
      seasonNumber: 1,
      episodeNumber: 1,
      title: 'Episode 1',
      seasonAndEpisodeNumber: 1001,
      isSpecialEpisode: false,
    });
    await Database.knex('seen').insert({
      mediaItemId: tvId,
      episodeId,
      userId: 1,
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
      mediaItemId: tvId,
      addedAt: Date.now(),
    });

    // Additive-only migration: re-running with production-like
    // dependent rows must not rebuild/drop any table
    await up(Database.knex);
    await up(Database.knex);

    expect(await Database.knex('mediaItem').where({ id: tvId })).toHaveLength(
      1
    );
    expect(await Database.knex('episode').where({ id: episodeId })).toHaveLength(
      1
    );
    expect(await Database.knex('seen').where({ mediaItemId: tvId })).toHaveLength(
      1
    );
    expect(
      await Database.knex.raw('PRAGMA foreign_key_check')
    ).toHaveLength(0);
  });
});
