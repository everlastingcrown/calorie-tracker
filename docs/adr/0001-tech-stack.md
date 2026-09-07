# ADR 0001: Tech Stack and Project Architecture

**Date:** 2026-04-08
**Status:** Accepted
**Issue:** [#1](https://github.com/everlastingcrown/calorie-tracker/issues/1)

## Context

Calorie Tracker is a local-first app for tracking calories from food intake and calorie burn. It must support web, Android, and iOS from a single codebase, with no server dependency. Key constraints:

- Local-first — all data stored on the user's device; no server required for core functionality
- Android is the primary mobile target; web enables fast iteration during development
- TypeScript throughout
- Native health service integration (HealthKit on iOS, Health Connect on Android) required for calorie burn tracking
- Loosely coupled architecture — components should be swappable without cascading rewrites
- Free/open-source stack — the app will be released for free

Google Drive / OneDrive sync is **out of scope for MVP**.

## Decision

We will use the following stack:

| Concern          | Choice                                           |
| ---------------- | ------------------------------------------------ |
| Language         | TypeScript                                       |
| Framework        | React Native + Expo SDK 55                       |
| Navigation       | Expo Router                                      |
| Local storage    | expo-sqlite                                      |
| State management | Zustand                                          |
| Styling          | NativeWind (Tailwind for React Native)           |
| Health (iOS)     | `@kingstinct/react-native-healthkit` (HealthKit) |
| Health (Android) | `react-native-health-connect` (Health Connect)   |
| Builds           | Expo local builds (no EAS required)              |

### Architecture

The app is organised in strict layers. Each layer may only import from the layer below — never across or upward:

```
screens / components   →   stores / hooks   →   repositories   →   db (SQLite)
                       →   services (health, food-search)
```

Shared TypeScript interfaces live in `src/types/` and may be imported by any layer.

### Project Structure

```
src/
  types/                     # Shared TypeScript interfaces — no dependencies
  db/
    schema.ts                # SQLite schema and migrations
    repositories/            # One repository per domain (Food, Diary, Targets)
  services/
    health/                  # HealthService interface + iOS/Android implementations
    food-search/             # FoodSearchService interface + provider implementations
  stores/                    # Zustand stores (UI state only)
  components/                # Shared UI components
  screens/                   # Expo Router screens
  hooks/                     # Custom hooks
```

### Loose Coupling Rules

1. `screens/` and `components/` never import from `db/` or `repositories/` directly — only via stores or hooks
2. `stores/` call repositories, never the SQLite database directly
3. `services/health/` exposes a single `HealthService` interface; iOS and Android implementations are resolved at runtime — swapping providers requires no UI changes
4. `services/food-search/` exposes a single `FoodSearchService` interface — the backing API can be swapped without touching UI code

### Data Layer

expo-sqlite manages all local data persistence via the repository pattern. Detailed schema design is covered in issue #3. Food database search results are never persisted without explicit user action.

### Health Integrations

Health service integrations access platform-specific APIs through a shared `HealthService` interface. The `index.ts` resolver selects the correct implementation at runtime based on platform. UI code never imports platform-specific health libraries directly.

## Consequences

- **Web iteration first** — `npx expo start --web` gives a fast feedback loop without a device. Android testing requires `npx expo run:android`.
- **Native builds required** — health integrations (`@kingstinct/react-native-healthkit`, `react-native-health-connect`) require a native build; they do not work in Expo Go. A development build is needed from the start.
- **Loose coupling overhead** — the repository and service interface pattern adds some boilerplate upfront but makes the architecture resilient to future changes (e.g. swapping SQLite for a different storage engine, adding a new food search provider).
- **Expo SDK note** — only the Expo SDK (MIT) is used. EAS (Expo's paid cloud build service) is not required and is not used.

## Alternatives Considered

**React + Vite + Capacitor** — web-first with excellent DX, but health service integration is a critical weakness. The Capacitor ecosystem has no well-maintained HealthKit or Health Connect plugin; integration would require custom native code in Swift/Kotlin. Rejected due to health integration requirements.

**Flutter** — excellent native performance and a solid `health` package, but uses Dart rather than TypeScript. Rejected due to language constraint.

**SvelteKit + Capacitor** — same health integration weakness as Capacitor, plus a smaller ecosystem. Rejected.
