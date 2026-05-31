# Garmin Health Connect Verification

**Date**: 2026-05-31
**Issue**: FIT-223
**Status**: Source-verified; physical device verification still required

## Conclusion

Garmin Connect on Android is now a viable Health Connect source for Garmin calorie burn data, with two important constraints:

- Garmin writes data to Health Connect only; it does not read Health Connect data back into Garmin.
- Garmin's support article says the feature is available only on Android 14 and above.

For Calorie Tracker, this means Android Garmin calorie import should prefer the Health Connect path over the direct Garmin API path when the user has Garmin Connect installed, Health Connect enabled, and Calorie Tracker has the right read permissions.

## Evidence

Garmin's support article, "Sharing Your Garmin Connect Data With Health Connect," says Garmin Connect can send these calorie records to Health Connect:

- Activity data: active and total calories burned
- Wellness data: total calories burned

The same article states that Garmin Connect syncs data to Health Connect after each successful device sync, and that the transfer is one-way from Garmin to Health Connect.

Source: https://support.garmin.com/en-CA/?faq=JToBEy0jfe6pIygark2Ui5

Google's Android Help documentation confirms Health Connect stores app-shared health and fitness data locally on the Android device and supports activity records including active calories burned and total calories burned.

Source: https://support.google.com/android/answer/13770320

Android's Health Connect developer docs define both relevant calorie data types:

- `ActiveCaloriesBurnedRecord`, permission `android.permission.health.READ_ACTIVE_CALORIES_BURNED`, aggregate `ACTIVE_CALORIES_TOTAL`
- `TotalCaloriesBurnedRecord`, permission `android.permission.health.READ_TOTAL_CALORIES_BURNED`, aggregate `ENERGY_TOTAL`

Sources:

- https://developer.android.com/health-and-fitness/health-connect/data-types
- https://developer.android.com/reference/kotlin/androidx/health/connect/client/records/TotalCaloriesBurnedRecord

## Setup Steps for Users

Expected setup flow:

1. Use an Android 14+ phone.
2. Install or update Garmin Connect.
3. Pair and sync the Garmin device in Garmin Connect.
4. Open Garmin Connect, go to Settings, then Connected Apps, then Health Connect. Garmin's exact menu labels can vary by app version and phone.
5. Enable sharing with Health Connect and allow calorie/activity write permissions.
6. Open Android Settings, then Health Connect, then App permissions.
7. Confirm Garmin Connect is allowed to write active calories burned and total calories burned.
8. Confirm Calorie Tracker is allowed to read the calorie data types it imports.
9. Sync the Garmin device again. Garmin says records are written after a successful device sync.

## Expected Data in Health Connect

For this app's calorie burn use case, the relevant Health Connect data types are:

- `ActiveCaloriesBurned`: exercise or active energy only
- `TotalCaloriesBurned`: active plus basal/resting energy over an interval

Calorie Tracker currently reads `ActiveCaloriesBurned` only in `src/services/health/GoogleHealthService.ts`. That is sufficient for active Garmin calories if Garmin writes active calorie records, but it will miss Garmin's total calorie records unless the app also requests and aggregates `TotalCaloriesBurned`.

## Implementation Impact

Recommended Android import path:

1. Keep Health Connect as the app-facing integration.
2. Request/read `ActiveCaloriesBurned` for active burn.
3. Add support for `TotalCaloriesBurned` only if the product wants Garmin all-day calories, because total calories include basal/resting burn and can inflate exercise-only burn totals.
4. Rename the source label returned by `GoogleHealthService` from `Google Fit` to `Health Connect`, since Garmin, Google Fit, and other apps can all be data origins behind the same Health Connect aggregate.
5. If the UI needs Garmin-specific attribution, use Health Connect record reads with data origin metadata instead of only aggregate reads.

The existing direct Garmin API work remains risky for a local-first consumer app because Garmin's public Health API requires developer-program access and the unofficial Garmin Connect API path is brittle. Health Connect avoids Garmin credentials in Calorie Tracker.

## Physical Verification Status

I could not complete the real-device test in this execution environment:

- No Android device is attached.
- `adb` is not installed in the workspace environment.
- I do not have a Garmin account/device pairing available inside the runner.

Manual verification checklist for a tester with hardware:

1. Android 14+ phone with Health Connect available.
2. Garmin Connect installed and signed in.
3. Garmin device paired and showing today's calories in Garmin Connect.
4. Enable Garmin Connect to Health Connect sharing.
5. Sync the Garmin device.
6. In Health Connect, inspect Data and access, then Activity, then Active calories burned and Total calories burned.
7. Confirm entries exist with Garmin Connect as the writing app.
8. Confirm Calorie Tracker can request read access and import at least active calories for today's date.

## Product Decision

Treat Health Connect as a valid Garmin calorie data path on Android 14+.

Do not build the companion Garmin bridge unless Health Connect proves insufficient for a specific requirement such as pre-Android-14 support, Garmin-specific record attribution, or data fields that Garmin does not export to Health Connect.
