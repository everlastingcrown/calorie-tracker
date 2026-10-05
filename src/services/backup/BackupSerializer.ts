import type { SQLiteDatabase } from 'expo-sqlite';
import { ExportService, type ExportData } from '@/services/export/ExportService';
import {
  ImportService,
  type ImportMode,
  type FoodRestorePolicy,
  type ImportResult,
  type RawExport,
} from '@/services/import/ImportService';

/**
 * Single codec for portable backups. Transports only move strings; they do not
 * decide which entities are portable or how older versions are restored.
 */
export class BackupSerializer {
  private readonly exporter: ExportService;
  private readonly importer: ImportService;

  constructor(db: SQLiteDatabase) {
    this.exporter = new ExportService(db);
    this.importer = new ImportService(db);
  }

  createData(exportedAt = new Date().toISOString()): ExportData {
    return this.exporter.exportData(exportedAt);
  }

  serialize(data: ExportData = this.createData()): string {
    return JSON.stringify(data, null, 2);
  }

  deserialize(json: string): RawExport {
    return this.importer.parse(json);
  }

  restore(
    data: RawExport,
    mode: ImportMode,
    foodPolicy: FoodRestorePolicy = 'abort'
  ): ImportResult {
    return this.importer.importData(data, mode, foodPolicy);
  }

  restoreJson(json: string, mode: ImportMode): ImportResult {
    return this.restore(this.deserialize(json), mode);
  }
}
