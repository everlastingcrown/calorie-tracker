const { describe, expect, it } = require('@jest/globals');

const { updateBuildGradle } = require('../withAndroidReleaseSigning');

const generatedBuildGradle = `android {
    defaultConfig {
        versionCode 1
        versionName "1.0.0"
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
        }
    }
}`;

describe('withAndroidReleaseSigning', () => {
  it('uses CI-provided signing credentials and version code for release builds', () => {
    const result = updateBuildGradle(generatedBuildGradle);

    expect(result).toContain(
      "versionCode Integer.parseInt(System.getenv('ANDROID_VERSION_CODE') ?: '1')"
    );
    expect(result).toContain('versionName System.getenv(\'ANDROID_VERSION_NAME\') ?: "1.0.0"');
    expect(result).toContain("def uploadStoreFile = System.getenv('ANDROID_UPLOAD_KEYSTORE')");
    expect(result).toContain(
      "signingConfig System.getenv('ANDROID_UPLOAD_KEYSTORE') ? signingConfigs.release : signingConfigs.debug"
    );
    expect(result).toContain('signingConfig signingConfigs.debug');
  });

  it('is idempotent', () => {
    const once = updateBuildGradle(generatedBuildGradle);

    expect(updateBuildGradle(once)).toBe(once);
  });

  it('fails when the generated Gradle structure changes', () => {
    expect(() => updateBuildGradle('android {}')).toThrow(
      'Could not find the generated Android debug signing config'
    );
  });
});
