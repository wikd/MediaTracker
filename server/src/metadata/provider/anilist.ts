import axios from 'axios';

import {
  ExternalIds,
  MediaItemBase,
  MediaItemForProvider,
} from 'src/entity/mediaItem';
import { MetadataProvider } from 'src/metadata/metadataProvider';
import { RequestQueue } from 'src/requestQueue';

/**
 * AniList (anilist.co) anime provider. Uses the public GraphQL API,
 * which needs no API key or account:
 * https://docs.anilist.co
 */
export class AniList extends MetadataProvider {
  readonly name = 'anilist';
  readonly mediaType = 'anime';

  public async search(query: string): Promise<MediaItemForProvider[]> {
    const result = await this.query<SearchResponse>(searchQuery, {
      search: query,
    });

    return (
      result?.data?.Page?.media?.map((item) => this.mapAnime(item, true)) ||
      []
    );
  }

  async details(mediaItem: ExternalIds): Promise<MediaItemForProvider> {
    if (!mediaItem.anilistId) {
      return null;
    }

    const result = await this.query<DetailsResponse>(detailsQuery, {
      id: mediaItem.anilistId,
    });

    return result?.data?.Media
      ? this.mapAnime(result.data.Media, false)
      : null;
  }

  async similar(mediaItem: MediaItemBase): Promise<MediaItemForProvider[]> {
    if (!mediaItem.anilistId) {
      return [];
    }

    const result = await this.query<RecommendationsResponse>(
      recommendationsQuery,
      {
        id: mediaItem.anilistId,
      }
    );

    return (
      result?.data?.Media?.recommendations?.nodes
        ?.map((node) => node.mediaRecommendation)
        .filter(
          (item) =>
            item && item.id !== mediaItem.anilistId && item.type === 'ANIME'
        )
        .map((item) => this.mapAnime(item, true)) || []
    );
  }

  private mapAnime(
    anime: AniListMedia,
    needsDetails: boolean
  ): MediaItemForProvider {
    const { year, month, day } = anime.startDate || {};

    return {
      needsDetails: needsDetails,
      source: this.name,
      mediaType: this.mediaType,
      anilistId: anime.id,
      title: anime.title?.english || anime.title?.romaji,
      originalTitle: anime.title?.native || null,
      releaseDate:
        year && month && day
          ? new Date(Date.UTC(year, month - 1, day)).toISOString()
          : null,
      overview: stripHtml(anime.description) || null,
      externalPosterUrl:
        anime.coverImage?.extraLarge || anime.coverImage?.large || null,
      externalBackdropUrl: anime.bannerImage || null,
      genres: anime.genres || null,
      url: anime.siteUrl || `https://anilist.co/anime/${anime.id}`,
      // AniList duration is minutes per episode
      runtime: anime.duration || null,
      numberOfEpisodes: anime.episodes || null,
      status: anime.status || null,
    };
  }

  private async query<T>(
    query: string,
    variables: Record<string, string | number>
  ): Promise<T> {
    const result = await this.requestQueue.request(() =>
      axios.post('https://graphql.anilist.co', {
        query: query,
        variables: variables,
      })
    );

    return result.data as T;
  }

  // AniList allows ~90 requests/minute; pace well under that
  private readonly requestQueue = new RequestQueue({
    timeBetweenRequests: 700,
  });
}

const mediaFields = `
  id
  title {
    english
    romaji
    native
  }
  description
  coverImage {
    extraLarge
    large
  }
  bannerImage
  startDate {
    year
    month
    day
  }
  genres
  episodes
  duration
  status
  siteUrl
`;

const searchQuery = `
  query ($search: String) {
    Page(page: 1, perPage: 50) {
      media(search: $search, type: ANIME) {
        ${mediaFields}
      }
    }
  }
`;

const detailsQuery = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      ${mediaFields}
    }
  }
`;

const recommendationsQuery = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      recommendations(sort: RATING_DESC, perPage: 20) {
        nodes {
          mediaRecommendation {
            type
            ${mediaFields}
          }
        }
      }
    }
  }
`;

const stripHtml = (html?: string): string => {
  return html
    ?.replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .trim();
};

interface SearchResponse {
  data?: {
    Page?: {
      media?: AniListMedia[];
    };
  };
}

interface DetailsResponse {
  data?: {
    Media?: AniListMedia;
  };
}

interface RecommendationsResponse {
  data?: {
    Media?: {
      recommendations?: {
        nodes?: {
          mediaRecommendation?: AniListMedia & { type?: string };
        }[];
      };
    };
  };
}

interface AniListMedia {
  id: number;
  title?: {
    english?: string;
    romaji?: string;
    native?: string;
  };
  description?: string;
  coverImage?: {
    extraLarge?: string;
    large?: string;
  };
  bannerImage?: string;
  startDate?: {
    year?: number;
    month?: number;
    day?: number;
  };
  genres?: string[];
  episodes?: number;
  duration?: number;
  status?: string;
  siteUrl?: string;
}
