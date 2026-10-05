import type * as GoogleSigninModule from '@react-native-google-signin/google-signin';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
    addScopes: jest.fn(),
    getTokens: jest.fn(),
    signInSilently: jest.fn(),
    getCurrentUser: jest.fn(),
    clearCachedAccessToken: jest.fn(),
    signOut: jest.fn(),
  },
}));

const { GoogleSignin } = require('@react-native-google-signin/google-signin') as {
  GoogleSignin: typeof GoogleSigninModule.GoogleSignin;
};
const {
  getExistingGoogleNativeAccessToken,
  reauthorizeWithGoogleNative,
  signInWithGoogleNative,
  signOutGoogleNative,
} = require('../GoogleNativeAuthService.ts') as typeof import('../GoogleNativeAuthService.ts');
const mockedGoogleSignin = GoogleSignin as jest.Mocked<typeof GoogleSignin>;

describe('GoogleNativeAuthService', () => {
  beforeEach(() => {
    jest.resetAllMocks();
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
    mockedGoogleSignin.signInSilently.mockResolvedValue({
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

  it('silently restores the native session and refreshes its access token', async () => {
    mockedGoogleSignin.getTokens.mockResolvedValue({
      idToken: 'id-token',
      accessToken: 'refreshed-access-token',
    });

    await expect(
      getExistingGoogleNativeAccessToken(
        { webClientId: 'web-client.apps.googleusercontent.com' },
        ['https://www.googleapis.com/auth/drive.appdata'],
        'android'
      )
    ).resolves.toEqual({ accessToken: 'refreshed-access-token' });

    expect(mockedGoogleSignin.signInSilently).toHaveBeenCalledTimes(1);
    expect(mockedGoogleSignin.getTokens).toHaveBeenCalledTimes(1);
    expect(mockedGoogleSignin.signInSilently.mock.invocationCallOrder[0]).toBeLessThan(
      mockedGoogleSignin.getTokens.mock.invocationCallOrder[0]
    );
  });

  it('evicts the previous Android token before obtaining fresh credentials', async () => {
    await expect(
      getExistingGoogleNativeAccessToken({}, ['scope'], 'android', 'day-one-token')
    ).resolves.toEqual({ accessToken: 'access-token' });

    expect(mockedGoogleSignin.hasPlayServices).toHaveBeenCalledWith({
      showPlayServicesUpdateDialog: false,
    });
    expect(mockedGoogleSignin.clearCachedAccessToken).toHaveBeenCalledWith('day-one-token');
    expect(mockedGoogleSignin.signInSilently.mock.invocationCallOrder[0]).toBeLessThan(
      mockedGoogleSignin.clearCachedAccessToken.mock.invocationCallOrder[0]
    );
    expect(mockedGoogleSignin.clearCachedAccessToken.mock.invocationCallOrder[0]).toBeLessThan(
      mockedGoogleSignin.getTokens.mock.invocationCallOrder[0]
    );
    expect(mockedGoogleSignin.signIn).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.signOut).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.addScopes).not.toHaveBeenCalled();
  });

  it('replaces an Android token that the SDK would otherwise keep returning across days', async () => {
    let sdkCachedToken = 'day-one-token';
    mockedGoogleSignin.getTokens.mockImplementation(async () => ({
      idToken: 'id-token',
      accessToken: sdkCachedToken,
    }));
    mockedGoogleSignin.clearCachedAccessToken.mockImplementation(async (oldToken) => {
      expect(oldToken).toBe(sdkCachedToken);
      sdkCachedToken = `fresh-${oldToken}`;
      return null;
    });

    let storedToken = 'day-one-token';
    for (let attempt = 0; attempt < 3; attempt++) {
      const refreshed = await getExistingGoogleNativeAccessToken(
        {},
        ['scope'],
        'android',
        storedToken
      );
      expect(refreshed?.accessToken).not.toBe(storedToken);
      storedToken = refreshed!.accessToken;
    }
    expect(mockedGoogleSignin.clearCachedAccessToken).toHaveBeenCalledTimes(3);
    expect(mockedGoogleSignin.signIn).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.signOut).not.toHaveBeenCalled();
  });

  it('propagates silent restore errors without starting interactive sign-in', async () => {
    mockedGoogleSignin.signInSilently.mockRejectedValue(new Error('Network unavailable'));
    await expect(
      getExistingGoogleNativeAccessToken({}, ['scope'], 'android', 'cached-token')
    ).rejects.toThrow('Network unavailable');
    expect(mockedGoogleSignin.clearCachedAccessToken).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.getTokens).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.signIn).not.toHaveBeenCalled();
  });

  it('renews from the saved Android account when silent restore fails transiently', async () => {
    mockedGoogleSignin.signInSilently.mockRejectedValue(new Error('Network unavailable'));
    mockedGoogleSignin.getCurrentUser.mockReturnValue({
      user: {
        id: 'user-1',
        email: 'test@example.com',
        name: 'Test User',
        photo: null,
        familyName: null,
        givenName: null,
      },
      idToken: null,
      serverAuthCode: null,
      scopes: ['scope'],
    });

    await expect(
      getExistingGoogleNativeAccessToken({}, ['scope'], 'android', 'cached-token')
    ).resolves.toEqual({ accessToken: 'access-token' });
    expect(mockedGoogleSignin.clearCachedAccessToken).toHaveBeenCalledWith('cached-token');
    expect(mockedGoogleSignin.signIn).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.signOut).not.toHaveBeenCalled();
  });

  it('does not bypass missing scope consent after silent restore fails', async () => {
    mockedGoogleSignin.signInSilently.mockRejectedValue(new Error('Consent required'));
    mockedGoogleSignin.getCurrentUser.mockReturnValue({
      user: {
        id: 'user-1',
        email: 'test@example.com',
        name: 'Test User',
        photo: null,
        familyName: null,
        givenName: null,
      },
      idToken: null,
      serverAuthCode: null,
      scopes: [],
    });

    await expect(
      getExistingGoogleNativeAccessToken({}, ['scope'], 'android', 'cached-token')
    ).rejects.toThrow('Consent required');
    expect(mockedGoogleSignin.getTokens).not.toHaveBeenCalled();
  });

  it('propagates a revoked grant after evicting the old token', async () => {
    mockedGoogleSignin.getTokens.mockRejectedValue(new Error('Access revoked'));
    await expect(
      getExistingGoogleNativeAccessToken({}, ['scope'], 'android', 'revoked-token')
    ).rejects.toThrow('Access revoked');
    expect(mockedGoogleSignin.clearCachedAccessToken).toHaveBeenCalledWith('revoked-token');
    expect(mockedGoogleSignin.signIn).not.toHaveBeenCalled();
  });

  it('keeps iOS token retrieval unchanged', async () => {
    await expect(
      getExistingGoogleNativeAccessToken({}, ['scope'], 'ios', 'cached-token')
    ).resolves.toEqual({ accessToken: 'access-token' });
    expect(mockedGoogleSignin.clearCachedAccessToken).not.toHaveBeenCalled();
    expect(mockedGoogleSignin.hasPlayServices).not.toHaveBeenCalled();
  });

  it('does not use native credential refresh on web', async () => {
    await expect(
      getExistingGoogleNativeAccessToken({}, ['scope'], 'web', 'cached-token')
    ).resolves.toBeNull();
    expect(mockedGoogleSignin.configure).not.toHaveBeenCalled();
  });

  it('does not prompt when no previous native credential exists', async () => {
    mockedGoogleSignin.signInSilently.mockResolvedValue({
      type: 'noSavedCredentialFound',
      data: null,
    });

    await expect(
      getExistingGoogleNativeAccessToken(
        { webClientId: 'web-client.apps.googleusercontent.com' },
        ['https://www.googleapis.com/auth/drive.appdata'],
        'android'
      )
    ).resolves.toBeNull();

    expect(mockedGoogleSignin.getTokens).not.toHaveBeenCalled();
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
