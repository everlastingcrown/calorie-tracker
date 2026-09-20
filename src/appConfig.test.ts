import appConfig from '../app.json';
import {
  GOOGLE_AUTH_NATIVE_REDIRECT_URI,
  GOOGLE_AUTH_REDIRECT_SCHEME,
  ONEDRIVE_AUTH_REDIRECT_PATH,
} from './components/settings/settingsOptions';

describe('Expo native build config', () => {
  it('uses the Android application ID configured for releases', () => {
    expect(appConfig.expo.android.package).toBe('com.github.everlastingcrown.calorietracker');
  });

  it('uses the application ID for iOS and OAuth redirects', () => {
    expect(appConfig.expo.ios.bundleIdentifier).toBe('com.github.everlastingcrown.calorietracker');
    expect(appConfig.expo.scheme).toBe('com.github.everlastingcrown.calorietracker');
    expect(GOOGLE_AUTH_REDIRECT_SCHEME).toBe(appConfig.expo.scheme);
    expect(GOOGLE_AUTH_NATIVE_REDIRECT_URI).toBe(
      'com.github.everlastingcrown.calorietracker:/oauthredirect'
    );
    expect(`${GOOGLE_AUTH_REDIRECT_SCHEME}:/${ONEDRIVE_AUTH_REDIRECT_PATH}`).toBe(
      'com.github.everlastingcrown.calorietracker:/onedrive-oauth'
    );
  });

  it('uses the Expo Health Connect plugin so permission requests have an activity handler', () => {
    expect(appConfig.expo.plugins).toContain('expo-health-connect');
    expect(appConfig.expo.plugins).not.toContain('react-native-health-connect');
  });

  it('configures HealthKit purpose strings and entitlement generation', () => {
    expect(appConfig.expo.plugins).toContainEqual([
      '@kingstinct/react-native-healthkit',
      {
        NSHealthShareUsageDescription:
          'Calorie Tracker reads active and basal energy from Apple Health to import your daily calorie burn.',
        NSHealthUpdateUsageDescription:
          'Calorie Tracker uses HealthKit to import your calorie burn and does not add or change data in Apple Health.',
        background: false,
      },
    ]);
  });

  it('declares that the iOS app uses no non-exempt encryption', () => {
    expect(appConfig.expo.ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });

  it('configures barcode camera and photo access without adding microphone permission', () => {
    expect(appConfig.expo.plugins).toContainEqual([
      'expo-camera',
      {
        cameraPermission: 'Calorie Tracker uses the camera to scan product barcodes.',
        microphonePermission: false,
        recordAudioAndroid: false,
        barcodeScannerEnabled: true,
      },
    ]);
    expect(appConfig.expo.plugins).toContainEqual([
      'expo-image-picker',
      {
        photosPermission: 'Calorie Tracker uses the photo you choose to scan its barcode.',
        cameraPermission: 'Calorie Tracker uses the camera to scan product barcodes.',
        microphonePermission: false,
      },
    ]);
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

  it('uses a Health Connect-compatible SDK and R8 for release builds', () => {
    expect(appConfig.expo.plugins).toContainEqual([
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
        ios: {
          extraPods: [
            {
              name: 'GoogleUtilities',
              modular_headers: true,
            },
            {
              name: 'RecaptchaInterop',
              modular_headers: true,
            },
            {
              name: 'ExpoCameraBarcodeScanning',
              path: '../node_modules/expo-camera/ios',
            },
            {
              name: 'ZXingObjC',
              modular_headers: true,
            },
          ],
        },
      },
    ]);
  });
});
