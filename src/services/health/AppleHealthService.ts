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
      'HealthKit is unavailable on this device. Connect on a device that supports HealthKit to sync Apple Health calories.'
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
type HealthKitModule = {
  isHealthDataAvailable(): boolean;
  requestAuthorization(options: {
    toRead: readonly (typeof CALORIE_TYPES)[number][];
  }): Promise<boolean>;
  querySources(identifier: (typeof CALORIE_TYPES)[number]): Promise<readonly HealthKitSource[]>;
  queryQuantitySamples(
    identifier: (typeof CALORIE_TYPES)[number],
    options: {
      filter: {
        date: {
          startDate: Date;
          endDate: Date;
          strictStartDate: boolean;
          strictEndDate: boolean;
        };
        sources?: HealthKitSource[];
      };
      limit: number;
      unit: 'kcal';
    }
  ): Promise<readonly HealthKitSample[]>;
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

function sumCalories(samples: readonly HealthKitSample[]): number {
  return samples.reduce(
    (total, sample) => total + (Number.isFinite(sample.quantity) ? sample.quantity : 0),
    0
  );
}

function latestSampleEnd(samples: readonly HealthKitSample[]): string | null {
  const timestamps = samples
    .map((sample) => new Date(sample.endDate).getTime())
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  return timestamps.length ? new Date(timestamps[timestamps.length - 1]).toISOString() : null;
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
    usedInImport: true,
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

    const queryOptions = {
      filter: {
        date: {
          startDate: start,
          endDate: end,
          strictStartDate: true,
          strictEndDate: true,
        },
        ...(selectedSources ? { sources: selectedSources } : {}),
      },
      limit: 0,
      unit: 'kcal' as const,
    };
    const [activeSamples, basalSamples] = await Promise.all([
      healthKit.queryQuantitySamples(ACTIVE_ENERGY, queryOptions),
      healthKit.queryQuantitySamples(BASAL_ENERGY, queryOptions),
    ]);
    const activeCalories = sumCalories(activeSamples);
    const basalCalories = sumCalories(basalSamples);
    const allSamples = [...activeSamples, ...basalSamples];
    const source = selectedSources?.[0]
      ? `${selectedSources[0].name} via Apple Health`
      : 'Apple Health';
    const common = {
      date,
      source,
      endAt: end.toISOString(),
      sourceSyncedAt: latestSampleEnd(allSamples),
    };

    if (basalCalories !== 0 && activeCalories + basalCalories !== 0) {
      return [
        {
          ...common,
          type: 'total_calories',
          value: calorieOffset(activeCalories + basalCalories),
          syncDetails: [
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
            syncDetails: syncDetails(activeSamples, 'ActiveEnergyBurned'),
          },
        ]
      : [];
  }
}
