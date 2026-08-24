import type { ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

export type DatabaseVersionKind = 'seeded' | 'branded';
export type DatabaseVersionSort = 'newest' | 'oldest';

interface DatabaseVersionListProps<T> {
  kind: DatabaseVersionKind;
  versions: T[];
  expanded: boolean;
  filter: string;
  sort: DatabaseVersionSort;
  showAll: boolean;
  accessibilityName: string;
  collapsedItemCount?: number;
  pageSize?: number;
  alwaysVisibleVersions?: T[];
  borderColor: string;
  backgroundColor: string;
  textColor: string;
  mutedColor: string;
  getKey: (version: T) => string;
  getVersion: (version: T) => string;
  getUpdatedAt: (version: T) => string | null | undefined;
  getFoodCount?: (version: T) => number | undefined;
  getSearchValues?: (version: T) => string[];
  renderVersion: (version: T) => ReactNode;
  onExpandedChange?: (expanded: boolean) => void;
  onFilterChange?: (filter: string) => void;
  onSortChange?: (sort: DatabaseVersionSort) => void;
  onShowAllChange?: (showAll: boolean) => void;
}

const releaseDateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function releaseTime<T>(version: T, getUpdatedAt: (version: T) => string | null | undefined) {
  const updatedAt = getUpdatedAt(version);
  if (!updatedAt) return null;
  const parsed = Date.parse(updatedAt);
  return Number.isFinite(parsed) ? parsed : null;
}

export function filterAndSortDatabaseVersions<T>(
  versions: T[],
  filter: string,
  sort: DatabaseVersionSort,
  selectors: Pick<
    DatabaseVersionListProps<T>,
    'getVersion' | 'getUpdatedAt' | 'getFoodCount' | 'getSearchValues'
  >
): T[] {
  const query = filter.trim().toLocaleLowerCase();
  const filtered = query
    ? versions.filter((version) => {
        const timestamp = releaseTime(version, selectors.getUpdatedAt);
        const foodCount = selectors.getFoodCount?.(version);
        return [
          selectors.getVersion(version),
          selectors.getUpdatedAt(version) ?? '',
          timestamp === null ? '' : releaseDateFormatter.format(timestamp),
          foodCount === undefined ? '' : String(foodCount),
          foodCount === undefined ? '' : foodCount.toLocaleString(),
          ...(selectors.getSearchValues?.(version) ?? []),
        ].some((value) => value.toLocaleLowerCase().includes(query));
      })
    : versions;

  return [...filtered].sort((a, b) => {
    const aTime = releaseTime(a, selectors.getUpdatedAt);
    const bTime = releaseTime(b, selectors.getUpdatedAt);
    let newestFirst: number;
    if (aTime !== null && bTime !== null) newestFirst = bTime - aTime;
    else if (aTime !== null) newestFirst = -1;
    else if (bTime !== null) newestFirst = 1;
    else {
      newestFirst = selectors
        .getVersion(b)
        .localeCompare(selectors.getVersion(a), undefined, { numeric: true });
    }
    return sort === 'newest' ? newestFirst : -newestFirst;
  });
}

export function DatabaseVersionList<T>({
  kind,
  versions,
  expanded,
  filter,
  sort,
  showAll,
  accessibilityName,
  collapsedItemCount = 0,
  pageSize = 5,
  alwaysVisibleVersions = [],
  borderColor,
  backgroundColor,
  textColor,
  mutedColor,
  getKey,
  getVersion,
  getUpdatedAt,
  getFoodCount,
  getSearchValues,
  renderVersion,
  onExpandedChange,
  onFilterChange,
  onSortChange,
  onShowAllChange,
}: DatabaseVersionListProps<T>) {
  if (versions.length === 0) return null;

  const newestFilteredVersions = filterAndSortDatabaseVersions(versions, filter, 'newest', {
    getVersion,
    getUpdatedAt,
    getFoodCount,
    getSearchValues,
  });
  const hasMultipleVersions = versions.length > 1;
  const hasManyVersions = versions.length > pageSize;
  const boundedVersions =
    hasManyVersions && !showAll
      ? newestFilteredVersions.slice(0, pageSize)
      : newestFilteredVersions;
  const pagedVersions = sort === 'newest' ? boundedVersions : [...boundedVersions].reverse();
  const normallyVisibleVersions = expanded
    ? pagedVersions
    : newestFilteredVersions.slice(0, collapsedItemCount);
  const visibleKeys = new Set(normallyVisibleVersions.map(getKey));
  const visibleVersions = [
    ...normallyVisibleVersions,
    ...alwaysVisibleVersions.filter((version) => !visibleKeys.has(getKey(version))),
  ];
  const noun = kind === 'seeded' ? 'seed versions' : 'versions';

  return (
    <>
      {hasMultipleVersions || collapsedItemCount === 0 ? (
        <Pressable
          onPress={() => onExpandedChange?.(!expanded)}
          className="rounded-xl px-3 py-2 items-center border"
          style={{ borderColor }}
          accessibilityRole="button"
          accessibilityLabel={`${expanded ? 'Hide' : 'Browse'} ${accessibilityName}`}
          accessibilityState={{ expanded }}
        >
          <Text className="text-sm font-semibold" style={{ color: textColor }}>
            {expanded
              ? `Hide ${noun}`
              : `Browse ${kind === 'seeded' ? 'seed versions' : `${versions.length} versions`}`}
          </Text>
        </Pressable>
      ) : null}
      {expanded && hasManyVersions ? (
        <View className="mb-2">
          <TextInput
            value={filter}
            onChangeText={onFilterChange}
            placeholder="Filter versions"
            placeholderTextColor={mutedColor}
            className="rounded-xl border px-3 py-2 text-sm mb-2"
            style={{ borderColor, backgroundColor, color: textColor }}
            accessibilityLabel={`Filter ${accessibilityName}`}
          />
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => onSortChange?.(sort === 'newest' ? 'oldest' : 'newest')}
              className="rounded-xl px-3 py-2 flex-1 items-center border"
              style={{ borderColor }}
              accessibilityRole="button"
              accessibilityLabel={`Sort ${accessibilityName} ${sort === 'newest' ? 'oldest first' : 'newest first'}`}
            >
              <Text className="text-xs font-semibold" style={{ color: textColor }}>
                {sort === 'newest' ? 'Newest first' : 'Oldest first'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onShowAllChange?.(!showAll)}
              className="rounded-xl px-3 py-2 flex-1 items-center border"
              style={{ borderColor }}
              accessibilityRole="button"
              accessibilityLabel={`${showAll ? `Show latest ${pageSize}` : 'Show all'} ${accessibilityName}`}
            >
              <Text className="text-xs font-semibold" style={{ color: textColor }}>
                {showAll ? `Show latest ${pageSize}` : 'Show all'}
              </Text>
            </Pressable>
          </View>
          <View
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${visibleVersions.length} of ${newestFilteredVersions.length} ${accessibilityName} shown, sorted ${sort} first`}
          >
            <Text className="text-xs mt-2" style={{ color: mutedColor }}>
              Showing {visibleVersions.length} of {newestFilteredVersions.length} ·{' '}
              {sort === 'newest' ? 'Newest first' : 'Oldest first'}
            </Text>
          </View>
        </View>
      ) : null}
      {visibleVersions.map((version) => (
        <View key={getKey(version)}>{renderVersion(version)}</View>
      ))}
    </>
  );
}
