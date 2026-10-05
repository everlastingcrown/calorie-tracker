import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

export interface GoogleNativeAuthConfig {
  webClientId?: string;
  iosClientId?: string;
}

export interface GoogleNativeAuthToken {
  accessToken: string;
}

function configureGoogleSignin(config: GoogleNativeAuthConfig, scopes: string[]): void {
  GoogleSignin.configure({
    scopes,
    webClientId: config.webClientId,
    iosClientId: config.iosClientId,
  });
}

function assertNativeGoogleSignInAvailable(
  config: GoogleNativeAuthConfig,
  platform: typeof Platform.OS
): void {
  if (platform === 'web') {
    throw new Error('Native Google sign-in is not available on web.');
  }

  if (platform === 'ios' && !config.iosClientId) {
    throw new Error('Google sign-in needs an iOS OAuth client ID.');
  }
}

async function startGoogleSignIn(scopes: string[]): Promise<GoogleNativeAuthToken | null> {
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

export async function signInWithGoogleNative(
  config: GoogleNativeAuthConfig,
  scopes: string[],
  platform: typeof Platform.OS = Platform.OS
): Promise<GoogleNativeAuthToken | null> {
  assertNativeGoogleSignInAvailable(config, platform);

  configureGoogleSignin(config, scopes);

  if (platform === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }

  return startGoogleSignIn(scopes);
}

/** Clears a revoked native credential before starting a fresh interactive consent flow. */
export async function reauthorizeWithGoogleNative(
  config: GoogleNativeAuthConfig,
  scopes: string[],
  cachedAccessToken?: string,
  platform: typeof Platform.OS = Platform.OS
): Promise<GoogleNativeAuthToken | null> {
  assertNativeGoogleSignInAvailable(config, platform);
  configureGoogleSignin(config, scopes);

  if (platform === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    if (cachedAccessToken) {
      try {
        await GoogleSignin.clearCachedAccessToken(cachedAccessToken);
      } catch {
        // A revoked token may no longer be clearable. Signing out below still resets the
        // selected account and prevents the stale credential from blocking fresh consent.
      }
    }
  }

  // Forget the SDK's selected account so signIn cannot silently reuse the revoked grant.
  await GoogleSignin.signOut();
  return startGoogleSignIn(scopes);
}

export async function getExistingGoogleNativeAccessToken(
  config: GoogleNativeAuthConfig,
  scopes: string[],
  platform: typeof Platform.OS = Platform.OS,
  cachedAccessToken?: string
): Promise<GoogleNativeAuthToken | null> {
  if (platform === 'web') return null;

  configureGoogleSignin(config, scopes);
  if (platform === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: false });
  }

  // Restore the selected account after a process restart without interactive sign-in.
  try {
    const response = await GoogleSignin.signInSilently();
    if (response.type === 'noSavedCredentialFound') return null;
  } catch (error) {
    // Android getTokens() reads the last signed-in account directly. A transient
    // silent-sign-in failure must not block renewal if that account still has our
    // scopes. Missing credentials/consent remain on the explicit reconnect path.
    const account = platform === 'android' ? GoogleSignin.getCurrentUser() : null;
    if (!account || !scopes.every((scope) => account.scopes.includes(scope))) throw error;
  }

  // Android's getTokens() may return a cached access token even after Drive rejects it.
  // Evict our previous token before requesting a fresh one from Google Play Services;
  // this preserves the account/grant and does not require signing out or new consent.
  if (platform === 'android' && cachedAccessToken) {
    await GoogleSignin.clearCachedAccessToken(cachedAccessToken);
  }
  const tokens = await GoogleSignin.getTokens();
  return tokens.accessToken ? { accessToken: tokens.accessToken } : null;
}

export async function signOutGoogleNative(
  config: GoogleNativeAuthConfig,
  scopes: string[],
  platform: typeof Platform.OS = Platform.OS
): Promise<void> {
  if (platform === 'web') return;

  // Native module state does not survive every app lifecycle transition. Configure the
  // client on the disconnect path too so a cold-start sign-out can forget the account.
  configureGoogleSignin(config, scopes);
  await GoogleSignin.signOut();
}
