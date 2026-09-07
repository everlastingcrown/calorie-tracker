---
name: Tech Stack and Architecture
description: Design spec for the calorie tracker tech stack — React Native + Expo + expo-sqlite + Zustand
type: project
---

# Tech Stack Design

**Date:** 2026-04-08
**Issue:** #1
**Status:** Approved

## Context

Calorie Tracker is a greenfield, local-first app targeting web, Android, and iOS. The goal is to choose a stack that:

- Supports all three platforms from a single TypeScript codebase
- Enables web-first development for fast iteration, with Android as the primary mobile target
- Handles native health service integrations (HealthKit, Health Connect) reliably
- Keeps components loosely coupled so the architecture can evolve without rewrites
- Uses free/open-source tooling throughout (app will be released for free)

Google Drive / OneDrive sync is explicitly **post-MVP**. MVP only requires local device storage.

## Decisions

### Language: TypeScript

All application code is TypeScript. No plain JavaScript files in `src/`.

### Framework: React Native + Expo SDK 52

React Native with Expo provides iOS, Android, and web from a single TypeScript codebase. Expo simplifies the build pipeline significantly compared to bare React Native, and its SDK provides well-maintained access to native device APIs.

Expo was chosen over React + Capacitor primarily for its health service integration story — `@kingstinct/react-native-healthkit` (HealthKit) and `react-native-health-connect` (Health Connect) are well-maintained native modules with no equivalent in the Capacitor ecosystem.

**Expo pricing:** The Expo SDK is MIT licensed and free. EAS (Expo Application Services, their cloud build product) is not required — local builds via Android Studio / Xcode are used instead.

### Navigation: Expo Router

File-based routing (similar to Next.js) built on React Navigation. Screens live in `src/screens/` and map directly to routes.

### Local Storage: expo-sqlite

SQLite via Expo's managed SQLite library. Works on iOS, Android, and web (via sql.js WASM). Provides structured relational storage with schema migrations.

### State Management: Zustand

Lightweight, TypeScript-native state management. Zustand stores hold UI state and derived views only — they do not duplicate persisted data. The SQLite layer via repositories is the single source of truth.

### Styling: NativeWind

Tailwind CSS utility classes for React Native via NativeWind. Provides consistent design tokens and works across iOS, Android, and web.

### Health Integrations

| Platform | Library                                          |
| -------- | ------------------------------------------------ |
| iOS      | `@kingstinct/react-native-healthkit` (HealthKit) |
| Android  | `react-native-health-connect` (Health Connect)   |

Both are accessed through a shared `HealthService` interface. Platform-specific implementations are swapped at runtime — UI code never imports platform-specific health libraries directly.

## Loose Coupling Architecture

Components are organised in strict layers. Each layer may only import from the layer below it, never across or upward.

```
screens / components   →   stores / hooks   →   repositories   →   db (SQLite)
                       →   services (health, food-search)
```

Shared TypeScript interfaces live in `types/` and may be imported by any layer.

### Key Rules

1. `screens/` and `components/` never import from `db/` or `repositories/` directly
2. `stores/` call repositories, never the SQLite database directly
3. `services/health/` exposes a single `HealthService` interface — iOS and Android implementations are resolved at runtime
4. `services/food-search/` exposes a single `FoodSearchService` interface — the backing API (Open Food Facts, USDA, etc.) can be swapped without touching UI code

## Project Structure

```
src/
  types/                     # Shared TypeScript interfaces — no dependencies
  db/
    schema.ts                # SQLite schema and migrations
    repositories/
      FoodRepository.ts      # CRUD for local food items
      DiaryRepository.ts     # CRUD for diary entries
      TargetsRepository.ts   # CRUD for calorie/macro targets
  services/
    health/
      HealthService.ts       # Platform-agnostic interface
      AppleHealthService.ts  # HealthKit implementation (iOS)
      GoogleHealthService.ts # Health Connect implementation (Android)
      index.ts               # Runtime platform resolver
    food-search/
      FoodSearchService.ts   # Platform-agnostic interface
      OpenFoodFactsService.ts
      index.ts
  stores/                    # Zustand stores (UI state only)
  components/                # Shared UI components
  screens/                   # Expo Router screens
  hooks/                     # Custom hooks bridging stores/services to components
android/                     # Expo-managed Android project
ios/                         # Expo-managed iOS project
app.json                     # Expo app configuration
```

## Data Layer (High Level)

expo-sqlite manages all local data persistence. The MVP data model covers three domains: food items, diary entries, and calorie targets. Detailed schema design is handled in issue #3.

Food database search results are never persisted without explicit user action.

## Development Workflow

| Task                      | Command                                |
| ------------------------- | -------------------------------------- |
| Start dev server          | `npx expo start`                       |
| Run on Android            | `npx expo run:android`                 |
| Run on iOS                | `npx expo run:ios`                     |
| Run on web                | `npx expo start --web`                 |
| Build Android APK (local) | `eas build --platform android --local` |

## Alternatives Considered

| Option                   | Why Not Chosen                                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| React + Vite + Capacitor | Health service integration (HealthKit, Health Connect) has no well-maintained Capacitor plugins; would require custom native code |
| Flutter                  | Dart rather than TypeScript; smaller ecosystem for this use case                                                                  |
| SvelteKit + Capacitor    | Same health integration weakness as Capacitor; smaller ecosystem                                                                  |
