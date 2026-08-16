# Branded Database Install Benchmark

Status: instrumentation implemented; the original Hong Kong and Australia clean-install baselines,
post-FIT-973 comparison, and a stage-separated v3 clean-install collection have been recorded on an
attached mid-range Android device. On 2026-08-02, the board accepted the original debug-build results
as the baseline for this issue. The remaining matrix cells are retained for future comparisons but are
not a release requirement.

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
`schemaValidation`, `normalization`, SQLite-only `sqliteWrites`, first valid `ftsSearch`, and
`finalUiRefresh`. The separate `totalProcessingMs` wall-time metric starts when the
downloaded bytes enter processing and stops at commit; it excludes download, post-commit FTS
verification, and UI refresh. It is the authoritative end-to-end processing number and must not be
added to the individual stages. `sqliteWrites` includes only awaited SQLite calls and transaction
begin/commit overhead; time awaiting the normalization iterator is reported only as `normalization`.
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
food count, compressed size, database size before/after, every stage duration, `totalProcessingMs`, peak
and post-install PSS/RSS, thermal state before/after, cancellation result when tested, and FTS readiness.
This issue intentionally sets no pass/fail time or memory budget; budgets should be proposed only after
the representative baseline is collected.

## Timing attribution correction

Runs collected before FIT-1008 measured `sqliteWrites` around consumption of the lazy normalization
iterator. Those values therefore include normalization wait time and cannot be added to
`normalization` or used as SQLite-only evidence. They remain below as explicitly labelled historical
raw data, but the old summed "instrumented stages" values are not valid processing totals.

The v3 clean-install collection below uses the corrected diagnostic fields. Populate future
like-for-like frozen-asset runs directly from those fields; do not derive total processing by summing
stages.

| Dataset              | Runs | Total processing (`totalProcessingMs`) | Normalization | SQLite only (`sqliteWrites`) | Status                                    |
| -------------------- | ---: | -------------------------------------: | ------------: | ---------------------------: | ----------------------------------------- |
| Hong Kong (`off-hk`) |    3 |                                2.353 s |     33.968 ms |                 1,279.043 ms | Collected in v3; host/commit not retained |
| Australia (`off-au`) |    3 |                               28.729 s |    764.999 ms |                19,906.020 ms | Collected in v3; host/commit not retained |

## Bounded-ingestion batch decision

FIT-973 retained the measured baseline's 40-row SQLite batch size while changing the outer ingestion
boundary to 2,000-row normalized chunks. A 40-row statement binds 840 values across the bridge. At the
time, holding the inner batch constant isolated the memory effect of removing base64, full-payload Zod
output, and the full normalized-food array.

The post-FIT-973 Hong Kong and Australia clean-install results below retain the 40-row SQLite batch.
The corrected v3 results subsequently showed that SQLite-only writes dominate Australia processing, and
the separate batch-size experiment now supplies controlled follow-up evidence for considering a larger
batch. It is not a replacement for the three-run baseline because each tested size has one run.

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

The sampler-to-diagnostic time includes the operator's manual install tap, so it is recorded below but
is not used as an app-only duration. The legacy summed-stage value double-counts normalization inside
the historical SQLite span and is retained only to preserve the original run record.

| Run              | Sampler-to-diagnostic | Instrumented stages | DB bytes (before → after) | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| ---------------- | --------------------: | ------------------: | ------------------------: | ------------------: | --------------------------: |
| 1 (`run-2`)      |              10.956 s |             6.518 s |     1,060,864 → 2,072,576 |   515,688 / 693,684 |           519,516 / 697,516 |
| 2 (`run-3`)      |               9.912 s |             6.365 s |     1,085,440 → 2,056,192 |   518,694 / 698,856 |           517,214 / 697,376 |
| 3 (`run-4`)      |               9.022 s |             6.439 s |     1,101,824 → 2,105,344 |   491,271 / 670,788 |           497,059 / 676,572 |
| Median / maximum |           9.912 s / — |         6.439 s / — |                         — |   518,694 / 698,856 |                           — |

| Run         |     Download |  File read |   Checksum | Decompression | JSON parse | Schema validation | Normalization | Legacy SQLite span | FTS search | Final UI refresh |
| ----------- | -----------: | ---------: | ---------: | ------------: | ---------: | ----------------: | ------------: | -----------------: | ---------: | ---------------: |
| 1 (`run-2`) | 1,061.822 ms | 365.233 ms | 228.429 ms |  2,216.810 ms |  25.204 ms |        506.375 ms |    514.853 ms |       1,499.129 ms |  14.541 ms |        85.128 ms |
| 2 (`run-3`) | 1,106.166 ms | 379.088 ms | 227.360 ms |  2,231.795 ms |  21.076 ms |        499.180 ms |    541.785 ms |       1,275.072 ms |   8.041 ms |        75.574 ms |
| 3 (`run-4`) | 1,461.743 ms |  94.773 ms | 222.122 ms |  2,107.704 ms |  22.002 ms |        501.815 ms |    511.149 ms |       1,439.650 ms |   4.554 ms |        73.506 ms |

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
but is not used as an app-only duration. The legacy summed-stage value double-counts normalization
inside the historical SQLite span. Post-install PSS/RSS is from the preserved `dumpsys meminfo`
snapshot.

| Run              | Sampler-to-diagnostic | Instrumented stages | DB bytes (before → after) |   Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| ---------------- | --------------------: | ------------------: | ------------------------: | --------------------: | --------------------------: |
| 1                |             131.852 s |           129.132 s |    1,056,768 → 21,655,552 |   977,897 / 1,156,648 |         939,646 / 1,117,612 |
| 2                |             125.720 s |           123.194 s |    1,089,536 → 21,766,144 |   972,479 / 1,150,792 |         930,959 / 1,109,424 |
| 3                |             128.275 s |           126.344 s |    1,081,344 → 21,700,608 | 1,031,879 / 1,209,784 |         856,514 / 1,034,312 |
| Median / maximum |         128.275 s / — |       126.344 s / — |                         — | 1,031,879 / 1,209,784 |                           — |

| Run |     Download |  File read |     Checksum | Decompression | JSON parse | Schema validation | Normalization | Legacy SQLite span | FTS search | Final UI refresh |
| --- | -----------: | ---------: | -----------: | ------------: | ---------: | ----------------: | ------------: | -----------------: | ---------: | ---------------: |
| 1   | 2,079.907 ms | 433.359 ms | 4,281.072 ms | 70,473.370 ms | 635.700 ms |     16,147.841 ms |  3,049.600 ms |      31,655.058 ms |   6.314 ms |       370.234 ms |
| 2   | 1,207.181 ms | 440.084 ms | 4,299.670 ms | 65,646.666 ms | 682.467 ms |     16,605.493 ms |  2,849.017 ms |      31,080.863 ms |   2.384 ms |       380.120 ms |
| 3   | 1,397.565 ms | 448.471 ms | 4,235.056 ms | 69,640.704 ms | 680.962 ms |     16,785.952 ms |  3,143.859 ms |      29,627.956 ms |   6.464 ms |       376.749 ms |

## Post-FIT-973 clean-install comparison

Collected 2026-08-04 from `benchmark-output/v2` after
`4175a09af7bc440c9375e90059bc7cd9276f5839` (FIT-973). These runs exercise the bounded
ingestion implementation: both datasets use 2,000-row normalization chunks and retain the 40-row
SQLite batch. The same verified release assets used for the accepted baseline were used here; their
metadata is carried forward below. The v2 artifacts do not independently preserve battery/charging
state, release-host setup, or post-restart barcode verification.

| Field                         | Hong Kong                                                          | Australia                                                                        |
| ----------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Device / Android              | CPH2689 / Android 16                                               | CPH2689 / Android 16                                                             |
| Build                         | Debug `1.0.0`, post-FIT-973 commit `4175a09`                       | Debug `1.0.0`, post-FIT-973 commit `4175a09`                                     |
| Dataset / release             | `off-hk`, `2.1.0+20260730T105256Z`                                 | `off-au`, `2.1.0+20260730T105256Z` (release `food-seed-v2.1.0-20260730T105256Z`) |
| SHA256                        | `61b813ac4d193618c9cf443f43b4c153c9348795356f7d464efe49d5ee1b4b08` | `27e112e34c9acda130ac17569effe8117659baedaa56d9f57d8ffb9657ba9fa1`               |
| Compressed bytes / food count | 199,053 / 2,881                                                    | 3,728,137 / 58,660                                                               |
| Source / licence              | Open Food Facts / ODbL 1.0                                         | Open Food Facts / ODbL 1.0                                                       |

All six installs completed, installed the expected row count, and reported a successful first valid FTS
search. Thermal status was `0` before and after every run. These pre-FIT-1008 summed-stage totals both
include download and double-count normalization, so they are retained only as historical observations.

| Dataset              | Runs | Median instrumented stages | Maximum peak PSS / RSS (KB) | Median post-install PSS / RSS (KB) | Chunks / SQLite batches |
| -------------------- | ---: | -------------------------: | --------------------------: | ---------------------------------: | ----------------------: |
| Hong Kong (`off-hk`) |    3 |                    7.611 s |           485,664 / 664,092 |                  473,251 / 649,216 |                  2 / 73 |
| Australia (`off-au`) |    3 |                  148.424 s |         985,398 / 1,165,196 |                949,558 / 1,123,936 |              30 / 1,467 |

### Hong Kong (small) — post-FIT-973

FTS readiness was true in every run. Database bytes were 1,060,864 → 2,072,576 in runs 1–2 and
1,089,536 → 2,039,808 in run 3.

| Run | Instrumented stages | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| --- | ------------------: | ------------------: | --------------------------: |
| 1   |             8.139 s |   473,455 / 649,420 |           473,251 / 649,216 |
| 2   |             7.445 s |   485,664 / 664,092 |           486,444 / 664,872 |
| 3   |             7.611 s |   464,855 / 641,872 |           461,299 / 638,316 |

| Run |     Download | File read |   Checksum | Decompression | JSON parse | Schema validation | Normalization | Legacy SQLite span | FTS search | Final UI refresh |
| --- | -----------: | --------: | ---------: | ------------: | ---------: | ----------------: | ------------: | -----------------: | ---------: | ---------------: |
| 1   | 1,682.145 ms |  5.861 ms | 226.862 ms |  2,186.846 ms |  21.485 ms |          0.351 ms |    529.028 ms |       3,398.245 ms |   7.230 ms |        80.607 ms |
| 2   |   680.365 ms |  6.337 ms | 223.383 ms |  2,230.012 ms |  22.511 ms |          0.516 ms |    532.780 ms |       3,669.981 ms |   5.569 ms |        73.588 ms |
| 3   |   641.750 ms |  6.501 ms | 214.391 ms |  2,239.442 ms |  22.634 ms |          0.493 ms |    541.047 ms |       3,846.010 ms |  14.821 ms |        84.066 ms |

### Australia (large) — post-FIT-973

FTS readiness was true in every run. Database bytes were 1,060,864 → 21,663,744 in every run.

| Run | Instrumented stages | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| --- | ------------------: | ------------------: | --------------------------: |
| 1   |           148.424 s | 985,398 / 1,165,196 |         944,389 / 1,091,400 |
| 2   |           162.018 s | 964,002 / 1,138,372 |         949,558 / 1,123,936 |
| 3   |           138.342 s | 977,112 / 1,152,424 |         953,260 / 1,128,388 |

| Run |     Download |  File read |     Checksum | Decompression | JSON parse | Schema validation | Normalization | Legacy SQLite span | FTS search | Final UI refresh |
| --- | -----------: | ---------: | -----------: | ------------: | ---------: | ----------------: | ------------: | -----------------: | ---------: | ---------------: |
| 1   |   514.841 ms |  84.997 ms | 4,227.837 ms | 61,657.015 ms | 707.901 ms |          1.897 ms | 16,760.477 ms |      64,092.573 ms |   4.725 ms |       371.381 ms |
| 2   | 1,148.675 ms |  96.947 ms | 4,323.123 ms | 66,947.027 ms | 722.556 ms |          0.587 ms | 17,320.634 ms |      71,044.241 ms |   6.744 ms |       407.555 ms |
| 3   |   777.308 ms | 107.129 ms | 6,299.290 ms | 64,739.555 ms | 649.003 ms |          1.612 ms | 13,535.656 ms |      51,870.565 ms |   6.888 ms |       354.957 ms |

### Comparison with the accepted baseline

The bounded-ingestion run lowered the observed maximum peak memory for both datasets, but increased
the median instrumented duration. The difference is directional rather than a release budget because
the two collections were run on different dates and the v2 artifacts do not retain all controlled-run
metadata.

| Dataset   | Median instrumented stages: baseline → FIT-973 |             Change | Maximum peak PSS: baseline → FIT-973 |             Change | Maximum peak RSS: baseline → FIT-973 |             Change |
| --------- | ---------------------------------------------: | -----------------: | -----------------------------------: | -----------------: | -----------------------------------: | -----------------: |
| Hong Kong |                              6.439 s → 7.611 s |  +1.172 s (+18.2%) |                 518,694 → 485,664 KB | −33,030 KB (−6.4%) |                 698,856 → 664,092 KB | −34,764 KB (−5.0%) |
| Australia |                          126.344 s → 148.424 s | +22.080 s (+17.5%) |               1,031,879 → 985,398 KB | −46,481 KB (−4.5%) |             1,209,784 → 1,165,196 KB | −44,588 KB (−3.7%) |

The old write spans cannot identify SQLite as the next tuning target because they include time awaiting
normalization. Use the new `totalProcessingMs`, `normalization`, and SQLite-only `sqliteWrites` medians
from the same frozen HK and AU assets before choosing the next performance lever.

## v3 stage-separated clean-install collection

`benchmark-output/v3` contains the first preserved runs with FIT-1008's corrected timing attribution.
They use dataset version `2.2.0+20260802T005635Z`, 2,000-row normalization chunks, and the default
40-row SQLite batch. The run folders identify debug builds but do not preserve the commit, release-host
configuration, SHA256, battery/charging state, or manifest-declared food count (`declaredFoodCount` is
`null` in every diagnostic). Consequently, these are useful corrected device measurements, but not a
controlled comparison with the accepted 2026-08-02 baseline or v2 collection. All six installs completed,
reported a successful first valid FTS search, and recorded thermal status `0` before and after.

### Hong Kong (small) — clean install — v3

The artifact reports 2,896 installed foods from a 200,092-byte compressed asset. Median processing was
2.353 s; SQLite writes were 1.279 s (54% of that total). Maximum sampled memory was 480,029 KB PSS and
659,972 KB RSS. The post-install `dumpsys meminfo` median was 472,863 KB PSS / 652,820 KB RSS.

| Run    | Total processing | File read | Checksum | Decompression | JSON parse | Schema validation | Normalization |  SQLite only | FTS search | Final UI refresh |
| ------ | ---------------: | --------: | -------: | ------------: | ---------: | ----------------: | ------------: | -----------: | ---------: | ---------------: |
| 1      |     2,352.762 ms | 63.073 ms | 0.801 ms |    147.615 ms |  22.033 ms |          0.273 ms |     33.509 ms | 1,279.043 ms |   6.935 ms |        81.476 ms |
| 2      |     2,380.998 ms | 72.961 ms | 0.833 ms |    144.738 ms |  24.968 ms |          0.288 ms |     35.974 ms | 1,280.202 ms |   8.768 ms |        72.956 ms |
| 3      |     2,351.130 ms | 60.252 ms | 0.903 ms |    151.322 ms |  22.175 ms |          0.289 ms |     33.968 ms | 1,271.205 ms |   5.070 ms |        81.091 ms |
| Median |     2,352.762 ms | 63.073 ms | 0.833 ms |    147.615 ms |  22.175 ms |          0.288 ms |     33.968 ms | 1,279.043 ms |   6.935 ms |        81.091 ms |

Download was 1,071.563 / 422.317 / 417.374 ms for runs 1–3. It remains outside `totalProcessingMs` and
is not comparable without the missing host configuration.

| Run | DB bytes (before → after) | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| --- | ------------------------: | ------------------: | --------------------------: |
| 1   |     1,077,248 → 2,084,864 |   479,307 / 658,836 |           479,172 / 658,704 |
| 2   |     1,056,768 → 2,232,320 |   473,061 / 650,824 |           472,713 / 650,476 |
| 3   |     1,069,056 → 2,093,056 |   480,029 / 659,972 |           472,863 / 652,820 |

### Australia (large) — clean install — v3

The artifact reports 58,716 installed foods from a 3,732,141-byte compressed asset. Median processing
was 28.729 s, with 19.906 s (69%) in SQLite-only writes; this makes the bridge/write path the clear
largest measured processing stage. Maximum sampled memory was 928,580 KB PSS and 1,107,300 KB RSS.
The post-install `dumpsys meminfo` median was 648,132 KB PSS / 826,000 KB RSS.

| Run    | Total processing |    File read | Checksum | Decompression | JSON parse | Schema validation | Normalization |   SQLite only | FTS search | Final UI refresh |
| ------ | ---------------: | -----------: | -------: | ------------: | ---------: | ----------------: | ------------: | ------------: | ---------: | ---------------: |
| 1      |    27,983.431 ms | 3,907.409 ms | 2.616 ms |    207.487 ms | 429.212 ms |          0.386 ms |    765.000 ms | 19,372.544 ms |   3.728 ms |       262.483 ms |
| 2      |    28,728.738 ms | 3,955.521 ms | 2.695 ms |    195.174 ms | 455.526 ms |          0.461 ms |    757.164 ms | 19,906.020 ms |   4.536 ms |       271.771 ms |
| 3      |    29,111.558 ms | 3,803.499 ms | 2.829 ms |    200.190 ms | 461.007 ms |          0.296 ms |    789.523 ms | 20,393.514 ms |   9.221 ms |       254.246 ms |
| Median |    28,728.738 ms | 3,907.409 ms | 2.695 ms |    200.190 ms | 455.526 ms |          0.386 ms |    765.000 ms | 19,906.020 ms |   4.536 ms |       262.483 ms |

Download was 1,186.485 / 558.875 / 790.930 ms for runs 1–3. It remains outside `totalProcessingMs` and
is not comparable without the missing host configuration.

| Run | DB bytes (before → after) | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| --- | ------------------------: | ------------------: | --------------------------: |
| 1   |    1,069,056 → 21,770,240 | 928,580 / 1,107,300 |           648,132 / 826,000 |
| 2   |    1,089,536 → 21,786,624 |   675,299 / 854,600 |           675,171 / 854,472 |
| 3   |    1,056,768 → 21,671,936 | 879,882 / 1,059,040 |           646,876 / 825,008 |

## v4 stage-separated Australia clean-install collection

`benchmark-output/v4/midrange-debug-au-clean` contains three further clean installs of the same
Australia asset reported in v3: dataset version `2.2.0+20260802T005635Z`, 3,732,141 compressed bytes,
and 58,716 installed foods. The runs use 2,000-row normalization chunks and the default 40-row SQLite
batch (1,468 reported batches). The run folder identifies a mid-range debug build, but does not retain
the commit, manifest/SHA256, release-host setup, battery/charging state, or an external post-restart
barcode/search check. It is therefore a three-run device observation, not a controlled replacement for
the accepted baseline. `declaredFoodCount` is `null` in every diagnostic.

All three installs completed, committed the expected 58,716 foods, and reported a successful first
valid FTS search after commit. Thermal status was `0` before and after every run; no thermal throttling
was reported. The diagnostic's `totalProcessingMs` is the processing wall time from downloaded bytes
entering processing through commit, excluding download, FTS verification, and UI refresh as defined in
the diagnostic contract.

Median processing wall time was 79.500 s. Normalization was 58.328 s (73% of the median), while
SQLite-only writes were 17.481 s (22%); normalization is consequently the largest measured processing
stage in this collection. Maximum sampled memory was 529,865 KB PSS and 710,068 KB RSS. The
post-install `dumpsys meminfo` median was 462,000 KB PSS / 636,720 KB RSS.

| Run    | Total processing wall time | File read |  Checksum | Decompression | Normalization |   SQLite only | FTS search | Final UI refresh |
| ------ | -------------------------: | --------: | --------: | ------------: | ------------: | ------------: | ---------: | ---------------: |
| 1      |              79,499.608 ms |  0.000 ms | 72.891 ms |    190.196 ms | 58,410.593 ms | 17,480.915 ms |  19.144 ms |       295.443 ms |
| 2      |              79,277.036 ms |  0.000 ms | 87.914 ms |    197.942 ms | 58,322.060 ms | 17,183.919 ms |  14.156 ms |       283.689 ms |
| 3      |              79,733.986 ms |  0.000 ms | 69.130 ms |    206.367 ms | 58,328.162 ms | 17,834.706 ms |   8.595 ms |       278.829 ms |
| Median |              79,499.608 ms |  0.000 ms | 72.891 ms |    197.942 ms | 58,328.162 ms | 17,480.915 ms |  14.156 ms |       283.689 ms |

The diagnostics in this collection do not emit separate JSON-parse or schema-validation fields, so no
values are inferred for those stages. Download was 1,492.949 / 508.493 / 457.213 ms for runs 1–3 and,
as elsewhere, is excluded from `totalProcessingMs`.

| Run | DB bytes (before → after) | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| --- | ------------------------: | ------------------: | --------------------------: |
| 1   |    1,060,864 → 21,704,704 |   492,976 / 667,688 |           462,000 / 636,720 |
| 2   |    1,060,864 → 21,704,704 |   529,865 / 710,068 |           449,045 / 629,084 |
| 3   |    1,056,768 → 21,671,936 |   491,795 / 668,828 |           462,566 / 639,664 |

### Australia SQL insert-batch-size experiment

`midrange-debug-au-clean-insert-batch-size` is a separate, one-run-per-size experiment, not a fourth
Australia baseline run. It uses the same reported v3 Australia dataset and 2,000-row normalization
chunks, while varying only the requested SQLite insert batch size. All runs completed, installed 58,716
foods, had FTS ready, and recorded thermal status `0` before and after. The recorded SQLite batch count
is reported as emitted by the diagnostic (the 120-row run reports 499); it should not be inferred from
the installed count.

| Batch size | Reported SQLite batches | Total processing | SQLite only | Change in total vs 40 | Change in SQLite vs 40 | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| ---------: | ----------------------: | ---------------: | ----------: | --------------------: | ---------------------: | ------------------: | --------------------------: |
|         40 |                   1,468 |         28.457 s |    19.399 s |                     — |                      — |   663,063 / 841,812 |           662,800 / 841,552 |
|         80 |                     734 |         22.571 s |    14.037 s |     −5.887 s (−20.7%) |      −5.362 s (−27.6%) | 886,895 / 1,066,492 |           637,058 / 816,100 |
|        120 |                     499 |         20.574 s |    12.055 s |     −7.883 s (−27.7%) |      −7.344 s (−37.9%) |   679,161 / 857,568 |           643,484 / 821,752 |

The 120-row batch is the fastest observed configuration and does not show a material sustained-memory
increase relative to the experiment's 40-row run (post-install PSS/RSS is lower). Its sampled peak is
only 2.4%/1.9% above that 40-row run, whereas the one 80-row peak is much higher; a single sample cannot
tell whether that 80-row spike is batch-related or ordinary run variance. The next implementation choice
should therefore prefer 120 over 80 (the successful 120-row run demonstrates that this build accepts
the statement and bind count), then confirm 120 with three clean, fixed-asset runs and a retained
build/commit/manifest record before changing the documented baseline or setting a memory budget.

FIT-1117 implements the measured 120-row configuration while retaining the 2,000-row normalization
boundary, one prepared statement and bind buffer, the long-lived-connection transaction, incremental
FTS triggers, and cancellation checks between SQLite batches. The required pre-merge gate is three
clean frozen-Australia release-build runs using the procedure above, including post-commit and
post-restart row-count, barcode, and FTS verification. Record the candidate commit and manifest with
the run artifacts; do not merge if rollback, cancellation, FTS readiness, or memory behavior regresses.

## v3 vs v4 stage-dominance discrepancy (attributed)

The same Australia asset (58,716 installed foods, dataset version `2.2.0+20260802T005635Z`, 40-row
SQLite batch, 2,000-row normalization chunks) reports very different stage dominance between two
device collections:

- v3 — built from commit `64da4cb` ("perf: use native digest for seed updates (#392)"): total processing **28.729 s**, SQLite-only **19.906 s (69 %)**, normalization **0.765 s (3 %)** — SQLite is the dominant stage.
- v4 — built from commit `fedc6cc` ("ci: do not run e2e tests for files that don't affect them", the `main` tip at the time of collection): total processing wall time **79.500 s**, normalization **58.328 s (73 %)**, SQLite-only **17.481 s (22 %)** — normalization is the dominant stage.

The dataset asset is identical between v3 and v4 (same manifest, same SHA256, same compressed
bytes, same installed row count). The diagnostic field semantics are unchanged. The only thing
that differs is the build: 28 commits sit between `64da4cb` and `fedc6cc`, including three
install-pipeline changes that are the most likely cause of the stage-dominance shift:

- `e501022 fix: allow large branded database expansion (#401)`
- `4e4baaa fix: stream branded database installs (#402)`
- `798082f fix: restore install progress and decouple cancellation (#405)`

The change is large (~3× total processing, ~75× `normalization`) and is real, not a measurement
artifact. The current `main` (v4 baseline) is normalization-dominant; the pre-#401 / #402 / #405
build (v3 baseline) was SQLite-dominant.

Implication for [FIT-1108](/FIT/issues/FIT-1108): on the current build, the next tuning target is
**normalization**, not SQLite. Any optimization that targets SQLite writes (larger insert batches,
fewer statements, bind-buffer tricks) will move a stage that is already only 22 % of the total.
The 120-row batch-size experiment in the section above was collected from the v3-style diagnostic
and so measures only the SQLite stage; it remains a useful controlled follow-up on that stage but
does not address the dominant one on `main`.

Before changing the documented install baseline or setting a memory budget, collect one more
three-run clean-install collection on the same Australia asset while preserving build/commit,
manifest, SHA256, host setup, and battery/charging state. The v3/v4 attribution recorded here is
sufficient to unblock [FIT-1108](/FIT/issues/FIT-1108)'s target-stage decision; the controlled
collection is the next-step evidence for any memory-budget proposal.

### FIT-1108 normalization diagnosis and optimization

The streamed-file path introduced by #402 parsed one food at a time through an async generator.
That made the JavaScript runtime suspend and resume the generator 58,716 times for the Australia
asset. The v4 diagnostic attributes file parsing to `normalization`, which accounts for the stage's
increase from a 0.765 s median on v3 to 58.328 s on v4 even though `normalizeBrandedFood` itself did
not change.

FIT-1108 batches parser handoff at the existing 2,000-row bounded-ingestion boundary. It preserves
64 KiB file reads, per-record validation and cancellation checks, 2,000-row normalized chunks, the
40-row SQLite decision, transaction rollback, and post-commit FTS verification. At most one bounded
raw batch and one bounded normalized batch coexist; the full decompressed file and full parsed array
are never loaded into JavaScript memory.

A local Node/V8 sanity benchmark over 58,716 representative records (10.1 MiB JSON, 64 KiB input
chunks) reduced parser handoff wall time from 269.4 ms record-by-record to 220.9 ms in 2,000-row
batches (18.0%). This is not a substitute for the Android release benchmark: the Release Engineer
must repeat the fixed-asset three-run Australia collection and record total wall time, stage timings,
peak/post-install PSS and RSS, build/commit, and verification results before release approval.

The first board-run Android release check of merged commit `3b20955` did not reproduce that local
improvement. It completed 58,716 rows and an FTS-ready search in 76.459 s, including 55.287 s of
normalization and 17.181 s of SQLite writes. That remains 2.66 times the 28.729 s v3 baseline, with
normalization still 72 times the v3 value. The run is useful negative throughput evidence but is not
the required fixed-asset collection: it was a single run, reported `declaredFoodCount: null`, and did
not include the required memory observations.

The after-run exposed an additional async boundary below the generator handoff: the streaming parser
still awaited `readJsonValue()` once per record. The follow-up parser change reads and parses up to
2,000 array values in one async call, suspending only when its 64 KiB input buffer needs a refill. A
local Node/V8 comparison over 58,716 representative records reduced median parser time from 142.2 ms
record-at-a-time to 85.6 ms in 2,000-row batches (1.66 times faster). A fresh three-run Android
release collection remains required after that follow-up merges.

The first Android run after that merge improved total processing to 70.163 s and normalization to
48.536 s, with SQLite writes at 17.516 s. This is still 2.44 times the v3 total and 63 times its
normalization duration, confirming that the JavaScript character scanner itself—not only the number
of promise resumptions—is unsuitable for the Android hot path. The next candidate moves incremental
JSON reading to the existing Android native module and sends bounded 2,000-record batches to
JavaScript. Per the board's request, that candidate must remain unmerged until its release build is
tested on-device and the result is accepted.

The first pre-merge device run of native-parser commit `b3934d7` completed in 33.951 s: 13.484 s
normalization and 16.444 s SQLite writes, with FTS readiness verified. This recovers most of the
regression but remains 18% above the 28.729 s v3 total. The stage split leaves bounded native
object-to-JavaScript conversion as the next normalization target. The follow-up candidate serializes
each 2,000-row native chunk as one JSON string and calls Hermes `JSON.parse` once per chunk, avoiding
per-property bridge conversion while preserving bounded memory.

## v5 native-chunk serialization Australia clean-install collection

`benchmark-output/v5/midrange-debug-au-clean` records the three-run follow-up for commit `7a10981`
(`perf: serialize native food chunks`). It used the same clean-install setup as the preceding Australia
collections: the `off-au` dataset version `2.2.0+20260802T005635Z`, 3,732,141 compressed bytes,
2,000-row normalization chunks, and 40-row SQLite batches. Each run installed 58,716 foods in 1,468
batches, completed successfully, reported a successful first valid FTS search, and recorded thermal
status `0` before and after. As with v3 and v4, `declaredFoodCount` is `null` in the diagnostics.

Median processing wall time was 28.098 s. Native-chunk serialization reduced normalization to 7.453 s
(27% of processing), down from 58.328 s in v4; SQLite-only writes were 16.607 s (59%), again the
largest measured stage. This returns processing to within 0.631 s (2.2%) of the v3 median and is
51.402 s (64.7%) faster than v4. Maximum sampled memory was 593,172 KB PSS and 770,288 KB RSS. The
post-install `dumpsys meminfo` median was 513,676 KB PSS / 689,996 KB RSS.

| Run    | Total processing wall time | File read |  Checksum | Decompression | Normalization |   SQLite only | FTS search | Final UI refresh |
| ------ | -------------------------: | --------: | --------: | ------------: | ------------: | ------------: | ---------: | ---------------: |
| 1      |              27,451.525 ms |  0.000 ms | 22.087 ms |    194.324 ms |  7,552.300 ms | 15,895.189 ms |   3.341 ms |       266.991 ms |
| 2      |              28,097.816 ms |  0.000 ms | 79.769 ms |    205.787 ms |  7,446.211 ms | 16,702.910 ms |   9.171 ms |       268.581 ms |
| 3      |              28,488.246 ms |  0.000 ms | 22.789 ms |    203.482 ms |  7,452.909 ms | 16,607.186 ms |  10.713 ms |       264.129 ms |
| Median |              28,097.816 ms |  0.000 ms | 22.789 ms |    203.482 ms |  7,452.909 ms | 16,607.186 ms |   9.171 ms |       266.991 ms |

Download was 830.780 / 446.641 / 807.786 ms for runs 1–3 and is excluded from
`totalProcessingMs`. As in v4, the diagnostics do not emit separate JSON-parse or schema-validation
durations, so none are inferred.

| Run | DB bytes (before → after) | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| --- | ------------------------: | ------------------: | --------------------------: |
| 1   |    1,060,864 → 21,704,704 |   572,802 / 749,328 |           513,676 / 689,996 |
| 2   |    1,060,864 → 21,704,704 |   589,729 / 767,652 |           479,731 / 657,120 |
| 3   |    1,077,248 → 21,909,504 |   593,172 / 770,288 |           545,421 / 722,136 |

The v5 result confirms that batching the native-to-JavaScript handoff recovers the v4 regression.
SQLite writes are now the dominant measured stage again; any further throughput work should therefore
target that path, while a controlled collection retaining the manifest, SHA256, host setup, and
battery/charging metadata is still required before setting a formal performance or memory budget.

## v6 Australia clean-install collection

`benchmark-output/v6/midrange-debug-au-clean` records a further three-run Australia clean-install
collection on 2026-08-16. The diagnostics identify the newer `off-au` dataset version
`2.4.0+20260813T060508Z`: 3,769,713 compressed bytes and 59,175 installed foods. Each run used
2,000-row normalization chunks and 40-row SQLite batches, completed successfully, committed all
59,175 foods, and reported a successful first valid FTS search. The diagnostic records
`declaredFoodCount: null`, so the declared count cannot be independently verified from this run
folder.

The three runs remained thermally unthrottled (`Thermal Status: 0` before and after each run). The
folder does not retain the build commit, manifest/SHA256, benchmark host setup, battery/charging
state, or a post-restart barcode/search check. It is therefore a useful three-run device observation,
not a controlled replacement for the accepted baseline or a release-budget input.

Median processing wall time was **28.027 s**. SQLite-only writes were **16.700 s (60%)**, remaining
the largest measured processing stage; normalization was **7.616 s (27%)**. Peak sampled memory
reached **606,266 KB PSS / 769,920 KB RSS**. The median post-install `dumpsys meminfo` snapshot was
**477,949 KB PSS / 646,492 KB RSS**.

| Run    | Total processing wall time | File read |   Checksum | Decompression | Normalization |   SQLite only | FTS search | Final UI refresh |
| ------ | -------------------------: | --------: | ---------: | ------------: | ------------: | ------------: | ---------: | ---------------: |
| 1      |              28,493.307 ms |  0.000 ms |  20.349 ms |    208.573 ms |  7,908.730 ms | 16,700.346 ms |   4.168 ms |       300.577 ms |
| 2      |              27,999.494 ms |  0.000 ms | 205.978 ms |    211.807 ms |  7,615.962 ms | 16,445.532 ms |  17.015 ms |       268.991 ms |
| 3      |              28,026.806 ms |  0.000 ms |  76.669 ms |    198.679 ms |  7,561.513 ms | 16,702.751 ms |  10.609 ms |       277.075 ms |
| Median |              28,026.806 ms |  0.000 ms |  76.669 ms |    208.573 ms |  7,615.962 ms | 16,700.346 ms |  10.609 ms |       277.075 ms |

Download was 1,174.336 / 503.826 / 810.061 ms for runs 1–3 and remains excluded from
`totalProcessingMs`. The diagnostics do not emit separate JSON-parse or schema-validation durations,
so no values are inferred for those stages.

| Run              | DB bytes (before → after) | SQLite batches | Peak PSS / RSS (KB) | Post-install PSS / RSS (KB) |
| ---------------- | ------------------------: | -------------: | ------------------: | --------------------------: |
| 1                |    1,073,152 → 21,946,368 |          1,480 |   606,266 / 769,920 |           477,949 / 640,236 |
| 2                |    1,089,536 → 21,958,656 |          1,480 |   562,755 / 733,720 |           475,923 / 646,492 |
| 3                |    1,069,056 → 21,901,312 |          1,480 |   591,196 / 763,556 |           557,295 / 729,140 |
| Median / maximum |    1,073,152 → 21,946,368 |          1,480 |   606,266 / 769,920 |           477,949 / 646,492 |

### v5 comparison and implication

The v6 asset contains 459 more foods (+0.8%) and is 37,572 bytes larger compressed (+1.0%) than
v5. Its median processing time is 71 ms lower (−0.3%), while median normalization is 163 ms higher
(+2.2%) and SQLite-only writes are 93 ms higher (+0.6%). These differences are within ordinary
three-run device variation, particularly because the v6 folder does not preserve a commit or frozen
asset/host metadata. The evidence supports that native-chunk serialization continues to avoid the v4
normalization regression on the current asset; it does not establish a cross-build speedup.

Relative to v5, v6's maximum sampled PSS/RSS is 13,094 / −368 KB (+2.2% / −0.0%), while its median
post-install PSS/RSS is 35,727 / −43,504 KB (−7.0% / −6.3%). The post-install memory samples vary
substantially between runs, so neither collection justifies a new memory budget. SQLite writes remain
the appropriate throughput target; a controlled follow-up should retain the exact build commit,
manifest SHA256, frozen-host configuration, battery/charging state, and post-restart verification.

## Food CRUD observations (informal)

The acceptance criteria for this issue require CRUD add/edit/delete latency with the approximately
600,000-item US dataset installed, comparing cold startup, warm state, and a no-large-dataset
baseline. The board-reported observations below are from interactive use of the app on the same
mid-range primary device (`CPH2689 / Android 16`) used for the install benchmarks, not from a
three-run instrumented CRUD measurement protocol. They are recorded here so the CRUD AC is at
least partially evidenced, but they are not a substitute for a controlled, repeated, stage-attributed
benchmark.

| Dataset              | Approx item count | add latency | edit latency | delete latency | Cold vs warm state                         | Observation context                                                                            |
| -------------------- | ----------------: | ----------: | -----------: | -------------: | ------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| US (large, target)   |          ~600,000 |       2–3 s |        2–3 s |          2–3 s | Warm (app already open, dataset installed) | Interactive use; feels sluggish and is the symptom tracked by [FIT-1109](/FIT/issues/FIT-1109) |
| Australia (analogue) |            58,716 |        <1 s |         <1 s |           <1 s | Warm (app already open, dataset installed) | Interactive use; not noticeable, good user experience                                          |
| Hong Kong (small)    |             2,896 |        <1 s |         <1 s |           <1 s | Warm (app already open, dataset installed) | Not re-measured in this collection; sub-second by extrapolation from AU                        |

These observations are directional evidence that CRUD latency scales with the installed dataset
size and that the US dataset crosses a user-visible threshold. The ~10× row-count difference between
US and AU does not produce a 10× latency difference (2–3 s vs <1 s), which suggests the latency is
driven by something that does not scale linearly with row count — consistent with a
full-library reload, listener fan-out, sort/filter refresh, or FTS index interaction rather than
per-row work. That hypothesis is for engineering to confirm under [FIT-1109](/FIT/issues/FIT-1109);
the measurement here only justifies opening that work.

The board decision required to close this issue's CRUD AC:

1. Accept the observations above as the baseline and unblock [FIT-1108](/FIT/issues/FIT-1108) and
   [FIT-1109](/FIT/issues/FIT-1109), or
2. Require a controlled, instrumented, three-run CRUD benchmark on the US dataset (cold/warm/no-DB)
   before unblocking, which this issue would need to stay open to capture.

## Bind-buffer micro-benchmark

FIT-1012 includes a local micro-benchmark for the JavaScript bind construction that precedes each
SQLite call. It uses the frozen Australia row count (58,660), the unchanged 40-row batch size, and 21
food columns. Run it with:

```sh
npm run benchmark:branded-food-bind-buffer
```

The benchmark compares the previous `slice()` plus per-row array plus `flatMap()` path with direct
indexed writes into one reused 840-slot buffer. It reports median construction time over 25 runs and
the transient arrays explicitly created by each implementation. This isolates JavaScript bind
construction; use the Android procedure above to measure SQLite bridge, FTS, PSS, and end-to-end
effects.
