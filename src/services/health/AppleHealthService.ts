import type { IHealthService } from './HealthService';
import type { HealthReading } from '@/types';

export class AppleHealthService implements IHealthService {
  async getDataOrigins(): Promise<[]> {
    return [];
  }
  async isAvailable(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health
    return false;
  }

  async requestPermissions(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health
    return false;
  }

  async disconnect(): Promise<void> {
    // HealthKit does not support revoking permissions from an app.
  }

  async getCaloriesBurned(_date: string): Promise<HealthReading[]> {
    // TODO (issue: fitness integration): implement via react-native-health
    return [];
  }
}
