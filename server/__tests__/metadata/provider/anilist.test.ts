import axios from 'axios';
import { MediaItemForProvider } from 'src/entity/mediaItem';
import { metadataProviders } from 'src/metadata/metadataProviders';
import { AniList } from 'src/metadata/provider/anilist';

import detailsResponse from './mock/anilist/detailsResponse.json';
import searchResponse from './mock/anilist/searchResponse.json';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

const anilist = new AniList();

describe('AniList', () => {
  test('search', async () => {
    mockedAxios.post.mockResolvedValue({
      data: searchResponse,
      status: 200,
    });
    const res = await anilist.search('Cowboy Bebop');
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://graphql.anilist.co',
      expect.objectContaining({
        variables: { search: 'Cowboy Bebop' },
      })
    );
    expect(res).toStrictEqual(searchResult);
  });

  test('details', async () => {
    mockedAxios.post.mockResolvedValue({
      data: detailsResponse,
      status: 200,
    });
    const res = await anilist.details({
      anilistId: 1,
    });
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://graphql.anilist.co',
      expect.objectContaining({
        variables: { id: 1 },
      })
    );
    expect(res).toStrictEqual(detailsResult);
  });

  test('details without anilistId returns null', async () => {
    const res = await anilist.details({});
    expect(res).toBeNull();
  });

  test('provider is registered for anime', () => {
    expect(metadataProviders.has('anime')).toBe(true);
    expect(metadataProviders.get('anime').name).toBe('anilist');
    expect(metadataProviders.get('anime', 'anilist').name).toBe('anilist');
  });
});

const searchResult: MediaItemForProvider[] = [
  {
    needsDetails: true,
    source: 'anilist',
    mediaType: 'anime',
    anilistId: 1,
    title: 'Cowboy Bebop',
    originalTitle: 'カウボーイビバップ',
    releaseDate: '1998-04-03T00:00:00.000Z',
    overview:
      'Enter a world in the distant future.\n\nSpike and Jet are bounty hunters.',
    externalPosterUrl:
      'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1-GCsPm7waJ4kS.png',
    externalBackdropUrl:
      'https://s4.anilist.co/file/anilistcdn/media/anime/banner/1.jpg',
    genres: ['Action', 'Adventure', 'Drama', 'Sci-Fi'],
    url: 'https://anilist.co/anime/1',
    runtime: 24,
    numberOfEpisodes: 26,
    status: 'FINISHED',
  },
  {
    needsDetails: true,
    source: 'anilist',
    mediaType: 'anime',
    anilistId: 5,
    title: 'Cowboy Bebop: Tengoku no Tobira',
    originalTitle: 'カウボーイビバップ 天国の扉',
    releaseDate: '2001-09-01T00:00:00.000Z',
    overview: null,
    externalPosterUrl:
      'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx5.jpg',
    externalBackdropUrl: null,
    genres: ['Action'],
    url: 'https://anilist.co/anime/5',
    runtime: 115,
    numberOfEpisodes: 1,
    status: 'FINISHED',
  },
];

const detailsResult: MediaItemForProvider = {
  ...searchResult[0],
  needsDetails: false,
  // mock payload has no isAdult flag: fetched, not adult
  contentRating: '',
};
