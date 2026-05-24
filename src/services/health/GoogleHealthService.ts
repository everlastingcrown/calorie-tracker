import type { IHealthService } from './HealthService';
import type { HealthReading } from '@/types';

const ACTIVE_CALORIES_PERMISSION = {
  accessType: 'read',
  recordType: 'ActiveCaloriesBurned',
} as const;

type HealthConnectModule = typeof import('react-native-health-connect');

function dateBounds(date: string): { startTime: string; endTime: string } {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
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
    const granted = await requestPermission([ACTIVE_CALORIES_PERMISSION]);
    return granted.some(
      (permission) =>
        permission.accessType === ACTIVE_CALORIES_PERMISSION.accessType &&
        permission.recordType === ACTIVE_CALORIES_PERMISSION.recordType
    );
  }

  async getCaloriesBurned(date: string): Promise<HealthReading[]> {
    if (!(await this.isAvailable())) return [];
    const { aggregateRecord } = await this.loadHealthConnect();
    const { startTime, endTime } = dateBounds(date);
    const aggregate = await aggregateRecord({
      recordType: 'ActiveCaloriesBurned',
      timeRangeFilter: {
        operator: 'between',
        startTime,
        endTime,
      },
    });
    const value = aggregate.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0;
    return value > 0
      ? [
          {
            type: 'active_calories',
            value,
            date,
            source: 'Google Fit',
          },
        ]
      : [];
  }
}
