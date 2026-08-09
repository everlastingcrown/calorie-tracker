const { describe, expect, it } = require('@jest/globals');

const { resolveAndroidReleaseTag } = require('../resolveAndroidReleaseTag');

describe('resolveAndroidReleaseTag', () => {
  it('maps a release tag to the stable, channel-independent version code', () => {
    expect(resolveAndroidReleaseTag('android-v1.2.3')).toEqual({
      version: '1.2.3',
      versionCode: 10020031,
    });
  });

  it('accepts the largest version that fits the Android signed integer limit', () => {
    expect(resolveAndroidReleaseTag('android-v214.748.364').versionCode).toBe(2147483641);
  });

  it.each([
    'v1.2.3',
    'android-v1.2.3.4',
    'android-alpha-v1.2.3',
    'android-beta-v1.2.3',
    'android-production-v1.2.3',
    'android-v01.2.3',
    'android-v1.2',
    'android-v1.2.3-rc.1',
    'android-v1.2.3+build.1',
    'android-v214.748.365',
    'android-v215.0.0',
    'android-v1.1000.0',
    'android-v1.0.1000',
  ])('rejects unsupported tag %s', (tag) => {
    expect(() => resolveAndroidReleaseTag(tag)).toThrow();
  });
});
