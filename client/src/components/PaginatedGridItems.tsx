import React, {
  FormEventHandler,
  FunctionComponent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import clsx from 'clsx';
import { Link, useSearchParams } from 'react-router-dom';
import { Plural, t, Trans } from '@lingui/macro';

import { useSearch } from 'src/api/search';
import { Items } from 'mediatracker-api';
import { useItems } from 'src/api/items';
import { GridItemAppearanceArgs, GridItem } from 'src/components/GridItem';
import { useOrderByComponent } from 'src/components/OrderBy';
import { useFilterBy } from 'src/components/FilterBy';

const Search: FunctionComponent<{
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onClear: () => void;
}> = (props) => {
  const { value, onChange, onSubmit, onClear } = props;

  const onFormSubmit: FormEventHandler = (e) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <form onSubmit={onFormSubmit} className="flex justify-center w-full mb-6">
      <input
        type="text"
        value={value}
        placeholder={t`Filter your library… (Enter to search online)`}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onClear();
          }
        }}
        className="w-full"
      />

      <button className="px-4 ml-2 transition-shadow duration-100 hover:shadow hover:shadow-indigo-500/50">
        <Trans>Search</Trans>
      </button>
    </form>
  );
};

export const Pagination: FunctionComponent<{
  numberOfPages: number;
  page: number;
  setPage: (value: number) => void;
}> = (props) => {
  const { numberOfPages, page, setPage } = props;

  return (
    <div className="flex flex-wrap justify-center w-full my-3">
      {Array.from(new Array(numberOfPages).keys())
        .map((value) => value + 1)
        .map((_page) => (
          <div
            key={_page}
            className={clsx(
              'm-2 px-2 py-1 bg-red-500 rounded cursor-pointer select-none ',
              {
                'bg-blue-500': _page === page,
              }
            )}
            onClick={() => setPage(_page)}
          >
            {_page}
          </div>
        ))}
    </div>
  );
};

export const PaginatedGridItems: FunctionComponent<{
  args: Omit<Items.Paginated.RequestQuery, 'page' | 'filter'>;
  showSortOrderControls?: boolean;
  showSearch?: boolean;
  gridItemAppearance?: GridItemAppearanceArgs;
}> = (props) => {
  const { args, showSortOrderControls, showSearch, gridItemAppearance } = props;

  const [searchParams, setSearchParams] = useSearchParams();

  // Typing filters the library (server-side title filter on the items
  // query, so it covers every page, not just the loaded one). The
  // provider/online search only runs when a query is submitted with
  // Enter (or the Search button), or restored from ?search= on load.
  const initialSearch = searchParams.get('search') || '';
  const [textInputValue, setTextInputValue] = useState(initialSearch);
  const [submittedSearch, setSubmittedSearch] = useState<string | null>(
    initialSearch.trim() ? initialSearch : null
  );
  const [debouncedFilter, setDebouncedFilter] = useState('');

  useEffect(() => {
    const timeout = setTimeout(
      () => setDebouncedFilter(textInputValue.trim()),
      200
    );
    return () => clearTimeout(timeout);
  }, [textInputValue]);

  const [page, _setPage] = useState(Number(searchParams?.get('page')) || 1);

  const { orderBy, sortOrder, OrderByComponent } = useOrderByComponent({
    sortOrder: args.sortOrder,
    orderBy: args.orderBy,
    mediaType: args.mediaType,
  });
  const { filter: filterBy, FilterByComponent } =
    useFilterBy(args.mediaType);

  useEffect(() => {
    if (page !== 1) {
      setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderBy, sortOrder, JSON.stringify(filterBy)]);

  useEffect(() => {
    _setPage(1);
  }, [debouncedFilter]);

  const mainContainerRef = useRef<HTMLDivElement>();

  const setPage = useCallback(
    (value: number) => {
      _setPage(value);
      window.document.body.scrollIntoView({ behavior: 'auto' });

      if (value === 1) {
        setSearchParams(
          Object.fromEntries(
            Array.from(searchParams.entries()).filter(
              ([name]) => name !== 'page'
            )
          )
        );
      } else {
        setSearchParams({
          ...Object.fromEntries(searchParams.entries()),
          page: value.toString(),
        });
      }
    },
    [searchParams, setSearchParams]
  );

  const {
    isLoading: isLoadingItems,
    items,
    numberOfPages,
    numberOfItemsTotal,
  } = useItems({
    ...args,
    ...filterBy,
    filter:
      showSearch && !submittedSearch && debouncedFilter
        ? debouncedFilter
        : undefined,
    page: page,
    orderBy: orderBy,
    sortOrder: sortOrder,
  });

  const {
    items: searchResult,
    isLoading: isLoadingSearchResult,
    search,
  } = useSearch();

  const stripSearchParam = useCallback(() => {
    setSearchParams(
      Object.fromEntries(
        Array.from(searchParams.entries()).filter(
          ([name]) => name !== 'search'
        )
      )
    );
  }, [searchParams, setSearchParams]);

  const onTextChange = (value: string) => {
    setTextInputValue(value);
    // Typing after a submitted online search switches back to
    // filtering the library.
    if (submittedSearch !== null) {
      setSubmittedSearch(null);
      stripSearchParam();
    }
  };

  const onClearSearch = () => {
    setTextInputValue('');
    if (submittedSearch !== null) {
      setSubmittedSearch(null);
      stripSearchParam();
    }
  };

  const onSubmitSearch = () => {
    const query = textInputValue.trim();
    if (!query) {
      return;
    }
    setSubmittedSearch(query);
  };

  useEffect(() => {
    if (submittedSearch) {
      setSearchParams({
        ...Object.fromEntries(
          Array.from(searchParams.entries()).filter(
            ([name]) => name !== 'page'
          )
        ),
        search: submittedSearch,
      });
      search({ mediaType: args.mediaType, query: submittedSearch });
      _setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [args.mediaType, submittedSearch]);

  const isLoading =
    isLoadingItems || (submittedSearch !== null && isLoadingSearchResult);
  const noItems =
    !isLoading &&
    !submittedSearch &&
    !debouncedFilter &&
    items?.length === 0;

  return (
    <>
      <div className="flex justify-center w-full" ref={mainContainerRef}>
        <div className="flex flex-row flex-wrap items-grid">
          <div className="mb-1 header">
            {showSearch && args.mediaType && (
              <Search
                value={textInputValue}
                onChange={onTextChange}
                onSubmit={onSubmitSearch}
                onClear={onClearSearch}
              />
            )}

            {showSearch && noItems ? (
              <div className="flex ali">
                <Trans>
                  Search for items or&nbsp;
                  <Link to="/import" className="link">
                    import
                  </Link>
                </Trans>
              </div>
            ) : (
              <>
                {!isLoading && (
                  <div className="flex">
                    <div>
                      {submittedSearch ? (
                        <Plural
                          value={searchResult?.length}
                          one={
                            <Trans>
                              Found # item for query &quot;
                              <strong>{submittedSearch}</strong>&quot;
                            </Trans>
                          }
                          other={
                            <Trans>
                              Found # items for query &quot;
                              <strong>{submittedSearch}</strong>&quot;
                            </Trans>
                          }
                        />
                      ) : (
                        <Plural
                          value={numberOfItemsTotal}
                          one="1 item"
                          other="# items"
                        />
                      )}
                    </div>

                    {showSortOrderControls && !submittedSearch && (
                      <>
                        <div className="flex ml-auto">
                          <FilterByComponent />
                        </div>
                        &nbsp;
                        <div className="">
                          <OrderByComponent />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          {isLoading ? (
            <div className="flex flex-col items-center w-full">
              <div className="">
                <Trans>Loading</Trans>
              </div>
            </div>
          ) : (
            <>
              {(submittedSearch ? searchResult : items)?.map((mediaItem) => (
                <GridItem
                  key={mediaItem.id}
                  mediaType={args.mediaType}
                  mediaItem={mediaItem}
                  appearance={{
                    ...gridItemAppearance,
                    showAddToWatchlistAndMarkAsSeenButtons:
                      Boolean(submittedSearch),
                  }}
                />
              ))}
              <div className="footer">
                {!submittedSearch &&
                  items &&
                  !isLoadingItems &&
                  numberOfPages > 1 && (
                    <Pagination
                      numberOfPages={numberOfPages}
                      page={page}
                      setPage={setPage}
                    />
                  )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};
