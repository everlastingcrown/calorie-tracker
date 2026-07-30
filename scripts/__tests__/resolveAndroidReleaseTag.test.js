const { describe, expect, it } = require('@jest/globals');

const { resolveAndroidReleaseTag } = require('../resolveAndroidReleaseTag');

describe('resolveAndroidReleaseTag', () => {
  it('maps a beta tag to the Play beta track and a stable version code', () => {
    expect(resolveAndroidReleaseTag('android-beta-v1.2.3')).toEqual({
      channel: 'beta',
      playTrack: 'beta',
      version: '1.2.3',
      versionCode: 10020031,
    });
  });

  it('reserves a higher version code for a future production release', () => {
    const beta = resolveAndroidReleaseTag('android-beta-v1.2.3');
    const production = resolveAndroidReleaseTag('android-production-v1.2.3');

    expect(production.playTrack).toBe('production');
    expect(production.versionCode).toBe(beta.versionCode + 1);
  });

  it.each([
    'v1.2.3',
    'android-alpha-v1.2.3',
    'android-beta-v01.2.3',
    'android-beta-v1.2',
    'android-beta-v1.2.3-rc.1',
    'android-beta-v1.2.3+build.1',
    'android-beta-v211.0.0',
    'android-beta-v1.1000.0',
  ])('rejects unsupported tag %s', (tag) => {
    expect(() => resolveAndroidReleaseTag(tag)).toThrow();
  });
});
