# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Calorie Tracker is a local-first app for tracking calories from food intake and calorie burn. Primary platform is Android, with web and iOS planned. The app has no server dependency — all data is stored locally on the user's device. See `docs/VISION.md` for the full vision.

Key design principles:

- **Do one thing well** — calorie tracking, not a full nutrition/fitness suite
- **Local-first** — works offline, no account required, user owns their data
- **Low friction** — logging a meal should take seconds, not minutes

## Project Status

This is a greenfield project. The tech stack has been chosen (see `docs/adr/0001-tech-stack.md`):

- **Framework**: React Native + Expo SDK 55
- **Navigation**: Expo Router
- **Storage**: expo-sqlite (via repository pattern)
- **State**: Zustand
- **Styling**: NativeWind (Tailwind for React Native)
- **Health**: `react-native-health` (iOS) + `react-native-health-connect` (Android)

Project scaffolding is tracked in issue #2. Check GitHub milestones and issues labelled `mvp` for current roadmap priorities.

## Commands

- **Install dependencies**: `npm install --include=dev`
- **Dev server (web)**: `npm run dev` (or `npx expo start --web`)
- **Dev server (all platforms)**: `npx expo start`
- **Run on Android**: `npx expo run:android`
- **Run on iOS**: `npx expo run:ios`
- **Run all tests**: `npm test`
- **Run a single test file**: `npm test -- <filename>`
- **Lint**: `npm run lint`
- **Format**: `npm run format`
- **Type check**: `npm run type-check` (or `npx tsc --noEmit`)
- **Build Android APK (local)**: `eas build --platform android --local`

## Before pushing a change

**ALWAYS** run the following checks:

- `npm test`
- `npm run lint`
- `npm run type-check`
- `npm run format:check`
- `npx playwright test` (web E2E — see [E2E Testing](#e2e-testing) below)

## Dependency Management

Always use `npm install --include=dev` (never bare `npm install`) when adding or regenerating dependencies. Bare `npm install` may run in production mode and exclude devDependencies from the lock file, causing `npm ci` failures in CI.

When adding new devDependencies, regenerate the lock file cleanly:

```sh
rm package-lock.json
npm install --include=dev
```

This avoids lock file drift from sequential installs that CI's stricter `npm ci` will reject.

## E2E Testing

### Playwright (web)

Playwright runs against an exported web build served statically. Config: `playwright.config.ts`. Tests live in `e2e/`.

```sh
# Build and serve, then run tests
npx expo export --platform web
npx serve dist -p 8082 &
npx playwright test

# Run a single test file
npx playwright test e2e/app.spec.ts

# Open the HTML report after a run
npx playwright show-report
```

**Adding tests:** create `e2e/<feature>.spec.ts`. Use `page.goto('/')` — the base URL is set via `BASE_URL` env var (defaults to `http://localhost:8081` when running `npm run test:e2e` against the Expo dev server; set `BASE_URL=http://localhost:8082` when testing a static export). Keep tests focused on user-visible behaviour, not implementation details.

**Maintaining tests:** when a screen is renamed, a tab is added/removed, or a major UI flow changes, update the corresponding spec files. Playwright tests run on every push and PR to `main` in CI.

### Maestro (Android)

Maestro flows are YAML files in `.maestro/flows/`. Each flow targets `appId: com.calorietracker.app`.

```sh
# Run all flows against a connected device or running emulator
maestro test .maestro/flows/

# Run a single flow
maestro test .maestro/flows/tab-navigation.yaml
```

**Adding flows:** create `.maestro/flows/<feature>.yaml`. Use `assertVisible` to verify screen state, `tapOn` to navigate. Flows run against the debug APK in CI on push to `main`.

**Maintaining flows:** when UI labels or navigation structure change, update the affected YAML files. Maestro tests run only on push to `main` (not on PRs) due to the long Android build time.

## ESLint

ESLint is configured with flat config (`eslint.config.js`, ESLint 9+). `eslint-config-expo` is a legacy eslintrc-style config — it is adapted via `FlatCompat` from `@eslint/eslintrc`. If you see `Cannot find module 'eslint-config-expo/flat'`, the config is broken; use `FlatCompat` instead.

Plugins that `eslint-config-expo` references (e.g. `eslint-plugin-react-hooks`) must be listed as explicit devDependencies — `FlatCompat` resolves them directly and transitive installs are not sufficient.
