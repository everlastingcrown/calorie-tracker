# Portable backup and cloud sync model

Last audited: 2026-09-13 ([FIT-1440](/FIT/issues/FIT-1440)).

Google Drive, OneDrive, and manual JSON backup use the same version 9 `ExportData`
payload. Google Drive wraps it with device and fingerprint metadata rather than
defining a second entity shape. “Yes” below means the value survives an export/import
round-trip, not merely that it appears in serialized JSON. iOS v1 intentionally has no
iCloud transport; local storage and user-directed JSON export/import remain available.

## Shared backup architecture

`src/services/backup/BackupSerializer.ts` is the codec boundary for the canonical
payload. All surfaces use it to create, validate, and restore `ExportData`.
Transport adapters implement `SyncTransport` and treat that JSON as opaque:

- `FileTransport` reads and writes user-selected JSON files.
- `GoogleDriveTransport` locates, downloads, and uploads the Drive backup.

Cloud-specific conflict and device metadata remains an envelope around the same
canonical data. New exports use version 9; version 8 remains importable with explicit
review of unverifiable authored-food references. Versions 1–7 and
pre-consolidation cloud envelopes are rejected with a start-fresh instruction;
they are never normalized, merged, or replayed.

The current shape stores full records only for user-created and quick-add foods. Diary
entries and saved-meal items already carry the portable serving choice alongside
their `foodId`; `foodReferences` now identifies the bundled seed release or
branded database needed to resolve every referenced authored food. The authored
database rows themselves remain device-local.

The current shape preserves every persisted field on those portable foods, health burn
source/provenance, target maintenance calories, each target's signed weight-goal adjustment, and health deletion tombstones.
Restored tombstones delete any matching local health burn and continue to suppress
the provider record during later health syncs.

Before a restore changes any data, import preflights every diary and
saved-meal food ID against the portable food records and the device's installed
foods. Missing sources abort before the SQLite transaction. Drive presents the
missing source names with separate actions for restoring bundled offline foods
and installing a branded database; cancelling leaves the local database
unchanged. After the source is installed, retrying sync completes the restore.

For FIT-1023, the focused export/import/Drive suites were timed on the same runner
with Jest's cache cold: 3.523 s before and 3.124 s after (54 tests in each run).
The adapter layer adds no entity traversal or additional Drive request to the
normal sync path.

## Coverage matrix

| User action or stored entity                                                                                                                                                                                                       | Google Drive | JSON backup | Intentional? | Follow-up or rationale                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add, edit, or delete diary entries, including serving choice                                                                                                                                                                       | Yes          | Yes         | Yes          | Canonical user history. Deletion is represented by absence from the full snapshot.                                                                                                                                                                                                                                         |
| Add quick calories / quick-add foods, with optional protein, carbs, and fat                                                                                                                                                        | Yes          | Yes         | Yes          | Quick-add food rows preserve each supplied macro; blank macro fields remain null through export and restore.                                                                                                                                                                                                               |
| Create or edit custom foods                                                                                                                                                                                                        | Yes          | Yes         | Yes          | Every persisted field on user-created and quick-add records is validated and restored.                                                                                                                                                                                                                                     |
| Use bundled or installed branded foods                                                                                                                                                                                             | Yes          | Yes         | Yes          | Diary and saved-meal references are portable; authored rows are excluded. Restore preflights and names any missing bundled seed or branded source before changing local data.                                                                                                                                              |
| Install or remove an optional branded database                                                                                                                                                                                     | No           | No          | Yes          | Installed payloads are reproducible authored data. [FIT-1020](/FIT/issues/FIT-1020) owns the portable-reference behavior.                                                                                                                                                                                                  |
| Add, edit, or delete manual exercise entries                                                                                                                                                                                       | Yes          | Yes         | Yes          | Canonical user history.                                                                                                                                                                                                                                                                                                    |
| Import exercise from a health provider                                                                                                                                                                                             | Yes          | Yes         | Yes          | Source type/name, sync time, and per-record detail/provenance restore with the entry.                                                                                                                                                                                                                                      |
| Delete a health-imported exercise entry                                                                                                                                                                                            | Yes          | Yes         | Yes          | Deletion tombstones restore and continue to suppress provider re-import.                                                                                                                                                                                                                                                   |
| Create or edit calorie and macro targets                                                                                                                                                                                           | Yes          | Yes         | Yes          | Includes macro approach, profile-backed bodyweight, exact custom g/kg inputs, entered grams/percentages, pre-adjustment calories, activity level, goal and weekly rate, calculated maintenance calories, and the per-target weight-goal adjustment. Final macro grams are derived from the saved target and entered grams. |
| Edit bodyweight in macro targets or the calorie calculator                                                                                                                                                                         | Yes          | Yes         | Yes          | A single profile-backed kilogram value keeps both editors in sync; each surface converts it for display as needed.                                                                                                                                                                                                         |
| Edit calorie target calculator inputs                                                                                                                                                                                              | No           | No          | Yes          | Saved body-metric inputs stay device-local so onboarding can promise they never leave the device; the applied calorie/macro target remains portable.                                                                                                                                                                       |
| Create, rename, edit, or delete a saved meal / eat-again template                                                                                                                                                                  | Yes          | Yes         | Yes          | Both meal-combo headers and items are in the payload.                                                                                                                                                                                                                                                                      |
| Edit user profile and dietary preferences                                                                                                                                                                                          | Yes          | Yes         | Yes          | The complete current `UserProfile` is included.                                                                                                                                                                                                                                                                            |
| Change energy units, measurement system, theme, country, collapsed/hidden diary sections, in-app notification visibility, Eat Again visibility, positive/negative exercise target adjustments, or automatic meal-type time buckets | Yes          | Yes         | Yes          | These allowlisted `appPreferences` keys are included in fingerprints and restore.                                                                                                                                                                                                                                          |
| Favorite or unfavorite a food                                                                                                                                                                                                      | Yes          | Yes         | Yes          | Favorite IDs are portable user intent. Unresolved authored-food references are retained safely until their source is available via [FIT-1020](/FIT/issues/FIT-1020).                                                                                                                                                       |
| Hide a food from Recent                                                                                                                                                                                                            | Yes          | Yes         | Yes          | Hidden-recent IDs follow the same reference behavior, so a temporarily unavailable food stays hidden if its source is later restored.                                                                                                                                                                                      |
| Enable or change the daily meal reminder                                                                                                                                                                                           | Yes          | Yes         | Yes          | Enabled/time intent restores. The OS schedule and notification permission stay device-local; Settings asks the user to activate the restored preference.                                                                                                                                                                   |
| Choose an Apple Health or Health Connect calorie data origin                                                                                                                                                                       | Yes          | Yes         | Yes          | The selected health source identifier restores as intent only. Apple Health or Health Connect permission and connection state stay device-local and must be re-established.                                                                                                                                                |
| Dismiss onboarding, health or calorie targets disclaimer, diary tutorial, add-food gesture help, or food-item long-press help                                                                                                      | No           | No          | Yes          | These acknowledgements and instructional state are device/app-install specific. The iOS diary tutorial flag is stored in the app database so it clears with a fresh install. Existing installs migrate a completed SecureStore flag once when their onboarding record is already present.                                  |
| Snooze or dismiss an update for an installed branded food database                                                                                                                                                                 | No           | No          | Yes          | Update prompts are keyed to database versions installed on this device; installed database payloads and manifest-check timestamps are intentionally device-local.                                                                                                                                                          |
| Connect Google Drive, OneDrive, Apple Health, or Health Connect                                                                                                                                                                    | No           | No          | Yes          | Tokens, permissions, sync status, cursors, device IDs, and provider diagnostics are security- or device-specific.                                                                                                                                                                                                          |
| Download seed versions, search indexes, or schema migrations                                                                                                                                                                       | No           | No          | Yes          | Reproducible implementation bookkeeping, not user-authored state.                                                                                                                                                                                                                                                          |
| Recent/frequent food ranking and meal suggestions                                                                                                                                                                                  | Indirect     | Indirect    | Yes          | Derived from synced diary history; transient suggestion dismissals are per-session.                                                                                                                                                                                                                                        |
| Last manual-export timestamp                                                                                                                                                                                                       | No           | No          | Yes          | Local operational history, not backup content.                                                                                                                                                                                                                                                                             |

The home calorie-summary mode is a portable app preference. New installs default to
showing target calories; tapping the summary can persistently switch it to calories remaining.

Health-synced burn entries use a signed calorie-offset convention. Health Connect and
Apple Health entries are stored as negative values; diary rows calculate their signed display
value from the entry type and, for total calories, the interpolated goal-excluded calorie target. Manual exercise and legacy synced entries may remain positive. Restore
validation accepts negative calories only for `synced_active_calories` and
`synced_total_calories`; active-calorie calculations normalize either synced storage sign to a positive burn adjustment.
Total-calorie entries retain the signed difference from their interpolated goal-excluded
target, so below-target totals remain negative and above-target totals remain positive. The signed
goal effect is saved with each target version, allowing historical days to use the target active
on that date. Older target versions without this field use zero goal effect, since their exact
goal effect cannot be recovered from the maintenance estimate when macros or manual edits differ.

Positive and negative exercise target adjustments are independent portable preferences. Both
default on; existing explicit values are preserved under the same preference keys. Both
apply only to health integration entries; manual exercise (including legacy entries without
a source type) always increases the target. No stored data migration is required. Source
breakdowns used for history targets are derived aggregates and stay out of backups. A synced
total-calorie offset above the goal-excluded target increases the diary target when its positive toggle is on,
while an offset below that target reduces the target when its negative toggle is on. Negative
adjustments cannot take the target below the calculator's 1,000 kcal/day safety floor, except
for synced total burn: an end-of-day reading sets a no-goal target to the actual burn exactly.

Google Drive clear audit events are provider diagnostics and stay local so restoring a
backup cannot overwrite the current device's support history.

## Change detection and conflicts

Google Drive fingerprints every `ExportData` field except `exportedAt`; array
order also affects the fingerprint. There is no legacy
fingerprint compatibility path.

When both sides changed from the last fingerprint, the user chooses the complete
local or Drive snapshot. The current summary compares diary entries, burn entries,
custom foods, saved-meal headers, targets, profile, and app preferences. Saved-meal
item-only edits can change the fingerprint without appearing in the summary;
[FIT-993](/FIT/issues/FIT-993) owns the complete field-level conflict view and has
been updated with this finding.

## Quick Add macro storage

Quick Add macros are stored as nullable values in additive SQLite columns so existing food rows and diary references are preserved. Legacy Quick Add rows migrate as unknown macros (`null`), while supplied values participate in diary and history totals. Backup version 8 preserves these nullable fields identically across JSON, Google Drive, and OneDrive restore paths.

## Macro profile migration

The optional targets.macro_profile and custom g/kg fields are added in place with an additive SQLite migration and defaults empty legacy rows to standard and preserves configured legacy gram or percentage targets as custom; target history and local user data are not rebuilt or deleted. Macro approach accepts grams, percentage, bodyweight, or none; legacy records that stored none as a profile are normalized when edited. These fields are part of the shared Target backup record, import validation, fingerprints, conflict summaries, and round-trip fixture.

## Contract for new persistent features

Every new user-owned entity, persisted collection, or field must update all of:

1. The versioned `ExportData` shape and exporter.
2. Import validation and both overwrite/merge restore semantics.
3. Fingerprinting and a useful conflict-diff group.
4. A full round-trip fixture that asserts every field survives restore.
5. This matrix and the concise Settings disclosure.

Never include credentials, authorization grants, provider diagnostics, stable
device identifiers, or reproducible caches. If a new setting mixes portable user
intent with device capability, back up only the intent and require local
permission/authentication before applying it.

Bodyweight targets also carry optional `macroEditorState` (per-macro locks, locked g/kg inputs, and pre-adjustment chosen grams). SQLite v12 adds this as a nullable JSON column to existing target rows without rewriting target history; older rows use the editor defaults and derive chosen grams from their profile. The shared JSON/Drive target record, import validation, and whole-export fingerprint include this state so restoring a backup preserves lock choices and `Apply macros` calories.

Routine health sync queries the last 30 local calendar days, including the first sync.
A past day is complete once the selected provider/origin has imported an authoritative
total-calorie snapshot after that day ended and that total-calorie burn entry still
exists. Today, empty days, active-only fallbacks, deleted entries, and failed reads
remain eligible. Forced manual syncs query all 30 days, including when an automatic
sync is already running (the manual read follows it). Changing provider or origin
invalidates completion. Completion dates are bounded device-only query bookkeeping
in SecureStore alongside auto-sync status, excluded from portable backups; imported
burn entries remain portable. No SQLite or backup schema migration is needed.

Dataset update strategy (`datasetUpdateStrategy`: `auto`, `notify`, or `manual`)
is a portable app preference included in JSON and Google Drive backups, restore,
fingerprints, and preference conflict comparisons. Older backups omit the field;
new and existing users without a stored value default to `notify`. This is an
additive preference stored in the existing key/value table; no schema migration
or dataset deletion is needed. Installed releases, check timestamps, and prompt
dismissals remain device-local.

Automatic updates currently run on the next foreground check, at most once per
day after a successful check. Changing the strategy triggers an immediate check
that bypasses the previous 24-hour check debounce, including when a check is
already running (the new check follows it). Notify still respects snoozes and
dismissed versions; manual still performs no check. This override is transient
and does not change the portable preference or device-local status format.
They reuse the verified seed installer and validated
branded installer; only installed branded countries are updated. Manual mode
performs no background checks; Data Sources retains explicit refresh and install.
The bundled offline seed remains available without a network download.
In-app notifications are a portable, default-enabled preference (`inAppNotificationsEnabled`). Older backups omit this key and preserve the current preference; users without a stored value default to enabled. Session notification queues and event deduplication are derived device-only state and are excluded from JSON and cloud backups.

Successful automatic and user-confirmed dataset installs emit session-only completion
notifications through the shared in-app queue. Availability prompts appear only in
Notify mode. Both availability and completion honor `inAppNotificationsEnabled`;
disabling notifications does not stop checks or automatic installation. Completion
event IDs are separate from availability IDs so detection cannot suppress completion.

Health burn snapshots (`synced_active_calories` and `synced_total_calories`) accept
finite, nonnegative duration minutes on restore, including zero when interval
metadata is absent or a short interval rounds down. Manual exercise entries still
require a strictly positive duration. JSON and Drive share this validation; the
backup version and SQLite schema are unchanged. Existing zero-duration health
rows remain intact; no migration, deletion, or duration rewrite is needed.

## Authored food reference verification (backup version 9)

Dataset foods remain references rather than full portable records. References now
carry row release provenance, source identity, food name, and a compact exact
nutrition comparison token. JSON, Google Drive, and OneDrive restore all validate
these before writes and require review for missing foods, nutrition changes,
release differences, or legacy unverifiable references. Abort, skip affected
records, and explicit installed-nutrition substitution share the same importer;
missing IDs cannot be substituted. References participate in whole-export
fingerprints and the **Referenced foods** conflict group. SQLite provenance is
nullable and filled only by incoming dataset rows; retained old rows never inherit
a newer installed release. See [compatibility and migration plan](backup-food-reference-migration.md).
