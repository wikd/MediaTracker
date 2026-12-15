import axios from 'axios';
import { clearDatabase, runMigrations } from '__tests__/__utils__/utils';
import { MediaItemBase } from 'src/entity/mediaItem';
import { AniList } from 'src/metadata/provider/anilist';
import { IGDB } from 'src/metadata/provider/igdb';
import { OpenLibrary } from 'src/metadata/provider/openlibrary';
import { RAWG } from 'src/metadata/provider/rawg';
import { TMDbMovie, TMDbTv } from 'src/metadata/provider/tmdb';
import { GlobalConfiguration } from 'src/repository/globalSettings';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

const item = (partial: Partial<MediaItemBase>): MediaItemBase => ({
  title: 'Test',
  source: 'test',
  mediaType: 'movie',
  ...partial,
});

describe('similar', () => {
  beforeAll(async () => {
    await runMigrations();
    GlobalConfiguration.update({
      rawgApiKey: 'test-key',
      igdbClientId: 'test-client-id',
      igdbClientSecret: 'test-client-secret',
    });
  });
  afterAll(async () => {
    GlobalConfiguration.update({
      rawgApiKey: undefined,
      igdbClientId: undefined,
      igdbClientSecret: undefined,
    });
    await clearDatabase();
  });
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('TMDbMovie similar maps results and needs details', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        results: [
          {
            id: 2,
            title: 'Similar Movie',
            original_title: 'Similar Movie',
            release_date: '2001-01-01',
            poster_path: '/poster.jpg',
            backdrop_path: '/backdrop.jpg',
            overview: 'Overview',
            vote_average: 7.5,
          },
        ],
      },
      status: 200,
    });

    const res = await new TMDbMovie().similar(
      item({ mediaType: 'movie', source: 'tmdb', tmdbId: 1 })
    );

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.themoviedb.org/3/movie/1/similar',
      expect.objectContaining({
        params: expect.objectContaining({}),
      })
    );
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      tmdbId: 2,
      title: 'Similar Movie',
      mediaType: 'movie',
      needsDetails: true,
    });
  });

  test('TMDbTv similar maps results', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        results: [
          {
            id: 3,
            name: 'Similar Show',
            original_name: 'Similar Show',
            first_air_date: '2002-02-02',
            poster_path: '/poster.jpg',
            overview: 'Overview',
            vote_average: 8,
          },
        ],
      },
      status: 200,
    });

    const res = await new TMDbTv().similar(
      item({ mediaType: 'tv', source: 'tmdb', tmdbId: 1 })
    );

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.themoviedb.org/3/tv/1/similar',
      expect.anything()
    );
    expect(res[0]).toMatchObject({
      tmdbId: 3,
      title: 'Similar Show',
      mediaType: 'tv',
      needsDetails: true,
    });
  });

  test('TMDB similar without tmdbId returns empty without a request', async () => {
    const res = await new TMDbMovie().similar(item({ mediaType: 'movie' }));
    expect(res).toStrictEqual([]);
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  test('AniList similar maps recommendations, filters self and manga', async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        data: {
          Media: {
            recommendations: {
              nodes: [
                {
                  mediaRecommendation: {
                    id: 2,
                    type: 'ANIME',
                    title: { english: 'Similar Anime', romaji: 'Similar' },
                    coverImage: { extraLarge: 'https://example.com/p.jpg' },
                    startDate: { year: 2003, month: 3, day: 3 },
                    genres: ['Action'],
                    episodes: 12,
                    siteUrl: 'https://anilist.co/anime/2',
                  },
                },
                {
                  mediaRecommendation: {
                    id: 1,
                    type: 'ANIME',
                    title: { english: 'Itself' },
                  },
                },
                {
                  mediaRecommendation: {
                    id: 4,
                    type: 'MANGA',
                    title: { english: 'A Manga' },
                  },
                },
                { mediaRecommendation: null },
              ],
            },
          },
        },
      },
      status: 200,
    });

    const res = await new AniList().similar(
      item({ mediaType: 'anime', source: 'anilist', anilistId: 1 })
    );

    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://graphql.anilist.co',
      expect.objectContaining({ variables: { id: 1 } })
    );
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      anilistId: 2,
      title: 'Similar Anime',
      mediaType: 'anime',
      needsDetails: true,
    });
  });

  test('RAWG similar maps suggested games', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        results: [
          {
            id: 2,
            slug: 'similar-game',
            name: 'Similar Game',
            released: '2004-04-04',
            background_image: 'https://example.com/g.jpg',
            genres: [{ id: 1, name: 'Action', slug: 'action' }],
            platforms: [{ platform: { id: 1, name: 'PC', slug: 'pc' } }],
          },
          { id: 1, slug: 'itself', name: 'Itself' },
        ],
      },
      status: 200,
    });

    const res = await new RAWG().similar(
      item({ mediaType: 'video_game', source: 'RAWG', rawgId: 1 })
    );

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.rawg.io/api/games/1/suggested',
      { params: { key: 'test-key', page_size: 20 } }
    );
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      rawgId: 2,
      title: 'Similar Game',
      mediaType: 'video_game',
      needsDetails: true,
    });
  });

  test('RAWG similar without api key returns empty without a request', async () => {
    GlobalConfiguration.update({ rawgApiKey: undefined });
    const res = await new RAWG().similar(
      item({ mediaType: 'video_game', source: 'RAWG', rawgId: 1 })
    );
    expect(res).toStrictEqual([]);
    expect(mockedAxios.get).not.toHaveBeenCalled();
    GlobalConfiguration.update({ rawgApiKey: 'test-key' });
  });

  test('IGDB similar follows similar_games and keeps ordering', async () => {
    mockedAxios.post.mockImplementation(async (url: string, body?: string) => {
      if (url.includes('id.twitch.tv')) {
        return {
          data: { access_token: 'token', expires_in: 3600 },
          status: 200,
        };
      }
      if (body?.includes('similar_games')) {
        return { data: [{ id: 1, similar_games: [3, 2] }], status: 200 };
      }
      return {
        data: [
          { id: 2, name: 'Second', first_release_date: 1000000000 },
          { id: 3, name: 'First', first_release_date: 1000000000 },
        ],
        status: 200,
      };
    });

    const res = await new IGDB().similar(
      item({ mediaType: 'video_game', source: 'IGDB', igdbId: 1 })
    );

    expect(res.map((game) => game.igdbId)).toStrictEqual([3, 2]);
    expect(res[0]).toMatchObject({ title: 'First', mediaType: 'video_game' });
  });

  test('IGDB similar without credentials returns empty', async () => {
    GlobalConfiguration.update({
      igdbClientId: undefined,
      igdbClientSecret: undefined,
    });
    const res = await new IGDB().similar(
      item({ mediaType: 'video_game', source: 'IGDB', igdbId: 1 })
    );
    expect(res).toStrictEqual([]);
    expect(mockedAxios.post).not.toHaveBeenCalled();
    GlobalConfiguration.update({
      igdbClientId: 'test-client-id',
      igdbClientSecret: 'test-client-secret',
    });
  });

  test('OpenLibrary similar searches by first subject, excludes self', async () => {
    mockedAxios.get.mockImplementation(async (url: string) => {
      if (url.includes('/works/OL1W.json')) {
        return { data: { subjects: ['Science fiction'] }, status: 200 };
      }
      return {
        data: {
          docs: [
            {
              key: '/works/OL1W',
              title: 'Itself',
              first_publish_year: 2000,
            },
            {
              key: '/works/OL2W',
              title: 'Similar Book',
              first_publish_year: 2005,
              cover_i: 123,
              author_name: ['An Author'],
            },
          ],
        },
        status: 200,
      };
    });

    const res = await new OpenLibrary().similar(
      item({
        mediaType: 'book',
        source: 'openlibrary',
        openlibraryId: '/works/OL1W',
      })
    );

    expect(mockedAxios.get).toHaveBeenLastCalledWith(
      'http://openlibrary.org/search.json',
      expect.objectContaining({
        params: expect.objectContaining({ q: 'subject:"Science fiction"' }),
      })
    );
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      openlibraryId: '/works/OL2W',
      title: 'Similar Book',
      mediaType: 'book',
    });
  });

  test('OpenLibrary similar without subjects returns empty', async () => {
    mockedAxios.get.mockResolvedValue({ data: {}, status: 200 });
    const res = await new OpenLibrary().similar(
      item({
        mediaType: 'book',
        source: 'openlibrary',
        openlibraryId: '/works/OL1W',
      })
    );
    expect(res).toStrictEqual([]);
  });
});
