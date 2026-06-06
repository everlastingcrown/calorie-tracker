#!/usr/bin/env node

import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildFoodSeedDownloadPlan } from './food-seed/download-inputs.ts';

const execFileAsync = promisify(execFile);

async function downloadFile(url: string, filePath: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: ${response.status} ${response.statusText}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, bytes);
}

async function extractZipArchive(zipPath: string, destinationDir: string): Promise<void> {
  try {
    await execFileAsync('unzip', ['-o', '-j', zipPath, '-d', destinationDir]);
  } catch {
    throw new Error('Failed to extract USDA archive with `unzip`. Install `unzip` and try again.');
  }
}

async function main(): Promise<void> {
  const plan = buildFoodSeedDownloadPlan();

  await fs.rm(plan.rootDir, { recursive: true, force: true });
  await fs.mkdir(plan.rootDir, { recursive: true });
  await fs.mkdir(plan.usdaDir, { recursive: true });
  await fs.mkdir(plan.ausnutDir, { recursive: true });
  await fs.mkdir(plan.afcdDir, { recursive: true });

  process.stdout.write(
    `Downloading USDA FoodData Central archive to ${plan.usdaArchive.filePath}\n`
  );
  await downloadFile(plan.usdaArchive.url, plan.usdaArchive.filePath);
  process.stdout.write(`Extracting USDA archive into ${plan.usdaDir}\n`);
  await extractZipArchive(plan.usdaArchive.filePath, plan.usdaDir);

  for (const download of plan.ausnutFiles) {
    process.stdout.write(`Downloading AUSNUT workbook to ${download.filePath}\n`);
    await downloadFile(download.url, download.filePath);
  }

  for (const download of plan.afcdFiles) {
    process.stdout.write(`Downloading AFCD workbook to ${download.filePath}\n`);
    await downloadFile(download.url, download.filePath);
  }

  process.stdout.write(`Food seed inputs are ready in ${plan.rootDir}\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
