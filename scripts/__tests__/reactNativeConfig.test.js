const config = require('../../react-native.config');
const { describe, expect, it } = require('@jest/globals');
const fs = require('node:fs');
const path = require('node:path');

describe('React Native autolinking', () => {
  it('keeps the Android-only Google Sign-In SDK out of iOS candidates', () => {
    expect(config.dependencies['@react-native-google-signin/google-signin']).toEqual({
      platforms: { ios: null },
    });
  });

  it('keeps the iOS auth implementation free of the excluded native package', () => {
    const iosImplementation = fs.readFileSync(
      path.resolve('src/services/auth/GoogleNativeAuthService.ios.ts'),
      'utf8'
    );

    expect(iosImplementation).not.toMatch(
      /from ['"]@react-native-google-signin\/google-signin['"]|require\(['"]@react-native-google-signin\/google-signin['"]\)/
    );
  });
});
