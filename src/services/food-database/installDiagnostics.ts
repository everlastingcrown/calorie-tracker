export type BrandedFoodDatabaseDiagnosticStage =
  | 'download'
  | 'fileRead'
  | 'checksum'
  | 'decompression'
  | 'jsonParse'
  | 'schemaValidation'
  | 'normalization'
  | 'sqliteWrites'
  | 'ftsSearch'
  | 'finalUiRefresh';

export interface BrandedFoodDatabaseStorageDiagnostics {
  sqliteWritesMs: number;
  sqliteBatchSize: number;
  sqliteBatchCount: number;
  sqliteRowCount: number;
  databaseSizeBeforeBytes: number | null;
  databaseSizeAfterBytes: number | null;
  firstValidFtsSearchMs: number;
  firstValidFtsSearchSucceeded: boolean;
}

export interface BrandedFoodDatabaseInstallDiagnostics {
  event: 'branded_food_database_install';
  result: 'complete' | 'cancelled' | 'failed';
  databaseId: string;
  countryCode: string;
  datasetVersion: string;
  compressedSizeBytes: number | null;
  declaredFoodCount: number | null;
  installedFoodCount: number | null;
  normalizationChunkSize: number;
  normalizationChunkCount: number;
  sqliteBatchSize: number | null;
  sqliteBatchCount: number | null;
  databaseSizeBeforeBytes: number | null;
  databaseSizeAfterBytes: number | null;
  firstValidFtsSearchSucceeded: boolean | null;
  cancellationStage: BrandedFoodDatabaseDiagnosticStage | null;
  totalProcessingMs: number | null;
  durationsMs: Partial<Record<BrandedFoodDatabaseDiagnosticStage, number>>;
}

export type BrandedFoodDatabaseDiagnosticReporter = (
  diagnostics: BrandedFoodDatabaseInstallDiagnostics
) => void;

export function isInstallDiagnosticsEnabled(): boolean {
  if (
    typeof process !== 'undefined' &&
    (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined)
  ) {
    return true;
  }
  if (typeof __DEV__ !== 'undefined') return __DEV__;
  return typeof process !== 'undefined' && process.env.NODE_ENV !== 'production';
}

export function reportInstallDiagnostics(
  diagnostics: BrandedFoodDatabaseInstallDiagnostics,
  reporter?: BrandedFoodDatabaseDiagnosticReporter
): void {
  if (!isInstallDiagnosticsEnabled()) return;
  try {
    reporter?.(diagnostics);
  } catch {
    // Profiling hooks must never change install behaviour.
  }
  // Keep this object deliberately allowlisted. Never add food fields, barcodes, or asset URLs.
  console.info('[BrandedFoodDatabaseInstall]', JSON.stringify(diagnostics));
}
