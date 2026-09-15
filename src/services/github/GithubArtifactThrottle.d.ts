export const DEFAULT_GITHUB_ARTIFACT_MIN_INTERVAL_MS: number;
export const GITHUB_ARTIFACT_MIN_INTERVAL_ENV: string;

export interface GithubArtifactThrottle {
  schedule<Value>(request: () => Value | Promise<Value>): Promise<Value>;
}

export interface GithubArtifactThrottleOptions {
  minimumIntervalMs?: number;
  env?: Readonly<Record<string, string | undefined>>;
  now?: () => number;
  wait?: (delayMs: number) => Promise<void>;
}

export function configuredMinimumIntervalMs(
  env?: Readonly<Record<string, string | undefined>>
): number;
export function isGithubArtifactUrl(input: string | URL | Request): boolean;
export function createGithubArtifactThrottle(
  options?: GithubArtifactThrottleOptions
): GithubArtifactThrottle;
export const githubArtifactThrottle: GithubArtifactThrottle;
export function githubArtifactRequest<Value>(
  request: () => Value | Promise<Value>,
  throttle?: GithubArtifactThrottle
): Promise<Value>;
export function githubArtifactFetch(
  fetcher: typeof fetch,
  input: Parameters<typeof fetch>[0],
  init?: Parameters<typeof fetch>[1],
  throttle?: GithubArtifactThrottle
): Promise<Response>;
