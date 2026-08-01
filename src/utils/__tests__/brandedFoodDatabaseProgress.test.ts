import {
  formatInstallProgressLabel,
  progressPercent,
  showInstallActivityIndicator,
} from '../brandedFoodDatabaseProgress';

describe('branded food database progress', () => {
  describe('progressPercent', () => {
    it('prefers item progress and rounds the result', () => {
      expect(
        progressPercent({
          stage: 'extracting',
          completedItems: 2,
          totalItems: 3,
          receivedBytes: 10,
          totalBytes: 100,
        })
      ).toBe(67);
    });

    it('falls back to byte progress', () => {
      expect(progressPercent({ stage: 'downloading', receivedBytes: 25, totalBytes: 100 })).toBe(
        25
      );
    });

    it('clamps progress to the zero-to-100 range', () => {
      expect(progressPercent({ stage: 'extracting', completedItems: 12, totalItems: 10 })).toBe(
        100
      );
      expect(progressPercent({ stage: 'downloading', receivedBytes: -1, totalBytes: 10 })).toBe(0);
    });

    it('returns null without a positive total', () => {
      expect(progressPercent(null)).toBeNull();
      expect(
        progressPercent({ stage: 'downloading', receivedBytes: 10, totalBytes: 0 })
      ).toBeNull();
    });
  });

  describe('formatInstallProgressLabel', () => {
    it.each([
      [{ stage: 'manifest' as const }, 'Preparing download...'],
      [{ stage: 'processing' as const }, 'Processing downloaded file...'],
      [{ stage: 'validating' as const }, 'Verifying checksum...'],
      [{ stage: 'installing' as const }, 'Installing foods...'],
      [{ stage: 'complete' as const }, 'Complete'],
      [{ stage: 'downloading' as const, receivedBytes: 1, totalBytes: 4 }, 'Downloading... 25%'],
      [null, 'Downloading...'],
    ])('formats %j as %s', (progress, expected) => {
      expect(formatInstallProgressLabel(progress)).toBe(expected);
    });

    it('formats extraction counts and caps completed items', () => {
      expect(
        formatInstallProgressLabel({
          stage: 'extracting',
          completedItems: 1_200,
          totalItems: 1_000,
        })
      ).toBe('Extracting 1,000 of 1,000 foods (100%)');
    });

    it('keeps large download labels moving when the rounded percent is unchanged', () => {
      expect(
        formatInstallProgressLabel({
          stage: 'downloading',
          receivedBytes: 2.4 * 1024 * 1024,
          totalBytes: 200 * 1024 * 1024,
        })
      ).toBe('Downloading... 1% (2.4 MB of 200 MB)');
    });
  });

  describe('showInstallActivityIndicator', () => {
    it('keeps activity visible throughout every active install stage', () => {
      expect(showInstallActivityIndicator(null)).toBe(true);
      expect(
        showInstallActivityIndicator({ stage: 'downloading', receivedBytes: 0, totalBytes: 100 })
      ).toBe(true);
      expect(showInstallActivityIndicator({ stage: 'validating' })).toBe(true);
      expect(showInstallActivityIndicator({ stage: 'processing' })).toBe(true);
      expect(
        showInstallActivityIndicator({ stage: 'extracting', completedItems: 1, totalItems: 10 })
      ).toBe(true);
      expect(showInstallActivityIndicator({ stage: 'installing' })).toBe(true);
    });

    it('hides the activity indicator only after the install completes', () => {
      expect(showInstallActivityIndicator({ stage: 'complete' })).toBe(false);
    });
  });
});
