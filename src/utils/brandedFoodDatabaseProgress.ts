import type { BrandedFoodDatabaseProgress } from '@/services/food-database';

const BYTES_PER_MEGABYTE = 1024 * 1024;
const INSTALL_STAGE_COUNT = 7;

const INSTALL_STAGE_INDEX: Partial<Record<BrandedFoodDatabaseProgress['stage'], number>> = {
  downloading: 0,
  processing: 1,
  validating: 2,
  decompressing: 3,
  parsing: 4,
  installing: 5,
  finalizing: 5,
  optimizing: 6,
};

function formatDownloadSize(bytes: number): string {
  const megabytes = bytes / BYTES_PER_MEGABYTE;
  return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
}

function stageProgressRatio(progress: BrandedFoodDatabaseProgress | null): number | null {
  if (
    (progress?.stage === 'parsing' ||
      progress?.stage === 'installing' ||
      progress?.stage === 'optimizing') &&
    progress.totalItems !== undefined &&
    progress.totalItems > 0
  ) {
    return Math.min(1, Math.max(0, (progress.completedItems ?? 0) / progress.totalItems));
  }
  if (
    (progress?.stage !== 'downloading' && progress?.stage !== 'decompressing') ||
    !progress.totalBytes ||
    progress.totalBytes <= 0
  ) {
    return null;
  }
  return Math.min(1, Math.max(0, (progress.receivedBytes ?? 0) / progress.totalBytes));
}

export function progressPercent(progress: BrandedFoodDatabaseProgress | null): number | null {
  if (progress?.stage === 'complete') return 100;
  const stageIndex = progress ? INSTALL_STAGE_INDEX[progress.stage] : undefined;
  const stageRatio = stageProgressRatio(progress);
  if (stageIndex === undefined) return null;
  const visibleStageRatio = stageRatio ?? (progress?.stage === 'finalizing' ? 1 : 0);
  return Math.round(((stageIndex + visibleStageRatio) / INSTALL_STAGE_COUNT) * 100);
}

export function formatInstallProgressLabel(progress: BrandedFoodDatabaseProgress | null): string {
  if (progress?.stage === 'manifest') return 'Preparing download';
  if (progress?.stage === 'processing') return 'Preparing downloaded file';
  if (progress?.stage === 'validating') return 'Verifying download';
  if (progress?.stage === 'decompressing') return 'Unpacking database';
  if (progress?.stage === 'parsing') return 'Validating foods';
  if (progress?.stage === 'installing' || progress?.stage === 'finalizing')
    return 'Installing foods';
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
    progress.completedItems !== undefined
  ) {
    const itemLabel =
      progress.stage === 'installing'
        ? 'foods saved'
        : progress.stage === 'optimizing'
          ? 'foods indexed'
          : 'foods';
    if (progress.totalItems === undefined) {
      return `${progress.completedItems.toLocaleString()} ${itemLabel}`;
    }
    const stageRatio = stageProgressRatio(progress);
    const percent = stageRatio === null ? null : Math.round(stageRatio * 100);
    const count =
      `${Math.min(progress.completedItems, progress.totalItems).toLocaleString()} of ` +
      `${progress.totalItems.toLocaleString()} ${itemLabel}`;
    return `${count}${percent === null ? '' : ` (${percent}%)`}`;
  }
  const stageRatio = stageProgressRatio(progress);
  if (stageRatio === null) return null;
  const percent = Math.round(stageRatio * 100);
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
  return progress?.stage !== 'complete' && stageProgressRatio(progress) === null;
}

export function isDownloadComplete(progress: BrandedFoodDatabaseProgress | null): boolean {
  return progress !== null && !['manifest', 'downloading'].includes(progress.stage);
}
