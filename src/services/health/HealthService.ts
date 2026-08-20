import type { HealthReading } from '@/types';

export interface HealthCaloriesOptions {
  dataOrigin?: string | null;
}

export interface HealthDataOrigin {
  id: string;
  label: string;
}

export interface IHealthService {
  isAvailable(): Promise<boolean>;
  requestPermissions(): Promise<boolean>;
  getDataOrigins(): Promise<HealthDataOrigin[]>;
  getCaloriesBurned(date: string, options?: HealthCaloriesOptions): Promise<HealthReading[]>;
}
