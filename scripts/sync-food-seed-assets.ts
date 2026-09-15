import type { createHash as createHashType } from 'node:crypto';
import type {
  mkdir as mkdirType,
  readFile as readFileType,
  writeFile as writeFileType,
} from 'node:fs/promises';
import type pathType from 'node:path';
import type { gzipSync as gzipSyncType, gunzipSync as gunzipSyncType } from 'node:zlib';

const { createHash } = require('node:crypto') as { createHash: typeof createHashType };
const { mkdir, readFile, writeFile } = require('node:fs/promises') as {
  mkdir: typeof mkdirType;
  readFile: typeof readFileType;
  writeFile: typeof writeFileType;
};
const path = require('node:path') as typeof pathType;
const { gzipSync, gunzipSync } = require('node:zlib') as {
  gzipSync: typeof gzipSyncType;
  gunzipSync: typeof gunzipSyncType;
};

const { githubArtifactFetch } = require('../src/services/github/GithubArtifactThrottle') as {
  githubArtifactFetch: (
    fetcher: typeof fetch,
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1]
  ) => Promise<Response>;
};

const BUNDLED_FOOD_SEED_RELEASE_TAG = 'food-seed-v2.4.2-20260823T012227Z';
const DEFAULT_RELEASE_URL = `https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases/tags/${BUNDLED_FOOD_SEED_RELEASE_TAG}`;
const DEFAULT_OUTPUT_DIR = 'generated/food-seed';
const COMPRESSED_SEED_ASSET = 'foods.seed.json.gz';
const LEGACY_SEED_ASSET = 'foods.seed.json';
const MANIFEST_ASSET = 'foods.manifest.json';
const GENERATED_SEED_MODULE = 'foods.seed.ts';

interface GithubReleaseAsset {
  name: string;
  digest?: string | null;
  browser_download_url: string;
}

interface GithubRelease {
  tag_name: string;
  assets: GithubReleaseAsset[];
}

interface SyncFoodSeedAssetsOptions {
  releaseUrl?: string;
  outputDir?: string;
  force?: boolean;
  env?: NodeJS.ProcessEnv;
}

function getArgValue(name: string): string | undefined {
  const prefix = `${name}=`;
  const inlineValue = process.argv.find((arg) => arg.startsWith(prefix));
  if (inlineValue) return inlineValue.slice(prefix.length);

  const index = process.argv.indexOf(name);
  if (index >= 0) return process.argv[index + 1];

  return undefined;
}

function hasArg(name: string): boolean {
  return process.argv.includes(name);
}

function isTruthy(value: string | undefined): boolean {
  return value === '1' || value?.toLowerCase() === 'true';
}

function githubAuthHeaders(url: string, env: NodeJS.ProcessEnv = process.env): HeadersInit {
  const token = env.FOOD_SEED_GITHUB_TOKEN ?? env.GITHUB_TOKEN ?? env.GH_TOKEN;
  if (!token) return {};

  const hostname = new URL(url).hostname;
  if (hostname !== 'api.github.com' && hostname !== 'github.com') return {};

  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function fetchResponse(url: string, env: NodeJS.ProcessEnv = process.env): Promise<Response> {
  const response = await githubArtifactFetch(fetch, url, {
    headers: {
      'User-Agent': 'calorie-tracker-food-seed-sync',
      ...githubAuthHeaders(url, env),
    },
  });
  if (!response.ok) {
    throw new Error(`Could not fetch ${url}: ${response.status} ${response.statusText}`);
  }
  return response;
}

async function fetchText(url: string, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  return (await fetchResponse(url, env)).text();
}

async function fetchBytes(url: string, env: NodeJS.ProcessEnv = process.env): Promise<Buffer> {
  const response = await fetchResponse(url, env);
  return typeof response.arrayBuffer === 'function'
    ? Buffer.from(await response.arrayBuffer())
    : Buffer.from(await response.text());
}

function sha256Hex(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function expectedSha256(asset: GithubReleaseAsset): string | null {
  const digest = asset.digest?.replace(/^sha256:/i, '') ?? null;
  return digest && /^[a-f0-9]{64}$/i.test(digest) ? digest.toLowerCase() : null;
}

async function hasValidLocalAssets(
  outputDir: string,
  expectedReleaseTag?: string
): Promise<boolean> {
  try {
    const manifest = JSON.parse(await readFile(path.join(outputDir, MANIFEST_ASSET), 'utf8')) as {
      release?: { releaseTag?: string };
    };
    if (expectedReleaseTag && manifest.release?.releaseTag !== expectedReleaseTag) return false;
    let compressed: Buffer;
    try {
      compressed = await readFile(path.join(outputDir, COMPRESSED_SEED_ASSET));
      JSON.parse(gunzipSync(compressed).toString('utf8'));
    } catch {
      const legacySeed = await readFile(path.join(outputDir, LEGACY_SEED_ASSET));
      JSON.parse(legacySeed.toString('utf8'));
      compressed = gzipSync(legacySeed, { level: 9 });
      await writeFile(path.join(outputDir, COMPRESSED_SEED_ASSET), compressed);
    }
    await writeSeedModule(outputDir, compressed);
    return true;
  } catch {
    return false;
  }
}

async function writeSeedModule(outputDir: string, compressed: Uint8Array): Promise<void> {
  const source =
    `// Generated by scripts/sync-food-seed-assets.ts. Do not edit.\n` +
    `export const compressedFoodSeedBase64 = '${Buffer.from(compressed).toString('base64')}';\n` +
    `export const compressedFoodSeedSha256 = '${sha256Hex(compressed)}';\n`;
  await writeFile(path.join(outputDir, GENERATED_SEED_MODULE), source);
}

async function syncFoodSeedAssets(options: SyncFoodSeedAssetsOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const configuredReleaseUrl = options.releaseUrl ?? env.FOOD_SEED_RELEASE_URL;
  const releaseUrl = configuredReleaseUrl ?? DEFAULT_RELEASE_URL;
  const expectedReleaseTag = configuredReleaseUrl ? undefined : BUNDLED_FOOD_SEED_RELEASE_TAG;
  const outputDir = path.resolve(options.outputDir ?? DEFAULT_OUTPUT_DIR);
  const force = options.force ?? isTruthy(env.FOOD_SEED_FORCE_SYNC);

  if (!force && (await hasValidLocalAssets(outputDir, expectedReleaseTag))) {
    console.log('Food seed assets already exist; skipping sync.');
    return;
  }

  const release = JSON.parse(await fetchText(releaseUrl, env)) as GithubRelease;

  await mkdir(outputDir, { recursive: true });

  const seedAsset =
    release.assets.find((candidate) => candidate.name === COMPRESSED_SEED_ASSET) ??
    release.assets.find((candidate) => candidate.name === LEGACY_SEED_ASSET);
  const manifestAsset = release.assets.find((candidate) => candidate.name === MANIFEST_ASSET);
  if (!seedAsset) throw new Error(`Release ${release.tag_name} is missing a food seed asset.`);
  if (!manifestAsset) throw new Error(`Release ${release.tag_name} is missing ${MANIFEST_ASSET}.`);

  const downloadedSeed = await fetchBytes(seedAsset.browser_download_url, env);
  const compressed =
    seedAsset.name === COMPRESSED_SEED_ASSET
      ? downloadedSeed
      : gzipSync(downloadedSeed, { level: 9 });
  const expectedSeedHash = expectedSha256(seedAsset);
  if (expectedSeedHash && sha256Hex(downloadedSeed) !== expectedSeedHash) {
    throw new Error(`${seedAsset.name} did not match its release sha256 digest.`);
  }
  JSON.parse(gunzipSync(compressed).toString('utf8'));

  const manifestText = await fetchText(manifestAsset.browser_download_url, env);
  JSON.parse(manifestText);
  const expectedManifestHash = expectedSha256(manifestAsset);
  if (expectedManifestHash && sha256Hex(manifestText) !== expectedManifestHash) {
    throw new Error(`${MANIFEST_ASSET} did not match its release sha256 digest.`);
  }

  await Promise.all([
    writeFile(path.join(outputDir, COMPRESSED_SEED_ASSET), compressed),
    writeFile(path.join(outputDir, MANIFEST_ASSET), manifestText),
    writeSeedModule(outputDir, compressed),
  ]);
  console.log(`Synced ${seedAsset.name} and ${MANIFEST_ASSET} from ${release.tag_name}.`);
}

async function main(): Promise<void> {
  await syncFoodSeedAssets({
    releaseUrl: getArgValue('--release-url'),
    outputDir: getArgValue('--output-dir'),
    force: hasArg('--force'),
  });
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

module.exports = {
  BUNDLED_FOOD_SEED_RELEASE_TAG,
  githubAuthHeaders,
  hasValidLocalAssets,
  syncFoodSeedAssets,
};
