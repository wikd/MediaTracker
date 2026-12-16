import axios from 'axios';
import { clearDatabase, runMigrations } from '__tests__/__utils__/utils';
import { Database } from 'src/dbconfig';
import { MediaItemBase } from 'src/entity/mediaItem';
import { AniList } from 'src/metadata/provider/anilist';
import { TMDbMovie, TMDbTv } from 'src/metadata/provider/tmdb';
import { mediaItemRepository } from 'src/repository/mediaItem';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

const item = (partial: Partial<MediaItemBase>): MediaItemBase => ({
  title: 'Test',
  source: 'test',
  mediaType: 'movie',
  ...partial,
});

describe('cast providers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('TMDbMovie cast maps credits in billing order, capped at 15', async () => {
    const cast = Array.from({ length: 20 }, (_, index) => ({
      id: index,
      name: `Actor ${index}`,
      character: `Character ${index}`,
      // reverse billing order to prove sorting by `order`
      order: 19 - index,
      profile_path: index === 19 ? '/actor19.jpg' : null,
    }));

    mockedAxios.get.mockResolvedValue({
      data: { id: 1, cast: cast },
      status: 200,
    });

    const res = await new TMDbMovie().cast(
      item({ mediaType: 'movie', source: 'tmdb', tmdbId: 1 })
    );

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.themoviedb.org/3/movie/1/credits',
      expect.anything()
    );
    expect(res).toHaveLength(15);
    expect(res[0]).toStrictEqual({
      name: 'Actor 19',
      character: 'Character 19',
      imageUrl: 'https://image.tmdb.org/t/p/w185/actor19.jpg',
      url: 'https://www.themoviedb.org/person/19',
    });
    expect(res[1].imageUrl).toBeNull();
  });

  test('TMDbTv cast uses aggregate_credits roles', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        id: 1,
        cast: [
          {
            id: 10,
            name: 'Bryan Cranston',
            profile_path: '/bc.jpg',
            roles: [{ character: 'Walter White', episode_count: 62 }],
            total_episode_count: 62,
          },
          {
            id: 11,
            name: 'Aaron Paul',
            profile_path: null,
            roles: [{ character: 'Jesse Pinkman', episode_count: 62 }],
            total_episode_count: 62,
          },
        ],
      },
      status: 200,
    });

    const res = await new TMDbTv().cast(
      item({ mediaType: 'tv', source: 'tmdb', tmdbId: 1 })
    );

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.themoviedb.org/3/tv/1/aggregate_credits',
      expect.anything()
    );
    expect(res).toStrictEqual([
      {
        name: 'Bryan Cranston',
        character: 'Walter White',
        imageUrl: 'https://image.tmdb.org/t/p/w185/bc.jpg',
        url: 'https://www.themoviedb.org/person/10',
      },
      {
        name: 'Aaron Paul',
        character: 'Jesse Pinkman',
        imageUrl: null,
        url: 'https://www.themoviedb.org/person/11',
      },
    ]);
  });

  test('TMDB cast without tmdbId returns empty without a request', async () => {
    expect(await new TMDbMovie().cast(item({}))).toStrictEqual([]);
    expect(
      await new TMDbTv().cast(item({ mediaType: 'tv' }))
    ).toStrictEqual([]);
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  test('TMDB details includes cast when credits are appended', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        id: 1,
        title: 'Movie',
        credits: {
          cast: [
            {
              id: 10,
              name: 'Actor',
              character: 'Hero',
              order: 0,
              profile_path: '/a.jpg',
            },
          ],
        },
      },
      status: 200,
    });

    const res = await new TMDbMovie().details({ tmdbId: 1 });

    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.themoviedb.org/3/movie/1',
      expect.objectContaining({
        params: expect.objectContaining({
          append_to_response: 'credits,release_dates',
        }),
      })
    );
    expect(res.cast).toStrictEqual([
      {
        name: 'Actor',
        character: 'Hero',
        imageUrl: 'https://image.tmdb.org/t/p/w185/a.jpg',
        url: 'https://www.themoviedb.org/person/10',
      },
    ]);
  });

  test('AniList cast maps characters with voice actors', async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        data: {
          Media: {
            characters: {
              edges: [
                {
                  role: 'MAIN',
                  node: {
                    id: 1,
                    name: { full: 'Spike Spiegel' },
                    image: { large: 'https://example.com/spike.jpg' },
                  },
                  voiceActors: [{ name: { full: 'Kouichi Yamadera' } }],
                },
                {
                  role: 'MAIN',
                  node: {
                    name: { full: 'Jet Black' },
                    image: { large: null },
                  },
                  voiceActors: [],
                },
              ],
            },
          },
        },
      },
      status: 200,
    });

    const res = await new AniList().cast(
      item({ mediaType: 'anime', source: 'anilist', anilistId: 1 })
    );

    expect(res).toStrictEqual([
      {
        name: 'Spike Spiegel',
        character: 'Kouichi Yamadera',
        imageUrl: 'https://example.com/spike.jpg',
        url: 'https://anilist.co/character/1',
      },
      { name: 'Jet Black', character: null, imageUrl: null, url: null },
    ]);
  });

  test('AniList cast without anilistId returns empty without a request', async () => {
    expect(
      await new AniList().cast(item({ mediaType: 'anime' }))
    ).toStrictEqual([]);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});

describe('cast storage and details', () => {
  beforeAll(async () => {
    await runMigrations();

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
  afterAll(clearDatabase);

  test('cast round-trips through updateCast and details', async () => {
    const [movieId] = await Database.knex('mediaItem').insert({
      title: 'Some Movie',
      mediaType: 'movie',
      source: 'tmdb',
      tmdbId: 42,
    });

    // null = never fetched (lazy-fetch trigger in the controller)
    const before = await mediaItemRepository.findOne({ id: movieId });
    expect(before.cast).toBeNull();

    const cast = [
      { name: 'Actor', character: 'Hero', imageUrl: 'https://x/a.jpg' },
    ];
    await mediaItemRepository.updateCast(movieId, cast);

    const after = await mediaItemRepository.findOne({ id: movieId });
    expect(after.cast).toStrictEqual(cast);

    const details = await mediaItemRepository.details({
      mediaItemId: movieId,
      userId: 1,
    });
    expect(details.cast).toStrictEqual(cast);
  });

  test('fetched-empty cast stays [] so it is not re-fetched', async () => {
    const [movieId] = await Database.knex('mediaItem').insert({
      title: 'Castless Movie',
      mediaType: 'movie',
      source: 'tmdb',
      tmdbId: 43,
    });

    await mediaItemRepository.updateCast(movieId, []);

    const res = await mediaItemRepository.findOne({ id: movieId });
    expect(res.cast).toStrictEqual([]);
  });

  test('details firstUnwatchedEpisode carries still and description', async () => {
    const [tvId] = await Database.knex('mediaItem').insert({
      title: 'Some Show',
      mediaType: 'tv',
      source: 'tmdb',
      tmdbId: 44,
    });
    const [seasonId] = await Database.knex('season').insert({
      tvShowId: tvId,
      seasonNumber: 1,
      title: 'Season 1',
      numberOfEpisodes: 2,
      isSpecialSeason: false,
    });
    const [episode1Id] = await Database.knex('episode').insert({
      tvShowId: tvId,
      seasonId,
      seasonNumber: 1,
      episodeNumber: 1,
      title: 'Pilot',
      description: 'First episode',
      releaseDate: '2020-01-01',
      seasonAndEpisodeNumber: 1001,
      isSpecialEpisode: false,
      externalStillUrl: 'https://image.tmdb.org/t/p/w500/still1.jpg',
      runtime: 47,
    });
    await Database.knex('episode').insert({
      tvShowId: tvId,
      seasonId,
      seasonNumber: 1,
      episodeNumber: 2,
      title: 'Second',
      description: 'Second episode',
      releaseDate: '2020-01-08',
      seasonAndEpisodeNumber: 1002,
      isSpecialEpisode: false,
      externalStillUrl: 'https://image.tmdb.org/t/p/w500/still2.jpg',
      runtime: 45,
    });
    await Database.knex('seen').insert({
      mediaItemId: tvId,
      episodeId: episode1Id,
      userId: 1,
      date: Date.now(),
    });

    const details = await mediaItemRepository.details({
      mediaItemId: tvId,
      userId: 1,
    });

    expect(details.firstUnwatchedEpisode).toMatchObject({
      title: 'Second',
      description: 'Second episode',
      seasonNumber: 1,
      episodeNumber: 2,
      externalStillUrl: 'https://image.tmdb.org/t/p/w500/still2.jpg',
      runtime: 45,
    });
    expect(details.numberOfEpisodes).toBe(2);
    expect(details.unseenEpisodesCount).toBe(1);
  });
});
