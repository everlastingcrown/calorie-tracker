# Android releases: build once and promote

The only supported Google Play release path is:

```text
android-vX.Y.Z tag -> internal -> alpha (closed) -> beta (open) -> production
```

GitHub Actions runs Expo prebuild locally, builds and signs one AAB with Gradle,
and uploads it to Play internal testing. Every later step changes Play track
metadata and references that same bundle and version code. Promotion never
downloads, rebuilds, signs, or re-uploads the AAB. Expo Cloud and EAS Build are
not part of this process.

## Create a candidate

Run **Create Android release** from the Actions tab on `main`. Leave `dry_run`
enabled first to review the selected version, bump evidence, and draft release
notes in the workflow summary. Re-run with `dry_run` disabled to create the
annotated tag and GitHub pre-release. The workflow scans commits since the latest
reachable `android-v*.*.*` tag: breaking changes select a major bump, `feat`
selects minor, and `fix` selects patch. The first Android release is `1.0.0`.

Configure the repository secret `ANDROID_RELEASE_TOKEN` with a fine-grained
personal access token limited to this repository and **Contents: Read and
write**. GitHub suppresses workflow runs caused by pushes made with the built-in
`GITHUB_TOKEN`, so this dedicated token is what allows the new tag to trigger
**Build Android candidate**. Dry runs do not use the token.

For recovery only, start from a commit that belongs to `main`, choose a version
whose derived code is greater than every version code already registered in
Play, then create an immutable tag:

```sh
git switch main
git pull --ff-only
git tag android-v1.2.3
git push origin android-v1.2.3
```

The automated workflow is the supported release path; the commands above are a
manual fallback. The tag is the release-time source of truth. Do not change
`expo.version` or `expo.android.versionCode` in `app.json` just to cut a release.
The repository's custom parser accepts only canonical
`android-v<major>.<minor>.<patch>` tags; it uses the `semver` npm library for
validation, but this is not the `semantic-release` package.

The Android version code is channel-independent:

```text
major * 10,000,000 + minor * 10,000 + patch * 10 + 1
```

Minor and patch components must be at most 999, and the result must not exceed
Android's signed 32-bit limit (`2100000000`). For example, every track uses
version code `10020031` for version `1.2.3`.

The candidate workflow verifies that the tagged commit belongs to `main`, then
runs lint, format checking, type checking, Jest, and a web export. It performs a
clean local `npx expo prebuild`, restores the upload key, builds one ARM64 release
AAB, and records the commit SHA, AAB SHA-256, version, version code, and workflow
run in `android-candidate.json`. The AAB and metadata are retained as a workflow
artifact for auditing, while the bundle itself is uploaded only to `internal`.

Release builds enable R8 minification and resource shrinking (see
`enableMinifyInReleaseBuilds` in `app.json`). R8 emits a deobfuscation mapping at
`android/app/build/outputs/mapping/release/mapping.txt`. Google Play ingests that
mapping automatically from the signed AAB (AGP 4.1+), so no separate Play upload
is needed for the normal candidate path. The candidate workflow also archives the
version-matched `mapping.txt` in the immutable candidate artifact beside the AAB
and metadata, and records its SHA-256 in `android-candidate.json` and the job
summary. That archive is for local ReTrace and any future third-party crash
reporting; it is not required by Play. The workflow fails the candidate when R8
is enabled but the mapping file is missing, so an obfuscated release can never be
promoted without its deobfuscation mapping.

Both candidate build jobs use `setup-gradle` enhanced caching. Manual dry builds
and tag builds can restore and save Gradle User Home entries; pull-request builds
remain read-only if that trigger is re-enabled. Enhanced caching keys exact
entries by runner OS, job, workflow, and commit SHA, then restores compatible
entries across the two candidate jobs. The commit SHA covers the checked-in
Gradle wrapper source, Expo/app build configuration, config plugins, and npm
dependency lockfile that deterministically produce the native project. Cache
restore happens only after `expo prebuild --clean`: the generated `android/`
project is recreated on every run and is never cached. A successful run's
`Setup Gradle` job summary records restored and saved cache entries; rerunning
the same immutable tag should report an exact cache match.

Pull requests affecting the release path and manual dispatches of
`release-android.yml` run an isolated dry build with a temporary key. Dry builds
cannot access `play-internal`, signing secrets, OIDC credentials, or Play.

Never move or reuse a candidate tag. If a build or upload fails after Play has
accepted the version code, fix the issue and create a new patch release.

## Promote and control rollout

Dispatch `promote-android.yml` with a canonical version such as `1.2.3` and one
action:

| Action                      | Required state              | Result                       |
| --------------------------- | --------------------------- | ---------------------------- |
| `promote_closed`            | version on `internal`       | copy to `alpha`              |
| `promote_open`              | version on `alpha`          | copy to `beta`               |
| `promote_production_staged` | version on `beta`           | production at 10%            |
| `promote_production_full`   | version on `beta`           | production immediately 100%  |
| `advance_25`                | production at 10%           | production at 25%            |
| `advance_50`                | production at 25%           | production at 50%            |
| `complete_100`              | production at 50%           | production at 100%           |
| `halt`                      | active rollout at 10/25/50% | halt at the current fraction |
| `resume`                    | halted rollout at 10/25/50% | resume at the same fraction  |

Example:

```sh
gh workflow run promote-android.yml -f version=1.2.3 -f action=promote_closed
gh workflow run promote-android.yml -f version=1.2.3 -f action=promote_open
gh workflow run promote-android.yml -f version=1.2.3 -f action=promote_production_staged
gh workflow run promote-android.yml -f version=1.2.3 -f action=advance_25
```

Use `promote_production_full` only as an explicitly approved override, including
when Play does not allow a staged first production release. Normal releases must
follow 10% -> 25% -> 50% -> 100%.

Before committing a Play edit, the publisher client derives the expected code
from the version, verifies the required source track, and copies the existing
release name and localized notes. A new candidate or non-production promotion
replaces the previous release on its destination track. Production
promotion refuses to replace an active or halted rollout for a different version.
A stale Play edit is rejected rather than retried against changed state. All
candidate uploads and promotions share one application-wide GitHub Actions
concurrency group.

While the Play application itself is still in draft status, Google accepts only
draft releases. The publisher detects that API response and retries `internal`
and `alpha` writes as draft releases so the pre-review setup can continue. It
does not apply that fallback to `beta` or `production`; those actions fail with
an error directing the maintainer to graduate the application first. Once the
application is no longer in draft, every action retains its normal completed or
staged release status.

## One-time GitHub environment setup

Create these GitHub Environments:

| Environment       | Required reviewers    | Wait timer | Allowed deployment refs | Credentials                                   |
| ----------------- | --------------------- | ---------- | ----------------------- | --------------------------------------------- |
| `play-internal`   | none                  | none       | tag `android-v*`        | testing publisher plus upload-signing secrets |
| `play-closed`     | none                  | none       | branch `main`           | testing publisher                             |
| `play-open`       | repository owner only | none       | branch `main`           | testing publisher                             |
| `play-production` | repository owner only | none       | branch `main`           | production-capable publisher                  |

Configure these in **Settings > Environments > _environment_ > Deployment
protection rules**. Choose **Selected branches and tags**, then add the rule with
the stated ref type: **Tag** `android-v*` for `play-internal`, and **Branch**
`main` for every promotion environment. GitHub evaluates this policy against the
workflow run's `GITHUB_REF`; do not add tag rules to `play-closed`, `play-open`,
or `play-production`.

For `play-open` and `play-production`, configure exactly one required approval.
Do **not** enable **Prevent self-review**: the sole maintainer who dispatches the
workflow must be able to approve it. Do not require a second person, and do not
disable **Allow administrators to bypass configured protection rules** while the
repository has one maintainer. Do not configure custom deployment protection
rules. These settings preserve both the normal approval path and an emergency
recovery path without locking out the owner.

Set these environment secrets in all four environments, using the appropriate
publisher identity for each:

- `GCP_WORKLOAD_IDENTITY_PROVIDER`
- `GCP_PLAY_SERVICE_ACCOUNT`

Additionally, only `play-internal` receives these environment secrets:

- `ANDROID_UPLOAD_KEYSTORE_BASE64`
- `ANDROID_UPLOAD_STORE_PASSWORD`
- `ANDROID_UPLOAD_KEY_ALIAS`
- `ANDROID_UPLOAD_KEY_PASSWORD`

Never put signing secrets in the closed, open, or production environments.

## Google OIDC and Play setup

This is a one-time setup. Use GitHub OIDC with Google Workload Identity
Federation; do not create or store a service-account JSON key. Replace
`PROJECT_ID` and `PROJECT_NUMBER` below with the selected Google Cloud project.
Obtain the project number with:

```sh
gcloud projects describe PROJECT_ID --format='value(projectNumber)'
```

### Bootstrap the application in Play Console

In Play Console, create the application with package name
`com.github.everlastingcrown.calorietracker`. Complete the required initial app
setup, including the store listing and App content declarations that apply to the
release. Upload the first signed AAB manually to **Testing > Internal testing**.
This establishes the application and Play App Signing before API publishing is
used; it is a one-time platform bootstrap, not an alternate release path.

For a new personal Play developer account, Google requires a closed test with at
least 12 opted-in testers for 14 continuous days before production access can be
requested. Follow the current requirements shown in Play Console.

### Create the Google Cloud publisher identities

Create or select a dedicated Google Cloud project, enable **Google Play
Developer API**, then create two service accounts. Do not create keys for either
identity:

```sh
gcloud services enable androidpublisher.googleapis.com --project=PROJECT_ID

gcloud iam service-accounts create play-publisher-nonprod \
  --project=PROJECT_ID \
  --display-name="Play publisher (non-production)"

gcloud iam service-accounts create play-publisher-production \
  --project=PROJECT_ID \
  --display-name="Play publisher (production)"
```

```text
play-publisher-nonprod@PROJECT_ID.iam.gserviceaccount.com
play-publisher-production@PROJECT_ID.iam.gserviceaccount.com
```

The non-production account publishes the `internal`, `alpha` (closed), and
`beta` (open) tracks. The production account publishes only the `production`
track.

In Play Console, open this app's **Users and permissions** page and invite both
service-account email addresses, scoped to this app only. Grant:

| Service account | Play Console permission                                             |
| --------------- | ------------------------------------------------------------------- |
| non-production  | **Release apps to testing tracks**                                  |
| production      | **Release to production, exclude devices and use Play app signing** |

Do not grant Play Console Admin. Only add **Manage testing tracks and edit tester
lists** to the non-production identity if automation will actually change tester
configuration; the release workflows do not need it.

### Create the GitHub OIDC provider

Authenticate `gcloud` as a project administrator, then create a global workload
identity pool and an OIDC provider for GitHub Actions:

```sh
gcloud iam workload-identity-pools create github-actions \
  --project=PROJECT_ID \
  --location=global \
  --display-name="GitHub Actions"

gcloud iam workload-identity-pools providers create-oidc calorie-tracker \
  --project=PROJECT_ID \
  --location=global \
  --workload-identity-pool=github-actions \
  --display-name="calorie-tracker GitHub Actions" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.event_name=assertion.event_name,attribute.ref=assertion.ref,attribute.environment=assertion.environment,attribute.workflow_ref=assertion.workflow_ref" \
  --attribute-condition="attribute.repository == 'everlastingcrown/calorie-tracker' && ((attribute.event_name == 'push' && attribute.ref.startsWith('refs/tags/android-v') && attribute.environment == 'play-internal' && attribute.workflow_ref.startsWith('everlastingcrown/calorie-tracker/.github/workflows/release-android.yml@refs/tags/android-v')) || (attribute.event_name == 'workflow_dispatch' && (attribute.environment == 'play-closed' || attribute.environment == 'play-open' || attribute.environment == 'play-production') && attribute.workflow_ref == 'everlastingcrown/calorie-tracker/.github/workflows/promote-android.yml@refs/heads/main'))"
```

The Workload Identity Provider must trust this repository and the specific
workflow file, permitting both:

- a `push` whose ref starts with `refs/tags/android-v` and whose environment is
  `play-internal`, with `workflow_ref` beginning with
  `everlastingcrown/calorie-tracker/.github/workflows/release-android.yml@refs/tags/android-v`;
- a `workflow_dispatch` whose environment is `play-closed`, `play-open`, or
  `play-production`, with `workflow_ref` equal to
  `everlastingcrown/calorie-tracker/.github/workflows/promote-android.yml@refs/heads/main`.

Map the GitHub `repository`, `event_name`, `ref`, `environment`, and
`workflow_ref` OIDC claims and enforce those restrictions in the provider
attribute condition. Bind each environment to exactly its selected service
account, rather than granting the whole pool access:

```sh
for environment in play-internal play-closed play-open; do
  gcloud iam service-accounts add-iam-policy-binding \
    play-publisher-nonprod@PROJECT_ID.iam.gserviceaccount.com \
    --project=PROJECT_ID \
    --role=roles/iam.workloadIdentityUser \
    --member="principalSet://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github-actions/attribute.environment/$environment"
done

gcloud iam service-accounts add-iam-policy-binding \
  play-publisher-production@PROJECT_ID.iam.gserviceaccount.com \
  --project=PROJECT_ID \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github-actions/attribute.environment/play-production"
```

Finally, set these **environment secrets** in GitHub:

| GitHub environment | `GCP_PLAY_SERVICE_ACCOUNT`                                     |
| ------------------ | -------------------------------------------------------------- |
| `play-internal`    | `play-publisher-nonprod@PROJECT_ID.iam.gserviceaccount.com`    |
| `play-closed`      | `play-publisher-nonprod@PROJECT_ID.iam.gserviceaccount.com`    |
| `play-open`        | `play-publisher-nonprod@PROJECT_ID.iam.gserviceaccount.com`    |
| `play-production`  | `play-publisher-production@PROJECT_ID.iam.gserviceaccount.com` |

Set `GCP_WORKLOAD_IDENTITY_PROVIDER` in all four environments to:

```text
projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github-actions/providers/calorie-tracker
```

The workflows request `id-token: write`, and Google's auth action writes
short-lived Application Default Credentials consumed by the official `googleapis`
Android Publisher client.

Allow time for Play Console permission changes to propagate before the first
automated upload. The next candidate tag then uploads to internal testing; the
promotion workflow moves that same version code through the remaining tracks.

## Recovery and audit

Inspect failures without rebuilding an accepted candidate:

```sh
gh run list --workflow release-android.yml --limit 5
gh run list --workflow promote-android.yml --limit 5
gh run view <run-id> --log-failed
```

For promotion failures, rerun the same action after correcting permissions or
track state; it will reference the bundle already stored by Play. For candidate
build or upload failures, use a new patch tag if Play may have accepted the code.
Compare the workflow artifact's `android-candidate.json` with the run summary and
Play Console before each promotion.

## Isolated hotfix from a released tag

Create a maintenance branch from `android-v1.2.3`, apply only the patch and
explicitly required build compatibility changes, and review a PR targeting that
maintenance branch. Never merge main into the branch. Forward-port the fix to main
in a separate PR when applicable.

Preview using the creation workflow on main (normal releases retain their existing
PAT/tag-push route and conventional-commit version calculation):

```sh
gh workflow run create-android-release.yml --ref main \
  -f mode=hotfix -f dry_run=true \
  -f base_tag=android-v1.2.3 -f source_ref=maintenance/android-1.2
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
gh workflow run create-android-release.yml --ref main \
  -f mode=hotfix -f dry_run=false \
  -f base_tag=android-v1.2.3 -f source_ref=maintenance/android-1.2 \
  -f release_version=1.2.4 -f expected_source_sha=FULL_PREVIEW_SHA
```

Publication rejects a moved branch, creates a new annotated platform tag and GitHub
prerelease, then dispatches `release-android.yml` on main
with `action=publish_hotfix`. Only the tag push uses `ANDROID_RELEASE_TOKEN`, whose owner must be allowed
to create protected release tags and have Contents write permission. Release creation
and dispatch use `GITHUB_TOKEN` with Contents write and Actions write permissions. Before publication, remove the
`push` trigger from `.github/workflows/release-android.yml` **on the maintenance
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

For non-publishing candidate validation, dispatch `release-android.yml` on main
with `action=validate`, `release_tag`, and (for a hotfix) `base_tag`. Validation
resolves the requested tag rather than the dispatch commit. Candidate validation
can run native builds, so do not dispatch it while operating under a no-build
restriction.

If publication partially fails, retain the tag. Inspect the existing candidate
runs and store state before recovery. Recreate a missing GitHub prerelease using
the retained tag and reviewed notes if necessary, then dispatch exactly that tag:

```sh
gh workflow run release-android.yml --ref main \
  -f action=publish_hotfix -f release_tag=android-v1.2.4 \
  -f base_tag=android-v1.2.3 -f expected_source_sha=FULL_PREVIEW_SHA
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

Google Play caps version codes at **2,100,000,000**. The deterministic SemVer encoding and its minor/patch limits remain unchanged.

Policy inspection on November 3, 2026 found `play-internal` permits only the
`android-v*.*.*` tag pattern. Hotfix publication is blocked there until the release
owner approves and adds the `main` branch entry. No policy was changed by this work.
