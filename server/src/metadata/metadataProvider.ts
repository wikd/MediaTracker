import _ from 'lodash';

import {
  CastMember,
  ExternalIds,
  MediaItemBase,
  MediaItemForProvider,
  MediaType,
} from 'src/entity/mediaItem';

export abstract class MetadataProvider<Name extends string = string> {
  public abstract readonly name: Name;
  public abstract readonly mediaType: MediaType;

  /**
   * Search for media
   * @param query
   */
  public abstract search(query: string): Promise<MediaItemForProvider[]>;

  /**
   * Get details for media.
   * @param mediaItem MediaItem
   */
  abstract details(ids: ExternalIds): Promise<MediaItemForProvider>;

  /**
   * Similar items for the details-page strip. Providers without a
   * similar/recommendations source return an empty list; callers
   * treat empty (or a thrown error) as "hide the strip".
   */
  async similar(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    mediaItem: MediaItemBase
  ): Promise<MediaItemForProvider[]> {
    return [];
  }

  /**
   * Top-billed cast for the details-page cast strip. Providers
   * without cast data (games, books) return an empty list; the
   * client hides the strip. Also included in details() where the
   * provider supports it, so metadata refresh keeps cast current;
   * this standalone call is for lazy-filling existing items.
   */
  async cast(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    mediaItem: MediaItemBase
  ): Promise<CastMember[]> {
    return [];
  }

  /**
   * Content rating badge text for the details-page hero (MPAA
   * "PG-13", TV "TV-MA", ESRB "M", anime "18+"). Providers
   * without rating data (books, IGDB) return ''; the client
   * hides the badge. Also included in details() where the
   * provider supports it, so metadata refresh keeps it current;
   * this standalone call is for lazy-filling existing items.
   * Throwing (provider/config error) leaves the stored value
   * untouched so a later view can retry.
   */
  async contentRating(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    mediaItem: MediaItemBase
  ): Promise<string> {
    return '';
  }
}
