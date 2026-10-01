import { githubRateLimitError } from '../GithubRateLimit';

describe('githubRateLimitError', () => {
  const now = Date.UTC(2026, 9, 1, 12);

  it('recognizes exhausted 403 and 429 responses with fallback guidance', () => {
    expect(
      githubRateLimitError(403, new Headers({ 'X-RateLimit-Remaining': '0' }), now)?.message
    ).toBe('GitHub rate limit reached. Try again in about an hour.');
    expect(githubRateLimitError(429, new Headers(), now)?.message).toBe(
      'GitHub rate limit reached. Try again in about an hour.'
    );
  });

  it('uses reset and retry headers when available', () => {
    const reset = githubRateLimitError(
      403,
      { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String((now + 3600000) / 1000) },
      now
    );
    const retry = githubRateLimitError(429, { 'Retry-After': '120' }, now);
    expect(reset?.message).toContain(new Date(now + 3600000).toLocaleString());
    expect(retry?.message).toContain(new Date(now + 120000).toLocaleString());
  });

  it('keeps other failures on their existing path', () => {
    expect(githubRateLimitError(403, new Headers(), now)).toBeNull();
    expect(githubRateLimitError(500, new Headers(), now)).toBeNull();
  });
});
