import { formatInstallProgressLabel, progressPercent } from '../brandedFoodDatabaseProgress';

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
      [{ stage: 'validating' as const }, 'Validating download...'],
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
  });
});
