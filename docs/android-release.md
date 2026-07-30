# Android Google Play releases

Android Google Play releases are built, signed, and uploaded from GitHub Actions.
They do not use EAS Cloud.

## Release tags

Release tags have this shape:

```text
android-<channel>-v<major>.<minor>.<patch>
```

The beta channel is active today. For example, pushing
`android-beta-v1.2.3` builds version `1.2.3` and uploads it to Google Play's
`beta` track:

```sh
git tag android-beta-v1.2.3
git push origin android-beta-v1.2.3
```

Versions must be canonical, stable [Semantic Versioning](https://semver.org/)
versions. Prerelease and build suffixes are not accepted because the channel is
already represented in the tag prefix. The workflow validates versions with the
standard `semver` npm package.

The tag parser already maps `android-production-v1.2.3` to the Play
`production` track and reserves a version code one greater than the corresponding
beta build. Production tags are not workflow triggers yet. Adding production
requires extending the trigger and release approval policy, not changing the tag
or version-code design.

Do not reuse or move a release tag. Create a new patch version for another build.

## Dry run

Pull requests that change the release workflow or its build inputs automatically
run an end-to-end dry run with the sample tag `android-beta-v1.0.0`. The job
creates a temporary signing key, builds the release AAB, and uploads the workflow
artifact without reading release secrets or publishing to Google Play.

After the workflow is on the default branch, it can also be run manually with a
different tag and `dry_run` enabled:

```sh
gh workflow run release-android.yml \
  -f release_tag=android-beta-v1.0.0 \
  -f dry_run=true
```

The manual dry run follows the same build path as the pull-request check.

## One-time setup

A repository administrator must configure these GitHub Actions secrets:

- `ANDROID_UPLOAD_KEYSTORE_BASE64`
- `ANDROID_UPLOAD_STORE_PASSWORD`
- `ANDROID_UPLOAD_KEY_ALIAS`
- `ANDROID_UPLOAD_KEY_PASSWORD`
- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`

The service account must be authorized in Google Play Console for
`com.github.everlastingcrown.calorietracker`, and Google Play requires the app's
initial upload to be completed manually before API publishing works. These are
one-time out-of-band setup steps. Never commit the keystore, passwords, or
service-account JSON.

## Failed release

The workflow fails before publishing when the tag or credentials are invalid. If
the AAB build or Play upload fails, inspect the failed run, fix the cause, and
release a new patch version:

```sh
gh run list --workflow release-android.yml --limit 5
gh run view <run-id> --log-failed
```
