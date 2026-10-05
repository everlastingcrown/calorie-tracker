# Final-candidate iPhone screenshot plan

See the [proposed screenshot plan refresh](../play-store-listing/screenshot-plan-proposal.md) for a
reviewed eight-shot sequence emphasizing saved meals and simulator-safe manual barcode lookup.
The proposal is not yet implemented; the ordered shots below remain the active capture contract.

For local layout preparation, use the [manual simulator screenshot process](README.md#local-manual-simulator-screenshots).
It defaults to iPhone SE (3rd generation); SE assets do not fulfill the 6.9-inch final-candidate
contract below.

## Capture contract

- Capture only the final signed iOS candidate after its visible feature set passes the physical-device
  checks in `docs/ios-release.md`; record version, build, commit, device, iOS version, and IPA SHA-256.
- Use portrait screenshots accepted for a current 6.9-inch iPhone display. Apple currently accepts
  1260×2736, 1290×2796, or 1320×2868 pixels. Re-check Apple's specification at upload time.
- Upload one to ten opaque JPEG/PNG screenshots. Do not reuse Android screenshots or device frames.
- Use fictional data only. Show no real name, email, health record, barcode, device identifier, or
  notification content.
- Capture both light and dark theme during QA; use one consistent theme in the listing set.
- Do not imply diagnosis, treatment, guaranteed weight loss, or HealthKit write access.

## Ordered shots

| Order | Final iPhone state                                   | Caption                           | Evidence                             |
| ----- | ---------------------------------------------------- | --------------------------------- | ------------------------------------ |
| 1     | Diary with fictional meals and manual exercise       | Your calories, clear at a glance  | Intake, burn, and target in one view |
| 2     | Diary add radial menu                                | Log food in seconds               | Primary low-friction action          |
| 3     | Food Library with local results                      | Search foods offline              | On-device database search            |
| 4     | Serving sheet for a selected result                  | Amounts that match your meal      | Serving and macro controls           |
| 5     | History with seven fictional days                    | See the pattern, not just the day | Trends without outcome promises      |
| 6     | Apple Health pre-permission disclosure               | Bring in calories burned          | Optional, read-only exact data types |
| 7     | Data sources with optional country database and size | Food data you control             | Additional download is explicit      |
| 8     | Sync & backup with manual JSON controls              | Back up only when you choose      | No iCloud/Google Drive claim on iOS  |

## Upload record

For each uploaded localization/device set, record filenames in
`evidence/ios-vX.Y.Z/app-store-connect.md` and attach an App Store Connect screenshot showing their
order. Preserve the untouched raw captures and SHA-256 manifest in the release evidence outside git
if they are too large for the repository.

Apple reference: [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications).
