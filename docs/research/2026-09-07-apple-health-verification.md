# Apple Health integration verification

Date: 2026-09-07
Issue: [FIT-1368](/FIT/issues/FIT-1368)

## Bridge decision

The iOS adapter uses `@kingstinct/react-native-healthkit` 14.1 with
`react-native-nitro-modules`. The bridge has current React Native New Architecture support,
Promise-based TypeScript APIs, source queries, and an Expo config plugin. The previous
`react-native-health` placeholder was not selected because its latest published release predates
the app's Expo SDK 55 / React Native 0.83 stack.

The Expo plugin is configured with `background: false` because Calorie Tracker syncs on cold start,
foreground activation, and its existing in-app interval. It generates the HealthKit entitlement and
read-purpose string without background-delivery or write-purpose configuration.

## Automated verification

- `AppleHealthService.test.ts` covers availability, permission failure, read-only permission types,
  source metadata, active calories, active-plus-basal total calories, and source filtering.
- `HealthAutoSyncService.test.ts` covers Apple Health current/previous-day app-open imports and safe
  platform mismatch behavior while retaining the Android Health Connect cases.
- `burnStore.test.ts` proves repeated Apple Health imports update one stable daily entry.
- Settings disclosure and app-config tests cover the Apple Health permission copy and Expo plugin.
- `npx expo config --type introspect --json` must show
  `com.apple.developer.healthkit: true`, the configured `NSHealthShareUsageDescription`, no
  `NSHealthUpdateUsageDescription`, and no HealthKit background-delivery entitlement.

## Physical-device smoke checklist

HealthKit is unavailable in Expo Go and meaningful energy samples require a physical iPhone or a
suitably populated simulator. Before releasing iOS:

1. Build a development client from a clean Expo prebuild and confirm the target has the HealthKit
   capability and read-purpose string.
2. On an iPhone with Apple Health active and basal energy samples, open Settings → Integrations.
   Verify the Apple Health card in light and dark themes.
3. Connect Apple Health, accept the in-app disclosure, and allow both requested read types. Confirm
   sources load, select one source, and run **Sync Now**.
4. Confirm today's active-plus-basal value imports as one **Apple Health TDEE offset** entry with
   source details. Remove basal access/data and confirm active energy imports safely as one active
   calorie entry.
5. Run sync twice and background/foreground the app. Confirm the daily entry updates rather than
   duplicating. Confirm yesterday is refreshed once under its stable date-specific ID.
6. Deny both permissions, repeat with only one permission allowed, and enable Screen Time health-data
   restrictions if available. Confirm connection/sync reports no data or a retryable error without
   blocking app startup or navigation.
7. Disconnect in the app. Confirm automatic sync stops and the UI explains that Apple permissions
   remain managed in iOS Settings or the Health app.
8. Repeat the existing Android Health Connect connect, source-select, manual-sync, foreground-sync,
   and disconnect smoke flow to confirm there is no Android regression.
