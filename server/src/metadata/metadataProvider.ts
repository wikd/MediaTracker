import _ from 'lodash';

import {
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
}
