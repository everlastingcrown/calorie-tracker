# Android health policy audit

Audited: 2026-08-14 ([FIT-1106](/FIT/issues/FIT-1106)).

This is a repository and product-behaviour audit, not legal advice. Play Console
answers below are a board-ready draft. The board must verify the shipped artifact,
live privacy-policy URL, store listing, and console answers before submission.

## Classification and policy scope

Calorie Tracker is primarily a **health and fitness app**, not a non-health utility
with an incidental health feature. Its core purpose is dietary calorie tracking,
calorie and macro targets, weight-goal planning, exercise burn, and progress trends.
In the Play Console Health apps declaration that maps to:

- **Nutrition and Weight Management** for food intake, targets, and weight goals; and
- **Activity and Fitness** for manual and provider-imported calorie burn.

It is a wellness/fitness product, not a medical device. It does not diagnose,
treat, cure, or prevent a medical condition. That distinction does not remove it
from the Health apps policy or the User Data policy. Google treats Health Connect
data as personal and sensitive data and requires the minimum necessary permission
scope, transparent notice and control, a comprehensive privacy policy, and accurate
Play Console declarations.

## Policy baseline

The audit used the current official guidance available on the audit date:

- [Google Play Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511?hl=en)
  requires a Health apps declaration, a public non-PDF privacy policy in Play and
  in-app, removal of unused health permissions, a clear relationship between data
  and app functionality, non-misleading health functionality, an app-description
  non-medical-device disclaimer, and a healthcare-professional reminder.
- [Permissions and APIs that Access Sensitive Information](https://support.google.com/googleplay/android-developer/answer/16558241?hl=en)
  limits Health Connect access to approved use cases, minimum scope, and disclosed
  uses, with explicit consent before third-party sharing.
- [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en)
  requires a prominent disclosure immediately before permission/consent when
  sensitive-data handling may not be reasonably expected, including background or
  automatic access. The disclosure must name the data and explain use and sharing.
- [Publish your health app on Google Play](https://developer.android.com/health-and-fitness/health-connect/publish)
  requires a detailed benefit justification for every requested Health Connect
  data type and matching privacy-policy URLs in Play and Health Connect.
- [Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)
  defines collection as transmitting data off-device, excludes local-only
  processing from collection, and requires declarations to include SDK behaviour.
- [Google Fit migration guidance](https://developer.android.com/health-and-fitness/health-connect/migration/fit)
  says Google Fit APIs, including REST, are supported only through the end of 2026
  and recommends Health Connect for mobile-first Android apps.

## Android permission audit

| Declared/requested permission                           | Access    | Product use                                                                                                                                             | Essential? | Finding                                                                                    |
| ------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------ |
| `android.permission.health.READ_ACTIVE_CALORIES_BURNED` | Read only | Imports active energy when a provider has no usable total-energy record; imported burn increases the diary's activity-adjusted calorie budget.          | Yes        | Declared in `app.json` and requested in `GoogleHealthService`. No write permission exists. |
| `android.permission.health.READ_TOTAL_CALORIES_BURNED`  | Read only | Imports total daily energy and subtracts the estimated maintenance baseline before increasing the diary budget, avoiding counting resting energy twice. | Yes        | Declared and requested. Total energy takes precedence when available.                      |

No step, heart rate, weight, sleep, nutrition, medical-record, write, historical
(`READ_HEALTH_DATA_HISTORY`), or background (`READ_HEALTH_DATA_IN_BACKGROUND`)
permission is declared or requested. The implementation reads the current local
day only. Its ten-minute timer runs in the app process and also syncs when the app
becomes active; it is not a headless/background Health Connect read.

The two calorie permissions are the minimum scope for the current two-mode burn
model. If the product removes active-calorie fallback or total-calorie offset,
the corresponding permission must be removed from `app.json`, the runtime request,
the Health apps declaration, and the privacy policy in the same release.

## Provider and data-flow matrix

| Provider/feature           | Data and permission                                                                                                             | Purpose                                                                                                               | Storage and retention                                                                                                                                | Sharing/transfer                                                                                                                                  | Current finding                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Health Connect             | Active and total calories; record times; source app identifier; modified time. Two read-only runtime permissions above.         | Create one burn entry for the selected day, show its provenance, prevent duplicate totals, and adjust diary calories. | Imported entry and provenance remain in local SQLite until the user deletes the entry or uninstalls. Permission/provider state remains device-local. | No off-device transfer by default. Imported entries enter JSON export or Google Drive backup only when the user enables/initiates those features. | Functionally aligned with approved fitness/wellness use and minimum scope. Both permission paths now require the dedicated disclosure described below.                                     |
| Health auto-sync           | Re-reads the selected provider's current-day calorie data after connection.                                                     | Keep the visible diary burn value current.                                                                            | Last-attempt timestamp and active provider are in secure device storage.                                                                             | Same as the selected provider; no separate service or server.                                                                                     | Runs on startup, every ten minutes while the app process is alive, and when the app becomes active. This automatic access must be disclosed before connection.                             |
| Retired Google Fit imports | No current permission or API access. Historical entries retain their Google Fit source label.                                   | Preserve the user's existing diary history while directing future Android sync to Health Connect.                     | Existing imported entries remain in local SQLite until deletion; legacy active-provider state is cleared.                                            | No new Google Fit transfer. Historical entries can still enter an optional user-controlled backup.                                                | Retired by [FIT-1134](/FIT/issues/FIT-1134): no connection UI, REST call, auto-sync path, or `fitness.activity.read` OAuth scope remains.                                                  |
| Garmin on Android          | Same two Health Connect calorie permissions, filtered to Garmin data origins.                                                   | Import Garmin active or total calories into the diary without direct Garmin cloud access on Android.                  | Connection status is device-local; imported entry/provenance is in SQLite.                                                                           | No direct Garmin OAuth/API call on the Android path. Optional backup rules are the same as above.                                                 | UI/status copy does not explain this indirect Android path before permission. Covered by [FIT-1132](/FIT/issues/FIT-1132).                                                                 |
| Direct Garmin code path    | `ACTIVITY_EXPORT` and `HEALTH_EXPORT` OAuth scopes; daily calorie and activity summaries.                                       | Non-Android compatibility path.                                                                                       | Token is in secure storage; summaries become local burn entries.                                                                                     | OAuth/API traffic goes to Garmin over HTTPS; optional backup can contain imported entries.                                                        | Not used by the Android branch. Do not describe it as Android release behaviour in Play answers.                                                                                           |
| Apple Health compatibility | Active and basal energy; sample times and source app identifiers. Read-only HealthKit permissions.                              | Calculate and import active or total daily calorie burn on iOS.                                                       | Connection state stays device-local; imported entry/provenance follows the same retention model as Health Connect.                                   | No off-device transfer by default. Optional user-controlled backup rules are the same as Health Connect.                                          | Implemented by [FIT-1368](/FIT/issues/FIT-1368) after this Android audit; iOS release claims must match the current privacy policy and physical-device verification.                       |
| JSON backup                | Imported burn entries, provider/source name, sync time, per-record provenance, and health deletion tombstones.                  | User-controlled portable backup/restore.                                                                              | Retained in the user-selected file until the user deletes it.                                                                                        | Opens the OS share sheet; the user chooses the destination.                                                                                       | User-initiated transfer. The privacy policy discloses it.                                                                                                                                  |
| Google Drive backup        | Same portable health fields as JSON, plus the rest of the versioned backup. Credentials and Health Connect grants are excluded. | Optional multi-device backup and restore.                                                                             | Retained in the user's private Drive app-data folder until deleted from Settings/Drive.                                                              | Transmitted to Google Drive over HTTPS after Drive connection.                                                                                    | For Data safety, treat Fitness info as optional collection for app functionality because it can leave the device in the backup. Verify the exact console answer against the shipped build. |

Deleting an imported burn entry creates a portable tombstone so a later sync does
not recreate it. Disconnecting Health Connect revokes all Health Connect permissions
granted to the app and stops future sync; reconnecting therefore opens the normal
permission flow again. Disconnecting does not delete already imported entries or
provider-held data. "Clear all diary data" clears food diary entries, not burn
entries; health burn entries are deleted individually. Settings also lets users
disconnect providers and delete the Drive backup. The public privacy policy
describes these retention and deletion boundaries.

## Disclosure and claims review

| Surface                                | Finding                                                                                                                                                                                                                                                                                                                                                | Disposition                                                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Onboarding health disclaimer           | Requires affirmative acceptance and correctly says estimates are not medical advice, advises consulting a qualified professional, and covers imported data. It does not identify the Health Connect data types, automatic access, storage, or optional backup. It is also separated from the later permission request.                                 | Keep as the general health/medical disclaimer; do not treat it as Health Connect prominent consent.                                                                       |
| Settings Health Connect/Garmin actions | A dedicated provider-aware modal immediately precedes both Health Connect permission paths. It names both calorie types, the diary/target purpose, active-period auto-sync, local storage, optional user-directed export/backup, and the indirect Android Garmin path. Consent is recorded separately from the medical disclaimer only after Continue. | Repository implementation completed by [FIT-1132](/FIT/issues/FIT-1132). Capture both Android flows with the final release artifact for Play review evidence.             |
| Privacy-policy link                    | Settings opens a stable HTTPS URL and the HTML source covers health access, local storage, backup, sharing restrictions, retention, deletion, and security.                                                                                                                                                                                            | Repository-ready. Board must verify the live URL is public, non-geofenced, non-PDF, and matches the submitted artifact.                                                   |
| Non-medical disclaimer                 | In-app text says the app is not medical advice and recommends qualified professional care.                                                                                                                                                                                                                                                             | The board must add the Play-required app-description statement that the app is not a medical device and does not diagnose, treat, cure, or prevent any medical condition. |
| Calorie target calculator              | Calls a formula output a "Recommended target", accepts any positive weekly change, and can clamp an extreme result to 1 calorie/day.                                                                                                                                                                                                                   | Potentially harmful/misleading. Implement guardrails and estimate-focused copy in [FIT-1133](/FIT/issues/FIT-1133).                                                       |
| Other copy                             | Diary and trend copy describes tracked/estimated calories and does not claim diagnosis, treatment, cure, disease prevention, guaranteed weight change, or clinical accuracy.                                                                                                                                                                           | No additional misleading medical claim found. Recheck store listing text and screenshots, which are outside this repository audit.                                        |

The policy HTML was corrected in this audit to describe Android Google Fit access;
the previous text incorrectly described the Google Fit path as development-web-only.
The separate privacy-contact implementation remains parked in
[FIT-1126](/FIT/issues/FIT-1126) as directed by the board.

## Board-owned Play Console checklist

These boxes remain deliberately unchecked until verified in Play Console against
the release bundle. Repository evidence alone cannot complete them.

- [ ] **Release artifact:** inspect the final AAB manifest and confirm it contains
      only the two read-only calorie permissions listed above and no stale health,
      background, history, or write permission from merged dependencies.
- [ ] **Health apps declaration:** select **Nutrition and Weight Management** and
      **Activity and Fitness**; do not select medical-device or research categories.
- [ ] **Health Connect data types:** request read access to **Active calories
      burned** and **Total calories burned** only. For each, explain that it imports
      current-day calorie burn into the diary and adjusts the user's visible remaining
      calorie budget; explain active fallback and total-energy baseline handling.
- [ ] **Data safety:** reconcile all SDKs and release variants. For health scope,
      declare optional **Fitness info** collection for app functionality when Google
      Drive backup is enabled. Confirm local-only Health Connect processing is not
      represented as off-device collection and classify user-directed JSON/Drive
      transfers using the console's current collection/sharing definitions.
- [ ] **Prominent disclosure evidence:** capture the implemented disclosure followed
      immediately by the Health Connect permission sheet for both Health Connect and
      Garmin connection paths. Verify Cancel and Android back open no permission UI.
- [ ] **Privacy policy:** verify the same
      `https://everlastingcrown.github.io/calorie-tracker/privacy/` URL is live,
      public, non-geofenced, non-PDF, non-editable by viewers, linked inside the app,
      and entered in both the store listing and Health Connect/Health apps form.
- [ ] **Store description:** include the clear statement that Calorie Tracker is
      not a medical device and does not diagnose, treat, cure, or prevent any medical
      condition, plus a reminder to consult a healthcare professional for medical
      advice, diagnosis, or treatment.
- [ ] **Provider accuracy:** describe Apple Health as iOS-only and Garmin on Android as a Health Connect source. Do not declare Google Fit API access or its
      retired OAuth scope; historical Google Fit diary labels are local user data, not
      an active connection.
- [ ] **Consistency check:** compare the final Data safety form, Health apps form,
      app description, screenshots, in-app disclosure, and live privacy policy. Resolve
      every discrepancy before submission.

## Concise release risk list

1. **Board verification required:** console forms, final AAB permissions, live
   policy availability, and store-description disclaimer cannot be proven from the
   repository.
2. **Low — cross-platform drift:** Apple Health is iOS-only and Health Connect is Android-only; keep store claims, permission disclosures, and physical-device checks aligned with each release.
