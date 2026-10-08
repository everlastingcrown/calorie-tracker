# Help & Guides audit

Audit completed for [FIT-1227](/FIT/issues/FIT-1227) against the routes, settings, and user-visible flows present in August 2026.

## Correct before this refresh

- Core diary food and exercise logging
- Date navigation, daily/weekly summaries, and History
- Calorie targets, macro targets, and local-first backup guidance
- Saved meal and recent-meal concepts at a high level

## Stale or unclear before this refresh

- “Quick add meal” was used as a name for the newer Eat Again flow.
- Connected health services were described generically instead of the unified Health Connect flow and upstream-source choice.
- Food database management, cloud sync, and manual backup were blended into broad settings/data copy.
- Instructions relied on numbered procedures even when the destination screen already explains the action.

## Missing before this refresh

- One-tap Quick Add food shortcuts, favourites, serving quality, and custom foods
- Branded food database download, version, and removal workflow
- Eat Again quantity/meal confirmation and diary visibility controls
- Target calculator, percentage macro targets, unknown-macro handling, trend planning prompt
- Health Connect source selection, manual sync, Google Drive conflict behavior, optional OneDrive
- History CSV export, automatic meal type ranges, reminders, Android widget, and connection revocation

## Result

The page now groups 21 feature topics into five named, collapsible categories. A jump list opens and moves to each category, and action links replace most procedural steps. Only Diary is expanded initially, reducing the visible page from seven full guide cards to one category plus five compact category headers while retaining the audited coverage.

## Health sync frequency and refresh

Added for [FIT-1070](/FIT/issues/FIT-1070): an offline guide linked from Sync & data in Help & guides and beside the health Sync Now button in Integrations. Help has no search field; the existing topic jump list exposes the guide.

Copy reflects `HealthAutoSyncService.ts`: app-open/foreground refresh bypasses the minimum interval, the running-app timer attempts every 10 minutes, manual sync forces a 30-day reread, and completed historical totals may be skipped automatically. `ActiveHealthProviderStore.ts` and `GoogleHealthService.ts` confirm that Health Connect and Apple Health are the integrations; Google Fit and Garmin are source apps, and imports cover calorie burn rather than steps or weight.

The text flow diagram shows the three checkpoints: source app, Health Connect, Calorie Tracker. It stays legible offline and avoids screenshots with phone-specific labels or private records. The refresh recipe explains read/write permissions and compares the same date and calorie type before diagnosing a failure.

[Garmin’s sharing documentation](https://support.garmin.com/en-GB/?faq=JToBEy0jfe6pIygark2Ui5), checked October 8, 2026, says sharing requires Android 14+ and follows a successful device sync. The guide therefore asks users to open Garmin **and finish syncing the device**, rather than promising that opening alone always transfers data.

Product Owner review must confirm the copy is clear from a non-technical user’s perspective; this criterion is pending review, not claimed as completed by engineering. Android Maestro coverage is provided in `.maestro/flows/health-sync-help.yaml`; this runner has neither adb nor Maestro, so native execution remains unverified.
