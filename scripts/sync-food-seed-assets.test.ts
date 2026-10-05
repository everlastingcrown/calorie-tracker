import { mkdtemp, readFile, rm, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const { syncFoodSeedAssets } = require('./sync-food-seed-assets') as {
  syncFoodSeedAssets: (options: { vendorDir: string; outputDir: string }) => Promise<void>;
};
const names = ['foods.seed.json.gz', 'foods.manifest.json', 'food-seed.lock.json'];

describe('offline food seed preparation', () => {
  let root: string;
  let vendorDir: string;
  let outputDir: string;
  const originalFetch = global.fetch;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'food-seed-'));
    vendorDir = path.join(root, 'vendor');
    outputDir = path.join(root, 'generated');
    await mkdir(vendorDir);
    for (const name of names) {
      await copyFile(path.join(__dirname, '../assets/food-seed', name), path.join(vendorDir, name));
    }
    global.fetch = jest.fn(() => {
      throw new Error('Network must not be used');
    });
  });
  afterEach(async () => {
    expect(global.fetch).not.toHaveBeenCalled();
    global.fetch = originalFetch;
    await rm(root, { recursive: true, force: true });
  });

  it('prepares a clean checkout offline with the expected compressed module and manifest', async () => {
    await syncFoodSeedAssets({ vendorDir, outputDir });
    const seed = await readFile(path.join(vendorDir, names[0]));
    const moduleText = await readFile(path.join(outputDir, 'foods.seed.ts'), 'utf8');
    expect(moduleText).toContain(`compressedFoodSeedBase64 = '${seed.toString('base64')}'`);
    expect(moduleText).toContain(createHash('sha256').update(seed).digest('hex'));
    expect(await readFile(path.join(outputDir, names[1]))).toEqual(
      await readFile(path.join(vendorDir, names[1]))
    );
  });

  it('overwrites stale or corrupt generated caches with the pinned bytes', async () => {
    await mkdir(outputDir);
    await writeFile(path.join(outputDir, names[0]), 'stale');
    await writeFile(path.join(outputDir, names[1]), '{}');
    await writeFile(path.join(outputDir, 'foods.seed.ts'), 'stale module');
    await syncFoodSeedAssets({ vendorDir, outputDir });
    expect(await readFile(path.join(outputDir, names[0]))).toEqual(
      await readFile(path.join(vendorDir, names[0]))
    );
  });

  it.each(names)('rejects corrupt %s before creating output', async (name) => {
    await writeFile(path.join(vendorDir, name), '{}');
    await expect(syncFoodSeedAssets({ vendorDir, outputDir })).rejects.toThrow();
    await expect(readFile(path.join(outputDir, 'foods.seed.ts'))).rejects.toThrow();
  });

  it.each(names)('rejects missing %s without network fallback', async (name) => {
    await rm(path.join(vendorDir, name));
    await expect(syncFoodSeedAssets({ vendorDir, outputDir })).rejects.toThrow();
  });

  it('rejects invalid seed records even when their locked hash matches', async () => {
    const bytes = gzipSync('[{"id":"invalid"}]');
    const lock = JSON.parse(await readFile(path.join(vendorDir, names[2]), 'utf8'));
    lock.sha256[names[0]] = createHash('sha256').update(bytes).digest('hex');
    await writeFile(path.join(vendorDir, names[0]), bytes);
    await writeFile(path.join(vendorDir, names[2]), JSON.stringify(lock));
    await expect(syncFoodSeedAssets({ vendorDir, outputDir })).rejects.toThrow();
  });

  it('rejects a manifest from a different release even when its hash matches', async () => {
    const lock = JSON.parse(await readFile(path.join(vendorDir, names[2]), 'utf8'));
    lock.releaseTag = 'different-release';
    await writeFile(path.join(vendorDir, names[2]), JSON.stringify(lock));
    await expect(syncFoodSeedAssets({ vendorDir, outputDir })).rejects.toThrow('selected release');
  });
});
