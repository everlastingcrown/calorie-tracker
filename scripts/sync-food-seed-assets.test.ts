import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const { BUNDLED_FOOD_SEED_RELEASE_TAG, githubAuthHeaders, syncFoodSeedAssets } =
  require('./sync-food-seed-assets') as {
    BUNDLED_FOOD_SEED_RELEASE_TAG: string;
    githubAuthHeaders: (url: string, env?: NodeJS.ProcessEnv) => HeadersInit;
    syncFoodSeedAssets: (options?: {
      releaseUrl?: string;
      outputDir?: string;
      force?: boolean;
      env?: NodeJS.ProcessEnv;
    }) => Promise<void>;
  };

describe('syncFoodSeedAssets', () => {
  const originalFetch = global.fetch;
  let outputDir: string;

  beforeEach(async () => {
    outputDir = await mkdtemp(path.join(tmpdir(), 'food-seed-'));
    global.fetch = jest.fn();
  });

  afterEach(async () => {
    global.fetch = originalFetch;
    await rm(outputDir, { recursive: true, force: true });
  });

  it('does not fetch from GitHub when local seed assets are already valid', async () => {
    await writeFile(path.join(outputDir, 'foods.seed.json'), '[]');
    await writeFile(path.join(outputDir, 'foods.manifest.json'), '{}');

    await syncFoodSeedAssets({
      outputDir,
      releaseUrl: 'https://api.github.com/repos/example/data/releases/latest',
    });

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('refreshes valid local assets when they do not match the bundled release', async () => {
    const compressedSeed = gzipSync('[]');
    await writeFile(path.join(outputDir, 'foods.seed.json.gz'), compressedSeed);
    await writeFile(
      path.join(outputDir, 'foods.manifest.json'),
      JSON.stringify({ release: { releaseTag: 'food-seed-v2.4.0-20260813T060508Z' } })
    );
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            tag_name: BUNDLED_FOOD_SEED_RELEASE_TAG,
            assets: [
              {
                name: 'foods.seed.json.gz',
                browser_download_url: 'https://example.com/foods.seed.json.gz',
              },
              {
                name: 'foods.manifest.json',
                browser_download_url: 'https://example.com/foods.manifest.json',
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () =>
          compressedSeed.buffer.slice(
            compressedSeed.byteOffset,
            compressedSeed.byteOffset + compressedSeed.byteLength
          ),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({ release: { releaseTag: BUNDLED_FOOD_SEED_RELEASE_TAG } }),
      });

    await syncFoodSeedAssets({ outputDir });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(BUNDLED_FOOD_SEED_RELEASE_TAG),
      expect.any(Object)
    );
    expect(await readFile(path.join(outputDir, 'foods.manifest.json'), 'utf8')).toContain(
      BUNDLED_FOOD_SEED_RELEASE_TAG
    );
  });

  it('uses GitHub auth headers when a token is available', async () => {
    const fetchMock = global.fetch as jest.Mock;
    const compressedSeed = gzipSync('[]');
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            tag_name: 'food-seed-test',
            assets: [
              {
                name: 'foods.seed.json.gz',
                browser_download_url:
                  'https://github.com/example/data/releases/download/test/foods.seed.json.gz',
              },
              {
                name: 'foods.manifest.json',
                browser_download_url:
                  'https://github.com/example/data/releases/download/test/foods.manifest.json',
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () =>
          compressedSeed.buffer.slice(
            compressedSeed.byteOffset,
            compressedSeed.byteOffset + compressedSeed.byteLength
          ),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => '{}',
      });

    await syncFoodSeedAssets({
      outputDir,
      releaseUrl: 'https://api.github.com/repos/example/data/releases/latest',
      env: { ...process.env, FOOD_SEED_GITHUB_TOKEN: 'test-token' },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/example/data/releases/latest',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token',
          'User-Agent': 'calorie-tracker-food-seed-sync',
        }),
      })
    );
    expect(await readFile(path.join(outputDir, 'foods.seed.json.gz'))).toEqual(compressedSeed);
    expect(await readFile(path.join(outputDir, 'foods.seed.ts'), 'utf8')).toContain(
      compressedSeed.toString('base64')
    );
  });

  it('rejects a corrupt compressed release asset before generating the module', async () => {
    const validCompressed = gzipSync('[]');
    const corrupted = validCompressed.subarray(0, Math.floor(validCompressed.length / 2));
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            tag_name: 'food-seed-test',
            assets: [
              {
                name: 'foods.seed.json.gz',
                browser_download_url: 'https://example.com/foods.seed.json.gz',
              },
              {
                name: 'foods.manifest.json',
                browser_download_url: 'https://example.com/foods.manifest.json',
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () =>
          corrupted.buffer.slice(corrupted.byteOffset, corrupted.byteOffset + corrupted.byteLength),
      });

    await expect(syncFoodSeedAssets({ outputDir, force: true })).rejects.toThrow();
    await expect(readFile(path.join(outputDir, 'foods.seed.ts'))).rejects.toThrow();
  });
});

describe('githubAuthHeaders', () => {
  it('adds bearer authentication for GitHub API requests when a token is available', () => {
    expect(
      githubAuthHeaders('https://api.github.com/repos/example/data/releases/latest', {
        NODE_ENV: 'test',
        GITHUB_TOKEN: 'test-token',
      })
    ).toEqual({
      Authorization: 'Bearer test-token',
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    });
  });

  it('leaves GitHub API requests unauthenticated when no token is available', () => {
    expect(
      githubAuthHeaders('https://api.github.com/repos/example/data/releases/latest', {
        NODE_ENV: 'test',
      })
    ).toEqual({});
  });

  it('does not send GitHub tokens to non-GitHub URLs', () => {
    expect(
      githubAuthHeaders('https://example.com/releases/latest', {
        ...process.env,
        FOOD_SEED_GITHUB_TOKEN: 'test-token',
      })
    ).toEqual({});
  });
});
