# First production repository audit — Android and iOS

Audit date: 2026-10-05. Source baseline: `c45c047e08da1da2063956a2ecc11d7a76599e07`.
Scope: the first production feature set, with Android as the primary runtime and
iOS local logging, Apple Health, barcode scanning, and manual JSON backups included.

## Release assessment

**Resolve H-01 through H-04 before production.** These can hide logged meals,
discard successful writes, or produce backups that cannot restore. This audit
records **four high-priority and seven medium-priority product findings**. Medium
findings should be fixed or explicitly accepted with the affected behavior disclosed
before the relevant feature ships.

High means loss of user records, failure to recover a backup, or failure of the core
diary experience. Medium means materially incorrect calorie/nutrition results,
incomplete imports, or unreliable integration behavior under a specific condition.
Cosmetic issues, speculative dependency concerns, and refactoring suggestions are
excluded. No application behavior was changed as part of this audit.

## Scope and evidence

Reviewed routes and startup/onboarding; diary add/edit/delete, saved meals and food
search; target and history calculations; SQLite schema, repositories and seed
replacement; branded database download/validation/install/cancel; portable backup
and Drive conflict handling; native health adapters and automatic sync; reminders,
barcode modules and Android widget; app configuration, permissions, privacy/listing
documents, release workflows and test coverage.

Evidence labels distinguish **reproduced** behavior from **code-path confirmed**
behavior. Reproductions using mocked provider responses establish what the app does
with those responses; they do not establish how often a real provider produces them.
The shared-connection rollback probe used real SQLite but did not run on a phone.
Native device and signed-candidate limits are recorded below.

| ID   | Priority | Platforms    | User-facing issue                                                | Evidence                      |
| ---- | -------- | ------------ | ---------------------------------------------------------------- | ----------------------------- |
| H-01 | High     | Android, iOS | Older diary entries disappear when their food is not cached      | Code path; browser probe      |
| H-02 | High     | Android, iOS | Failed database installs can roll back unrelated user writes     | Code path; SQLite probe       |
| H-03 | High     | Android      | Drive restore can overwrite meals logged during its download     | Reproduced with provider mock |
| H-04 | High     | Android, iOS | Zero-duration health entries make the entire backup unrestorable | Reproduced                    |
| M-01 | Medium   | Android, iOS | Food references cannot reliably recover older dataset rows       | Code-path confirmed           |
| M-02 | Medium   | iOS          | All-source Apple Health import sums overlapping duplicate data   | Reproduced with provider mock |
| M-03 | Medium   | Android      | Selected Health Connect sources can import only the first page   | Reproduced with provider mock |
| M-04 | Medium   | iOS          | Automatic sync deletes a saved health snapshot on an empty read  | Code-path confirmed           |
| M-05 | Medium   | Android, iOS | Dataset changes leave cached diary nutrition stale               | Code-path confirmed           |
| M-06 | Medium   | Android, iOS | New custom foods accept negative macros that backups reject      | Code path; validator probe    |
| M-07 | Medium   | Android, iOS | Merge import hides database failures and reports completion      | Reproduced                    |

## High-priority findings

### H-01 — Date navigation does not hydrate the selected day's foods

**Impact:** a saved meal can disappear from its diary day, and daily/weekly intake
can show zero or an understated total. The underlying diary entry remains stored.

**Evidence:** [DiaryScreenContent.tsx](../../src/components/diary/DiaryScreenContent.tsx),
lines 578–660 and 694–777. Initial loading fetches food IDs for the current day,
week, favorites, templates and bounded recent/frequent lists. `navigateToDate`
passes `includeStaticData: false`, which also skips the food-ID hydration needed
for the new day and week. `enrichedEntries` then drops each entry absent from
`foodMap`; the weekly calorie sum also skips missing foods. The subsequent effect
does not repair this because `loadedDiaryDate.current` already equals the new date.

**Reproduction:** cold-start with five frequently used foods today and a sixth,
infrequently used food logged ten days earlier. Navigate back ten days. The older
entry is outside all initially hydrated lists. The temporary browser probe confirmed
that the old entry is still in persistence while the diary displays zero and omits
its food name. The probe passed in the full browser run.

**Required change:** hydrate the selected day's and week's referenced food IDs on
every date load, independently of refreshing static suggestions. Keep the queries
bounded by referenced IDs. Verify old dates reached through arrows and calendar
selection on both native platforms, including dark theme and a cold start.

### H-02 — Branded installs share an open transaction with diary writes

**Impact:** a meal, exercise, preference or health import written successfully
during installation can be rolled back when installation fails or is cancelled.
The store may continue displaying the write until relaunch. Operations that open
their own transaction can instead fail with a nested-transaction error.

**Evidence:** [BrandedFoodDatabaseRepository.ts](../../src/db/repositories/BrandedFoodDatabaseRepository.ts),
lines 132–249; [database.ts](../../src/db/database.ts), lines 7–23;
[FoodDatabaseUpdateService.ts](../../src/services/food-database/FoodDatabaseUpdateService.ts),
automatic install path. Installation uses `withTransactionAsync` on the singleton
app connection and awaits streamed chunks/native calls while the transaction is
open. The installed Expo SQLite helper implements this as `BEGIN`, awaited work,
then `COMMIT` or `ROLLBACK` on that same connection. It explicitly documents that
the transaction is nonexclusive. Diary creates also write to that connection.
Automatic updates run while the diary is usable; the Data Sources screen's local
install controls do not serialize global mutations.

**Reproduction:** real SQLite probe: begin an install transaction, insert a diary
row through the same connection, then roll back the installation. The insert
returns successfully and the row count is initially **1**; after rollback it is
**0**. Source inspection confirms that the repository has this connection lifetime.

**Required change:** isolate installation writes or stage the install and perform
a bounded commit with explicit mutation coordination. The existing Android warning
about `withExclusiveTransactionAsync` must be addressed before choosing that helper
as the fix. Add native concurrency coverage for add/edit/delete, health sync,
cancel, malformed final chunks and database failures during an install.

### H-03 — Drive restores use a stale local snapshot after network waits

**Impact:** a user can successfully log a meal while automatic Drive sync is
downloading, then lose that meal when the remote snapshot replaces local data.

**Evidence:** [GoogleDriveSyncService.ts](../../src/services/sync/GoogleDriveSyncService.ts),
lines 483–546. Local data and its fingerprint are captured before the remote lookup
and download. When the remote copy changed and the captured local copy matches the
last baseline, `importData(remote.data)` performs an overwrite. There is no fresh
local fingerprint check immediately before restore. The initial-empty-device
restore branch has the same race. Foreground/AppState checks do not detect edits.

**Reproduction:** provider-mock test starts with a synchronized baseline, adds one
local diary entry during the remote download, and returns a remotely changed
backup containing no entries. The service reports `synced` and calls overwrite
restore with that empty diary, despite the new local entry. The probe passed.

**Required change:** re-read the local fingerprint immediately before destructive
restore, and enter conflict handling if it changed. Coordinate overlapping manual
and automatic sync operations as well. Test delayed downloads with diary additions,
edits, deletions and first-device restore.

### H-04 — Health imports can generate backups rejected by their own importer

**Impact:** JSON export and Drive upload can succeed, but restoring the complete
backup fails because of one health burn entry. iOS users rely on JSON as their
shipped backup path.

**Evidence:** [burnStore.ts](../../src/stores/burnStore.ts), lines 70–82 and 128;
[GoogleHealthService.ts](../../src/services/health/GoogleHealthService.ts),
lines 407–434; [ImportService.ts](../../src/services/import/ImportService.ts),
line 451. Health entry duration is zero when readings have no usable interval
details. Unfiltered Health Connect readings deliberately omit `syncDetails`, so
the default all-source import produces this value. Short/zero-length Apple Health
sample intervals can also produce zero. SQLite and export allow it, but import
requires every burn duration to be strictly positive, including synced entries.

**Reproduction:** run the real Google adapter with a mocked nonzero total, pass
its reading to the real burn store, then pass the generated entry to the real
import validator. Duration is **0** and restore throws **Invalid burn entry**.
The probe passed. Existing import tests cover rejection of zero manual duration,
but do not cover this generated health round-trip.

**Required change:** allow finite nonnegative durations for health snapshots while
preserving positive-duration validation for manual exercise. Add full export/import
and Drive round-trips for all-source, selected-source, active-only and short-interval
health data. Preserve existing zero-duration health records.

## Medium-priority findings

### M-01 — Backups lack recoverable nutrition/provenance for retained older foods

**Impact:** a diary backed up after a dataset update can fail to restore on a new
phone, or restore with different calories/macros for the same food ID.

**Evidence:** [ExportService.ts](../../src/services/export/ExportService.ts),
lines 100–182; [ImportService.ts](../../src/services/import/ImportService.ts),
lines 900–936; [seedFoods.ts](../../src/db/seedFoods.ts), stale-row cleanup and
upsert SQL; [BrandedFoodDatabaseRepository.ts](../../src/db/repositories/BrandedFoodDatabaseRepository.ts),
upsert and referenced-row retention. Only user/quick-add foods are exported in
full. An obsolete authored food remains locally when diary/template references
protect it, but its backup contains only an ID and source descriptor. Seed
references use the currently installed seed version, even when that release no
longer contains the retained row. Branded references do not identify an exact
release. Restore only checks whether the ID exists locally, not whether nutrition
matches the backed-up history.

**Reproduction path:** log food F from release A; install release B that removes F.
The local row survives. Export and restore on a clean device with B: F is missing,
and reinstalling the named current source does not recover it. If B instead changes
F's nutrition, restore accepts B's values without detecting the difference.

**Required change:** preserve a minimal portable snapshot for referenced authored
foods, or retain exact per-food release provenance with a guaranteed recovery path.
Any backup-model change requires the repository's written compatibility/migration
plan and round-trip fixtures. Test removed and changed rows across releases.

### M-02 — Apple Health all-source totals can double-count the same activity

**Impact:** users with mirrored/overlapping samples from multiple health sources
can receive an inflated burn total and exercise-adjusted calorie allowance.

**Evidence:** [AppleHealthService.ts](../../src/services/health/AppleHealthService.ts),
lines 72–76 and 157–176. Without a selected source, raw active/basal samples from
all sources are summed. No overlap, source-priority or duplicate reconciliation is
applied. Source selection is optional and the default is all sources.

**Reproduction:** return two 300 kcal samples for the same interval from a watch
and a mirroring app. The real adapter returns **600 kcal**. The provider-mock probe
passed; frequency on real users' HealthKit datasets was not measured.

**Required change:** use an authoritative aggregation/source-selection policy
appropriate for overlapping energy data. Verify against Apple Health's displayed
daily totals with multiple sources, partial permissions and cross-midnight samples.

### M-03 — Health Connect selected-source import truncates paginated records

**Impact:** a busy data source can report an understated daily total, or be treated
as having no data because its records occur after the first page.

**Evidence:** [GoogleHealthService.ts](../../src/services/health/GoogleHealthService.ts),
lines 230–245 and 362–405. Daily reads request 500 records and discard `pageToken`.
The selected-origin presence check examines only those records. A nonzero selected
record sum then overrides the full provider aggregate. Pagination is implemented
for source discovery, but not for the daily import.

**Reproduction:** first total page supplies 200 kcal and a next-page token; the
second page supplies another 800 kcal; aggregate reports 1,000 kcal. With an origin
selected, the real adapter imports **200 kcal** and never requests page two. The
provider-mock probe passed.

**Required change:** paginate daily records, apply source filtering at the query
where supported, and reconcile record selection with the complete aggregate.
Test more than 500 records, an origin appearing only on page two, and mixed
overlapping/nonoverlapping total records.

### M-04 — Automatic Apple Health sync can erase a snapshot after read denial

**Impact:** revoking Health read access, or another empty read, can remove the
previously imported day's burn instead of preserving it with a retry message.

**Evidence:** [HealthAutoSyncService.ts](../../src/services/health/HealthAutoSyncService.ts),
lines 106–126 versus 246–251; [burnStore.ts](../../src/stores/burnStore.ts),
lines 225–266. Manual `syncDay` explicitly treats empty readings as potentially
denied HealthKit access and preserves the snapshot. Automatic sync passes empty
readings directly to `importHealthReadings`. That method computes a null
replacement and deletes daily health entries for the date before returning.
Apple's adapter supplies no `hasPermissions` check to prevent this path.

**Reproduction path:** import today's Apple Health total, revoke read access, then
foreground the app so automatic sync reads no samples. Today's saved snapshot is
deleted. Previously completed historical days may be skipped; this is not a claim
that every historical entry is always deleted.

**Required change:** preserve snapshots when a read cannot distinguish denial or
unavailable data from an authoritative zero/deletion. Make manual and automatic
behavior consistent. Verify revoke/partial-denial/no-data paths on an iPhone.

### M-05 — Dataset updates do not refresh cached diary food values

**Impact:** displayed diary calories/macros and weekly summaries can disagree with
the updated database, history aggregates and widget until food IDs are reloaded.

**Evidence:** [DataSourcesScreen.tsx](../../src/components/DataSourcesScreen.tsx),
lines 323–327 and install finalization;
[FoodDatabaseUpdateService.ts](../../src/services/food-database/FoodDatabaseUpdateService.ts),
automatic apply path; [foodStore.ts](../../src/stores/foodStore.ts),
`loadFrequentAndRecent`; [DiaryScreenContent.tsx](../../src/components/diary/DiaryScreenContent.tsx),
`foodMap` and diary focus callback. Dataset upserts can change referenced nutrition,
but finalization refreshes recent/frequent lists without replacing `allFoods`.
Diary nutrition is derived from `allFoods`; returning to Diary reloads only targets.

**Reproduction path:** keep a referenced food cached in Diary, install a dataset
release that changes its calories, and return to Diary. Its food-map value remains
the old object although SQL-based aggregates use the new row.

**Required change:** invalidate and rehydrate the currently referenced food cache
after dataset commits, and refresh affected aggregate stores. Keep hydration bounded;
do not load the installed food library. Test automatic and manual seed/branded updates.

### M-06 — New-food macro validation permits invalid persisted nutrition

**Impact:** a negative macro input can reduce displayed nutrition totals and make
every backup containing the resulting custom food fail validation on restore.

**Evidence:** [DiaryScreenContent.tsx](../../src/components/diary/DiaryScreenContent.tsx),
lines 1065–1123. The new-food flow parses macros with `parseFloat(value) || 0`
without a nonnegative/finite check. Negative values remain negative. In contrast,
quick-add and Custom Food Manager validate macros, and
[ImportService.ts](../../src/services/import/ImportService.ts) rejects negative
food nutrition. Food repository writes do not add domain validation.

**Reproduction path:** enter/paste `-5` for protein when creating a food with valid
name, calories and quantity. The save path passes negative protein to persistence.
The validator probe confirms that exporting such a record cannot round-trip.

**Required change:** use consistent finite, nonnegative macro validation before
writing; reject malformed nonblank values. Consider how already-created invalid
foods will be repaired without losing their diary references. Add UI and backup tests.

### M-07 — Merge restore suppresses every insert error

**Impact:** a disk/database failure or broken reference can produce a partial
restore while the user sees “Import complete,” without knowing which records failed.

**Evidence:** [ImportService.ts](../../src/services/import/ImportService.ts),
lines 808–886. Merge's insertion helper catches every exception and assumes it is
an existing record ID. Merge runs outside the overwrite transaction and returns
only successful counts. [SettingsScreen.tsx](../../src/components/settings/SettingsScreen.tsx),
lines 211–231, presents those counts as completion. This affects manual merge
restore; it is not the Android Drive overwrite path described in H-03.

**Reproduction:** restore a valid backup in Merge mode with `runSync` throwing
`disk full` for the food insert. The real importer returns normally with zero foods
imported and no failure details. The temporary validator probe passed.

**Required change:** skip only known duplicate-ID conditions. Surface other failures
and either roll back the merge or explicitly report partial import with failed
entities and a retry path. Test storage errors separately from genuine duplicates.

## Validation

Validation results are recorded after checks finish. Temporary reproduction tests
assert the observed faulty behavior; passing them confirms the finding, not a fix.
They are removed after the audit so they do not become permanent regression tests
that endorse that behavior.

- TypeScript: `npm run type-check` passed.
- Jest baseline: 183 suites / 1,485 tests passed; two shell subprocess tests initially
  failed with sandbox `spawnSync bash EPERM`. Both passed on an authorized rerun
  outside the sandbox: all 184 baseline suites / 1,487 tests passed across these runs.
- Focused health/Drive probes: two temporary suites initially passed 31 tests; a further merge-error
  probe also passed. Six new audit cases were exercised alongside the copied
  Drive baseline cases.
- SQLite shared-transaction probe: reproduced successful insert disappearing after
  rollback (`1` visible row before, `0` after).
- ESLint: passed after rerunning without concurrent Playwright output cleanup.
- Android branded database: `npm run test:branded-food-database-native` passed.
- Android widget and barcode: both native Kotlin compilation checks passed.
- Web export passed. Full Playwright run: 243 of 244 tests passed, including the
  historical-diary audit probe and existing light/dark flows. The crash-recovery
  fixture failed because its test-only flag was absent from the cached bundle.
  After a clean Metro rebuild, the crash-recovery test passed on its focused
  rerun. All 243 baseline cases plus the audit probe passed across those runs;
  the first full run itself was not entirely green.

## Release evidence still required

This repository review does not certify a production-signed Android or iOS binary.
No physical-phone session was performed in this audit. The Android Maestro workflow
is disabled, and module compilation/browser tests do not exercise native responder
targeting, permissions, HealthKit/Health Connect datasets, or release minification.

The versioned iOS evidence in
[ios-v1.0.4/app-store-connect.md](../app-store-listing/evidence/ios-v1.0.4/app-store-connect.md)
explicitly records an incomplete physical-device gate and instructs against submitting
that candidate. Current source excludes the unused Google Sign-In iOS SDK, so the
old binary discrepancy is not counted as an unfixed source defect. A replacement
candidate still needs its own signed-binary and device evidence. External store
console state, OAuth consent readiness, reviewer approval and provisioning state
were not inspected.

Before releasing the exact candidate, record Android and iPhone checks for offline
onboarding/logging, dark theme, cold-start historical dates, health grant/denial and
multi-source totals, backup round-trips, large installs with concurrent logging and
cancellation, barcode camera/photo permissions, reminders and relaunch. Include
Android radial hold/drag/release and widget behavior. Attach candidate identifiers,
build digests, device/OS versions and results to the release record.

The documented prerelease schema reset and the intentional omission of iOS Drive,
iCloud and disabled OneDrive are not new findings. Retain the prerelease-data warning
required by [data-migration-policy.md](../data-migration-policy.md).
