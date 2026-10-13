# Android Health Connect permission rationale

The permission request starts in `SettingsScreen.handleNativeHealthConnect`.
Every connect attempt awaits `requestHealthPermissionConsent` before calling
`GoogleHealthService.requestPermissions`, including reconnects. Cancel resolves
that gate to false and returns without opening the native popup.

The wrapper currently calls:

```ts
requestPermission([
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'TotalCaloriesBurned' },
]);
```

`react-native-health-connect` registers
`PermissionController.createRequestPermissionResultContract(providerPackageName)`
with the default provider `com.google.android.apps.healthdata`, then launches it
with the set of permission strings. Neither the JS wrapper nor the native
contract accepts per-type rationale text. We preserve that argument list.

The pre-prompt and Android native rationale screen share
`src/i18n/healthConnectDisclosure.en.json`. Android's system-owned permission
rows cannot be customized by this app. The supported explanation slot is the
privacy/permission usage link on the system screen:

- Android through 13: `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE`.
- Android 14+: protected `ViewPermissionUsageActivity` alias with
  `android.intent.action.VIEW_PERMISSION_USAGE` and `HEALTH_PERMISSIONS` category.

The custom Expo plugin routes both to `HealthConnectRationaleActivity`, rather
than MainActivity. Register it before `expo-health-connect` because Expo manifest
mods execute in reverse registration order. The generated native activity shows
both reasons and the calculation explanation, supports system light/dark themes,
scrolling and system-bar insets, and finishes back to Health Connect. It reads no
health records and requests no permissions. iOS and web behavior is unchanged.

## Device verification

Use a newly built Android APK (an Expo JS update cannot add this activity).
On a device with Health Connect installed:

1. Select Settings → Theme → Dark → Integrations → Connect Health Connect.
2. Confirm the pre-prompt names both types, explains their uses and benefits,
   and says both permissions are needed for the calculation view. Cancel should
   return without opening Health Connect.
3. Connect again and Continue. Confirm the system popup requests only read access
   for active and total calories burned.
4. Tap the system's privacy/permission usage explanation link. Confirm the native
   screen shows the same reasons and calculation explanation. Scroll to read
   the remaining text, then tap Back to Health Connect (or system Back).
5. Repeat with the device's light and dark themes. Check Android 13 and 14+ when
   available; the platform link wording varies. Denying access must not connect.

Maestro `health-connect-settings.yaml` covers the dark pre-prompt and cancel.
`health-connect-rationale.yaml` opens the exported rationale intent without
requesting access or clearing app data. The actual system-link round trip and
popup ordering need device confirmation; they were not run in this workspace.
