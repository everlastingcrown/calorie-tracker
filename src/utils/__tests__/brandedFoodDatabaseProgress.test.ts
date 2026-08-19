import {
  formatInstallProgressDetail,
  formatInstallProgressLabel,
  isDownloadComplete,
  progressPercent,
  showInstallActivityIndicator,
} from '../brandedFoodDatabaseProgress';

describe('branded food database progress', () => {
  describe('progressPercent', () => {
    it('maps measurable progress into equal install-stage segments', () => {
      expect(
        progressPercent({
          stage: 'parsing',
          completedItems: 2,
          totalItems: 3,
          receivedBytes: 10,
          totalBytes: 100,
        })
      ).toBe(67);
    });

    it('falls back to byte progress', () => {
      expect(progressPercent({ stage: 'downloading', receivedBytes: 25, totalBytes: 100 })).toBe(4);
    });

    it('clamps progress to the zero-to-100 range', () => {
      expect(progressPercent({ stage: 'parsing', completedItems: 12, totalItems: 10 })).toBe(71);
      expect(progressPercent({ stage: 'downloading', receivedBytes: -1, totalBytes: 10 })).toBe(0);
    });

    it('uses the stage boundary without a positive total', () => {
      expect(progressPercent(null)).toBeNull();
      expect(progressPercent({ stage: 'downloading', receivedBytes: 10, totalBytes: 0 })).toBe(0);
      expect(progressPercent({ stage: 'validating' })).toBe(29);
      expect(progressPercent({ stage: 'finalizing' })).toBe(86);
    });

    it.each([
      ['downloading', 0],
      ['processing', 14],
      ['validating', 29],
      ['decompressing', 43],
      ['parsing', 57],
      ['installing', 71],
      ['optimizing', 86],
      ['complete', 100],
    ] as const)('allocates the %s stage an equal share ending at %i%%', (stage, expected) => {
      expect(progressPercent({ stage })).toBe(expected);
    });

    it('ignores totals that do not measure the active stage', () => {
      expect(progressPercent({ stage: 'installing', receivedBytes: 100, totalBytes: 100 })).toBe(
        71
      );
      expect(progressPercent({ stage: 'validating', completedItems: 10, totalItems: 10 })).toBe(29);
      expect(progressPercent({ stage: 'complete' })).toBe(100);
    });
  });

  describe('formatInstallProgressLabel', () => {
    it('keeps the non-cancellable commit window in the install stage', () => {
      expect(formatInstallProgressLabel({ stage: 'finalizing' })).toBe('Installing foods');
    });
    it.each([
      [{ stage: 'manifest' as const }, 'Preparing download'],
      [{ stage: 'processing' as const }, 'Preparing downloaded file'],
      [{ stage: 'validating' as const }, 'Verifying download'],
      [{ stage: 'decompressing' as const }, 'Unpacking database'],
      [{ stage: 'parsing' as const }, 'Validating foods'],
      [{ stage: 'installing' as const }, 'Installing foods'],
      [{ stage: 'optimizing' as const }, 'Optimizing offline search'],
      [{ stage: 'cancelling' as const }, 'Cancelling installation'],
      [{ stage: 'complete' as const }, 'Ready for offline search'],
      [{ stage: 'downloading' as const, receivedBytes: 1, totalBytes: 4 }, 'Downloading'],
      [null, 'Downloading'],
    ])('formats %j as %s', (progress, expected) => {
      expect(formatInstallProgressLabel(progress)).toBe(expected);
    });

    it('formats record progress details and caps completed items', () => {
      expect(
        formatInstallProgressDetail({
          stage: 'parsing',
          completedItems: 1_200,
          totalItems: 1_000,
        })
      ).toBe('1,000 of 1,000 foods');
      expect(
        formatInstallProgressDetail({
          stage: 'installing',
          completedItems: 20,
          totalItems: 40,
        })
      ).toBe('20 of 40 foods saved');
    });

    it('shows completed records when a streamed release has no declared total', () => {
      expect(
        formatInstallProgressDetail({
          stage: 'installing',
          completedItems: 4_000,
        })
      ).toBe('4,000 foods saved · exact total unavailable');
    });

    it('keeps large download labels moving when the rounded percent is unchanged', () => {
      expect(
        formatInstallProgressDetail({
          stage: 'downloading',
          receivedBytes: 2.4 * 1024 * 1024,
          totalBytes: 200 * 1024 * 1024,
        })
      ).toBe('1% (2.4 MB of 200 MB)');
    });
  });

  describe('showInstallActivityIndicator', () => {
    it('shows activity only for active stages without a meaningful total', () => {
      expect(showInstallActivityIndicator(null)).toBe(true);
      expect(
        showInstallActivityIndicator({ stage: 'downloading', receivedBytes: 0, totalBytes: 100 })
      ).toBe(false);
      expect(showInstallActivityIndicator({ stage: 'validating' })).toBe(true);
      expect(showInstallActivityIndicator({ stage: 'processing' })).toBe(true);
      expect(
        showInstallActivityIndicator({ stage: 'parsing', completedItems: 1, totalItems: 10 })
      ).toBe(false);
      expect(showInstallActivityIndicator({ stage: 'installing' })).toBe(true);
      expect(showInstallActivityIndicator({ stage: 'cancelling' })).toBe(true);
    });

    it('hides the activity indicator only after the install completes', () => {
      expect(showInstallActivityIndicator({ stage: 'complete' })).toBe(false);
    });
  });

  describe('isDownloadComplete', () => {
    it('becomes true only after the download stage', () => {
      expect(isDownloadComplete(null)).toBe(false);
      expect(isDownloadComplete({ stage: 'downloading' })).toBe(false);
      expect(isDownloadComplete({ stage: 'processing' })).toBe(true);
      expect(isDownloadComplete({ stage: 'complete' })).toBe(true);
    });
  });
});
