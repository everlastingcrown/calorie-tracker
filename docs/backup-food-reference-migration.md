# Backup food references: version 9

[FIT-1732](/FIT/issues/FIT-1732) adds release and nutrition checks without storing
full dataset food records. A reference contains the food ID/name, source/database
identity, exact row `releaseVersion` (or null when unknown), and a canonical
`nutritionSignature` comparison token for calories/protein/carbs/fat per 100 g.
The token uses exact values without rounding or hash collisions. It is only used
for comparison; restore does not construct food records from it. Full records
remain limited to user and Quick Add foods.

## SQLite compatibility

Schema 13 adds nullable `foods.dataset_release` in place. Versions 9–12 upgrade
without resetting foods, diary history, saved meals, or foreign keys. Existing rows
remain null: an installed version does not prove that a retained row belongs to
that version. Seed sync/async and branded batch upserts stamp the release only on
rows actually present in the incoming payload. Retained obsolete rows keep their
previous provenance. FTS triggers and `ON DELETE RESTRICT` remain active. No
full-table backfill, deletion, or invented legacy provenance is performed.

## Portable compatibility

New exports use version 9. This app still accepts version 8 JSON and Drive
envelopes; references without signatures/releases produce an explicit unverifiable
warning. User-owned version 8 records restore normally. Versions before 8 retain
the existing rejection behavior. Older apps reject version 9 rather than silently
ignoring its safety metadata. A legacy row exported by the new app has a nutrition
token and null release, which also requires review. Installing a future release
fills provenance only for rows supplied by that release.

## Restore choices and transport parity

Before any writes, the shared importer resolves required IDs with bounded
repository queries and compares food source, dataset identity, row release,
installed release, and nutrition token. Missing rows, changed nutrition, release
upgrades (including unchanged nutrition), and unknown provenance require review.
JSON, Google Drive, and OneDrive show affected names/IDs and reasons, then offer:

- **Abort restore:** no portable local data is changed and no cloud upload follows.
- **Skip affected foods:** exclude their incoming diary entries, saved-meal items,
  favorites, and hidden-recent IDs; preserve unrelated records. Saved-meal headers
  remain and can be empty. Merge preserves existing local records.
- **Use installed nutrition:** available only when every affected ID exists;
  explicitly substitutes current nutrition and may alter historical totals.

No policy persists between attempts. Headless restores fail closed by default.
Missing IDs cannot be acknowledged into a broken foreign key. Re-validation still
runs for the selected policy; malformed input is never accepted by acknowledgment.
Signatures accept only four finite nonnegative numbers, consistent with the M-06
rules in `foodNutritionValidation.ts`. They do not introduce restored macro values.

The whole-export fingerprint includes references automatically. Drive's
**Referenced foods** conflict group displays changes to releases and tokens. After
an acknowledged substitution, a new export describes the installed data, not the
obsolete backup token. Installed dataset payloads and global bookkeeping remain
device-local; the reference is portable evidence needed to check historical data.

## Verification

`foodReleaseRoundTrip.test.ts` uses real SQLite with production schema, installers,
repositories, and codec. Seed and branded fixtures cover removed retained rows,
changed nutrition, unchanged release upgrades, equal releases, same-release
nutrition changes, version 8 warnings, explicit skip/use policies, and no writes
before review. The full backup fixture includes all reference fields. Native
prompt tests cover choices and names/reasons; cloud tests verify abort prevents
upload and acknowledgment retries with the selected policy.
