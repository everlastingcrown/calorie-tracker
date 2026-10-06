import { useBrandedDatabaseInstallStore } from '@/stores/brandedDatabaseInstallStore';
import { AppState, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { gzipSync } from 'node:zlib';
import {
  BrandedFoodDatabaseService,
  BrandedFoodDatabaseBusyError,
  BrandedFoodDatabaseInstallCancelledError,
  BrandedFoodDatabaseInsufficientStorageError,
  calculateBrandedFoodDatabaseStorageRequirement,
  cleanupAbandonedBrandedFoodDatabaseDownloads,
} from '../BrandedFoodDatabaseService';
import { sha256Hex, sha256HexBytes } from '../sha256';
import type { BrandedFoodDatabaseStorage } from '../BrandedFoodDatabaseService';
import type { Food } from '@/types';
import type { ManifestCacheStorage } from '@/services/manifest-cache/ManifestCache';

jest.mock('expo-file-system', () => ({
  File: jest.fn(),
}));

jest.mock('expo-crypto', () => {
  const { createHash } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digest: jest.fn(async (_algorithm: string, input: Uint8Array) => {
      const hash = createHash('sha256').update(input).digest();
      return Uint8Array.from(hash).buffer;
    }),
  };
});

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: null,
  FileSystemSessionType: { BACKGROUND: 0, FOREGROUND: 1 },
  createDownloadResumable: jest.fn(),
  readAsStringAsync: jest.fn(),
  deleteAsync: jest.fn(async () => undefined),
  getFreeDiskStorageAsync: jest.fn(async () => 10_000_000_000),
  readDirectoryAsync: jest.fn(async () => []),
}));

const databasePayload = JSON.stringify({
  foods: [
    {
      id: 'off-us-1',
      name: 'Sample Cereal',
      caloriesPer100g: 380,
      proteinPer100g: 8,
      carbsPer100g: 74,
      fatPer100g: 4,
      servingSizeG: 40,
      barcode: '123',
      createdAt: '2026-06-10T00:00:00.000Z',
      brandName: 'Sample Brand',
    },
  ],
});

const currentReleasePayload = JSON.stringify([
  {
    id: 'off-8033267000034',
    name: 'Condimento Denso',
    caloriesPer100g: 335,
    proteinPer100g: 0.68,
    carbsPer100g: 79.6,
    fatPer100g: 0,
    servingSizeG: null,
    servingQuantity: null,
    servingUnit: null,
    servingDescription: null,
    servingWeightsG: {},
    barcode: '8033267000034',
    source: 'openfoodfacts',
    countryCode: 'en',
    brandName: null,
    license: 'ODbL',
    sourceUpdatedAt: null,
    createdAt: '2026-06-11T06:08:16.588Z',
  },
]);

const currentAuReleasePayload = JSON.stringify([
  {
    id: 'off-9300830059188',
    name: '- Continental',
    caloriesPer100g: 407.14285714285717,
    proteinPer100g: 11.000000000000002,
    carbsPer100g: 69.85714285714286,
    fatPer100g: 8.428571428571429,
    servingSizeG: 70,
    servingQuantity: null,
    servingUnit: null,
    servingDescription: '70.0g',
    servingWeightsG: {},
    servingSizes: [
      {
        grams: 70,
        quantity: null,
        unit: null,
        description: '70.0g',
        source: 'off_label',
        quality: 'low',
        confidence: 0.5,
      },
    ],
    barcode: '9300830059188',
    barcodes: ['9300830059188'],
    source: 'openfoodfacts',
    countryCode: 'au',
    brandName: null,
    license: 'ODbL',
    sourceUpdatedAt: null,
    createdAt: '2026-07-13T08:42:13.800Z',
  },
  {
    id: 'off-9316417008654',
    name: '-196 double peach',
    caloriesPer100g: 33.8,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: 330,
    servingQuantity: 1,
    servingUnit: 'can',
    servingDescription: '1 can (330 ml)',
    servingWeightsG: {
      can: 330,
    },
    barcode: '9316417008654',
    source: 'openfoodfacts',
    countryCode: 'au',
    brandName: 'Suntory',
    license: 'ODbL',
    sourceUpdatedAt: null,
    createdAt: '2026-06-23T02:04:04.940Z',
  },
]);

function response(text: string, ok = true): Response {
  return {
    ok,
    text: async () => text,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-length' ? String(text.length) : null),
    },
  } as Response;
}

function binaryResponse(bytes: Uint8Array, ok = true): Response {
  return {
    ok,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-length' ? String(bytes.byteLength) : null,
    },
  } as Response;
}

function streamedResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const encodedChunks = chunks.map((chunk) => encoder.encode(chunk));
  let index = 0;

  const streamBody = {
    getReader: () => ({
      read: async () => {
        const value = encodedChunks[index];
        index += 1;
        return value ? { done: false, value } : { done: true, value: undefined };
      },
    }),
  };
  const mockedResponse = {
    ok: true,
    text: async () => chunks.join(''),
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-length' ? String(chunks.join('').length) : null,
    },
  };
  Object.defineProperty(mockedResponse, 'body', {
    value: streamBody,
  });
  return mockedResponse as Response;
}

function storage(): BrandedFoodDatabaseStorage & {
  install: jest.Mock;
  remove: jest.Mock;
  rollbackInstall: jest.Mock;
  ingestedFoods: Food[];
  ingestedChunkSizes: number[];
} {
  const ingestedFoods: Food[] = [];
  const ingestedChunkSizes: number[] = [];
  return {
    findInstalled: jest.fn(() => []),
    install: jest.fn(async (_database, foodChunks, options) => {
      let processedItems = 0;
      for await (const chunk of foodChunks) {
        ingestedChunkSizes.push(chunk.length);
        ingestedFoods.push(...chunk);
        processedItems += chunk.length;
        options?.onRowsProcessed?.(processedItems, options.totalItems);
      }
      options?.throwIfCancelled?.();
      options?.onCommitStarted?.();
      options?.throwIfCancelled?.();
      options?.onCommitCompleted?.();
    }),
    remove: jest.fn(),
    rollbackInstall: jest.fn(),
    ingestedFoods,
    ingestedChunkSizes,
  };
}

describe('BrandedFoodDatabaseService', () => {
  it('shows rate limit guidance for metadata and database downloads', async () => {
    const throttled = {
      ok: false,
      status: 403,
      headers: new Headers({ 'X-RateLimit-Remaining': '0' }),
    } as Response;
    const metadataService = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(throttled),
      repository: storage(),
    });
    await expect(metadataService.fetchManifest({ forceRefresh: true })).rejects.toThrow(
      'GitHub rate limit reached. Try again in about an hour.'
    );

    const downloadService = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue({
        ...throttled,
        status: 429,
        headers: new Headers({ 'Retry-After': '3600' }),
      }),
      repository: storage(),
    });
    await expect(
      downloadService.install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: 'a'.repeat(64),
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
      })
    ).rejects.toThrow(/GitHub rate limit reached. Try again after /);
  });
  const originalPlatformOS = Platform.OS;

  function setPlatformOS(os: typeof Platform.OS): void {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      get: () => os,
    });
  }

  beforeEach(() => {
    setPlatformOS(originalPlatformOS);
    jest.mocked(FileSystem.createDownloadResumable).mockReset();
    jest.mocked(FileSystem.readAsStringAsync).mockReset();
    jest.mocked(FileSystem.deleteAsync).mockResolvedValue(undefined);
    jest.mocked(FileSystem.getFreeDiskStorageAsync).mockResolvedValue(10_000_000_000);
    jest.mocked(FileSystem.readDirectoryAsync).mockResolvedValue([]);
  });

  it('preflights compressed, decompressed, database, and SQLite temporary storage', async () => {
    const item = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-06',
      foodCount: 50_000,
      sizeBytes: 10 * 1024 * 1024,
      compression: 'gzip' as const,
      url: 'https://example.com/us.json.gz',
      sha256: 'a'.repeat(64),
      source: 'Open Food Facts',
    };
    const requirement = calculateBrandedFoodDatabaseStorageRequirement(item);
    const fetcher = jest.fn();

    expect(requirement.compressedAssetBytes).toBe(item.sizeBytes);
    expect(requirement.expectedDecompressedBytes).toBeGreaterThan(item.sizeBytes);
    expect(requirement.expectedDatabaseGrowthBytes).toBeGreaterThan(0);
    expect(requirement.stagingDatabaseBytes).toBe(requirement.expectedDatabaseGrowthBytes);
    expect(requirement.totalBytes).toBe(
      requirement.compressedAssetBytes +
        requirement.expectedDecompressedBytes +
        requirement.expectedDatabaseGrowthBytes +
        requirement.stagingDatabaseBytes +
        requirement.sqliteTransactionTemporaryBytes +
        requirement.safetyBytes
    );
    expect(requirement.sqliteTransactionTemporaryBytes).toBe(
      requirement.expectedDatabaseGrowthBytes
    );
    const install = new BrandedFoodDatabaseService({
      fetcher,
      repository: storage(),
      getAvailableStorageBytes: () => requirement.totalBytes - 1,
    }).install(item);
    await expect(install).rejects.toBeInstanceOf(BrandedFoodDatabaseInsufficientStorageError);
    await expect(install).rejects.toMatchObject({
      name: 'BrandedFoodDatabaseInsufficientStorageError',
      message: `Not enough free storage on device: need ${Math.ceil(
        requirement.totalBytes / (1024 * 1024)
      )} MB, have ${Math.floor((requirement.totalBytes - 1) / (1024 * 1024))} MB.`,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ['United States', 40_585_952, 532_901_787],
    ['France', 31_672_625, 455_004_771],
  ])(
    'sizes storage preflight for the current large %s release',
    (_countryName, compressedBytes, currentDecompressedBytes) => {
      const requirement = calculateBrandedFoodDatabaseStorageRequirement({
        url: 'https://example.com/database.json.gz',
        compression: 'gzip',
        sizeBytes: compressedBytes,
      });

      expect(requirement.expectedDecompressedBytes).toBeGreaterThanOrEqual(
        currentDecompressedBytes
      );
    }
  );

  it('does not bind install cancellation to app background transitions', async () => {
    const addEventListener = jest.spyOn(AppState, 'addEventListener');
    addEventListener.mockClear();
    const repository = storage();
    const service = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(response(databasePayload)),
      repository,
      getAvailableStorageBytes: () => null,
    });

    try {
      await expect(
        service.install({
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1,
          url: 'https://example.com/us.json',
          sha256: sha256Hex(databasePayload),
          source: 'Open Food Facts',
        })
      ).resolves.toMatchObject({ foodCount: 1 });
      expect(addEventListener).not.toHaveBeenCalled();
    } finally {
      addEventListener.mockRestore();
    }
  });

  it('still honors explicit install cancellation', async () => {
    const abortController = new AbortController();
    abortController.abort();
    const service = new BrandedFoodDatabaseService({ repository: storage() });

    await expect(
      service.install(
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1,
          url: 'https://example.com/us.json',
          sha256: sha256Hex(databasePayload),
          source: 'Open Food Facts',
        },
        undefined,
        { signal: abortController.signal }
      )
    ).rejects.toBeInstanceOf(BrandedFoodDatabaseInstallCancelledError);
  });

  it('prevents concurrent branded database mutations', async () => {
    let resolveFetch!: (response: Response) => void;
    const fetcher = jest.fn(
      () => new Promise<Response>((resolve) => (resolveFetch = resolve))
    ) as unknown as typeof fetch;
    const repository = storage();
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      getAvailableStorageBytes: () => null,
    });
    const item = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-06',
      foodCount: 1,
      url: 'https://example.com/us.json',
      sha256: sha256Hex(databasePayload),
      source: 'Open Food Facts',
    };

    const firstInstall = service.install(item);
    await expect(service.install(item)).rejects.toBeInstanceOf(BrandedFoodDatabaseBusyError);
    await expect(
      service.remove({
        ...item,
        license: null,
        sizeBytes: null,
        installedAt: '2026-06-10T00:00:00.000Z',
        updatedAt: '2026-06-10T00:00:00.000Z',
      })
    ).rejects.toBeInstanceOf(BrandedFoodDatabaseBusyError);
    resolveFetch(response(databasePayload));
    await firstInstall;
  });

  it('cleans only abandoned branded database cache downloads', async () => {
    setPlatformOS('android');
    Object.defineProperty(FileSystem, 'cacheDirectory', {
      configurable: true,
      value: 'file:///cache/',
    });
    jest
      .mocked(FileSystem.readDirectoryAsync)
      .mockResolvedValue(['branded-food-old.json.gz', 'keep-me.json']);

    await expect(cleanupAbandonedBrandedFoodDatabaseDownloads()).resolves.toBe(1);
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith('file:///cache/branded-food-old.json.gz', {
      idempotent: true,
    });
    expect(FileSystem.deleteAsync).not.toHaveBeenCalledWith(
      'file:///cache/keep-me.json',
      expect.anything()
    );
    Object.defineProperty(FileSystem, 'cacheDirectory', { configurable: true, value: null });
  });

  it('fetches and validates a branded database manifest', async () => {
    const fetcher = jest.fn().mockResolvedValue(
      response(
        JSON.stringify({
          schemaVersion: 1,
          generatedAt: '2026-06-10T00:00:00.000Z',
          databases: [
            {
              id: 'off-us',
              countryCode: 'US',
              countryName: 'United States',
              version: '2026-06',
              foodCount: 1,
              url: 'https://example.com/us.json',
              sha256: sha256Hex(databasePayload),
            },
          ],
        })
      )
    );
    const service = new BrandedFoodDatabaseService({
      manifestUrl: 'https://example.com/manifest.json',
      fetcher,
      repository: storage(),
    });

    await expect(service.fetchManifest()).resolves.toMatchObject({
      databases: [{ id: 'off-us', countryCode: 'US' }],
    });
  });

  it('reuses the persisted branded manifest within its cache TTL', async () => {
    const values = new Map<string, string>();
    const cacheStorage: ManifestCacheStorage = {
      read: async (key) => values.get(key) ?? null,
      write: async (key, value) => {
        values.set(key, value);
      },
    };
    const fetcher = jest.fn().mockResolvedValue(
      response(
        JSON.stringify({
          schemaVersion: 1,
          generatedAt: '2026-06-10T00:00:00.000Z',
          databases: [],
        })
      )
    );
    const service = new BrandedFoodDatabaseService({
      fetcher,
      cacheStorage,
      repository: storage(),
    });

    await service.fetchManifest();
    await service.fetchManifest();

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('derives a branded database manifest from the data release assets', async () => {
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce(
        response(
          JSON.stringify({
            tag_name: 'food-seed-2026-04-30',
            published_at: '2026-06-11T06:30:48Z',
            assets: [
              {
                name: 'foods-us.branded.json.gz',
                size: 18488549,
                digest: `sha256:${sha256Hex(databasePayload)}`,
                browser_download_url:
                  'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-2026-04-30/foods-us.branded.json.gz',
              },
              {
                name: 'foods.manifest.json',
                size: 3184,
                digest: 'sha256:fd6eec67b1e23713d470dd4534eed248e1c54969ac6ef865706c5a7fe2d93b95',
                browser_download_url:
                  'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-2026-04-30/foods.manifest.json',
              },
            ],
          })
        )
      )
      .mockResolvedValueOnce(
        response(
          JSON.stringify({
            schemaVersion: 1,
            totals: { brandedSeedCount: 1, brandedSeedCountsByCountry: { us: 1 } },
          })
        )
      );
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository: storage(),
    });

    await expect(service.fetchManifest()).resolves.toMatchObject({
      generatedAt: '2026-06-11T06:30:48Z',
      databases: [
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: 'food-seed-2026-04-30',
          foodCount: 1,
          sizeBytes: 18488549,
          compression: 'gzip',
          source: 'Open Food Facts',
          license: 'ODbL 1.0',
        },
      ],
    });
  });

  it('offers branded assets from every verified release and excludes unverified releases', async () => {
    const verifiedRelease = {
      versionId: '2.0.0+20260724T043155Z',
      runAt: '2026-07-24T04:31:55.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260724T043155Z',
      assets: { manifest: 'https://example.com/verified-manifest.json' },
    };
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce(
        response(
          JSON.stringify({
            schemaVersion: 1,
            updatedAt: '2026-07-24T05:31:45.000Z',
            latestVerified: verifiedRelease.versionId,
            versions: [
              verifiedRelease,
              {
                versionId: '2.0.0+20260725T043155Z',
                runAt: '2026-07-25T04:31:55.000Z',
                verified: false,
                releaseTag: 'food-seed-v2.0.0-20260725T043155Z',
              },
            ],
          })
        )
      )
      .mockResolvedValueOnce(
        response(
          JSON.stringify([
            {
              tag_name: verifiedRelease.releaseTag,
              published_at: '2026-07-24T05:29:01Z',
              assets: [
                {
                  name: 'foods-us.branded.json.gz',
                  size: 4096,
                  digest: `sha256:${sha256Hex(databasePayload)}`,
                  browser_download_url: 'https://example.com/verified-us.json.gz',
                },
              ],
            },
          ])
        )
      )
      .mockResolvedValueOnce(
        response(
          JSON.stringify({
            schemaVersion: 1,
            totals: { brandedSeedCount: 3, brandedSeedCountsByCountry: { us: 1, au: 2 } },
          })
        )
      );
    const service = new BrandedFoodDatabaseService({
      manifestUrl: 'https://example.com/foods.versions.json',
      fetcher,
      repository: storage(),
    });

    await expect(service.fetchManifest()).resolves.toMatchObject({
      generatedAt: '2026-07-24T05:31:45.000Z',
      databases: [
        {
          id: 'off-us',
          version: verifiedRelease.versionId,
          updatedAt: verifiedRelease.runAt,
          sizeBytes: 4096,
          foodCount: 1,
        },
      ],
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls[1][0]).toBe(
      'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases?per_page=100'
    );
    expect(fetcher.mock.calls[2][0]).toBe(verifiedRelease.assets.manifest);
  });

  it.each([
    ['legacy', { schemaVersion: 1, totals: { brandedSeedCount: 1 } }],
    [
      'invalid',
      {
        schemaVersion: 1,
        totals: { brandedSeedCount: 1, brandedSeedCountsByCountry: { us: -1 } },
      },
    ],
  ])('keeps %s release manifests installable with an unknown total', async (_label, manifest) => {
    const version = {
      versionId: '2.0.0+20260724T043155Z',
      runAt: '2026-07-24T04:31:55.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260724T043155Z',
      assets: { manifest: 'https://example.com/manifest.json' },
    };
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce(
        response(
          JSON.stringify({
            schemaVersion: 1,
            updatedAt: version.runAt,
            latestVerified: version.versionId,
            versions: [version],
          })
        )
      )
      .mockResolvedValueOnce(
        response(
          JSON.stringify([
            {
              tag_name: version.releaseTag,
              assets: [
                {
                  name: 'foods-us.branded.json.gz',
                  size: 4096,
                  digest: `sha256:${sha256Hex(databasePayload)}`,
                  browser_download_url: 'https://example.com/us.json.gz',
                },
              ],
            },
          ])
        )
      )
      .mockResolvedValueOnce(response(JSON.stringify(manifest)));

    const result = await new BrandedFoodDatabaseService({
      fetcher,
      repository: storage(),
    }).fetchManifest();

    expect(result.databases[0]).not.toHaveProperty('foodCount');
  });

  it('validates the download hash before installing foods and metadata', async () => {
    const repository = storage();
    const fetcher = jest.fn().mockResolvedValue(response(databasePayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });
    const progress = jest.fn();

    const installed = await service.install(
      {
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: sha256Hex(databasePayload),
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
      },
      progress
    );

    expect(repository.install).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'off-us', foodCount: 1, installedAt: installed.installedAt }),
      expect.any(Object),
      expect.any(Object)
    );
    expect(repository.ingestedFoods).toEqual([
      expect.objectContaining({ id: 'off-us-1', source: 'branded_database', countryCode: 'US' }),
    ]);
    expect(progress).toHaveBeenCalledWith({ stage: 'installing' });
    expect(progress).toHaveBeenCalledWith({ stage: 'complete' });
  });

  it('removes an installed database through storage', async () => {
    const repository = storage();
    const service = new BrandedFoodDatabaseService({
      fetcher: jest.fn(),
      repository,
    });
    const installed = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-06',
      foodCount: 1,
      source: 'Open Food Facts',
      license: 'ODbL 1.0',
      sha256: 'a'.repeat(64),
      sizeBytes: 1024,
      installedAt: '2026-06-10T00:00:00.000Z',
      updatedAt: '2026-06-10T00:00:00.000Z',
    };

    await service.remove(installed);

    expect(repository.remove).toHaveBeenCalledWith(installed);
  });

  it('reports streamed download progress before validating', async () => {
    const repository = storage();
    const chunks = [
      databasePayload.slice(0, 20),
      databasePayload.slice(20, 50),
      databasePayload.slice(50),
    ];
    const fetcher = jest.fn().mockResolvedValue(streamedResponse(chunks));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });
    const progress = jest.fn();

    await service.install(
      {
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: sha256Hex(databasePayload),
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
      },
      progress
    );

    expect(progress).toHaveBeenCalledWith({
      stage: 'downloading',
      receivedBytes: 20,
      totalBytes: databasePayload.length,
    });
    expect(progress).toHaveBeenCalledWith({
      stage: 'downloading',
      receivedBytes: databasePayload.length,
      totalBytes: databasePayload.length,
    });
    expect(progress).not.toHaveBeenCalledWith({
      stage: 'downloading',
      receivedBytes: 50,
      totalBytes: databasePayload.length,
    });
  });

  it('reports every visible install stage in order', async () => {
    const repository = storage();
    const fetcher = jest.fn().mockResolvedValue(response(databasePayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });
    const progress = jest.fn();

    await service.install(
      {
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: sha256Hex(databasePayload),
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
      },
      progress
    );

    const firstCallForStage = (stage: string) =>
      progress.mock.calls.findIndex(([value]) => value.stage === stage);
    const visibleStages = [
      'downloading',
      'processing',
      'validating',
      'decompressing',
      'parsing',
      'installing',
      'optimizing',
      'complete',
    ];
    const stageCallIndexes = visibleStages.map(firstCallForStage);
    expect(stageCallIndexes.every((index) => index >= 0)).toBe(true);
    expect(stageCallIndexes).toEqual([...stageCallIndexes].sort((left, right) => left - right));
    expect(progress).toHaveBeenCalledWith({
      stage: 'parsing',
      completedItems: 0,
      totalItems: 1,
    });
    expect(progress).toHaveBeenCalledWith({
      stage: 'parsing',
      completedItems: 1,
      totalItems: 1,
    });
    expect(progress).toHaveBeenCalledWith({
      stage: 'installing',
      completedItems: 0,
      totalItems: 1,
    });
    expect(progress).toHaveBeenCalledWith({
      stage: 'installing',
      completedItems: 1,
      totalItems: 1,
    });
  });

  it('validates and normalizes large payloads in bounded ingestion chunks', async () => {
    const records = Array.from({ length: 2_001 }, (_, index) => ({
      id: `off-us-${index}`,
      name: `Food ${index}`,
      caloriesPer100g: 100,
      proteinPer100g: 1,
      carbsPer100g: 2,
      fatPer100g: 3,
      servingSizeG: null,
      barcode: null,
      createdAt: '2026-06-10T00:00:00.000Z',
    }));
    const payload = JSON.stringify(records);
    const repository = storage();
    const progress = jest.fn();
    const originalRequestAnimationFrame = global.requestAnimationFrame;
    const requestAnimationFrame = jest.fn((callback: FrameRequestCallback) => {
      callback(performance.now());
      return 1;
    });
    global.requestAnimationFrame = requestAnimationFrame;
    let frameCountAfterFirstChunk: number | undefined;

    try {
      await new BrandedFoodDatabaseService({
        fetcher: jest.fn().mockResolvedValue(response(payload)),
        repository,
      }).install(
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: records.length,
          url: 'https://example.com/us.json',
          sha256: sha256Hex(payload),
          source: 'Open Food Facts',
        },
        (nextProgress) => {
          progress(nextProgress);
          if (nextProgress.stage === 'installing' && nextProgress.completedItems === 2_000) {
            frameCountAfterFirstChunk = requestAnimationFrame.mock.calls.length;
          }
        }
      );
    } finally {
      global.requestAnimationFrame = originalRequestAnimationFrame;
    }

    expect(repository.ingestedChunkSizes).toEqual([2_000, 1]);
    expect(frameCountAfterFirstChunk).toBeDefined();
    expect(requestAnimationFrame.mock.calls.length).toBeGreaterThan(frameCountAfterFirstChunk!);
    expect(progress).toHaveBeenCalledWith({
      stage: 'installing',
      completedItems: 2_000,
      totalItems: 2_001,
    });
    expect(progress).toHaveBeenCalledWith({
      stage: 'installing',
      completedItems: 2_001,
      totalItems: 2_001,
    });
  });

  it('fails bounded ingestion on an invalid food record', async () => {
    const payload = JSON.stringify([
      {
        id: 'off-us-invalid',
        name: 'Invalid Food',
        caloriesPer100g: -1,
        proteinPer100g: 1,
        carbsPer100g: 2,
        fatPer100g: 3,
        servingSizeG: null,
        barcode: null,
        createdAt: '2026-06-10T00:00:00.000Z',
      },
    ]);
    const repository = storage();

    await expect(
      new BrandedFoodDatabaseService({
        fetcher: jest.fn().mockResolvedValue(response(payload)),
        repository,
      }).install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: sha256Hex(payload),
        source: 'Open Food Facts',
      })
    ).rejects.toThrow('Branded food database is invalid.');
    expect(repository.ingestedFoods).toEqual([]);
  });

  it('rejects a payload whose actual row count differs from the manifest', async () => {
    const repository = storage();

    await expect(
      new BrandedFoodDatabaseService({
        fetcher: jest.fn().mockResolvedValue(response(databasePayload)),
        repository,
      }).install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 2,
        url: 'https://example.com/us.json',
        sha256: sha256Hex(databasePayload),
        source: 'Open Food Facts',
      })
    ).rejects.toThrow('Downloaded database food count did not match its manifest.');
    expect(repository.install).not.toHaveBeenCalled();
  });

  it('cancels record processing without installing foods', async () => {
    const repository = storage();
    const fetcher = jest.fn().mockResolvedValue(response(databasePayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });
    const abortController = new AbortController();
    const onDiagnostics = jest.fn();

    await expect(
      service.install(
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1,
          url: 'https://example.com/us.json',
          sha256: sha256Hex(databasePayload),
          source: 'Open Food Facts',
          license: 'ODbL 1.0',
        },
        (progress) => {
          if (progress.stage === 'parsing') {
            abortController.abort();
          }
        },
        { signal: abortController.signal, onDiagnostics }
      )
    ).rejects.toBeInstanceOf(BrandedFoodDatabaseInstallCancelledError);
    expect(repository.install).not.toHaveBeenCalled();
    expect(onDiagnostics).toHaveBeenCalledWith(
      expect.objectContaining({ result: 'cancelled', cancellationStage: 'jsonParse' })
    );
  });

  it.each([
    'downloading',
    'validating',
    'decompressing',
    'parsing',
    'installing',
    'finalizing',
  ] as const)('cancels cleanly during the %s stage', async (stage) => {
    const repository = storage();
    const abortController = new AbortController();
    const service = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(response(databasePayload)),
      repository,
      getAvailableStorageBytes: () => null,
    });

    await expect(
      service.install(
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1,
          url: 'https://example.com/us.json',
          sha256: sha256Hex(databasePayload),
          source: 'Open Food Facts',
        },
        (progress) => {
          if (progress.stage === stage) {
            const active = useBrandedDatabaseInstallStore.getState().active;
            expect(active?.database.id).toBe('off-us');
            expect(active?.progress?.stage).toBe(stage);
            active?.cancel();
          }
        },
        { signal: abortController.signal }
      )
    ).rejects.toBeInstanceOf(BrandedFoodDatabaseInstallCancelledError);
    expect(repository.findInstalled()).toEqual([]);
    expect(useBrandedDatabaseInstallStore.getState().active).toBeNull();
  });

  it('exposes cancellation and cleanup completion for automatic installs without a caller signal', async () => {
    const repository = storage();
    const service = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(response(databasePayload)),
      repository,
      getAvailableStorageBytes: () => null,
    });
    let finished: Promise<void> | undefined;
    const unsubscribe = useBrandedDatabaseInstallStore.subscribe(({ active }) => {
      if (active?.progress?.stage === 'finalizing') {
        finished = active.finished;
        active.cancel();
      }
    });
    try {
      await expect(
        service.install({
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1,
          url: 'https://example.com/us.json',
          sha256: sha256Hex(databasePayload),
          source: 'Open Food Facts',
        })
      ).rejects.toBeInstanceOf(BrandedFoodDatabaseInstallCancelledError);
      expect(repository.ingestedFoods).toHaveLength(1);
      expect(finished).toBeDefined();
      await finished;
      expect(useBrandedDatabaseInstallStore.getState().active).toBeNull();
      // Finished includes mutation lock release: another database mutation is now legal.
      await expect(
        service.remove({
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1,
          source: 'Open Food Facts',
          license: null,
          sha256: 'a'.repeat(64),
          sizeBytes: null,
          installedAt: '2026-06-10T00:00:00.000Z',
          updatedAt: '2026-06-10T00:00:00.000Z',
        })
      ).resolves.toBeUndefined();
    } finally {
      unsubscribe();
    }
  });

  it('removes a committed install when cancellation arrives during final refresh', async () => {
    const abortController = new AbortController();
    const repository = storage();
    const finalizeAfterCommit = jest.fn(() => {
      if (!abortController.signal.aborted) abortController.abort();
    });
    const service = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(response(databasePayload)),
      repository,
      getAvailableStorageBytes: () => null,
    });

    await expect(
      service.install(
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: '2026-06',
          foodCount: 1,
          url: 'https://example.com/us.json',
          sha256: sha256Hex(databasePayload),
          source: 'Open Food Facts',
        },
        undefined,
        { signal: abortController.signal, finalizeAfterCommit }
      )
    ).rejects.toBeInstanceOf(BrandedFoodDatabaseInstallCancelledError);

    expect(repository.rollbackInstall).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'off-us' })
    );
    expect(finalizeAfterCommit).toHaveBeenCalledTimes(2);
  });

  it('fails closed on iOS when native file processing is unavailable', async () => {
    setPlatformOS('ios');
    const repository = storage();
    const service = new BrandedFoodDatabaseService({ repository });

    await expect(
      service.install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: sha256Hex(databasePayload),
        source: 'Open Food Facts',
      })
    ).rejects.toThrow('Download failed. Please check your internet connection and try again.');
    expect(repository.install).not.toHaveBeenCalled();
  });

  it('reports iOS file-system download progress before validating', async () => {
    jest.resetModules();
    const createDownloadResumable = jest.fn();
    const readAsStringAsync = jest.fn();
    const deleteAsync = jest.fn(async () => undefined);
    const compressedPayload = Uint8Array.from(gzipSync(databasePayload));
    const decompressedUri = 'file:///cache/branded-food-decompressed.json';
    const decompressGzip = jest.fn(async () => ({
      uri: decompressedUri,
      byteLength: databasePayload.length,
    }));
    jest.doMock('react-native', () => ({
      Platform: { OS: 'ios' },
      AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
    }));
    jest.doMock('expo-file-system/legacy', () => ({
      cacheDirectory: 'file:///cache/',
      FileSystemSessionType: { BACKGROUND: 0, FOREGROUND: 1 },
      createDownloadResumable,
      readAsStringAsync,
      deleteAsync,
      getFreeDiskStorageAsync: jest.fn(async () => 10_000_000_000),
    }));
    const sha256File = jest.fn(async () => sha256HexBytes(compressedPayload));
    const MockFile = jest.fn(function (this: { size?: number }, uri: string) {
      if (uri !== decompressedUri) this.size = compressedPayload.byteLength;
    });
    jest.doMock('expo-file-system', () => ({ File: MockFile }));
    const openFoodJsonStream = jest.fn(async () => undefined);
    const readFoodJsonChunk = jest.fn(async () => ({
      foodsJson: JSON.stringify((JSON.parse(databasePayload) as { foods: unknown[] }).foods),
      done: true,
    }));
    const closeFoodJsonStream = jest.fn();
    jest.doMock('expo-modules-core', () => ({
      requireNativeModule: jest.fn(() => ({
        decompressGzip,
        cancelGzipDecompression: jest.fn(),
        sha256File,
        openFoodJsonStream,
        readFoodJsonChunk,
        closeFoodJsonStream,
      })),
    }));
    jest.doMock('@/db/repositories/BrandedFoodDatabaseRepository', () => ({
      BrandedFoodDatabaseRepository: jest.fn(),
    }));
    jest.doMock('@/db/database', () => ({
      getDatabase: jest.fn(),
    }));
    const { BrandedFoodDatabaseService: AndroidBrandedFoodDatabaseService } =
      require('../BrandedFoodDatabaseService') as typeof import('../BrandedFoodDatabaseService');
    const repository = storage();
    const progress = jest.fn();
    createDownloadResumable.mockImplementation((_url, fileUri, _options, callback) => {
      return {
        downloadAsync: async () => {
          callback?.({
            totalBytesWritten: 20,
            totalBytesExpectedToWrite: compressedPayload.length,
          });
          callback?.({
            totalBytesWritten: compressedPayload.length,
            totalBytesExpectedToWrite: compressedPayload.length,
          });
          return {
            uri: fileUri,
            status: 200,
            headers: { 'content-length': String(compressedPayload.length) },
            md5: null,
          };
        },
      };
    });
    const service = new AndroidBrandedFoodDatabaseService({
      repository,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });

    await service.install(
      {
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json.gz',
        sha256: sha256HexBytes(compressedPayload),
        compression: 'gzip',
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
      },
      progress
    );

    expect(progress).toHaveBeenCalledWith({
      stage: 'downloading',
      receivedBytes: 20,
      totalBytes: compressedPayload.length,
    });
    expect(createDownloadResumable).toHaveBeenCalledWith(
      'https://example.com/us.json.gz',
      expect.stringContaining('branded-food-'),
      { sessionType: FileSystem.FileSystemSessionType.FOREGROUND },
      expect.any(Function)
    );
    expect(progress).toHaveBeenCalledWith({
      stage: 'downloading',
      receivedBytes: compressedPayload.length,
      totalBytes: compressedPayload.length,
    });
    expect(progress).toHaveBeenCalledWith({ stage: 'processing' });
    const processingCallIndex = progress.mock.calls.findIndex(
      ([value]) => value.stage === 'processing'
    );
    const validatingCallIndex = progress.mock.calls.findIndex(
      ([value]) => value.stage === 'validating'
    );
    expect(processingCallIndex).toBeGreaterThan(-1);
    expect(processingCallIndex).toBeLessThan(validatingCallIndex);
    expect(deleteAsync).toHaveBeenCalledWith(expect.stringContaining('branded-food-'), {
      idempotent: true,
    });
    expect(sha256File).toHaveBeenCalledWith(expect.stringContaining('branded-food-'));
    expect(decompressGzip).toHaveBeenCalledWith(
      expect.stringContaining('branded-food-'),
      1024 * 1024 * 1024,
      expect.any(String)
    );
    expect(openFoodJsonStream).toHaveBeenCalledWith(decompressedUri, expect.any(String));
    expect(readFoodJsonChunk).toHaveBeenCalledWith(expect.any(String), 2_000);
    expect(closeFoodJsonStream).toHaveBeenCalledWith(expect.any(String));
    expect(deleteAsync).toHaveBeenCalledWith(decompressedUri, { idempotent: true });
    expect(readAsStringAsync).not.toHaveBeenCalled();
    expect(repository.install).toHaveBeenCalled();
    jest.dontMock('react-native');
    jest.dontMock('expo-file-system/legacy');
    jest.dontMock('expo-file-system');
    jest.dontMock('expo-modules-core');
  });

  it('allows current release assets larger than the old 100 MB cap', async () => {
    const repository = storage();
    const fetcher = jest.fn().mockResolvedValue(response(databasePayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });

    await expect(
      service.install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: 'food-seed-2026-04-30',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: sha256Hex(databasePayload),
        sizeBytes: 184885495,
        source: 'Open Food Facts',
      })
    ).resolves.toMatchObject({ id: 'off-us', foodCount: 1 });
    expect(repository.install).toHaveBeenCalled();
  });

  it('allows a gzip payload to expand beyond the compressed download cap', async () => {
    const repository = storage();
    const compressedPayload = Uint8Array.from(gzipSync(databasePayload));
    const fetcher = jest.fn().mockResolvedValue(binaryResponse(compressedPayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      maxDownloadBytes: compressedPayload.byteLength,
      maxDecompressedBytes: databasePayload.length,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });

    expect(databasePayload.length).toBeGreaterThan(compressedPayload.byteLength);
    await expect(
      service.install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: 'food-seed-v2.2.0-20260802T005635Z',
        foodCount: 1,
        url: 'https://example.com/foods-us.branded.json.gz',
        sha256: sha256HexBytes(compressedPayload),
        sizeBytes: compressedPayload.byteLength,
        compression: 'gzip',
        source: 'Open Food Facts',
      })
    ).resolves.toMatchObject({ id: 'off-us', foodCount: 1 });
    expect(repository.install).toHaveBeenCalled();
  });

  it('installs release-derived databases without a manifest food count', async () => {
    const repository = storage();
    const progress = jest.fn();
    const fetcher = jest.fn().mockResolvedValue(response(databasePayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-10T01:00:00.000Z'),
    });

    await expect(
      service.install(
        {
          id: 'off-us',
          countryCode: 'US',
          countryName: 'United States',
          version: 'food-seed-2026-04-30',
          url: 'https://example.com/us.json',
          sha256: sha256Hex(databasePayload),
          sizeBytes: 184885495,
          source: 'Open Food Facts',
        },
        progress
      )
    ).resolves.toMatchObject({ foodCount: 1 });
    expect(progress).toHaveBeenCalledWith({ stage: 'installing', completedItems: 1 });
  });

  it('accepts current release records with null serving units', async () => {
    const repository = storage();
    const fetcher = jest.fn().mockResolvedValue(response(currentReleasePayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-11T07:00:00.000Z'),
    });

    await expect(
      service.install({
        id: 'off-en',
        countryCode: 'EN',
        countryName: 'English',
        version: 'food-seed-2026-04-30',
        url: 'https://example.com/en.json',
        sha256: sha256Hex(currentReleasePayload),
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
      })
    ).resolves.toMatchObject({ id: 'off-en', foodCount: 1 });

    expect(repository.install).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'off-en', foodCount: 1 }),
      expect.any(Object),
      expect.any(Object)
    );
    expect(repository.ingestedFoods).toEqual([
      expect.objectContaining({
        id: 'off-8033267000034',
        source: 'branded_database',
        servingUnit: undefined,
      }),
    ]);
  });

  it('accepts AU release records with nullable source serving quantities', async () => {
    const repository = storage();
    const fetcher = jest.fn().mockResolvedValue(response(currentAuReleasePayload));
    const service = new BrandedFoodDatabaseService({
      fetcher,
      repository,
      clock: () => new Date('2026-06-23T03:30:00.000Z'),
    });

    await expect(
      service.install({
        id: 'off-au',
        countryCode: 'AU',
        countryName: 'Australia',
        version: 'food-seed-2026-06-17',
        url: 'https://example.com/au.json',
        sha256: sha256Hex(currentAuReleasePayload),
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
      })
    ).resolves.toMatchObject({ id: 'off-au', foodCount: 2 });

    expect(repository.install).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'off-au', foodCount: 2 }),
      expect.any(Object),
      expect.any(Object)
    );
    expect(repository.ingestedFoods).toEqual([
      expect.objectContaining({
        id: 'off-9300830059188',
        barcodes: ['9300830059188'],
        servingSizes: [],
      }),
      expect.objectContaining({
        id: 'off-9316417008654',
        source: 'branded_database',
        servingQuantity: 1,
        servingUnit: 'serving',
        servingDescription: '1 can (330 ml)',
        servingWeightsG: { serving: 330 },
      }),
    ]);
  });

  it('reports allowlisted stage, batch, database-size, FTS, and UI-refresh diagnostics', async () => {
    const repository = storage();
    let elapsedMs = 0;
    const timedResponse = response(databasePayload);
    timedResponse.text = async () => {
      elapsedMs = 200;
      return databasePayload;
    };
    repository.install.mockImplementation(async (_database, _foods, options) => {
      elapsedMs = 250;
      options?.onCommitCompleted?.();
      options?.onDiagnostics?.({
        sqliteWritesMs: 12,
        sqliteBatchSize: 40,
        sqliteBatchCount: 1,
        sqliteRowCount: 1,
        databaseSizeBeforeBytes: 4096,
        databaseSizeAfterBytes: 8192,
        firstValidFtsSearchMs: 3,
        firstValidFtsSearchSucceeded: true,
      });
    });
    const onDiagnostics = jest.fn();
    const finalizeAfterCommit = jest.fn(() => {
      elapsedMs = 275;
    });

    await new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(timedResponse),
      repository,
      nowMs: () => elapsedMs,
    }).install(
      {
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        sizeBytes: databasePayload.length,
        url: 'https://user:secret@example.com/private/us.json',
        sha256: sha256Hex(databasePayload),
        source: 'Open Food Facts',
      },
      undefined,
      { onDiagnostics, finalizeAfterCommit }
    );

    expect(finalizeAfterCommit).toHaveBeenCalledTimes(1);
    expect(onDiagnostics).toHaveBeenCalledWith(
      expect.objectContaining({
        result: 'complete',
        compressedSizeBytes: databasePayload.length,
        declaredFoodCount: 1,
        installedFoodCount: 1,
        normalizationChunkSize: 2_000,
        normalizationChunkCount: 1,
        sqliteBatchSize: 40,
        sqliteBatchCount: 1,
        databaseSizeBeforeBytes: 4096,
        databaseSizeAfterBytes: 8192,
        firstValidFtsSearchSucceeded: true,
        totalProcessingMs: 50,
        durationsMs: expect.objectContaining({
          checksum: expect.any(Number),
          decompression: expect.any(Number),
          jsonParse: expect.any(Number),
          schemaValidation: expect.any(Number),
          normalization: expect.any(Number),
          sqliteWrites: 12,
          ftsSearch: 3,
          finalUiRefresh: 25,
        }),
      })
    );
    const serialized = JSON.stringify(onDiagnostics.mock.calls[0][0]);
    expect(serialized).not.toContain('Sample Cereal');
    expect(serialized).not.toContain('123');
    expect(serialized).not.toContain('secret');
    expect(serialized).not.toContain('example.com');
  });

  it('rejects downloads with mismatched manifest hashes', async () => {
    const repository = storage();
    const service = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(response(databasePayload)),
      repository,
    });

    await expect(
      service.install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-06',
        foodCount: 1,
        url: 'https://example.com/us.json',
        sha256: '0'.repeat(64),
        source: 'Open Food Facts',
      })
    ).rejects.toThrow('manifest hash');
    expect(repository.install).not.toHaveBeenCalled();
  });

  it('installs a gzip database with the same rows as the uncompressed payload', async () => {
    const compressed = gzipSync(databasePayload);
    const compressedRepository = storage();
    const plainRepository = storage();
    const item = {
      id: 'off-us',
      countryCode: 'US',
      countryName: 'United States',
      version: '2026-07',
      foodCount: 1,
      source: 'Open Food Facts',
    } as const;

    await new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(binaryResponse(compressed)),
      repository: compressedRepository,
      clock: () => new Date('2026-07-20T00:00:00.000Z'),
    }).install({
      ...item,
      url: 'https://example.com/us.json.gz',
      sha256: sha256HexBytes(compressed),
      compression: 'gzip',
    });
    await new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(response(databasePayload)),
      repository: plainRepository,
      clock: () => new Date('2026-07-20T00:00:00.000Z'),
    }).install({
      ...item,
      url: 'https://example.com/us.json',
      sha256: sha256Hex(databasePayload),
      compression: 'none',
    });

    expect(compressedRepository.ingestedFoods).toEqual(plainRepository.ingestedFoods);
  });

  it('rejects a corrupt gzip database without changing repository state', async () => {
    const validCompressed = Uint8Array.from(gzipSync(databasePayload));
    const corrupted = validCompressed.subarray(0, Math.floor(validCompressed.length / 2));
    const repository = storage();
    const service = new BrandedFoodDatabaseService({
      fetcher: jest.fn().mockResolvedValue(binaryResponse(corrupted)),
      repository,
    });

    await expect(
      service.install({
        id: 'off-us',
        countryCode: 'US',
        countryName: 'United States',
        version: '2026-07',
        foodCount: 1,
        url: 'https://example.com/us.json.gz',
        sha256: sha256HexBytes(corrupted),
        compression: 'gzip',
        source: 'Open Food Facts',
      })
    ).rejects.toThrow('Branded food database is invalid.');
    expect(repository.install).not.toHaveBeenCalled();
  });
});
