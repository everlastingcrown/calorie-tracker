import type * as GoogleSigninModule from '@react-native-google-signin/google-signin';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
    addScopes: jest.fn(),
    getTokens: jest.fn(),
    clearCachedAccessToken: jest.fn(),
    signOut: jest.fn(),
  },
}));

jest.mock('@/services/sync/GoogleDriveE2EConfig', () => ({
  getGoogleDriveE2EConfig: jest.fn(),
}));

const { GoogleSignin } = require('@react-native-google-signin/google-signin') as {
  GoogleSignin: typeof GoogleSigninModule.GoogleSignin;
};
const { getGoogleDriveE2EConfig } = require('@/services/sync/GoogleDriveE2EConfig') as {
  getGoogleDriveE2EConfig: jest.Mock;
};
const { reauthorizeWithGoogleNative, signInWithGoogleNative, signOutGoogleNative } =
  require('../GoogleNativeAuthService') as typeof import('../GoogleNativeAuthService');
const mockedGoogleSignin = GoogleSignin as jest.Mocked<typeof GoogleSignin>;

describe('GoogleNativeAuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getGoogleDriveE2EConfig.mockReturnValue(null);
    mockedGoogleSignin.hasPlayServices.mockResolvedValue(true);
    mockedGoogleSignin.signIn.mockResolvedValue({
      type: 'success',
      data: {
        user: {
          id: 'user-1',
          name: 'Test User',
          email: 'test@example.com',
          photo: null,
          familyName: null,
          givenName: null,
        },
        scopes: [],
        idToken: null,
        serverAuthCode: null,
      },
    });
    mockedGoogleSignin.addScopes.mockResolvedValue(null);
    mockedGoogleSignin.getTokens.mockResolvedValue({
      idToken: 'id-token',
      accessToken: 'access-token',
    });
  });

  it('uses native Android Google sign-in and returns an access token', async () => {
    await expect(
      signInWithGoogleNative(
        { webClientId: 'web-client.apps.googleusercontent.com' },
        ['https://www.googleapis.com/auth/drive.appdata'],
        'android'
      )
    ).resolves.toEqual({ accessToken: 'access-token' });

    expect(mockedGoogleSignin.configure).toHaveBeenCalledWith({
      scopes: ['https://www.googleapis.com/auth/drive.appdata'],
      webClientId: 'web-client.apps.googleusercontent.com',
      iosClientId: undefined,
    });
    expect(mockedGoogleSignin.hasPlayServices).toHaveBeenCalledWith({
      showPlayServicesUpdateDialog: true,
    });
    expect(mockedGoogleSignin.signIn).toHaveBeenCalled();
    expect(mockedGoogleSignin.addScopes).toHaveBeenCalledWith({
      scopes: ['https://www.googleapis.com/auth/drive.appdata'],
    });
    expect(mockedGoogleSignin.getTokens).toHaveBeenCalled();
  });

  it('uses the loopback grant without invoking Google Play Services in Android E2E builds', async () => {
    getGoogleDriveE2EConfig.mockReturnValue({
      accessToken: 'maestro-loopback-token',
      apiUrl: 'http://10.0.2.2:8787/drive/v3',
      uploadUrl: 'http://10.0.2.2:8787/upload/drive/v3',
    });

    await expect(signInWithGoogleNative({}, ['scope'], 'android')).resolves.toEqual({
      accessToken: 'maestro-loopback-token',
    });

    expect(mockedGoogleSignin.configure).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.hasPlayServices).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.signIn).not.toHaveBeenCalled();
  });

  it('returns null when the user cancels sign-in', async () => {
    mockedGoogleSignin.signIn.mockResolvedValue({ type: 'cancelled', data: null });

    await expect(signInWithGoogleNative({}, ['scope'], 'android')).resolves.toBeNull();
    expect(mockedGoogleSignin.getTokens).not.toHaveBeenCalled();
  });

  it('clears an invalid cached Android credential before fresh interactive sign-in', async () => {
    mockedGoogleSignin.clearCachedAccessToken.mockResolvedValue(null);
    mockedGoogleSignin.signOut.mockResolvedValue(null);

    await expect(
      reauthorizeWithGoogleNative(
        { webClientId: 'web-client.apps.googleusercontent.com' },
        ['https://www.googleapis.com/auth/drive.appdata'],
        'revoked-access-token',
        'android'
      )
    ).resolves.toEqual({ accessToken: 'access-token' });

    expect(mockedGoogleSignin.clearCachedAccessToken).toHaveBeenCalledWith('revoked-access-token');
    expect(mockedGoogleSignin.signOut).toHaveBeenCalledTimes(1);
    expect(mockedGoogleSignin.signIn).toHaveBeenCalledTimes(1);
    expect(mockedGoogleSignin.clearCachedAccessToken.mock.invocationCallOrder[0]).toBeLessThan(
      mockedGoogleSignin.signOut.mock.invocationCallOrder[0]
    );
    expect(mockedGoogleSignin.signOut.mock.invocationCallOrder[0]).toBeLessThan(
      mockedGoogleSignin.signIn.mock.invocationCallOrder[0]
    );
  });

  it('leaves the user signed out when fresh consent is cancelled', async () => {
    mockedGoogleSignin.clearCachedAccessToken.mockResolvedValue(null);
    mockedGoogleSignin.signOut.mockResolvedValue(null);
    mockedGoogleSignin.signIn.mockResolvedValue({ type: 'cancelled', data: null });

    await expect(
      reauthorizeWithGoogleNative({}, ['scope'], 'revoked-access-token', 'android')
    ).resolves.toBeNull();

    expect(mockedGoogleSignin.getTokens).not.toHaveBeenCalled();
  });

  it('continues fresh consent when the revoked token cannot be evicted', async () => {
    mockedGoogleSignin.clearCachedAccessToken.mockRejectedValue(new Error('invalid token'));
    mockedGoogleSignin.signOut.mockResolvedValue(null);

    await expect(
      reauthorizeWithGoogleNative({}, ['scope'], 'revoked-access-token', 'android')
    ).resolves.toEqual({ accessToken: 'access-token' });

    expect(mockedGoogleSignin.signOut).toHaveBeenCalledTimes(1);
    expect(mockedGoogleSignin.signIn).toHaveBeenCalledTimes(1);
  });

  it('keeps the reset credential signed out when the consent network request fails', async () => {
    mockedGoogleSignin.clearCachedAccessToken.mockResolvedValue(null);
    mockedGoogleSignin.signOut.mockResolvedValue(null);
    mockedGoogleSignin.signIn.mockRejectedValue(new TypeError('Network request failed'));

    await expect(
      reauthorizeWithGoogleNative({}, ['scope'], 'revoked-access-token', 'android')
    ).rejects.toThrow('Network request failed');

    expect(mockedGoogleSignin.signOut).toHaveBeenCalledTimes(1);
    expect(mockedGoogleSignin.getTokens).not.toHaveBeenCalled();
  });

  it('rejects iOS native sign-in when no iOS client ID is configured', async () => {
    await expect(signInWithGoogleNative({}, ['scope'], 'ios')).rejects.toThrow(
      'Google sign-in needs an iOS OAuth client ID.'
    );
    expect(mockedGoogleSignin.configure).not.toHaveBeenCalled();
  });

  it('clears the native Google account choice on sign-out', async () => {
    mockedGoogleSignin.signOut.mockImplementation(async () => {
      if (mockedGoogleSignin.configure.mock.calls.length === 0) {
        throw new Error('apiClient is null - call configure() first');
      }
      return null;
    });

    await expect(
      signOutGoogleNative(
        { webClientId: 'web-client.apps.googleusercontent.com' },
        ['https://www.googleapis.com/auth/drive.appdata'],
        'android'
      )
    ).resolves.toBeUndefined();

    expect(mockedGoogleSignin.configure).toHaveBeenCalledWith({
      scopes: ['https://www.googleapis.com/auth/drive.appdata'],
      webClientId: 'web-client.apps.googleusercontent.com',
      iosClientId: undefined,
    });
    expect(mockedGoogleSignin.signOut).toHaveBeenCalledTimes(1);
    expect(mockedGoogleSignin.configure.mock.invocationCallOrder[0]).toBeLessThan(
      mockedGoogleSignin.signOut.mock.invocationCallOrder[0]
    );
  });

  it('does not use native Google sign-out on web', async () => {
    await expect(signOutGoogleNative({}, [], 'web')).resolves.toBeUndefined();

    expect(mockedGoogleSignin.configure).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.signOut).not.toHaveBeenCalled();
  });
});
