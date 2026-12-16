import axios from 'axios';
import { clearDatabase, runMigrations } from '__tests__/__utils__/utils';
import { Database } from 'src/dbconfig';
import { MediaItemBase } from 'src/entity/mediaItem';
import { AniList } from 'src/metadata/provider/anilist';
import { esrbBadge, RAWG } from 'src/metadata/provider/rawg';
import {
  movieCertification,
  TMDbMovie,
  TMDbTv,
  tvContentRating,
} from 'src/metadata/provider/tmdb';
import { mediaItemRepository } from 'src/repository/mediaItem';
import { GlobalConfiguration } from 'src/repository/globalSettings';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

const item = (partial: Partial<MediaItemBase>): MediaItemBase => ({
  title: 'Test',
  source: 'test',
  mediaType: 'movie',
  ...partial,
});

describe('content rating mapping', () => {
  test('movieCertification prefers US theatrical over other types/countries', () => {
    expect(
      movieCertification({
        id: 1,
        results: [
          {
            iso_3166_1: 'GB',
            release_dates: [
              { certification: '15', release_date: '', type: 3 },
            ],
          },
          {
            iso_3166_1: 'US',
            release_dates: [
              { certification: 'R', release_date: '', type: 4 },
              { certification: '', release_date: '', type: 3 },
              { certification: 'PG-13', release_date: '', type: 3 },
            ],
          },
        ],
      })
    ).toBe('PG-13');
  });

  test('movieCertification falls back to any US certification', () => {
    expect(
      movieCertification({
        id: 1,
        results: [
          {
            iso_3166_1: 'US',
            release_dates: [
              { certification: 'NR', release_date: '', type: 6 },
            ],
          },
        ],
      })
    ).toBe('NR');
    expect(movieCertification({ id: 1, results: [] })).toBe('');
    expect(movieCertification(undefined)).toBe('');
  });

  test('tvContentRating picks the US rating', () => {
    expect(
      tvContentRating({
        id: 1,
        results: [
          { iso_3166_1: 'CA', rating: '18+' },
          { iso_3166_1: 'US', rating: 'TV-MA' },
        ],
      })
    ).toBe('TV-MA');
    expect(
      tvContentRating({
        id: 1,
        results: [{ iso_3166_1: 'US', rating: '' }],
      })
    ).toBe('');
    expect(tvContentRating(undefined)).toBe('');
  });

  test('esrbBadge maps RAWG slugs and names to badge text', () => {
    const cases: [string, string, string][] = [
      ['everyone', 'Everyone', 'E'],
      ['everyone-10-plus', 'Everyone 10+', 'E10+'],
      ['teen', 'Teen', 'T'],
      ['mature', 'Mature', 'M'],
      ['adults-only', 'Adults Only', 'AO'],
      ['rating-pending', 'Rating Pending', 'RP'],
    ];
    for (const [slug, name, badge] of cases) {
      expect(esrbBadge({ id: 1, slug, name })).toBe(badge);
    }
    // name fallback when slug is unrecognized
    expect(esrbBadge({ id: 1, slug: 'mature-17-plus', name: 'Mature' })).toBe(
      'M'
    );
    expect(esrbBadge(null)).toBe('');
    expect(esrbBadge(undefined)).toBe('');
    expect(esrbBadge({ id: 1, slug: 'unknown', name: 'Unknown' })).toBe('');
  });
});

describe('content rating providers', () => {
  beforeAll(async () => {
    await runMigrations();
    GlobalConfiguration.update({ rawgApiKey: 'test-key' });
  });
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('TMDbMovie contentRating hits release_dates endpoint', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        id: 1,
        results: [
          {
            iso_3166_1: 'US',
            release_dates: [
              { certification: 'R', release_date: '', type: 3 },
            ],
          },
        ],
      },
      status: 200,
    });

    const res = await new TMDbMovie().contentRating(
      item({ source: 'tmdb', tmdbId: 1 })
    );

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.themoviedb.org/3/movie/1/release_dates',
      expect.anything()
    );
    expect(res).toBe('R');
  });

  test('TMDbTv contentRating hits content_ratings endpoint', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        id: 1,
        results: [{ iso_3166_1: 'US', rating: 'TV-14' }],
      },
      status: 200,
    });

    const res = await new TMDbTv().contentRating(
      item({ mediaType: 'tv', source: 'tmdb', tmdbId: 1 })
    );

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.themoviedb.org/3/tv/1/content_ratings',
      expect.anything()
    );
    expect(res).toBe('TV-14');
  });

  test('TMDB details includes content rating from appended payload', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        id: 1,
        title: 'Movie',
        release_dates: {
          id: 1,
          results: [
            {
              iso_3166_1: 'US',
              release_dates: [
                { certification: 'PG', release_date: '', type: 3 },
              ],
            },
          ],
        },
      },
      status: 200,
    });

    const res = await new TMDbMovie().details({ tmdbId: 1 });
    expect(res.contentRating).toBe('PG');
  });

  test('RAWG contentRating maps esrb_rating; search mapping includes it', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        id: 58175,
        name: 'God of War',
        esrb_rating: { id: 4, name: 'Mature', slug: 'mature' },
      },
      status: 200,
    });

    const res = await new RAWG().contentRating(
      item({ mediaType: 'video_game', source: 'RAWG', rawgId: 58175 })
    );
    expect(res).toBe('M');

    mockedAxios.get.mockResolvedValue({
      data: {
        results: [
          {
            id: 58175,
            name: 'God of War',
            esrb_rating: { id: 4, name: 'Mature', slug: 'mature' },
          },
          { id: 2, name: 'Unrated Game', esrb_rating: null },
        ],
      },
      status: 200,
    });

    const search = await new RAWG().search('God of War');
    expect(search[0].contentRating).toBe('M');
    // RAWG sent esrb_rating: null, so it settles as fetched-none
    expect(search[1].contentRating).toBe('');
  });

  test('AniList contentRating is 18+ only for adult titles', async () => {
    mockedAxios.post.mockResolvedValue({
      data: { data: { Media: { isAdult: true } } },
      status: 200,
    });
    expect(
      await new AniList().contentRating(
        item({ mediaType: 'anime', source: 'anilist', anilistId: 1 })
      )
    ).toBe('18+');

    mockedAxios.post.mockResolvedValue({
      data: { data: { Media: { isAdult: false } } },
      status: 200,
    });
    expect(
      await new AniList().contentRating(
        item({ mediaType: 'anime', source: 'anilist', anilistId: 1 })
      )
    ).toBe('');
  });

  test('providers without external id return empty without a request', async () => {
    expect(await new TMDbMovie().contentRating(item({}))).toBe('');
    expect(
      await new TMDbTv().contentRating(item({ mediaType: 'tv' }))
    ).toBe('');
    expect(
      await new RAWG().contentRating(item({ mediaType: 'video_game' }))
    ).toBe('');
    expect(
      await new AniList().contentRating(item({ mediaType: 'anime' }))
    ).toBe('');
    expect(mockedAxios.get).not.toHaveBeenCalled();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});

describe('content rating storage and details', () => {
  afterAll(async () => {
    GlobalConfiguration.update({ rawgApiKey: undefined });
    await clearDatabase();
  });

  beforeAll(async () => {
    await Database.knex('user').insert({
      id: 1,
      name: 'admin',
      admin: true,
      password: 'password',
      publicReviews: false,
    });
    const [listId] = await Database.knex('list').insert({
      name: 'watchlist',
      userId: 1,
      privacy: 'private',
      sortBy: 'title',
      sortOrder: 'asc',
      isWatchlist: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    expect(listId).toBeTruthy();
  });

  test('contentRating round-trips through updateContentRating and details', async () => {
    const [movieId] = await Database.knex('mediaItem').insert({
      title: 'Some Movie',
      mediaType: 'movie',
      source: 'tmdb',
      tmdbId: 42,
    });

    // null = never fetched (lazy-fetch trigger in the controller)
    const before = await mediaItemRepository.findOne({ id: movieId });
    expect(before.contentRating).toBeNull();

    await mediaItemRepository.updateContentRating(movieId, 'PG-13');

    const after = await mediaItemRepository.findOne({ id: movieId });
    expect(after.contentRating).toBe('PG-13');

    const details = await mediaItemRepository.details({
      mediaItemId: movieId,
      userId: 1,
    });
    expect(details.contentRating).toBe('PG-13');
  });

  test("fetched-empty contentRating stays '' so it is not re-fetched", async () => {
    const [movieId] = await Database.knex('mediaItem').insert({
      title: 'Unrated Movie',
      mediaType: 'movie',
      source: 'tmdb',
      tmdbId: 43,
    });

    await mediaItemRepository.updateContentRating(movieId, '');

    const res = await mediaItemRepository.findOne({ id: movieId });
    expect(res.contentRating).toBe('');
  });
});
