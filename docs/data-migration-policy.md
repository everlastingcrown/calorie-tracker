# Data model migration policy

This policy covers the three independently versioned persistence families:

- SQLite tables and `schema_migrations` in `src/db/`.
- Portable JSON backups defined by `ExportData`.
- Cloud-sync metadata, envelopes, queues, and provider payloads.

Every change to one of these models must be backwards compatible or have a written
migration plan attached to the issue that introduces the change. The plan must name
the affected family and versions, define detection and rollback behavior, explain
how user data is preserved, and include focused compatibility tests. A breaking
change cannot merge with an undocumented fallback or implicit normalization path.

All transports consume the same portable backup contract. Google Drive and
OneDrive must not add provider-specific entity shapes or translation logic.

## Initial production consolidation

[FIT-1257](/FIT/issues/FIT-1257) establishes the clean v1 baseline:

- SQLite versions 1–8 and their additive normalization helpers were removed. A
  database carrying an older migration version or the legacy
  `user_profiles.calorie_target` marker is cleared and recreated as version 9.
- Portable JSON versions 1–6 were removed. Only version 7 is accepted; older
  backups are rejected with a start-fresh instruction before restore begins.
- Sync metadata versions 1–8 and the pre-consolidation Google Drive envelope were
  removed. The sync engine rejects old provider metadata before push or pull, and
  cloud services use the version 7 `ExportData` payload without provider shims.

This one-time reset intentionally does not migrate pre-release user data. Release
notes for the first production build must state that upgrading from a prerelease
build clears local data and requires new cloud backups.
