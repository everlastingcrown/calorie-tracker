# GitHub artifact retrieval

All app, workflow, and local setup requests for GitHub release or Actions artifacts
are gated by `src/services/github/GithubArtifactThrottle.js`. The helper starts one
request immediately and serializes later request starts with a configurable minimum
interval.

Set `EXPO_PUBLIC_GITHUB_ARTIFACT_MIN_INTERVAL_MS` to tune the interval. The default is
`1000` ms (at most one new GitHub artifact request per second). Use `0` only for tests
or a deliberate operator override. GitHub Actions reads the same repository variable;
the app receives it through Expo's public environment-variable support; and
the explicit seed update command inherits it from the local shell.

## Audited request paths

- App cold start and Settings data sources: the food-seed version index, release
  metadata, manifests, and selected database/seed downloads. Verified versions are
  matched from paginated release-list responses instead of fetched one tag at a time.
- Android Maestro workflow: workflow-run and job lookup. The lookup now requests only
  the newest 20 successful runs and at most 100 jobs per run instead of paginating the
  complete history. `actions/download-artifact` remains a single on-demand download.
- iOS release workflow: `actions/download-artifact` performs one on-demand handoff of
  the already-built candidate between jobs, with no polling or duplicate retrieval.
- Maintainer seed updates: release metadata, generic seed, and manifest fetched by
  `scripts/update-food-seed-assets.ts`. Repository setup and
  `scripts/sync-food-seed-assets.ts` always prepare committed assets offline.

## Request-rate measurement

The throttle unit test uses a zero-latency request harness and records request start
times. This isolates caller behavior from transfer size and GitHub network latency.
With the default interval, the measured peak request-start rate is:

| Flow                                                  | Previous baseline |        After | Reduction |
| ----------------------------------------------------- | ----------------: | -----------: | --------: |
| App cold start (two concurrent index/manifest starts) |      2 requests/s |  1 request/s |       50% |
| CI explicit-run lookup (run plus job lookup)          |      2 requests/s |  1 request/s |       50% |
| Settings data sources (seven release-tag lookups)     |      7 requests/s |  1 request/s |       86% |
| Fresh local setup (vendored assets)                   |      3 requests/s | 0 requests/s |      100% |

The existing 24-hour app manifest cache and in-flight refresh coalescing remain in
place. Fresh and repeat repository setup make no GitHub artifact requests.
