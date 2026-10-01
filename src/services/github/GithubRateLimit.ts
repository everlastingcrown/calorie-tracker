const FALLBACK = 'GitHub rate limit reached. Try again in about an hour.';

type HeadersLike = { get(name: string): string | null } | Record<string, string | undefined>;

function header(headers: HeadersLike, name: string): string | null {
  if ('get' in headers && typeof headers.get === 'function') return headers.get(name);
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return entry?.[1] ?? null;
}

export class GithubRateLimitError extends Error {
  constructor(retryAt: Date | null) {
    super(
      retryAt ? `GitHub rate limit reached. Try again after ${retryAt.toLocaleString()}.` : FALLBACK
    );
    this.name = 'GithubRateLimitError';
  }
}

export function githubRateLimitError(
  status: number,
  headers: HeadersLike,
  now = Date.now()
): GithubRateLimitError | null {
  if (status !== 429 && !(status === 403 && header(headers, 'x-ratelimit-remaining') === '0')) {
    return null;
  }

  const retryAfter = header(headers, 'retry-after');
  const reset = header(headers, 'x-ratelimit-reset');
  let retryTime = NaN;
  if (retryAfter) {
    const seconds = Number(retryAfter);
    retryTime = Number.isFinite(seconds) ? now + seconds * 1000 : Date.parse(retryAfter);
  }
  if (!Number.isFinite(retryTime) && reset) {
    const seconds = Number(reset);
    if (Number.isFinite(seconds)) retryTime = seconds * 1000;
  }
  return new GithubRateLimitError(
    Number.isFinite(retryTime) && retryTime > now ? new Date(retryTime) : null
  );
}
