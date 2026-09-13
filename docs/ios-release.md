# iOS releases

The iOS release workflow mirrors the Android build-once flow:

```text
ios-vX.Y.Z tag -> resolve -> verify -> archive/sign/export once -> validate -> TestFlight -> GitHub Release
```

It lives in `.github/workflows/release-ios.yml`. Signed jobs run on GitHub's
`macos-latest` runner. A manual run validates a signed IPA but does not upload it. The workflow is
manual/tag-only. Its pull-request dry-run trigger remains commented out until the repository is
public, so PRs do not currently build an iOS candidate. Apple does not accept the dry job's ad-hoc
signed artifacts; App Store Connect validation remains in the protected manual/tag job.

## Proposed iOS v1 feature scope

This scope is pending CEO/board confirmation on [FIT-1372](/FIT/issues/FIT-1372). Do not upload the
first TestFlight build until that confirmation is recorded.

| Feature                     | iOS v1 choice                  | Delivery consequence                                                                                                                                                                    |
| --------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple Health                | **Ship on iOS v1**             | [FIT-1368](/FIT/issues/FIT-1368) delivered read-only active/basal calorie import and the iOS integration UI. The production-signed physical-device smoke below remains a release gate.  |
| Cloud backup                | **Manual JSON only on iOS v1** | Google Drive controls remain Android-only. [FIT-1440](/FIT/issues/FIT-1440) removed the iCloud transport and capability so personal health information is not stored in iCloud.         |
| Large branded food database | **Ship on iOS v1**             | [FIT-1369](/FIT/issues/FIT-1369) delivered bounded-memory native checksum, decompression, and streamed ingestion on iOS. Device installation/cancellation smoke remains a release gate. |

This is a launch-scope decision, not a claim that device verification is complete. Apple Health,
manual JSON export/import, and a representative large branded database must pass the signed physical
device checklist before TestFlight upload. The signed candidate must also pass the automated iCloud
capability exclusion check. If any gate fails, stop the candidate and fix or return to the board for
an explicit scope change; do not silently expose a partially working feature.

### First TestFlight release notes

Use the following user-facing copy for the first iOS TestFlight build:

> Calorie Tracker for iPhone keeps calorie logging local-first and available offline. This first
> test build adds optional Apple Health calorie-burn import and downloadable branded food databases.
> iPhone data stays local unless you deliberately create a manual JSON export; iOS v1 does not use
> iCloud backup. Please report problems connecting Apple Health, exporting or importing JSON, or
> installing a branded database through TestFlight feedback.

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

## Disabled pull-request smoke build

The commented pull-request trigger is retained for a future public-repository dry run. If enabled,
the `resolve`, `verify`, and `dry-build` jobs perform Expo prebuild, create an unsigned device
archive, ad-hoc sign its nested code and app, package an IPA, verify its signature and ZIP, and
record `ios-candidate.json`. The job neither creates a keychain, receives Apple secrets, nor
contacts App Store Connect. Its ad-hoc signature proves only that the bundle can be sealed; it does
not make the IPA installable on a device or eligible for App Store Connect.

## Simulator builds

`.github/workflows/build-ios-simulator.yml` produces a locally signed Release `.app` for local QA and UI
test tooling. It is manual-only; its pull-request trigger also remains commented out until the
repository is public. Start it from **Actions > Build iOS simulator app > Run workflow**. Runs
default to `x86_64`; choose `arm64` for Apple silicon or `universal` for both slices. The workflow
records the actual executable slices with `lipo -archs` before packaging. Xcode uses its ad-hoc
**Sign to Run Locally** identity, so no Apple signing credentials or provisioning profile are required.

### Expo CLI build-only migration status

The proposed build-only command is not supported by Expo SDK 55, so the workflow deliberately keeps
the direct `expo prebuild` plus `xcodebuild` implementation:

```sh
npx expo run:ios --configuration Release --device generic --no-bundler \
  --output "$RUNNER_TEMP/ios-simulator-build"
```

The repository pins Expo 55.0.12. Its bundled `@expo/cli` 55.0.22 documents `--device [device]` but
does not expose `--output`; its device resolver also treats `generic` as a simulator name or UDID
and boots the resolved simulator. A clean probe of the latest SDK-55 patch available during the
pilot, Expo 55.0.31 with `@expo/cli` 55.0.36, had the same limitation. The required
`npx expo install --check` gate also fails: the current registry compatibility map requires React
Native 0.83.10 and coordinated Expo package updates. Updating those dependencies is outside this
migration's Expo-patch-only scope, and updating Expo alone does not make the check pass. Run the
deterministic contract check after any future supported SDK-55 patch evaluation:

Expo's unversioned CLI documentation describes the current release and therefore shows both
options. They were added on Expo's main branch by
[expo/expo#43529](https://github.com/expo/expo/pull/43529) and are present in `@expo/cli` 56.x, but
were not backported to the SDK-55 CLI release line. This is not a help-output parsing discrepancy:
SDK 55's CLI argument parser rejects `--output` as an unknown argument, while the SDK 56 parser
registers `--output` and implements `generic` as a build-only destination.

```sh
npm run check:expo-ios-build-only-contract
```

The command intentionally exits non-zero while either required option is absent. Do not replace the
workflow or run the macOS pilot gate until it succeeds on a clean install. The direct fallback keeps
its `bypass_simulator_cache` input, generated-project/archive caches, architecture selector, and
app-version/build-number overrides because those controls belong to the retained implementation.

The workflow checks that Expo generated the HealthKit entitlement and rejects any generated or
embedded iCloud capability, but Xcode's ad-hoc **Sign to Run
Locally** identity does not grant restricted entitlements to the downloadable app. Forcing
`com.apple.developer.healthkit` into an ad-hoc signature causes the simulator to reject the app with
`Taskgated Invalid Signature`; a valid Apple development identity and provisioning profile are
required to test Apple Health. Use a development-signed local build or the signed device build for
that testing. The workflow verifies the app's signature and architecture but intentionally does not
boot a hosted simulator or smoke-test launch. The physical-iPhone release gate must separately
verify the production-signed capability, permission prompt, reads, denial handling, and relaunch
behavior.

Each run uploads `ios-simulator-app-<architecture>` before final verification so the output remains
available when that verification fails. It contains the raw `.app` bundle, an `.app.zip`, the
generated and embedded entitlement plists, and verbose code-signing details. The ZIP preserves
executable permissions and is the recommended download format. To install it into an already-booted
simulator:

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

## App Store Connect submission gate

Before selecting the uploaded build for App Review, complete
[`docs/app-store-listing/submission-checklist.md`](app-store-listing/submission-checklist.md) against
that exact signed IPA. Copy the evidence template into `docs/app-store-listing/evidence/ios-vX.Y.Z/`,
record the IPA digest and App Store Connect build, reconcile every embedded SDK and privacy manifest,
capture final-candidate iPhone screenshots, and save redacted App Store Connect evidence. The release
owner must publish the App Privacy answers and verify the live policy/support URLs; source review is
not a substitute for final-binary or private-console evidence.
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
