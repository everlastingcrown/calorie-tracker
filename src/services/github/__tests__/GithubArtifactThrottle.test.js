const { describe, expect, it, jest } = require('@jest/globals');
const {
  configuredMinimumIntervalMs,
  createGithubArtifactThrottle,
  githubArtifactFetch,
  isGithubArtifactUrl,
} = require('../GithubArtifactThrottle');

describe('GithubArtifactThrottle', () => {
  it('spaces queued requests by the configured minimum interval', async () => {
    let now = 0;
    const starts = [];
    const throttle = createGithubArtifactThrottle({
      minimumIntervalMs: 1_000,
      now: () => now,
      wait: async (delayMs) => {
        now += delayMs;
      },
    });

    await Promise.all([
      throttle.schedule(() => starts.push(now)),
      throttle.schedule(() => starts.push(now)),
      throttle.schedule(() => starts.push(now)),
    ]);

    expect(starts).toEqual([0, 1_000, 2_000]);
  });

  it('continues the queue after a failed request', async () => {
    const throttle = createGithubArtifactThrottle({ minimumIntervalMs: 0 });
    await expect(throttle.schedule(() => Promise.reject(new Error('failed')))).rejects.toThrow(
      'failed'
    );
    await expect(throttle.schedule(() => 'recovered')).resolves.toBe('recovered');
  });

  it('throttles GitHub artifact URLs and leaves unrelated requests alone', async () => {
    const schedule = jest.fn((request) => request());
    const fetcher = jest.fn().mockResolvedValue({ ok: true });

    await githubArtifactFetch(
      fetcher,
      'https://api.github.com/repos/example/data/releases/latest',
      undefined,
      { schedule }
    );
    await githubArtifactFetch(fetcher, 'https://example.com/manifest.json', undefined, {
      schedule,
    });

    expect(schedule).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(isGithubArtifactUrl('https://github.com/example/data/releases/download/v1/a.zip')).toBe(
      true
    );
  });

  it('reads and validates the shared environment setting', () => {
    expect(
      configuredMinimumIntervalMs({ EXPO_PUBLIC_GITHUB_ARTIFACT_MIN_INTERVAL_MS: '2500' })
    ).toBe(2_500);
    expect(() =>
      configuredMinimumIntervalMs({ EXPO_PUBLIC_GITHUB_ARTIFACT_MIN_INTERVAL_MS: '-1' })
    ).toThrow('must be a non-negative number');
  });
});
