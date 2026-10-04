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
  /** Check existing read grants without prompting, where the OS exposes them. */
  hasPermissions?(): Promise<boolean>;
  disconnect(): Promise<void>;
  getDataOrigins(): Promise<HealthDataOrigin[]>;
  /** Returns calorie readings as signed diary offsets (burn is negative). */
  getCaloriesBurned(date: string, options?: HealthCaloriesOptions): Promise<HealthReading[]>;
}
