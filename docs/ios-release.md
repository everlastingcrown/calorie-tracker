# iOS releases

The supported iOS release path builds once and promotes the same App Store Connect build:

```text
Create iOS release -> ios-vX.Y.Z tag -> internal TestFlight -> external TestFlight -> App Review
```

`.github/workflows/create-ios-release.yml` creates the immutable tag and pre-release.
`.github/workflows/release-ios.yml` builds the tag once, uploads it to internal TestFlight, and
provides explicit manual actions for external testing and production submission. Promotion jobs
query the already-processed build by its canonical version/build number; they never rebuild or
re-upload the IPA. Signed jobs run on GitHub's `macos-latest` runner. The pull-request dry-run
trigger remains commented out until the repository is public.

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

Create three protected GitHub Environments:

| Environment                    | Allowed ref                    | Approval               | Purpose                                                                |
| ------------------------------ | ------------------------------ | ---------------------- | ---------------------------------------------------------------------- |
| `app-store-connect-internal`   | branch `main` and tag `ios-v*` | optional               | signed validation and the initial TestFlight upload                    |
| `app-store-connect-external`   | branch `main`                  | release owner required | external group assignment and beta review submission                   |
| `app-store-connect-production` | branch `main`                  | release owner required | attach the tested build and submit the App Store version to App Review |

Configure them in **Settings > Environments > _environment_ > Deployment branches and tags**.
Do not allow tags in the external or production environments. Do not enable **Prevent self-review**
for a single-maintainer repository.

Add these environment secrets:

| Secret                                | Purpose                                                  |
| ------------------------------------- | -------------------------------------------------------- |
| `IOS_SIGNING_CERTIFICATE_BASE64`      | Base64-encoded Apple Distribution `.p12`                 |
| `IOS_SIGNING_CERTIFICATE_PASSWORD`    | Password for the `.p12`                                  |
| `IOS_PROVISIONING_PROFILE_BASE64`     | Base64-encoded App Store distribution `.mobileprovision` |
| `IOS_TEAM_ID`                         | Apple Developer team identifier                          |
| `APP_STORE_CONNECT_API_KEY_ID`        | App Store Connect API key ID                             |
| `APP_STORE_CONNECT_API_ISSUER_ID`     | App Store Connect API issuer ID                          |
| `APP_STORE_CONNECT_API_KEY_BASE64`    | Base64-encoded `AuthKey_<key-id>.p8`                     |
| `APP_STORE_CONNECT_APP_ID`            | Numeric/opaque App Store Connect app resource ID         |
| `APP_STORE_CONNECT_EXTERNAL_GROUP_ID` | External TestFlight beta group resource ID               |

Put all secrets except `APP_STORE_CONNECT_EXTERNAL_GROUP_ID` in all three environments. Put the
external group ID in both promotion environments. The profile must cover
`com.github.everlastingcrown.calorietracker`, and the API key needs App Manager access for builds,
TestFlight groups, beta review, App Store versions, and review submissions. Signing files are decoded
only into runner-temporary storage and removed at cleanup.

### One-time certificate and profile setup

1. In Apple Developer **Certificates, Identifiers & Profiles**, confirm the App ID is
   `com.github.everlastingcrown.calorietracker` with the capabilities generated by `app.json`.
2. Create an **Apple Distribution** certificate, install it in Keychain Access, export the certificate
   plus private key as a password-protected `.p12`, and base64-encode the file for
   `IOS_SIGNING_CERTIFICATE_BASE64`.
3. Create an **App Store Connect** distribution provisioning profile for that App ID and certificate,
   download it, and base64-encode it for `IOS_PROVISIONING_PROFILE_BASE64`.
4. Record the certificate password and Apple team ID in the matching secrets. Rotate both encoded
   files before they expire. Code-signing and profile creation remain manual by design.
5. In App Store Connect **TestFlight > Groups**, configure an internal group with automatic
   distribution so a processed upload reaches internal testers. Create the external group and copy
   its resource ID into `APP_STORE_CONNECT_EXTERNAL_GROUP_ID`. Complete beta app description and
   review contact fields before the first external promotion.

## Disabled pull-request smoke build

The commented pull-request trigger is retained for a future public-repository dry run. If enabled,
the `resolve`, `verify`, and `dry-build` jobs perform Expo prebuild, create an unsigned device
archive, ad-hoc sign its nested code and app, package an IPA, verify its signature and ZIP, and
record `ios-candidate.json`. The job neither creates a keychain, receives Apple secrets, nor
contacts App Store Connect. Its ad-hoc signature proves only that the bundle can be sealed; it does
not make the IPA installable on a device or eligible for App Store Connect.

## Simulator builds

Simulator builds are performed locally on macOS, not in GitHub Actions. The former hosted
simulator workflow has been removed. From a local checkout with
Xcode and dependencies installed, run `npm run ios` and select the required simulator in Xcode or
Expo. Local simulator tooling is intentionally outside the release pipeline.

## Manual validation

From **Actions > Build iOS candidate > Run workflow**:

1. Select branch `main` and action `validate`.
2. Enter the proposed canonical tag, such as `ios-v1.0.0`.
3. Leave **Build the iOS archive from scratch** disabled to reuse a compatible archive, or enable
   it to bypass both archive cache restore and save operations.
4. Approve the `app-store-connect-internal` environment if prompted.

The workflow verifies that the commit belongs to `main` and that the tag matches the shared
conventional-commit version calculation. It runs lint, formatting, type checking, tests, web export,
Expo prebuild, signed archive, IPA export, SHA-256 metadata generation, and App Store Connect
validation. TestFlight upload and GitHub Release creation are skipped.

## Create and upload the internal candidate

1. Run **Actions > Create iOS release** on `main` with `dry_run` enabled. Enter the expected
   version bump, canonical `ios-vX.Y.Z` tag, and any release-owner notes. Review the generated bump
   evidence and notes in the run summary.
2. Re-run with the same inputs and `dry_run` disabled. The `IOS_RELEASE_TOKEN` repository secret
   must be a fine-grained PAT for this repository with **Contents: Read and write**; GitHub's built-in
   token cannot trigger the downstream tag workflow.
3. Approve `app-store-connect-internal` if prompted. The tag-triggered workflow verifies, signs,
   exports, validates, and uploads one IPA to TestFlight, then updates the GitHub pre-release with the
   IPA, dSYMs, and `ios-candidate.json`.

The tag must be canonical SemVer and match the conventional-commit calculation. Never move or reuse a
candidate tag. If App Store Connect consumed the build number, fix forward with a new patch release.

## Promote the same build

Wait for App Store Connect to show the uploaded build as **Ready to Test** before promotion. Then run
**Actions > Build iOS candidate > Run workflow** from `main` with the same release tag:

| Action               | Required state                                         | Result                                                                                              |
| -------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `promote_external`   | internal smoke complete; beta metadata complete        | assigns the existing build to the configured external group and submits beta review                 |
| `promote_production` | external testing and the submission checklist complete | attaches the existing build to the matching editable App Store version and submits it to App Review |

Each dispatch is explicit and protected by its matching GitHub Environment. Do not approve production
until Apple has approved external beta review, external testing is complete, the App Store version
record for the exact version already exists, and all metadata/agreements are complete. Apple can still
reject either submission when required console metadata is missing; correct the metadata and rerun the
same promotion action. The publisher never downloads, rebuilds, signs, or uploads an IPA.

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
