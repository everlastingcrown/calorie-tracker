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
| Health Connect             | Active and total calories; record times; source app identifier; modified time. Two read-only runtime permissions above.         | Create one burn entry for the selected day, show its provenance, prevent duplicate totals, and adjust diary calories. | Imported entry and provenance remain in local SQLite until the user deletes the entry or uninstalls. Permission/provider state remains device-local. | No off-device transfer by default. Imported entries enter JSON export or Google Drive backup only when the user enables/initiates those features. | Functionally aligned with approved fitness/wellness use and minimum scope. Pre-permission disclosure is not compliant; see Risks.                                                          |
| Health auto-sync           | Re-reads the selected provider's current-day calorie data after connection.                                                     | Keep the visible diary burn value current.                                                                            | Last-attempt timestamp and active provider are in secure device storage.                                                                             | Same as the selected provider; no separate service or server.                                                                                     | Runs on startup, every ten minutes while the app process is alive, and when the app becomes active. This automatic access must be disclosed before connection.                             |
| Google Fit                 | `fitness.activity.read` OAuth scope; aggregated `com.google.calories.expended` from the Fit REST API.                           | Legacy alternative source for a current-day total-calorie burn entry.                                                 | OAuth credential is in native secure storage; imported entry is in SQLite until deletion.                                                            | The app sends an OAuth/API request to Google and receives fitness data over HTTPS. A later optional backup can contain the imported entry.        | Android still offers new connections. The API reaches end of support after 2026; migrate in [FIT-1134](/FIT/issues/FIT-1134).                                                              |
| Garmin on Android          | Same two Health Connect calorie permissions, filtered to Garmin data origins.                                                   | Import Garmin active or total calories into the diary without direct Garmin cloud access on Android.                  | Connection status is device-local; imported entry/provenance is in SQLite.                                                                           | No direct Garmin OAuth/API call on the Android path. Optional backup rules are the same as above.                                                 | UI/status copy does not explain this indirect Android path before permission. Covered by [FIT-1132](/FIT/issues/FIT-1132).                                                                 |
| Direct Garmin code path    | `ACTIVITY_EXPORT` and `HEALTH_EXPORT` OAuth scopes; daily calorie and activity summaries.                                       | Non-Android compatibility path.                                                                                       | Token is in secure storage; summaries become local burn entries.                                                                                     | OAuth/API traffic goes to Garmin over HTTPS; optional backup can contain imported entries.                                                        | Not used by the Android branch. Do not describe it as Android release behaviour in Play answers.                                                                                           |
| Apple Health compatibility | None. `AppleHealthService` always reports unavailable, requests no permission, and returns no data.                             | Placeholder only.                                                                                                     | None.                                                                                                                                                | None.                                                                                                                                             | Not a released health integration and must not be declared or marketed as available. Re-audit before implementation.                                                                       |
| JSON backup                | Imported burn entries, provider/source name, sync time, per-record provenance, and health deletion tombstones.                  | User-controlled portable backup/restore.                                                                              | Retained in the user-selected file until the user deletes it.                                                                                        | Opens the OS share sheet; the user chooses the destination.                                                                                       | User-initiated transfer. The privacy policy discloses it.                                                                                                                                  |
| Google Drive backup        | Same portable health fields as JSON, plus the rest of the versioned backup. Credentials and Health Connect grants are excluded. | Optional multi-device backup and restore.                                                                             | Retained in the user's private Drive app-data folder until deleted from Settings/Drive.                                                              | Transmitted to Google Drive over HTTPS after Drive connection.                                                                                    | For Data safety, treat Fitness info as optional collection for app functionality because it can leave the device in the backup. Verify the exact console answer against the shipped build. |

Deleting an imported burn entry creates a portable tombstone so a later sync does
not recreate it. Disconnecting a provider stops future sync but intentionally does
not delete already imported entries or provider-held data. "Clear all diary data"
clears food diary entries, not burn entries; health burn entries are deleted
individually. Settings also lets users disconnect providers, delete the Drive
backup, and revoke Health Connect access in Android settings. The public privacy
policy describes these retention and deletion boundaries.

## Disclosure and claims review

| Surface                                | Finding                                                                                                                                                                                                                                                                                                                | Disposition                                                                                                                                                               |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Onboarding health disclaimer           | Requires affirmative acceptance and correctly says estimates are not medical advice, advises consulting a qualified professional, and covers imported data. It does not identify the Health Connect data types, automatic access, storage, or optional backup. It is also separated from the later permission request. | Keep as the general health/medical disclaimer; do not treat it as Health Connect prominent consent.                                                                       |
| Settings Health Connect/Garmin actions | The button immediately invokes the Health Connect permission sheet. Nearby copy says calories are imported, but does not fully disclose access, use, storage, auto-sync, or optional transfer.                                                                                                                         | Release blocker. Implement [FIT-1132](/FIT/issues/FIT-1132) before Play submission.                                                                                       |
| Privacy-policy link                    | Settings opens a stable HTTPS URL and the HTML source covers health access, local storage, backup, sharing restrictions, retention, deletion, and security.                                                                                                                                                            | Repository-ready. Board must verify the live URL is public, non-geofenced, non-PDF, and matches the submitted artifact.                                                   |
| Non-medical disclaimer                 | In-app text says the app is not medical advice and recommends qualified professional care.                                                                                                                                                                                                                             | The board must add the Play-required app-description statement that the app is not a medical device and does not diagnose, treat, cure, or prevent any medical condition. |
| Calorie target calculator              | Calls a formula output a "Recommended target", accepts any positive weekly change, and can clamp an extreme result to 1 calorie/day.                                                                                                                                                                                   | Potentially harmful/misleading. Implement guardrails and estimate-focused copy in [FIT-1133](/FIT/issues/FIT-1133).                                                       |
| Other copy                             | Diary and trend copy describes tracked/estimated calories and does not claim diagnosis, treatment, cure, disease prevention, guaranteed weight change, or clinical accuracy.                                                                                                                                           | No additional misleading medical claim found. Recheck store listing text and screenshots, which are outside this repository audit.                                        |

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
- [ ] **Prominent disclosure evidence:** after [FIT-1132](/FIT/issues/FIT-1132),
      capture the disclosure followed immediately by the Health Connect permission
      sheet for both Health Connect and Garmin connection paths.
- [ ] **Privacy policy:** verify the same
      `https://everlastingcrown.github.io/calorie-tracker/privacy/` URL is live,
      public, non-geofenced, non-PDF, non-editable by viewers, linked inside the app,
      and entered in both the store listing and Health Connect/Health apps form.
- [ ] **Store description:** include the clear statement that Calorie Tracker is
      not a medical device and does not diagnose, treat, cure, or prevent any medical
      condition, plus a reminder to consult a healthcare professional for medical
      advice, diagnosis, or treatment.
- [ ] **Provider accuracy:** do not claim Apple Health support. Describe Garmin on
      Android as a Health Connect source. Confirm the Google Fit transition state from
      [FIT-1134](/FIT/issues/FIT-1134) matches the submitted UI and declarations.
- [ ] **Consistency check:** compare the final Data safety form, Health apps form,
      app description, screenshots, in-app disclosure, and live privacy policy. Resolve
      every discrepancy before submission.

## Concise release risk list

1. **Blocker — missing prominent disclosure:** permission requests currently lack
   a dedicated, immediate sensitive-health-data disclosure and consent step.
2. **High — potentially harmful calculator output:** unbounded rate inputs can be
   presented as a one-calorie/day "Recommended target".
3. **High — Google Fit end of support:** new Android connections still depend on a
   REST API supported only through the end of 2026.
4. **Board verification required:** console forms, final AAB permissions, live
   policy availability, and store-description disclaimer cannot be proven from the
   repository.
5. **Low — future-platform drift:** Apple Health is a no-op placeholder; enabling
   it without a new permission/data-flow audit would make current disclosures stale.
