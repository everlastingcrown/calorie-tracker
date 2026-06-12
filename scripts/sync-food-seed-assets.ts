import type { createHash as createHashType } from 'node:crypto';
import type { mkdir as mkdirType, writeFile as writeFileType } from 'node:fs/promises';
import type pathType from 'node:path';

const { createHash } = require('node:crypto') as { createHash: typeof createHashType };
const { mkdir, writeFile } = require('node:fs/promises') as {
  mkdir: typeof mkdirType;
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

function getArgValue(name: string): string | undefined {
  const prefix = `${name}=`;
  const inlineValue = process.argv.find((arg) => arg.startsWith(prefix));
  if (inlineValue) return inlineValue.slice(prefix.length);

  const index = process.argv.indexOf(name);
  if (index >= 0) return process.argv[index + 1];

  return undefined;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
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

async function main(): Promise<void> {
  const releaseUrl =
    getArgValue('--release-url') ?? process.env.FOOD_SEED_RELEASE_URL ?? DEFAULT_RELEASE_URL;
  const outputDir = path.resolve(getArgValue('--output-dir') ?? DEFAULT_OUTPUT_DIR);
  const release = JSON.parse(await fetchText(releaseUrl)) as GithubRelease;

  await mkdir(outputDir, { recursive: true });

  for (const assetName of REQUIRED_ASSETS) {
    const asset = release.assets.find((candidate) => candidate.name === assetName);
    if (!asset) throw new Error(`Release ${release.tag_name} is missing ${assetName}.`);

    const text = await fetchText(asset.browser_download_url);
    JSON.parse(text);

    const expected = expectedSha256(asset);
    if (expected && sha256Hex(text) !== expected) {
      throw new Error(`${assetName} did not match its release sha256 digest.`);
    }

    await writeFile(path.join(outputDir, assetName), text);
    console.log(`Synced ${assetName} from ${release.tag_name}.`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
