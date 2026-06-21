import type { createHash as createHashType } from 'node:crypto';
import type {
  mkdir as mkdirType,
  readFile as readFileType,
  writeFile as writeFileType,
} from 'node:fs/promises';
import type pathType from 'node:path';

const { createHash } = require('node:crypto') as { createHash: typeof createHashType };
const { mkdir, readFile, writeFile } = require('node:fs/promises') as {
  mkdir: typeof mkdirType;
  readFile: typeof readFileType;
  writeFile: typeof writeFileType;
};
const path = require('node:path') as typeof pathType;

const DEFAULT_RELEASE_URL =
  'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases/latest';
const DEFAULT_OUTPUT_DIR = 'generated/food-seed';
const REQUIRED_ASSETS = ['foods.seed.json', 'foods.manifest.json'] as const;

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

async function fetchText(url: string, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'calorie-tracker-food-seed-sync',
      ...githubAuthHeaders(url, env),
    },
  });
  if (!response.ok) {
    throw new Error(`Could not fetch ${url}: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

function sha256Hex(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function expectedSha256(asset: GithubReleaseAsset): string | null {
  const digest = asset.digest?.replace(/^sha256:/i, '') ?? null;
  return digest && /^[a-f0-9]{64}$/i.test(digest) ? digest.toLowerCase() : null;
}

async function hasValidLocalAssets(outputDir: string): Promise<boolean> {
  try {
    await Promise.all(
      REQUIRED_ASSETS.map(async (assetName) => {
        JSON.parse(await readFile(path.join(outputDir, assetName), 'utf8'));
      })
    );
    return true;
  } catch {
    return false;
  }
}

async function syncFoodSeedAssets(options: SyncFoodSeedAssetsOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const releaseUrl = options.releaseUrl ?? env.FOOD_SEED_RELEASE_URL ?? DEFAULT_RELEASE_URL;
  const outputDir = path.resolve(options.outputDir ?? DEFAULT_OUTPUT_DIR);
  const force = options.force ?? isTruthy(env.FOOD_SEED_FORCE_SYNC);

  if (!force && (await hasValidLocalAssets(outputDir))) {
    console.log('Food seed assets already exist; skipping sync.');
    return;
  }

  const release = JSON.parse(await fetchText(releaseUrl, env)) as GithubRelease;

  await mkdir(outputDir, { recursive: true });

  for (const assetName of REQUIRED_ASSETS) {
    const asset = release.assets.find((candidate) => candidate.name === assetName);
    if (!asset) throw new Error(`Release ${release.tag_name} is missing ${assetName}.`);

    const text = await fetchText(asset.browser_download_url, env);
    JSON.parse(text);

    const expected = expectedSha256(asset);
    if (expected && sha256Hex(text) !== expected) {
      throw new Error(`${assetName} did not match its release sha256 digest.`);
    }

    await writeFile(path.join(outputDir, assetName), text);
    console.log(`Synced ${assetName} from ${release.tag_name}.`);
  }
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

module.exports = { githubAuthHeaders, hasValidLocalAssets, syncFoodSeedAssets };
