import { UserRating } from 'src/entity/userRating';
import { Seen } from 'src/entity/seen';
import { TvEpisode } from 'src/entity/tvepisode';
import { TvSeason } from 'src/entity/tvseason';
import { List } from 'src/entity/list';

export type MediaType = 'tv' | 'movie' | 'book' | 'video_game' | 'anime';

export type ExternalIds = {
  tmdbId?: number;
  imdbId?: string;
  tvdbId?: number;
  tvmazeId?: number;
  igdbId?: number;
  rawgId?: number;
  openlibraryId?: string;
  anilistId?: number;
  traktId?: number;
  goodreadsId?: number;
};

/**
 * One cast member for the details-page cast strip. For movies/TV
 * this is actor name + character; for anime it is character name +
 * voice actor (AniList has no actor/character distinction the
 * other way round). Stored as JSON in mediaItem.cast; null means
 * "never fetched" (lazy-fetch on details request), [] means the
 * provider had no cast data.
 */
export type CastMember = {
  name: string;
  character?: string | null;
  imageUrl?: string | null;
  /** Provider page for the person/character (TMDB person or
   * AniList character), opened in a new tab from the cast strip.
   * Missing on cast stored before links existed; the details
   * controller re-fetches such cast once to fill it in. */
  url?: string | null;
};

export type MediaItemBase = ExternalIds & {
  id?: number;
  numberOfSeasons?: number;
  status?: string;
  platform?: string[];
  title: string;
  originalTitle?: string;
  externalPosterUrl?: string | null;
  externalBackdropUrl?: string | null;
  posterId?: string;
  backdropId?: string;
  tmdbRating?: number;
  releaseDate?: string;
  overview?: string;
  lastTimeUpdated?: number;
  source: string;
  network?: string;
  url?: string;
  runtime?: number;
  mediaType: MediaType;
  genres?: string[];
  numberOfEpisodes?: number;
  developer?: string;
  authors?: string[];
  narrators?: string[];
  language?: string;
  numberOfPages?: number;
  needsDetails?: boolean;
  lockedAt?: number;
  cast?: CastMember[] | null;
  /**
   * Content rating badge text for the details-page hero (MPAA
   * "PG-13", TV "TV-MA", ESRB "M", anime "18+"). null means
   * "never fetched" (lazy-fetch on details request); '' means
   * fetched and the provider had none (or the type has no
   * rating, e.g. books), so it must not be re-fetched.
   */
  contentRating?: string | null;
};

export type MediaItemBaseWithSeasons = MediaItemBase & {
  seasons?: TvSeason[];
};

export type MediaItemForProvider = Omit<
  MediaItemBase,
  'id' | 'lastTimeUpdated'
> & {
  seasons?: TvSeasonForProvider[];
};

export type TvEpisodeForProvider = Omit<
  TvEpisode,
  'id' | 'tvShowId' | 'seasonId'
>;
export type TvSeasonForProvider = Omit<
  TvSeason,
  'id' | 'tvShowId' | 'episodes'
> & {
  episodes?: TvEpisodeForProvider[];
};

export type MediaItemDetailsResponse = Omit<
  MediaItemBaseWithSeasons,
  'lockedAt'
> & {
  isSearchResult?: boolean;
  hasDetails?: boolean;

  poster?: string;
  posterSmall?: string;
  backdrop?: string;

  seenHistory?: Seen[];
  unseenEpisodesCount?: number;
  userRating?: UserRating;
  upcomingEpisode?: TvEpisode;
  lastAiredEpisode?: TvEpisode;
  nextAiring?: string;
  lastAiring?: string;
  onWatchlist?: boolean;
  lastSeenAt?: number;
  seen?: boolean;
  firstUnwatchedEpisode?: TvEpisode;
  progress?: number;
  totalRuntime?: number;
  lists: List[];
};

export type MediaItemItemsResponse = Omit<MediaItemBase, 'lockedAt'> & {
  isSearchResult?: boolean;
  hasDetails?: boolean;

  poster?: string;
  posterSmall?: string;
  backdrop?: string;

  seenHistory?: Seen[];
  unseenEpisodesCount?: number;
  userRating?: UserRating;
  upcomingEpisode?: TvEpisode;
  lastAiredEpisode?: TvEpisode;
  nextAiring?: string;
  lastAiring?: string;
  onWatchlist?: boolean;
  lastSeenAt?: number;
  seen?: boolean;
  firstUnwatchedEpisode?: TvEpisode;
  progress?: number;
  totalRuntime?: number;
};

export const mediaItemColumns = <const>[
  'developer',
  'genres',
  'id',
  'igdbId',
  'rawgId',
  'imdbId',
  'anilistId',
  'numberOfEpisodes',
  'lastTimeUpdated',
  'mediaType',
  'network',
  'numberOfSeasons',
  'openlibraryId',
  'originalTitle',
  'overview',
  'platform',
  'releaseDate',
  'tmdbRating',
  'runtime',
  'source',
  'status',
  'title',
  'tmdbId',
  'tvmazeId',
  'url',
  'needsDetails',
  'authors',
  'narrators',
  'language',
  'goodreadsId',
  'numberOfPages',
  'traktId',
  'tvdbId',
  'externalPosterUrl',
  'externalBackdropUrl',
  'posterId',
  'backdropId',
  'cast',
  'contentRating',
];

export const mediaItemPosterPath = (
  mediaItemId: number,
  size: 'small' | 'original'
) => {
  return `img/poster?${new URLSearchParams({
    mediaItemId: mediaItemId.toString(),
    size: size,
  })}`;
};

export const mediaItemBackdropPath = (mediaItemId: number) => {
  return `img/backdrop?${new URLSearchParams({
    mediaItemId: mediaItemId.toString(),
  })}`;
};

export const seasonPosterPath = (
  seasonId: number,
  size: 'small' | 'original'
) => {
  return `img/poster?${new URLSearchParams({
    seasonId: seasonId.toString(),
    size: size,
  })}`;
};

/**
 * Cast is stored as JSON text. null (never fetched) stays null so
 * the details controller knows to lazy-fetch; a stored '[]' means
 * the provider had no cast and must not be re-fetched every view.
 */
export const parseCast = (
  value: CastMember[] | string | null | undefined
): CastMember[] | null => {
  if (value === null || value === undefined) {
    return null;
  }

  if (Array.isArray(value)) {
    return value;
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};
