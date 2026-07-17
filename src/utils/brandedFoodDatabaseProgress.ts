import type { BrandedFoodDatabaseProgress } from '@/services/food-database';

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
  if (progress?.stage === 'extracting') {
    const percent = progressPercent(progress);
    const count =
      progress.totalItems !== undefined
        ? ` ${Math.min(progress.completedItems ?? 0, progress.totalItems).toLocaleString()} of ${progress.totalItems.toLocaleString()} foods`
        : '';
    return `Extracting${count}${percent === null ? '' : ` (${percent}%)`}`;
  }
  if (progress?.stage === 'validating') return 'Validating download...';
  if (progress?.stage === 'installing') return 'Installing foods...';
  if (progress?.stage === 'complete') return 'Complete';
  const percent = progressPercent(progress);
  return `Downloading...${percent === null ? '' : ` ${percent}%`}`;
}
