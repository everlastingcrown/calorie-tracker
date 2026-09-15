const config = require('../../react-native.config');
const { describe, expect, it } = require('@jest/globals');

describe('React Native autolinking', () => {
  it('keeps the Android-only Google Sign-In SDK out of iOS candidates', () => {
    expect(config.dependencies['@react-native-google-signin/google-signin']).toEqual({
      platforms: { ios: null },
    });
  });
});
