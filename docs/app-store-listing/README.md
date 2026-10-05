# iOS App Store listing package

This directory is the versioned source of truth for Calorie Tracker's iOS App Store Connect listing.
It contains paste-ready English (U.S.) copy and the release-owner evidence checklist. It does **not**
claim that private App Store Connect fields are complete.

Start with the [App Store publishing guide](../release/app-store-publishing.md) for
account/signing setup, asset sizes, reuse decisions, and a completed review-packet example.

## Paste-ready files

- `description.txt` — iOS-specific product description; no Android, Health Connect, Google Drive, or
  iCloud-backup claims.
- `subtitle.txt` — subtitle within Apple's 30-character limit.
- `keywords.txt` — comma-separated keywords within Apple's 100-byte limit.
- `review-notes.txt` — no-login, Apple Health, denial, barcode fallback, database download, and
  reviewer test instructions.
- `screenshot-plan.md` — ordered final-candidate iPhone capture plan.
- `privacy-disclosures.md` — final-binary/SDK audit worksheet and App Privacy publication record.
- `submission-checklist.md` — all app-level, version-level, compliance, pricing, and review fields.

## Evidence rule

Create `evidence/ios-vX.Y.Z/` when preparing a real submission. Record the signed IPA SHA-256,
App Store Connect build number, metadata export or screenshots, privacy-manifest/SDK audit, live URL
checks, age-rating result, availability, and release setting. Do not commit credentials, reviewer
phone numbers, private addresses, API keys, certificates, profiles, or unredacted personal data.

The release owner must compare every value with the final uploaded binary. Source review cannot prove
what a compiled third-party SDK collects, and App Privacy answers apply at app level across supported
platforms. If the final binary or an integrated SDK differs, update these files and the live answers
before publishing.

## Current external gates

The following cannot be completed from the repository alone:

1. publish and verify the new support page after this change reaches `main`;
2. capture screenshots from the final production candidate on an iPhone display size accepted by
   App Store Connect;
3. inspect the final signed IPA and every embedded SDK/privacy manifest, then publish App Privacy;
4. enter private App Review contact details and confirm the account holder's copyright/legal name;
5. have the Account Holder/Admin declare DSA trader status and regulated-medical-device status;
6. choose territories, price, and release timing, then save/export proof from App Store Connect.

Apple references: [required properties](https://developer.apple.com/help/app-store-connect/reference/app-information/required-localizable-and-editable-properties),
[platform version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information),
[App Privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy),
and [export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance).

## Local manual simulator screenshots

On macOS, install Xcode and its iOS simulator runtime, run `npm install --include=dev`, and create an
**iPhone SE (3rd generation)** simulator in Xcode if it is not already available. Run from an
interactive terminal:

```sh
npm run screenshots:app-store -- --manual
```

The script targets that simulator by name, boots it if needed, opens Simulator, selects light
appearance, sets a clean status bar, and builds/installs a Release simulator app with Expo. The build
embeds its JavaScript; no Metro server or Maestro is required. Build output is retained in
`logs/commands.log`; the initial build can take several minutes. The simulator is not erased.

To install an existing **Release simulator** `.app` with embedded JavaScript instead of building, or
select a different device:

```sh
xcrun simctl list devices available
npm run screenshots:app-store -- --manual \
  --simulator '<simulator UDID>' \
  --app /absolute/path/to/CalorieTracker.app \
  --keep-simulator-running
```

A device IPA cannot run in Simulator. If the SE name matches multiple installed runtimes, select its
UDID explicitly. A simulator already booted before the command stays running. A simulator booted by
the command is shut down on exit unless `--keep-simulator-running` is supplied. The status bar
override is cleared on exit; light appearance remains selected.

Follow the terminal prompts to set English, portrait orientation and Brisbane time zone, finish
onboarding without health connection or optional database installation. The script uploads the two
fictional JSON backups directly into the simulator's Files shared local storage. In the app's import
file picker, choose Browse → On My iPhone → Calorie Tracker Screenshots.
Import the main backup with **Overwrite all data**, then the branded backup with
**Add missing only** in Settings → Sync & backup. This replaces existing app data, so use a dedicated
screenshot simulator. Use a fresh app installation if Apple Health consent was already recorded;
importing a backup does not reset device-only permission consent. The fixtures contain seven days ending on the current Brisbane date and
manual exercise; the status bar override does not change the simulator's actual date.

Before capture, the prompts include dark-theme QA for Diary and the serving sheet, followed by a
return to Light. Then navigate through the eight states in [screenshot-plan.md](screenshot-plan.md),
pressing Enter to capture each one. The radial menu prompt gives eight seconds to switch to Simulator
and hold the Add food control. For Apple Health, capture the app's disclosure before continuing to
the system permission screen. On the SE, scroll to position the relevant content. Manual mode does
not assert screen content; inspect every image. Type `q` to stop and preserve partial output.

Each run writes to `build/app-store-screenshots/<package-version>/<timestamp>/`:

- `raw/`: untouched native simulator PNGs;
- `final/`: opaque RGB PNGs with the planned captions and the complete viewport scaled without cropping;
- `contact-sheet.png`, `manifest.json` with raw/final SHA-256 hashes, and `logs/`;
- both generated fictional v8 JSON backups.

The manifest records the installed app's version/build, checkout commit, simulator and iOS runtime,
capture dimensions, theme, and fictional date. The checkout commit identifies the local source; it
does not prove the provenance of a supplied `.app`. Failed runs retain images and command logs.
Retries create new directories rather than replacing earlier evidence.

### Simulator preparation versus submission evidence

SE captures retain their native **750×1334** dimensions. They do not satisfy this plan's required
6.9-inch set. Select a larger simulator (for example an installed iPhone 16 Pro Max) to prepare that
layout; the script uses its native portrait dimensions for both raw and captioned assets. Re-check
[Apple's screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)
at upload time. Images are never stretched from the SE into a larger display size.

Simulator runs are preparation assets. Their manifest explicitly records `finalSignedCandidate:
false` and `ipaSha256: null`. The final signed physical-device candidate checks, IPA digest, and upload
record required by [screenshot-plan.md](screenshot-plan.md) and [ios-release.md](../ios-release.md)
remain the submission evidence contract.

## App icon

[app-icon-1024.png](app-icon-1024.png) is the opaque 1024×1024 RGB PNG used by
`expo.ios.icon` for Expo/Xcode asset-catalog generation and App Store submission.
It preserves the bowl/flame artwork, full square background, and framing of the
unchanged [512×512 Android icon](../play-store-listing/app-icon-512.png).
The Play listing continues to use the 512px file.

Only the 512px derivative of the original generated artwork is committed. The
iOS PNG was resized with the repository's Sharp dependency using Lanczos3; it
does not add source detail. Reproduce it from the repository root with:

```sh
node -e "require('sharp')('docs/play-store-listing/app-icon-512.png').resize(1024, 1024, { kernel: 'lanczos3' }).removeAlpha().png().toFile('docs/app-store-listing/app-icon-1024.png')"
```

Review the icon at full size and at home-screen size before submission. Preserve
this design when re-exporting from higher-resolution original artwork if it
becomes available. Original generation provenance and prompt remain in the
[Play listing bundle](../play-store-listing/README.md#visual-direction-and-provenance).
