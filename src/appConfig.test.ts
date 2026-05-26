import appConfig from '../app.json';

describe('Expo Android build config', () => {
  it('registers the Android OAuth redirect scheme used by Expo Google auth', () => {
    expect(appConfig.expo.scheme).toEqual(
      expect.arrayContaining(['calorie-tracker', 'com.calorietracker.app'])
    );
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
