# Branded Database Release Artifact Format

Status: keep the gzip-compressed JSON-array release contract until the post-FIT-973 Android
benchmark in FIT-991 is complete. No NDJSON or SQLite artifact is adopted by this decision.

## Decision gate

Priority 4 is conditional: move formats only if bounded JSON ingestion remains too slow or
memory-heavy after FIT-973. The accepted pre-FIT-973 debug baseline is:

| Dataset   |   Rows |  Compressed | Median instrumented stages |        Maximum PSS / RSS |
| --------- | -----: | ----------: | -------------------------: | -----------------------: |
| Hong Kong |  2,881 |   199,053 B |                    6.439 s |     518,694 / 698,856 KB |
| Australia | 58,660 | 3,728,137 B |                  126.344 s | 1,031,879 / 1,209,784 KB |

For Australia, gzip decompression took 65.6–70.5 seconds, schema validation 16.1–16.8 seconds,
and SQLite writes 29.6–31.7 seconds. JSON parsing itself took only 0.64–0.68 seconds. These figures
come from the board-approved runs in
[the install benchmark](./2026-08-02-branded-database-install-benchmark.md). They do not show the
effect of FIT-973, which removed the base64 copy and full validated/normalized arrays.

FIT-991 must repeat the fixed-asset Hong Kong and Australia clean-install runs on Android and record
stage time, peak/post-install PSS and RSS, row count, barcode lookup, FTS readiness, and restart
verification. Until that evidence exists there is no measured basis for a migration, so the current
format remains the release format. If bounded JSON meets the product target, stop here. If it does
not, prototype the candidates below against the same frozen assets and device.

## Candidate comparison

| Concern                       | Gzip NDJSON                                                                          | Prebuilt SQLite country shard                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Work removed from the app     | Full-array `JSON.parse`; records can be released line by line                        | JSON parsing, Zod object validation, normalization, and per-row JS binding                |
| Likely effect on the baseline | Small unless decompression also becomes native/streaming; JSON parse was below 0.7 s | Potentially material because `INSERT ... SELECT` avoids the JS bridge for rows            |
| Peak memory                   | Bounded when decompressed bytes and partial lines are not accumulated                | Bounded to native SQLite pages/cache plus transaction journal and FTS work                |
| Producer complexity           | Low; serialize one validated food per line                                           | High; producer must own a stable transfer schema and SQLite build settings                |
| Consumer complexity           | Medium; incremental gzip/UTF-8/line parser plus per-row validation                   | High; temporary file lifecycle, database validation, `ATTACH`, import, and recovery       |
| Compatibility surface         | UTF-8, gzip, payload schema                                                          | SQLite file format, application/schema versions, page size, compile options, FTS strategy |
| Integrity                     | Existing size cap and SHA256, then every record validated                            | Existing size cap and SHA256, then header/version/schema/content checks                   |
| Atomicity                     | Existing app transaction around bounded inserts                                      | App transaction around delete plus `INSERT ... SELECT`; shard stays read-only             |

NDJSON is the lower-risk fallback if post-FIT-973 memory is still unacceptable but SQLite writes are
not the bottleneck. It does not address the dominant baseline work while decompression still produces
one complete UTF-8 string in JavaScript. Prebuilt SQLite is the better performance hypothesis if the
post-change run still spends material time in validation/normalization and bridge-bound inserts, but
it requires the broader prototype matrix below.

## NDJSON prototype contract

The data repository would publish `foods-<country>.branded.ndjson.gz` alongside, rather than in place
of, the JSON asset during evaluation. Its manifest must use a new top-level manifest schema version
and include explicit fields such as:

```json
{
  "schemaVersion": 2,
  "databases": [
    {
      "format": "ndjson",
      "payloadSchemaVersion": 1,
      "compression": "gzip"
    }
  ]
}
```

Using a new manifest schema and a distinct asset suffix makes existing app releases reject or ignore
the incompatible asset instead of interpreting it as a JSON array. The prototype must:

1. Download to a unique cache file, enforce the 300 MB compressed-size cap, and verify SHA256 before
   parsing any record.
2. Feed gzip input to a native decompressor, or read/decompress bounded chunks in JavaScript without
   retaining the complete decompressed byte array or text.
3. Decode UTF-8 across chunk boundaries, retain only the incomplete trailing line, reject blank or
   malformed lines, and enforce a decompressed-byte and maximum-line-size limit.
4. Validate each record with the existing food schema, normalize it, and pass bounded chunks to the
   existing atomic repository ingestion API. The declared row count must equal the installed count.
5. Check cancellation between input and database chunks. Any error or cancellation rolls back foods
   and installed metadata, and the cache file is removed in `finally`.

The benchmark must separate native file read, checksum, decompression, line parsing, schema
validation, normalization, SQLite writes, FTS readiness, and final refresh. A prototype that calls a
streaming gzip API but concatenates its output before line parsing does not qualify.

## Prebuilt SQLite prototype contract

The data repository would publish `foods-<country>.branded.sqlite` (or a natively decompressed
`.sqlite.gz`) with one transfer table and no user data. The manifest must declare `format: "sqlite"`,
the payload schema version, uncompressed size, SQLite `application_id`, and SQLite `user_version`.
The app must verify, before `ATTACH`:

- compressed and uncompressed size limits and SHA256;
- the SQLite header, `PRAGMA quick_check`, expected `application_id`, and exact `user_version`;
- the transfer table name, exact columns/types, row count, unique non-empty ids, country/source
  constraints, and absence of triggers or unexpected writable objects;
- a supported `sqlite_version()` and required compile options on the app connection.

The shard should contain normalized columns matching the app's `foods` transfer needs but should not
contain `foods_fts`. FTS is app-owned and its tokenization/schema can change independently. Benchmark
both of these strategies:

1. Keep the existing FTS triggers active during `INSERT ... SELECT`.
2. Disable only the app-owned FTS triggers inside the transaction, bulk transfer, rebuild the app FTS
   table, recreate triggers, and prove rollback restores a searchable database after every failure.

The import transaction should attach the verified shard read-only, remove only obsolete unreferenced
branded rows for the country, and upsert from the transfer table by stable food id. Diary entries and
saved-meal items reference `foods.id` with `ON DELETE RESTRICT`; referenced old rows must remain, and
matching ids must be updated in place. The same rules apply to upgrades and downgrades. Install
metadata is written last in the same transaction, then the shard is detached and its temporary file
removed.

Cancellation is checked before the transaction and between bounded SQL phases. Cancellation or an
error rolls back both food rows and metadata. A process crash relies on SQLite journal/WAL recovery;
on next launch, the app removes abandoned uniquely named shard files and treats the install as absent
unless installed metadata committed. The prototype must also cover checksum/schema rejection,
insufficient storage, download interruption, cancellation before/during import, an app kill during
import, same-version reinstall, update, and downgrade.

## Platform compatibility

Expo SDK 55 currently pins `expo-sqlite` 55.0.14. Its Android CMake build and iOS pod both compile the
same vendored SQLite 3.50.3 amalgamation with FTS5 enabled, so a basic transfer shard has a common
engine and file-format baseline on the two native targets. This source-level check is not device
verification. Before adopting SQLite shards, run the prototype on the minimum supported Android and
iOS versions and assert the runtime SQLite version/compile options, `ATTACH`, transaction rollback,
FTS rebuild/search, update/downgrade, and crash recovery. Web remains on its current adapter and must
not be offered a native SQLite artifact.

## Recommendation

Do not change formats now. Complete FIT-991 first. If it establishes that bounded JSON misses an
agreed time or memory target, benchmark prebuilt SQLite first because it attacks more of the measured
Australia path; retain NDJSON as the lower-complexity option when the remaining problem is proven to
be JavaScript peak memory rather than SQLite throughput. Adopt neither candidate without an on-device
comparison using the fixed assets and verification contract above.
