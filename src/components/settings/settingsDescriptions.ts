import type { PlatformOSType } from 'react-native';

export interface SettingsDescriptions {
  sync: string;
  integrations: string;
}

const IOS_SETTINGS_DESCRIPTIONS: SettingsDescriptions = {
  sync: 'File backup and restore',
  integrations: 'Apple Health and connected services',
};

const ANDROID_SETTINGS_DESCRIPTIONS: SettingsDescriptions = {
  sync: 'File backup, restore, and Google Drive',
  integrations: 'Health Connect and connected services',
};

export function getSettingsDescriptions(platform: PlatformOSType): SettingsDescriptions {
  return platform === 'ios' ? IOS_SETTINGS_DESCRIPTIONS : ANDROID_SETTINGS_DESCRIPTIONS;
}
