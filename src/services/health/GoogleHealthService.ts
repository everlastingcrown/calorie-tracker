import type { IHealthService } from './HealthService';
import type { HealthReading } from '@/types';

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

type HealthConnectModule = typeof import('react-native-health-connect');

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
  const origins = originGroups.flatMap((group) => group ?? []);
  return origins.some((origin) => origin.toLowerCase().includes('garmin'))
    ? 'Garmin Health Connect'
    : 'Health Connect';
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

  async requestPermissions(): Promise<boolean> {
    if (!(await this.isAvailable())) return false;
    const { requestPermission } = await this.loadHealthConnect();
    const granted = await requestPermission([...CALORIE_PERMISSIONS]);
    return (
      isPermissionGranted(granted, 'ActiveCaloriesBurned') &&
      isPermissionGranted(granted, 'TotalCaloriesBurned')
    );
  }

  async getCaloriesBurned(date: string): Promise<HealthReading[]> {
    if (!(await this.isAvailable())) return [];
    const { aggregateRecord } = await this.loadHealthConnect();
    const { startTime, endTime } = dateBounds(date);
    const timeRangeFilter = {
      operator: 'between' as const,
      startTime,
      endTime,
    };
    const [activeAggregate, totalAggregate] = await Promise.all([
      aggregateRecord({
        recordType: 'ActiveCaloriesBurned',
        timeRangeFilter,
      }),
      aggregateRecord({
        recordType: 'TotalCaloriesBurned',
        timeRangeFilter,
      }),
    ]);
    const activeCalories = activeAggregate.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0;
    const totalCalories = totalAggregate.ENERGY_TOTAL?.inKilocalories ?? 0;
    const source = sourceFromOrigins(activeAggregate.dataOrigins, totalAggregate.dataOrigins);

    if (totalCalories > 0) {
      return [{ type: 'total_calories', value: totalCalories, date, source, endAt: endTime }];
    }
    return activeCalories > 0
      ? [{ type: 'active_calories', value: activeCalories, date, source, endAt: endTime }]
      : [];
  }
}
