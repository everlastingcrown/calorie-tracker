import appConfig from '../app.json';

describe('Expo Android build config', () => {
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
