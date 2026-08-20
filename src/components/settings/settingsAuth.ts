import { Platform } from 'react-native';
import Constants from 'expo-constants';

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
