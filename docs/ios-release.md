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

### One-time certificate and profile setup from Linux

The repository scripts perform the local cryptographic work on Linux. They do not sign in to Apple,
change GitHub secrets, or create Apple resources. Install Bash, OpenSSL, and GNU coreutils first (on
Ubuntu/Debian: `sudo apt-get install openssl coreutils`). Run the commands from the repository root.
All generated material is written below the gitignored `build/` directory with owner-only
permissions.

1. Choose a strong password for the private key and eventual `.p12`. Supplying it through the
   environment keeps it out of command history; omitting it makes the script prompt on a terminal.
   Generate the encrypted private key and CSR:

   ```sh
   export IOS_SIGNING_CERTIFICATE_PASSWORD='choose-a-strong-password'
   scripts/ios-release/generate-signing-request.sh \
     --common-name 'Release Owner Name' \
     --email 'apple-account@example.com'
   ```

   Back up `build/ios-release/signing-request/apple-distribution-private-key.pem` securely. Never
   upload or commit it. Losing it makes the issued certificate unusable. Upload only
   `apple-distribution.csr` in the next step.

2. Manually use Apple Developer **Certificates, Identifiers & Profiles** to confirm the App ID is
   `com.github.everlastingcrown.calorietracker` with the capabilities generated by `app.json`.
   Create an **Apple Distribution** certificate by uploading the generated CSR, then download the
   issued `.cer` file. There is no Keychain Access or macOS requirement for this process.

3. In the same Apple console, manually create an **App Store Connect** distribution provisioning
   profile for that App ID and newly issued certificate, then download the `.mobileprovision` file.
   Record the Apple team ID shown by the console.

4. Manually create an App Store Connect API key with App Manager access and download its one-time
   `AuthKey_<key-id>.p8` file. Record its key ID and issuer ID. The key needs access to builds,
   TestFlight groups, beta review, App Store versions, and review submissions.

5. Package and validate the downloaded material on Linux. Replace the example paths and team ID:

   ```sh
   scripts/ios-release/package-release-secrets.sh \
     --private-key build/ios-release/signing-request/apple-distribution-private-key.pem \
     --certificate ~/Downloads/distribution.cer \
     --profile ~/Downloads/calorie-tracker.mobileprovision \
     --api-key ~/Downloads/AuthKey_KEY_ID.p8 \
     --team-id ABCDE12345 \
     --bundle-id com.github.everlastingcrown.calorietracker
   ```

   The script verifies that the certificate matches the private key, is an Apple Distribution
   certificate, the signed provisioning profile contains the expected team/application identifier,
   and the API key is a readable private key. It packages the certificate with OpenSSL's legacy
   PKCS#12 interoperability encoding because Apple Security can reject OpenSSL 3's default
   SHA-256/PBES2 encoding. In that case, `security import` misleadingly reports a MAC verification
   failure and suggests that the password is wrong. This changes only the password-protected
   transport encoding consumed by the macOS runner; it does not create or select a legacy Apple
   signing certificate. The script then creates:

   | File in `build/ios-release/secrets/`   | GitHub environment secret          |
   | -------------------------------------- | ---------------------------------- |
   | `IOS_SIGNING_CERTIFICATE_BASE64.txt`   | `IOS_SIGNING_CERTIFICATE_BASE64`   |
   | `IOS_PROVISIONING_PROFILE_BASE64.txt`  | `IOS_PROVISIONING_PROFILE_BASE64`  |
   | `APP_STORE_CONNECT_API_KEY_BASE64.txt` | `APP_STORE_CONNECT_API_KEY_BASE64` |

6. Manually set those three file contents, the `.p12` password, team ID, API IDs, app ID, and group
   ID in the protected GitHub Environments described above. Do not paste a filename in place of its
   contents. After verifying the environment configuration, securely remove the local
   `build/ios-release/secrets/` output and unset the shell value:

   ```sh
   unset IOS_SIGNING_CERTIFICATE_PASSWORD
   ```

7. In App Store Connect **TestFlight > Groups**, manually configure an internal group with automatic
   distribution so a processed upload reaches internal testers. Create the external group and copy
   its resource ID into `APP_STORE_CONNECT_EXTERNAL_GROUP_ID`. Complete beta app description and
   review contact fields before the first external promotion.

Repeat the generation and packaging flow before the distribution certificate or provisioning
profile expires. Do not reuse the old private key unless intentionally renewing against that key.

### Troubleshooting PKCS#12 import

If the **Restore signing certificate and provisioning profile** step reports `MAC verification
failed during PKCS12 import`, first rerun `package-release-secrets.sh` from the current repository
revision and replace both `IOS_SIGNING_CERTIFICATE_BASE64` and
`IOS_SIGNING_CERTIFICATE_PASSWORD` in the `app-store-connect-internal` environment. A bundle created
by an older version of the script may use OpenSSL 3's incompatible default encoding even when the
password is correct. Repackaging does not require a new certificate, CSR, provisioning profile, or
App Store Connect API key.

To distinguish an incorrect password from an encoding problem without extracting the private key,
verify the locally generated secret on Linux:

```sh
read -r -s -p 'PKCS12 password: ' IOS_SIGNING_CERTIFICATE_PASSWORD
echo
export IOS_SIGNING_CERTIFICATE_PASSWORD
openssl pkcs12 \
  -legacy \
  -in <(base64 --decode build/ios-release/secrets/IOS_SIGNING_CERTIFICATE_BASE64.txt) \
  -passin env:IOS_SIGNING_CERTIFICATE_PASSWORD \
  -info \
  -noout
unset IOS_SIGNING_CERTIFICATE_PASSWORD
```

A successful command confirms that the password matches the local bundle. Do not paste passwords,
private keys, decoded PKCS#12 files, or Base64 secret values into issues or workflow logs.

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

## Reproduce a device archive locally on macOS

`scripts/ios-release/build-local-archive.sh` reproduces the release workflow's clean iPhone-device
archive on a Mac with Xcode installed. It runs `npm ci`, a clean Expo iOS prebuild, and the same
version stamping and `xcodebuild archive` command used by the workflow. It verifies the archived
app's `CFBundleShortVersionString` and `CFBundleVersion` before returning. This is useful for
investigating an unexpectedly slow archive: `runXcodebuildQuiet.sh` intentionally suppresses normal compiler output, but retains
the complete diagnostic log in the chosen output directory.

The unsigned mode is the safe default and closely reproduces the compilation cost without requiring
Apple credentials or producing an installable IPA:

```sh
scripts/ios-release/build-local-archive.sh \
  --unsigned \
  --version 1.0.0 \
  --build-number 1 \
  --output-dir build/ios-local-unsigned
```

The signed mode also mirrors the workflow's manual App Store signing and IPA export. Supply local
paths to an Apple Distribution `.p12` and the matching App Store provisioning profile; use the same
certificate, profile, team ID, version, and build number as the candidate being investigated.
The password is read only from the environment. Do not use a shell argument, add it to a file, or
paste GitHub secret values into a terminal command.

```sh
read -r -s -p 'Distribution certificate password: ' IOS_SIGNING_CERTIFICATE_PASSWORD
echo
export IOS_SIGNING_CERTIFICATE_PASSWORD

scripts/ios-release/build-local-archive.sh \
  --signed \
  --version 1.0.0 \
  --build-number 1 \
  --team-id ABCDE12345 \
  --certificate /secure/path/distribution.p12 \
  --profile /secure/path/calorie-tracker.mobileprovision \
  --output-dir build/ios-local-signed

unset IOS_SIGNING_CERTIFICATE_PASSWORD
```

The script creates a temporary keychain, adds the profile only while required, and removes both when
it exits. It does not contact App Store Connect, validate the IPA with Apple, upload it, create a
GitHub artifact, or change GitHub caches. The resulting archive, IPA, and full Xcode archive log
remain under `--output-dir`. Treat the IPA and its embedded signing material as release-sensitive.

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

1. Run **Actions > Create iOS release** on `main` with `dry_run` enabled. The workflow selects the
   semantic version bump from conventional commits since the latest reachable `ios-vX.Y.Z` tag and
   calculates the next tag automatically. Review the generated bump evidence and notes in the run
   summary.
2. Re-run with `dry_run` disabled. The workflow recalculates the tag from the current `main`, so
   confirm its preview still matches. The `IOS_RELEASE_TOKEN` repository secret
   must be a fine-grained PAT for this repository with **Contents: Read and write**; GitHub's built-in
   token cannot trigger the downstream tag workflow.
3. Approve `app-store-connect-internal` if prompted. The tag-triggered workflow verifies, signs,
   exports, validates, and uploads one IPA to TestFlight, then updates the GitHub pre-release with the
   IPA, dSYMs, and `ios-candidate.json`.

The generated tag is canonical SemVer and matches the conventional-commit calculation. Never move or
reuse a candidate tag. If App Store Connect consumed the build number, fix forward with a new patch
release.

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

## Isolated hotfix from a released tag

Create a maintenance branch from `ios-v1.2.3`, apply only the patch and
explicitly required build compatibility changes, and review a PR targeting that
maintenance branch. Never merge main into the branch. Forward-port the fix to main
in a separate PR when applicable.

Preview using the creation workflow on main (normal releases retain their existing
PAT/tag-push route and conventional-commit version calculation):

```sh
gh workflow run create-ios-release.yml --ref main \
  -f mode=hotfix -f dry_run=true \
  -f base_tag=ios-v1.2.3 -f source_ref=maintenance/ios-1.2
```

Review the full source SHA, base, complete changed commit list, notes, new tag,
and store identity in the summary. Default selection is the next unused patch on
the base major/minor line. All platform release tags reserve their versions,
including prereleases. The version must advance the entire platform release
history. If a newer release prevents an old-line patch, preview again with
`-f release_version=2.0.1` (or another higher compatible label) for that same old
source. This changes the label, not the application source. Lower maintenance
versions are not installable downgrades.

Publish only after review, supplying both the preview version and full 40-character
source SHA:

```sh
gh workflow run create-ios-release.yml --ref main \
  -f mode=hotfix -f dry_run=false \
  -f base_tag=ios-v1.2.3 -f source_ref=maintenance/ios-1.2 \
  -f release_version=1.2.4 -f expected_source_sha=FULL_PREVIEW_SHA
```

Publication rejects a moved branch, creates a new annotated platform tag and GitHub
prerelease, then dispatches `release-ios.yml` on main
with `action=publish_hotfix`. Only the tag push uses `IOS_RELEASE_TOKEN`, whose owner must be allowed
to create protected release tags and have Contents write permission. Release creation
and dispatch use `GITHUB_TOKEN` with Contents write and Actions write permissions. Before publication, remove the
`push` trigger from `.github/workflows/release-ios.yml` **on the maintenance
branch**, keeping `workflow_dispatch`. Commit that change and run a fresh preview
so the confirmed source SHA includes it. Publication checks this before creating
any tag: a PAT push must never start the historical candidate pipeline. Main keeps
its normal tag trigger; the explicit main dispatch is the single hotfix pipeline.
Dry runs use `GITHUB_TOKEN` and create no tag/release/store writes.
Never move, delete, reuse, or overwrite a published tag.

Candidate orchestration and release helpers come from main at a recorded SHA;
verification, dependencies, food assets, app configuration, native integration,
and build commands come from a separate checkout of the exact selected tag SHA.
Missing historical build integration fails with instructions to cherry-pick the
required compatibility changes onto the maintenance branch. No main application
files are overlaid. Metadata records source/base, orchestration SHA/run, release
identity, and artifact hashes. iOS archive keys include both immutable SHAs and
toolchain/configuration identity. Android uses its existing Gradle dependency
cache and builds from the selected source.

For non-publishing candidate validation, dispatch `release-ios.yml` on main
with `action=validate`, `release_tag`, and (for a hotfix) `base_tag`. Validation
resolves the requested tag rather than the dispatch commit. Candidate validation
can run native builds, so do not dispatch it while operating under a no-build
restriction.

If publication partially fails, retain the tag. Inspect the existing candidate
runs and store state before recovery. Recreate a missing GitHub prerelease using
the retained tag and reviewed notes if necessary, then dispatch exactly that tag:

```sh
gh workflow run release-ios.yml --ref main \
  -f action=publish_hotfix -f release_tag=ios-v1.2.4 \
  -f base_tag=ios-v1.2.3 -f expected_source_sha=FULL_PREVIEW_SHA
```

Do not rerun creation to manufacture another version automatically. If the build
identity was already uploaded, promote the existing candidate through the existing
protected environments instead of uploading it again. A consumed identity or a
newer store version fails with guidance to promote the existing artifact or create
a higher version. Store APIs expose current state, not a complete ledger of every
removed historical identity; the upload API remains authoritative. Do not retry a
store duplicate error with the same build identity.

All signing environments, release-owner gates, concurrency, and promotion stages
remain in force. Hotfix dispatch uses main, so the internal environment must allow
main in addition to the existing normal tag policy. Do not broaden deployment
policies automatically; have the release owner inspect/approve any necessary
policy adjustment. Native build compatibility for historical source remains
unverified until a separately authorized candidate build runs.

iOS keeps `CFBundleVersion` equal to the release version. Upload eligibility checks all available build identities and App Store versions; a matching App Store version must be editable, and production promotion requires an existing editable version plus the prior external-review approval.

Policy inspection on November 3, 2026 confirmed `app-store-connect-internal`
permits both the `main` branch and `ios-v*` tags; no policy change is needed for
main-dispatched hotfix uploads. No policy was changed by this work.
