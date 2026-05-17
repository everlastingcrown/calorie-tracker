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

#### Preparing for the build

Requires the Android SDK and Java 17+ to be installed locally.

Install Java 17:

```bash
sudo apt update
sudo apt install openjdk-17-jdk -y
```

Install Android command line:

```bash
mkdir -p ~/android/cmdline-tools
cd ~/android/cmdline-tools
wget https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
```

Need to adjust the path:

```bash
sudo apt install unzip -y
unzip commandlinetools-linux-*.zip
mv cmdline-tools latest
# Your path should now be: ~/android/cmdline-tools/latest/bin/...
```

Configure environment variables on start up:

```bash
# Add to bottom of ~/.bashrc
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export ANDROID_HOME=$HOME/android
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin
export PATH=$PATH:$ANDROID_HOME/platform-tools
export PATH=$PATH:$ANDROID_HOME/emulator

source ~/.bashrc
```

Install the Android SDK 36 and accept the licenses:

```bash
sdkmanager --install "platform-tools" "platforms;android-36" "build-tools;36.0.0"
sdkmanager --licenses
```

Install NDK (project specific)

```bash
sdkmanager --install "ndk;27.1.12297006"
```

#### Running Expo dev (preferred)

Install Windows USB bridge (if not installed):

```
winget install --interactive --exact dorssel.usbipd-win
```

Follow the [usbipd guide](https://learn.microsoft.com/en-us/windows/wsl/connect-usb) to bridge the ADB USB port.

Run `lsusb` to verify it is connected, then run `adb devices` to verify it is installed. If an error occurs in `adb`, there may be additional setup steps required (which will be explained in the message).

Once installed, execute `npm run android` to deploy a development build of the app. The build process will be a one-time action.

#### Running the build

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

## E2E Testing

### Playwright (Web)

Playwright tests live in `e2e/` and run against the web build.

**Run locally** (starts the Expo dev server automatically):

```sh
npm run test:e2e
```

**Run against a pre-built static export** (mirrors CI):

```sh
npx expo export --platform web
npx serve dist -p 8082 &
BASE_URL=http://localhost:8082 npx playwright test
```

To add new tests, create `.spec.ts` files in `e2e/`. The Playwright config lives in `playwright.config.cjs`.

**CI**: runs on every push and PR via `.github/workflows/e2e-playwright.yml`. The HTML report is uploaded as a workflow artifact on every run.

### Maestro (Android)

Maestro flows live in `.maestro/flows/`. Each YAML file is an independent test flow.

**Run locally** (requires a connected device or running emulator):

```sh
# Install Maestro once
curl -Ls "https://get.maestro.mobile.dev" | bash

# Run all flows
maestro test .maestro/flows/

# Run a single flow
maestro test .maestro/flows/tab-navigation.yaml
```

To add new flows, create `.yaml` files in `.maestro/flows/`. Each file must start with `appId: com.calorietracker.app`.

**CI**: runs after the Android build workflow completes for relevant pushes to `main`, on manual dispatch, and on the nightly `12:00am AEST` (`14:00 UTC`) schedule only when `main` received relevant Android or Maestro changes during the previous 24 hours. Flow changes in `.maestro/` and Android build config changes such as `eas.json` also trigger the Android build workflow on `main`. It does not run on PRs due to build time.

## Other commands

```sh
npm test              # run unit tests
npm run lint          # lint
npm run type-check    # TypeScript check
npm run format        # format with Prettier
```

## `scripts/setup.sh`

If needed, put in initial setup steps here.
