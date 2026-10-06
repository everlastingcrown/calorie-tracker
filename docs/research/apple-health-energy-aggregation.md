# Apple Health energy aggregation

Implemented for [FIT-1733](/FIT/issues/FIT-1733).

## Authoritative total

Both manual and automatic sync call `AppleHealthService.getCaloriesBurned`.
Active and basal energy each use HealthKit's `HKStatisticsCollectionQuery`, through
`queryStatisticsCollectionForQuantity`, with `cumulativeSum` and calendar-day intervals.
The default has no source predicate and does not request separate-by-source statistics.
HealthKit therefore owns reconciliation of overlapping cumulative energy samples and source
priority. We never sum raw samples or add per-source statistics together.

Apple describes merged statistics in
[Executing Statistical Queries](https://developer.apple.com/documentation/healthkit/executing-statistical-queries).
Apple's DTS also recommends statistics instead of raw sums for duplicate cumulative data in
[this developer-forum answer](https://developer.apple.com/forums/thread/759709).
That answer discusses steps; energy behavior and agreement with the Health app still require
the physical-device verification below. We do not implement or claim to reproduce Apple's
internal merge algorithm.

An explicit source selection adds the selected bundle's source predicate to **both** energy
statistics and diagnostic sample queries. It overrides the default source pool while retaining
HealthKit aggregation and day splitting. A missing selected source returns no readings and
never silently falls back to all sources.

## Day boundaries and evidence

The anchor is local midnight; the interval is one calendar day, rather than 24 elapsed hours,
so daylight-saving boundaries follow the local calendar. The sample predicate permits intervals
that overlap the requested window (`strictStartDate` and `strictEndDate` are false).
This includes samples crossing either midnight. Only the bucket whose start matches the
requested day's midnight contributes to the imported value; neighboring buckets are ignored.
Today's sample predicate ends at query time, and past days end at the next local midnight.
The sync freshness timestamp from diagnostic samples is capped at the import window's end.

Active and basal aggregates remain separate until the final total is formed. A nonzero basal
aggregate produces a total-calorie reading, including when only basal is readable. Active-only
access produces an active-calorie reading. Empty/missing or nonfinite aggregate values contribute
nothing; statistics errors propagate. There is no raw-sum fallback on empty reads or errors.
HealthKit does not reveal whether an empty read reflects denied permissions or absent data.
Automatic-sync snapshot preservation on empty reads is tracked separately in
[FIT-1735](/FIT/issues/FIT-1735) (the audit's M-04) and is still pending. Reconciliation
returns no readings on empty aggregates; it does not mutate stored entries or implement that
snapshot policy itself.

Sync details mark the authoritative daily aggregate as used. Raw source samples are retained as
diagnostic evidence with `usedInImport: false`; they may include overlaps and whole cross-midnight
quantities and must not be added to the aggregate. HealthKit does not disclose individual winning
samples. This uses the existing portable detail fields and needs no data migration.

## Verification

Focused Jest coverage checks same-interval mirrored active and basal samples, overlapping
cross-midnight samples with adjacent buckets, explicit-source predicates, empty/partial results,
nonfinite quantities, failures, and empty/future windows. Provider mocks supply native merged
buckets; these tests prove the adapter consumes them and never derives totals from raw samples.
The shared health backup fixture also verifies merged values and provenance through JSON and
Drive restores. Aggregate details intentionally omit activity timestamps: a daily bucket is not
an exercise duration, and diagnostic intervals must not imply imported activity duration.
They do **not** validate Apple's native merge or bucket splitting.

Physical iPhone verification is pending. Use a signed development build with HealthKit capability
and record device/iOS version, app commit, local timezone, permission settings, source priority,
and screenshots/values for:

1. A completed day with overlapping Apple Watch and mirroring-app energy data. Compare imported
   active and basal aggregate details separately with Health's Active Energy and Resting Energy
   daily values, then compare their sum. Repeat with all sources and each explicit source.
2. Mirrored intervals crossing midnight at both ends of a day. Compare both adjacent days and
   confirm each import uses its daily bucket without inflating either day.
3. Both permissions, active only, basal only, and neither. Confirm partial imports match readable
   data; empty reads preserve automatic-sync snapshots under the shared empty-read policy.
4. Sync Now, foreground sync, and repeated sync. Verify identical totals/source selection for the
   same completed day, one stable entry, and no allowance inflation. Compare current-day totals
   at the same observation time to avoid mistaking newly recorded energy for a mismatch.
5. A daylight-saving transition day if available, confirming local-midnight boundaries.

No real-iPhone result is claimed by the automated tests or this document.
