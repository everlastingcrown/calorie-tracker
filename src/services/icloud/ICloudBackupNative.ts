import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export type ICloudAccountStatus = 'available' | 'signed_out' | 'unavailable';

export interface ICloudBackupNativeModule {
  getAccountStatus(containerIdentifier: string): Promise<ICloudAccountStatus>;
  readBackup(containerIdentifier: string): Promise<string | null>;
  writeBackup(containerIdentifier: string, contents: string): Promise<void>;
  deleteBackup(containerIdentifier: string): Promise<void>;
}

const CONTAINER_PATTERN = /^iCloud\.[A-Za-z0-9.-]+$/;

export function getICloudContainerIdentifier(): string | null {
  const extra = Constants.expoConfig?.extra as
    | { iCloud?: { containerIdentifier?: unknown } }
    | undefined;
  const value = extra?.iCloud?.containerIdentifier;
  return typeof value === 'string' && CONTAINER_PATTERN.test(value) ? value : null;
}

export function isICloudBackupConfigured(
  platform: typeof Platform.OS = Platform.OS,
  containerIdentifier = getICloudContainerIdentifier()
): boolean {
  return platform === 'ios' && Boolean(containerIdentifier);
}

export function getICloudBackupNativeModule(): ICloudBackupNativeModule | null {
  if (Platform.OS !== 'ios') return null;
  return requireOptionalNativeModule<ICloudBackupNativeModule>('ICloudBackup');
}
