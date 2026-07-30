# Application identifier migration

The Android application ID, iOS bundle identifier, and shared OAuth redirect
scheme are now `com.github.everlastingcrown.calorietracker`.

Complete these follow-up actions before producing or publishing native builds.

## Regenerate the native projects

The `android/` and `ios/` directories are generated and gitignored. If they
already exist in your checkout, they may still contain the previous application
identifier. Regenerate them from the updated Expo configuration:

```sh
npx expo prebuild --clean
```

This replaces both generated native projects, so first preserve any uncommitted
native-only changes that you intend to keep. Confirm the resolved values before
building:

```sh
npx expo config --type public
```

The output under `android.package`, `ios.bundleIdentifier`, and `scheme` should
be `com.github.everlastingcrown.calorietracker`.

Uninstall builds that use the previous identifier from test devices and
emulators if they are no longer needed. Android and iOS treat the new identifier
as a separate app, so existing on-device data is not automatically available to
the renamed app.

## Google Play Console and signing

An application ID cannot be changed for an existing Google Play app. If an app
using the previous identifier has already been created or published in Play
Console, create a new app for
`com.github.everlastingcrown.calorietracker` and perform its first AAB upload
manually. Then:

1. Configure Play App Signing and the upload key for the new app.
2. Grant the GitHub Actions service account permission to publish the new app.
3. Confirm the existing `ANDROID_UPLOAD_*` secrets contain the intended upload
   credentials, replacing them if the new listing uses another key.
4. Keep `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` current if a different service
   account is required.
5. Recreate internal, beta, and production release settings and tester groups
   as needed.

The tracked GitHub Actions workflows already publish using the new application
ID.

## Apple Developer and App Store Connect

An iOS bundle identifier cannot be changed for an existing App Store app.
Register `com.github.everlastingcrown.calorietracker` as a new identifier in the
Apple Developer portal, configure its capabilities, and create matching
development and distribution provisioning profiles. Create a corresponding App
Store Connect app record if the previous identifier was already registered.
Verify the new iOS signing credentials with `eas credentials -p ios`.

## Google OAuth

Replace platform OAuth clients that were registered with the previous
identifier. In Google Cloud Console:

1. Create Android OAuth clients for
   `com.github.everlastingcrown.calorietracker`.
2. Add the debug certificate SHA-1 for local builds and the Play app-signing
   certificate SHA-1 for distributed builds. Use separate clients when the
   certificates differ.
3. Create an iOS OAuth client for
   `com.github.everlastingcrown.calorietracker`.
4. Replace `expo.extra.googleOAuth.androidClientId` and
   `expo.extra.googleOAuth.iosClientId` in `app.json` with the new client IDs
   before testing Google Drive or Google Fit.

Existing native client IDs issued for the previous application identifier will
not authenticate the renamed app.

## Microsoft Entra and OneDrive

In the Microsoft Entra app registration, replace the previous mobile/desktop
redirect URI with:

```text
com.github.everlastingcrown.calorietracker:/onedrive-oauth
```

Keep the `Files.ReadWrite.AppFolder` delegated Microsoft Graph permission
enabled. No client secret belongs in the app.

## EAS and connected services

Run `eas credentials -p android` and `eas credentials -p ios`, then verify that
the signing credentials for the existing EAS project are appropriate for the
new identifiers. Reconfigure any external service that identifies the native
app by package or bundle ID, including Firebase configuration, API key
restrictions, app/universal links, Health Connect declarations, Apple
capabilities, crash reporting, analytics, or device-management rules, if those
services are enabled outside this repository.

Finally, build and smoke test both native apps. Verify launch, Google and
OneDrive sign-in, health permissions and sync, notifications, the Android
home-screen widget, and all Maestro flows before publishing.
