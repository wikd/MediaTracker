import React, { FunctionComponent } from 'react';
import { t } from '@lingui/macro';

import { MediaItemItemsResponse } from 'mediatracker-api';
import { useItems } from 'src/api/items';
import { GridItem, GridItemAppearanceArgs } from 'src/components/GridItem';
import { subDays } from 'date-fns';
import { StatisticsSummary } from 'src/components/StatisticsSummary';
import { PosterRowSkeleton } from 'src/components/Skeleton';

const Segment: FunctionComponent<{
  title: string;
  items: MediaItemItemsResponse[];
  isLoading?: boolean;
  gridItemArgs?: GridItemAppearanceArgs;
}> = (props) => {
  const { title, items, isLoading, gridItemArgs } = props;

  if (!isLoading && !(items?.length > 0)) {
    return <></>;
  }

  return (
    <div className="mb-10">
      <div className="text-2xl font-bold">{title}</div>
      {isLoading ? (
        <div className="mt-4">
          <PosterRowSkeleton count={6} cardClassName="w-40" />
        </div>
      ) : (
        <div className="flex gap-5 px-1 pt-2 pb-3 mt-2 -mx-1 overflow-x-auto">
          {items?.slice(0, 20).map((item) => (
            <div key={item.id} className="w-40 shrink-0">
              <GridItem mediaItem={item} appearance={gridItemArgs} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const HomePage: FunctionComponent = () => {
  const { items: upcomingEpisodes, isLoading: upcomingEpisodesLoading } = useItems({
    orderBy: 'nextAiring',
    sortOrder: 'asc',
    page: 1,
    onlyOnWatchlist: true,
    onlyWithNextAiring: true,
  });

  const { items: continueWatching, isLoading: continueWatchingLoading } = useItems({
    mediaType: 'tv',
    orderBy: 'lastSeen',
    sortOrder: 'desc',
    page: 1,
    onlyWithNextEpisodesToWatch: true,
    onlyOnWatchlist: true,
  });

  const { items: recentlyReleased, isLoading: recentlyReleasedLoading } = useItems({
    orderBy: 'lastAiring',
    sortOrder: 'desc',
    page: 1,
    onlyOnWatchlist: true,
    onlySeenItems: false,
  });

  const { items: unratedItems, isLoading: unratedItemsLoading } = useItems({
    orderBy: 'lastSeen',
    sortOrder: 'desc',
    page: 1,
    onlySeenItems: true,
    onlyWithoutUserRating: true,
  });

  return (
    <>
      <div className="px-2">
        <Segment
          title={t`Upcoming`}
          items={upcomingEpisodes}
          isLoading={upcomingEpisodesLoading}
          gridItemArgs={{
            showRating: true,
            showNextAiring: true,
            topBar: {
              showFirstUnwatchedEpisodeBadge: true,
              showOnWatchlistIcon: true,
              showUnwatchedEpisodesCount: true,
            },
          }}
        />

        <Segment
          title={t`Next episode to watch`}
          items={continueWatching}
          isLoading={continueWatchingLoading}
          gridItemArgs={{
            showRating: true,
            showFirstUnwatchedEpisode: true,
            showMarksAsSeenFirstUnwatchedEpisode: true,
            topBar: {
              showFirstUnwatchedEpisodeBadge: true,
              showOnWatchlistIcon: true,
              showUnwatchedEpisodesCount: true,
            },
          }}
        />

        <Segment
          title={t`Recently released`}
          items={recentlyReleased?.filter(
            (mediaItem) =>
              new Date(mediaItem.lastAiring) > subDays(new Date(), 30)
          )}
          isLoading={recentlyReleasedLoading}
          gridItemArgs={{
            showRating: true,
            showLastAiring: true,
            showMarksAsSeenLastAiredEpisode: true,
            topBar: {
              showFirstUnwatchedEpisodeBadge: true,
              showOnWatchlistIcon: true,
              showUnwatchedEpisodesCount: true,
            },
          }}
        />

        <Segment
          title={t`Unrated`}
          items={unratedItems}
          isLoading={unratedItemsLoading}
          gridItemArgs={{
            showRating: true,
            topBar: {
              showFirstUnwatchedEpisodeBadge: true,
              showOnWatchlistIcon: true,
              showUnwatchedEpisodesCount: true,
            },
          }}
        />

        <StatisticsSummary />
      </div>
    </>
  );
};
