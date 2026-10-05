# Proposed screenshot plan refresh

Proposed on 2026-10-05 after reviewing the current app screens and both store listing plans.
This is a documented proposal; the existing ordered shot lists and capture tooling remain the
active capture contract until this refresh is implemented together.

## Purpose

Show more of the everyday logging flow. Saved meals and recent foods demonstrate repeat logging
more clearly than a radial menu alone. Barcode lookup is implemented and mentioned in both listing
descriptions but currently has no dedicated shot. Replacing the radial-menu and data-sources shots
keeps the set at eight images while giving logging more space.

## Proposed ordered shots

| Order | Screen and state                                                                                                                    | Proposed caption                      | What the shot proves                                                 |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| 1     | Diary with fictional meals, burn, target and remaining calories visible                                                             | **Your calories, clear at a glance**  | Intake and burn in one daily view.                                   |
| 2     | Populated Saved Meals sheet with recognizable meal names, calorie totals and Log buttons                                            | **Log food in seconds**               | Reusing groups of foods makes repeat logging easier.                 |
| 3     | Diary → Add Food → Search food databases, with local results                                                                        | **Search foods offline**              | Installed databases support on-device search.                        |
| 4     | Serving sheet for a result selected in shot 3, with quantity, units, calories and macros visible                                    | **Amounts that match your meal**      | Serving-aware logging and nutrition detail.                          |
| 5     | Food Library → Barcode, showing the manual Barcode Lookup sheet with a fictional fixture number entered and Look Up Barcode visible | **Find foods by barcode**             | Barcode lookup has a camera-independent entry path.                  |
| 6     | History with Week selected, scrolled to Trend and Weekly nutrition, including macro averages                                        | **See the pattern, not just the day** | Intake trends and nutrition summaries over time.                     |
| 7     | App's pre-permission disclosure for Health Connect on Android or Apple Health on iOS                                                | **Bring in calories burned**          | Optional, read-only health access with platform-specific data types. |
| 8     | Sync & backup: JSON export/import and Google Drive sign-in controls on Android; manual JSON controls on iOS                         | **Back up only when you choose**      | User-controlled backup appropriate to each platform.                 |

## Simulator camera constraint

These captures are prepared in an Android emulator or iOS simulator, where the camera may not be
functional. Make manual barcode lookup the default shot 5 on both platforms. Use the real
Food Library → Barcode flow rather than requiring a live scan, showing an empty camera preview,
or compositing a pretend camera feed. The caption **Find foods by barcode** fits the visible manual
lookup state without implying that the screenshot demonstrates a successful camera scan.

Add a fictional barcode to a user-created fixture food. Verify that entering it resolves to the
expected food through the production lookup path before capture, then reopen and populate the
lookup sheet for the shot. Do not use a real product barcode or third-party packaging.

If a working camera is available for a later capture, a genuine scanner shot with fictional
packaging can replace this shot with the caption **Scan food barcodes**. Record that variant in the
capture manifest and keep its caption aligned with the actual image. Camera functionality is not
a prerequisite for the proposed simulator set.

Simulator preparation does not change the iOS plan's existing final signed candidate,
physical-device verification, or submission evidence requirements.

## Capture refinements

- Seed several saved meals with plausible ingredients and totals. Recent foods are an alternative
  repeat-logging state if the Saved Meals sheet proves less readable at thumbnail size.
- Use the diary's database-search flow on both platforms so shots 3 and 4 form one coherent logging
  sequence. The current iOS plan names Food Library instead.
- Populate the entire selected calendar week with varied fictional history. Seven days ending on
  the capture date can span two calendar weeks and leave the visible week sparse. Use a completed
  previous week for History if the diary shot shows an in-progress day.
- Scroll History past the Plan with your data card to prioritize Trend and Weekly nutrition.
- Capture the app's health disclosure before continuing to system permissions. Android reads Active
  Calories Burned and Total Calories Burned; iOS reads Active Energy Burned and Basal Energy Burned.
  Retain the conditional description of Garmin data arriving through Health Connect on Android.
- Keep JSON and Google Drive controls visible without an account identity on Android. Keep the iOS
  image focused on manual JSON export/import; its current implementation has no iCloud or Google
  Drive backup controls.
- Add Android dark-theme QA for Diary and the serving sheet, matching the existing iOS preparation
  flow. Return to one consistent theme for the final listing set.
- Keep the diary's existing fictional target and intake/burn recipe, with manual exercise on iOS.

## Alternatives and scope

The current data-sources shot remains an alternative if database transparency is prioritized over
barcode lookup. It should show the bundled database and an optional country download with its size.
If retaining the radial-menu shot, describe its actual actions: Quick, Recent, Meals, Scan and
Exercise. Database search is reached through the regular Add Food flow.

Custom foods, target calculation, reminders and History's AI Prompt remain outside this initial
eight-shot proposal so the sequence stays focused on core calorie tracking.

## Implementation follow-through

Adopt this proposal by updating both ordered shot lists, both listing READMEs, shared caption and
shot-ID configuration, Android capture assertions/navigation, iOS manual prompts, fictional backup
fixtures, and screenshot-tool tests together. Reordering moves History to 6 and health to 7;
saved meals and barcode lookup need new shot IDs. Check both raw captures and assembled contact
sheets for readable controls, correct captions, fictional data and platform-specific behavior.

The shared tooling lives in `scripts/store-screenshots/`, with platform entry points in
`scripts/play-store-screenshots/` and `scripts/app-store-screenshots/`. Documentation alone does not
change their current eight-shot output.
