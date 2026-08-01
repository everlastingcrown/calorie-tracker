import type { BrandedFoodDatabaseProgress } from '@/services/food-database';

const BYTES_PER_MEGABYTE = 1024 * 1024;

function formatDownloadSize(bytes: number): string {
  const megabytes = bytes / BYTES_PER_MEGABYTE;
  return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
}

export function progressPercent(progress: BrandedFoodDatabaseProgress | null): number | null {
  if (progress?.totalItems !== undefined && progress.totalItems > 0) {
    return Math.min(
      100,
      Math.max(0, Math.round(((progress.completedItems ?? 0) / progress.totalItems) * 100))
    );
  }
  if (!progress?.totalBytes || progress.totalBytes <= 0) return null;
  return Math.min(
    100,
    Math.max(0, Math.round(((progress.receivedBytes ?? 0) / progress.totalBytes) * 100))
  );
}

export function formatInstallProgressLabel(progress: BrandedFoodDatabaseProgress | null): string {
  if (progress?.stage === 'manifest') return 'Preparing download...';
  if (progress?.stage === 'processing') return 'Processing downloaded file...';
  if (progress?.stage === 'extracting') {
    const percent = progressPercent(progress);
    const count =
      progress.totalItems !== undefined
        ? ` ${Math.min(progress.completedItems ?? 0, progress.totalItems).toLocaleString()} of ${progress.totalItems.toLocaleString()} foods`
        : '';
    return `Extracting${count}${percent === null ? '' : ` (${percent}%)`}`;
  }
  if (progress?.stage === 'validating') return 'Verifying checksum...';
  if (progress?.stage === 'installing') return 'Installing foods...';
  if (progress?.stage === 'complete') return 'Complete';
  const percent = progressPercent(progress);
  const byteProgress =
    progress?.receivedBytes !== undefined &&
    progress.totalBytes !== undefined &&
    progress.totalBytes !== null &&
    progress.totalBytes >= BYTES_PER_MEGABYTE
      ? ` (${formatDownloadSize(progress.receivedBytes)} of ${formatDownloadSize(
          progress.totalBytes
        )})`
      : '';
  return `Downloading...${percent === null ? '' : ` ${percent}%`}${byteProgress}`;
}

export function showInstallActivityIndicator(
  progress: BrandedFoodDatabaseProgress | null
): boolean {
  return progress?.stage !== 'complete';
}
