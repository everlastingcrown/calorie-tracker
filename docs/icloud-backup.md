# iCloud backup exclusion for iOS v1

Last verified: 2026-09-13 ([FIT-1440](/FIT/issues/FIT-1440)).

Calorie Tracker does not ship an iCloud backup transport on iOS v1. Personal health
information stays on the device unless the user deliberately exports a JSON file.
Android Google Drive backup and manual JSON export/import continue to use the
versioned `ExportData` contract described in [sync-model.md](sync-model.md).

The iOS exclusion is enforced by removing all of the former integration surfaces:

- no iCloud config plugin or runtime container identifier in `app.json`;
- no native iCloud Expo module or JavaScript transport;
- no iCloud controls in Settings; and
- no CloudKit, CloudDocuments, ubiquity-container, or iCloud-container entitlement.

The iOS release and simulator workflows inspect generated and signed app metadata.
They fail if an iCloud entitlement, `NSUbiquitousContainers` declaration, or former
native module artifact appears. A signed release candidate must pass that guard before
App Store validation or TestFlight upload.

If iCloud backup is reconsidered later, treat it as a new privacy and App Review design.
Do not restore the removed transport or capability without documented Apple approval
for a design that never stores personal health information in iCloud.
