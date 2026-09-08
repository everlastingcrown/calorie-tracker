# iOS releases

The iOS release workflow mirrors the Android build-once flow:

```text
ios-vX.Y.Z tag -> resolve -> verify -> archive/sign/export once -> validate -> TestFlight -> GitHub Release
```

It lives in `.github/workflows/release-ios.yml`. Signed jobs run on GitHub's
`macos-latest` runner. A manual run validates a signed IPA but does not upload it. A pull request
that changes release inputs runs a credential-free archive and ad-hoc code-sign smoke test; Apple
does not accept ad-hoc-signed artifacts, so App Store Connect validation remains in the protected
manual/tag job.

## GitHub environment and secrets

Create a protected GitHub Environment named `app-store-connect`. Under **Deployment branches and
tags**, allow branch `main` for manual validation and tag `ios-v*` for releases. Add approvals if
desired, but ensure the release owner can approve manual and tag deployments.

Add these environment secrets:

| Secret                             | Purpose                                                  |
| ---------------------------------- | -------------------------------------------------------- |
| `IOS_SIGNING_CERTIFICATE_BASE64`   | Base64-encoded Apple Distribution `.p12`                 |
| `IOS_SIGNING_CERTIFICATE_PASSWORD` | Password for the `.p12`                                  |
| `IOS_PROVISIONING_PROFILE_BASE64`  | Base64-encoded App Store distribution `.mobileprovision` |
| `IOS_TEAM_ID`                      | Apple Developer team identifier                          |
| `APP_STORE_CONNECT_API_KEY_ID`     | App Store Connect API key ID                             |
| `APP_STORE_CONNECT_API_ISSUER_ID`  | App Store Connect API issuer ID                          |
| `APP_STORE_CONNECT_API_KEY_BASE64` | Base64-encoded `AuthKey_<key-id>.p8`                     |

The profile must cover `com.github.everlastingcrown.calorietracker`. The API key must be allowed
to validate and upload builds. Signing files are decoded only into runner-temporary storage and
removed at cleanup.

## Pull-request smoke build

A pull request touching the workflow or release inputs runs `resolve`, `verify`, and
`dry-build`. The macOS job performs Expo prebuild, creates an unsigned device archive, ad-hoc signs
its nested code from the inside out and then the app, packages an IPA, verifies its signature and
ZIP, and records `ios-candidate.json`. It neither creates a keychain, receives Apple secrets, nor
contacts App Store Connect. The ad-hoc signature proves that the bundle can be sealed consistently;
it does not make the IPA installable on a device or eligible for App Store Connect.

## Simulator builds

`.github/workflows/build-ios-simulator.yml` produces an unsigned Release `.app` for local QA and UI
test tooling. It runs automatically on pull requests that change app or build inputs, and it can be
started manually from **Actions > Build iOS simulator app > Run workflow**. Manual runs default to
`x86_64`; choose `arm64` for Apple silicon only or `universal` for an app containing both slices.
No Apple signing credentials or provisioning profile are required.

The downloadable simulator app does not include restricted entitlements. In particular, Apple
Health testing requires a locally built development-signed app whose provisioning profile authorizes
HealthKit. Adding the HealthKit entitlement to an ad-hoc signature makes the simulator reject the app
at launch.

Each run uploads `ios-simulator-app-<architecture>`, containing both the raw `.app` bundle and an
`.app.zip`. The ZIP preserves executable permissions and is the recommended download format. To
install it into an already-booted simulator:

```sh
unzip CalorieTracker.app.zip
xcrun simctl install booted CalorieTracker.app
```

The workflow caches the generated Expo iOS project and the Xcode archive independently from the
device release pipeline. Enable `bypass_simulator_cache` on a manual run to skip restoring and
saving both simulator caches and force a fresh prebuild and archive.

## Manual validation

From **Actions > Build iOS candidate > Run workflow**:

1. Select branch `main`.
2. Enter the proposed canonical tag, such as `ios-v1.0.0`.
3. Leave **Build the iOS archive from scratch** disabled to reuse a compatible archive, or enable
   it to bypass both archive cache restore and save operations.
4. Approve the `app-store-connect` environment if prompted.

The workflow verifies that the commit belongs to `main` and that the tag matches the shared
conventional-commit version calculation. It runs lint, formatting, type checking, tests, web export,
Expo prebuild, signed archive, IPA export, SHA-256 metadata generation, and App Store Connect
validation. TestFlight upload and GitHub Release creation are skipped.

## Tagged release

Create an annotated tag on `main` and push it:

```sh
git fetch origin main --tags
git tag --annotate ios-v1.0.0 --message "iOS 1.0.0" origin/main
git push origin refs/tags/ios-v1.0.0
```

The tag must be canonical SemVer and match the next version calculated from conventional commits.
The first iOS release is `1.0.0`; breaking changes bump major, `feat` bumps minor, and `fix`
bumps patch.

The workflow exports exactly one `calorie-tracker-ios-<version>.ipa`, records its source commit and
SHA-256 in `ios-candidate.json`, preserves matching dSYMs, validates and uploads that same IPA to
TestFlight, then creates a GitHub Release with all three artifacts and generated notes. Workflow
artifacts are retained for 14 days. Never move or recreate a release tag; use the next version if
App Store Connect rejects or has already consumed a build number.

The signed Xcode archive is cached immediately after its signature is verified, before IPA export
or any App Store Connect operation. A retry with the same version, build number, Xcode/signing
inputs, and app build inputs restores that archive and skips dependency installation, Expo
prebuild, and archive creation. Changes limited to post-archive workflow logic or release scripts
do not invalidate it. Changes to the archive process must bump the cache version in the workflow.
GitHub may evict an unused cache according to its normal cache retention and repository limits; the
workflow rebuilds the archive on a cache miss.

The credential-free pull-request dry build uses a separate cache with the same source and Xcode
compatibility rules. It saves the unsigned archive before ad-hoc signing mutates it, allowing later
packaging or verification failures to be retried without rebuilding. The manual
`bypass_archive_cache` input defaults to `false` and bypasses both signed and dry-run archive caches
for event types that provide workflow inputs.

## Shared release code

Android and iOS use `scripts/release/releaseCommon.js` for canonical tag parsing,
conventional-commit classification, semantic version bumps, release-note rendering, and SHA-256
artifact identity. Platform wrappers add only Android version-code and iOS build/signing details.
