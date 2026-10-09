import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { InteractionManager } from 'react-native';

import {
  DataSourcesScreenContent,
  confirmBrandedDatabaseRemoval,
  filterAndSortBrandedDatabaseVersions,
  groupBrandedDatabases,
  isBrandedDatabaseDowngrade,
  loadFoodSeedVersionOptions,
  mergeExpandedDatabaseIds,
  orderSuggestedBrandedDatabases,
  refreshFoodLibraryAfterDatabaseInstall,
  scheduleDataSourcesLoad,
} from '../DataSourcesScreen';
import type { FoodSourceAttribution } from '@/data/foodAttribution';
import type { BrandedFoodDatabaseManifestItem } from '@/services/food-database';
import { DatabaseVersionList } from '../DatabaseVersionList';

jest.mock('@/hooks/useResolvedTheme', () => ({
  useResolvedTheme: () => ({ isDark: false }),
}));

const mockRefreshStores = jest.fn();
jest.mock('@/stores/refreshAfterDatasetCommit', () => ({
  refreshStoresAfterDatasetCommit: () => mockRefreshStores(),
}));

const attributions: FoodSourceAttribution[] = [
  {
    id: 'openfoodfacts',
    name: 'Open Food Facts',
    licenseType: 'ODbL 1.0',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
    licenseNotes: 'Open Food Facts images are licensed separately.',
    originalSourceUrl: 'https://world.openfoodfacts.org/',
    derivedDatabaseUrl: 'https://github.com/everlastingcrown/calorie-tracker',
    foodCount: 0,
    usage: 'on_demand',
    attribution:
      'Open Food Facts product data is available under ODbL 1.0 and optional branded databases are stored locally.',
    foodCountLabel: '0 foods bundled; fetched on demand',
    sourceLinkLabel: 'Open Open Food Facts source',
    derivedLinkLabel: 'Open Open Food Facts derived database',
  },
];

const brandedDatabases: BrandedFoodDatabaseManifestItem[] = [
  {
    id: 'off-us',
    countryCode: 'US',
    countryName: 'United States',
    version: '2026-06',
    foodCount: 1250,
    url: 'https://example.com/us.json',
    sha256: 'a'.repeat(64),
    sizeBytes: 4096,
    source: 'Open Food Facts',
    license: 'ODbL 1.0',
  },
  {
    id: 'off-au',
    countryCode: 'AU',
    countryName: 'Australia',
    version: '2026-06',
    foodCount: 900,
    url: 'https://example.com/au.json',
    sha256: 'b'.repeat(64),
    sizeBytes: 2048,
    source: 'Open Food Facts',
    license: 'ODbL 1.0',
  },
];

describe('DataSourcesScreen', () => {
  beforeEach(() => {
    mockRefreshStores.mockClear();
  });

  it('routes every external source link through the install leave guard callback', () => {
    const onOpenLink = jest.fn();
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions,
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: { stage: 'installing' },
      loadingDatabases: false,
      onOpenLink,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    for (const label of [
      'Open Open Food Facts license',
      attributions[0].sourceLinkLabel,
      attributions[0].derivedLinkLabel,
    ]) {
      const link = findByAccessibilityLabel(screen, label);
      (link?.props as { onPress: () => void }).onPress();
    }
    expect(onOpenLink.mock.calls).toEqual([
      [attributions[0].licenseUrl],
      [attributions[0].originalSourceUrl],
      [attributions[0].derivedDatabaseUrl],
    ]);
  });

  it('explains that referenced foods remain usable before database removal', async () => {
    const confirm = jest.fn().mockReturnValue(true);
    Object.defineProperty(globalThis, 'confirm', { configurable: true, value: confirm });
    const installedDatabase = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-06',
      foodCount: 1250,
      source: 'Open Food Facts',
      license: 'ODbL 1.0',
      sha256: 'a'.repeat(64),
      sizeBytes: 4096,
      installedAt: '2026-06-10T00:00:00.000Z',
      updatedAt: '2026-06-10T00:00:00.000Z',
    };

    await expect(confirmBrandedDatabaseRemoval(installedDatabase)).resolves.toBe(true);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('diary entries or saved meals'));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('continue to work'));
    Reflect.deleteProperty(globalThis, 'confirm');
  });

  it('shows the selected strategy and forwards each dataset choice', () => {
    const onDatasetUpdateStrategyChange = jest.fn();
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      datasetUpdateStrategy: 'manual',
      onDatasetUpdateStrategyChange,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    for (const [label, value] of [
      ['Auto update', 'auto'],
      ['Notify when available', 'notify'],
      ['Manual update', 'manual'],
    ]) {
      const choice = findByAccessibilityLabel(screen, label);
      const props = choice?.props as {
        onPress: () => void;
        accessibilityState: { checked: boolean };
        'aria-checked': boolean;
      };
      expect(props.accessibilityState.checked).toBe(value === 'manual');
      expect(props['aria-checked']).toBe(value === 'manual');
      props.onPress();
      expect(onDatasetUpdateStrategyChange).toHaveBeenLastCalledWith(value);
    }
  });

  it('renders attribution, available branded databases, and links', async () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions,
      availableDatabases: [
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1250,
          url: 'https://example.com/us.json',
          sha256: 'a'.repeat(64),
          sizeBytes: 4096,
          source: 'Open Food Facts',
          license: 'ODbL 1.0',
        },
      ],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onBack: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const text = normaliseText(collectText(screen).join(' '));

    expect(text).toContain('Data Sources');
    expect(text).toContain('Branded food databases');
    expect(text).toContain('Database licenses');
    expect(text).toContain('United States');
    expect(text).toContain('1,250 foods');
    expect(text).toContain('4.0 KB');
    expect(text).toContain('Open Food Facts');
    expect(text).toContain('ODbL 1.0');
    expect(text).toContain('Open Food Facts images are licensed separately.');
    expect(text).toContain('0 foods bundled; fetched on demand');
    expect(findByAccessibilityLabel(screen, 'Back to settings')).toBeTruthy();
    expect(findByAccessibilityLabel(screen, 'Open Open Food Facts license')).toBeTruthy();
    expect(findByAccessibilityLabel(screen, 'Open Open Food Facts source')).toBeTruthy();
    expect(
      findByAccessibilityLabel(
        screen,
        'Download United States branded food database version 2026-06'
      )
    ).toBeTruthy();
  });

  it('waits for navigation interactions before starting data source work', () => {
    let scheduledLoad: (() => void) | undefined;
    const cancel = jest.fn();
    const interactionSpy = jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation((load) => {
        if (typeof load === 'function') scheduledLoad = load;
        return { cancel } as never;
      });
    const load = jest.fn();

    const task = scheduleDataSourcesLoad(load);

    expect(load).not.toHaveBeenCalled();
    scheduledLoad?.();
    expect(load).toHaveBeenCalledTimes(1);

    task.cancel();
    expect(cancel).toHaveBeenCalledTimes(1);
    interactionSpy.mockRestore();
  });

  it('starts data source work immediately on web', () => {
    const load = jest.fn();

    const task = scheduleDataSourcesLoad(load, 'web');

    expect(load).toHaveBeenCalledTimes(1);
    expect(() => task.cancel()).not.toThrow();
  });

  it('expands newly received database update targets without closing an open group', () => {
    const expandedIds = ['off-au'];

    expect(mergeExpandedDatabaseIds(expandedIds, ['bundled-food-seed', 'off-us'])).toEqual([
      'off-au',
      'off-us',
    ]);
    expect(mergeExpandedDatabaseIds(expandedIds, ['off-au'])).toBe(expandedIds);
  });

  it('loads seed version metadata without installing a database implicitly', async () => {
    const fetchIndex = jest.fn().mockResolvedValue({
      schemaVersion: 1,
      updatedAt: '2026-07-22T08:46:42.000Z',
      latestVerified: null,
      versions: [],
    });
    const installVersion = jest.fn();

    const options = await loadFoodSeedVersionOptions({ fetchIndex, installVersion } as never);

    expect(installVersion).not.toHaveBeenCalled();
    expect(options).toEqual({
      versions: [],
      latestVerifiedVersionId: null,
      updatedAt: '2026-07-22T08:46:42.000Z',
    });
  });

  it('exposes independent manifest refresh controls and last-updated metadata', () => {
    const onRefreshDatabases = jest.fn();
    const onRefreshSeedVersions = jest.fn();
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [],
      databaseError: null,
      databaseManifestUpdatedAt: '2026-07-22T08:46:42.000Z',
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      seedIndexUpdatedAt: '2026-07-23T08:46:42.000Z',
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onRefreshDatabases,
      onRefreshSeedVersions,
    });

    const brandedRefresh = findByAccessibilityLabel(screen, 'Refresh branded food databases');
    const seedRefresh = findByAccessibilityLabel(screen, 'Refresh bundled food seed versions');
    (brandedRefresh?.props as { onPress: () => void }).onPress();
    (seedRefresh?.props as { onPress: () => void }).onPress();

    expect(onRefreshDatabases).toHaveBeenCalledTimes(1);
    expect(onRefreshSeedVersions).toHaveBeenCalledTimes(1);
    expect(normaliseText(collectText(screen).join(' '))).toContain('Last updated');
  });

  it('lists verified seed versions and allows an explicit compatible pick', () => {
    const onSelectSeedVersion = jest.fn();
    const version = {
      versionId: '2.0.0+20260719T091437Z',
      semver: '2.0.0',
      compatibility: 'non-backward-compatible' as const,
      runAt: '2026-07-19T09:14:37.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260719T091437Z',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.com/foods.seed.json.gz',
        brandedTemplate: 'https://example.com/foods-{country}.branded.json.gz',
        manifest: 'https://example.com/foods.manifest.json',
        sha256: 'a'.repeat(64),
      },
    };
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      seedVersions: [version],
      showSeedVersions: true,
      selectedSeedVersionId: null,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onSelectSeedVersion,
    });

    const text = normaliseText(collectText(screen).join(' '));
    expect(text).toContain('Version 2.0.0');
    expect(text).toContain('Compatible');
    expect(text).toContain('Breaking schema release');

    const button = findByAccessibilityLabel(screen, `Use food seed ${version.versionId}`);
    (button?.props as { onPress: () => void }).onPress();
    expect(onSelectSeedVersion).toHaveBeenCalledWith(version);
  });

  it('clearly refuses a seed schema this app cannot load', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      seedVersions: [
        {
          versionId: '3.0.0+20260720T000000Z',
          semver: '3.0.0',
          compatibility: 'non-backward-compatible',
          runAt: '2026-07-20T00:00:00.000Z',
          verified: true,
          releaseTag: 'food-seed-v3.0.0-20260720T000000Z',
          compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
          assets: {
            generic: 'https://example.com/v3.json.gz',
            brandedTemplate: 'https://example.com/foods-{country}.json.gz',
            manifest: 'https://example.com/v3-manifest.json',
            sha256: 'b'.repeat(64),
          },
        },
      ],
      showSeedVersions: true,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    const text = normaliseText(collectText(screen).join(' '));
    expect(text).toContain('Requires newer app');
    expect(text).toContain('Unavailable');
  });

  it('highlights the active seed, update availability, and verification of every row', () => {
    const version = (versionId: string, semver: string, runAt: string, verified: boolean) => ({
      versionId,
      semver,
      compatibility: 'compatible' as const,
      runAt,
      verified,
      releaseTag: `food-seed-${versionId}`,
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: `https://example.com/${versionId}.json.gz`,
        brandedTemplate: 'https://example.com/foods-{country}.json.gz',
        manifest: `https://example.com/${versionId}-manifest.json`,
        sha256: 'c'.repeat(64),
      },
    });
    const latest = {
      ...version('2.1.0+20260720T080000Z', '2.1.0', '2026-07-20T08:00:00.000Z', true),
      changelog: ['Added more common foods'],
    };
    const active = version('2.0.0+20260719T091437Z', '2.0.0', '2026-07-19T09:14:37.000Z', true);
    const pending = version(
      '2.2.0+sha.1234567890abcdef1234567890abcdef',
      '2.2.0',
      '2026-07-21T08:00:00.000Z',
      false
    );
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      seedVersions: [pending, latest, active],
      showSeedVersions: true,
      latestVerifiedSeedVersionId: latest.versionId,
      selectedSeedVersionId: active.versionId,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    const text = normaliseText(collectText(screen).join(' '));
    expect(text).toContain('Active version 2.0.0');
    expect(text).toContain('Verified update available');
    expect(text).toContain('Version 2.1.0 is ready to use.');
    expect(text).toContain('Available version 2.1.0');
    expect(text).toContain('Update available');
    expect(text).toContain('Added more common foods');
    expect(text).toContain('Unverified');
    expect(
      findByAccessibilityLabel(screen, `Active food seed version ${active.versionId}`)
    ).toBeTruthy();

    const pendingButton = findByAccessibilityLabel(screen, `Use food seed ${pending.versionId}`);
    expect((pendingButton?.props as { disabled: boolean }).disabled).toBe(true);
  });

  it('collapses seed version history behind an explicit disclosure by default', () => {
    const version = {
      versionId: '2.1.0+20260720T080000Z',
      semver: '2.1.0',
      compatibility: 'compatible' as const,
      runAt: '2026-07-20T08:00:00.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.1.0-20260720T080000Z',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.com/foods.seed.json.gz',
        brandedTemplate: 'https://example.com/foods-{country}.branded.json.gz',
        manifest: 'https://example.com/foods.manifest.json',
        sha256: 'd'.repeat(64),
      },
    };
    const onShowSeedVersionsChange = jest.fn();
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: false,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      seedVersions: [version],
      selectedSeedVersionId: version.versionId,
      userCountryCode: 'AU',
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onShowSeedVersionsChange,
    });

    const text = normaliseText(collectText(screen).join(' '));
    expect(text).toContain('Active version 2.1.0');
    expect(text).toContain('Browse seed versions');
    expect(text).toContain('Australia');
    expect(text).not.toContain('Backward-compatible schema');
    expect(findByAccessibilityLabel(screen, `Use food seed ${version.versionId}`)).toBeNull();

    (
      findByAccessibilityLabel(screen, 'Browse seed versions')?.props as
        | { onPress?: () => void }
        | undefined
    )?.onPress?.();
    expect(onShowSeedVersionsChange).toHaveBeenCalledWith(true);
  });

  it('filters, sorts, and paginates seeded releases through the shared version list', () => {
    const versions = Array.from({ length: 7 }, (_, index) => {
      const release = index + 1;
      return {
        versionId: `2.0.${release}+2026080${release}T080000Z`,
        semver: `2.0.${release}`,
        compatibility: 'compatible' as const,
        runAt: `2026-08-0${release}T08:00:00.000Z`,
        verified: true,
        releaseTag: `food-seed-v2.0.${release}`,
        compression: {
          codec: 'gzip' as const,
          mediaType: 'application/gzip',
          fileExtension: '.gz',
        },
        assets: {
          generic: `https://example.com/2.0.${release}.json.gz`,
          brandedTemplate: 'https://example.com/foods-{country}.json.gz',
          manifest: `https://example.com/2.0.${release}-manifest.json`,
          sha256: 'e'.repeat(64),
        },
      };
    });
    const onFilterChange = jest.fn();
    const onSortChange = jest.fn();
    const onShowAllChange = jest.fn();
    const baseProps = {
      attributions: [],
      availableDatabases: [],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      seedVersions: versions,
      showSeedVersions: true,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onSeedVersionFilterChange: onFilterChange,
      onSeedVersionSortChange: onSortChange,
      onShowAllSeedVersionsChange: onShowAllChange,
    };
    const cappedScreen = DataSourcesScreenContent(baseProps);
    const cappedText = normaliseText(collectText(cappedScreen).join(' '));

    expect(cappedText).toContain('Version 2.0.7');
    expect(cappedText).toContain('Version 2.0.3');
    expect(cappedText).not.toContain('Version 2.0.2');
    expect(
      findByAccessibilityLabel(cappedScreen, '5 of 7 seed versions shown, sorted newest first')
    ).toBeTruthy();

    (
      findByAccessibilityLabel(cappedScreen, 'Filter seed versions')?.props as {
        onChangeText: (filter: string) => void;
      }
    ).onChangeText('2.0.1');
    expect(onFilterChange).toHaveBeenCalledWith('2.0.1');

    (
      findByAccessibilityLabel(cappedScreen, 'Sort seed versions oldest first')?.props as {
        onPress: () => void;
      }
    ).onPress();
    expect(onSortChange).toHaveBeenCalledWith('oldest');

    (
      findByAccessibilityLabel(cappedScreen, 'Show all seed versions')?.props as {
        onPress: () => void;
      }
    ).onPress();
    expect(onShowAllChange).toHaveBeenCalledWith(true);

    const filteredScreen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      ...baseProps,
      seedVersionFilter: '2.0.1',
    });
    const filteredText = normaliseText(collectText(filteredScreen).join(' '));
    expect(filteredText).toContain('Version 2.0.1');
    expect(filteredText).not.toContain('Version 2.0.7');
  });

  it('orders the branded database matching the user country first', () => {
    expect(
      orderSuggestedBrandedDatabases(brandedDatabases, 'au').map((database) => database.id)
    ).toEqual(['off-au', 'off-us']);
  });

  it('groups branded database releases into one dataset tile', () => {
    const olderVersion = { ...brandedDatabases[0], version: '2026-05' };

    expect(groupBrandedDatabases([...brandedDatabases, olderVersion])).toEqual([
      {
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        versions: [brandedDatabases[0], olderVersion],
      },
      {
        id: 'off-au',
        countryCode: 'AU',
        countryName: 'Australia',
        versions: [brandedDatabases[1]],
      },
    ]);
  });

  it('shows only the suggested country database by default when the user country matches', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      showAllDatabases: false,
      userCountryCode: 'AU',
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onShowAllDatabasesChange: jest.fn(),
    });
    const text = normaliseText(collectText(screen).join(' '));

    expect(text).toContain('Suggested for AU');
    expect(text).toContain('Showing Australia first');
    expect(text).toContain('Australia');
    expect(text).toContain('Suggested');
    expect(text).not.toContain('United States');
    expect(findByAccessibilityLabel(screen, 'Show all branded databases')).toBeTruthy();
  });

  it('shows all databases with the suggested country first when the toggle is enabled', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      showAllDatabases: true,
      userCountryCode: 'AU',
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onShowAllDatabasesChange: jest.fn(),
    });
    const text = normaliseText(collectText(screen).join(' '));

    expect(text.indexOf('Australia')).toBeLessThan(text.indexOf('United States'));
    expect(text).toContain('United States');
  });

  it('keeps installed databases and their version actions visible when the toggle is disabled', () => {
    const installedDatabase = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-06',
      foodCount: 1250,
      source: 'Open Food Facts',
      license: 'ODbL 1.0',
      sha256: 'a'.repeat(64),
      sizeBytes: 4096,
      installedAt: '2026-06-10T00:00:00.000Z',
      updatedAt: '2026-06-10T00:00:00.000Z',
    };
    const olderVersion = {
      ...brandedDatabases[0],
      version: '2026-05',
    };
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [...brandedDatabases, olderVersion],
      databaseError: null,
      installedDatabases: [installedDatabase],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      expandedBrandedDatabaseIds: ['off-us'],
      onCancelInstall: jest.fn(),
      showAllDatabases: false,
      userCountryCode: 'AU',
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onShowAllDatabasesChange: jest.fn(),
    });
    const text = normaliseText(collectText(screen).join(' '));

    expect(text).toContain('Australia');
    expect(text).toContain('United States');
    expect(text).toContain(`Active version ${installedDatabase.version}`);
    expect(
      findByAccessibilityLabel(screen, 'Remove United States branded food database')
    ).toBeTruthy();
    expect(
      findByAccessibilityLabel(
        screen,
        `Use United States branded food database version ${olderVersion.version}`
      )
    ).toBeTruthy();
  });

  it('shows all branded databases as before when no user country is set', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      userCountryCode: null,
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const text = collectText(screen).join(' ');

    expect(text).toContain('United States');
    expect(text).toContain('Australia');
    expect(text).not.toContain('Suggested for');
  });

  it('installs a selected branded database', async () => {
    const onInstallDatabase = jest.fn();
    const database = {
      id: 'off-au',
      countryCode: 'AU',
      countryName: 'Australia',
      version: '2026-06',
      foodCount: 10,
      url: 'https://example.com/au.json',
      sha256: 'b'.repeat(64),
      source: 'Open Food Facts',
    };
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [database],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase,
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    const button = findByAccessibilityLabel(
      screen,
      'Download Australia branded food database version 2026-06'
    );
    (button?.props as { onPress: () => void }).onPress();

    expect(onInstallDatabase).toHaveBeenCalledWith(database);
  });

  it('renders download progress for the active branded database', async () => {
    const onCancelInstall = jest.fn();
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 10,
          url: 'https://example.com/us.json',
          sha256: 'c'.repeat(64),
          source: 'Open Food Facts',
        },
      ],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: {
        stage: 'downloading',
        receivedBytes: 50,
        totalBytes: 100,
      },
      loadingDatabases: false,
      onCancelInstall,
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const text = collectText(screen).join(' ');
    const progressBar = findByTestID(screen, 'install-progress-off-us');
    const cancelButton = findByAccessibilityLabel(
      screen,
      'Cancel United States branded food database install'
    );
    const progressBarProps = progressBar?.props as
      | { accessibilityRole?: string; accessibilityValue?: unknown }
      | undefined;

    expect(text).toContain('Downloading');
    expect(text).toContain('50%');
    expect(cancelButton).toBeTruthy();
    (cancelButton?.props as { onPress: () => void }).onPress();
    expect(onCancelInstall).toHaveBeenCalledTimes(1);
    expect(progressBarProps?.accessibilityRole).toBe('progressbar');
    expect(progressBarProps?.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 7,
      text: '50%',
    });
  });

  it('keeps cancellation enabled while the atomic install commit finishes', () => {
    const onCancelInstall = jest.fn();
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [brandedDatabases[0]],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: { stage: 'finalizing' },
      loadingDatabases: false,
      onCancelInstall,
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const cancel = findByAccessibilityLabel(
      screen,
      'Cancel United States branded food database install'
    );

    expect(collectText(screen).join(' ')).toContain('Cancel');
    expect((cancel?.props as { disabled?: boolean }).disabled).not.toBe(true);
    (cancel?.props as { onPress: () => void }).onPress();
    expect(onCancelInstall).toHaveBeenCalledTimes(1);
  });

  it('shows immediate feedback while cancellation cleanup is in flight', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [brandedDatabases[0]],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: { stage: 'cancelling' },
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    expect(collectText(screen).join(' ')).toContain('Cancelling installation');
    expect(collectText(screen).join(' ')).toContain('Cancelling...');
    expect(
      findByAccessibilityLabel(screen, 'Cancelling United States branded food database install')
    ).toBeTruthy();
  });

  it('shows only determinate progress while download bytes have a total', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [brandedDatabases[0]],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: {
        stage: 'downloading',
        receivedBytes: 1,
        totalBytes: 100,
      },
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    expect(collectText(screen).join(' ')).toContain('1%');
    expect(findByAccessibilityLabel(screen, 'United States Downloading, in progress')).toBeNull();
    expect(findByTestID(screen, 'install-progress-off-us')).toBeTruthy();
  });

  it('advances to an equal stage boundary and announces indeterminate work', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [brandedDatabases[0]],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: { stage: 'validating' },
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const progressBar = findByTestID(screen, 'install-progress-off-us');

    expect(
      findByAccessibilityLabel(screen, 'United States Verifying download, in progress')
    ).toBeTruthy();
    expect((progressBar?.props as { accessibilityValue?: unknown }).accessibilityValue).toEqual({
      min: 0,
      max: 100,
      text: 'Verifying download, in progress',
    });
  });

  it('renders each install failure beside its dataset with a local retry action', () => {
    const onInstallDatabase = jest.fn();
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      databaseInstallErrors: {
        'off-us:2026-06': 'Download timed out.',
        'off-au:2026-06': 'Not enough storage.',
      },
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      showAllDatabases: false,
      userCountryCode: 'US',
      onCancelInstall: jest.fn(),
      onInstallDatabase,
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const usError = findByTestID(screen, 'install-error-off-us-2026-06');
    const auError = findByTestID(screen, 'install-error-off-au-2026-06');
    const retry = findByAccessibilityLabel(
      screen,
      'Retry United States branded food database version 2026-06 install'
    );

    (retry?.props as { onPress: () => void }).onPress();

    expect(normaliseText(collectText(usError).join(' '))).toContain(
      'United States version 2026-06 failed to install Download timed out.'
    );
    expect(normaliseText(collectText(auError).join(' '))).toContain(
      'Australia version 2026-06 failed to install Not enough storage.'
    );
    expect(onInstallDatabase).toHaveBeenCalledWith(brandedDatabases[0]);
  });

  it('keeps a failed alternate version visible when the country is collapsed', () => {
    const alternateVersion = { ...brandedDatabases[0], version: '2026-05' };
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [brandedDatabases[0], alternateVersion],
      databaseError: null,
      databaseInstallErrors: { 'off-us:2026-05': 'Checksum did not match.' },
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    expect(findByTestID(screen, 'install-error-off-us-2026-05')).toBeTruthy();
    expect(
      findByAccessibilityLabel(
        screen,
        'Retry United States branded food database version 2026-05 install'
      )
    ).toBeTruthy();
  });

  it('renders record progress with a compact completed-download step', async () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 10,
          url: 'https://example.com/us.json',
          sha256: 'c'.repeat(64),
          source: 'Open Food Facts',
        },
      ],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: {
        stage: 'parsing',
        completedItems: 5,
        totalItems: 10,
      },
      showSlowInstallMessage: true,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const text = collectText(screen).join(' ');
    const progressBar = findByTestID(screen, 'install-progress-off-us');
    const progressBarProps = progressBar?.props as
      | { accessibilityRole?: string; accessibilityValue?: unknown }
      | undefined;

    expect(text).toContain('Download complete');
    expect(text).toContain('Validating foods');
    expect(text).toContain('5 of 10 foods');
    expect(text).toContain('Large databases can take a few minutes.');
    expect(progressBarProps?.accessibilityRole).toBe('progressbar');
    expect(progressBarProps?.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 64,
      text: '5 of 10 foods',
    });
  });

  it('renders increasing saved-food progress when the release has no declared total', () => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [{ ...brandedDatabases[0], foodCount: undefined }],
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: 'off-us:2026-06',
      installProgress: { stage: 'installing', completedItems: 4_000 },
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const progressBar = findByTestID(screen, 'install-progress-off-us');

    expect(collectText(screen).join(' ')).toContain('4,000 foods saved · exact total unavailable');
    expect((progressBar?.props as { accessibilityValue?: unknown }).accessibilityValue).toEqual({
      min: 0,
      max: 100,
      text: '4,000 foods saved · exact total unavailable, in progress',
    });
  });

  it('reconciles nutrition stores after a manual dataset commit', () => {
    refreshFoodLibraryAfterDatabaseInstall();

    expect(mockRefreshStores).toHaveBeenCalledTimes(1);
  });

  it('removes a selected installed branded database', () => {
    const onRemoveDatabase = jest.fn();
    const installedDatabase = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-06',
      foodCount: 1250,
      source: 'Open Food Facts',
      license: 'ODbL 1.0',
      sha256: 'a'.repeat(64),
      sizeBytes: 4096,
      installedAt: '2026-06-10T00:00:00.000Z',
      updatedAt: '2026-06-10T00:00:00.000Z',
    };
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [installedDatabase],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase,
      onRetryDatabases: jest.fn(),
    });

    const button = findByAccessibilityLabel(screen, 'Remove United States branded food database');
    (button?.props as { onPress: () => void }).onPress();

    expect(collectText(screen).join(' ')).toContain('Remove database');
    expect(onRemoveDatabase).toHaveBeenCalledWith(installedDatabase);
  });

  it('shows an accessible busy state and prevents leaving during database removal', () => {
    const installedDatabase = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-06',
      foodCount: 600_000,
      source: 'Open Food Facts',
      license: 'ODbL 1.0',
      sha256: 'a'.repeat(64),
      sizeBytes: 4096,
      installedAt: '2026-06-10T00:00:00.000Z',
      updatedAt: '2026-06-10T00:00:00.000Z',
    };
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [installedDatabase],
      installingDatabaseId: null,
      removingDatabaseId: installedDatabase.id,
      installProgress: null,
      loadingDatabases: false,
      onBack: jest.fn(),
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    const button = findByAccessibilityLabel(screen, 'Removing United States branded food database');
    const backButton = findByAccessibilityLabel(screen, 'Back to settings');

    expect(collectText(screen).join(' ')).toContain('Removing...');
    expect((button?.props as { accessibilityState?: unknown }).accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    expect((backButton?.props as { accessibilityState?: unknown }).accessibilityState).toEqual({
      disabled: true,
    });
  });

  it.each([
    ['success', 'United States branded food database removed.'],
    ['error', 'Could not remove database.'],
  ] as const)('shows the database removal %s state', (type, message) => {
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: brandedDatabases,
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      removalStatus: { type, message },
      installProgress: null,
      loadingDatabases: false,
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });

    expect(collectText(screen).join(' ')).toContain(message);
  });

  it('shows one tile with an active version box and expandable alternate releases', () => {
    const installedDatabase = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2.0.0+20260724T043155Z',
      foodCount: 1250,
      source: 'Open Food Facts',
      license: 'ODbL 1.0',
      sha256: 'a'.repeat(64),
      sizeBytes: 4096,
      installedAt: '2026-07-24T05:00:00.000Z',
      updatedAt: '2026-07-24T04:31:55.000Z',
    };
    const older = {
      ...brandedDatabases[0],
      version: '2.0.0+20260722T084642Z',
      updatedAt: '2026-07-22T08:46:42.000Z',
    };
    const current = {
      ...brandedDatabases[0],
      version: installedDatabase.version,
      updatedAt: installedDatabase.updatedAt,
    };
    const screen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      attributions: [],
      availableDatabases: [current, older],
      databaseError: null,
      installedDatabases: [installedDatabase],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      expandedBrandedDatabaseIds: ['off-us'],
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
    });
    const text = normaliseText(collectText(screen).join(' '));

    expect(text).toContain(`Active version ${installedDatabase.version}`);
    expect(text).toContain(`Version ${older.version}`);
    expect(text).toContain('Released');
    expect(findAllByTestID(screen, 'branded-database-tile-off-us')).toHaveLength(1);
    expect(
      findByAccessibilityLabel(
        screen,
        `Active United States branded food database version ${installedDatabase.version}`
      )
    ).toBeTruthy();
    expect(
      findByAccessibilityLabel(
        screen,
        `Use United States branded food database version ${older.version}`
      )
    ).toBeTruthy();
  });

  it('filters, sorts, and caps a long branded database version list', () => {
    const versions = Array.from({ length: 7 }, (_, index) => ({
      ...brandedDatabases[0],
      version: `release-${index + 1}`,
      foodCount: 1001 + index,
      updatedAt: `2026-08-0${index + 1}T08:00:00.000Z`,
    }));
    const onFilterChange = jest.fn();
    const onSortChange = jest.fn();
    const onShowAllChange = jest.fn();
    const baseProps = {
      attributions: [],
      availableDatabases: versions,
      databaseError: null,
      installedDatabases: [],
      installingDatabaseId: null,
      installProgress: null,
      loadingDatabases: false,
      expandedBrandedDatabaseIds: ['off-us'],
      onCancelInstall: jest.fn(),
      onInstallDatabase: jest.fn(),
      onRemoveDatabase: jest.fn(),
      onRetryDatabases: jest.fn(),
      onBrandedDatabaseVersionFilterChange: onFilterChange,
      onBrandedDatabaseVersionSortChange: onSortChange,
      onShowAllBrandedDatabaseVersionsChange: onShowAllChange,
    };
    const cappedScreen = DataSourcesScreenContent(baseProps);
    const cappedText = normaliseText(collectText(cappedScreen).join(' '));

    expect(cappedText).toContain('Version release-7');
    expect(cappedText).toContain('Version release-3');
    expect(cappedText).not.toContain('Version release-2');
    expect(cappedText).not.toContain('Version release-1');
    expect(
      findByAccessibilityLabel(
        cappedScreen,
        '5 of 7 United States branded food database versions shown, sorted newest first'
      )
    ).toBeTruthy();

    const filterInput = findByAccessibilityLabel(
      cappedScreen,
      'Filter United States branded food database versions'
    );
    (filterInput?.props as { onChangeText: (filter: string) => void }).onChangeText('1,001');
    expect(onFilterChange).toHaveBeenCalledWith('off-us', '1,001');

    const sortButton = findByAccessibilityLabel(
      cappedScreen,
      'Sort United States branded food database versions oldest first'
    );
    (sortButton?.props as { onPress: () => void }).onPress();
    expect(onSortChange).toHaveBeenCalledWith('off-us', 'oldest');

    const showAllButton = findByAccessibilityLabel(
      cappedScreen,
      'Show all United States branded food database versions'
    );
    (showAllButton?.props as { onPress: () => void }).onPress();
    expect(onShowAllChange).toHaveBeenCalledWith('off-us', true);

    const filteredScreen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      ...baseProps,
      brandedDatabaseVersionFilters: { 'off-us': '1,001' },
    });
    const filteredText = normaliseText(collectText(filteredScreen).join(' '));
    expect(filteredText).toContain('Version release-1');
    expect(filteredText).not.toContain('Version release-7');

    const oldestFirstScreen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      ...baseProps,
      brandedDatabaseVersionSorts: { 'off-us': 'oldest' },
    });
    const oldestFirstText = normaliseText(collectText(oldestFirstScreen).join(' '));
    expect(oldestFirstText).toContain('Version release-3');
    expect(oldestFirstText).toContain('Version release-7');
    expect(oldestFirstText).not.toContain('Version release-2');
    expect(oldestFirstText.indexOf('Version release-3')).toBeLessThan(
      oldestFirstText.indexOf('Version release-7')
    );

    const showAllScreen = DataSourcesScreenContent({
      showTechnicalDetails: true,
      ...baseProps,
      showAllBrandedDatabaseVersionIds: ['off-us'],
    });
    const showAllText = normaliseText(collectText(showAllScreen).join(' '));
    expect(showAllText).toContain('Version release-1');
    expect(showAllText).toContain('Version release-7');
  });

  it('filters branded versions by release date and food count substrings', () => {
    const versions = [
      {
        ...brandedDatabases[0],
        version: 'alpha',
        foodCount: 12345,
        updatedAt: '2026-08-03T08:00:00.000Z',
      },
      {
        ...brandedDatabases[0],
        version: 'beta',
        foodCount: 987,
        updatedAt: '2026-07-01T08:00:00.000Z',
      },
    ];

    expect(filterAndSortBrandedDatabaseVersions(versions, '12,345', 'newest')).toEqual([
      versions[0],
    ]);
    expect(filterAndSortBrandedDatabaseVersions(versions, 'Aug', 'newest')).toEqual([versions[0]]);
  });

  it('identifies an older branded database release as a downgrade', () => {
    const installed = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: 'new',
      foodCount: 1,
      source: 'Open Food Facts',
      license: null,
      sha256: 'a'.repeat(64),
      sizeBytes: 100,
      installedAt: '2026-07-24T05:00:00.000Z',
      updatedAt: '2026-07-24T04:31:55.000Z',
    };

    expect(
      isBrandedDatabaseDowngrade(
        { ...brandedDatabases[0], version: 'old', updatedAt: '2026-07-22T08:46:42.000Z' },
        installed
      )
    ).toBe(true);
    expect(
      isBrandedDatabaseDowngrade(
        { ...brandedDatabases[0], version: 'newer', updatedAt: '2026-07-25T08:46:42.000Z' },
        installed
      )
    ).toBe(false);
  });
});

function collectText(node: unknown): string[] {
  const expandedNode = expandDatabaseVersionList(node);
  if (expandedNode !== node) return collectText(expandedNode);
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) return node.flatMap(collectText);
    return [];
  }

  const props = node.props as { children?: unknown };
  return collectText(props.children);
}

function normaliseText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function findByAccessibilityLabel(node: unknown, label: string): React.ReactElement | null {
  const expandedNode = expandDatabaseVersionList(node);
  if (expandedNode !== node) return findByAccessibilityLabel(expandedNode, label);
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const match = findByAccessibilityLabel(child, label);
        if (match) return match;
      }
    }
    return null;
  }

  const props = node.props as { accessibilityLabel?: string; children?: unknown };
  if (props.accessibilityLabel === label) return node;
  return findByAccessibilityLabel(props.children, label);
}

function findAllByTestID(node: unknown, testID: string): React.ReactElement[] {
  const expandedNode = expandDatabaseVersionList(node);
  if (expandedNode !== node) return findAllByTestID(expandedNode, testID);
  if (!React.isValidElement(node)) {
    return Array.isArray(node) ? node.flatMap((child) => findAllByTestID(child, testID)) : [];
  }
  const props = node.props as { children?: unknown; testID?: string };
  return [...(props.testID === testID ? [node] : []), ...findAllByTestID(props.children, testID)];
}

function findByTestID(node: unknown, testID: string): React.ReactElement | null {
  const expandedNode = expandDatabaseVersionList(node);
  if (expandedNode !== node) return findByTestID(expandedNode, testID);
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const match = findByTestID(child, testID);
        if (match) return match;
      }
    }
    return null;
  }

  const props = node.props as { testID?: string; children?: unknown };
  if (props.testID === testID) return node;
  return findByTestID(props.children, testID);
}

function expandDatabaseVersionList(node: unknown): unknown {
  if (!React.isValidElement(node) || node.type !== DatabaseVersionList) return node;
  return DatabaseVersionList(node.props as never);
}

it('hides technical metadata by default and lets users reveal and hide it', () => {
  const version = {
    versionId: '2.0.0+20260719T091437Z',
    semver: '2.0.0',
    compatibility: 'compatible' as const,
    runAt: '2026-07-19T09:14:37.000Z',
    verified: true,
    releaseTag: 'food-seed-v2.0.0-20260719T091437Z',
    compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
    assets: { generic: '', brandedTemplate: '', manifest: '', sha256: '' },
  };
  function Screen() {
    const [show, setShow] = React.useState(false);
    return (
      <DataSourcesScreenContent
        attributions={[]}
        availableDatabases={[
          { ...brandedDatabases[0], version: version.versionId, updatedAt: version.runAt },
        ]}
        databaseError={null}
        installedDatabases={[]}
        installingDatabaseId={null}
        installProgress={null}
        loadingDatabases={false}
        seedVersions={[version]}
        selectedSeedVersionId={version.versionId}
        showSeedVersions
        showTechnicalDetails={show}
        onShowTechnicalDetailsChange={setShow}
        onCancelInstall={jest.fn()}
        onInstallDatabase={jest.fn()}
        onRemoveDatabase={jest.fn()}
        onRetryDatabases={jest.fn()}
      />
    );
  }
  const screen = render(<Screen />);
  expect(screen.queryAllByText(version.versionId)).toHaveLength(0);
  expect(screen.queryByText('Backward-compatible schema')).toBeNull();
  expect(screen.getAllByText('Version 2.0.0').length).toBeGreaterThan(0);
  expect(screen.queryByLabelText(`Use food seed ${version.versionId}`)).toBeNull();
  fireEvent.press(screen.getByText('Show technical details'));
  expect(screen.getAllByText(version.versionId).length).toBeGreaterThan(0);
  expect(screen.getByText('Backward-compatible schema')).toBeTruthy();
  expect(screen.getByText(`Version ${version.versionId}`)).toBeTruthy();
  fireEvent.press(screen.getByText('Hide technical details'));
  expect(screen.queryAllByText(version.versionId)).toHaveLength(0);
  expect(screen.queryByText('Backward-compatible schema')).toBeNull();
});
