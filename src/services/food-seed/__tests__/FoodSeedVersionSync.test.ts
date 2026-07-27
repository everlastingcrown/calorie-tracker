const mockFetchIndex = jest.fn();
const mockInstallVersion = jest.fn();
const mockSetFoodSeedVersionPreference = jest.fn();
const mockLoadFrequentAndRecent = jest.fn();

jest.mock('@/stores/preferencesStore', () => ({
  usePreferencesStore: {
    getState: () => ({
      preferences: { foodSeedVersionId: null },
      setFoodSeedVersionPreference: mockSetFoodSeedVersionPreference,
    }),
  },
}));

jest.mock('@/stores/foodStore', () => ({
  useFoodStore: { getState: () => ({ loadFrequentAndRecent: mockLoadFrequentAndRecent }) },
}));

import { synchronizeFoodSeedVersion } from '../FoodSeedVersionSync';

describe('synchronizeFoodSeedVersion', () => {
  beforeEach(() => jest.clearAllMocks());

  it('applies and persists the latest verified version for a new user', async () => {
    const latest = {
      versionId: '2.0.0+20260719T091437Z',
      semver: '2.0.0',
      compatibility: 'non-backward-compatible' as const,
      runAt: '2026-07-19T09:14:37.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260719T091437Z',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.com/seed.gz',
        brandedTemplate: 'https://example.com/foods-{country}.gz',
        manifest: 'https://example.com/manifest.json',
        sha256: 'a'.repeat(64),
      },
    };
    mockFetchIndex.mockResolvedValue({
      schemaVersion: 1,
      updatedAt: latest.runAt,
      latestVerified: latest.versionId,
      versions: [latest, { ...latest, versionId: 'unverified', verified: false }],
    });
    mockInstallVersion.mockResolvedValue(true);

    await synchronizeFoodSeedVersion({
      fetchIndex: mockFetchIndex,
      installVersion: mockInstallVersion,
    } as never);

    expect(mockInstallVersion).toHaveBeenCalledWith(latest);
    expect(mockSetFoodSeedVersionPreference).toHaveBeenCalledWith(latest.versionId);
    expect(mockLoadFrequentAndRecent).toHaveBeenCalledTimes(1);
  });

  it('does not refresh food state when the selected seed is already installed', async () => {
    const latest = {
      versionId: '2.0.0+20260719T091437Z',
      semver: '2.0.0',
      compatibility: 'non-backward-compatible' as const,
      runAt: '2026-07-19T09:14:37.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260719T091437Z',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.com/seed.gz',
        brandedTemplate: 'https://example.com/foods-{country}.gz',
        manifest: 'https://example.com/manifest.json',
        sha256: 'a'.repeat(64),
      },
    };
    mockFetchIndex.mockResolvedValue({
      schemaVersion: 1,
      updatedAt: latest.runAt,
      latestVerified: latest.versionId,
      versions: [latest],
    });
    mockInstallVersion.mockResolvedValue(false);

    await synchronizeFoodSeedVersion({
      fetchIndex: mockFetchIndex,
      installVersion: mockInstallVersion,
    } as never);

    expect(mockSetFoodSeedVersionPreference).toHaveBeenCalledWith(latest.versionId);
    expect(mockLoadFrequentAndRecent).not.toHaveBeenCalled();
  });
});
