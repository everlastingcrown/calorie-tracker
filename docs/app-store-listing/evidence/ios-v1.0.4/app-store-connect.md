# iOS App Store Connect evidence — ios-v1.0.4

This candidate passed the automated signing, validation, and upload pipeline but did not pass the
complete App Review gate. It is retained as evidence and must not be submitted to App Review.

## Candidate

| Field                  | Recorded value                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| Version / build        | `1.0.4` / `1.0.4`                                                                                    |
| Commit / tag           | `3c19984e022e3807be16f84b336876bc695ac9b7` / `ios-v1.0.4`                                            |
| Uploaded build ID      | Not available from the GitHub workflow; confirm in App Store Connect                                 |
| IPA filename / SHA-256 | `calorie-tracker-ios-1.0.4.ipa` / `b64a7df560d7d605d6773e721a9d54d8079dab582d2556da0621f6c37663e8e7` |
| Physical-device gate   | **Not run / failed completeness gate**                                                               |
| Auditor / UTC date     | Engineer / 2026-09-15                                                                                |

GitHub Actions run
[`34850476612`](https://github.com/everlastingcrown/calorie-tracker/actions/runs/34850476612)
passed source verification, signed archive and IPA export, App Store Connect validation, and
TestFlight upload. The release remains a GitHub prerelease.

## Signed-binary inspection

- The downloaded IPA digest matched `ios-candidate.json`.
- The processed `Info.plist` contains bundle ID
  `com.github.everlastingcrown.calorietracker`, version/build `1.0.4`, minimum iOS `15.1`,
  `ITSAppUsesNonExemptEncryption = NO`, and the expected camera and HealthKit purpose strings.
- The embedded distribution profile expires 2027-09-13, has `get-task-allow = false`, production
  push, HealthKit and HealthKit background-delivery entitlements, and no iCloud/ubiquity entitlement.
- The app privacy manifest declares no collection or tracking and declares the required-reason API
  categories for file timestamps (`C617.1`, `0A2A.1`, `3B52.1`), user defaults (`CA92.1`, `C56D.1`),
  disk space (`E174.1`, `85F4.1`), and system boot time (`35F9.1`).
- Embedded frameworks are `React.framework`, `ReactNativeDependencies.framework`, and
  `hermesvm.framework`. Four signed-code resource manifests were present.

## Blocking discrepancy

The IPA unnecessarily embeds `GoogleSignIn.bundle/PrivacyInfo.xcprivacy`, even though Google Drive
is Android-only for iOS v1. That SDK manifest declares linked name, email address, phone number,
coarse location, user ID, device ID, other data, and usage data, including analytics purposes. This
conflicts with the source-level no-collection baseline until the unused iOS SDK is removed and a new
signed candidate is inspected. `react-native.config.js` now disables iOS autolinking for
`@react-native-google-signin/google-signin`; the replacement candidate must prove the bundle and its
manifest are absent.

## Incomplete human-held evidence

- App Store Connect processing state, processed SDK/privacy report, published App Privacy answer,
  export-compliance result, uploaded build ID, metadata, commercial settings, and release-owner
  sign-off were not accessible from this Linux worker.
- No supported physical iPhone was attached. Launch/onboarding, offline diary flows, camera and
  notification denial, manual barcode fallback, HealthKit grant/denial and calorie reads, source
  selection, disconnect/relaunch, JSON round-trip, and large database install/cancel remain untested.
- Final-candidate iPhone screenshots and their hashes are not recorded.

## Disposition

Do not promote or submit `ios-v1.0.4`. Produce a new signed candidate after the Google Sign-In iOS
exclusion lands, inspect its exact IPA and App Store Connect processed report, run the full physical
iPhone checklist, and complete the submission checklist before release-owner approval.
