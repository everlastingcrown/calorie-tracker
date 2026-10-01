import { gzipSync } from 'node:zlib';
import { sha256HexBytes } from '@/services/food-database/sha256';
import type { ManifestCacheStorage } from '@/services/manifest-cache/ManifestCache';
import {
  foodSeedVersionsNewestFirst,
  FoodSeedVersionService,
  isFoodSeedVersionSupported,
  latestVerifiedFoodSeedVersion,
  resolveFoodSeedVersion,
  verifiedFoodSeedVersions,
  type FoodSeedVersionIndex,
} from '../FoodSeedVersionService';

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

const index: FoodSeedVersionIndex = {
  schemaVersion: 1,
  updatedAt: '2026-07-19T10:29:49.000Z',
  latestVerified: '2.0.0+20260719T091437Z',
  versions: [
    {
      versionId: '2.0.0+20260719T102949Z',
      semver: '2.0.0',
      compatibility: 'non-backward-compatible',
      runAt: '2026-07-19T10:29:49.000Z',
      verified: false,
      releaseTag: 'food-seed-v2.0.0-20260719T102949Z',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.com/new.json.gz',
        brandedTemplate: 'https://example.com/foods-{country}.json.gz',
        manifest: 'https://example.com/new-manifest.json',
        sha256: 'a'.repeat(64),
      },
    },
    {
      versionId: '2.0.0+20260719T091437Z',
      semver: '2.0.0',
      compatibility: 'non-backward-compatible',
      runAt: '2026-07-19T09:14:37.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260719T091437Z',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.com/stable.json.gz',
        brandedTemplate: 'https://example.com/foods-{country}.json.gz',
        manifest: 'https://example.com/stable-manifest.json',
        sha256: 'b'.repeat(64),
      },
    },
    {
      versionId: '1.4.0+20260701T080000Z',
      semver: '1.4.0',
      compatibility: 'compatible',
      runAt: '2026-07-01T08:00:00.000Z',
      verified: true,
      releaseTag: 'food-seed-v1.4.0-20260701T080000Z',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.com/old.json.gz',
        brandedTemplate: 'https://example.com/foods-{country}.json.gz',
        manifest: 'https://example.com/old-manifest.json',
        sha256: 'c'.repeat(64),
      },
    },
  ],
};

describe('FoodSeedVersionService', () => {
  it('shows rate limit guidance for the version index and seed download', async () => {
    const throttled = {
      ok: false,
      status: 429,
      headers: new Headers(),
    } as Response;
    const service = new FoodSeedVersionService({
      fetcher: jest.fn().mockResolvedValue(throttled),
      getInstalledVersionId: () => null,
    });
    await expect(service.fetchIndex({ forceRefresh: true })).rejects.toThrow(
      'GitHub rate limit reached. Try again in about an hour.'
    );
    await expect(service.installVersion(index.versions[1])).rejects.toThrow(
      'GitHub rate limit reached. Try again in about an hour.'
    );
  });
  it('defaults to the explicitly promoted latest verified version', () => {
    expect(latestVerifiedFoodSeedVersion(index)?.versionId).toBe('2.0.0+20260719T091437Z');
    expect(verifiedFoodSeedVersions(index).map((version) => version.versionId)).not.toContain(
      '2.0.0+20260719T102949Z'
    );
  });

  it('preserves changelog entries from the shared version index', async () => {
    const withChangelog = {
      ...index,
      versions: [{ ...index.versions[0], changelog: ['Added new generic foods'] }],
    };
    const service = new FoodSeedVersionService({
      fetcher: jest.fn().mockResolvedValue({ ok: true, json: async () => withChangelog }),
    });

    await expect(service.fetchIndex()).resolves.toMatchObject({
      versions: [{ changelog: ['Added new generic foods'] }],
    });
  });

  it('keeps unverified releases visible when listing all versions', () => {
    expect(foodSeedVersionsNewestFirst(index).map((version) => version.versionId)).toEqual([
      '2.0.0+20260719T102949Z',
      '2.0.0+20260719T091437Z',
      '1.4.0+20260701T080000Z',
    ]);
  });

  it('keeps an explicit verified selection and falls back when it disappears', () => {
    expect(resolveFoodSeedVersion(index, '1.4.0+20260701T080000Z')?.semver).toBe('1.4.0');
    expect(resolveFoodSeedVersion(index, 'missing')?.versionId).toBe('2.0.0+20260719T091437Z');
  });

  it('rejects seed schema majors that this app does not support', () => {
    expect(isFoodSeedVersionSupported(index.versions[1])).toBe(true);
    expect(isFoodSeedVersionSupported(index.versions[2])).toBe(false);
  });

  it('fetches and validates the published index', async () => {
    const fetcher = jest.fn().mockResolvedValue({ ok: true, json: async () => index });
    const service = new FoodSeedVersionService({
      indexUrl: 'https://example.com/versions.json',
      fetcher,
    });

    await expect(service.fetchIndex()).resolves.toEqual(index);
    expect(fetcher).toHaveBeenCalledWith('https://example.com/versions.json');
  });

  it('reuses the persisted index within its cache TTL', async () => {
    const values = new Map<string, string>();
    const cacheStorage: ManifestCacheStorage = {
      read: async (key) => values.get(key) ?? null,
      write: async (key, value) => {
        values.set(key, value);
      },
    };
    const fetcher = jest.fn().mockResolvedValue({ ok: true, json: async () => index });
    const service = new FoodSeedVersionService({ fetcher, cacheStorage });

    await service.fetchIndex();
    await service.fetchIndex();

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('fails cleanly for malformed indexes', async () => {
    const service = new FoodSeedVersionService({
      fetcher: jest.fn().mockResolvedValue({ ok: true, json: async () => ({ schemaVersion: 2 }) }),
    });

    await expect(service.fetchIndex()).rejects.toThrow('index is invalid');
  });

  it('rejects indexes without a valid generic seed hash', async () => {
    const malformedIndex = {
      ...index,
      versions: [
        {
          ...index.versions[0],
          assets: { ...index.versions[0].assets, sha256: 'not-a-sha256-digest' },
        },
      ],
    };
    const service = new FoodSeedVersionService({
      fetcher: jest.fn().mockResolvedValue({ ok: true, json: async () => malformedIndex }),
    });

    await expect(service.fetchIndex()).rejects.toThrow('index is invalid');
  });

  it('downloads, decompresses, validates, and installs the selected verified seed', async () => {
    const foods = [
      {
        id: 'usda-versioned-oats',
        name: 'Versioned oats',
        caloriesPer100g: 71,
        proteinPer100g: 2.5,
        carbsPer100g: 12,
        fatPer100g: 1.5,
        servingSizeG: 100,
        barcode: null,
        source: 'usda',
        createdAt: '2026-07-19T09:14:37.000Z',
      },
    ];
    const compressed = gzipSync(JSON.stringify(foods));
    const version = {
      ...index.versions[1],
      assets: {
        ...index.versions[1].assets,
        sha256: sha256HexBytes(compressed),
      },
    };
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          release: {
            versionId: version.versionId,
            semver: version.semver,
            // Release assets are immutable, so this remains the pre-promotion value.
            verified: false,
            releaseTag: version.releaseTag,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => String(compressed.byteLength) },
        arrayBuffer: async () =>
          compressed.buffer.slice(
            compressed.byteOffset,
            compressed.byteOffset + compressed.byteLength
          ),
      });
    const installFoods = jest.fn();
    const service = new FoodSeedVersionService({
      fetcher,
      getInstalledVersionId: () => null,
      installFoods,
    });

    await expect(service.installVersion(version)).resolves.toBe(true);
    expect(installFoods).toHaveBeenCalledWith(version.versionId, [
      expect.objectContaining({ id: 'usda-versioned-oats', countryCode: 'US' }),
    ]);
  });

  it('keeps the installed seed when downloaded bytes do not match the index hash', async () => {
    const compressed = gzipSync('[]');
    const installFoods = jest.fn();
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          release: {
            versionId: index.versions[1].versionId,
            semver: index.versions[1].semver,
            verified: true,
            releaseTag: index.versions[1].releaseTag,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => String(compressed.byteLength) },
        arrayBuffer: async () =>
          compressed.buffer.slice(
            compressed.byteOffset,
            compressed.byteOffset + compressed.byteLength
          ),
      });
    const service = new FoodSeedVersionService({
      fetcher,
      getInstalledVersionId: () => null,
      installFoods,
    });

    await expect(service.installVersion(index.versions[1])).rejects.toThrow(
      'did not match its version index hash'
    );
    expect(installFoods).not.toHaveBeenCalled();
  });

  it('keeps the installed seed when a selected download is corrupt', async () => {
    const corruptBytes = Uint8Array.from([1, 2, 3, 4]);
    const version = {
      ...index.versions[1],
      assets: {
        ...index.versions[1].assets,
        sha256: sha256HexBytes(corruptBytes),
      },
    };
    const installFoods = jest.fn();
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          release: {
            versionId: version.versionId,
            semver: version.semver,
            verified: true,
            releaseTag: version.releaseTag,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => '4' },
        arrayBuffer: async () => corruptBytes.buffer,
      });
    const service = new FoodSeedVersionService({
      fetcher,
      getInstalledVersionId: () => null,
      installFoods,
    });

    await expect(service.installVersion(version)).rejects.toThrow('current seed was kept');
    expect(installFoods).not.toHaveBeenCalled();
  });

  it('does not download a version that is already installed', async () => {
    const fetcher = jest.fn();
    const service = new FoodSeedVersionService({
      fetcher,
      getInstalledVersionId: () => index.versions[1].versionId,
    });

    await expect(service.installVersion(index.versions[1])).resolves.toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
