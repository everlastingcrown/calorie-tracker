import { useBrandedDatabaseInstallStore } from '@/stores/brandedDatabaseInstallStore';
import { useBrandedDatabaseInstallLeaveGuard } from '@/hooks/useBrandedDatabaseInstallLeaveGuard';
import { notifyDatasetApplied } from '@/stores/inAppNotificationStore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  InteractionManager,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePreventRemove } from '@react-navigation/native';
import {
  DatabaseVersionList,
  filterAndSortDatabaseVersions,
  type DatabaseVersionSort,
} from '@/components/DatabaseVersionList';
import type { FoodSourceAttribution } from '@/data/foodAttribution';
import { BUNDLED_FOOD_SEED_DATABASE_ID } from '@/data/foodSeedMetadata';
import { foodSourceAttributions } from '@/data/foodAttribution';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useSlowInstallMessage } from '@/hooks/useSlowInstallMessage';
import {
  BrandedFoodDatabaseService,
  isBrandedFoodDatabaseInstallCancelledError,
  type BrandedFoodDatabaseManifestItem,
  type BrandedFoodDatabaseProgress,
} from '@/services/food-database';
import {
  foodSeedVersionsNewestFirst,
  FoodSeedVersionService,
  isFoodSeedVersionSupported,
  type FoodSeedVersion,
} from '@/services/food-seed/FoodSeedVersionService';
import { refreshStoresAfterDatasetCommit } from '@/stores/refreshAfterDatasetCommit';
import { usePreferencesStore, type DatasetUpdateStrategy } from '@/stores/preferencesStore';
import type { InstalledFoodDatabase } from '@/types';
import { foodDatabaseVersionLabel } from '@/utils/foodDatabaseVersionLabel';
import {
  formatInstallProgressDetail,
  formatInstallProgressLabel,
  isDownloadComplete,
  progressPercent,
  showInstallActivityIndicator,
} from '@/utils/brandedFoodDatabaseProgress';

interface DataSourcesScreenProps {
  attributions?: FoodSourceAttribution[];
  brandedDatabaseService?: BrandedFoodDatabaseService;
  foodSeedVersionService?: FoodSeedVersionService;
  onBack?: () => void;
  updateDatabaseIds?: string[];
}

interface DataSourcesScreenContentProps {
  datasetUpdateStrategy?: DatasetUpdateStrategy;
  onDatasetUpdateStrategyChange?: (strategy: DatasetUpdateStrategy) => void;
  attributions: FoodSourceAttribution[];
  availableDatabases: BrandedFoodDatabaseManifestItem[];
  databaseError: string | null;
  databaseInstallErrors?: Record<string, string>;
  installProgress: BrandedFoodDatabaseProgress | null;
  installedDatabases: InstalledFoodDatabase[];
  installingDatabaseId: string | null;
  removingDatabaseId?: string | null;
  removalStatus?: DatabaseRemovalStatus | null;
  showSlowInstallMessage?: boolean;
  loadingDatabases: boolean;
  refreshingDatabases?: boolean;
  databaseManifestUpdatedAt?: string | null;
  loadingSeedVersions?: boolean;
  refreshingSeedVersions?: boolean;
  seedIndexUpdatedAt?: string | null;
  installingSeedVersionId?: string | null;
  seedVersionError?: string | null;
  seedVersions?: FoodSeedVersion[];
  latestVerifiedSeedVersionId?: string | null;
  selectedSeedVersionId?: string | null;
  seedVersionFilter?: string;
  seedVersionSort?: DatabaseVersionSort;
  showAllSeedVersions?: boolean;
  expandedBrandedDatabaseIds?: string[];
  brandedDatabaseVersionFilters?: Record<string, string>;
  brandedDatabaseVersionSorts?: Record<string, BrandedDatabaseVersionSort>;
  showAllBrandedDatabaseVersionIds?: string[];
  showAllDatabases?: boolean;
  showSeedVersions?: boolean;
  showTechnicalDetails?: boolean;
  onShowTechnicalDetailsChange?: (show: boolean) => void;
  userCountryCode?: string | null;
  onBack?: () => void;
  onOpenLink?: (url: string) => void;
  onCancelInstall: () => void;
  onInstallDatabase: (database: BrandedFoodDatabaseManifestItem) => void;
  onRemoveDatabase: (database: InstalledFoodDatabase) => void;
  onRetryDatabases: () => void;
  onRefreshDatabases?: () => void;
  onRefreshSeedVersions?: () => void;
  onSelectSeedVersion?: (version: FoodSeedVersion) => void;
  onSeedVersionFilterChange?: (filter: string) => void;
  onSeedVersionSortChange?: (sort: DatabaseVersionSort) => void;
  onShowAllSeedVersionsChange?: (showAll: boolean) => void;
  onToggleBrandedDatabaseVersions?: (databaseId: string) => void;
  onBrandedDatabaseVersionFilterChange?: (databaseId: string, filter: string) => void;
  onBrandedDatabaseVersionSortChange?: (
    databaseId: string,
    sort: BrandedDatabaseVersionSort
  ) => void;
  onShowAllBrandedDatabaseVersionsChange?: (databaseId: string, showAll: boolean) => void;
  onShowAllDatabasesChange?: (showAllDatabases: boolean) => void;
  onShowSeedVersionsChange?: (showSeedVersions: boolean) => void;
}

export interface DatabaseRemovalStatus {
  type: 'success' | 'error';
  message: string;
}

export type BrandedDatabaseVersionSort = DatabaseVersionSort;

export interface BrandedFoodDatabaseGroup {
  id: string;
  countryCode: string;
  countryName: string;
  versions: BrandedFoodDatabaseManifestItem[];
}

function SmoothProgressFill({ percent }: { percent: number }) {
  const [animatedPercent] = useState(() => new Animated.Value(percent));

  useEffect(() => {
    Animated.timing(animatedPercent, {
      toValue: percent,
      duration: 100,
      useNativeDriver: false,
    }).start();
  }, [animatedPercent, percent]);

  return (
    <Animated.View
      className="h-2 rounded-full"
      style={{
        backgroundColor: '#10b981',
        width: animatedPercent.interpolate({
          inputRange: [0, 100],
          outputRange: ['0%', '100%'],
        }),
      }}
    />
  );
}

const seedRunAtFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
});

const databaseReleaseDateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
});

function formatSeedRunAt(runAt: string): string {
  return seedRunAtFormatter.format(new Date(runAt));
}

function formatBytes(sizeBytes?: number): string | null {
  if (!sizeBytes || sizeBytes <= 0) return null;
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  const kb = sizeBytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 10 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

export function isBrandedDatabaseDowngrade(
  selected: BrandedFoodDatabaseManifestItem,
  installed: InstalledFoodDatabase | undefined
): boolean {
  if (!installed || selected.version === installed.version) return false;
  const selectedTime = selected.updatedAt ? Date.parse(selected.updatedAt) : Number.NaN;
  const installedTime = Date.parse(installed.updatedAt);
  if (Number.isFinite(selectedTime) && Number.isFinite(installedTime)) {
    return selectedTime < installedTime;
  }
  return selected.version.localeCompare(installed.version, undefined, { numeric: true }) < 0;
}

function brandedDatabaseOptionId(
  database: Pick<BrandedFoodDatabaseManifestItem, 'id' | 'version'>
) {
  return `${database.id}:${database.version}`;
}

function confirmBrandedDatabaseDowngrade(
  selected: BrandedFoodDatabaseManifestItem,
  installed: InstalledFoodDatabase
): Promise<boolean> {
  const message = `Version ${foodDatabaseVersionLabel(selected.version)}${selected.updatedAt ? ` (${formatManifestUpdatedAt(selected.updatedAt)})` : ''} is older than installed version ${foodDatabaseVersionLabel(installed.version)} (${formatManifestUpdatedAt(installed.updatedAt)}). Your diary, custom foods, and settings will be kept. Continue?`;
  if (typeof globalThis.confirm === 'function') {
    return Promise.resolve(globalThis.confirm(message));
  }
  return new Promise((resolve) => {
    Alert.alert('Use older database version?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Use older version', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

export function confirmBrandedDatabaseRemoval(database: InstalledFoodDatabase): Promise<boolean> {
  const message = `Foods from the ${database.countryName} database that are already used in diary entries or saved meals will be kept so those records continue to work. All other foods from this database will be removed.`;
  if (typeof globalThis.confirm === 'function') {
    return Promise.resolve(globalThis.confirm(message));
  }
  return new Promise((resolve) => {
    Alert.alert('Remove branded food database?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Remove database', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

function normaliseCountryCode(countryCode: string | null | undefined): string | null {
  const normalised = countryCode?.trim().toUpperCase();
  return normalised && /^[A-Z]{2}$/.test(normalised) ? normalised : null;
}

export function scheduleDataSourcesLoad(load: () => void, platform = Platform.OS) {
  if (platform === 'web') {
    load();
    return { cancel: () => undefined };
  }
  return InteractionManager.runAfterInteractions(load);
}

export function mergeExpandedDatabaseIds(
  expandedDatabaseIds: string[],
  updateDatabaseIds: string[]
): string[] {
  const missingDatabaseIds = updateDatabaseIds.filter(
    (databaseId) =>
      databaseId !== BUNDLED_FOOD_SEED_DATABASE_ID && !expandedDatabaseIds.includes(databaseId)
  );
  return missingDatabaseIds.length > 0
    ? [...expandedDatabaseIds, ...missingDatabaseIds]
    : expandedDatabaseIds;
}

export async function loadFoodSeedVersionOptions(
  service: Pick<FoodSeedVersionService, 'fetchIndex'>,
  options: Parameters<FoodSeedVersionService['fetchIndex']>[0] = {}
): Promise<{
  versions: FoodSeedVersion[];
  latestVerifiedVersionId: string | null;
  updatedAt: string;
}> {
  const index = await service.fetchIndex(options);
  return {
    versions: foodSeedVersionsNewestFirst(index),
    latestVerifiedVersionId: index.latestVerified,
    updatedAt: index.updatedAt,
  };
}

function formatManifestUpdatedAt(updatedAt: string | null | undefined): string | null {
  if (!updatedAt) return null;
  const parsed = Date.parse(updatedAt);
  if (!Number.isFinite(parsed)) return null;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(parsed);
}

export function orderSuggestedBrandedDatabases(
  databases: BrandedFoodDatabaseManifestItem[],
  userCountryCode: string | null | undefined
): BrandedFoodDatabaseManifestItem[] {
  const countryCode = normaliseCountryCode(userCountryCode);
  if (!countryCode) return databases;

  return [...databases].sort((a, b) => {
    const aMatches = normaliseCountryCode(a.countryCode) === countryCode;
    const bMatches = normaliseCountryCode(b.countryCode) === countryCode;
    if (aMatches === bMatches) return 0;
    return aMatches ? -1 : 1;
  });
}

export function groupBrandedDatabases(
  databases: BrandedFoodDatabaseManifestItem[]
): BrandedFoodDatabaseGroup[] {
  const groups = new Map<string, BrandedFoodDatabaseGroup>();
  databases.forEach((database) => {
    const group = groups.get(database.id);
    if (group) {
      group.versions.push(database);
      return;
    }
    groups.set(database.id, {
      id: database.id,
      countryCode: database.countryCode,
      countryName: database.countryName,
      versions: [database],
    });
  });
  return [...groups.values()];
}

export function filterAndSortBrandedDatabaseVersions(
  versions: BrandedFoodDatabaseManifestItem[],
  filter: string,
  sort: BrandedDatabaseVersionSort
): BrandedFoodDatabaseManifestItem[] {
  return filterAndSortDatabaseVersions(versions, filter, sort, {
    getVersion: (database) => database.version,
    getUpdatedAt: (database) => database.updatedAt,
    getFoodCount: (database) => database.foodCount,
  });
}

export function refreshFoodLibraryAfterDatabaseInstall(): void {
  refreshStoresAfterDatasetCommit();
}

export function DataSourcesScreenContent({
  datasetUpdateStrategy: strategy = 'notify',
  onDatasetUpdateStrategyChange: setStrategy,
  attributions = foodSourceAttributions,
  availableDatabases,
  databaseError,
  databaseInstallErrors = {},
  installProgress,
  installedDatabases,
  installingDatabaseId,
  removingDatabaseId = null,
  removalStatus = null,
  showSlowInstallMessage = false,
  loadingDatabases,
  refreshingDatabases = false,
  databaseManifestUpdatedAt = null,
  loadingSeedVersions = false,
  refreshingSeedVersions = false,
  seedIndexUpdatedAt = null,
  installingSeedVersionId = null,
  seedVersionError = null,
  seedVersions = [],
  latestVerifiedSeedVersionId = null,
  selectedSeedVersionId = null,
  seedVersionFilter = '',
  seedVersionSort = 'newest',
  showAllSeedVersions = false,
  expandedBrandedDatabaseIds = [],
  brandedDatabaseVersionFilters = {},
  brandedDatabaseVersionSorts = {},
  showAllBrandedDatabaseVersionIds = [],
  showAllDatabases = false,
  showSeedVersions = false,
  showTechnicalDetails = false,
  onShowTechnicalDetailsChange,
  userCountryCode,
  onBack,
  onCancelInstall,
  onOpenLink = (url) => void Linking.openURL(url),
  onInstallDatabase,
  onRemoveDatabase,
  onRetryDatabases,
  onRefreshDatabases,
  onRefreshSeedVersions,
  onSelectSeedVersion,
  onSeedVersionFilterChange,
  onSeedVersionSortChange,
  onShowAllSeedVersionsChange,
  onToggleBrandedDatabaseVersions,
  onBrandedDatabaseVersionFilterChange,
  onBrandedDatabaseVersionSortChange,
  onShowAllBrandedDatabaseVersionsChange,
  onShowAllDatabasesChange,
  onShowSeedVersionsChange,
}: DataSourcesScreenContentProps) {
  const { isDark } = useResolvedTheme();
  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#f3f4f6',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';
  const databaseMutationInFlight = installingDatabaseId !== null || removingDatabaseId !== null;
  const versionLabel = (version: string) =>
    showTechnicalDetails ? version : foodDatabaseVersionLabel(version);
  const activeSeedVersion = seedVersions.find(
    (version) => version.versionId === selectedSeedVersionId
  );
  const latestVerifiedSeedVersion = seedVersions.find(
    (version) => version.versionId === latestVerifiedSeedVersionId && version.verified
  );
  const hasSeedUpdate =
    !!activeSeedVersion &&
    !!latestVerifiedSeedVersion &&
    activeSeedVersion.versionId !== latestVerifiedSeedVersion.versionId &&
    Date.parse(latestVerifiedSeedVersion.runAt) > Date.parse(activeSeedVersion.runAt);
  const installedById = new Map(installedDatabases.map((database) => [database.id, database]));
  const normalisedUserCountryCode = normaliseCountryCode(userCountryCode);
  const suggestedDatabases = normalisedUserCountryCode
    ? availableDatabases.filter(
        (database) => normaliseCountryCode(database.countryCode) === normalisedUserCountryCode
      )
    : [];
  const canFilterDatabases = suggestedDatabases.length > 0;
  const orderedDatabases = orderSuggestedBrandedDatabases(
    availableDatabases,
    normalisedUserCountryCode
  );
  const databaseGroups = groupBrandedDatabases(orderedDatabases);
  const visibleDatabaseGroups =
    canFilterDatabases && !showAllDatabases
      ? databaseGroups.filter(
          (group) =>
            normaliseCountryCode(group.countryCode) === normalisedUserCountryCode ||
            installedById.has(group.id) ||
            group.versions.some(
              (database) => databaseInstallErrors[brandedDatabaseOptionId(database)]
            )
        )
      : databaseGroups;

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor }} testID="data-sources-screen">
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
        <View className="flex-row items-center mb-5">
          {onBack && (
            <Pressable
              onPress={onBack}
              disabled={removingDatabaseId !== null}
              className="rounded-xl px-3 py-2 mr-3 border"
              style={{
                borderColor: cardStyle.borderColor,
                backgroundColor: cardStyle.backgroundColor,
              }}
              accessibilityRole="button"
              accessibilityLabel="Back to settings"
              accessibilityState={{ disabled: removingDatabaseId !== null }}
            >
              <Text className="font-semibold" style={{ color: titleColor }}>
                Back
              </Text>
            </Pressable>
          )}
          <Text className="text-2xl font-bold flex-1" style={{ color: titleColor }}>
            Data Sources
          </Text>
        </View>

        <View className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
          <Text className="text-base font-semibold mb-2" style={{ color: titleColor }}>
            Dataset updates
          </Text>
          <Text className="text-sm mb-2" style={{ color: labelColor }}>
            Applies to bundled foods and installed branded databases.
          </Text>
          {(
            [
              [
                'auto',
                'Auto update',
                'Download and apply updates when you next open the app. Keep the app open until downloads finish.',
              ],
              [
                'notify',
                'Notify when available',
                'Check for updates and let you choose when to download and apply them.',
              ],
              [
                'manual',
                'Manual update',
                'Only check and download when you open Data Sources and choose an update.',
              ],
            ] as const
          ).map(([value, label, description]) => (
            <Pressable
              key={value}
              onPress={() => setStrategy?.(value)}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: strategy === value }}
              aria-checked={strategy === value}
              className="rounded-xl border px-3 py-3 mt-2"
              style={{ borderColor: strategy === value ? '#10b981' : cardStyle.borderColor }}
            >
              <Text className="font-semibold" style={{ color: titleColor }}>
                {strategy === value ? '● ' : '○ '}
                {label}
              </Text>
              <Text className="text-sm mt-1" style={{ color: labelColor }}>
                {description}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text className="text-sm mb-4" style={{ color: labelColor }}>
          Food search and bundled foods use these source databases and licenses.
        </Text>

        <Pressable
          onPress={() => onShowTechnicalDetailsChange?.(!showTechnicalDetails)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showTechnicalDetails }}
          className="rounded-xl border px-3 py-3 mb-4"
          style={cardStyle}
        >
          <Text className="text-sm font-semibold" style={{ color: titleColor }}>
            {showTechnicalDetails ? 'Hide technical details' : 'Show technical details'}
          </Text>
        </Pressable>

        <View className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
          <View className="flex-row items-start justify-between mb-1">
            <Text className="text-base font-semibold flex-1 pr-3" style={{ color: titleColor }}>
              Bundled food seed
            </Text>
            {onRefreshSeedVersions ? (
              <Pressable
                onPress={onRefreshSeedVersions}
                disabled={refreshingSeedVersions}
                accessibilityRole="button"
                accessibilityLabel="Refresh bundled food seed versions"
              >
                <Text className="text-sm font-semibold" style={{ color: '#059669' }}>
                  {refreshingSeedVersions ? 'Refreshing...' : 'Refresh'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Text className="text-xs mb-2" style={{ color: mutedColor }}>
            Pin the built-in food library to a verified release.
          </Text>
          {formatManifestUpdatedAt(seedIndexUpdatedAt) ? (
            <Text className="text-xs mb-2" style={{ color: mutedColor }}>
              Last updated {formatManifestUpdatedAt(seedIndexUpdatedAt)}
            </Text>
          ) : null}
          {!loadingSeedVersions && activeSeedVersion ? (
            <View
              className="rounded-xl border px-3 py-3 mb-3"
              style={{
                borderColor: isDark ? '#047857' : '#a7f3d0',
                backgroundColor: isDark ? '#064e3b' : '#ecfdf5',
              }}
              accessibilityLabel={`Active food seed version ${versionLabel(activeSeedVersion.versionId)}`}
            >
              <Text
                className="text-xs font-semibold uppercase"
                style={{ color: isDark ? '#6ee7b7' : '#047857' }}
              >
                Active version
              </Text>
              <Text className="text-xl font-bold mt-1" style={{ color: titleColor }}>
                {activeSeedVersion.semver}
              </Text>
              {showTechnicalDetails ? (
                <Text className="text-xs mt-1" style={{ color: labelColor }} selectable>
                  {activeSeedVersion.versionId}
                </Text>
              ) : null}
              <Text className="text-xs mt-1" style={{ color: labelColor }}>
                Last updated {formatSeedRunAt(activeSeedVersion.runAt)}
              </Text>
              <Text className="text-xs mt-1" style={{ color: labelColor }}>
                Available version {latestVerifiedSeedVersion?.semver ?? activeSeedVersion.semver}
              </Text>
              <Text
                className="text-xs font-semibold mt-2"
                style={{ color: hasSeedUpdate ? '#2563eb' : '#10b981' }}
              >
                {hasSeedUpdate ? 'Update available' : 'Up to date'}
              </Text>
              <Text
                className="text-xs font-semibold mt-2"
                style={{ color: activeSeedVersion.verified ? '#10b981' : '#f59e0b' }}
              >
                {activeSeedVersion.verified ? 'Verified release' : 'Unverified release'}
              </Text>
            </View>
          ) : null}
          {!loadingSeedVersions && !activeSeedVersion && seedVersions.length > 0 ? (
            <Text className="text-sm mb-3" style={{ color: labelColor }}>
              Active version details are unavailable.
            </Text>
          ) : null}
          {hasSeedUpdate ? (
            <View
              className="rounded-xl border px-3 py-3 mb-3"
              style={{
                borderColor: isDark ? '#1d4ed8' : '#bfdbfe',
                backgroundColor: isDark ? '#172554' : '#eff6ff',
              }}
              accessibilityLabel={`Verified food seed update available ${versionLabel(latestVerifiedSeedVersion.versionId)}`}
            >
              <Text
                className="text-sm font-semibold"
                style={{ color: isDark ? '#93c5fd' : '#1d4ed8' }}
              >
                Verified update available
              </Text>
              <Text className="text-xs mt-1" style={{ color: labelColor }}>
                Version {latestVerifiedSeedVersion.semver} is ready to use.
              </Text>
            </View>
          ) : null}
          {loadingSeedVersions ? (
            <Text className="text-sm" style={{ color: labelColor }}>
              Loading verified versions...
            </Text>
          ) : null}
          {!loadingSeedVersions && seedVersions.length === 0 && !seedVersionError ? (
            <Text className="text-sm" style={{ color: labelColor }}>
              No verified seed versions are available right now.
            </Text>
          ) : null}
          <DatabaseVersionList
            kind="seeded"
            versions={seedVersions}
            expanded={showSeedVersions}
            filter={seedVersionFilter}
            sort={seedVersionSort}
            showAll={showAllSeedVersions}
            accessibilityName="seed versions"
            borderColor={cardStyle.borderColor}
            backgroundColor={cardStyle.backgroundColor}
            textColor={labelColor}
            mutedColor={mutedColor}
            getKey={(version) => version.versionId}
            getVersion={(version) => version.versionId}
            getUpdatedAt={(version) => version.runAt}
            getSearchValues={(version) => [version.semver, version.compatibility]}
            onExpandedChange={onShowSeedVersionsChange}
            onFilterChange={onSeedVersionFilterChange}
            onSortChange={onSeedVersionSortChange}
            onShowAllChange={onShowAllSeedVersionsChange}
            renderVersion={(version) => {
              const selected = version.versionId === selectedSeedVersionId;
              const supported = isFoodSeedVersionSupported(version);
              const installing = version.versionId === installingSeedVersionId;
              const selectable = version.verified && supported;
              return (
                <View className="border-t py-3" style={{ borderColor: cardStyle.borderColor }}>
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="flex-1">
                      <Text className="text-sm font-semibold" style={{ color: titleColor }}>
                        Version {version.semver}
                      </Text>
                      {showTechnicalDetails ? (
                        <Text className="text-xs mt-1" style={{ color: mutedColor }} selectable>
                          {version.versionId}
                        </Text>
                      ) : null}
                    </View>
                    <View className="items-end">
                      <Text
                        className="text-xs font-semibold"
                        style={{ color: version.verified ? '#059669' : '#d97706' }}
                      >
                        {version.verified ? 'Verified' : 'Unverified'}
                      </Text>
                      <Text
                        className="text-xs font-semibold mt-1"
                        style={{ color: supported ? '#059669' : '#dc2626' }}
                      >
                        {supported ? 'Compatible' : 'Requires newer app'}
                      </Text>
                    </View>
                  </View>
                  <Text className="text-xs mt-1" style={{ color: mutedColor }}>
                    Last updated {formatSeedRunAt(version.runAt)}
                  </Text>
                  {showTechnicalDetails ? (
                    <Text className="text-xs mt-1 mb-2" style={{ color: mutedColor }}>
                      {version.compatibility === 'non-backward-compatible'
                        ? 'Breaking schema release'
                        : 'Backward-compatible schema'}
                    </Text>
                  ) : null}
                  {version.changelog?.length ? (
                    <View className="mb-2">
                      {version.changelog.map((change) => (
                        <Text key={change} className="text-xs mt-1" style={{ color: labelColor }}>
                          • {change}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => onSelectSeedVersion?.(version)}
                    disabled={selected || !selectable || installingSeedVersionId !== null}
                    className="rounded-xl px-3 py-2 items-center border"
                    style={{
                      borderColor: supported ? '#10b981' : cardStyle.borderColor,
                      backgroundColor: selected ? '#059669' : 'transparent',
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Use food seed ${versionLabel(version.versionId)}${showTechnicalDetails ? '' : `, updated ${formatSeedRunAt(version.runAt)}`}`}
                    accessibilityState={{
                      disabled: selected || !selectable || installingSeedVersionId !== null,
                      selected,
                    }}
                  >
                    <Text
                      className="text-sm font-semibold"
                      style={{ color: selected ? '#ffffff' : selectable ? '#059669' : mutedColor }}
                    >
                      {installing
                        ? 'Applying...'
                        : selected
                          ? 'Selected'
                          : selectable
                            ? 'Use this version'
                            : 'Unavailable'}
                    </Text>
                  </Pressable>
                </View>
              );
            }}
          />
          {seedVersionError ? (
            <Text className="text-sm mt-2" style={{ color: '#dc2626' }}>
              {seedVersionError}
            </Text>
          ) : null}
        </View>

        <View className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
          <View className="flex-row items-start justify-between mb-1">
            <Text className="text-base font-semibold flex-1 pr-3" style={{ color: titleColor }}>
              Branded food databases
            </Text>
            {onRefreshDatabases ? (
              <Pressable
                onPress={onRefreshDatabases}
                disabled={refreshingDatabases}
                accessibilityRole="button"
                accessibilityLabel="Refresh branded food databases"
              >
                <Text className="text-sm font-semibold" style={{ color: '#059669' }}>
                  {refreshingDatabases ? 'Refreshing...' : 'Refresh'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Text className="text-xs mb-2" style={{ color: mutedColor }}>
            Optional
            {formatManifestUpdatedAt(databaseManifestUpdatedAt)
              ? ` · Last updated ${formatManifestUpdatedAt(databaseManifestUpdatedAt)}`
              : ''}
          </Text>
          {loadingDatabases ? (
            <Text className="text-sm" style={{ color: labelColor }}>
              Loading available databases...
            </Text>
          ) : (
            <View>
              {availableDatabases.length === 0 && !databaseError ? (
                <Text className="text-sm" style={{ color: labelColor }}>
                  No branded databases are available right now.
                </Text>
              ) : null}
              {canFilterDatabases ? (
                <View
                  className="border-t py-3 flex-row items-center justify-between"
                  style={{ borderColor: cardStyle.borderColor }}
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-semibold" style={{ color: titleColor }}>
                      Suggested for {normalisedUserCountryCode}
                    </Text>
                    <Text className="text-xs mt-1" style={{ color: mutedColor }}>
                      Showing {suggestedDatabases[0]?.countryName} first
                    </Text>
                  </View>
                  <View className="items-end">
                    <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                      Show all databases
                    </Text>
                    <Switch
                      value={showAllDatabases}
                      onValueChange={onShowAllDatabasesChange}
                      accessibilityRole="switch"
                      accessibilityLabel="Show all branded databases"
                    />
                  </View>
                </View>
              ) : null}
              {visibleDatabaseGroups.map((group) => {
                const installed = installedById.get(group.id);
                const isRemoving = removingDatabaseId === installed?.id;
                const isSuggested =
                  normaliseCountryCode(group.countryCode) === normalisedUserCountryCode;
                const expanded = expandedBrandedDatabaseIds.includes(group.id);
                const availableVersions = installed
                  ? group.versions.filter((version) => version.version !== installed.version)
                  : group.versions;
                const versionFilter = brandedDatabaseVersionFilters[group.id] ?? '';
                const versionSort = brandedDatabaseVersionSorts[group.id] ?? 'newest';
                const showAllVersions = showAllBrandedDatabaseVersionIds.includes(group.id);
                const latestAvailable = filterAndSortDatabaseVersions(
                  group.versions,
                  '',
                  'newest',
                  {
                    getVersion: (database) => database.version,
                    getUpdatedAt: (database) => database.updatedAt,
                  }
                )[0];
                const hasDatabaseUpdate =
                  !!installed &&
                  !!latestAvailable &&
                  latestAvailable.version !== installed.version &&
                  !isBrandedDatabaseDowngrade(latestAvailable, installed);
                const failedVersions = group.versions.filter(
                  (database) => databaseInstallErrors[brandedDatabaseOptionId(database)]
                );
                return (
                  <View
                    key={group.id}
                    className="border-t py-3"
                    testID={`branded-database-tile-${group.id}`}
                    style={{
                      borderColor: isSuggested ? '#10b981' : cardStyle.borderColor,
                      backgroundColor: isSuggested
                        ? isDark
                          ? '#064e3b'
                          : '#ecfdf5'
                        : 'transparent',
                      paddingHorizontal: isSuggested ? 12 : 0,
                      borderRadius: isSuggested ? 8 : 0,
                    }}
                  >
                    <View className="flex-row items-start justify-between">
                      <Text
                        className="text-sm font-semibold flex-1 pr-3"
                        style={{ color: titleColor }}
                      >
                        {group.countryName}
                      </Text>
                      {isSuggested ? (
                        <Text className="text-xs font-semibold" style={{ color: '#059669' }}>
                          Suggested
                        </Text>
                      ) : null}
                    </View>
                    {installed ? (
                      <View
                        className="rounded-xl border px-3 py-3 mt-2 mb-3"
                        style={{
                          borderColor: isDark ? '#047857' : '#a7f3d0',
                          backgroundColor: isDark ? '#064e3b' : '#ecfdf5',
                        }}
                        accessibilityLabel={`Active ${group.countryName} branded food database version ${versionLabel(installed.version)}`}
                      >
                        <Text
                          className="text-xs font-semibold uppercase"
                          style={{ color: isDark ? '#6ee7b7' : '#047857' }}
                        >
                          Active version
                        </Text>
                        <Text className="text-lg font-bold mt-1" style={{ color: titleColor }}>
                          {versionLabel(installed.version)}
                        </Text>
                        <Text className="text-xs mt-1 mb-3" style={{ color: labelColor }}>
                          {installed.foodCount.toLocaleString()} foods
                        </Text>
                        <Text className="text-xs mt-1" style={{ color: labelColor }}>
                          Last updated {formatManifestUpdatedAt(installed.updatedAt)}
                        </Text>
                        <Text className="text-xs mt-1" style={{ color: labelColor }}>
                          Available version{' '}
                          {versionLabel(latestAvailable?.version ?? installed.version)}
                        </Text>
                        <Text
                          className="text-xs font-semibold mt-2"
                          style={{ color: hasDatabaseUpdate ? '#2563eb' : '#10b981' }}
                        >
                          {hasDatabaseUpdate ? 'Update available' : 'Up to date'}
                        </Text>
                        <Pressable
                          onPress={() => onRemoveDatabase(installed)}
                          disabled={databaseMutationInFlight}
                          className="rounded-xl px-3 py-2 items-center border"
                          style={{ borderColor: '#dc2626' }}
                          accessibilityRole="button"
                          accessibilityLabel={`${isRemoving ? 'Removing' : 'Remove'} ${group.countryName} branded food database`}
                          accessibilityState={{
                            disabled: databaseMutationInFlight,
                            busy: isRemoving,
                          }}
                        >
                          <View className="flex-row items-center justify-center">
                            {isRemoving ? (
                              <ActivityIndicator
                                size="small"
                                color="#dc2626"
                                style={{ marginRight: 8 }}
                              />
                            ) : null}
                            <Text className="text-sm font-semibold" style={{ color: '#dc2626' }}>
                              {isRemoving ? 'Removing...' : 'Remove database'}
                            </Text>
                          </View>
                        </Pressable>
                      </View>
                    ) : null}
                    <DatabaseVersionList
                      kind="branded"
                      versions={availableVersions}
                      expanded={expanded}
                      filter={versionFilter}
                      sort={versionSort}
                      showAll={showAllVersions}
                      accessibilityName={`${group.countryName} branded food database versions`}
                      collapsedItemCount={installed ? 0 : 1}
                      alwaysVisibleVersions={failedVersions}
                      borderColor={cardStyle.borderColor}
                      backgroundColor={cardStyle.backgroundColor}
                      textColor={labelColor}
                      mutedColor={mutedColor}
                      getKey={brandedDatabaseOptionId}
                      getVersion={(database) => database.version}
                      getUpdatedAt={(database) => database.updatedAt}
                      getFoodCount={(database) => database.foodCount}
                      onExpandedChange={() => onToggleBrandedDatabaseVersions?.(group.id)}
                      onFilterChange={(filter) =>
                        onBrandedDatabaseVersionFilterChange?.(group.id, filter)
                      }
                      onSortChange={(sort) => onBrandedDatabaseVersionSortChange?.(group.id, sort)}
                      onShowAllChange={(showAll) =>
                        onShowAllBrandedDatabaseVersionsChange?.(group.id, showAll)
                      }
                      renderVersion={(database) => {
                        const installError =
                          databaseInstallErrors[brandedDatabaseOptionId(database)];
                        const isInstalling =
                          installingDatabaseId === brandedDatabaseOptionId(database);
                        let progressLabel =
                          database.foodCount === undefined
                            ? 'Exact food count unavailable'
                            : `${database.foodCount.toLocaleString()} foods`;
                        const sizeLabel = formatBytes(database.sizeBytes ?? undefined);
                        if (isInstalling)
                          progressLabel = formatInstallProgressLabel(installProgress);
                        const percentComplete = isInstalling
                          ? progressPercent(installProgress)
                          : null;
                        const showActivity =
                          isInstalling && showInstallActivityIndicator(installProgress);
                        const progressDetail = formatInstallProgressDetail(installProgress);
                        const downloadComplete =
                          isInstalling && isDownloadComplete(installProgress);
                        const isCancelling =
                          isInstalling && installProgress?.stage === 'cancelling';
                        return (
                          <View
                            className="border-t py-3"
                            style={{ borderColor: cardStyle.borderColor }}
                          >
                            <Text className="text-sm font-semibold" style={{ color: titleColor }}>
                              Version {versionLabel(database.version)}
                            </Text>
                            <Text
                              className="text-xs mt-1 mb-2"
                              style={{ color: mutedColor }}
                              accessibilityLiveRegion={isInstalling ? 'polite' : undefined}
                            >
                              {isInstalling
                                ? progressLabel
                                : [
                                    database.updatedAt
                                      ? `Released ${databaseReleaseDateFormatter.format(
                                          new Date(database.updatedAt)
                                        )}`
                                      : null,
                                    sizeLabel,
                                    progressLabel,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </Text>
                            {database.changelog?.length ? (
                              <View className="mb-2">
                                {database.changelog.map((change) => (
                                  <Text
                                    key={change}
                                    className="text-xs mt-1"
                                    style={{ color: labelColor }}
                                  >
                                    • {change}
                                  </Text>
                                ))}
                              </View>
                            ) : null}
                            {isInstalling ? (
                              <View className="mb-3">
                                {showActivity ? (
                                  <ActivityIndicator
                                    size="small"
                                    color="#10b981"
                                    accessibilityLabel={`${group.countryName} ${progressLabel}, in progress`}
                                  />
                                ) : null}
                                {percentComplete !== null ? (
                                  <View
                                    className="h-2 rounded-full overflow-hidden"
                                    style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}
                                    accessibilityRole="progressbar"
                                    accessibilityLabel={`${group.countryName} ${progressLabel.toLowerCase()} progress`}
                                    accessibilityValue={{
                                      min: 0,
                                      max: 100,
                                      ...(showActivity ? {} : { now: percentComplete }),
                                      text: showActivity
                                        ? `${progressDetail ?? progressLabel}, in progress`
                                        : (progressDetail ?? progressLabel),
                                    }}
                                    testID={`install-progress-${database.id}`}
                                  >
                                    <SmoothProgressFill percent={percentComplete} />
                                  </View>
                                ) : null}
                                {progressDetail ? (
                                  <Text className="text-xs mt-2" style={{ color: mutedColor }}>
                                    {progressDetail}
                                  </Text>
                                ) : null}
                                {downloadComplete ? (
                                  <Text
                                    className="text-xs mt-2"
                                    style={{ color: mutedColor }}
                                    accessibilityLabel="Download complete"
                                  >
                                    ✓ Download complete
                                  </Text>
                                ) : null}
                                {showSlowInstallMessage ? (
                                  <Text className="text-xs mt-2" style={{ color: mutedColor }}>
                                    Large databases can take a few minutes.
                                  </Text>
                                ) : null}
                              </View>
                            ) : null}
                            {isInstalling ? (
                              <Pressable
                                onPress={onCancelInstall}
                                className="rounded-xl px-3 py-2 mb-2 items-center border"
                                style={{ borderColor: cardStyle.borderColor }}
                                accessibilityRole="button"
                                accessibilityLabel={
                                  isCancelling
                                    ? `Cancelling ${group.countryName} branded food database install`
                                    : `Cancel ${group.countryName} branded food database install`
                                }
                              >
                                <Text
                                  className="text-sm font-semibold"
                                  style={{ color: labelColor }}
                                >
                                  {isCancelling ? 'Cancelling...' : 'Cancel'}
                                </Text>
                              </Pressable>
                            ) : null}
                            <Pressable
                              onPress={() => onInstallDatabase(database)}
                              disabled={isInstalling || databaseMutationInFlight}
                              className="rounded-xl px-3 py-2 items-center border"
                              style={{
                                borderColor: '#10b981',
                                backgroundColor: isInstalling ? '#d1d5db' : '#059669',
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={`${installed ? 'Use' : 'Download'} ${group.countryName} branded food database version ${versionLabel(database.version)}${!showTechnicalDetails && database.updatedAt ? `, updated ${formatManifestUpdatedAt(database.updatedAt)}` : ''}`}
                              accessibilityState={{
                                disabled: isInstalling || databaseMutationInFlight,
                              }}
                            >
                              <Text className="text-sm font-semibold text-white">
                                {installed ? 'Use this version' : 'Download database'}
                              </Text>
                            </Pressable>
                            {installError ? (
                              <View
                                className="rounded-xl border px-3 py-3 mt-2"
                                style={{
                                  borderColor: isDark ? '#f87171' : '#fecaca',
                                  backgroundColor: isDark ? '#450a0a' : '#fef2f2',
                                }}
                                accessibilityLiveRegion="assertive"
                                accessibilityLabel={`${group.countryName} branded food database version ${versionLabel(database.version)} install failed: ${installError}`}
                                testID={`install-error-${database.id}-${database.version}`}
                              >
                                <Text
                                  className="text-sm font-semibold"
                                  style={{ color: '#dc2626' }}
                                >
                                  {group.countryName} version {versionLabel(database.version)}{' '}
                                  failed to install
                                </Text>
                                <Text className="text-sm mt-1 mb-2" style={{ color: '#dc2626' }}>
                                  {installError}
                                </Text>
                                <Pressable
                                  onPress={() => onInstallDatabase(database)}
                                  disabled={databaseMutationInFlight}
                                  className="rounded-xl px-3 py-2 self-start border"
                                  style={{ borderColor: '#dc2626' }}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Retry ${group.countryName} branded food database version ${versionLabel(database.version)} install`}
                                  accessibilityState={{ disabled: databaseMutationInFlight }}
                                >
                                  <Text
                                    className="text-sm font-semibold"
                                    style={{ color: '#dc2626' }}
                                  >
                                    Retry install
                                  </Text>
                                </Pressable>
                              </View>
                            ) : null}
                          </View>
                        );
                      }}
                    />
                  </View>
                );
              })}
              {databaseError ? (
                <View className="mt-3">
                  <Text className="text-sm mb-2" style={{ color: '#dc2626' }}>
                    {databaseError}
                  </Text>
                  <Pressable
                    onPress={onRetryDatabases}
                    className="rounded-xl px-3 py-2 self-start border"
                    style={{ borderColor: cardStyle.borderColor }}
                    accessibilityRole="button"
                    accessibilityLabel="Retry branded food database load"
                  >
                    <Text className="text-sm font-semibold" style={{ color: labelColor }}>
                      Retry
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              {removalStatus ? (
                <Text
                  className="text-sm mt-3"
                  style={{ color: removalStatus.type === 'success' ? '#059669' : '#dc2626' }}
                  accessibilityRole="alert"
                >
                  {removalStatus.message}
                </Text>
              ) : null}
            </View>
          )}
        </View>

        <View className="rounded-2xl px-4 py-4 border" style={cardStyle}>
          <Text className="text-base font-semibold mb-1" style={{ color: titleColor }}>
            Database licenses
          </Text>
          <Text className="text-xs mb-2" style={{ color: mutedColor }}>
            Source attribution, usage, and license links for food data.
          </Text>
          {attributions.map((source, index) => (
            <View
              key={source.id}
              className={`${index === 0 ? '' : 'border-t'} py-3`}
              style={{ borderColor: cardStyle.borderColor }}
            >
              <View className="flex-row items-start justify-between mb-1">
                <Text className="text-sm font-semibold flex-1 pr-3" style={{ color: titleColor }}>
                  {source.name}
                </Text>
                <Text className="text-xs text-right" style={{ color: mutedColor }}>
                  {source.foodCountLabel}
                </Text>
              </View>
              <Text
                className="text-xs font-semibold mb-1"
                style={{ color: isDark ? '#6ee7b7' : '#047857' }}
              >
                {source.licenseType}
              </Text>
              <Text className="text-xs mb-2" style={{ color: labelColor }}>
                {source.attribution}
              </Text>
              {source.licenseNotes ? (
                <Text className="text-xs mb-2" style={{ color: mutedColor }}>
                  {source.licenseNotes}
                </Text>
              ) : null}
              <View className="flex-row flex-wrap">
                <Pressable
                  onPress={() => onOpenLink(source.licenseUrl)}
                  className="py-1 pr-4 mb-1"
                  accessibilityRole="link"
                  accessibilityLabel={`Open ${source.name} license`}
                >
                  <Text className="text-xs font-semibold" style={{ color: '#059669' }}>
                    License
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => onOpenLink(source.originalSourceUrl)}
                  className="py-1 pr-4 mb-1"
                  accessibilityRole="link"
                  accessibilityLabel={source.sourceLinkLabel}
                >
                  <Text className="text-xs font-semibold" style={{ color: '#059669' }}>
                    Original source
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => onOpenLink(source.derivedDatabaseUrl)}
                  className="py-1 mb-1"
                  accessibilityRole="link"
                  accessibilityLabel={source.derivedLinkLabel}
                >
                  <Text className="text-xs font-semibold" style={{ color: labelColor }}>
                    Derived database
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function DataSourcesScreen({
  attributions = foodSourceAttributions,
  brandedDatabaseService,
  foodSeedVersionService,
  onBack,
  updateDatabaseIds = [],
}: DataSourcesScreenProps) {
  const service = useMemo(
    () => brandedDatabaseService ?? new BrandedFoodDatabaseService(),
    [brandedDatabaseService]
  );
  const seedService = useMemo(
    () => foodSeedVersionService ?? new FoodSeedVersionService(),
    [foodSeedVersionService]
  );
  const datasetUpdateStrategy = usePreferencesStore(
    (state) => state.preferences.datasetUpdateStrategy
  );
  const setDatasetUpdateStrategy = usePreferencesStore((state) => state.setDatasetUpdateStrategy);
  const userCountryCode = usePreferencesStore((state) => state.preferences.countryCode);
  const selectedSeedVersionId = usePreferencesStore((state) => state.preferences.foodSeedVersionId);
  const setFoodSeedVersionPreference = usePreferencesStore(
    (state) => state.setFoodSeedVersionPreference
  );
  const [availableDatabases, setAvailableDatabases] = useState<BrandedFoodDatabaseManifestItem[]>(
    []
  );
  const [installedDatabases, setInstalledDatabases] = useState<InstalledFoodDatabase[]>([]);
  const [loadingDatabases, setLoadingDatabases] = useState(true);
  const [refreshingDatabases, setRefreshingDatabases] = useState(false);
  const [databaseManifestUpdatedAt, setDatabaseManifestUpdatedAt] = useState<string | null>(null);
  const [databaseError, setDatabaseError] = useState<string | null>(null);
  const [databaseInstallErrors, setDatabaseInstallErrors] = useState<Record<string, string>>({});
  const [installingDatabaseId, setInstallingDatabaseId] = useState<string | null>(null);
  const [removingDatabaseId, setRemovingDatabaseId] = useState<string | null>(null);
  const [removalStatus, setRemovalStatus] = useState<DatabaseRemovalStatus | null>(null);
  const [installProgress, setInstallProgress] = useState<BrandedFoodDatabaseProgress | null>(null);
  const activeInstall = useBrandedDatabaseInstallStore((state) => state.active);
  const requestLeave = useBrandedDatabaseInstallLeaveGuard();
  const showSlowInstallMessage = useSlowInstallMessage(
    installingDatabaseId !== null || activeInstall !== null,
    activeInstall?.progress?.stage ?? installProgress?.stage
  );
  const [showAllDatabases, setShowAllDatabases] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [showSeedVersions, setShowSeedVersions] = useState(
    updateDatabaseIds.includes(BUNDLED_FOOD_SEED_DATABASE_ID)
  );
  const [seedVersionFilter, setSeedVersionFilter] = useState('');
  const [seedVersionSort, setSeedVersionSort] = useState<DatabaseVersionSort>('newest');
  const [showAllSeedVersions, setShowAllSeedVersions] = useState(false);
  const [expandedBrandedDatabaseIds, setExpandedBrandedDatabaseIds] = useState<string[]>(
    updateDatabaseIds.filter((id) => id !== BUNDLED_FOOD_SEED_DATABASE_ID)
  );
  const [brandedDatabaseVersionFilters, setBrandedDatabaseVersionFilters] = useState<
    Record<string, string>
  >({});
  const [brandedDatabaseVersionSorts, setBrandedDatabaseVersionSorts] = useState<
    Record<string, BrandedDatabaseVersionSort>
  >({});
  const [showAllBrandedDatabaseVersionIds, setShowAllBrandedDatabaseVersionIds] = useState<
    string[]
  >([]);
  const updateDatabaseIdsKey = updateDatabaseIds.join(',');
  const [seedVersions, setSeedVersions] = useState<FoodSeedVersion[]>([]);
  const [installedSeedVersionId, setInstalledSeedVersionId] = useState<string | null>(
    () => seedService.installedVersionId?.() ?? selectedSeedVersionId
  );
  const [latestVerifiedSeedVersionId, setLatestVerifiedSeedVersionId] = useState<string | null>(
    null
  );
  const [loadingSeedVersions, setLoadingSeedVersions] = useState(true);
  const [refreshingSeedVersions, setRefreshingSeedVersions] = useState(false);
  const [seedIndexUpdatedAt, setSeedIndexUpdatedAt] = useState<string | null>(null);
  const [installingSeedVersionId, setInstallingSeedVersionId] = useState<string | null>(null);
  const [seedVersionError, setSeedVersionError] = useState<string | null>(null);
  const installAbortController = useRef<AbortController | null>(null);
  const removalInFlight = useRef(false);

  useEffect(
    () =>
      useBrandedDatabaseInstallStore.subscribe((state, previous) => {
        if (previous.active && !state.active) {
          setInstalledDatabases(service.getInstalledDatabases());
        }
      }),
    [service]
  );

  useEffect(() => {
    const nextUpdateDatabaseIds = updateDatabaseIdsKey.split(',').filter(Boolean);
    if (nextUpdateDatabaseIds.includes(BUNDLED_FOOD_SEED_DATABASE_ID)) {
      setShowSeedVersions(true);
    }
    setExpandedBrandedDatabaseIds((expandedIds) =>
      mergeExpandedDatabaseIds(expandedIds, nextUpdateDatabaseIds)
    );
  }, [updateDatabaseIdsKey]);

  usePreventRemove(removingDatabaseId !== null, () => {
    Alert.alert(
      'Database removal in progress',
      'Wait for the food database removal to finish before leaving this screen.'
    );
  });

  const loadBrandedDatabases = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setRefreshingDatabases(true);
      else setLoadingDatabases(true);
      setDatabaseError(null);
      try {
        const [manifest, installed] = await Promise.all([
          service.fetchManifest({
            forceRefresh,
            onBackgroundRefresh: (refreshed) => {
              setAvailableDatabases(refreshed.databases);
              setDatabaseManifestUpdatedAt(refreshed.generatedAt);
            },
          }),
          Promise.resolve(service.getInstalledDatabases()),
        ]);
        setAvailableDatabases(manifest.databases);
        setDatabaseManifestUpdatedAt(manifest.generatedAt);
        setInstalledDatabases(installed);
      } catch (error) {
        setDatabaseError(error instanceof Error ? error.message : 'Could not load databases.');
      } finally {
        if (forceRefresh) setRefreshingDatabases(false);
        else setLoadingDatabases(false);
      }
    },
    [service]
  );

  const loadSeedVersions = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setRefreshingSeedVersions(true);
      else setLoadingSeedVersions(true);
      setSeedVersionError(null);
      try {
        const options = await loadFoodSeedVersionOptions(seedService, {
          forceRefresh,
          onBackgroundRefresh: (refreshed) => {
            setSeedVersions(foodSeedVersionsNewestFirst(refreshed));
            setLatestVerifiedSeedVersionId(refreshed.latestVerified);
            setSeedIndexUpdatedAt(refreshed.updatedAt);
          },
        });
        setSeedVersions(options.versions);
        setLatestVerifiedSeedVersionId(options.latestVerifiedVersionId);
        setSeedIndexUpdatedAt(options.updatedAt);
      } catch (error) {
        setSeedVersionError(
          error instanceof Error ? error.message : 'Could not load seed versions.'
        );
      } finally {
        if (forceRefresh) setRefreshingSeedVersions(false);
        else setLoadingSeedVersions(false);
      }
    },
    [seedService]
  );

  useEffect(() => {
    let isMounted = true;
    const task = scheduleDataSourcesLoad(() => {
      if (isMounted) void loadBrandedDatabases();
    });
    return () => {
      isMounted = false;
      task.cancel();
    };
  }, [loadBrandedDatabases]);

  useEffect(() => {
    let isMounted = true;
    const task = scheduleDataSourcesLoad(() => {
      if (isMounted) void loadSeedVersions();
    });
    return () => {
      isMounted = false;
      task.cancel();
    };
  }, [loadSeedVersions]);

  const installDatabase = async (database: BrandedFoodDatabaseManifestItem) => {
    if (installAbortController.current || useBrandedDatabaseInstallStore.getState().active) return;
    const installed = installedDatabases.find((item) => item.id === database.id);
    if (
      installed &&
      isBrandedDatabaseDowngrade(database, installed) &&
      !(await confirmBrandedDatabaseDowngrade(database, installed))
    ) {
      return;
    }
    const abortController = new AbortController();
    installAbortController.current = abortController;
    setInstallingDatabaseId(brandedDatabaseOptionId(database));
    setDatabaseError(null);
    setDatabaseInstallErrors((errors) => {
      const nextErrors = { ...errors };
      delete nextErrors[brandedDatabaseOptionId(database)];
      return nextErrors;
    });
    setInstallProgress(null);
    try {
      await service.install(database, setInstallProgress, {
        signal: abortController.signal,
        finalizeAfterCommit: refreshFoodLibraryAfterDatabaseInstall,
      });
      setInstalledDatabases(service.getInstalledDatabases());
      notifyDatasetApplied(database.id, `${database.countryName} branded foods`, database.version);
    } catch (error) {
      if (isBrandedFoodDatabaseInstallCancelledError(error)) {
        return;
      }
      setDatabaseInstallErrors((errors) => ({
        ...errors,
        [brandedDatabaseOptionId(database)]:
          error instanceof Error ? error.message : 'Could not install database.',
      }));
    } finally {
      if (installAbortController.current === abortController) {
        installAbortController.current = null;
      }
      setInstallingDatabaseId(null);
      setInstallProgress(null);
    }
  };

  const cancelInstallDatabase = () => {
    if (useBrandedDatabaseInstallStore.getState().active) {
      useBrandedDatabaseInstallStore.getState().active?.cancel();
      return;
    }
    if (!installAbortController.current) return;
    setInstallProgress({ stage: 'cancelling' });
    installAbortController.current?.abort();
  };

  const removeDatabase = async (database: InstalledFoodDatabase) => {
    if (
      installAbortController.current ||
      useBrandedDatabaseInstallStore.getState().active ||
      removalInFlight.current
    )
      return;
    if (!(await confirmBrandedDatabaseRemoval(database))) return;
    removalInFlight.current = true;
    setDatabaseError(null);
    setRemovalStatus(null);
    setRemovingDatabaseId(database.id);
    try {
      // Let React commit the busy state before starting work that may touch hundreds of
      // thousands of SQLite rows. Native removal then stays off the JS thread via runAsync.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      await service.remove(database);
      refreshFoodLibraryAfterDatabaseInstall();
      setInstalledDatabases(service.getInstalledDatabases());
      setRemovalStatus({
        type: 'success',
        message: `${database.countryName} branded food database removed.`,
      });
    } catch (error) {
      setRemovalStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not remove database.',
      });
    } finally {
      removalInFlight.current = false;
      setRemovingDatabaseId(null);
    }
  };

  return (
    <DataSourcesScreenContent
      datasetUpdateStrategy={datasetUpdateStrategy}
      onDatasetUpdateStrategyChange={setDatasetUpdateStrategy}
      attributions={attributions}
      availableDatabases={availableDatabases}
      databaseError={databaseError}
      databaseInstallErrors={databaseInstallErrors}
      installedDatabases={installedDatabases}
      installingDatabaseId={
        installingDatabaseId ??
        (activeInstall ? brandedDatabaseOptionId(activeInstall.database) : null)
      }
      removingDatabaseId={removingDatabaseId}
      removalStatus={removalStatus}
      showSlowInstallMessage={showSlowInstallMessage}
      installProgress={activeInstall?.progress ?? installProgress}
      loadingDatabases={loadingDatabases}
      refreshingDatabases={refreshingDatabases}
      databaseManifestUpdatedAt={databaseManifestUpdatedAt}
      loadingSeedVersions={loadingSeedVersions}
      refreshingSeedVersions={refreshingSeedVersions}
      seedIndexUpdatedAt={seedIndexUpdatedAt}
      installingSeedVersionId={installingSeedVersionId}
      seedVersionError={seedVersionError}
      seedVersions={seedVersions}
      latestVerifiedSeedVersionId={latestVerifiedSeedVersionId}
      selectedSeedVersionId={installedSeedVersionId}
      seedVersionFilter={seedVersionFilter}
      seedVersionSort={seedVersionSort}
      showAllSeedVersions={showAllSeedVersions}
      expandedBrandedDatabaseIds={expandedBrandedDatabaseIds}
      brandedDatabaseVersionFilters={brandedDatabaseVersionFilters}
      brandedDatabaseVersionSorts={brandedDatabaseVersionSorts}
      showAllBrandedDatabaseVersionIds={showAllBrandedDatabaseVersionIds}
      showAllDatabases={showAllDatabases}
      showTechnicalDetails={showTechnicalDetails}
      onShowTechnicalDetailsChange={setShowTechnicalDetails}
      showSeedVersions={showSeedVersions}
      userCountryCode={userCountryCode}
      onBack={onBack}
      onOpenLink={(url) => void requestLeave(() => void Linking.openURL(url))}
      onCancelInstall={cancelInstallDatabase}
      onInstallDatabase={(database) => void installDatabase(database)}
      onRemoveDatabase={(database) => void removeDatabase(database)}
      onToggleBrandedDatabaseVersions={(databaseId) =>
        setExpandedBrandedDatabaseIds((expandedIds) =>
          expandedIds.includes(databaseId)
            ? expandedIds.filter((id) => id !== databaseId)
            : [...expandedIds, databaseId]
        )
      }
      onBrandedDatabaseVersionFilterChange={(databaseId, filter) =>
        setBrandedDatabaseVersionFilters((filters) => ({ ...filters, [databaseId]: filter }))
      }
      onBrandedDatabaseVersionSortChange={(databaseId, sort) =>
        setBrandedDatabaseVersionSorts((sorts) => ({ ...sorts, [databaseId]: sort }))
      }
      onShowAllBrandedDatabaseVersionsChange={(databaseId, showAll) =>
        setShowAllBrandedDatabaseVersionIds((databaseIds) =>
          showAll
            ? [...databaseIds.filter((id) => id !== databaseId), databaseId]
            : databaseIds.filter((id) => id !== databaseId)
        )
      }
      onRetryDatabases={() => void loadBrandedDatabases()}
      onRefreshDatabases={() => void loadBrandedDatabases(true)}
      onRefreshSeedVersions={() => void loadSeedVersions(true)}
      onSelectSeedVersion={(version) => {
        if (!isFoodSeedVersionSupported(version)) {
          setSeedVersionError(
            `Food seed ${version.semver} is not compatible with this app. Pick another version.`
          );
          return;
        }
        void (async () => {
          setSeedVersionError(null);
          setInstallingSeedVersionId(version.versionId);
          try {
            const applied = await seedService.installVersion(version);
            setFoodSeedVersionPreference(version.versionId);
            setInstalledSeedVersionId(version.versionId);
            if (applied)
              notifyDatasetApplied(
                BUNDLED_FOOD_SEED_DATABASE_ID,
                'Bundled food seed',
                version.versionId
              );
            refreshFoodLibraryAfterDatabaseInstall();
          } catch (error) {
            setSeedVersionError(
              error instanceof Error ? error.message : 'Could not apply the selected food seed.'
            );
          } finally {
            setInstallingSeedVersionId(null);
          }
        })();
      }}
      onSeedVersionFilterChange={setSeedVersionFilter}
      onSeedVersionSortChange={setSeedVersionSort}
      onShowAllSeedVersionsChange={setShowAllSeedVersions}
      onShowAllDatabasesChange={setShowAllDatabases}
      onShowSeedVersionsChange={setShowSeedVersions}
    />
  );
}
