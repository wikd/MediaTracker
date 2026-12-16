import { createExpressRoute } from 'typescript-routes-to-openapi-server';
import {
  MediaItemDetailsResponse,
  MediaItemItemsResponse,
} from 'src/entity/mediaItem';
import { logger } from 'src/logger';
import { metadataProviders } from 'src/metadata/metadataProviders';
import { mediaItemRepository } from 'src/repository/mediaItem';
import { updateMediaItem } from 'src/updateMetadata';

// Similar-items lookups hit external providers, so cache the merged
// item ids per media item for a few hours instead of calling the
// provider on every details-page view. Tracking state (seen,
// watchlist, rating) is still read fresh per request below.
const similarCache = new Map<
  number,
  { expiresAt: number; mediaItemIds: number[] }
>();
const similarCacheTtlMs = 6 * 60 * 60 * 1000;
const similarLimit = 20;

/**
 * @openapi_tags MediaItem
 */
export class MediaItemController {
  /**
   * @openapi_operationId get
   */
  details = createExpressRoute<{
    method: 'get';
    path: '/api/details/:mediaItemId';
    pathParams: {
      mediaItemId: number;
    };
    responseBody: MediaItemDetailsResponse;
  }>(async (req, res) => {
    const userId = Number(req.user);
    const { mediaItemId } = req.params;

    const mediaItem = await mediaItemRepository.findOne({
      id: mediaItemId,
    });

    if (!mediaItem) {
      res.status(404).send();
      return;
    }

    if (mediaItem.needsDetails == true) {
      await updateMediaItem(mediaItem);
    }

    // Lazy-fill cast for items added before cast storage existed
    // (cast null = never fetched; [] = provider had none, don't
    // re-fetch). Failure just leaves the cast strip hidden.
    const refreshed =
      mediaItem.needsDetails == true
        ? await mediaItemRepository.findOne({ id: mediaItemId })
        : mediaItem;

    if (
      refreshed &&
      (refreshed.cast === null || refreshed.cast === undefined) &&
      ['movie', 'tv', 'anime'].includes(refreshed.mediaType)
    ) {
      try {
        const cast = await metadataProviders.cast(refreshed);
        await mediaItemRepository.updateCast(mediaItemId, cast);
      } catch (error) {
        logger.error(
          `Cast lookup failed for media item ${mediaItemId}: ${error}`
        );
      }
    }

    const details = await mediaItemRepository.details({
      mediaItemId: mediaItemId,
      userId: userId,
    });

    res.send(details);
  });

  /**
   * @openapi_operationId updateMetadata
   */
  updateMetadata = createExpressRoute<{
    method: 'get';
    path: '/api/details/update-metadata/:mediaItemId';
    pathParams: {
      mediaItemId: number;
    };
  }>(async (req, res) => {
    const { mediaItemId } = req.params;

    const mediaItem = await mediaItemRepository.findOne({
      id: mediaItemId,
    });

    if (!mediaItem) {
      res.status(404).send();
      return;
    }

    await updateMediaItem(mediaItem);

    res.sendStatus(200);
  });

  /**
   * Similar items from the item's metadata provider, merged with
   * existing library items the same way search results are (so each
   * result has a local id, links to its details page, and carries
   * the user's seen/watchlist/rating state). Provider failures
   * return an empty list rather than an error: the client hides
   * the strip and the details page is unaffected.
   *
   * @openapi_operationId similar
   */
  similar = createExpressRoute<{
    method: 'get';
    path: '/api/details/:mediaItemId/similar';
    pathParams: {
      mediaItemId: number;
    };
    responseBody: MediaItemItemsResponse[];
  }>(async (req, res) => {
    const userId = Number(req.user);
    const { mediaItemId } = req.params;

    const mediaItem = await mediaItemRepository.findOne({
      id: mediaItemId,
    });

    if (!mediaItem) {
      res.status(404).send();
      return;
    }

    let mediaItemIds = similarCache.get(mediaItemId)?.mediaItemIds;

    if (
      !mediaItemIds ||
      similarCache.get(mediaItemId).expiresAt < Date.now()
    ) {
      try {
        const similar = await metadataProviders.similar(mediaItem);
        const merged =
          await mediaItemRepository.mergeSearchResultWithExistingItems(
            similar.slice(0, similarLimit),
            mediaItem.mediaType
          );
        mediaItemIds = merged
          .map((item) => item.id)
          .filter((id) => id !== mediaItemId);
      } catch (error) {
        logger.error(
          `Similar lookup failed for media item ${mediaItemId}: ${error}`
        );
        mediaItemIds = [];
      }

      similarCache.set(mediaItemId, {
        expiresAt: Date.now() + similarCacheTtlMs,
        mediaItemIds: mediaItemIds,
      });
    }

    if (mediaItemIds.length === 0) {
      res.send([]);
      return;
    }

    const items = await mediaItemRepository.items({
      userId: userId,
      mediaItemIds: mediaItemIds,
    });

    // items() does not guarantee order; restore provider ordering
    const byId = new Map(items.map((item) => [item.id, item]));
    res.send(
      mediaItemIds.map((id) => byId.get(id)).filter(Boolean)
    );
  });
}
