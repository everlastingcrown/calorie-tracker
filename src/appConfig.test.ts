import appConfig from '../app.json';

describe('Expo Android build config', () => {
  it('keeps the Android app scheme aligned with the package name', () => {
    expect(appConfig.expo.scheme).toBe('com.calorietracker.app');
  });

  it('uses the Expo Health Connect plugin so permission requests have an activity handler', () => {
    expect(appConfig.expo.plugins).toContain('expo-health-connect');
    expect(appConfig.expo.plugins).not.toContain('react-native-health-connect');
  });

  it('keeps minSdkVersion compatible with Android Health Connect', () => {
    expect(appConfig.expo.plugins).toContainEqual([
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
        },
      },
    ]);
  });
});
