const { withAppBuildGradle } = require('@expo/config-plugins');

const DEBUG_SIGNING_CONFIG = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }`;

const RELEASE_SIGNING_CONFIG = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            def uploadStoreFile = System.getenv('ANDROID_UPLOAD_KEYSTORE')
            if (uploadStoreFile) {
                storeFile file(uploadStoreFile)
                storePassword System.getenv('ANDROID_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('ANDROID_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_UPLOAD_KEY_PASSWORD')
            }
        }
    }`;

function updateBuildGradle(contents) {
  if (!contents.includes('ANDROID_UPLOAD_KEYSTORE')) {
    if (!contents.includes(DEBUG_SIGNING_CONFIG)) {
      throw new Error('Could not find the generated Android debug signing config');
    }
    contents = contents.replace(DEBUG_SIGNING_CONFIG, RELEASE_SIGNING_CONFIG);
  }

  contents = contents.replace(
    'versionCode 1',
    "versionCode Integer.parseInt(System.getenv('ANDROID_VERSION_CODE') ?: '1')"
  );

  if (!contents.includes("versionName System.getenv('ANDROID_VERSION_NAME')")) {
    const versionNamePattern = /versionName "[^"]+"/;

    if (!versionNamePattern.test(contents)) {
      throw new Error('Could not find the generated Android version name');
    }

    contents = contents.replace(versionNamePattern, (versionName) => {
      const fallbackVersionName = versionName.slice('versionName '.length);
      return `versionName System.getenv('ANDROID_VERSION_NAME') ?: ${fallbackVersionName}`;
    });
  }

  const releaseSigningMarker = `        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug`;
  const releaseSigningReplacement = `        release {
            // Use the Play upload key in CI and retain Expo's debug-key fallback locally.
            signingConfig System.getenv('ANDROID_UPLOAD_KEYSTORE') ? signingConfigs.release : signingConfigs.debug`;

  if (contents.includes(releaseSigningMarker)) {
    contents = contents.replace(releaseSigningMarker, releaseSigningReplacement);
  } else if (!contents.includes(releaseSigningReplacement)) {
    throw new Error('Could not find the generated Android release build type');
  }

  return contents;
}

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (gradleConfig) => {
    gradleConfig.modResults.contents = updateBuildGradle(gradleConfig.modResults.contents);
    return gradleConfig;
  });
};

module.exports.updateBuildGradle = updateBuildGradle;
