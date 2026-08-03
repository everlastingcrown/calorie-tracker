# Branded Database Install Benchmark

Status: instrumentation implemented; Hong Kong and Australia clean-install baselines collected on an
attached mid-range Android device. On 2026-08-02, the board accepted these debug-build results as the
baseline for this issue. The remaining matrix cells are retained for future comparisons but are not a
release requirement.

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

The complete comparison matrix remains the recommended protocol when device-lab capacity is
available. The two populated clean-install cells below are the board-approved initial baseline.

| Dataset           | Scenario            | Device class      | Build   | Runs | Baseline                                                                            |
| ----------------- | ------------------- | ----------------- | ------- | ---: | ----------------------------------------------------------------------------------- |
| Hong Kong (small) | Clean install       | Mid-range primary | Debug   |    3 | Collected: median instrumented stages 6.44 s; max PSS/RSS 518,694/698,856 KB        |
| Hong Kong (small) | Same-country update | Mid-range primary | Debug   |    3 | Pending device run                                                                  |
| Australia (large) | Clean install       | Mid-range primary | Debug   |    3 | Collected: median instrumented stages 126.344 s; max PSS/RSS 1,031,879/1,209,784 KB |
| Australia (large) | Same-country update | Mid-range primary | Debug   |    3 | Pending device run                                                                  |
| Hong Kong (small) | Clean install       | Constrained/older | Debug   |    3 | Pending device run                                                                  |
| Hong Kong (small) | Same-country update | Constrained/older | Debug   |    3 | Pending device run                                                                  |
| Australia (large) | Clean install       | Constrained/older | Debug   |    3 | Pending device run                                                                  |
| Australia (large) | Same-country update | Constrained/older | Debug   |    3 | Pending device run                                                                  |
| Hong Kong (small) | Clean install       | Mid-range primary | Release |    3 | Pending device run                                                                  |
| Hong Kong (small) | Same-country update | Mid-range primary | Release |    3 | Pending device run                                                                  |
| Australia (large) | Clean install       | Mid-range primary | Release |    3 | Pending device run                                                                  |
| Australia (large) | Same-country update | Mid-range primary | Release |    3 | Pending device run                                                                  |
| Hong Kong (small) | Clean install       | Constrained/older | Release |    3 | Pending device run                                                                  |
| Hong Kong (small) | Same-country update | Constrained/older | Release |    3 | Pending device run                                                                  |
| Australia (large) | Clean install       | Constrained/older | Release |    3 | Pending device run                                                                  |
| Australia (large) | Same-country update | Constrained/older | Release |    3 | Pending device run                                                                  |

Each completed cell must record device/model, Android version, build/commit, dataset version, SHA256,
food count, compressed size, database size before/after, every stage duration, total wall-clock, peak
and post-install PSS/RSS, thermal state before/after, cancellation result when tested, and FTS readiness.
This issue intentionally sets no pass/fail time or memory budget; budgets should be proposed only after
the representative baseline is collected.

## Bounded-ingestion batch decision

FIT-973 retains the measured baseline's 40-row SQLite batch size while changing the outer ingestion
boundary to 2,000-row normalized chunks. A 40-row statement binds 840 values across the bridge. The
Australia baseline already spent about 30–32 seconds in SQLite writes, so reducing the batch would add
native crossings to a material stage; increasing it would grow the SQL string and flattened bind array
while the objective of this change is lower peak allocation. Holding the inner batch constant isolates
the memory effect of removing base64, full-payload Zod output, and the full normalized-food array.

Run the same fixed-asset Hong Kong and Australia procedure after FIT-973 on an attached Android device.
Record the post-change result alongside the baseline before changing the 40-row batch; only tune it if
the comparison shows SQLite bridge overhead or bind allocation remains the limiting factor.

## Collected results

### Hong Kong (small) — clean install — mid-range primary — debug

Collected 2026-08-02 using the public release path (not a frozen local host). Because download is
reported as its own stage, it is excluded from processing-stage comparisons; do not treat this run's
download duration as a controlled network baseline. Future download comparisons must use the
fixed-asset setup above.

| Field                         | Value                                                                                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device / Android              | CPH2689 / Android 16                                                                                                                                            |
| Build                         | Debug `1.0.0`, commit `3e8edee`                                                                                                                                 |
| Battery                       | 52%, not charging (recorded before the session)                                                                                                                 |
| Dataset                       | Hong Kong `off-hk`, `2.1.0+20260730T105256Z`                                                                                                                    |
| SHA256                        | `61b813ac4d193618c9cf443f43b4c153c9348795356f7d464efe49d5ee1b4b08`                                                                                              |
| Compressed bytes / food count | 199,053 / 2,881                                                                                                                                                 |
| Source / licence              | Open Food Facts / ODbL 1.0                                                                                                                                      |
| Thermal state                 | `Thermal Status: 0` before and after every run; no throttling reported                                                                                          |
| Verification                  | All three installs completed; FTS was ready; after every restart, FTS search for `Black Pepper Chicken Brest` and barcode lookup for `0000798814151` succeeded. |
| Cancellation                  | Not tested                                                                                                                                                      |

The sampler-to-diagnostic time includes the
operator's manual install tap, so it is recorded below but is not used as an app-only duration. The
instrumented-stage total is the sum of the diagnostic stages.

| Run              | Sampler-to-diagnostic | Instrumented stages | DB bytes (before → after) | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| ---------------- | --------------------: | ------------------: | ------------------------: | ------------------: | --------------------------: |
| 1 (`run-2`)      |              10.956 s |             6.518 s |     1,060,864 → 2,072,576 |   515,688 / 693,684 |           519,516 / 697,516 |
| 2 (`run-3`)      |               9.912 s |             6.365 s |     1,085,440 → 2,056,192 |   518,694 / 698,856 |           517,214 / 697,376 |
| 3 (`run-4`)      |               9.022 s |             6.439 s |     1,101,824 → 2,105,344 |   491,271 / 670,788 |           497,059 / 676,572 |
| Median / maximum |           9.912 s / — |         6.439 s / — |                         — |   518,694 / 698,856 |                           — |

| Run         |     Download |  File read |   Checksum | Decompression | JSON parse | Schema validation | Normalization | SQLite writes | FTS search | Final UI refresh |
| ----------- | -----------: | ---------: | ---------: | ------------: | ---------: | ----------------: | ------------: | ------------: | ---------: | ---------------: |
| 1 (`run-2`) | 1,061.822 ms | 365.233 ms | 228.429 ms |  2,216.810 ms |  25.204 ms |        506.375 ms |    514.853 ms |  1,499.129 ms |  14.541 ms |        85.128 ms |
| 2 (`run-3`) | 1,106.166 ms | 379.088 ms | 227.360 ms |  2,231.795 ms |  21.076 ms |        499.180 ms |    541.785 ms |  1,275.072 ms |   8.041 ms |        75.574 ms |
| 3 (`run-4`) | 1,461.743 ms |  94.773 ms | 222.122 ms |  2,107.704 ms |  22.002 ms |        501.815 ms |    511.149 ms |  1,439.650 ms |   4.554 ms |        73.506 ms |

### Australia (large) — clean install — mid-range primary — debug

Collected 2026-08-02 using the public release path (not a frozen local host), on the same device and
debug build as the Hong Kong baseline. As above, download duration is not a controlled network
baseline and is excluded from processing-stage comparisons.

| Field                         | Value                                                                                                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device / Android              | CPH2689 / Android 16                                                                                                                                                                          |
| Build                         | Debug `1.0.0`, commit `3e8edee`                                                                                                                                                               |
| Battery                       | Not recorded in the diagnostic run folder                                                                                                                                                     |
| Dataset                       | Australia `off-au`, `2.1.0+20260730T105256Z` (release `food-seed-v2.1.0-20260730T105256Z`)                                                                                                    |
| SHA256                        | `27e112e34c9acda130ac17569effe8117659baedaa56d9f57d8ffb9657ba9fa1`                                                                                                                            |
| Compressed bytes / food count | 3,728,137 / 58,660                                                                                                                                                                            |
| Source / licence              | Open Food Facts / ODbL 1.0                                                                                                                                                                    |
| Thermal state                 | `Thermal Status: 0` before and after every run; no throttling reported                                                                                                                        |
| Verification                  | All three installs completed with 58,660 rows and FTS ready. After every restart, barcode lookup for `4088700110706` (`NUT BUTTER PEANUT BUTTER & ALMOND BAR – Hillcrest – 175 g`) succeeded. |
| Cancellation                  | Not tested                                                                                                                                                                                    |

The sampler-to-diagnostic time includes the operator's manual install tap, so it is recorded below
but is not used as an app-only duration. The instrumented-stage total is the sum of the diagnostic
stages. Post-install PSS/RSS is from the preserved `dumpsys meminfo` snapshot.

| Run              | Sampler-to-diagnostic | Instrumented stages | DB bytes (before → after) |   Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| ---------------- | --------------------: | ------------------: | ------------------------: | --------------------: | --------------------------: |
| 1                |             131.852 s |           129.132 s |    1,056,768 → 21,655,552 |   977,897 / 1,156,648 |         939,646 / 1,117,612 |
| 2                |             125.720 s |           123.194 s |    1,089,536 → 21,766,144 |   972,479 / 1,150,792 |         930,959 / 1,109,424 |
| 3                |             128.275 s |           126.344 s |    1,081,344 → 21,700,608 | 1,031,879 / 1,209,784 |         856,514 / 1,034,312 |
| Median / maximum |         128.275 s / — |       126.344 s / — |                         — | 1,031,879 / 1,209,784 |                           — |

| Run |     Download |  File read |     Checksum | Decompression | JSON parse | Schema validation | Normalization | SQLite writes | FTS search | Final UI refresh |
| --- | -----------: | ---------: | -----------: | ------------: | ---------: | ----------------: | ------------: | ------------: | ---------: | ---------------: |
| 1   | 2,079.907 ms | 433.359 ms | 4,281.072 ms | 70,473.370 ms | 635.700 ms |     16,147.841 ms |  3,049.600 ms | 31,655.058 ms |   6.314 ms |       370.234 ms |
| 2   | 1,207.181 ms | 440.084 ms | 4,299.670 ms | 65,646.666 ms | 682.467 ms |     16,605.493 ms |  2,849.017 ms | 31,080.863 ms |   2.384 ms |       380.120 ms |
| 3   | 1,397.565 ms | 448.471 ms | 4,235.056 ms | 69,640.704 ms | 680.962 ms |     16,785.952 ms |  3,143.859 ms | 29,627.956 ms |   6.464 ms |       376.749 ms |
