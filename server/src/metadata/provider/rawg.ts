import axios from 'axios';

import {
  ExternalIds,
  MediaItemBase,
  MediaItemForProvider,
} from 'src/entity/mediaItem';
import { MetadataProvider } from 'src/metadata/metadataProvider';
import { GlobalConfiguration } from 'src/repository/globalSettings';
import { RequestQueue } from 'src/requestQueue';

/**
 * RAWG (rawg.io) games provider. Alternative to IGDB for people who
 * cannot register a Twitch developer app (Twitch requires SMS 2FA).
 * A free RAWG API key only needs an email signup:
 * https://rawg.io/apidocs — set it via the RAWG_API_KEY env var.
 */
export class RAWG extends MetadataProvider {
  readonly name = 'RAWG';
  readonly mediaType = 'video_game';

  public async search(query: string): Promise<MediaItemForProvider[]> {
    const result = await this.get<SearchResponse>('games', {
      search: query,
      page_size: 50,
    });

    return result?.results?.map((item) => this.mapGame(item, true)) || [];
  }

  async details(mediaItem: ExternalIds): Promise<MediaItemForProvider> {
    if (!mediaItem.rawgId) {
      return null;
    }

    const result = await this.get<Game>(`games/${mediaItem.rawgId}`);

    if (!result) {
      return null;
    }

    const game = this.mapGame(result, false);
    // '' = fetched, no ESRB rating; recorded so the details
    // page doesn't lazy-fetch on every view
    game.contentRating = esrbBadge(result.esrb_rating);
    return game;
  }

  async contentRating(mediaItem: MediaItemBase): Promise<string> {
    if (!mediaItem.rawgId) {
      return '';
    }

    // Throws when no API key is configured; the details
    // controller catches that and leaves the rating unsettled
    // so it can fill in once a key exists
    const result = await this.get<Game>(`games/${mediaItem.rawgId}`);

    return esrbBadge(result?.esrb_rating);
  }

  async similar(mediaItem: MediaItemBase): Promise<MediaItemForProvider[]> {
    if (!mediaItem.rawgId || !GlobalConfiguration.configuration.rawgApiKey) {
      return [];
    }

    const result = await this.get<SearchResponse>(
      `games/${mediaItem.rawgId}/suggested`,
      {
        page_size: 20,
      }
    );

    return (
      result?.results
        ?.filter((item) => item.id !== mediaItem.rawgId)
        .map((item) => this.mapGame(item, true)) || []
    );
  }

  private mapGame(
    game: Game,
    needsDetails: boolean
  ): MediaItemForProvider {
    return {
      needsDetails: needsDetails,
      source: this.name,
      mediaType: this.mediaType,
      rawgId: game.id,
      releaseDate: game.released
        ? new Date(game.released).toISOString()
        : null,
      title: game.name,
      overview: game.description_raw || stripHtml(game.description) || null,
      externalPosterUrl: game.background_image || null,
      genres: game.genres ? game.genres.map((genre) => genre.name) : null,
      url: game.website || (game.slug ? `https://rawg.io/games/${game.slug}` : null),
      developer: game.developers?.[0]?.name,
      platform: game.platforms?.map((value) => value.platform.name),
      // Only when RAWG sent the field (search results include
      // it, so new items get their badge immediately); absent
      // means unknown, leave unsettled for lazy-fetch
      ...(game.esrb_rating !== undefined
        ? { contentRating: esrbBadge(game.esrb_rating) }
        : {}),
    };
  }

  private async get<T>(
    endpoint: string,
    params?: Record<string, string | number>
  ): Promise<T> {
    const apiKey = GlobalConfiguration.configuration.rawgApiKey;

    if (!apiKey) {
      throw new Error(
        'RAWG API key is not configured. Get a free key at https://rawg.io/apidocs and set the RAWG_API_KEY environment variable.'
      );
    }

    const result = await this.requestQueue.request(() =>
      axios.get(`https://api.rawg.io/api/${endpoint}`, {
        params: {
          key: apiKey,
          ...params,
        },
      })
    );

    return result.data as T;
  }

  private readonly requestQueue = new RequestQueue({
    timeBetweenRequests: 250,
  });
}

/**
 * RAWG ESRB rating to badge text ("Mature" -> "M"). Unknown
 * or missing ratings give '' (no badge).
 */
export const esrbBadge = (
  esrbRating: Game['esrb_rating']
): string => {
  if (!esrbRating) {
    return '';
  }

  const bySlug: Record<string, string> = {
    everyone: 'E',
    'everyone-10-plus': 'E10+',
    teen: 'T',
    mature: 'M',
    'adults-only': 'AO',
    'rating-pending': 'RP',
  };
  const byName: Record<string, string> = {
    everyone: 'E',
    'everyone 10+': 'E10+',
    teen: 'T',
    mature: 'M',
    'adults only': 'AO',
    'rating pending': 'RP',
  };

  return (
    bySlug[esrbRating.slug] ||
    byName[esrbRating.name?.toLowerCase()] ||
    ''
  );
};

const stripHtml = (html?: string): string => {
  return html
    ?.replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .trim();
};

interface SearchResponse {
  count: number;
  next?: string;
  previous?: string;
  results: Game[];
}

interface Game {
  id: number;
  slug: string;
  name: string;
  released?: string;
  background_image?: string;
  description?: string;
  description_raw?: string;
  website?: string;
  genres?: Genre[];
  platforms?: Platform[];
  developers?: Developer[];
  esrb_rating?: {
    id: number;
    name: string;
    slug: string;
  } | null;
}

interface Genre {
  id: number;
  name: string;
  slug: string;
}

interface Platform {
  platform: {
    id: number;
    name: string;
    slug: string;
  };
  released_at?: string;
}

interface Developer {
  id: number;
  name: string;
  slug: string;
}
