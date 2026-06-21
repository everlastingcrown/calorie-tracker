import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { githubAuthHeaders, syncFoodSeedAssets } = require('./sync-food-seed-assets') as {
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

  it('uses GitHub auth headers when a token is available', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            tag_name: 'food-seed-test',
            assets: [
              {
                name: 'foods.seed.json',
                browser_download_url:
                  'https://github.com/example/data/releases/download/test/foods.seed.json',
              },
              {
                name: 'foods.manifest.json',
                browser_download_url:
                  'https://github.com/example/data/releases/download/test/foods.manifest.json',
              },
            ],
          }),
      })
      .mockResolvedValue({
        ok: true,
        text: async () => '[]',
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
  });
});

describe('githubAuthHeaders', () => {
  it('does not send GitHub tokens to non-GitHub URLs', () => {
    expect(
      githubAuthHeaders('https://example.com/releases/latest', {
        ...process.env,
        FOOD_SEED_GITHUB_TOKEN: 'test-token',
      })
    ).toEqual({});
  });
});
