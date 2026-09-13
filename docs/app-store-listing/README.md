# iOS App Store listing package

This directory is the versioned source of truth for Calorie Tracker's iOS App Store Connect listing.
It contains paste-ready English (U.S.) copy and the release-owner evidence checklist. It does **not**
claim that private App Store Connect fields are complete.

## Paste-ready files

- `description.txt` — iOS-specific product description; no Android, Health Connect, Google Drive, or
  iCloud-backup claims.
- `subtitle.txt` — subtitle within Apple's 30-character limit.
- `keywords.txt` — comma-separated keywords within Apple's 100-byte limit.
- `review-notes.txt` — no-login, Apple Health, denial, barcode fallback, database download, and
  reviewer test instructions.
- `screenshot-plan.md` — ordered final-candidate iPhone capture plan.
- `privacy-disclosures.md` — final-binary/SDK audit worksheet and App Privacy publication record.
- `submission-checklist.md` — all app-level, version-level, compliance, pricing, and review fields.

## Evidence rule

Create `evidence/ios-vX.Y.Z/` when preparing a real submission. Record the signed IPA SHA-256,
App Store Connect build number, metadata export or screenshots, privacy-manifest/SDK audit, live URL
checks, age-rating result, availability, and release setting. Do not commit credentials, reviewer
phone numbers, private addresses, API keys, certificates, profiles, or unredacted personal data.

The release owner must compare every value with the final uploaded binary. Source review cannot prove
what a compiled third-party SDK collects, and App Privacy answers apply at app level across supported
platforms. If the final binary or an integrated SDK differs, update these files and the live answers
before publishing.

## Current external gates

The following cannot be completed from the repository alone:

1. publish and verify the new support page after this change reaches `main`;
2. capture screenshots from the final production candidate on an iPhone display size accepted by
   App Store Connect;
3. inspect the final signed IPA and every embedded SDK/privacy manifest, then publish App Privacy;
4. enter private App Review contact details and confirm the account holder's copyright/legal name;
5. have the Account Holder/Admin declare DSA trader status and regulated-medical-device status;
6. choose territories, price, and release timing, then save/export proof from App Store Connect.

Apple references: [required properties](https://developer.apple.com/help/app-store-connect/reference/app-information/required-localizable-and-editable-properties),
[platform version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information),
[App Privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy),
and [export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance).
