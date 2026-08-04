import type { BrandedFoodDatabaseProgress } from '@/services/food-database';

const BYTES_PER_MEGABYTE = 1024 * 1024;

function formatDownloadSize(bytes: number): string {
  const megabytes = bytes / BYTES_PER_MEGABYTE;
  return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
}

export function progressPercent(progress: BrandedFoodDatabaseProgress | null): number | null {
  if (
    (progress?.stage === 'parsing' ||
      progress?.stage === 'installing' ||
      progress?.stage === 'optimizing') &&
    progress.totalItems !== undefined &&
    progress.totalItems > 0
  ) {
    return Math.min(
      100,
      Math.max(0, Math.round(((progress.completedItems ?? 0) / progress.totalItems) * 100))
    );
  }
  if (
    (progress?.stage !== 'downloading' && progress?.stage !== 'decompressing') ||
    !progress.totalBytes ||
    progress.totalBytes <= 0
  ) {
    return null;
  }
  return Math.min(
    100,
    Math.max(0, Math.round(((progress.receivedBytes ?? 0) / progress.totalBytes) * 100))
  );
}

export function formatInstallProgressLabel(progress: BrandedFoodDatabaseProgress | null): string {
  if (progress?.stage === 'manifest') return 'Preparing download';
  if (progress?.stage === 'processing') return 'Preparing downloaded file';
  if (progress?.stage === 'validating') return 'Verifying download';
  if (progress?.stage === 'decompressing') return 'Unpacking database';
  if (progress?.stage === 'parsing') return 'Reading food records';
  if (progress?.stage === 'installing') return 'Saving foods for offline use';
  if (progress?.stage === 'finalizing') return 'Finishing installation';
  if (progress?.stage === 'optimizing') return 'Optimizing offline search';
  if (progress?.stage === 'complete') return 'Ready for offline search';
  return 'Downloading';
}

export function formatInstallProgressDetail(
  progress: BrandedFoodDatabaseProgress | null
): string | null {
  if (
    (progress?.stage === 'parsing' ||
      progress?.stage === 'installing' ||
      progress?.stage === 'optimizing') &&
    progress.totalItems !== undefined
  ) {
    const percent = progressPercent(progress);
    const itemLabel =
      progress.stage === 'installing'
        ? 'foods saved'
        : progress.stage === 'optimizing'
          ? 'foods indexed'
          : 'foods';
    const count =
      `${Math.min(progress.completedItems ?? 0, progress.totalItems).toLocaleString()} of ` +
      `${progress.totalItems.toLocaleString()} ${itemLabel}`;
    return `${count}${percent === null ? '' : ` (${percent}%)`}`;
  }
  const percent = progressPercent(progress);
  if (percent === null) return null;
  const byteProgress =
    progress?.receivedBytes !== undefined &&
    progress.totalBytes !== undefined &&
    progress.totalBytes !== null &&
    progress.totalBytes >= BYTES_PER_MEGABYTE
      ? ` (${formatDownloadSize(progress.receivedBytes)} of ${formatDownloadSize(
          progress.totalBytes
        )})`
      : '';
  return `${percent}%${byteProgress}`;
}

export function showInstallActivityIndicator(
  progress: BrandedFoodDatabaseProgress | null
): boolean {
  return progress?.stage !== 'complete' && progressPercent(progress) === null;
}

export function isDownloadComplete(progress: BrandedFoodDatabaseProgress | null): boolean {
  return progress !== null && !['manifest', 'downloading'].includes(progress.stage);
}
