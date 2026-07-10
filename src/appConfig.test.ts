import appConfig from '../app.json';

describe('Expo Android build config', () => {
  it('keeps the Android app scheme aligned with the package name', () => {
    expect(appConfig.expo.scheme).toBe('com.calorietracker.app');
  });

  it('uses the Expo Health Connect plugin so permission requests have an activity handler', () => {
    expect(appConfig.expo.plugins).toContain('expo-health-connect');
    expect(appConfig.expo.plugins).not.toContain('react-native-health-connect');
  });

  it('declares Health Connect calorie read permissions', () => {
    expect(appConfig.expo.android.permissions).toEqual(
      expect.arrayContaining([
        'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
        'android.permission.health.READ_TOTAL_CALORIES_BURNED',
      ])
    );
  });

  it('does not declare boot completed without a boot receiver', () => {
    expect(appConfig.expo.android.permissions).not.toContain(
      'android.permission.RECEIVE_BOOT_COMPLETED'
    );
  });

  it('uses resize keyboard layout so inputs stay visible without pan jitter', () => {
    expect(appConfig.expo.android.softwareKeyboardLayoutMode).toBe('resize');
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
