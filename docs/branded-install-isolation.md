# Native branded install transaction isolation

Branded installs ingest into `calorie_tracker_branded_install.db`, a separate,
process-lifetime Expo SQLite connection. The staging file contains only a copy of
the current `foods` table schema, without FTS triggers or user data. Its transaction
can await streamed chunks without opening a transaction or holding a write lock
on `calorie_tracker.db`. Manual and automatic installs use this same repository.

After every chunk has validated and the staging transaction has committed, the
repository attaches the app file to the staging connection. One synchronous
transaction replaces unreferenced old foods, upserts the staged rows, and writes
installed-dataset metadata. All publication queries run on the staging connection
using synchronous SQLite APIs; the singleton app connection never enters an
install transaction. Diary and health mutations on the JS thread therefore
execute before BEGIN or after COMMIT/ROLLBACK and cannot be enlisted in the
installation transaction or run while its write lock is held. Publication failure
restores the old foods, FTS index and dataset metadata while preserving earlier
user writes.
Diary and saved-meal references retain the existing deletion restrictions.

The repository detaches staging after publication. It drops the staging table
in a best-effort cleanup and recreates it before every install, including after
an interrupted process or cleanup failure. A repository-level guard prevents
concurrent installs from overwriting shared staging. Dataset removal also uses
a synchronous transaction, preventing the same rollback/nesting hazard there.
No app schema or portable backup contract changes. The staging file is a
device-only derived cache and is never included in JSON or Drive backups.
Storage preflight now reserves space for staging as well as app growth and the
SQLite transaction journal. Allocated staging pages can be reused by later installs.

## Android and iOS connection lifecycle

Do not use `withExclusiveTransactionAsync` for this import. Expo SDK 55 creates
a temporary connection and closes it afterward; the previously observed Android
crash was an invalid free in `libexpo-sqlite.so` during that close after COMMIT.
The device evidence is recorded in
[the earlier install investigation](plans/2026-08-01-branded-database-install-improvements.md).

Both platforms instead use ordinary `openDatabaseSync` connections kept alive
for the process lifetime. The prepared staging statement is finalized exactly
once, before the staging transaction commits, and neither connection is closed
per installation. ATTACH/DETACH adds/removes a file from the existing staging
connection; it does not create and close an Expo native connection. iOS uses the
same SQLite transaction and attachment APIs, without platform-specific branches.
This avoids the known Android close path; actual device results are still required
before declaring the native fix verified.

## Verification

Host Jest tests execute production SQL with real file-backed SQLite and the Expo
API adapter. The Android and iOS entry paths of the native probe are both covered,
but these host tests do not execute Expo's Android/iOS native implementations.
Existing backup round-trip tests also exercise staged installs with FTS and FK
constraints. The shared probe covers:

- Successful installation and reuse of the staging connection.
- Manual cancellation after a chunk and cancellation before publication commits.
- A malformed final chunk after successful diary and health mutations.
- A real staging constraint error and an app metadata-trigger failure, verifying rollback.
- Diary add/edit/delete (including the delete transaction), exercise create,
  health snapshot replacement and preference writes while staging is open.
- Old food/metadata preservation on failure, FTS validity, no leaked transaction
  or attachment, and a successful subsequent retry.

To run native verification, use a disposable development build on each platform.
Temporarily invoke this from a development-only entry point (do not commit the
invocation into the app):

```ts
import { runNativeBrandedInstallIsolation } from '@/db/testing/runNativeBrandedInstallIsolation';

runNativeBrandedInstallIsolation().then(console.log).catch(console.error);
```

The probe opens uniquely named disposable app/staging files and never accesses
the user's app database. Record six PASS lines per platform, build/SDK version,
and any native logs. Connections deliberately remain open until the process exits;
reset the disposable build's data afterward to remove its test files.

Also verify a real manual and automatic install with a large dataset while
adding/editing/deleting diary entries and syncing the device health provider.
Measure publication duration, UI responsiveness, and diary mutation latency with
100,000 foods. The final synchronous publication can block the JS thread; host
SQL timings cannot establish the Android diary action SLA. This device performance
check and Android/iOS execution of the probe are merge gates.

The Data Sources cancellation confirmation remains in place. FIT-1740 must ship
before this fix; relaxing that guard is separate work.
