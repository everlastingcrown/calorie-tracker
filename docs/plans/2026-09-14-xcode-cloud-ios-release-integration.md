# Xcode Cloud iOS Release Integration Plan

**Status:** Future consideration; not approved for implementation.

**Goal:** Evaluate and, if approved, adopt Xcode Cloud as the authoritative iOS archive,
signing, and TestFlight upload environment while retaining GitHub Actions for release versioning,
verification, release notes, candidate identity, and staged promotion.

**Architecture:** `create-ios-release.yml` remains the release entry point and creates the
canonical `ios-vX.Y.Z` tag. After platform-independent verification passes, that tag starts an
Xcode Cloud archive. `release-ios.yml` observes and verifies the corresponding Xcode Cloud and App
Store Connect records instead of building and signing an IPA on a GitHub-hosted macOS runner. The
existing external TestFlight and production promotion jobs continue to promote the same immutable
App Store Connect build.

This plan intentionally does not change the Android release path.

## Motivation

The current iOS release workflow:

- generates the native iOS project with `expo prebuild --clean`;
- restores a distribution certificate and provisioning profile into a temporary keychain;
- archives and exports an IPA on a GitHub-hosted macOS runner;
- validates and uploads that IPA to App Store Connect; and
- stores the IPA, dSYMs, archive, and candidate metadata in GitHub.

Xcode Cloud could take ownership of the Apple-specific archive, managed signing, and TestFlight
distribution work. This would remove long-lived distribution certificate and provisioning profile
material from GitHub while keeping the existing release policy and explicit promotion gates.

## Important prerequisite: commit the iOS project

The repository currently ignores `ios/` and generates it during each build. Xcode Cloud expects a
committed Xcode project or workspace as its workflow container. Apple also warns that projects
which are dynamically generated or edited by third-party tooling can fail Xcode Cloud onboarding
or subsequent builds.

Adopting Xcode Cloud therefore requires a deliberate move away from a fully generated iOS project:

- generate `ios/` once with the pinned Expo version;
- commit the Xcode project, workspace, `Podfile`, and `Podfile.lock`;
- continue ignoring `Pods`, build output, DerivedData, and Xcode user data;
- treat the checked-in project as maintained source; and
- add a check that detects when Expo configuration or config-plugin changes leave it stale.

Do not implement the workflow changes until the team accepts this native-project ownership change.
Expo warns that `npx expo prebuild --clean` can overwrite manual native changes, so it should no
longer run in the normal release job after this transition.

References:

- [Apple: Setting up your project to use Xcode Cloud](https://developer.apple.com/documentation/xcode/setting-up-your-project-to-use-xcode-cloud)
- [Apple: Configuring your first Xcode Cloud workflow](https://developer.apple.com/documentation/xcode/configuring-your-first-xcode-cloud-workflow)
- [Expo: Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/)

## Proposed release flow

```text
Create iOS release (GitHub Actions)
  -> calculate version and release notes
  -> run platform-independent verification
  -> create ios-vX.Y.Z tag and GitHub prerelease
  -> Xcode Cloud detects the tag
  -> install JavaScript and CocoaPods dependencies
  -> apply tag-derived marketing version and build number
  -> archive and sign using Apple-managed signing
  -> distribute to internal TestFlight
  -> release-ios.yml verifies the exact cloud run and processed build
  -> update GitHub prerelease with immutable candidate metadata
  -> explicitly promote the same build to external TestFlight
  -> explicitly promote the same build to App Review
```

## Target responsibility split

| Responsibility                                      | Proposed owner                        |
| --------------------------------------------------- | ------------------------------------- |
| Conventional-commit version calculation             | GitHub Actions                        |
| Canonical `ios-vX.Y.Z` tag                          | GitHub Actions                        |
| Lint, format, TypeScript, Jest, web export          | GitHub Actions                        |
| Native dependency installation                      | Xcode Cloud                           |
| Xcode archive and code signing                      | Xcode Cloud                           |
| Initial internal TestFlight distribution            | Xcode Cloud                           |
| Cloud-run and App Store build identity verification | GitHub Actions                        |
| GitHub release notes and candidate metadata         | GitHub Actions                        |
| External TestFlight promotion                       | Existing GitHub Actions promotion job |
| App Review submission                               | Existing GitHub Actions promotion job |

## Phase 1: prepare and validate the checked-in iOS project

### Files

- Modify: `.gitignore`
- Add: generated `ios/` project files
- Add: a native-project freshness check and tests
- Modify: `docs/ios-release.md`

- [ ] Generate the project from a clean checkout with:

  ```sh
  npm ci --include=dev
  npx expo prebuild --platform ios --clean
  ```

- [ ] Remove the blanket `ios/` ignore rule and add narrow ignores for `ios/Pods/`, build output,
      DerivedData, and `xcuserdata`.
- [ ] Commit the shared `CalorieTracker` scheme, project/workspace, `Podfile`, and `Podfile.lock`.
- [ ] Verify that no signing credentials, personal team selection, or Xcode user state is committed.
- [ ] Add a deterministic CI check for stale generated native configuration. Define the exact check
      before implementation; a raw clean-prebuild diff may be noisy and must not overwrite a
      developer's working tree.
- [ ] Confirm local debug builds and the existing unsigned and signed local archive scripts still
      work from the checked-in project.
- [ ] Document how dependency, config-plugin, entitlement, and `app.json` changes update `ios/`.

### Exit criteria

- A clean clone can build the committed workspace without first running Expo prebuild.
- Regeneration produces no unexplained project changes.
- HealthKit, notification, and iCloud-exclusion configuration matches the current generated build.
- The existing GitHub release path remains operational during this phase.

## Phase 2: establish a non-distributing Xcode Cloud build

### Files

- Add: `ios/ci_scripts/ci_post_clone.sh`
- Add: `ios/ci_scripts/ci_pre_xcodebuild.sh`
- Add: focused shell/script tests where practical
- Modify: `docs/ios-release.md`

Configure the first workflow in Xcode and connect the GitHub repository. Use:

- container: `ios/CalorieTracker.xcworkspace`;
- scheme: `CalorieTracker`;
- configuration: Release;
- action: clean iOS archive without TestFlight distribution;
- an explicitly selected Xcode/macOS environment; and
- automatic, Apple-managed signing.

Apple requires the first Xcode Cloud workflow to be configured in Xcode. Later workflows can be
managed in Xcode, App Store Connect, or through the App Store Connect API.

### Post-clone dependency setup

Create an executable `ios/ci_scripts/ci_post_clone.sh`. Its intended responsibilities are:

```sh
#!/bin/sh
set -eu

cd "$CI_PRIMARY_REPOSITORY_PATH"

# Exact Node installation should be validated against the selected Xcode Cloud image.
brew install node@24
export PATH="$(brew --prefix node@24)/bin:$PATH"

npm ci --include=dev

cd ios
pod install
```

`npm ci` invokes the existing `postinstall` food-seed synchronization. If anonymous GitHub API
limits make that unreliable, configure a read-only `FOOD_SEED_GITHUB_TOKEN` as a secret Xcode Cloud
environment variable. Do not copy GitHub Actions' ephemeral `GITHUB_TOKEN` into Xcode Cloud.

Apple provides CocoaPods in Xcode Cloud, but requires `Podfile` and `Podfile.lock` to be committed
when `Pods/` is excluded and requires `pod install` to run from a custom post-clone script.

References:

- [Apple: Writing custom build scripts](https://developer.apple.com/documentation/xcode/writing-custom-build-scripts)
- [Apple: Making dependencies available to Xcode Cloud](https://developer.apple.com/documentation/xcode/making-dependencies-available-to-xcode-cloud)

### Version and build-number setup

The current release contract uses `X.Y.Z` for both `MARKETING_VERSION` and
`CURRENT_PROJECT_VERSION`. The promotion code then locates the App Store Connect build by that exact
build number. Preserve this contract unless a separate migration explicitly updates candidate
metadata and promotion lookup.

Create an executable `ios/ci_scripts/ci_pre_xcodebuild.sh` that:

- runs only for the intended archive workflow/action;
- requires `CI_TAG` to match `ios-vX.Y.Z` for release archives;
- uses `scripts/resolveIosReleaseTag.js` as the canonical parser;
- applies the resolved version to `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in a way that
  the immediately following Xcode action consumes;
- verifies the bundle identifier and scheme; and
- fails rather than falling back to `app.json`'s static version.

The implementation must be tested in Xcode Cloud before choosing between an included `.xcconfig`,
`agvtool`, or a narrowly scoped project-setting update. Avoid fragile broad edits of
`project.pbxproj`. Do not enable Xcode Cloud's independent automatic build-number sequence while
the existing exact-version lookup remains in place.

Reference:

- [Apple: Xcode Cloud environment variable reference](https://developer.apple.com/documentation/xcode/environment-variable-reference)

### Exit criteria

- Several manual cloud archives succeed from the same commits as GitHub archives.
- Bundle identifier, entitlements, embedded assets, marketing version, and build number match.
- The cloud archive passes a physical-device Apple Health smoke test where applicable.
- No build is distributed automatically during this phase.

## Phase 3: move the tagged candidate build to Xcode Cloud

### Xcode Cloud workflow

Create or update a release workflow with:

- a tag-change start condition limited to canonical `ios-vX.Y.Z` tags;
- a clean Release archive;
- restricted workflow editing;
- the `TestFlight and App Store` distribution option; and
- automatic distribution only to the intended internal TestFlight group.

Do not automatically distribute to external testers or submit to App Review. Those transitions
remain explicit protected GitHub Actions operations.

Apple recommends clean archives, restricted editing, and `TestFlight and App Store` distribution
for binaries that may later be submitted for review.

Reference:

- [Apple: Creating a workflow that builds your app for distribution](https://developer.apple.com/documentation/xcode/creating-a-workflow-that-builds-your-app-for-distribution)

### `create-ios-release.yml`

- [ ] Retain version calculation, preview, tag creation, and GitHub prerelease creation.
- [ ] Before the irreversible tag push, run:

  ```sh
  npm run lint
  npm run format:check
  npm run type-check
  npm test
  npx expo export --platform web
  ```

- [ ] Ensure all checks complete before `git push origin refs/tags/$RELEASE_TAG`.
- [ ] Document that the tag is the shared trigger and immutable candidate identity for both CI
      systems.

Running verification before the tag prevents spending Xcode Cloud capacity on a candidate already
known to fail repository checks. The tag-triggered `release-ios.yml` may retain defensive
verification, but it must not be the first release gate.

### `release-ios.yml`

Replace the signed `build-and-upload` macOS job with an Ubuntu observer job that:

- authenticates with the existing App Store Connect JWT mechanism;
- locates the enabled release workflow by a configured Xcode Cloud workflow ID;
- locates the build run whose source commit and Git reference match the release tag;
- waits for the run to finish with `completionStatus == SUCCEEDED`;
- resolves the related App Store Connect build;
- waits for App Store processing state `VALID`;
- verifies bundle identifier, marketing version, build number, tag, and source commit;
- writes immutable `ios-candidate.json` metadata containing the Xcode Cloud run ID and App Store
  Connect build ID; and
- updates the existing GitHub prerelease.

Use bounded polling with an explicit timeout and useful progress messages. A failure, cancellation,
unexpected duplicate, or identity mismatch must fail the GitHub workflow.

Extend `scripts/appStoreConnectPublisher.js` or extract its JWT/client code into a shared module.
Do not create a second implementation of App Store Connect authentication.

Apple's App Store Connect API can read Xcode Cloud workflows and runs, start builds, inspect actions
and issues, and navigate to related App Store builds.

References:

- [Apple: Xcode Cloud Workflows and Builds API](https://developer.apple.com/documentation/appstoreconnectapi/xcode-cloud-workflows-and-builds)
- [Apple: Build Runs](https://developer.apple.com/documentation/appstoreconnectapi/build-runs)
- [Apple: Git References](https://developer.apple.com/documentation/appstoreconnectapi/git-references)

### Promotion jobs

- [ ] Keep `promote-external` as an explicit protected-environment operation.
- [ ] Keep `promote-production` as an explicit protected-environment operation.
- [ ] Continue selecting an existing processed build; never rebuild during promotion.
- [ ] Add tests proving both jobs remain free of archive, prebuild, signing, export, and upload
      commands.

## Credentials after migration

Once Xcode Cloud is the sole signed candidate builder, remove these GitHub secrets from the build
path and eventually from the protected environment:

- `IOS_SIGNING_CERTIFICATE_BASE64`
- `IOS_SIGNING_CERTIFICATE_PASSWORD`
- `IOS_PROVISIONING_PROFILE_BASE64`

Retain the App Store Connect API key for observing builds and performing promotions. Confirm that
the key has the required Xcode Cloud and distribution access before removing the old signing path.
Store opaque non-secret resource IDs, such as the Xcode Cloud workflow ID, as GitHub environment or
repository variables rather than secrets.

Keep the existing GitHub signing path available as a documented rollback until the Xcode Cloud path
has completed multiple successful tagged releases.

## Artifact retention decision

The current workflow attaches the IPA, dSYMs, and candidate metadata to GitHub and separately stores
the Xcode archive. Xcode Cloud build artifacts are available for only 30 days, and Apple recommends
downloading and archiving artifacts for published releases.

Before cutover, choose and document one durable strategy:

1. Download the archive, exported app/IPA, and dSYMs through the Xcode Cloud/App Store Connect
   artifact APIs and attach them to the GitHub release; or
2. Store them in another access-controlled release archive and attach only redacted candidate
   metadata to GitHub.

The selected strategy must preserve enough evidence to reproduce the release audit described in
`docs/app-store-listing/submission-checklist.md`. Treat signed artifacts and embedded signing
material as release-sensitive.

## Optional tighter orchestration

The initial design uses the Git tag as the common trigger because it fits the existing workflow and
minimizes new API code. If tag delivery proves unreliable or tighter sequencing is needed,
`release-ios.yml` can instead start a manual-tag Xcode Cloud workflow after verification by calling:

```text
POST https://api.appstoreconnect.apple.com/v1/ciBuildRuns
```

The request should relate the new build run to both the configured workflow and the exact
`scmGitReferences` resource for `refs/tags/ios-vX.Y.Z`. Do not start only the workflow's default
branch and assume it represents the candidate tag.

Reference:

- [Apple: Start an Xcode Cloud build](https://developer.apple.com/documentation/appstoreconnectapi/post-v1-cibuildruns)

## Testing and validation

- [ ] Add focused Jest tests for Xcode Cloud API response parsing, duplicate detection, polling,
      timeout, cancellation, identity mismatch, and successful completion.
- [ ] Update workflow contract tests for the new owner of archive/sign/upload operations.
- [ ] Run `npm run lint`.
- [ ] Run `npm run format:check`.
- [ ] Run `npm run type-check`.
- [ ] Run focused release-script Jest tests, then `npm test`.
- [ ] Complete at least one non-distributing archive from Xcode Cloud.
- [ ] Compare its entitlements, version/build number, bundle identifier, embedded privacy manifests,
      and dSYMs with the current GitHub-built archive.
- [ ] Complete an internal TestFlight dry run using a non-production candidate process approved by
      the release owner.
- [ ] Verify the existing external and production promotions find the Xcode Cloud-created build.
- [ ] Update `docs/ios-release.md`, secrets setup, troubleshooting, and rollback instructions.

## Rollout and rollback

1. Commit and stabilize the native iOS project while leaving GitHub signing authoritative.
2. Run non-distributing Xcode Cloud archives in parallel for several commits.
3. Enable internal TestFlight distribution in Xcode Cloud for a tagged candidate.
4. Keep the GitHub signing job disabled but recoverable for the initial observation period.
5. Remove obsolete GitHub signing secrets only after the cloud release and both promotion paths are
   proven.

Rollback consists of disabling the Xcode Cloud tag workflow and restoring the existing GitHub
`build-and-upload` job. Never let both paths upload the same version/build number: App Store Connect
will reject or ambiguously identify duplicates, and the release policy requires one immutable build.

## Open decisions

- [ ] Is committing and maintaining `ios/` acceptable for this Expo project?
- [ ] Should Xcode Cloud be used only for release archives, or also for pull-request/native build
      checks?
- [ ] Should tag changes trigger Xcode Cloud directly, or should GitHub call the Build Runs API after
      verification?
- [ ] How will release IPA/archive/dSYM artifacts be retained beyond Xcode Cloud's 30-day window?
- [ ] Should the existing `X.Y.Z` build-number convention remain, or migrate to a monotonically
      increasing numeric build number with an explicit tag-to-build mapping?
- [ ] Which Xcode/macOS version should be pinned for Expo SDK 55, and how will upgrades be tested?
- [ ] How long should the GitHub-signed rollback path be retained?

## Definition of done

- The canonical Git tag maps to exactly one successful Xcode Cloud run and one processed App Store
  Connect build.
- GitHub performs all repository verification before the candidate tag is pushed.
- GitHub stores no distribution certificate or provisioning profile.
- Xcode Cloud owns archive, signing, and initial internal TestFlight distribution.
- Candidate metadata records the tag, source commit, marketing version, build number, Xcode Cloud
  run ID, App Store Connect build ID, and durable artifact identity.
- External TestFlight and production promotion use the same build without rebuilding or uploading.
- Artifact retention and rollback procedures are documented and tested.
