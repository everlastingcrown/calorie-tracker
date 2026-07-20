import {
  FoodSeedVersionService,
  isFoodSeedVersionSupported,
  latestVerifiedFoodSeedVersion,
  resolveFoodSeedVersion,
  verifiedFoodSeedVersions,
  type FoodSeedVersionIndex,
} from '../FoodSeedVersionService';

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
      },
    },
  ],
};

describe('FoodSeedVersionService', () => {
  it('defaults to the explicitly promoted latest verified version', () => {
    expect(latestVerifiedFoodSeedVersion(index)?.versionId).toBe('2.0.0+20260719T091437Z');
    expect(verifiedFoodSeedVersions(index).map((version) => version.versionId)).not.toContain(
      '2.0.0+20260719T102949Z'
    );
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

  it('fails cleanly for malformed indexes', async () => {
    const service = new FoodSeedVersionService({
      fetcher: jest.fn().mockResolvedValue({ ok: true, json: async () => ({ schemaVersion: 2 }) }),
    });

    await expect(service.fetchIndex()).rejects.toThrow('index is invalid');
  });
});
