import type * as GoogleSigninModule from '@react-native-google-signin/google-signin';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
    addScopes: jest.fn(),
    getTokens: jest.fn(),
    signOut: jest.fn(),
  },
}));

const { GoogleSignin } = require('@react-native-google-signin/google-signin') as {
  GoogleSignin: typeof GoogleSigninModule.GoogleSignin;
};
const { signInWithGoogleNative, signOutGoogleNative } =
  require('../GoogleNativeAuthService') as typeof import('../GoogleNativeAuthService');
const mockedGoogleSignin = GoogleSignin as jest.Mocked<typeof GoogleSignin>;

describe('GoogleNativeAuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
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

  it('returns null when the user cancels sign-in', async () => {
    mockedGoogleSignin.signIn.mockResolvedValue({ type: 'cancelled', data: null });

    await expect(signInWithGoogleNative({}, ['scope'], 'android')).resolves.toBeNull();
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
