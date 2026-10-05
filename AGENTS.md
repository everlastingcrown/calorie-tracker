# AGENTS.md

Guidance for coding agents working in this repository. Keep this file slim; link
to detailed docs when a topic needs more than quick operational context.

## Project Overview

Calorie Tracker is a local-first calorie intake and burn tracker. Android is the
primary target, web is supported for development/E2E coverage, and iOS is planned.
There is no app server dependency for core logging; user data lives on-device.
See `docs/VISION.md` and `docs/adr/0001-tech-stack.md` for product and stack
context.

Prioritize Android behavior, performance, and verification for all product work.
Maintain the web implementation, but treat it primarily as the Playwright test
surface rather than the end-user runtime.

Principles:

- Do one thing well: calorie tracking, not a full nutrition or fitness suite.
- Local-first: works offline, no account required, user owns their data.
- Low friction: logging a meal should take seconds.

## Stack

- React Native + Expo SDK 55, Expo Router file-based navigation.
- TypeScript, React 19, React Native 0.83.
- SQLite on native via `expo-sqlite`; web uses localStorage-backed adapters.
- Zustand stores sit above repository interfaces.
- NativeWind/Tailwind for UI styling.
- Health integrations: Health Connect/Garmin/Apple service wrappers.
- Jest unit tests, Playwright web E2E, Maestro Android E2E.

## Architecture and Key Locations

- `app/`: Expo Router routes. Tabs live in `app/(tabs)/`; setup/settings screens
  live under `app/` and `app/settings/`.
- `src/db/`: SQLite schema, migrations, seed import, and repository classes.
  `src/db/schema.ts` owns the current schema version and additive migrations.
- `src/stores/`: Zustand stores and storage adapters. Native stores use SQLite
  repositories; web stores use `src/stores/web*.ts` persistence helpers.
- `src/services/`: external and platform services: food database installs, food
  search, health providers, import/export, notifications, Google Drive sync, and
  widget bridge.
- `src/components/`: shared UI components. Modal input sheets should use
  `ModalKeyboardView` and `modalKeyboardBackdropStyle`.
- `src/utils/`: domain logic for ranking, nutrition totals, targets, dates,
  serving units, chart data, and UI label helpers.
- `modules/calorie-widget/`: Android native widget module; JS wrapper is
  `src/services/widget/CalorieWidget.ts`.
- `assets/food-seed/`: vendored compressed seed, manifest, and SHA256 lock.
  `scripts/sync-food-seed-assets.ts` prepares `generated/food-seed/` offline.
- `e2e/`: Playwright specs. `.maestro/flows/`: Android Maestro flows.

## Data and Performance Context

- The app must handle large local food datasets. Optional branded databases can be
  50,000+ foods per country and downloads are capped at 300 MB by
  `BrandedFoodDatabaseService`.
- Do not load or filter the full food table in UI code for search. Use repository
  search paths, limits, pagination, and ranking helpers.
- Native food search uses SQLite FTS5 (`foods_fts`) with triggers maintained in
  `src/db/schema.ts`; preserve this when changing food columns or search fields.
- Branded database installs validate manifest/release metadata, max size, SHA256,
  and payload schema, then normalize in chunks to avoid blocking the UI thread.
- Diary and burn history queries should use repository date-range aggregate
  methods where available instead of keeping large histories in component state.
- Diary add, edit, and delete actions have a <500 ms SLA with 100,000 foods
  installed. Mutation refreshes must use bounded repository queries and must not
  rebuild, sort, or filter the full in-memory food library.
- Every change to the SQLite, portable JSON, or cloud-sync data model must be
  backwards compatible or include a written migration plan on the introducing
  issue. Preserve local user data and `ON DELETE RESTRICT` food references from
  diary entries unless an approved migration plan explicitly says otherwise.

## Food Database Pipeline

The production food database pipeline is owned by the separate
`calorie-tracker-data` repository. Do not commit large raw exports or generated
branded database files here. App-side code should consume `foods.seed.json`,
`foods.manifest.json`, and optional `foods-<country>.branded.json` release assets
as documented in `docs/food-database-architecture.md` and
`docs/food-seed-pipeline.md`.

## Sync Model

Google Drive and manual JSON backup both use the `ExportData` contract in
`src/services/export/ExportService.ts` and restore through
`src/services/import/ImportService.ts`. The audited coverage matrix and intentional
exclusions live in `docs/sync-model.md`.

- The canonical portable entities are diary entries, burn entries, user-created
  and referenced foods, calorie targets, user profile, saved meals and their
  items, and user-facing app preferences.
- Any new user-stored entity or field MUST be added to the export shape, import
  validation/restore path, fingerprint/conflict model, `docs/sync-model.md`, and
  the full backup test fixture. A field is not covered merely because JSON
  serialization happens to include it; an import round-trip must preserve it.
- Credentials, provider status, permissions, device identifiers, schema/seed
  bookkeeping, and derived caches MUST stay out of portable backups. Document the
  rationale when adding another device-only value.
- Keep Google Drive and JSON behavior identical. Do not add a transport-specific
  entity; both surfaces must consume the same versioned backup contract.

## Commands

- Install dependencies: `npm install --include=dev`
- Run unit tests: `npm test`
- Run one Jest file: `npm test -- --runTestsByPath <filename>`
- Run Playwright E2E: `npm run test:e2e`
- Lint: `npm run lint`
- Format: `npm run format`
- Format check: `npm run format:check`
- Type check: `npm run type-check` or `npx tsc --noEmit`
- Compile Android widget module: `npm run test:calorie-widget-native`

`prestart`, `pretest`, `pretype-check`, and E2E scripts sync food seed assets
first, entirely offline. To upgrade the vendored seed, run
`npm run update:food-seed-assets -- --release-tag <tag>` and commit all three
`assets/food-seed/` files together (see `README.md`).

## Testing and Validation

- Every code change needs matching test updates. Add focused Jest tests for logic
  and repository behaviour; add Playwright coverage for user-visible web flows.
- Run the smallest check that proves the change and mitigates against regressions
  during development, then run `npm run type-check` before pushing. CI also runs lint,
  format check, unit tests, and web export.
- Run `npm run test:e2e` (entire suite) if the change could result in other tests failing. Fix any regressions
- Run `npm run test:calorie-widget-native` when touching `modules/calorie-widget`
  or `src/services/widget/CalorieWidget.ts`.
- Update Maestro YAML in `.maestro/flows/` when Android-visible navigation or
  labels change. Maestro runs against
  `appId: com.github.everlastingcrown.calorietracker`.

## UI and Theme Rules

- All new UI must support light and dark themes. Use `useResolvedTheme()` for
  imperative styles and NativeWind `dark:` variants for class-based styling.
- Verify at least one affected flow after selecting Settings -> Theme -> Dark
  when changing screens, cards, rows, inputs, modals, empty states, chart panels,
  or tab/detail sections.
- Keep Playwright specs aligned when user-visible screen names, tabs, labels, or
  flows change.

### Diary Add Radial Menu

- The radial menu UI/gesture lives in `app/(tabs)/index.tsx`; its geometry and
  hit testing live in `src/utils/addRadialMenu.ts`.
- On Android, touch `locationX`/`locationY` can be relative to a nested native
  target (such as the FAB's `+` text), not the surrounding `Pressable`. Keep
  radial drag hit testing based on `pageX`/`pageY` and the measured FAB frame.
- Coordinate unit tests do not reproduce native responder targeting. After any
  radial gesture change, verify hold, drag-to-highlight, and release-to-activate
  for all actions on Android; Expo-bundled Android is a valid quick check.

## Dependency Management

Always use `npm install --include=dev` when adding or regenerating dependencies.
Do not use bare `npm install`; it may omit devDependencies from the lock file and
cause `npm ci` failures.

When adding new devDependencies, regenerate cleanly:

```sh
rm package-lock.json
npm install --include=dev
```

## ESLint

ESLint uses flat config in `eslint.config.js` with ESLint 9+. `eslint-config-expo`
is legacy eslintrc-style config and is adapted via `FlatCompat` from
`@eslint/eslintrc`. If `eslint-config-expo/flat` appears, the config is wrong.
Plugins referenced by `eslint-config-expo`, such as `eslint-plugin-react-hooks`,
must be explicit devDependencies.

## CI and Android Notes

- GitHub Actions use Node 24 and `npm ci --include=dev`.
- `.github/workflows/release-android.yml` builds one signed AAB for each
  `android-vX.Y.Z` tag, records its digest, and uploads it to Play internal
  testing. `.github/workflows/promote-android.yml` promotes that same bundle
  through closed, open, and production tracks without rebuilding.
- `.github/workflows/e2e-maestro.yml` is temporarily disabled because the
  release flow emits an AAB rather than the installable APK artifact Maestro needs.
  Re-enable it only after providing a suitable Android test artifact.
