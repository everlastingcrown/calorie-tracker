import type { IHealthService } from './HealthService';
import type { HealthCaloriesOptions, HealthDataOrigin } from './HealthService';
import { calorieOffset } from './calorieOffset';
import type { HealthReading, HealthSyncDetail } from '@/types';

const CALORIE_PERMISSIONS = [
  {
    accessType: 'read',
    recordType: 'ActiveCaloriesBurned',
  },
  {
    accessType: 'read',
    recordType: 'TotalCaloriesBurned',
  },
] as const;

// Health Connect does not expose a calorie-origin registry. Use a bounded year of
// record provenance so inactive sources remain selectable.
const DATA_ORIGIN_LOOKBACK_DAYS = 365;
const DATA_ORIGIN_PAGE_SIZE = 1000;
const MAX_RECORD_PAGES = 100;
const RECORD_READ_TIMEOUT_MS = 15_000;

type HealthConnectModule = typeof import('react-native-health-connect');
type HealthConnectRecordType = 'ActiveCaloriesBurned' | 'TotalCaloriesBurned';
type HealthConnectTimeRangeFilter = {
  operator: 'between';
  startTime: string;
  endTime: string;
};
type CalorieRecord = {
  startTime?: string;
  endTime?: string;
  energy?: {
    inKilocalories?: number;
  };
  metadata?: {
    dataOrigin?: string;
    lastModifiedTime?: string;
  };
};
type CalorieAggregate = {
  ACTIVE_CALORIES_TOTAL?: {
    inKilocalories?: number;
  };
  ENERGY_TOTAL?: {
    inKilocalories?: number;
  };
  dataOrigins?: string[];
};

function dateBounds(date: string): { startTime: string; endTime: string } {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const now = Date.now();
  return {
    startTime: start.toISOString(),
    endTime: new Date(Math.min(end.getTime(), Math.max(start.getTime(), now))).toISOString(),
  };
}

function isPermissionGranted(
  granted: Awaited<ReturnType<HealthConnectModule['requestPermission']>>,
  recordType: 'ActiveCaloriesBurned' | 'TotalCaloriesBurned'
): boolean {
  return granted.some(
    (permission) => permission.accessType === 'read' && permission.recordType === recordType
  );
}

function sourceFromOrigins(...originGroups: Array<string[] | undefined>): string {
  const origins = Array.from(new Set(originGroups.flatMap((group) => group ?? [])));
  return origins.length === 1 && origins[0].toLowerCase().includes('garmin')
    ? 'Garmin Health Connect'
    : 'Health Connect';
}

function originsFromRecords(...recordGroups: CalorieRecord[][]): string[] {
  return Array.from(
    new Set(
      recordGroups
        .flat()
        .map((record) => record.metadata?.dataOrigin)
        .filter((origin): origin is string => Boolean(origin))
    )
  ).sort();
}

export function healthDataOriginLabel(origin: string): string {
  const normalized = origin.toLowerCase();
  if (normalized.includes('garmin')) return 'Garmin';
  if (normalized.includes('samsung')) return 'Samsung Health';
  if (normalized.includes('fitbit')) return 'Fitbit';
  if (normalized.includes('google') && normalized.includes('fit')) return 'Google Fit';

  const packageSegment = origin.split('.').filter(Boolean).pop() ?? origin;
  return packageSegment
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function sourceSyncTimeFromRecords(records: CalorieRecord[]): string | null {
  const syncTimes = records
    .map((record) => record.metadata?.lastModifiedTime)
    .filter((syncedAt): syncedAt is string => Boolean(syncedAt))
    .filter((syncedAt) => !Number.isNaN(new Date(syncedAt).getTime()))
    .sort();
  return syncTimes[syncTimes.length - 1] ?? null;
}

function recordTime(value: string | undefined): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function recordCalories(record: CalorieRecord): number {
  const calories = record.energy?.inKilocalories;
  return typeof calories === 'number' && Number.isFinite(calories) ? calories : 0;
}

function recordSortTime(record: CalorieRecord): number {
  return (
    recordTime(record.startTime) ??
    recordTime(record.endTime) ??
    recordTime(record.metadata?.lastModifiedTime) ??
    0
  );
}

function recordModifiedTime(record: CalorieRecord): number {
  return recordTime(record.metadata?.lastModifiedTime) ?? recordSortTime(record);
}

function overlapsCluster(record: CalorieRecord, clusterEnd: number): boolean {
  const start = recordTime(record.startTime) ?? recordTime(record.endTime);
  return start !== null && start < clusterEnd;
}

function newerCalorieRecord(current: CalorieRecord, candidate: CalorieRecord): CalorieRecord {
  const currentModified = recordModifiedTime(current);
  const candidateModified = recordModifiedTime(candidate);
  if (candidateModified !== currentModified) {
    return candidateModified > currentModified ? candidate : current;
  }
  return Math.abs(recordCalories(candidate)) > Math.abs(recordCalories(current))
    ? candidate
    : current;
}

function selectNonOverlappingRecords(records: CalorieRecord[]): {
  totalCalories: number;
  selectedRecords: CalorieRecord[];
} {
  const sortedRecords = records
    .filter((record) => recordCalories(record) !== 0)
    .sort((a, b) => recordSortTime(a) - recordSortTime(b));
  let totalCalories = 0;
  const selectedRecords: CalorieRecord[] = [];
  let clusterEnd = 0;
  let selectedRecord: CalorieRecord | null = null;

  for (const record of sortedRecords) {
    const end = recordTime(record.endTime) ?? recordSortTime(record);
    if (selectedRecord && overlapsCluster(record, clusterEnd)) {
      selectedRecord = newerCalorieRecord(selectedRecord, record);
      clusterEnd = Math.max(clusterEnd, end);
      continue;
    }

    if (selectedRecord) {
      totalCalories += recordCalories(selectedRecord);
      selectedRecords.push(selectedRecord);
    }
    selectedRecord = record;
    clusterEnd = end;
  }

  if (selectedRecord) {
    totalCalories += recordCalories(selectedRecord);
    selectedRecords.push(selectedRecord);
  }

  return { totalCalories, selectedRecords };
}

function filterRecordsByOrigins(
  records: CalorieRecord[],
  origins: string[] | undefined
): CalorieRecord[] {
  if (!origins?.length) return records;
  const normalizedOrigins = new Set(origins.map((origin) => origin.toLowerCase()));
  return records.filter((record) => {
    const origin = record.metadata?.dataOrigin?.toLowerCase();
    return Boolean(origin && normalizedOrigins.has(origin));
  });
}

function syncDetailsFromRecords(
  records: CalorieRecord[],
  recordType: HealthConnectRecordType,
  usedRecords: Set<CalorieRecord>
): HealthSyncDetail[] {
  return records
    .filter((record) => recordCalories(record) !== 0)
    .sort((a, b) => recordSortTime(a) - recordSortTime(b))
    .map((record) => ({
      recordType,
      startTime: record.startTime ?? null,
      endTime: record.endTime ?? null,
      calories: recordCalories(record),
      source: record.metadata?.dataOrigin ?? null,
      modifiedAt: record.metadata?.lastModifiedTime ?? null,
      usedInImport: usedRecords.has(record),
    }));
}

function healthConnectCaloriesError(
  operation: 'aggregate' | 'read',
  dataOrigin: HealthCaloriesOptions['dataOrigin']
): Error {
  const sourceName = dataOrigin
    ? `${healthDataOriginLabel(dataOrigin)} via Health Connect`
    : 'Health Connect';
  const action = operation === 'read' ? 'read calorie records' : 'calculate calorie totals';
  return new Error(
    `${sourceName} calorie sync failed: unable to ${action}. Check Health Connect permissions, then retry.`
  );
}

// Both discovery and daily import must exhaust pagination or fail without using
// partial data. Bound native calls too, including a provider that never resolves.
async function forEachCaloriePage(
  readRecords: HealthConnectModule['readRecords'],
  recordType: HealthConnectRecordType,
  timeRangeFilter: HealthConnectTimeRangeFilter,
  dataOrigin: HealthCaloriesOptions['dataOrigin'],
  pageSize: number,
  onPage: (records: CalorieRecord[]) => void
): Promise<void> {
  const deadline = Date.now() + RECORD_READ_TIMEOUT_MS;
  let pageToken: string | undefined;
  const seenTokens = new Set<string>();

  for (let page = 0; page < MAX_RECORD_PAGES; page += 1) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) throw healthConnectCaloriesError('read', dataOrigin);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let result: { records: CalorieRecord[]; pageToken?: string };
    try {
      result = await Promise.race([
        readRecords(recordType, {
          timeRangeFilter,
          pageSize,
          ...(dataOrigin ? { dataOriginFilter: [dataOrigin] } : {}),
          ...(pageToken ? { pageToken } : {}),
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(healthConnectCaloriesError('read', dataOrigin)),
            remainingMs
          );
        }),
      ]);
    } catch {
      throw healthConnectCaloriesError('read', dataOrigin);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
    if (Date.now() >= deadline) throw healthConnectCaloriesError('read', dataOrigin);
    onPage(result.records);
    pageToken = result.pageToken;
    if (!pageToken) return;
    if (seenTokens.has(pageToken)) throw healthConnectCaloriesError('read', dataOrigin);
    seenTokens.add(pageToken);
  }
  throw healthConnectCaloriesError('read', dataOrigin);
}

async function readCalorieRecords(
  readRecords: HealthConnectModule['readRecords'],
  recordType: HealthConnectRecordType,
  timeRangeFilter: HealthConnectTimeRangeFilter,
  dataOrigin: HealthCaloriesOptions['dataOrigin']
): Promise<{ records: CalorieRecord[] }> {
  const records: CalorieRecord[] = [];
  await forEachCaloriePage(readRecords, recordType, timeRangeFilter, dataOrigin, 500, (page) => {
    records.push(...page);
  });
  return { records };
}

async function readCalorieDataOrigins(
  readRecords: HealthConnectModule['readRecords'],
  recordType: HealthConnectRecordType,
  timeRangeFilter: HealthConnectTimeRangeFilter
): Promise<string[]> {
  const origins = new Set<string>();
  await forEachCaloriePage(
    readRecords,
    recordType,
    timeRangeFilter,
    null,
    DATA_ORIGIN_PAGE_SIZE,
    (records) => originsFromRecords(records).forEach((origin) => origins.add(origin))
  );
  return Array.from(origins);
}

async function aggregateCalories(
  aggregateRecord: HealthConnectModule['aggregateRecord'],
  options: {
    recordType: HealthConnectRecordType;
    timeRangeFilter: HealthConnectTimeRangeFilter;
    dataOriginFilter?: string[];
  },
  dataOrigin: HealthCaloriesOptions['dataOrigin']
): Promise<CalorieAggregate> {
  try {
    return (await aggregateRecord(options)) as CalorieAggregate;
  } catch {
    throw healthConnectCaloriesError('aggregate', dataOrigin);
  }
}

export class GoogleHealthService implements IHealthService {
  constructor(
    private loadHealthConnect: () => Promise<HealthConnectModule> = () =>
      import('react-native-health-connect')
  ) {}

  async isAvailable(): Promise<boolean> {
    try {
      const { getSdkStatus, initialize, SdkAvailabilityStatus } = await this.loadHealthConnect();
      const status = await getSdkStatus();
      return status === SdkAvailabilityStatus.SDK_AVAILABLE && (await initialize());
    } catch {
      return false;
    }
  }

  async hasPermissions(): Promise<boolean> {
    if (!(await this.isAvailable())) return false;
    const { getGrantedPermissions } = await this.loadHealthConnect();
    const granted = await getGrantedPermissions();
    return CALORIE_PERMISSIONS.every(({ recordType }) => isPermissionGranted(granted, recordType));
  }

  async requestPermissions(): Promise<boolean> {
    if (!(await this.isAvailable())) return false;
    const { requestPermission } = await this.loadHealthConnect();
    const granted = await requestPermission([...CALORIE_PERMISSIONS]);
    return (
      isPermissionGranted(granted, 'ActiveCaloriesBurned') &&
      isPermissionGranted(granted, 'TotalCaloriesBurned')
    );
  }

  async disconnect(): Promise<void> {
    const { revokeAllPermissions } = await this.loadHealthConnect();
    await revokeAllPermissions();
  }

  async getDataOrigins(): Promise<HealthDataOrigin[]> {
    if (!(await this.isAvailable())) return [];
    const { readRecords } = await this.loadHealthConnect();
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - DATA_ORIGIN_LOOKBACK_DAYS);
    const timeRangeFilter = {
      operator: 'between' as const,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    };
    const [activeOrigins, totalOrigins] = await Promise.all([
      readCalorieDataOrigins(readRecords, 'ActiveCaloriesBurned', timeRangeFilter),
      readCalorieDataOrigins(readRecords, 'TotalCaloriesBurned', timeRangeFilter),
    ]);
    return Array.from(new Set([...activeOrigins, ...totalOrigins]))
      .sort()
      .map((id) => ({
        id,
        label: healthDataOriginLabel(id),
      }));
  }

  async getCaloriesBurned(
    date: string,
    options: HealthCaloriesOptions = {}
  ): Promise<HealthReading[]> {
    if (!(await this.isAvailable())) return [];
    const { aggregateRecord, readRecords } = await this.loadHealthConnect();
    const { startTime, endTime } = dateBounds(date);
    const timeRangeFilter = {
      operator: 'between' as const,
      startTime,
      endTime,
    };
    const [activeRecords, totalRecords] = await Promise.all([
      readCalorieRecords(readRecords, 'ActiveCaloriesBurned', timeRangeFilter, options.dataOrigin),
      readCalorieRecords(readRecords, 'TotalCaloriesBurned', timeRangeFilter, options.dataOrigin),
    ]);

    const dataOriginFilter = options.dataOrigin ? [options.dataOrigin] : undefined;

    if (
      options.dataOrigin &&
      !filterRecordsByOrigins([...activeRecords.records, ...totalRecords.records], dataOriginFilter)
        .length
    ) {
      return [];
    }

    const aggregateOptions = dataOriginFilter
      ? { timeRangeFilter, dataOriginFilter }
      : { timeRangeFilter };
    const [activeAggregate, totalAggregate] = await Promise.all([
      aggregateCalories(
        aggregateRecord,
        {
          recordType: 'ActiveCaloriesBurned',
          ...aggregateOptions,
        },
        options.dataOrigin
      ),
      aggregateCalories(
        aggregateRecord,
        {
          recordType: 'TotalCaloriesBurned',
          ...aggregateOptions,
        },
        options.dataOrigin
      ),
    ]);
    const activeCalories = activeAggregate.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0;
    const filteredActiveRecords = filterRecordsByOrigins(activeRecords.records, dataOriginFilter);
    const filteredTotalRecords = filterRecordsByOrigins(totalRecords.records, dataOriginFilter);
    const selectedTotals = dataOriginFilter
      ? selectNonOverlappingRecords(filteredTotalRecords)
      : { totalCalories: 0, selectedRecords: [] };
    const recordTotalCalories = selectedTotals.totalCalories;
    if (dataOriginFilter && recordTotalCalories !== 0) {
      const fullAggregate = await aggregateCalories(
        aggregateRecord,
        { recordType: 'TotalCaloriesBurned', timeRangeFilter },
        options.dataOrigin
      );
      const providerTotal = totalAggregate.ENERGY_TOTAL?.inKilocalories ?? 0;
      const fullProviderTotal = fullAggregate.ENERGY_TOTAL?.inKilocalories ?? 0;
      // Keep the existing latest-overlapping-record policy, but make a material
      // disagreement visible instead of silently overriding provider totals.
      const disagrees = (value: number) =>
        Math.abs(recordTotalCalories - value) > Math.max(1, Math.abs(value) * 0.05);
      if (disagrees(providerTotal) || disagrees(fullProviderTotal)) {
        console.warn('Health Connect calorie totals differ from selected records', {
          selectedRecordCalories: recordTotalCalories,
          sourceAggregateCalories: providerTotal,
          fullAggregateCalories: fullProviderTotal,
        });
      }
    }
    const totalCalories =
      recordTotalCalories !== 0
        ? recordTotalCalories
        : (totalAggregate.ENERGY_TOTAL?.inKilocalories ?? 0);
    const syncDetails = dataOriginFilter
      ? [
          ...syncDetailsFromRecords(
            filteredActiveRecords,
            'ActiveCaloriesBurned',
            totalCalories !== 0 ? new Set<CalorieRecord>() : new Set(filteredActiveRecords)
          ),
          ...syncDetailsFromRecords(
            filteredTotalRecords,
            'TotalCaloriesBurned',
            new Set(selectedTotals.selectedRecords)
          ),
        ]
      : undefined;
    const source = options.dataOrigin
      ? `${healthDataOriginLabel(options.dataOrigin)} via Health Connect`
      : sourceFromOrigins(activeAggregate.dataOrigins, totalAggregate.dataOrigins);
    const sourceSyncedAt = sourceSyncTimeFromRecords(
      totalCalories !== 0 ? filteredTotalRecords : filteredActiveRecords
    );

    if (totalCalories !== 0) {
      return [
        {
          type: 'total_calories',
          value: calorieOffset(totalCalories),
          date,
          source,
          endAt: endTime,
          sourceSyncedAt,
          ...(syncDetails ? { syncDetails } : {}),
        },
      ];
    }
    return activeCalories !== 0
      ? [
          {
            type: 'active_calories',
            value: calorieOffset(activeCalories),
            date,
            source,
            endAt: endTime,
            sourceSyncedAt,
            ...(syncDetails ? { syncDetails } : {}),
          },
        ]
      : [];
  }
}
