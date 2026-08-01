# Branded Database Install Improvements

## Purpose

This document records follow-up performance, reliability, and usability work for
downloadable branded food databases. It is based on Android testing completed on
1 August 2026 with the Hong Kong and Australia datasets.

The immediate install crash is fixed by commits `889e02e` and `9513bbd`. Both
datasets installed successfully afterward. This plan is for remaining work and
should not reopen the resolved crash by reverting to Expo SQLite's exclusive
transaction helper.

## Confirmed Current Behaviour

The installer currently:

1. Downloads a compressed JSON asset to the native file-system cache.
2. Copies the file into JavaScript as base64 and decodes it to bytes.
3. Verifies SHA256.
4. Decompresses, parses, validates, and normalizes all foods in JavaScript.
5. Upserts foods in SQLite batches while maintaining FTS incrementally.
6. Records installed-database metadata in the same transaction.

The UI reports `downloading`, `processing`, `validating`, `extracting`,
`installing`, and `complete` stages. Explicit frame yields allow stage changes to
paint before CPU-heavy work begins.

On-device verification established the following:

- Hong Kong and Australia both install successfully without terminating the app.
- The former crash happened after a successful commit. Android tombstones showed
  an invalid free in `libexpo-sqlite.so` while the temporary connection created
  by `withExclusiveTransactionAsync` was closing.
- Keeping the transaction on the app's long-lived SQLite connection avoids that
  native close path.
- `Processing downloaded file...` is visible, although it can be very brief for
  small datasets.
- A completed-download bar remains visible during extraction. This is accurate
  as historical progress but visually competes with the active extraction state
  and can imply the entire operation is complete.
- Extraction is still noticeably slow on a large dataset.

A single debug-build sample during the Australia install showed approximately
1.0 GB PSS and 1.18 GB RSS; a later sample remained high after completion. These
figures are diagnostic evidence of substantial transient allocation, not a
stable benchmark. Repeat them in a release build with controlled starting state
before setting a memory target.

## Priority 1: Make Progress Semantics Unambiguous

Use one primary active state rather than presenting a completed download bar as
if it were still the main operation.

Recommended presentation:

- Show one overall status heading: `Preparing downloaded file`, `Verifying
download`, `Unpacking database`, `Validating foods`, `Installing foods`, or
  `Ready`.
- Show a determinate bar only when the active stage has a meaningful total.
- Replace the persistent `Download complete` bar with a compact completed-step
  checkmark or secondary text such as `Download complete · Preparing foods`.
- Keep the activity indicator for indeterminate work.
- Do not call parsing, validation, or SQLite work `Downloading`, even when the
  downloaded byte total is 100%.
- Add elapsed time or a calm expectation message only after a stage crosses a
  threshold, for example `Large databases can take a few minutes` after ten
  seconds. Avoid a permanent warning for small installs.

Refine stage names so each represents one kind of work:

| Stage           | User-facing label            | Progress source                       |
| --------------- | ---------------------------- | ------------------------------------- |
| `downloading`   | Downloading                  | Native bytes written / expected bytes |
| `processing`    | Preparing downloaded file    | Indeterminate file-to-JS read         |
| `validating`    | Verifying download           | Indeterminate SHA256                  |
| `decompressing` | Unpacking database           | Compressed bytes consumed, if exposed |
| `parsing`       | Reading food records         | Records or input bytes, if exposed    |
| `installing`    | Saving foods for offline use | Rows committed / total rows           |
| `optimizing`    | Optimizing offline search    | Indeterminate or indexed rows         |
| `complete`      | Ready for offline search     | Complete                              |

`extracting` currently combines decompression, JSON parsing, schema validation,
and normalization. Split it only when the implementation can report the stages
honestly; adding labels without a paint opportunity or measurable boundary does
not improve the experience.

## Priority 2: Measure Before Further Tuning

Add development-only stage timing and memory diagnostics around the install
pipeline. Do not log food contents, barcodes, URLs containing credentials, or
other user data.

Capture:

- asset compressed size and declared food count
- duration of download, file read, checksum, decompression, JSON parse/schema
  validation, normalization, SQLite writes, and final UI refresh
- peak and post-install PSS/RSS on Android during manual profiling
- number and size of SQLite batches
- time to first valid FTS search after commit
- cancellation stage and result

Create a repeatable benchmark matrix:

- Hong Kong as the small regression dataset
- Australia as the large regression dataset
- clean install and same-country update paths
- a mid-range primary Android device and a constrained/older Android device
- debug builds for investigation and release builds for acceptance decisions

Exclude network variability when comparing processing changes by caching the
same verified asset locally. Record device, build type, dataset version, food
count, compressed size, database size before/after, and thermal state with every
result. Set concrete time and memory budgets only after collecting this baseline.

## Priority 3: Reduce JavaScript Copies and Peak Memory

The current Android path can temporarily retain several representations of the
same dataset: a base64 string, compressed bytes, decompressed bytes, UTF-8 text,
parsed objects, Zod output, normalized foods, flattened SQLite bind arrays, and
native SQLite/FTS allocations.

Investigate these changes in order:

1. Replace legacy `readAsStringAsync(..., { encoding: 'base64' })` with the SDK
   55 `File.bytes()` or a `FileHandle` chunked reader. Confirm device support and
   measure bridge allocations before adopting it.
2. Validate and normalize records in bounded chunks instead of deep-parsing the
   entire array with Zod and then cloning it again during normalization. Preserve
   the same payload contract and fail the transaction on the first invalid row.
3. Change the repository boundary from `install(database, Food[])` to a bounded
   ingestion API or `AsyncIterable<Food>` so the complete normalized dataset does
   not need to remain resident during SQLite installation.
4. Release processed raw records as chunks are committed. Ensure cancellation or
   failure still rolls back foods and metadata atomically.
5. Reassess SQLite batch size using Android measurements. Larger batches reduce
   bridge calls but create larger SQL strings and bind arrays; smaller batches
   reduce peak allocations but increase native crossings.
6. Throttle progress callbacks to a frame or a minimum row/byte delta so progress
   reporting does not become a performance cost itself.

Any chunked design must retain the existing safeguards: maximum size checks,
SHA256 verification before trusting content, schema validation, additive data
handling, retained diary/meal references, and atomic installed metadata.

## Priority 4: Move Work Out of the JSON Runtime Path

If bounded JSON ingestion is still too slow or memory-heavy, change the release
artifact rather than adding more UI-thread workarounds.

Evaluate two formats in the data repository:

### Streamable records

Publish gzip-compressed NDJSON (one food per line). This allows native or bounded
JavaScript decompression, validation, normalization, and insertion without
materializing a complete JSON array. The manifest must identify the format and
schema version so old app releases do not consume incompatible assets.

### Prebuilt SQLite country shards

Publish a verified SQLite asset whose tables are designed for bulk transfer into
the app database, or search the shard separately. This moves JSON parsing and
most normalization to the production data pipeline.

Before choosing this route, prototype and measure:

- native download/decompression and safe temporary-file handling
- schema/application version validation in addition to SHA256
- `ATTACH` plus `INSERT ... SELECT` performance
- FTS build strategy and resulting database size
- update, downgrade, cancellation, rollback, and crash recovery
- preservation of diary and meal references
- compatibility across Android/iOS SQLite versions

Prebuilt SQLite is likely the highest-throughput option, but it has the largest
migration and compatibility surface. Use benchmark evidence to justify it.

## Priority 5: Installation Progress, Cancellation, and Recovery

The service checks cancellation between download and normalization chunks, but a
cancel request during the SQLite transaction cannot currently interrupt the
repository work. The UI should not imply otherwise.

Options:

- Disable or relabel Cancel once the atomic database commit starts, with text
  such as `Finishing installation...`.
- Alternatively, pass a cancellation signal into bounded repository ingestion
  and check it between batches. Roll back the transaction on cancellation.
- Prevent two installs/removals from starting concurrently.
- Define expected behaviour when the app backgrounds, Android kills the process,
  or storage fills during an install.
- Preflight available disk space against compressed asset size, expected
  decompressed size, database growth, and transaction temporary space.
- On next launch, clean abandoned cache files and verify that metadata never
  advertises a partially installed database.

Long-running background installation may eventually warrant an Android
foreground service or WorkManager task, but only after measuring real background
failure rates and considering the cross-platform architecture.

## Priority 6: SQLite and FTS Follow-up

Keep the current crash regression test. Do not restore
`withExclusiveTransactionAsync` for this import merely to isolate the
transaction: Expo SDK 55 creates and closes a temporary native connection, and
that close was the confirmed crash site. Reconsider it only after upgrading Expo
SQLite and reproducing the install matrix on Android.

Profile these alternatives independently:

- reuse a prepared upsert statement within the transaction
- tune multi-row batch size by bound parameter bytes, not only row count
- report committed-row progress from the repository
- compare live FTS triggers with a safe, bounded post-import indexing strategy
- run `PRAGMA optimize` only if measurements show a search benefit worth its cost

Every alternative must keep search correct immediately after commit and avoid a
second full in-memory representation of the food library.

## Acceptance Checklist for Future Changes

- Install and update Hong Kong and Australia on Android without a native crash.
- Confirm the installed metadata, row count, sample barcode lookup, and FTS
  search after commit and after app restart.
- Confirm diary and saved-meal food references survive same-country updates.
- Verify download, processing, validation, install, cancellation, network error,
  checksum error, malformed payload, insufficient storage, and background/resume
  states.
- Verify light and dark themes and screen-reader labels for every changed stage.
- Ensure no stage remains at `Downloading... 100%` while non-download work runs.
- Compare release-build timing and peak memory with the recorded baseline.
- Run focused service/repository/UI tests, type-check, and Android manual testing.
- Update Playwright labels and Maestro flows if visible text or navigation changes.

## Suggested Delivery Order

1. Simplify the progress UI to one active stage and add stage timing diagnostics.
2. Establish release-build Hong Kong/Australia benchmarks.
3. Replace the base64 file read and add real repository row progress.
4. Implement bounded validation/normalization/SQLite ingestion.
5. Re-profile and decide whether NDJSON or prebuilt SQLite assets are justified.
6. Add background recovery and disk-space handling based on measured failures.
