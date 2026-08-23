# Google Play listing bundle

This directory is the upload-ready source of truth for the Calorie Tracker Google Play listing.

## Files

- `short-description.txt` — Google Play short description (76 characters, excluding the final newline).
- `full-description.txt` — Google Play full description.
- `app-icon-512.png` — 512×512 RGB PNG listing icon with no transparent pixels.
- `feature-graphic-1024x500.png` — 1024×500 RGB PNG feature graphic.
- `screenshot-plan.md` — ordered phone screenshot capture plan and captions.

## Local phone screenshot automation

Run the complete release-mode capture against a wiped `Pixel_API_34` AVD:

```sh
npm run screenshots:play-store
```

The command starts and later stops the emulator, installs the release app, imports deterministic
fictional data through the production JSON import UI, merges a small screenshot-only fixture of
fictional branded products, captures all eight asserted states, and writes
raw and captioned assets to `build/play-store-screenshots/<version>/`. That ignored directory also
contains a contact sheet, a hash manifest, and capture logs. If a capture fails, partial output and
diagnostics are retained.

The branded fixture deliberately uses the legacy v3 import shape because current portable backups
reference installed branded databases instead of copying their rows. Its names and brands are
fictional, it is only generated under the ignored build output, and it does not alter the v6 backup
contract.

For faster local iteration, append `--keep-emulator-running` to leave an emulator started by the
script available for retrying failed flows. On later runs, reuse the only running emulator with
`npm run screenshots:play-store -- --use-running-emulator`. To install an already-built release APK,
add `--apk /absolute/path/to/app-release.apk`. A reused emulator is always left running; otherwise
the script stops its emulator, even after failure.

## Upload notes

- Upload the icon and feature graphic without further scaling or rounded-corner treatment. Google Play applies the icon mask and shadow.
- Use the screenshots in the order documented in `screenshot-plan.md`.
- Keep captions in the Play listing language. The initial bundle is English (United States).
- Re-check the Google Play dimensions, file-size limits, opacity, and copy character limits after replacing any asset or copy.

## Visual direction and provenance

The listing uses the app's existing emerald `#10B981` accent. The icon combines a bowl and flame to represent calorie intake and burn. The feature graphic adds a progress ring and shield to communicate tracking and local-first privacy.

The raster artwork was generated with OpenAI's built-in image generation tool and then resized/cropped to the required Google Play dimensions. Final prompts are recorded in `prompts.md`.

## Future iteration: tagged-build screenshot workflow

Do not implement this design until the release artifact contract is deliberately expanded. A tagged
Android candidate build should eventually publish an additional x86_64 release APK for emulator
capture while keeping the signed ARM64 AAB as the only Play candidate. Producing the screenshot APK
must not change, replace, or promote the AAB.

An automatic post-candidate workflow should run after a successful tagged candidate build and also
support a manual rerun selected by upstream workflow run ID. Before downloading or executing an APK,
it must validate the upstream workflow identity, successful conclusion, Android release tag, commit
SHA, artifact name and metadata, and the APK's recorded SHA-256. The capture job should reuse the
local `--apk` path on an API-34 `google_apis` x86_64 Pixel emulator using the repository's existing
KVM and emulator-runner approach.

Successful runs should upload the eight untouched raw images, eight final creatives, contact sheet,
manifest, and capture logs as workflow artifacts. Failed runs should upload every partial image plus
Maestro, emulator, ADB, and orchestration diagnostics. This future implementation also requires
updates to the release workflow contract tests and release documentation so the extra APK is clearly
non-promotable and the AAB remains the sole Play release artifact. It must not enable the currently
disabled general Maestro workflow merely to provide screenshot capture.
