import { Platform } from 'react-native';
import { AppleHealthService } from './AppleHealthService';
import { GarminHealthService } from './GarminHealthService';
import { GoogleHealthService } from './GoogleHealthService';
import type { IHealthService } from './HealthService';

export function resolveHealthService(platform: string): IHealthService | null {
  if (platform === 'ios') return new AppleHealthService();
  if (platform === 'android') return new GoogleHealthService();
  return null; // web — no health integration
}

export const healthService: IHealthService | null = resolveHealthService(Platform.OS);
export { GarminHealthService };
export type { IHealthService };
