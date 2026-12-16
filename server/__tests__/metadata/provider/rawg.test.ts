import axios from 'axios';
import { clearDatabase, runMigrations } from '__tests__/__utils__/utils';
import { MediaItemForProvider } from 'src/entity/mediaItem';
import { metadataProviders } from 'src/metadata/metadataProviders';
import { RAWG } from 'src/metadata/provider/rawg';
import { GlobalConfiguration } from 'src/repository/globalSettings';

import detailsResponse from './mock/rawg/detailsResponse.json';
import searchResponse from './mock/rawg/searchResponse.json';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

const rawg = new RAWG();

describe('RAWG', () => {
  beforeAll(async () => {
    await runMigrations();
    GlobalConfiguration.update({ rawgApiKey: 'test-key' });
  });
  afterAll(async () => {
    GlobalConfiguration.update({ rawgApiKey: undefined });
    await clearDatabase();
  });

  test('search', async () => {
    mockedAxios.get.mockResolvedValue({
      data: searchResponse,
      status: 200,
    });
    const res = await rawg.search('God of War');
    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.rawg.io/api/games',
      {
        params: {
          key: 'test-key',
          search: 'God of War',
          page_size: 50,
        },
      }
    );
    expect(res).toStrictEqual(searchResult);
  });

  test('details', async () => {
    mockedAxios.get.mockResolvedValue({
      data: detailsResponse,
      status: 200,
    });
    const res = await rawg.details({
      rawgId: 58175,
    });
    expect(mockedAxios.get).toHaveBeenCalledWith(
      'https://api.rawg.io/api/games/58175',
      {
        params: {
          key: 'test-key',
        },
      }
    );
    expect(res).toStrictEqual(detailsResult);
  });

  test('details without rawgId returns null', async () => {
    const res = await rawg.details({});
    expect(res).toBeNull();
  });

  test('search without api key throws a clear error', async () => {
    GlobalConfiguration.update({ rawgApiKey: undefined });
    await expect(rawg.search('God of War')).rejects.toThrow(
      'RAWG API key is not configured'
    );
    GlobalConfiguration.update({ rawgApiKey: 'test-key' });
  });

  test('provider selection prefers RAWG only when IGDB credentials are absent', () => {
    GlobalConfiguration.update({
      rawgApiKey: 'test-key',
      igdbClientId: undefined,
      igdbClientSecret: undefined,
    });
    expect(metadataProviders.get('video_game').name).toBe('RAWG');
    expect(metadataProviders.get('video_game', 'IGDB').name).toBe('IGDB');

    GlobalConfiguration.update({
      igdbClientId: 'id',
      igdbClientSecret: 'secret',
    });
    expect(metadataProviders.get('video_game').name).toBe('IGDB');
    expect(metadataProviders.get('video_game', 'RAWG').name).toBe('RAWG');

    GlobalConfiguration.update({
      igdbClientId: undefined,
      igdbClientSecret: undefined,
    });
  });
});

const searchResult: MediaItemForProvider[] = [
  {
    needsDetails: true,
    source: 'RAWG',
    mediaType: 'video_game',
    rawgId: 58175,
    releaseDate: '2018-04-20T00:00:00.000Z',
    title: 'God of War',
    overview: null,
    externalPosterUrl: 'https://media.rawg.io/media/games/4be/4be0f2b1.jpg',
    genres: ['Action', 'RPG'],
    url: 'https://rawg.io/games/god-of-war-2018',
    developer: undefined,
    platform: ['PC', 'PlayStation 4'],
  },
  {
    needsDetails: true,
    source: 'RAWG',
    mediaType: 'video_game',
    rawgId: 8026,
    releaseDate: '2007-03-13T00:00:00.000Z',
    title: 'God of War II',
    overview: null,
    externalPosterUrl: null,
    genres: ['Action'],
    url: 'https://rawg.io/games/god-of-war-ii',
    developer: undefined,
    platform: ['PlayStation 2'],
  },
];

const detailsResult: MediaItemForProvider = {
  needsDetails: false,
  source: 'RAWG',
  mediaType: 'video_game',
  rawgId: 58175,
  releaseDate: '2018-04-20T00:00:00.000Z',
  title: 'God of War',
  overview: 'God of War is the sequel to God of War III.',
  externalPosterUrl: 'https://media.rawg.io/media/games/4be/4be0f2b1.jpg',
  genres: ['Action', 'RPG'],
  url: 'https://godofwar.playstation.com',
  developer: 'SIE Santa Monica Studio',
  platform: ['PC', 'PlayStation 4'],
  // mock payload has no esrb_rating: fetched, none available
  contentRating: '',
};
