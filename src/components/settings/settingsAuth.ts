import { Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  DEFAULT_GARMIN_SCOPES,
  type GarminOAuthConfig,
} from '@/services/health/GarminHealthService';

export interface GoogleOAuthConfig {
  webClientId?: string;
  iosClientId?: string;
  androidClientId?: string;
}

interface MicrosoftOAuthConfig {
  clientId?: string;
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const extra = Constants.expoConfig?.extra as { googleOAuth?: GoogleOAuthConfig } | undefined;
  const config = extra?.googleOAuth ?? {};
  return {
    webClientId: config.webClientId || undefined,
    iosClientId: config.iosClientId || undefined,
    androidClientId: config.androidClientId || undefined,
  };
}

export function hasGoogleOAuthConfig(config: GoogleOAuthConfig): boolean {
  if (Platform.OS === 'web') return Boolean(config.webClientId);
  if (Platform.OS === 'ios') return Boolean(config.iosClientId);
  return Boolean(config.androidClientId);
}

export function getMicrosoftOAuthConfig(): MicrosoftOAuthConfig {
  const extra = Constants.expoConfig?.extra as
    | { microsoftOAuth?: MicrosoftOAuthConfig }
    | undefined;
  return { clientId: extra?.microsoftOAuth?.clientId || undefined };
}

export function getGarminOAuthConfig(): GarminOAuthConfig {
  const extra = Constants.expoConfig?.extra as { garminOAuth?: GarminOAuthConfig } | undefined;
  const config = extra?.garminOAuth ?? {};
  return {
    clientId: config.clientId || undefined,
    authorizationEndpoint: config.authorizationEndpoint || undefined,
    tokenEndpoint: config.tokenEndpoint || undefined,
    activityEndpoint: config.activityEndpoint || undefined,
    dailyEndpoint: config.dailyEndpoint || undefined,
    scopes: config.scopes?.length ? config.scopes : DEFAULT_GARMIN_SCOPES,
  };
}
