import React, { FunctionComponent } from 'react';
import clsx from 'clsx';

/** Shimmering placeholder block. `motion-safe:` keeps it static
 * for users who prefer reduced motion. */
export const SkeletonBlock: FunctionComponent<{ className?: string }> = (
  props
) => (
  <div
    aria-hidden="true"
    className={clsx(
      'rounded-xl bg-neutral-300/70 dark:bg-surface motion-safe:animate-pulse',
      props.className
    )}
  />
);

/** One poster-shaped placeholder with title/year bars under it,
 * matching a GridItem card's footprint. */
export const PosterSkeleton: FunctionComponent<{
  className?: string;
}> = (props) => (
  <div aria-hidden="true" className={props.className}>
    <SkeletonBlock className="w-full aspect-[2/3] border border-transparent dark:border-surface-border" />
    <SkeletonBlock className="w-1/3 h-3 mt-2 rounded" />
    <SkeletonBlock className="w-4/5 h-4 mt-1.5 rounded" />
  </div>
);

/** Horizontal row of poster skeletons (home segments, similar
 * strip) so the layout doesn't jump when items land. */
export const PosterRowSkeleton: FunctionComponent<{
  count?: number;
  cardClassName?: string;
}> = (props) => (
  <div className="flex gap-4 pb-2 overflow-x-hidden" role="status">
    {Array.from({ length: props.count ?? 6 }).map((_, index) => (
      <PosterSkeleton
        key={index}
        className={clsx('shrink-0', props.cardClassName || 'w-40')}
      />
    ))}
  </div>
);

/** Grid of poster skeletons for the paginated items grid; the
 * `item` class gives each cell the grid's column width/margins. */
export const GridSkeleton: FunctionComponent<{ count?: number }> = (
  props
) => (
  <>
    {Array.from({ length: props.count ?? 12 }).map((_, index) => (
      <PosterSkeleton key={index} className="item pb-4" />
    ))}
  </>
);
