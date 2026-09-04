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

## Manual validation

From **Actions > Build iOS candidate > Run workflow**:

1. Select branch `main`.
2. Enter the proposed canonical tag, such as `ios-v1.0.0`.
3. Approve the `app-store-connect` environment if prompted.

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

## Shared release code

Android and iOS use `scripts/release/releaseCommon.js` for canonical tag parsing,
conventional-commit classification, semantic version bumps, release-note rendering, and SHA-256
artifact identity. Platform wrappers add only Android version-code and iOS build/signing details.
