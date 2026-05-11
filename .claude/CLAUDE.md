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

## Dependency Management

Always use `npm install --include=dev` (never bare `npm install`) when adding or regenerating dependencies. Bare `npm install` may run in production mode and exclude devDependencies from the lock file, causing `npm ci` failures in CI.

When adding new devDependencies, regenerate the lock file cleanly:

```sh
rm package-lock.json
npm install --include=dev
```

This avoids lock file drift from sequential installs that CI's stricter `npm ci` will reject.

## ESLint

ESLint is configured with flat config (`eslint.config.js`, ESLint 9+). `eslint-config-expo` is a legacy eslintrc-style config — it is adapted via `FlatCompat` from `@eslint/eslintrc`. If you see `Cannot find module 'eslint-config-expo/flat'`, the config is broken; use `FlatCompat` instead.

Plugins that `eslint-config-expo` references (e.g. `eslint-plugin-react-hooks`) must be listed as explicit devDependencies — `FlatCompat` resolves them directly and transitive installs are not sufficient.
