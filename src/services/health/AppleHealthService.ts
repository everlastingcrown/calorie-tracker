import type { IHealthService } from './HealthService';
import type { HealthCaloriesOptions, HealthDataOrigin } from './HealthService';
import { calorieOffset } from './calorieOffset';
import type { HealthReading, HealthSyncDetail } from '@/types';

const ACTIVE_ENERGY = 'HKQuantityTypeIdentifierActiveEnergyBurned' as const;
const BASAL_ENERGY = 'HKQuantityTypeIdentifierBasalEnergyBurned' as const;
const CALORIE_TYPES = [ACTIVE_ENERGY, BASAL_ENERGY] as const;

const MISSING_ENTITLEMENT_MESSAGE =
  'The Apple Health entitlement is missing from this app build. Install a freshly signed Calorie Tracker build with the Apple Health capability, then try again.';

export class AppleHealthEntitlementError extends Error {
  constructor() {
    super(MISSING_ENTITLEMENT_MESSAGE);
    this.name = 'AppleHealthEntitlementError';
  }
}

export class AppleHealthUnavailableError extends Error {
  constructor() {
    super(
      'HealthKit is unavailable on this device. Use an iPhone or iPad with Apple Health enabled and check device restrictions in Settings.'
    );
    this.name = 'AppleHealthUnavailableError';
  }
}

function isMissingHealthKitEntitlement(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /healthkit/i.test(message) && /entitlement|capability/i.test(message);
}

type HealthKitSource = { bundleIdentifier: string; name: string };
type HealthKitSample = {
  quantity: number;
  startDate: Date;
  endDate: Date;
  sourceRevision: { source: HealthKitSource };
};
type HealthKitStatistics = {
  startDate?: Date;
  sumQuantity?: { quantity: number };
};
type HealthKitQueryOptions = {
  filter: {
    date: {
      startDate: Date;
      endDate: Date;
      strictStartDate: boolean;
      strictEndDate: boolean;
    };
    sources?: HealthKitSource[];
  };
  unit: 'kcal';
};
type HealthKitModule = {
  isHealthDataAvailable(): boolean;
  requestAuthorization(options: {
    toRead: readonly (typeof CALORIE_TYPES)[number][];
  }): Promise<boolean>;
  querySources(identifier: (typeof CALORIE_TYPES)[number]): Promise<readonly HealthKitSource[]>;
  queryQuantitySamples(
    identifier: (typeof CALORIE_TYPES)[number],
    options: HealthKitQueryOptions & { limit: number }
  ): Promise<readonly HealthKitSample[]>;
  queryStatisticsCollectionForQuantity(
    identifier: (typeof CALORIE_TYPES)[number],
    statistics: readonly ['cumulativeSum'],
    anchorDate: Date,
    intervalComponents: { day: number },
    options: HealthKitQueryOptions
  ): Promise<readonly HealthKitStatistics[]>;
};

function dateBounds(date: string): { start: Date; end: Date } {
  const start = new Date(`${date}T00:00:00`);
  const nextDay = new Date(start);
  nextDay.setDate(nextDay.getDate() + 1);
  const end = new Date(Math.min(nextDay.getTime(), Math.max(start.getTime(), Date.now())));
  return { start, end };
}

function uniqueSources(sourceGroups: readonly (readonly HealthKitSource[])[]): HealthKitSource[] {
  const sources = new Map<string, HealthKitSource>();
  sourceGroups.flat().forEach((source) => sources.set(source.bundleIdentifier, source));
  return Array.from(sources.values()).sort(
    (a, b) => a.name.localeCompare(b.name) || a.bundleIdentifier.localeCompare(b.bundleIdentifier)
  );
}

function dailyCalories(statistics: readonly HealthKitStatistics[], start: Date): number {
  // The bridge can return adjacent buckets for samples spanning midnight.
  // Only HealthKit's bucket for this local calendar day belongs in this import.
  const quantity = statistics.find((bucket) => bucket.startDate?.getTime() === start.getTime())
    ?.sumQuantity?.quantity;
  return typeof quantity === 'number' && Number.isFinite(quantity) ? quantity : 0;
}

function latestSampleEnd(samples: readonly HealthKitSample[], end: Date): string | null {
  const timestamps = samples
    .map((sample) => new Date(sample.endDate).getTime())
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  return timestamps.length
    ? new Date(Math.min(timestamps[timestamps.length - 1], end.getTime())).toISOString()
    : null;
}

function syncDetails(
  samples: readonly HealthKitSample[],
  recordType: 'ActiveEnergyBurned' | 'BasalEnergyBurned'
): HealthSyncDetail[] {
  return samples.map((sample) => ({
    recordType,
    startTime: new Date(sample.startDate).toISOString(),
    endTime: new Date(sample.endDate).toISOString(),
    calories: sample.quantity,
    source: sample.sourceRevision.source.name,
    usedInImport: false,
  }));
}

export class AppleHealthService implements IHealthService {
  constructor(
    private loadHealthKit: () => Promise<HealthKitModule> = () =>
      import('@kingstinct/react-native-healthkit') as Promise<HealthKitModule>
  ) {}

  async isAvailable(): Promise<boolean> {
    try {
      return (await this.loadHealthKit()).isHealthDataAvailable();
    } catch {
      return false;
    }
  }

  async requestPermissions(): Promise<boolean> {
    try {
      const healthKit = await this.loadHealthKit();
      if (!healthKit.isHealthDataAvailable()) throw new AppleHealthUnavailableError();
      return await healthKit.requestAuthorization({ toRead: CALORIE_TYPES });
    } catch (error) {
      if (isMissingHealthKitEntitlement(error)) {
        throw new AppleHealthEntitlementError();
      }
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    // Apple does not let apps revoke HealthKit permissions. Disconnecting only
    // disables Calorie Tracker sync; users manage access in Settings or Health.
  }

  async getDataOrigins(): Promise<HealthDataOrigin[]> {
    if (!(await this.isAvailable())) return [];
    const healthKit = await this.loadHealthKit();
    const sources = uniqueSources(
      await Promise.all(CALORIE_TYPES.map((identifier) => healthKit.querySources(identifier)))
    );
    return sources.map((source) => ({ id: source.bundleIdentifier, label: source.name }));
  }

  async getCaloriesBurned(
    date: string,
    options: HealthCaloriesOptions = {}
  ): Promise<HealthReading[]> {
    if (!(await this.isAvailable())) return [];
    const healthKit = await this.loadHealthKit();
    const { start, end } = dateBounds(date);
    let selectedSources: HealthKitSource[] | undefined;

    if (options.dataOrigin) {
      const sources = uniqueSources(
        await Promise.all(CALORIE_TYPES.map((identifier) => healthKit.querySources(identifier)))
      );
      selectedSources = sources.filter((source) => source.bundleIdentifier === options.dataOrigin);
      if (!selectedSources.length) return [];
    }

    if (end.getTime() <= start.getTime()) return [];

    const queryOptions = {
      filter: {
        date: {
          startDate: start,
          endDate: end,
          strictStartDate: false,
          strictEndDate: false,
        },
        ...(selectedSources ? { sources: selectedSources } : {}),
      },
      limit: 0,
      unit: 'kcal' as const,
    };
    // Do not separate by source: HealthKit merges overlapping cumulative data.
    // A selected source restricts the same aggregation, including day splitting.
    const statisticsOptions = { filter: queryOptions.filter, unit: queryOptions.unit };
    const [activeStatistics, basalStatistics, activeSamples, basalSamples] = await Promise.all([
      healthKit.queryStatisticsCollectionForQuantity(
        ACTIVE_ENERGY,
        ['cumulativeSum'],
        start,
        { day: 1 },
        statisticsOptions
      ),
      healthKit.queryStatisticsCollectionForQuantity(
        BASAL_ENERGY,
        ['cumulativeSum'],
        start,
        { day: 1 },
        statisticsOptions
      ),
      healthKit.queryQuantitySamples(ACTIVE_ENERGY, queryOptions),
      healthKit.queryQuantitySamples(BASAL_ENERGY, queryOptions),
    ]);
    const activeCalories = dailyCalories(activeStatistics, start);
    const basalCalories = dailyCalories(basalStatistics, start);
    const allSamples = [...activeSamples, ...basalSamples];
    const source = selectedSources?.[0]
      ? `${selectedSources[0].name} via Apple Health`
      : 'Apple Health';
    const aggregateDetail = (
      recordType: 'ActiveEnergyBurned' | 'BasalEnergyBurned',
      calories: number
    ): HealthSyncDetail[] =>
      calories !== 0
        ? [
            {
              recordType: `${recordType} (HealthKit daily aggregate)`,
              calories,
              source,
              usedInImport: true,
            },
          ]
        : [];
    const common = {
      date,
      source,
      endAt: end.toISOString(),
      sourceSyncedAt: latestSampleEnd(allSamples, end),
    };

    if (basalCalories !== 0 && activeCalories + basalCalories !== 0) {
      return [
        {
          ...common,
          type: 'total_calories',
          value: calorieOffset(activeCalories + basalCalories),
          syncDetails: [
            ...aggregateDetail('ActiveEnergyBurned', activeCalories),
            ...aggregateDetail('BasalEnergyBurned', basalCalories),
            ...syncDetails(activeSamples, 'ActiveEnergyBurned'),
            ...syncDetails(basalSamples, 'BasalEnergyBurned'),
          ],
        },
      ];
    }
    return activeCalories !== 0
      ? [
          {
            ...common,
            type: 'active_calories',
            value: calorieOffset(activeCalories),
            syncDetails: [
              ...aggregateDetail('ActiveEnergyBurned', activeCalories),
              ...syncDetails(activeSamples, 'ActiveEnergyBurned'),
            ],
          },
        ]
      : [];
  }
}
