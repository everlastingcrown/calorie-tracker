const DEFAULT_GITHUB_ARTIFACT_MIN_INTERVAL_MS = 1_000;
const GITHUB_ARTIFACT_MIN_INTERVAL_ENV = 'EXPO_PUBLIC_GITHUB_ARTIFACT_MIN_INTERVAL_MS';

function configuredMinimumIntervalMs(env = typeof process === 'undefined' ? {} : process.env) {
  const configured = env?.EXPO_PUBLIC_GITHUB_ARTIFACT_MIN_INTERVAL_MS;
  if (configured === undefined || configured === '') return DEFAULT_GITHUB_ARTIFACT_MIN_INTERVAL_MS;

  const interval = Number(configured);
  if (!Number.isFinite(interval) || interval < 0) {
    throw new Error(`${GITHUB_ARTIFACT_MIN_INTERVAL_ENV} must be a non-negative number.`);
  }
  return interval;
}

function isGithubArtifactUrl(input) {
  const value =
    typeof input === 'string' ||
    (typeof globalThis.URL === 'function' && input instanceof globalThis.URL)
      ? String(input)
      : input?.url;
  if (!value) return false;

  try {
    const { hostname, pathname } = new globalThis.URL(value);
    if (hostname === 'api.github.com') {
      return pathname.includes('/releases') || pathname.includes('/actions/');
    }
    return hostname === 'github.com' && pathname.includes('/releases/download/');
  } catch {
    return false;
  }
}

function createGithubArtifactThrottle(options = {}) {
  const minimumIntervalMs = options.minimumIntervalMs ?? configuredMinimumIntervalMs(options.env);
  const now = options.now ?? Date.now;
  const wait =
    options.wait ??
    ((delayMs) => new Promise((resolve) => globalThis.setTimeout(resolve, delayMs)));
  let nextRequestAt = 0;
  let tail = Promise.resolve();

  function schedule(request) {
    const pending = tail.then(async () => {
      const delayMs = Math.max(0, nextRequestAt - now());
      if (delayMs > 0) await wait(delayMs);
      nextRequestAt = now() + minimumIntervalMs;
      return request();
    });
    tail = pending.then(
      () => undefined,
      () => undefined
    );
    return pending;
  }

  return { schedule };
}

const githubArtifactThrottle = createGithubArtifactThrottle();

function githubArtifactRequest(request, throttle = githubArtifactThrottle) {
  return throttle.schedule(request);
}

function githubArtifactFetch(fetcher, input, init, throttle = githubArtifactThrottle) {
  const fetchRequest = () => (init === undefined ? fetcher(input) : fetcher(input, init));
  if (!isGithubArtifactUrl(input)) return fetchRequest();
  return githubArtifactRequest(fetchRequest, throttle);
}

module.exports = {
  DEFAULT_GITHUB_ARTIFACT_MIN_INTERVAL_MS,
  GITHUB_ARTIFACT_MIN_INTERVAL_ENV,
  configuredMinimumIntervalMs,
  createGithubArtifactThrottle,
  githubArtifactFetch,
  githubArtifactRequest,
  githubArtifactThrottle,
  isGithubArtifactUrl,
};
