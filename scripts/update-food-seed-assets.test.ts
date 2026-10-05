import { copyFile, mkdtemp, mkdir, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

const { updateFoodSeedAssets, githubAuthHeaders } = require('./update-food-seed-assets') as {
  updateFoodSeedAssets: (options: {
    releaseTag: string;
    vendorDir: string;
    env?: NodeJS.ProcessEnv;
  }) => Promise<void>;
  githubAuthHeaders: (url: string, env: NodeJS.ProcessEnv) => HeadersInit;
};
const { syncFoodSeedAssets } = require('./sync-food-seed-assets') as {
  syncFoodSeedAssets: (options: { vendorDir: string; outputDir: string }) => Promise<void>;
};
const names = ['foods.seed.json.gz', 'foods.manifest.json', 'food-seed.lock.json'];
const tag = 'food-seed-v2.4.3-test';
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

describe('explicit food seed updates', () => {
  const originalFetch = global.fetch;
  let root: string;
  let vendorDir: string;
  let previous: Buffer[];
  let seed: Buffer;
  let manifest: typeof import('../assets/food-seed/foods.manifest.json');

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'food-seed-update-'));
    vendorDir = path.join(root, 'vendor');
    await mkdir(vendorDir);
    for (const name of names) {
      await copyFile(path.join(__dirname, '../assets/food-seed', name), path.join(vendorDir, name));
    }
    previous = await Promise.all(names.map((name) => readFile(path.join(vendorDir, name))));
    seed = previous[0];
    manifest = JSON.parse(previous[1].toString('utf8'));
    manifest.release.releaseTag = tag;
    global.fetch = jest.fn();
  });
  afterEach(async () => {
    global.fetch = originalFetch;
    await rm(root, { recursive: true, force: true });
  });

  function mockRelease(
    options: {
      badDigest?: boolean;
      missingDigest?: boolean;
      wrongTag?: boolean;
      failDownload?: boolean;
      missingAsset?: boolean;
    } = {}
  ) {
    const manifestBytes = Buffer.from(JSON.stringify(manifest));
    const assets = [seed, manifestBytes].map((bytes, index) => ({
      name: names[index],
      digest: options.missingDigest
        ? undefined
        : `sha256:${options.badDigest ? '0'.repeat(64) : hash(bytes)}`,
      browser_download_url: `https://github.com/everlastingcrown/calorie-tracker-data/releases/download/${tag}/${names[index]}`,
    }));
    const response = (bytes: Buffer) => ({ ok: true, arrayBuffer: async () => bytes });
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(
      response(
        Buffer.from(
          JSON.stringify({
            tag_name: options.wrongTag ? 'different' : tag,
            assets: options.missingAsset ? assets.slice(0, 1) : assets,
          })
        )
      )
    );
    fetchMock.mockResolvedValueOnce(
      options.failDownload
        ? { ok: false, status: 429, statusText: 'Too Many Requests' }
        : response(seed)
    );
    fetchMock.mockResolvedValueOnce(response(manifestBytes));
  }

  it('updates the complete vendored set and creates a usable offline seed', async () => {
    mockRelease();
    await updateFoodSeedAssets({
      releaseTag: tag,
      vendorDir,
      env: { NODE_ENV: 'test', GITHUB_TOKEN: 'test-token' },
    });
    const lock = JSON.parse(await readFile(path.join(vendorDir, names[2]), 'utf8'));
    expect(lock.releaseTag).toBe(tag);
    expect(lock.sha256[names[0]]).toBe(hash(seed));
    expect(lock.sha256[names[1]]).toBe(hash(await readFile(path.join(vendorDir, names[1]))));
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(`/tags/${tag}`),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
      })
    );
    expect((global.fetch as jest.Mock).mock.calls[1][1].headers.Authorization).toBeUndefined();
    await syncFoodSeedAssets({ vendorDir, outputDir: path.join(root, 'output') });
    expect(await readdir(root)).toEqual(expect.arrayContaining(['vendor', 'output']));
    expect((await readdir(root)).some((name) => name.startsWith('.food-seed-update-'))).toBe(false);
  });

  it('can restore a missing vendored directory without an existing lock', async () => {
    await rm(vendorDir, { recursive: true });
    mockRelease();
    await updateFoodSeedAssets({ releaseTag: tag, vendorDir });
    await syncFoodSeedAssets({ vendorDir, outputDir: path.join(root, 'output') });
    expect(await readFile(path.join(vendorDir, names[0]))).toEqual(seed);
  });

  it.each([
    'rate limit',
    'digest mismatch',
    'missing digest',
    'wrong release',
    'missing manifest',
    'corrupt gzip',
    'invalid food',
    'wrong manifest tag',
    'wrong count',
    'duplicate ids',
    'unsupported schema',
    'incompatible version',
  ])('preserves all vendored bytes after %s', async (failure) => {
    if (failure === 'corrupt gzip') seed = Buffer.from('corrupt');
    if (failure === 'invalid food') seed = gzipSync('[{"id":"invalid"}]');
    if (failure === 'wrong manifest tag') manifest.release.releaseTag = 'different';
    if (failure === 'wrong count') manifest.totals.genericSeedCount = 1;
    if (failure === 'unsupported schema') manifest.schemaVersion = 999;
    if (failure === 'incompatible version') manifest.release.semver = '3.0.0';
    if (failure === 'duplicate ids') {
      const foods = JSON.parse(gunzipSync(seed).toString('utf8'));
      foods[1].id = foods[0].id;
      seed = gzipSync(JSON.stringify(foods));
    }
    mockRelease({
      failDownload: failure === 'rate limit',
      badDigest: failure === 'digest mismatch',
      missingDigest: failure === 'missing digest',
      wrongTag: failure === 'wrong release',
      missingAsset: failure === 'missing manifest',
    });
    await expect(updateFoodSeedAssets({ releaseTag: tag, vendorDir })).rejects.toThrow();
    expect(await Promise.all(names.map((name) => readFile(path.join(vendorDir, name))))).toEqual(
      previous
    );
    expect(await readdir(root)).toEqual(['vendor']);
  });

  it('requires an explicit release tag before making requests', async () => {
    await expect(updateFoodSeedAssets({ releaseTag: 'latest', vendorDir })).rejects.toThrow(
      'explicit'
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('GitHub update authentication', () => {
  it('authenticates metadata requests and keeps credentials off asset redirects', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'test', FOOD_SEED_GITHUB_TOKEN: 'test-token' };
    expect(githubAuthHeaders('https://api.github.com/repos/example/releases', env)).toEqual(
      expect.objectContaining({ Authorization: 'Bearer test-token' })
    );
    expect(githubAuthHeaders('https://github.com/example/download', env)).toEqual({});
    expect(githubAuthHeaders('https://example.com/download', env)).toEqual({});
    expect(
      githubAuthHeaders('https://api.github.com/repos/example/releases', { NODE_ENV: 'test' })
    ).toEqual({});
  });
});
