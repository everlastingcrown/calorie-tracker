/**
 * iOS intentionally excludes @react-native-google-signin/google-signin from the
 * native binary. Keeping this platform-specific module free of imports from that
 * package prevents Metro from evaluating its missing RNGoogleSignin TurboModule.
 */

export interface GoogleNativeAuthConfig {
  webClientId?: string;
  iosClientId?: string;
}

export interface GoogleNativeAuthToken {
  accessToken: string;
}

const IOS_UNAVAILABLE_MESSAGE = 'Google sign-in is not available on iOS.';

export async function signInWithGoogleNative(
  _config: GoogleNativeAuthConfig,
  _scopes: string[]
): Promise<GoogleNativeAuthToken | null> {
  throw new Error(IOS_UNAVAILABLE_MESSAGE);
}

export async function reauthorizeWithGoogleNative(
  _config: GoogleNativeAuthConfig,
  _scopes: string[],
  _cachedAccessToken?: string
): Promise<GoogleNativeAuthToken | null> {
  throw new Error(IOS_UNAVAILABLE_MESSAGE);
}

export async function getExistingGoogleNativeAccessToken(
  _config: GoogleNativeAuthConfig,
  _scopes: string[]
): Promise<GoogleNativeAuthToken | null> {
  return null;
}

export async function signOutGoogleNative(
  _config: GoogleNativeAuthConfig,
  _scopes: string[]
): Promise<void> {}
