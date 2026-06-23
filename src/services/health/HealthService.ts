import type { HealthReading } from '@/types';

export interface HealthCaloriesOptions {
  preferredSource?: 'garmin';
}

export interface IHealthService {
  isAvailable(): Promise<boolean>;
  requestPermissions(): Promise<boolean>;
  getCaloriesBurned(date: string, options?: HealthCaloriesOptions): Promise<HealthReading[]>;
}
