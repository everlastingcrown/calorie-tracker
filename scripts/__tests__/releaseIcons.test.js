const fs = require('node:fs');
const crypto = require('node:crypto');
const sharp = require('sharp');
const { describe, expect, it } = require('@jest/globals');
const { expo } = require('../../app.json');

const androidIcon = 'docs/play-store-listing/app-icon-512.png';
const iosIcon = 'docs/app-store-listing/app-icon-1024.png';

describe('release icon assets', () => {
  it('routes iOS to the 1024px asset and preserves Android and web paths', () => {
    expect(expo.ios.icon).toBe(`./${iosIcon}`);
    expect(expo.icon).toBe(`./${androidIcon}`);
    expect(expo.android.adaptiveIcon.foregroundImage).toBe(`./${androidIcon}`);
    expect(expo.web.favicon).toBe(`./${androidIcon}`);
  });

  it('ships opaque square PNGs and keeps the original Android bytes', async () => {
    for (const [file, size] of [
      [iosIcon, 1024],
      [androidIcon, 512],
    ]) {
      const metadata = await sharp(file).metadata();
      expect(metadata).toMatchObject({
        format: 'png',
        width: size,
        height: size,
        channels: 3,
        hasAlpha: false,
      });
    }
    expect(crypto.createHash('sha256').update(fs.readFileSync(androidIcon)).digest('hex')).toBe(
      '67c4f52f13f58ce04fcf22a2e77d76c727e3438e18340553e9108e83b56add8e'
    );
  });

  it('preserves the artwork and framing at the Android comparison size', async () => {
    const original = await sharp(androidIcon).raw().toBuffer();
    const comparison = await sharp(iosIcon).resize(512, 512).raw().toBuffer();
    expect(comparison.length).toBe(original.length);
    let error = 0;
    for (let i = 0; i < original.length; i++) {
      error += Math.abs(original[i] - comparison[i]);
    }
    // Allow resampling noise below one 8-bit channel level on average.
    expect(error / original.length).toBeLessThan(1);
  });

  it('invalidates both iOS archive caches when icon artwork changes', () => {
    const workflow = fs.readFileSync('.github/workflows/release-ios.yml', 'utf8');
    const archiveKeys = workflow.match(/ios-(?:dry|signed)-archive-v4-[\s\S]*?\) }}/g);
    expect(archiveKeys).toHaveLength(2);
    for (const key of archiveKeys) {
      expect(key).toContain(`'source/${iosIcon}'`);
      expect(key).toContain(`'source/${androidIcon}'`);
    }
  });
});
