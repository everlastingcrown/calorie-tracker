# Branded Database Install Benchmark

Status: instrumentation implemented; representative Android baseline collection pending an attached
mid-range and constrained device. No Android device was available to the implementation workspace on
2026-08-02, so this document does not invent baseline values.

## Diagnostic contract

Development builds emit one `[BrandedFoodDatabaseInstall]` JSON record per attempted install. It
contains only dataset metadata and aggregate measurements: country/database identifiers, version,
compressed bytes, declared/installed row counts, stage durations, normalization chunk count, SQLite
batch count/size, database bytes before/after, FTS readiness, result, and cancellation stage. Release
builds do not emit or collect these diagnostics.

The allowlist intentionally excludes food contents, names, brands, barcodes, asset URLs, request
headers, and credentials. The repository may use the first installed food name internally to verify
FTS, but neither the query nor the result row is reported.

Stage durations are `download`, native `fileRead`, `checksum`, `decompression`, `jsonParse`,
`schemaValidation`, `normalization`, `sqliteWrites`, first valid `ftsSearch`, and `finalUiRefresh`.
Android PSS/RSS and thermal state are sampled externally because JavaScript heap figures do not
represent native SQLite, FTS, decompression, or process memory.

## Fixed-asset setup

Use the exact verified Hong Kong and Australia release assets for every comparison. Record each
asset's release tag, SHA256, compressed size, declared food count, and manifest in the run folder.
Serve the frozen files from the benchmark host instead of the public release URL:

```sh
cd /path/to/frozen-release-assets
python3 -m http.server 8765 --bind 127.0.0.1
adb reverse tcp:8765 tcp:8765
```

Point a benchmark build's `EXPO_PUBLIC_BRANDED_FOOD_DB_MANIFEST_URL` at
`http://127.0.0.1:8765/foods.manifest.json`. The manifest must retain the production SHA256 and food
count while its asset URLs point to the same loopback server. This removes internet variability while
preserving the app's download, size, and checksum paths.

## Run procedure

1. Record device model, Android version, build type/commit, dataset release tag, SHA256, food count,
   compressed bytes, battery percentage, and whether the device is charging.
2. Let the device reach a stable thermal state. Close other apps and force-stop Calorie Tracker.
3. For a clean-install run, clear app data, complete setup without a branded database, then reopen the
   Data Sources screen. For an update run, first install the immediately preceding frozen release for
   the same country.
4. Start the sampler, then trigger exactly one install in the app:

   ```sh
   scripts/benchmark-branded-db-install.sh \
     com.github.everlastingcrown.calorietracker \
     benchmark-output/midrange-debug-hk-clean
   ```

5. Preserve `install-diagnostics.log`, `memory.tsv`, `memory-summary.tsv`, `meminfo-after.txt`, and both
   thermal snapshots. Copy the final JSON and peak/post-install PSS/RSS into the results table.
6. Verify the installed row count, a barcode lookup, and FTS search after commit and again after an app
   restart. Run each cell three times; report the median duration and maximum memory value.

For release-build comparisons, Android Studio/Perfetto and `dumpsys meminfo` remain valid, but the
development-only JSON record is intentionally absent. Capture stage markers from a matched internal
profiling build made from the same commit and compiler configuration, and use the production release
build only for total wall-clock and memory comparison. Never enable diagnostic logging in a shipped
release artifact.

## Required matrix

| Dataset           | Scenario            | Device class      | Build   | Runs | Baseline           |
| ----------------- | ------------------- | ----------------- | ------- | ---: | ------------------ |
| Hong Kong (small) | Clean install       | Mid-range primary | Debug   |    3 | Pending device run |
| Hong Kong (small) | Same-country update | Mid-range primary | Debug   |    3 | Pending device run |
| Australia (large) | Clean install       | Mid-range primary | Debug   |    3 | Pending device run |
| Australia (large) | Same-country update | Mid-range primary | Debug   |    3 | Pending device run |
| Hong Kong (small) | Clean install       | Constrained/older | Debug   |    3 | Pending device run |
| Hong Kong (small) | Same-country update | Constrained/older | Debug   |    3 | Pending device run |
| Australia (large) | Clean install       | Constrained/older | Debug   |    3 | Pending device run |
| Australia (large) | Same-country update | Constrained/older | Debug   |    3 | Pending device run |
| Hong Kong (small) | Clean install       | Mid-range primary | Release |    3 | Pending device run |
| Hong Kong (small) | Same-country update | Mid-range primary | Release |    3 | Pending device run |
| Australia (large) | Clean install       | Mid-range primary | Release |    3 | Pending device run |
| Australia (large) | Same-country update | Mid-range primary | Release |    3 | Pending device run |
| Hong Kong (small) | Clean install       | Constrained/older | Release |    3 | Pending device run |
| Hong Kong (small) | Same-country update | Constrained/older | Release |    3 | Pending device run |
| Australia (large) | Clean install       | Constrained/older | Release |    3 | Pending device run |
| Australia (large) | Same-country update | Constrained/older | Release |    3 | Pending device run |

Each completed cell must record device/model, Android version, build/commit, dataset version, SHA256,
food count, compressed size, database size before/after, every stage duration, total wall-clock, peak
and post-install PSS/RSS, thermal state before/after, cancellation result when tested, and FTS readiness.
This issue intentionally sets no pass/fail time or memory budget; budgets should be proposed only after
the representative baseline is collected.
