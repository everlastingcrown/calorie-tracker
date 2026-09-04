# iOS releases with GitLab CI

The supported iOS release path mirrors the Android build-once flow:

```text
ios-vX.Y.Z tag -> verify -> unsigned archive -> sign/export once -> TestFlight -> GitLab release notes
```

The pipeline lives in `.gitlab-ci.yml`. Release tags publish to TestFlight. A manually started
pipeline on the default branch is always a dry-run: it builds and signs the same IPA and asks App
Store Connect to validate it, but does not upload it.

## Runner and project prerequisites

Register a trusted GitLab macOS runner with the `macos` tag. It needs:

- Xcode with the iOS SDK and command-line tools selected;
- Node.js 24 and npm;
- enough disk space for Expo prebuild, an Xcode archive, and the exported IPA;
- network access to npm and App Store Connect.

The generated Expo workspace and scheme default to `ios/CalorieTracker.xcworkspace` and
`CalorieTracker`. Set `IOS_SCHEME` as a GitLab CI/CD variable if the generated scheme changes.
`IOS_BUNDLE_IDENTIFIER` defaults to `com.github.everlastingcrown.calorietracker` and must match the
App Store record and provisioning profile.

Configure these GitLab CI/CD variables as **protected** and **masked** where GitLab permits it:

| Variable                           | Purpose                                                  |
| ---------------------------------- | -------------------------------------------------------- |
| `IOS_SIGNING_CERTIFICATE_BASE64`   | Base64-encoded Apple Distribution `.p12`                 |
| `IOS_SIGNING_CERTIFICATE_PASSWORD` | Password used when exporting that `.p12`                 |
| `IOS_PROVISIONING_PROFILE_BASE64`  | Base64-encoded App Store distribution `.mobileprovision` |
| `IOS_TEAM_ID`                      | Apple Developer team identifier                          |
| `APP_STORE_CONNECT_API_KEY_ID`     | App Store Connect API key ID                             |
| `APP_STORE_CONNECT_API_ISSUER_ID`  | App Store Connect API issuer ID                          |
| `APP_STORE_CONNECT_API_KEY_BASE64` | Base64-encoded `AuthKey_<key-id>.p8` contents            |

Protect `ios-v*` tags so only release owners can create them and protected variables are available.
The API key needs permission to upload builds. The certificate and profile are installed only in a
temporary job keychain; the job cleanup removes that keychain and the exact installed profile.

## Dry-run

From **Build > Pipelines > New pipeline** in GitLab:

1. Select the default branch.
2. Set `IOS_RELEASE_TAG` to the proposed canonical tag, such as `ios-v1.0.0`.
3. Run the pipeline.

The `resolve_candidate` job verifies that the proposed tag matches the semantic version implied by
conventional commits since the previous reachable `ios-v*` tag. The dry-run then runs lint,
formatting, type checking, unit tests, web export, Expo iOS prebuild, archive, signing, IPA export,
checksum recording, and App Store Connect validation. It deliberately stops before TestFlight
upload and does not create a GitLab Release.

Use the dry-run as the signing and upload-path smoke test after changing Xcode, runner, certificate,
profile, App Store Connect credentials, or this pipeline. Keep the successful pipeline URL with the
release evidence.

## Release

Create an annotated tag on a commit reachable from the GitLab default branch and push it to the
GitLab mirror:

```sh
git fetch gitlab main --tags
git tag --annotate ios-v1.0.0 --message "iOS 1.0.0" gitlab/main
git push gitlab refs/tags/ios-v1.0.0
```

The tag must be canonical SemVer and must match the shared conventional-commit bump calculation.
The first iOS release is `1.0.0`; afterward, breaking changes bump major, `feat` bumps minor, and
`fix` bumps patch. Notes-only commits do not create a release.

The pipeline exports exactly one signed IPA named
`calorie-tracker-ios-<version>.ipa`, records its SHA-256 and source commit in
`ios-candidate.json`, preserves version-matched dSYMs, uploads that IPA to TestFlight, and creates a
GitLab Release from the generated notes. Job artifacts are retained for 14 days. TestFlight remains
the durable candidate; rebuilds are not a promotion mechanism.

If App Store Connect has already accepted a build number, fix the issue and create the next patch
release. Do not move or recreate a release tag. The iOS build number uses the same three-part value as the release SemVer, so every release version has a stable, App Store-compatible build identifier.

## Shared release code

Android and iOS use `scripts/release/releaseCommon.js` for canonical tag parsing, conventional-commit
classification, semantic version bumps, release-note sections, and artifact SHA-256 calculation.
Platform wrappers retain the existing Android outputs and provide GitHub links for Android or GitLab
links for iOS, avoiding pipeline-specific copies of release policy.
