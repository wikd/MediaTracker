import React, { FunctionComponent, ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Plural, Trans } from '@lingui/macro';
import { parseISO } from 'date-fns';

import {
  MediaItemDetailsResponse,
  MediaItemItemsResponse,
  TvEpisode,
  TvSeason,
  UserRating,
} from 'mediatracker-api';
import { SelectSeenDate } from 'src/components/SelectSeenDate';
import { BadgeRating } from 'src/components/StarRating';
import {
  canMetadataBeUpdated,
  formatEpisodeNumber,
  hasBeenReleased,
  hasProgress,
  hasReleaseDate,
  isAnime,
  isBook,
  isMovie,
  isOnWatchlist,
  isTvShow,
  isVideoGame,
} from 'src/utils';
import {
  addToProgress,
  addToWatchlist,
  removeFromWatchlist,
  useDetails,
  useSimilar,
  useUpdateMetadata,
} from 'src/api/details';
import { FormatDuration, RelativeTime } from 'src/components/date';
import { Poster } from 'src/components/Poster';
import { GridItem } from 'src/components/GridItem';
import {
  PosterRowSkeleton,
  SkeletonBlock,
} from 'src/components/Skeleton';
import { Modal } from 'src/components/Modal';
import { useOtherUser } from 'src/api/user';
import { SetProgressComponent } from 'src/components/SetProgress';
import { AddToListButtonWithModal } from 'src/components/AddToListModal';
import {
  AddToSeenHistoryButton,
  RemoveFromSeenHistoryButton,
} from 'src/components/AddAndRemoveFromSeenHistoryButton';
import { hasBeenSeenAtLeastOnce } from 'src/mediaItem';

const externalSearchLink = (
  mediaItem: MediaItemDetailsResponse
): { label: string; href: string } => {
  const title = encodeURIComponent(mediaItem.title);
  const year = mediaItem.releaseDate
    ? parseISO(mediaItem.releaseDate).getFullYear()
    : undefined;

  switch (mediaItem.mediaType) {
    case 'video_game':
      return {
        label: 'Search IGDB',
        href: `https://www.igdb.com/search?type=1&q=${title}`,
      };
    case 'anime':
      return {
        label: 'Search AniList',
        href: `https://anilist.co/search/anime?search=${title}`,
      };
    case 'book':
      return {
        label: 'Search Goodreads',
        href: `https://www.goodreads.com/search?q=${title}`,
      };
    default:
      return {
        label: 'Search IMDb',
        href: `https://www.imdb.com/find/?q=${encodeURIComponent(
          year ? `${mediaItem.title} ${year}` : mediaItem.title
        )}`,
      };
  }
};

const Review: FunctionComponent<{ userRating: UserRating }> = (props) => {
  const { userRating } = props;
  const { user, isLoading } = useOtherUser(userRating.userId);

  if (isLoading) {
    return <></>;
  }

  const date = new Date(userRating.date).toLocaleString();
  const author = user.name;

  return (
    <>
      <div className="">
        <Trans>
          Review by{' '}
          <i>
            <strong>{author}</strong>
          </i>{' '}
          at {date}
        </Trans>
      </div>
      <div className="">{userRating.review}</div>
    </>
  );
};

const IconWithLink: FunctionComponent<{
  href: string;
  src: string;
  whiteLogo?: boolean;
}> = (props) => {
  return (
    <a href={props.href} className="flex mr-2">
      <img
        src={props.src}
        className={clsx(props.whiteLogo && 'invert dark:invert-0')}
      />
    </a>
  );
};

const WhereToWatchComponent: FunctionComponent<{
  mediaItem: MediaItemItemsResponse;
}> = (props) => {
  const { mediaItem } = props;

  return (
    <div>
      <a
        className="underline"
        href={`https://www.themoviedb.org/${
          isTvShow(mediaItem) ? 'tv' : 'movie'
        }/${mediaItem.tmdbId}/watch`}
      >
        <Trans>Where to watch</Trans>
      </a>
    </div>
  );
};

const ExternalLinks: FunctionComponent<{
  mediaItem: MediaItemDetailsResponse;
}> = (props) => {
  const { mediaItem } = props;
  return (
    <div className="flex h-5">
      {mediaItem.imdbId && (
        <IconWithLink
          href={`https://www.imdb.com/title/${mediaItem.imdbId}`}
          src="logo/imdb.png"
        />
      )}

      {mediaItem.tmdbId && (
        <IconWithLink
          href={`https://www.themoviedb.org/${mediaItem.mediaType}/${mediaItem.tmdbId}`}
          src="logo/tmdb.svg"
        />
      )}

      {mediaItem.igdbId && (
        <IconWithLink
          href={`https://www.igdb.com/games/${mediaItem.title
            .toLowerCase()
            .replaceAll(' ', '-')}`}
          src="logo/igdb.png"
          whiteLogo={true}
        />
      )}

      {mediaItem.openlibraryId && (
        <IconWithLink
          href={`https://openlibrary.org${mediaItem.openlibraryId}`}
          src="logo/openlibrary.svg"
        />
      )}

      {mediaItem.anilistId && (
        <a
          className="flex mr-2 underline"
          href={`https://anilist.co/anime/${mediaItem.anilistId}`}
        >
          AniList
        </a>
      )}
    </div>
  );
};

/** Full-width backdrop banner. Falls back to a plain gradient surface when
 * the item has no backdrop (common for books/games/anime) or the image
 * fails to load, so every media type gets the same hero structure. */
const Hero: FunctionComponent<{ mediaItem: MediaItemDetailsResponse }> = (
  props
) => {
  const { mediaItem } = props;
  const [backdropFailed, setBackdropFailed] = useState(false);
  const showBackdrop = Boolean(mediaItem.backdrop) && !backdropFailed;

  return (
    <div className="relative">
      {/* Ambient glow: the backdrop itself, heavily blurred and
          faded, bleeding out around the hero so the page is
          tinted by the title's own artwork. Pure CSS filter on
          one image; no canvas/color extraction. The details
          root clips horizontal overflow. */}
      {showBackdrop && (
        <img
          src={mediaItem.backdrop}
          alt=""
          aria-hidden="true"
          draggable="false"
          onError={() => setBackdropFailed(true)}
          className="absolute pointer-events-none select-none -inset-x-8 -top-10 h-[calc(100%+5rem)] w-[calc(100%+4rem)] max-w-none object-cover blur-3xl saturate-150 opacity-30 dark:opacity-45"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent, black 18%, black 72%, transparent)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent, black 18%, black 72%, transparent)',
          }}
        />
      )}
      <div className="relative h-48 overflow-hidden border rounded-2xl sm:h-64 md:h-80 border-neutral-300 dark:border-surface-border bg-neutral-200 dark:bg-surface">
        {showBackdrop ? (
          <img
            src={mediaItem.backdrop}
            alt=""
            draggable="false"
            onError={() => setBackdropFailed(true)}
            className="absolute inset-0 object-cover w-full h-full"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-neutral-300 via-neutral-200 to-neutral-100 dark:from-[#1e1f22] dark:via-surface dark:to-[#101012]" />
        )}
        {/* Fade into the page background */}
        <div className="absolute inset-0 bg-gradient-to-t from-white via-white/20 to-transparent dark:from-[#101012] dark:via-[#101012]/20" />
      </div>
    </div>
  );
};

const PanelRow: FunctionComponent<{
  label: ReactNode;
  children: ReactNode;
}> = (props) => (
  <div className="flex items-baseline justify-between gap-4 py-2 border-b border-neutral-200 dark:border-surface-border last:border-b-0">
    <span className="text-sm opacity-60 shrink-0">{props.label}</span>
    <span className="text-sm text-right">{props.children}</span>
  </div>
);

const Panel: FunctionComponent<{ title: ReactNode; children: ReactNode }> = (
  props
) => (
  <div className="p-4 border rounded-xl border-neutral-300 dark:border-surface-border dark:bg-surface bg-neutral-50">
    <h3 className="mb-2 text-xs font-semibold tracking-widest uppercase opacity-60">
      {props.title}
    </h3>
    {props.children}
  </div>
);


const SectionHeading: FunctionComponent<{ children: ReactNode }> = (
  props
) => <h2 className="mb-3 text-lg font-semibold">{props.children}</h2>;

const ProgressBar: FunctionComponent<{ fraction: number }> = (props) => (
  <div className="h-1.5 mt-4 rounded-full bg-neutral-300 dark:bg-surface-border">
    <div
      className="h-full rounded-full bg-neutral-800 dark:bg-neutral-200"
      style={{
        width: `${Math.min(100, Math.max(0, props.fraction * 100))}%`,
      }}
    />
  </div>
);

/**
 * "Up next" card in the left column below where-to-watch (filling
 * the space beside the right-hand panels; cast/similar stay
 * full-width below): for TV, the first unwatched
 * released episode with still, description and a mark-watched
 * button; for anime, episode progress (AniList has no per-episode
 * descriptions/stills) with a +1 episode button. Hidden for other
 * media types and when there is nothing up next.
 */
const UpNextCard: FunctionComponent<{
  mediaItem: MediaItemDetailsResponse;
}> = (props) => {
  const { mediaItem } = props;
  const [stillFailed, setStillFailed] = useState(false);

  if (isTvShow(mediaItem)) {
    const episode = mediaItem.firstUnwatchedEpisode;

    if (!episode) {
      return <></>;
    }

    const total = mediaItem.numberOfEpisodes || 0;
    const watched = Math.max(0, total - (mediaItem.unseenEpisodesCount || 0));
    const still = episode.externalStillUrl || mediaItem.backdrop;
    const meta: ReactNode[] = [];
    if (episode.runtime > 0) {
      meta.push(
        <FormatDuration
          key="runtime"
          milliseconds={episode.runtime * 60 * 1000}
        />
      );
    }
    if (episode.releaseDate) {
      meta.push(
        <Trans key="aired">
          Aired {parseISO(episode.releaseDate).toLocaleDateString()}
        </Trans>
      );
    }

    return (
      <div className="mt-8">
        <SectionHeading>
          <Trans>Up next</Trans>
        </SectionHeading>
        <div className="flex flex-col gap-4 p-4 border rounded-xl sm:flex-row sm:gap-5 border-neutral-300 dark:border-surface-border dark:bg-surface bg-neutral-50">
          <div className="relative overflow-hidden rounded-lg shrink-0 sm:w-48 aspect-video bg-neutral-200 dark:bg-[#1e1f22]">
            {still && !stillFailed ? (
              <img
                src={still}
                alt=""
                draggable="false"
                onError={() => setStillFailed(true)}
                className="absolute inset-0 object-cover w-full h-full"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-neutral-300 via-neutral-200 to-neutral-100 dark:from-[#1e1f22] dark:via-surface dark:to-[#101012]" />
            )}
          </div>
          <div className="min-w-0 grow">
            <div className="text-xs tracking-widest uppercase opacity-60">
              <Trans>
                Season {episode.seasonNumber} · Episode{' '}
                {episode.episodeNumber}
              </Trans>
            </div>
            <h3 className="mt-1 text-xl font-semibold">{episode.title}</h3>
            {meta.length > 0 && (
              <div className="mt-0.5 text-sm opacity-70">
                {meta.map((item, index) => (
                  <span key={index}>
                    {index > 0 && <span className="mx-1.5">·</span>}
                    {item}
                  </span>
                ))}
              </div>
            )}
            {episode.description && (
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap opacity-95">
                {episode.description}
              </p>
            )}
            <div className="flex flex-wrap gap-3 mt-4">
              <Modal
                openModal={(openModal) => (
                  <div className="text-sm btn-blue" onClick={openModal}>
                    ✓ <Trans>Mark watched</Trans>
                  </div>
                )}
              >
                {(closeModal) => (
                  <SelectSeenDate
                    mediaItem={mediaItem}
                    episode={episode}
                    closeModal={closeModal}
                  />
                )}
              </Modal>
              <Link
                to={`/seasons/${mediaItem.id}`}
                className="text-sm btn"
              >
                <Trans>All episodes</Trans>
              </Link>
            </div>
            {total > 0 && <ProgressBar fraction={watched / total} />}
          </div>
        </div>
      </div>
    );
  }

  if (isAnime(mediaItem)) {
    const total = mediaItem.numberOfEpisodes || 0;
    const progress = mediaItem.progress ?? 0;

    if (!total || progress >= 1 || mediaItem.seen) {
      return <></>;
    }

    const watched = Math.min(total, Math.round(progress * total));
    const nextEpisode = watched + 1;

    return (
      <div className="mt-8">
        <SectionHeading>
          <Trans>Up next</Trans>
        </SectionHeading>
        <div className="p-4 border rounded-xl border-neutral-300 dark:border-surface-border dark:bg-surface bg-neutral-50">
          <div className="text-xs tracking-widest uppercase opacity-60">
            <Trans>
              Episode {nextEpisode} of {total}
            </Trans>
          </div>
          <h3 className="mt-1 text-xl font-semibold">{mediaItem.title}</h3>
          <div className="mt-0.5 text-sm opacity-70">
            <Plural
              value={watched}
              one="1 episode watched"
              other="# episodes watched"
            />
          </div>
          <div className="flex flex-wrap gap-3 mt-4">
            <div
              className="text-sm btn-blue"
              onClick={() =>
                addToProgress({
                  mediaItemId: mediaItem.id,
                  progress: nextEpisode / total,
                })
              }
            >
              ✓ <Trans>Mark episode {nextEpisode} watched</Trans>
            </div>
            <SetProgressButton mediaItem={mediaItem} />
          </div>
          <ProgressBar fraction={watched / total} />
        </div>
      </div>
    );
  }

  return <></>;
};

const CastMemberCard: FunctionComponent<{
  name: string;
  character?: string | null;
  imageUrl?: string | null;
  url?: string | null;
}> = (props) => {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = props.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  const picture = (
      <div className="relative flex items-center justify-center overflow-hidden border rounded-xl aspect-[4/5] border-neutral-300 dark:border-surface-border bg-neutral-200 dark:bg-[#1e1f22]">
        {props.imageUrl && !imageFailed ? (
          <img
            src={props.imageUrl}
            alt={props.name}
            draggable="false"
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 object-cover w-full h-full"
          />
        ) : (
          <span className="text-2xl font-bold text-neutral-500 dark:text-neutral-400">
            {initials}
          </span>
        )}
      </div>
  );

  return (
    <div className="w-24 text-center shrink-0">
      {props.url ? (
        <a
          href={props.url}
          target="_blank"
          rel="noreferrer"
          title={props.name}
          className="block transition-opacity hover:opacity-85"
        >
          {picture}
        </a>
      ) : (
        picture
      )}
      <div className="mt-2 text-sm font-medium leading-tight">
        {props.name}
      </div>
      {props.character && (
        <div className="mt-0.5 text-xs leading-tight opacity-60">
          {props.character}
        </div>
      )}
    </div>
  );
};

/**
 * Horizontally scrollable cast strip (headshot, name, character).
 * Movies/TV from TMDB credits, anime characters + voice actors
 * from AniList; hidden when the item has no cast data (games,
 * books, or provider had none).
 */
const CastStrip: FunctionComponent<{
  mediaItem: MediaItemDetailsResponse;
}> = (props) => {
  const { mediaItem } = props;

  if (!mediaItem.cast || mediaItem.cast.length === 0) {
    return <></>;
  }

  return (
    <div className="px-4 mt-10 sm:px-6">
      <SectionHeading>
        <Trans>Cast</Trans>
      </SectionHeading>
      <div className="flex gap-4 pb-2 overflow-x-auto">
        {mediaItem.cast.map((member, index) => (
          <CastMemberCard
            key={`${member.name}-${index}`}
            name={member.name}
            character={member.character}
            imageUrl={member.imageUrl}
            url={member.url}
          />
        ))}
      </div>
    </div>
  );
};

/** Horizontally scrollable strip of similar items from the item's
 * metadata provider. Cards reuse GridItem, so they link to the
 * item's details page and offer the usual watchlist / mark-as-seen
 * add flow; already-tracked items show their seen check / watchlist
 * bookmark. Hidden entirely when there are no results or the lookup
 * fails, so it can never break the details page. */
const SimilarStrip: FunctionComponent<{
  mediaItem: MediaItemDetailsResponse;
}> = (props) => {
  const { mediaItem } = props;
  const { items, isLoading, error } = useSimilar(mediaItem.id);

  if (error || (!isLoading && (!items || items.length === 0))) {
    return <></>;
  }

  const heading = isMovie(mediaItem) ? (
    <Trans>Similar movies</Trans>
  ) : isTvShow(mediaItem) ? (
    <Trans>Similar shows</Trans>
  ) : isAnime(mediaItem) ? (
    <Trans>Similar anime</Trans>
  ) : isVideoGame(mediaItem) ? (
    <Trans>Similar games</Trans>
  ) : (
    <Trans>Similar books</Trans>
  );

  return (
    <div className="px-4 mt-10 sm:px-6">
      <h2 className="mb-3 text-lg font-semibold">{heading}</h2>
      {isLoading ? (
        <PosterRowSkeleton count={6} cardClassName="w-32 sm:w-36" />
      ) : (
        <div className="flex gap-4 pb-2 overflow-x-auto">
          {items.map((item) => (
            <div key={item.id} className="w-32 shrink-0 sm:w-36">
              <GridItem
                mediaItem={item}
                appearance={{
                  topBar: {
                    showOnWatchlistIcon: true,
                    showUnwatchedEpisodesCount: true,
                  },
                  showRating: true,
                  showAddToWatchlistAndMarkAsSeenButtons: true,
                }}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const DetailsPage: FunctionComponent = () => {
  const { mediaItemId } = useParams();
  const { mediaItem, isLoading, error } = useDetails(Number(mediaItemId));

  if (isLoading) {
    return (
      <div className="pb-8" role="status">
        <SkeletonBlock className="h-48 rounded-2xl sm:h-64 md:h-80" />
        <div className="relative flex gap-4 px-4 -mt-16 sm:gap-6 sm:px-6 sm:-mt-20 md:-mt-24">
          <SkeletonBlock className="w-28 shrink-0 aspect-[2/3] sm:w-36 md:w-44" />
          <div className="self-end min-w-0 pb-1">
            <SkeletonBlock className="w-56 max-w-full h-8 rounded" />
            <SkeletonBlock className="w-40 max-w-full h-4 mt-2 rounded" />
          </div>
        </div>
        <div className="px-4 mt-8 sm:px-6">
          <SkeletonBlock className="w-full max-w-2xl h-4 rounded" />
          <SkeletonBlock className="w-full max-w-xl h-4 mt-2 rounded" />
          <SkeletonBlock className="w-2/3 max-w-md h-4 mt-2 rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return <>{error}</>;
  }

  const releasedOrUndated =
    hasBeenReleased(mediaItem) || !hasReleaseDate(mediaItem);

  const facts: ReactNode[] = [];
  if (mediaItem.releaseDate) {
    facts.push(parseISO(mediaItem.releaseDate).getFullYear());
  }
  if (mediaItem.runtime > 0) {
    facts.push(
      <FormatDuration
        key="runtime"
        milliseconds={mediaItem.runtime * 60 * 1000}
      />
    );
  }
  if (isAnime(mediaItem) && mediaItem.numberOfEpisodes) {
    facts.push(
      <Plural
        key="episodes"
        value={mediaItem.numberOfEpisodes}
        one="1 episode"
        other="# episodes"
      />
    );
  }
  if (isTvShow(mediaItem) && mediaItem.numberOfSeasons) {
    facts.push(
      <Plural
        key="seasons"
        value={mediaItem.numberOfSeasons}
        one="1 season"
        other="# seasons"
      />
    );
  }
  if (isBook(mediaItem) && mediaItem.numberOfPages) {
    facts.push(
      <Plural
        key="pages"
        value={mediaItem.numberOfPages}
        one="1 page"
        other="# pages"
      />
    );
  }
  if (mediaItem.genres?.length > 0) {
    facts.push([...mediaItem.genres].sort().join(', '));
  }

  const trackingStatus = hasBeenSeenAtLeastOnce(mediaItem)
    ? isBook(mediaItem)
      ? 'Read'
      : isVideoGame(mediaItem)
      ? 'Played'
      : 'Watched'
    : hasProgress(mediaItem)
    ? 'In progress'
    : isOnWatchlist(mediaItem)
    ? 'On watchlist'
    : null;

  const detailRows: ReactNode[] = [];
  if (mediaItem.totalRuntime > 0) {
    detailRows.push(
      <PanelRow key="totalRuntime" label={<Trans>Total runtime</Trans>}>
        <FormatDuration milliseconds={mediaItem.totalRuntime * 60 * 1000} />
      </PanelRow>
    );
  }
  if (mediaItem.platform?.length > 0) {
    detailRows.push(
      <PanelRow
        key="platform"
        label={
          <Plural
            value={mediaItem.platform.length}
            one="Platform"
            other="platforms"
          />
        }
      >
        {[...mediaItem.platform].sort().join(', ')}
      </PanelRow>
    );
  }
  if (mediaItem.network) {
    detailRows.push(
      <PanelRow key="network" label={<Trans>Network</Trans>}>
        {mediaItem.network}
      </PanelRow>
    );
  }
  if (mediaItem.status) {
    detailRows.push(
      <PanelRow key="status" label={<Trans>Status</Trans>}>
        {mediaItem.status}
      </PanelRow>
    );
  }
  if (mediaItem.language) {
    detailRows.push(
      <PanelRow key="language" label={<Trans>Language</Trans>}>
        {mediaItem.language}
      </PanelRow>
    );
  }
  if (mediaItem.authors?.length > 0) {
    detailRows.push(
      <PanelRow
        key="authors"
        label={
          <Plural
            value={mediaItem.authors.length}
            one="Author"
            other="Authors"
          />
        }
      >
        {[...mediaItem.authors].sort().join(', ')}
      </PanelRow>
    );
  }
  if (mediaItem.narrators?.length > 0) {
    detailRows.push(
      <PanelRow
        key="narrators"
        label={
          <Plural
            value={mediaItem.narrators.length}
            one="Narrator"
            other="Narrators"
          />
        }
      >
        {[...mediaItem.narrators].sort().join(', ')}
      </PanelRow>
    );
  }
  if (isTvShow(mediaItem)) {
    if (mediaItem.numberOfEpisodes) {
      detailRows.push(
        <PanelRow key="episodes" label={<Trans>Episodes</Trans>}>
          {mediaItem.numberOfEpisodes}
        </PanelRow>
      );
    }
    if (mediaItem.unseenEpisodesCount > 0) {
      detailRows.push(
        <PanelRow key="unseen" label={<Trans>Unseen episodes</Trans>}>
          {mediaItem.unseenEpisodesCount}
        </PanelRow>
      );
    }
  }
  detailRows.push(
    <PanelRow key="source" label={<Trans>Source</Trans>}>
      {mediaItem.source}
    </PanelRow>
  );

  return (
    <div className="pb-8" style={{ overflowX: 'clip' }}>
      <Hero mediaItem={mediaItem} />

      {/* Poster overlapping the hero, title/facts/rating beside it */}
      <div className="relative flex gap-4 px-4 -mt-16 sm:gap-6 sm:px-6 sm:-mt-20 md:-mt-24">
        <div className="w-28 shrink-0 sm:w-36 md:w-44">
          <Poster
            src={mediaItem.poster}
            mediaType={mediaItem.mediaType}
            itemMediaType={mediaItem.mediaType}
          />
        </div>
        <div className="self-end min-w-0 pb-1">
          <h1 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-2xl font-bold leading-tight break-words sm:text-3xl md:text-4xl">
            <span className="min-w-0">{mediaItem.title}</span>
            <a
              href={externalSearchLink(mediaItem).href}
              target="_blank"
              rel="noreferrer"
              title={externalSearchLink(mediaItem).label}
              aria-label={externalSearchLink(mediaItem).label}
              className="inline-flex items-center justify-center shrink-0 w-8 h-8 rounded-lg border border-neutral-300 bg-neutral-100 text-neutral-800 hover:bg-neutral-200 dark:border-[#2c2d31] dark:bg-[#1f2023] dark:text-neutral-100 dark:hover:bg-[#26272c]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                className="w-[17px] h-[17px]"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.8-3.8" />
              </svg>
            </a>
          </h1>
          {(facts.length > 0 || mediaItem.contentRating) && (
            <div className="mt-1 text-sm opacity-70">
              {facts.map((fact, index) => (
                <span key={index}>
                  {index > 0 && <span className="mx-1.5">·</span>}
                  {fact}
                </span>
              ))}
              {mediaItem.contentRating && (
                <span className="inline-block px-[7px] py-px ml-2 align-middle text-[13px] font-bold tracking-wide border-[1.5px] border-current rounded">
                  {mediaItem.contentRating}
                </span>
              )}
            </div>
          )}
          {releasedOrUndated && (
            <div className="mt-2">
              <BadgeRating mediaItem={mediaItem} />
            </div>
          )}
        </div>
      </div>

      {/* Two-column body: overview + actions | tracking/details panels */}
      <div className="grid gap-8 px-4 mt-6 sm:px-6 md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {mediaItem.overview && (
            <p className="leading-relaxed whitespace-pre-wrap opacity-95">
              {mediaItem.overview}
            </p>
          )}

          <div className="flex flex-wrap items-start gap-3 mt-5">
            {releasedOrUndated && (
              <>
                <AddToSeenHistoryButton mediaItem={mediaItem} />
                {hasBeenSeenAtLeastOnce(mediaItem) && (
                  <RemoveFromSeenHistoryButton mediaItem={mediaItem} />
                )}
              </>
            )}

            {isOnWatchlist(mediaItem) ? (
              <RemoveFromWatchlistButton mediaItem={mediaItem} />
            ) : (
              <AddToWatchlistButton mediaItem={mediaItem} />
            )}

            <AddToListButtonWithModal mediaItemId={mediaItem.id} />

            {mediaItem.mediaType === 'tv' && (
              <Link
                to={`/seasons/${mediaItem.id}`}
                className="text-green-600 dark:text-green-400 btn"
              >
                <Trans>Episodes page</Trans>
              </Link>
            )}

            {releasedOrUndated && !isTvShow(mediaItem) && (
              <>
                {!hasProgress(mediaItem) && (
                  <div
                    className="text-sm btn"
                    onClick={async () => {
                      addToProgress({
                        mediaItemId: mediaItem.id,
                        progress: 0,
                      });
                    }}
                  >
                    {isMovie(mediaItem) && <Trans>I am watching it</Trans>}
                    {isBook(mediaItem) && <Trans>I am reading it</Trans>}
                    {isAnime(mediaItem) && <Trans>I am watching it</Trans>}
                    {isVideoGame(mediaItem) && <Trans>I am playing it</Trans>}
                  </div>
                )}

                {hasProgress(mediaItem) && (
                  <div
                    className="text-sm btn"
                    onClick={async () => {
                      addToProgress({
                        mediaItemId: mediaItem.id,
                        progress: 1,
                      });
                    }}
                  >
                    {isMovie(mediaItem) && (
                      <Trans>I finished watching it</Trans>
                    )}
                    {isBook(mediaItem) && <Trans>I finished reading it</Trans>}
                    {isAnime(mediaItem) && (
                      <Trans>I finished watching it</Trans>
                    )}
                    {isVideoGame(mediaItem) && (
                      <Trans>I finished playing it</Trans>
                    )}
                  </div>
                )}

                <SetProgressButton mediaItem={mediaItem} />
              </>
            )}

            {canMetadataBeUpdated(mediaItem) && (
              <UpdateMetadataButton mediaItem={mediaItem} />
            )}
          </div>

          {hasProgress(mediaItem) && !isTvShow(mediaItem) && (
            <div className="mt-3">
              <Trans>Progress</Trans>: {Math.round(mediaItem.progress * 100)}%
            </div>
          )}

          {(isMovie(mediaItem) || isTvShow(mediaItem)) && (
            <div className="pt-4">
              <WhereToWatchComponent mediaItem={mediaItem} />
            </div>
          )}

          {mediaItem.userRating?.review && (
            <div className="mt-5">
              <Review userRating={mediaItem.userRating} />
            </div>
          )}

          <UpNextCard mediaItem={mediaItem} />
        </div>

        <div className="flex flex-col gap-4">
          <Panel title={<Trans>Your tracking</Trans>}>
            {trackingStatus && (
              <PanelRow label={<Trans>Status</Trans>}>
                {trackingStatus}
              </PanelRow>
            )}
            {mediaItem.userRating?.rating && (
              <PanelRow label={<Trans>Your rating</Trans>}>
                <span className="tracking-widest">
                  {'★'.repeat(mediaItem.userRating.rating)}
                  <span className="opacity-30">
                    {'★'.repeat(5 - mediaItem.userRating.rating)}
                  </span>
                </span>
              </PanelRow>
            )}
            {hasProgress(mediaItem) && (
              <PanelRow label={<Trans>Progress</Trans>}>
                {Math.round(mediaItem.progress * 100)}%
              </PanelRow>
            )}
            {mediaItem.lastSeenAt > 0 && (
              <PanelRow
                label={
                  isBook(mediaItem) ? (
                    <Trans>Last read</Trans>
                  ) : isVideoGame(mediaItem) ? (
                    <Trans>Last played</Trans>
                  ) : (
                    <Trans>Last seen</Trans>
                  )
                }
              >
                {new Date(mediaItem.lastSeenAt).toLocaleDateString()}
              </PanelRow>
            )}
            {mediaItem.seenHistory?.length > 0 && (
              <PanelRow
                label={
                  isBook(mediaItem) ? (
                    <Trans>Times read</Trans>
                  ) : isVideoGame(mediaItem) ? (
                    <Trans>Times played</Trans>
                  ) : (
                    <Trans>Times seen</Trans>
                  )
                }
              >
                {mediaItem.seenHistory.length}
              </PanelRow>
            )}
            {mediaItem.releaseDate && (
              <PanelRow label={<Trans>Release date</Trans>}>
                {parseISO(mediaItem.releaseDate).toLocaleDateString()}
              </PanelRow>
            )}
            {!trackingStatus &&
              !mediaItem.userRating?.rating &&
              !hasProgress(mediaItem) &&
              !(mediaItem.lastSeenAt > 0) &&
              !(mediaItem.seenHistory?.length > 0) &&
              !mediaItem.releaseDate && (
                <div className="py-2 text-sm opacity-60">
                  <Trans>Not tracked yet</Trans>
                </div>
              )}
            {mediaItem.seenHistory?.length > 0 && (
              <div className="pt-3">
                <Link
                  to={`/seen-history/${mediaItem.id}`}
                  className="text-sm underline"
                >
                  {isBook(mediaItem) && <Trans>Read history</Trans>}
                  {(isMovie(mediaItem) ||
                    isTvShow(mediaItem) ||
                    isAnime(mediaItem)) && <Trans>Seen history</Trans>}
                  {isVideoGame(mediaItem) && <Trans>Played history</Trans>}
                </Link>
              </div>
            )}
          </Panel>

          <Panel title={<Trans>Details</Trans>}>
            {detailRows}
            <div className="pt-3">
              <ExternalLinks mediaItem={mediaItem} />
            </div>
          </Panel>
        </div>
      </div>

      {/* TV episode pointers, below the two-column body */}
      <div className="px-4 sm:px-6">
        {mediaItem.upcomingEpisode && (
          <div className="mt-6 font-bold">
            <Trans>Next episode</Trans>{' '}
            {mediaItem.upcomingEpisode.releaseDate && (
              <RelativeTime
                to={parseISO(mediaItem.upcomingEpisode.releaseDate)}
              />
            )}
            : {formatEpisodeNumber(mediaItem.upcomingEpisode)}{' '}
            {mediaItem.upcomingEpisode.title}
          </div>
        )}
      </div>

      <CastStrip mediaItem={mediaItem} />
      <SimilarStrip mediaItem={mediaItem} />
    </div>
  );
};

export const AddToWatchlistButton: FunctionComponent<{
  mediaItem: MediaItemItemsResponse;
  season?: TvSeason;
  episode?: TvEpisode;
}> = (props) => {
  const { mediaItem, season, episode } = props;

  return (
    <div
      className="text-sm btn-blue "
      onClick={() =>
        addToWatchlist({
          mediaItem,
          season,
          episode,
        })
      }
    >
      <Trans>Add to watchlist</Trans>
    </div>
  );
};

export const RemoveFromWatchlistButton: FunctionComponent<{
  mediaItem: MediaItemItemsResponse;
  season?: TvSeason;
  episode?: TvEpisode;
}> = (props) => {
  const { mediaItem, season, episode } = props;

  return (
    <div
      className="text-sm btn-red"
      onClick={() =>
        removeFromWatchlist({
          mediaItem,
          season,
          episode,
        })
      }
    >
      <Trans>Remove from watchlist</Trans>
    </div>
  );
};

const UpdateMetadataButton: FunctionComponent<{
  mediaItem: MediaItemItemsResponse;
}> = (props) => {
  const { mediaItem } = props;

  const { updateMetadata, isLoading, isError } = useUpdateMetadata(
    mediaItem.id
  );

  return (
    <button
      className="text-sm btn"
      onClick={() => updateMetadata()}
      disabled={isLoading}
    >
      <Trans>Update metadata</Trans>
    </button>
  );
};

const SetProgressButton: FunctionComponent<{
  mediaItem: MediaItemDetailsResponse;
}> = (props) => {
  const { mediaItem } = props;

  return (
    <Modal
      openModal={(openModal) => (
        <div className="text-sm text-green-500 btn" onClick={() => openModal()}>
          <Trans>Set progress</Trans>
        </div>
      )}
    >
      {(closeModal) => (
        <SetProgressComponent mediaItem={mediaItem} closeModal={closeModal} />
      )}
    </Modal>
  );
};

