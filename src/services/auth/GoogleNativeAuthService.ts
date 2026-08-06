import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

export interface GoogleNativeAuthConfig {
  webClientId?: string;
  iosClientId?: string;
}

export interface GoogleNativeAuthToken {
  accessToken: string;
}

export async function signInWithGoogleNative(
  config: GoogleNativeAuthConfig,
  scopes: string[],
  platform: typeof Platform.OS = Platform.OS
): Promise<GoogleNativeAuthToken | null> {
  if (platform === 'web') {
    throw new Error('Native Google sign-in is not available on web.');
  }

  if (platform === 'ios' && !config.iosClientId) {
    throw new Error('Google sign-in needs an iOS OAuth client ID.');
  }

  GoogleSignin.configure({
    scopes,
    webClientId: config.webClientId,
    iosClientId: config.iosClientId,
  });

  if (platform === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }

  const response = await GoogleSignin.signIn();
  if (response.type === 'cancelled') {
    return null;
  }

  const scopedResponse = await GoogleSignin.addScopes({ scopes });
  if (scopedResponse?.type === 'cancelled') {
    return null;
  }

  const tokens = await GoogleSignin.getTokens();
  if (!tokens.accessToken) {
    throw new Error('No access token was returned.');
  }

  return { accessToken: tokens.accessToken };
}

export async function getExistingGoogleNativeAccessToken(
  config: GoogleNativeAuthConfig,
  scopes: string[],
  platform: typeof Platform.OS = Platform.OS
): Promise<GoogleNativeAuthToken | null> {
  if (platform === 'web') return null;

  GoogleSignin.configure({
    scopes,
    webClientId: config.webClientId,
    iosClientId: config.iosClientId,
  });

  const currentUser = GoogleSignin.getCurrentUser();
  if (!currentUser) return null;

  const tokens = await GoogleSignin.getTokens();
  return tokens.accessToken ? { accessToken: tokens.accessToken } : null;
}

export async function signOutGoogleNative(
  platform: typeof Platform.OS = Platform.OS
): Promise<void> {
  if (platform === 'web') return;
  await GoogleSignin.signOut();
}
