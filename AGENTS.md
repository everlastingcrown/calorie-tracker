# AGENTS.md

This file provides guidance to coding agents working in this repository.

## Project Overview

Calorie Tracker is a local-first app for tracking calories from food intake and calorie burn. The primary platform is Android, with web and iOS planned. The app has no server dependency; all data is stored locally on the user's device. See `docs/VISION.md` for the full vision.

Key design principles:

- **Do one thing well**: calorie tracking, not a full nutrition or fitness suite
- **Local-first**: works offline, no account required, user owns their data
- **Low friction**: logging a meal should take seconds, not minutes

## Project Status

This is a greenfield project. The tech stack has been chosen; see `docs/adr/0001-tech-stack.md`.

- **Framework**: React Native + Expo SDK 55
- **Navigation**: Expo Router
- **Storage**: expo-sqlite via repository pattern
- **State**: Zustand
- **Styling**: NativeWind, using Tailwind for React Native
- **Health**: `react-native-health` on iOS and `react-native-health-connect` on Android

Project scaffolding is tracked in issue #2. Check GitHub milestones and issues labelled `mvp` for current roadmap priorities.

## Commands

- **Install dependencies**: `npm install --include=dev`
- **Run all tests**: `npm test`
- **Run a single test file**: `npm test -- --runTestsByPath <filename>`
- **Run E2E Playwright tests**: `npm run test:e2e`
- **Lint**: `npm run lint`
- **Format**: `npm run format`
- **Format check**: `npm run format:check`
- **Type check**: `npm run type-check` or `npx tsc --noEmit`
- **Compile Android calorie widget module**: `npm run test:calorie-widget-native`

## Keep tests up to date

Every time you make a code change, you **must**:

- Add new unit tests & e2e playwright tests that cover the code change/s
- Maintain existing tests for code that is changed

## Before Pushing

**ALWAYS** run these checks before pushing a change:

- `npm run type-check`

`eslint` and `prettier` run on commit, and `test` runs on push.

Run `npm run test:e2e` if the change effects the playwright tests.

## Calorie Widget Module

The Android widget lives in `modules/calorie-widget`, with the JS wrapper in `src/services/widget/CalorieWidget.ts`.

When changing the widget module or wrapper, run:

- `npm run test:calorie-widget-native`

## Dependency Management

Always use `npm install --include=dev` when adding or regenerating dependencies. Do not use bare `npm install`; it may run in production mode and exclude devDependencies from the lock file, causing `npm ci` failures in CI.

When adding new devDependencies, regenerate the lock file cleanly:

```sh
rm package-lock.json
npm install --include=dev
```

This avoids lock file drift from sequential installs that CI's stricter `npm ci` will reject.

## Food Database Pipeline

The production food database pipeline is owned by the separate `calorie-tracker-data` repository. Do not add large raw food exports or generated branded database files to this app repository. App-side changes should consume `foods.seed.json`, `foods.manifest.json`, and optional `foods-<country>.branded.json` release assets as documented in `docs/food-database-architecture.md` and `docs/food-seed-pipeline.md`.

## E2E Testing

### Playwright (web)

Playwright runs against an exported web build served statically. Config lives in `playwright.config.cjs`. Tests live in `e2e/`.

```sh
# Build and serve, then run tests
npm run test:e2e

# Run a single test file
npm run test:e2e -- e2e/app.spec.ts
```

When adding tests, create `e2e/<feature>.spec.ts`. Use `page.goto('/')`; the base URL is set via `BASE_URL`. It defaults to a random port when running `npm run test:e2e`. Keep tests focused on user-visible behaviour, not implementation details.

When maintaining tests, update the corresponding specs whenever a screen is renamed, a tab is added or removed, or a major UI flow changes. Playwright tests run on every push and PR to `main` in CI.

## Dark Mode

All new UI must support light and dark themes. The app uses `useResolvedTheme()` for imperative styles and NativeWind `dark:` variants for class-based styling. When adding screens, cards, list rows, inputs, modals, popups, empty states, chart panels, or tab/detail sections, include dark backgrounds, borders, and readable text colors. Verify at least one affected flow after selecting Settings → Theme → Dark, and update Playwright coverage when the changed UI is user-visible.

When adding modal popups with inputs, use `ModalKeyboardView` and `modalKeyboardBackdropStyle`; do not add Android `KeyboardAvoidingView` wrappers around modal sheets, as they can shake during keyboard dismissal.

### Maestro (Android)

Maestro flows are YAML files in `.maestro/flows/`. Each flow targets `appId: com.calorietracker.app`.

When adding flows, create `.maestro/flows/<feature>.yaml`. Use `assertVisible` to verify screen state and `tapOn` to navigate. Flows run against the debug APK in CI on push to `main`.

When maintaining flows, update affected YAML files whenever UI labels or navigation structure change. Maestro tests run after Android build workflow runs on relevant pushes to `main`, on manual dispatch, and on the nightly `12:00am AEST` (`14:00 UTC`) schedule only when `main` received relevant Android or Maestro changes during the previous 24 hours. They do not run on PRs due to the long Android build time.

## ESLint

ESLint is configured with flat config in `eslint.config.js` using ESLint 9+. `eslint-config-expo` is a legacy eslintrc-style config and is adapted via `FlatCompat` from `@eslint/eslintrc`.

If you see `Cannot find module 'eslint-config-expo/flat'`, the config is broken; use `FlatCompat` instead.

Plugins that `eslint-config-expo` references, such as `eslint-plugin-react-hooks`, must be listed as explicit devDependencies. `FlatCompat` resolves them directly, and transitive installs are not sufficient.

## CI — Android build path filter

`.github/workflows/build-android-debug.yml` has a `paths:` filter that controls when the debug APK is rebuilt. If you add a new directory or config file that affects the Android build, add it to that list too. See [FIT-88](/FIT/issues/FIT-88) for a known gap (`eas.json`).
