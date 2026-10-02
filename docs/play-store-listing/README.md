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

The branded-search fixture uses the current v8 shape with fictional user-created foods carrying
brand labels. It is generated only under the ignored build output and does not rely on a legacy
import path or copy authored database rows between devices.

### Manual in-app capture

To perform the app navigation yourself while the script handles the emulator, release APK,
device settings, demo files, clock, screenshots, and final assets, run:

```sh
npm run screenshots:play-store -- --manual
```

Run this in an interactive terminal and keep the emulator window visible. Maestro is not needed in
this mode. The script pauses at each stage; complete the displayed actions in the app, then press
Enter in the terminal to capture that screen. Type `q` at a prompt to stop and retain partial
output. The script does not verify the screen's content in manual mode, so review the raw images
and contact sheet before uploading.

The prompts proceed in this order:

1. Finish first-run onboarding and skip the branded database download. In Settings → Sync & backup,
   import `calorie-tracker-play-store-demo-v8.json` from Downloads with **Overwrite all data**,
   then `calorie-tracker-play-store-branded-demo-v8.json` with **Add missing only**. The script
   pushes both files to Downloads before this prompt.
2. Open Settings → Data sources and databases and position the bundled seed and optional Australia
   database on screen. The script captures `07-data-sources.png`, then sets the fictional diary
   date and force-stops the app.
3. Reopen Diary and position its totals, breakfast, lunch, and active-calorie entry for
   `01-diary.png`.
4. Press Enter in the terminal, switch to the emulator, then press and hold **Add food** until its
   radial menu appears. Keep holding through the eight-second countdown for `02-add-menu.png`.
5. Release the menu, open **Add food to diary** → **Search food databases**, and search `gran` for
   `03-food-search.png`. Select **Granola berry almond** for the serving sheet in
   `04-serving.png`.
6. Open and position History, Settings → Connected Services, and Settings → Sync & backup for
   `05-history.png`, `06-health-connect.png`, and `08-backup.png` respectively.

The same `--apk`, `--use-running-emulator`, and `--keep-emulator-running` options work with
`--manual`. A newly started emulator is still wiped and normally stopped at the end; a reused
emulator stays running.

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

## Shared screenshot tooling

Fictional backup generation and caption/contact-sheet/hash assembly live in
`scripts/store-screenshots/`. Android entry points remain under `scripts/play-store-screenshots/`.
The [iOS manual simulator flow](../app-store-listing/README.md#local-manual-simulator-screenshots)
uses the same asset assembly with native iPhone dimensions and iOS-specific prompts and exercise data.
