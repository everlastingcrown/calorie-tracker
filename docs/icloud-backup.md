# iCloud backup operator guide

iOS uses iCloud Drive for optional cloud backup. Android continues to use Google
Drive. Both transports carry the same versioned `ExportData` payload used by
manual JSON export; iCloud is snapshot backup/restore, not continuous live sync.

## Enable for an iOS build

1. In Apple Developer Certificates, Identifiers & Profiles, create an iCloud
   container for the app and enable the **iCloud / CloudDocuments** capability on
   the App ID.
2. Regenerate the development, ad hoc, and App Store provisioning profiles after
   adding the capability.
3. Set `ICLOUD_CONTAINER_ID` when Expo config/prebuild runs. The value must use
   Apple's `iCloud.<reverse-DNS-name>` form:

   ```sh
   ICLOUD_CONTAINER_ID=iCloud.com.example.calorietracker npx expo prebuild --clean
   ```

4. Confirm the generated entitlements contain the selected identifier in both
   `com.apple.developer.icloud-container-identifiers` and
   `com.apple.developer.ubiquity-container-identifiers`, with
   `CloudDocuments` in `com.apple.developer.icloud-services`.
5. Build with a provisioning profile that contains the same entitlement. Test on
   a physical device signed in to iCloud with iCloud Drive enabled.

The container identifier is build configuration, not a credential. This
repository intentionally commits neither a production identifier nor signing
material. Google OAuth's `iosClientId` remains empty and no reversed Google URL
scheme is required.

## Disable

Unset `ICLOUD_CONTAINER_ID` and regenerate the native project. The config plugin
then adds no iCloud entitlements and publishes an empty runtime container value.
Settings hides iCloud controls; manual JSON export/import remains available.

## Expected failures and fallback

- **Signed out or iCloud Drive disabled:** Settings shows an iCloud sign-in
  message and disables the backup button.
- **Missing/mismatched entitlement or unprovisioned container:** the native
  container URL is unavailable; controls remain disabled and JSON backup is the
  fallback.
- **Offline or file not yet downloaded:** the operation reports an error and
  leaves local data unchanged. Retry after connectivity returns.
- **Unsupported/corrupt backup or missing food database:** restore stops before
  replacing local data and directs the user to recover the required source.
- **Both snapshots changed:** no copy is silently selected. The user chooses the
  complete iPhone or iCloud snapshot.

For reinstall verification, create a backup on a physical device, delete and
reinstall the app using a profile entitled for the same container, sign in with
the same Apple ID, open Settings > Sync & backup, and choose **Back up or restore
now**. The empty installation restores the iCloud snapshot.
