# Calorie Tracker

A local-first calorie tracking app for Android (web and iOS planned). All data is stored on-device — no account required.

## Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [Expo CLI](https://docs.expo.dev/get-started/installation/): `npm install -g expo-cli`
- [EAS CLI](https://docs.expo.dev/build/setup/): `npm install -g eas-cli`
- Java 17+ and Android SDK (for local builds only — not needed for EAS cloud builds)

## Development

```sh
npm install --include=dev
npx expo start          # start dev server (all platforms)
npx expo start --web    # web only
```

To run directly on a connected Android device or emulator:

```sh
npx expo run:android
```

## Building the Android APK

There are two ways to build: locally on your machine, or in the cloud via Expo Application Services (EAS).

### Local build (no EAS account required)

Requires the Android SDK and Java 17+ to be installed locally.

```sh
# Preview APK (sideloadable, no dev client)
eas build --platform android --profile preview --local

# Debug APK with Expo dev client (for development)
eas build --platform android --profile development --local
```

The APK will be output to the project root. Install it on a device with:

```sh
adb install <path-to-apk>
```

### EAS cloud build

Builds run on Expo's infrastructure — no local Android SDK needed.

```sh
# One-time login
eas login

# Preview APK (internal testing / sideloading)
eas build --platform android --profile preview

# Debug APK with Expo dev client
eas build --platform android --profile development

# Production AAB (for Play Store submission)
eas build --platform android --profile production
```

Build profiles are defined in [`eas.json`](eas.json):

| Profile       | Output    | Use case                        |
| ------------- | --------- | ------------------------------- |
| `development` | Debug APK | Dev builds with Expo dev client |
| `preview`     | APK       | Internal testers / sideloading  |
| `production`  | AAB       | Play Store submission           |

### Submitting to the Play Store

Create a Google Play service account key and save it as `google-services-account.json` in the project root (this file is gitignored). Then run:

```sh
eas submit --platform android --profile production
```

This submits the latest production build to the Play Store internal testing track as configured in `eas.json`.

## Other commands

```sh
npm test              # run unit tests
npm run lint          # lint
npm run type-check    # TypeScript check
npm run format        # format with Prettier
```

## `scripts/setup.sh`

If needed, put in initial setup steps here.
