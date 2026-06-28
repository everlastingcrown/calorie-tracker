import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import type { DimensionValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FoodSourceAttribution } from '@/data/foodAttribution';
import { foodSourceAttributions } from '@/data/foodAttribution';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import {
  BrandedFoodDatabaseService,
  isBrandedFoodDatabaseInstallCancelledError,
  type BrandedFoodDatabaseManifestItem,
  type BrandedFoodDatabaseProgress,
} from '@/services/food-database';
import { useFoodStore } from '@/stores/foodStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { InstalledFoodDatabase } from '@/types';

interface DataSourcesScreenProps {
  attributions?: FoodSourceAttribution[];
  brandedDatabaseService?: BrandedFoodDatabaseService;
  onBack?: () => void;
}

interface DataSourcesScreenContentProps {
  attributions: FoodSourceAttribution[];
  availableDatabases: BrandedFoodDatabaseManifestItem[];
  databaseError: string | null;
  installProgress: BrandedFoodDatabaseProgress | null;
  installedDatabases: InstalledFoodDatabase[];
  installingDatabaseId: string | null;
  loadingDatabases: boolean;
  showAllDatabases?: boolean;
  userCountryCode?: string | null;
  onBack?: () => void;
  onCancelInstall: () => void;
  onInstallDatabase: (database: BrandedFoodDatabaseManifestItem) => void;
  onRemoveDatabase: (database: InstalledFoodDatabase) => void;
  onRetryDatabases: () => void;
  onShowAllDatabasesChange?: (showAllDatabases: boolean) => void;
}

function formatBytes(sizeBytes?: number): string | null {
  if (!sizeBytes || sizeBytes <= 0) return null;
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  const kb = sizeBytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 10 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

function progressPercent(progress: BrandedFoodDatabaseProgress | null): number | null {
  if (progress?.totalItems !== undefined && progress.totalItems > 0) {
    return Math.min(
      100,
      Math.max(0, Math.round(((progress.completedItems ?? 0) / progress.totalItems) * 100))
    );
  }
  if (!progress?.totalBytes || progress.totalBytes <= 0) return null;
  return Math.min(
    100,
    Math.max(0, Math.round(((progress.receivedBytes ?? 0) / progress.totalBytes) * 100))
  );
}

function formatInstallProgressLabel(progress: BrandedFoodDatabaseProgress | null): string {
  if (progress?.stage === 'extracting') {
    const percent = progressPercent(progress);
    const count =
      progress.totalItems !== undefined
        ? ` ${Math.min(progress.completedItems ?? 0, progress.totalItems).toLocaleString()} of ${progress.totalItems.toLocaleString()} foods`
        : '';
    return `Extracting${count}${percent === null ? '' : ` (${percent}%)`}`;
  }
  if (progress?.stage === 'validating') return 'Validating download...';
  if (progress?.stage === 'installing') return 'Installing foods...';
  if (progress?.stage === 'complete') return 'Complete';
  const percent = progressPercent(progress);
  return `Downloading...${percent === null ? '' : ` ${percent}%`}`;
}

function normaliseCountryCode(countryCode: string | null | undefined): string | null {
  const normalised = countryCode?.trim().toUpperCase();
  return normalised && /^[A-Z]{2}$/.test(normalised) ? normalised : null;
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

export function refreshFoodLibraryAfterDatabaseInstall(): void {
  useFoodStore.getState().loadFoods();
}

export function DataSourcesScreenContent({
  attributions = foodSourceAttributions,
  availableDatabases,
  databaseError,
  installProgress,
  installedDatabases,
  installingDatabaseId,
  loadingDatabases,
  showAllDatabases = false,
  userCountryCode,
  onBack,
  onCancelInstall,
  onInstallDatabase,
  onRemoveDatabase,
  onRetryDatabases,
  onShowAllDatabasesChange,
}: DataSourcesScreenContentProps) {
  const { isDark } = useResolvedTheme();
  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#f3f4f6',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = '#9ca3af';
  const installedById = new Map(installedDatabases.map((database) => [database.id, database]));
  const normalisedUserCountryCode = normaliseCountryCode(userCountryCode);
  const suggestedDatabase = normalisedUserCountryCode
    ? availableDatabases.find(
        (database) => normaliseCountryCode(database.countryCode) === normalisedUserCountryCode
      )
    : undefined;
  const canFilterDatabases = Boolean(suggestedDatabase);
  const orderedDatabases = orderSuggestedBrandedDatabases(
    availableDatabases,
    normalisedUserCountryCode
  );
  const visibleDatabases =
    canFilterDatabases && !showAllDatabases && suggestedDatabase
      ? [suggestedDatabase]
      : orderedDatabases;

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor }} testID="data-sources-screen">
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
        <View className="flex-row items-center mb-5">
          {onBack && (
            <Pressable
              onPress={onBack}
              className="rounded-xl px-3 py-2 mr-3 border"
              style={{
                borderColor: cardStyle.borderColor,
                backgroundColor: cardStyle.backgroundColor,
              }}
              accessibilityRole="button"
              accessibilityLabel="Back to settings"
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

        <Text className="text-sm mb-4" style={{ color: labelColor }}>
          Food search and bundled foods use these source databases and licenses.
        </Text>

        <View className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
          <View className="flex-row items-start justify-between mb-2">
            <Text className="text-base font-semibold flex-1 pr-3" style={{ color: titleColor }}>
              Branded food databases
            </Text>
            <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
              Optional
            </Text>
          </View>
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
                      Showing {suggestedDatabase?.countryName} first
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
              {visibleDatabases.map((database) => {
                const installed = installedById.get(database.id);
                const isInstalling = installingDatabaseId === database.id;
                const isSuggested =
                  normaliseCountryCode(database.countryCode) === normalisedUserCountryCode;
                let progressLabel =
                  database.foodCount === undefined
                    ? 'Food count calculated after download'
                    : `${database.foodCount.toLocaleString()} foods`;
                const sizeLabel = formatBytes(database.sizeBytes ?? undefined);
                if (installed) {
                  progressLabel = `Installed ${installed.version} (${installed.foodCount.toLocaleString()} foods)`;
                }
                if (isInstalling) {
                  progressLabel = formatInstallProgressLabel(installProgress);
                }
                const percentComplete = isInstalling ? progressPercent(installProgress) : null;
                const isExtracting = isInstalling && installProgress?.stage === 'extracting';
                const progressBarWidth =
                  percentComplete === null
                    ? '25%'
                    : (`${Math.max(4, percentComplete)}%` as DimensionValue);
                const progressText = progressLabel;
                return (
                  <View
                    key={database.id}
                    className="border-t py-3"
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
                        {database.countryName}
                      </Text>
                      {isSuggested ? (
                        <Text className="text-xs font-semibold" style={{ color: '#059669' }}>
                          Suggested
                        </Text>
                      ) : null}
                    </View>
                    <Text className="text-xs mt-1 mb-2" style={{ color: mutedColor }}>
                      {sizeLabel && !installed && !isInstalling
                        ? `${progressLabel} - ${sizeLabel}`
                        : progressText}
                    </Text>
                    {isInstalling ? (
                      <View className="mb-3">
                        {isExtracting ? (
                          <View className="mb-3">
                            <Text className="text-xs mb-2" style={{ color: mutedColor }}>
                              Download complete
                            </Text>
                            <View
                              className="h-2 rounded-full overflow-hidden"
                              style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}
                              accessibilityRole="progressbar"
                              accessibilityLabel={`${database.countryName} download progress`}
                              accessibilityValue={{
                                min: 0,
                                max: 100,
                                now: 100,
                                text: 'Download complete',
                              }}
                              testID={`download-progress-${database.id}`}
                            >
                              <View
                                className="h-2 rounded-full"
                                style={{
                                  backgroundColor: '#10b981',
                                  width: '100%',
                                }}
                              />
                            </View>
                          </View>
                        ) : null}
                        <View
                          className="h-2 rounded-full overflow-hidden"
                          style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}
                          accessibilityRole="progressbar"
                          accessibilityLabel={`${database.countryName} ${
                            isExtracting ? 'extraction' : 'download'
                          } progress`}
                          accessibilityValue={{
                            min: 0,
                            max: 100,
                            now: percentComplete ?? 0,
                            text: progressText,
                          }}
                          testID={`${isExtracting ? 'extraction' : 'download'}-progress-${
                            database.id
                          }`}
                        >
                          <View
                            className="h-2 rounded-full"
                            style={{
                              backgroundColor: '#10b981',
                              width: progressBarWidth,
                            }}
                          />
                        </View>
                      </View>
                    ) : null}
                    {isInstalling ? (
                      <Pressable
                        onPress={onCancelInstall}
                        className="rounded-xl px-3 py-2 items-center border"
                        style={{ borderColor: cardStyle.borderColor }}
                        accessibilityRole="button"
                        accessibilityLabel={`Cancel ${database.countryName} branded food database install`}
                      >
                        <Text className="text-sm font-semibold" style={{ color: labelColor }}>
                          Cancel
                        </Text>
                      </Pressable>
                    ) : null}
                    <View className={`${isInstalling ? 'mt-2' : ''} flex-row`}>
                      <Pressable
                        onPress={() => onInstallDatabase(database)}
                        disabled={isInstalling}
                        className="rounded-xl px-3 py-2 items-center border flex-1"
                        style={{
                          borderColor: '#10b981',
                          backgroundColor: isInstalling ? '#d1d5db' : '#059669',
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Download ${database.countryName} branded food database`}
                      >
                        <Text className="text-sm font-semibold text-white">
                          {installed ? 'Update database' : 'Download database'}
                        </Text>
                      </Pressable>
                      {installed ? (
                        <Pressable
                          onPress={() => onRemoveDatabase(installed)}
                          disabled={isInstalling}
                          className="rounded-xl px-3 py-2 items-center border ml-2 flex-1"
                          style={{
                            borderColor: '#dc2626',
                            backgroundColor: isInstalling
                              ? isDark
                                ? '#374151'
                                : '#f3f4f6'
                              : 'transparent',
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${database.countryName} branded food database`}
                        >
                          <Text className="text-sm font-semibold" style={{ color: '#dc2626' }}>
                            Remove database
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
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
                  onPress={() => Linking.openURL(source.licenseUrl)}
                  className="py-1 pr-4 mb-1"
                  accessibilityRole="link"
                  accessibilityLabel={`Open ${source.name} license`}
                >
                  <Text className="text-xs font-semibold" style={{ color: '#059669' }}>
                    License
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => Linking.openURL(source.originalSourceUrl)}
                  className="py-1 pr-4 mb-1"
                  accessibilityRole="link"
                  accessibilityLabel={source.sourceLinkLabel}
                >
                  <Text className="text-xs font-semibold" style={{ color: '#059669' }}>
                    Original source
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => Linking.openURL(source.derivedDatabaseUrl)}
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
  onBack,
}: DataSourcesScreenProps) {
  const service = useMemo(
    () => brandedDatabaseService ?? new BrandedFoodDatabaseService(),
    [brandedDatabaseService]
  );
  const userCountryCode = usePreferencesStore((state) => state.preferences.countryCode);
  const [availableDatabases, setAvailableDatabases] = useState<BrandedFoodDatabaseManifestItem[]>(
    []
  );
  const [installedDatabases, setInstalledDatabases] = useState<InstalledFoodDatabase[]>([]);
  const [loadingDatabases, setLoadingDatabases] = useState(true);
  const [databaseError, setDatabaseError] = useState<string | null>(null);
  const [installingDatabaseId, setInstallingDatabaseId] = useState<string | null>(null);
  const [installProgress, setInstallProgress] = useState<BrandedFoodDatabaseProgress | null>(null);
  const [showAllDatabases, setShowAllDatabases] = useState(false);
  const installAbortController = useRef<AbortController | null>(null);

  const loadBrandedDatabases = useCallback(async () => {
    setLoadingDatabases(true);
    setDatabaseError(null);
    try {
      const [manifest, installed] = await Promise.all([
        service.fetchManifest(),
        Promise.resolve(service.getInstalledDatabases()),
      ]);
      setAvailableDatabases(manifest.databases);
      setInstalledDatabases(installed);
    } catch (error) {
      setDatabaseError(error instanceof Error ? error.message : 'Could not load databases.');
    } finally {
      setLoadingDatabases(false);
    }
  }, [service]);

  useEffect(() => {
    let isMounted = true;
    void Promise.resolve().then(() => {
      if (isMounted) void loadBrandedDatabases();
    });
    return () => {
      isMounted = false;
    };
  }, [loadBrandedDatabases]);

  const installDatabase = async (database: BrandedFoodDatabaseManifestItem) => {
    const abortController = new AbortController();
    installAbortController.current = abortController;
    setInstallingDatabaseId(database.id);
    setDatabaseError(null);
    setInstallProgress(null);
    try {
      await service.install(database, setInstallProgress, { signal: abortController.signal });
      refreshFoodLibraryAfterDatabaseInstall();
      setInstalledDatabases(service.getInstalledDatabases());
    } catch (error) {
      if (isBrandedFoodDatabaseInstallCancelledError(error)) {
        return;
      }
      setDatabaseError(error instanceof Error ? error.message : 'Could not install database.');
    } finally {
      if (installAbortController.current === abortController) {
        installAbortController.current = null;
      }
      setInstallingDatabaseId(null);
      setInstallProgress(null);
    }
  };

  const cancelInstallDatabase = () => {
    installAbortController.current?.abort();
  };

  const removeDatabase = (database: InstalledFoodDatabase) => {
    setDatabaseError(null);
    try {
      service.remove(database);
      refreshFoodLibraryAfterDatabaseInstall();
      setInstalledDatabases(service.getInstalledDatabases());
    } catch (error) {
      setDatabaseError(error instanceof Error ? error.message : 'Could not remove database.');
    }
  };

  return (
    <DataSourcesScreenContent
      attributions={attributions}
      availableDatabases={availableDatabases}
      databaseError={databaseError}
      installedDatabases={installedDatabases}
      installingDatabaseId={installingDatabaseId}
      installProgress={installProgress}
      loadingDatabases={loadingDatabases}
      showAllDatabases={showAllDatabases}
      userCountryCode={userCountryCode}
      onBack={onBack}
      onCancelInstall={cancelInstallDatabase}
      onInstallDatabase={(database) => void installDatabase(database)}
      onRemoveDatabase={removeDatabase}
      onRetryDatabases={() => void loadBrandedDatabases()}
      onShowAllDatabasesChange={setShowAllDatabases}
    />
  );
}
