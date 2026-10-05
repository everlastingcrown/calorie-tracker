import type * as fsType from 'node:fs/promises';
import type * as pathType from 'node:path';

const { mkdir, mkdtemp, rename, rm, writeFile } = require('node:fs/promises') as typeof fsType;
const path = require('node:path') as typeof pathType;
const { githubArtifactFetch } = require('../src/services/github/GithubArtifactThrottle') as {
  githubArtifactFetch: (
    fetcher: typeof fetch,
    input: string,
    init?: RequestInit
  ) => Promise<Response>;
};
const {
  DEFAULT_VENDOR_DIR,
  SEED_ASSET,
  MANIFEST_ASSET,
  LOCK_FILE,
  sha256Hex,
  validateFoodSeedAssets,
  syncFoodSeedAssets,
} = require('./sync-food-seed-assets') as {
  DEFAULT_VENDOR_DIR: string;
  SEED_ASSET: 'foods.seed.json.gz';
  MANIFEST_ASSET: 'foods.manifest.json';
  LOCK_FILE: string;
  sha256Hex: (value: Uint8Array) => string;
  validateFoodSeedAssets: (seed: Buffer, manifest: Buffer, releaseTag: string) => void;
  syncFoodSeedAssets: () => Promise<void>;
};
const { z } = require('zod') as typeof import('zod');
const releaseSchema = z.object({
  tag_name: z.string(),
  assets: z.array(
    z
      .object({
        name: z.string(),
        digest: z.string().regex(/^sha256:[a-f0-9]{64}$/i),
        browser_download_url: z.string().url(),
      })
      .passthrough()
  ),
});

function githubAuthHeaders(url: string, env: NodeJS.ProcessEnv = process.env): HeadersInit {
  const token = env.FOOD_SEED_GITHUB_TOKEN ?? env.GITHUB_TOKEN ?? env.GH_TOKEN;
  if (!token || new URL(url).hostname !== 'api.github.com') return {};
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function fetchBytes(url: string, env: NodeJS.ProcessEnv): Promise<Buffer> {
  const response = await githubArtifactFetch(fetch, url, {
    headers: { 'User-Agent': 'calorie-tracker-food-seed-update', ...githubAuthHeaders(url, env) },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok)
    throw new Error(`Could not fetch ${url}: ${response.status} ${response.statusText}`);
  return Buffer.from(await response.arrayBuffer());
}

async function updateFoodSeedAssets(options: {
  releaseTag: string;
  vendorDir?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<void> {
  if (!/^food-seed-[A-Za-z0-9._+-]+$/.test(options.releaseTag)) {
    throw new Error('Specify an explicit food-seed release tag.');
  }
  const env = options.env ?? process.env;
  const vendorDir = path.resolve(options.vendorDir ?? DEFAULT_VENDOR_DIR);
  const releaseUrl = `https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases/tags/${encodeURIComponent(options.releaseTag)}`;
  // Validate only the selected assets; unrelated branded assets may have older metadata.
  const raw = JSON.parse((await fetchBytes(releaseUrl, env)).toString('utf8'));
  const release = releaseSchema.parse({
    ...raw,
    assets: Array.isArray(raw.assets)
      ? raw.assets.filter(
          (asset: { name?: string }) => asset.name === SEED_ASSET || asset.name === MANIFEST_ASSET
        )
      : raw.assets,
  });
  if (release.tag_name !== options.releaseTag)
    throw new Error('GitHub returned a different release tag.');
  const downloaded = new Map<string, Buffer>();
  for (const name of [SEED_ASSET, MANIFEST_ASSET]) {
    const assets = release.assets.filter((asset) => asset.name === name);
    if (assets.length !== 1) throw new Error(`Release must contain exactly one ${name}.`);
    const asset = assets[0];
    const url = new URL(asset.browser_download_url);
    const expectedPath = `/everlastingcrown/calorie-tracker-data/releases/download/${options.releaseTag}/${name}`;
    if (url.origin !== 'https://github.com' || decodeURIComponent(url.pathname) !== expectedPath) {
      throw new Error(`Unexpected release download URL for ${name}.`);
    }
    const bytes = await fetchBytes(asset.browser_download_url, env);
    if (sha256Hex(bytes) !== asset.digest.slice('sha256:'.length).toLowerCase()) {
      throw new Error(`${name} did not match its release sha256 digest.`);
    }
    downloaded.set(name, bytes);
  }
  const seed = downloaded.get(SEED_ASSET)!;
  const manifest = downloaded.get(MANIFEST_ASSET)!;
  validateFoodSeedAssets(seed, manifest, options.releaseTag);
  const lock = {
    schemaVersion: 1,
    releaseTag: options.releaseTag,
    sha256: { [SEED_ASSET]: sha256Hex(seed), [MANIFEST_ASSET]: sha256Hex(manifest) },
  };

  // Stage the complete set beside the destination, then swap directories with rollback.
  await mkdir(path.dirname(vendorDir), { recursive: true });
  const staging = await mkdtemp(path.join(path.dirname(vendorDir), '.food-seed-update-'));
  const backup = `${staging}.previous`;
  let previousMoved = false;
  try {
    await Promise.all([
      writeFile(path.join(staging, SEED_ASSET), seed),
      writeFile(path.join(staging, MANIFEST_ASSET), manifest),
      writeFile(path.join(staging, LOCK_FILE), JSON.stringify(lock, null, 2) + '\n'),
    ]);
    try {
      await rename(vendorDir, backup);
      previousMoved = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    try {
      await rename(staging, vendorDir);
    } catch (error) {
      if (previousMoved) await rename(backup, vendorDir);
      throw error;
    }
    await rm(backup, { recursive: true, force: true });
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  console.log(
    `Vendored ${options.releaseTag}. Review and commit the seed, manifest, and lock together.`
  );
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--release-tag') {
    console.error('Usage: npm run update:food-seed-assets -- --release-tag <tag>');
    process.exitCode = 1;
  } else {
    updateFoodSeedAssets({ releaseTag: args[1] })
      .then(() => syncFoodSeedAssets())
      .catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
      });
  }
}

module.exports = { githubAuthHeaders, updateFoodSeedAssets };
