import {
  getExistingGoogleNativeAccessToken,
  reauthorizeWithGoogleNative,
  signInWithGoogleNative,
  signOutGoogleNative,
} from '../GoogleNativeAuthService.ios';

describe('GoogleNativeAuthService on iOS', () => {
  it('does not restore or sign out an Android-only native session', async () => {
    await expect(getExistingGoogleNativeAccessToken({}, ['scope'])).resolves.toBeNull();
    await expect(signOutGoogleNative({}, ['scope'])).resolves.toBeUndefined();
  });

  it('rejects interactive native Google sign-in as unavailable', async () => {
    await expect(signInWithGoogleNative({}, ['scope'])).rejects.toThrow(
      'Google sign-in is not available on iOS.'
    );
    await expect(reauthorizeWithGoogleNative({}, ['scope'])).rejects.toThrow(
      'Google sign-in is not available on iOS.'
    );
  });
});
