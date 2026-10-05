# Apple App Store publishing guide

Use this guide to prepare Calorie Tracker's iPhone product page and submission. The
[iOS release runbook](../ios-release.md) owns build/signing commands and promotion;
the [iOS listing package](../app-store-listing/README.md) owns paste-ready copy and
per-release evidence. This guide connects those sources without duplicating them.
Apple requirements were checked on **2026-10-03**; re-check the linked Apple pages
at each submission. Completing this document does not authorize a release or
prove that private App Store Connect fields are complete.

## Account, app record, and signing setup

1. Enroll the publishing person/organization in the
   [Apple Developer Program](https://developer.apple.com/programs/enroll/).
   The Account Holder accepts current agreements and grants the release owner
   appropriate App Store Connect access. Confirm account status before building.
2. In Certificates, Identifiers & Profiles,
   [register an explicit App ID](https://developer.apple.com/help/account/identifiers/register-an-app-id/)
   for `com.github.everlastingcrown.calorietracker`, matching `app.json`. Enable
   HealthKit for the current read-only Apple Health integration. Do not add iCloud
   capabilities; iOS v1 uses manual JSON backup. Confirm capabilities against the
   generated native project and final entitlements.
3. In App Store Connect, create the iOS app record: name **Calorie Tracker**,
   primary language **English (U.S.)**, that bundle ID, and an internal unique SKU.
   Retain an existing record/SKU if already created. Record the assigned Apple ID;
   the bundle ID must match signing and upload configuration.
4. Create an Apple Distribution certificate from a CSR and an App Store Connect
   distribution provisioning profile for this App ID/certificate/team. Follow
   [one-time Linux certificate/profile setup](../ios-release.md#one-time-certificate-and-profile-setup-from-linux)
   for the repository's CSR generation, `.p12` packaging, validation, and secret
   configuration. Development or Ad Hoc profiles are not the store profile.
5. Create an App Store Connect API key with the App Manager access required by the
   runbook. Put signing material and API credentials in its protected GitHub
   environments, never in listing files or release evidence. Record certificate
   and profile expiry dates privately; renew and validate before they expire.
6. Follow the runbook's immutable `ios-vX.Y.Z` candidate flow. Validate the signed
   IPA and provisioning profile, including HealthKit and absence of iCloud
   entitlements. Pass physical-iPhone checks and TestFlight before selecting the
   same processed build for App Review. Use the runbook for current Xcode/SDK
   requirements, version/build derivation, and promotion commands.

## Metadata to prepare

The [submission checklist](../app-store-listing/submission-checklist.md) contains
all app/version/compliance fields and their evidence requirements.

| Field              | Initial English (U.S.) value / action                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App name           | `Calorie Tracker` (maximum 30 characters)                                                                                                                             |
| Subtitle           | [subtitle.txt](../app-store-listing/subtitle.txt): `Local-first calorie diary` (optional; maximum 30 characters)                                                      |
| Category           | Health & Fitness; secondary category empty                                                                                                                            |
| Age rating         | Complete the current questionnaire from the final build and record Apple's result, including regional ratings; do not assume a numeric rating or select Made for Kids |
| Description        | [description.txt](../app-store-listing/description.txt); plain text, maximum 4,000 characters                                                                         |
| Keywords           | [keywords.txt](../app-store-listing/keywords.txt); maximum 100 UTF-8 bytes                                                                                            |
| Privacy Policy URL | `https://everlastingcrown.github.io/calorie-tracker/privacy/`                                                                                                         |
| Support URL        | `https://everlastingcrown.github.io/calorie-tracker/support/`                                                                                                         |
| Marketing URL      | Optional; leave empty until an approved public product page exists                                                                                                    |
| Promotional text   | Optional; initially empty (maximum 170 characters)                                                                                                                    |
| What's New         | Not available for the first published version; required for updates, maximum 4,000 characters                                                                         |
| Copyright          | Confirm year and exclusive-rights owner's legal name privately                                                                                                        |
| Release settings   | Free and manual release for the initial version; record approved territories and platform availability                                                                |

The [Apple app-information reference](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/)
and [version-information reference](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)
explain field rules. Also complete content rights, agreements, trader status,
regulated-medical-device prompts, and encryption compliance as required by the
listing checklist. Publish [App Privacy disclosures](../app-store-listing/privacy-disclosures.md)
from the final binary and embedded SDK audit; a source-only assumption is insufficient.

Use the shared [privacy/support publication instructions](../privacy-policy-publishing.md).
Check both public URLs signed out, confirm the policy matches the release, and
verify `everlasting.crown.developer@gmail.com` is monitored. Private reviewer name
and telephone details belong only in the console or access-controlled evidence.

### Localized description template

English (U.S.) ships first. The existing `description.txt` is the completed English
template. Keep this structure for future locales:

```text
[Opening benefit: calorie intake, burn, and target without an account]
[Local-first/offline explanation]

[LOG FOOD IN SECONDS]
[Installed food search, barcode/manual fallback, quick entry, foods, saved meals]

[TRACK INTAKE AND BURN TOGETHER]
[Targets and optional read-only Apple Health active/basal energy import]

[YOUR DATA STAYS UNDER YOUR CONTROL]
[On-device processing and optional manual JSON export/import]

[PERMISSIONS ARE OPTIONAL AND EXPLAINED]
[Health, camera, notifications; core logging remains available after denial]

[Informational-use disclaimer; no medical diagnosis/treatment promise]
```

When a locale is requested, store translations under
`docs/app-store-listing/locales/<locale>/` using the same description, subtitle,
keywords, and review-notes filenames. No other locale is committed yet. Translate
meaning and actual iOS labels, validate each field's limit, and localize screenshot
captions. Have a fluent reviewer check the whole product page before adding that
localization in App Store Connect. Do not promise translated app UI unless the
candidate supports it. Keep shared URLs canonical unless translated live pages
exist; do not copy Android-only Health Connect, Garmin, Drive, or exact-alarm text.

### Update notes template

Use this for subsequent published versions; omit unshipped items and replace every
bracketed value. TestFlight notes are separate and live in the iOS runbook.

```text
New: [Specific user-facing capability available on iPhone]
Improved: [Observable improvement to logging, history, or backup]
Fixed: [Concrete problem and corrected behavior]
```

## Assets and device classes

### Icon and launch screen

Reuse the emerald bowl/flame identity and provenance in the
[Play listing bundle](../play-store-listing/README.md#visual-direction-and-provenance).
The **1024×1024** opaque RGB iOS PNG is
[app-icon-1024.png](../app-store-listing/app-icon-1024.png), configured by
`app.json` → `expo.ios.icon`. Expo prebuild consumes it for both local archives
and the iOS release workflow; App Store Connect receives the icon in the uploaded
binary. Both dry-run and signed archive cache keys include the icon assets.
The unchanged **512×512** [Play PNG](../play-store-listing/app-icon-512.png)
remains the default, Android adaptive foreground, web favicon, and Play listing icon.

The iOS asset is a Lanczos3 2× resize of the existing Play artwork, with no new
symbol, crop, mask, or rounded corners. The original higher-resolution generated
artwork is not available in this repository. See the
[iOS listing package](../app-store-listing/README.md#app-icon) for provenance and
reproduction. Inspect sharpness in the archive and on a device before submission;
if original artwork becomes available, re-export from it and compare both sizes
before replacing either asset.

For the current raster asset-catalog route, check generated icons at these sizes:

| Use           | iPhone raster pixels | iPad pixels if tablet support is added |
| ------------- | -------------------- | -------------------------------------- |
| Store/master  | 1024×1024            | Same master                            |
| Home screen   | 120×120, 180×180     | 76×76, 152×152, 167×167                |
| Spotlight     | 80×80, 120×120       | 40×40, 80×80                           |
| Settings      | 58×58, 87×87         | 29×29, 58×58                           |
| Notifications | 40×40, 60×60         | 20×20, 40×40                           |

Let Expo/Xcode generate catalog variants from the master; do not upload each size
separately to App Store Connect. Validate the archive's icon and inspect it on the
device. These raster slots follow Apple's
[asset-catalog size reference](https://developer.apple.com/library/archive/qa/qa1686/_index.html);
consult the current [icon guidance](https://developer.apple.com/design/human-interface-guidelines/app-icons/)
if adopting Icon Composer or dark/tinted variants.

Launch imagery is a **binary resource**, not a store listing upload. Use the
native launch screen generated by Expo/Xcode and inspect cold launch in light and
dark appearance on supported iPhones. If adding branded launch artwork, reuse the
icon identity and provide scale variants for the image's point size; a 100-point
image needs 200×200 (@2x) and 300×300 (@3x) pixels. No legacy per-device full-screen
launch PNG bundle is planned. Follow Apple's
[launch-screen guidance](https://developer.apple.com/documentation/xcode/specifying-your-apps-launch-screen)
and validate the generated storyboard/configuration against the final archive.

### Screenshots

Use one to ten opaque PNG/JPEG images per uploaded set. Portrait specifications:

| Display class   | Accepted pixels                 | Calorie Tracker plan                                               |
| --------------- | ------------------------------- | ------------------------------------------------------------------ |
| iPhone 6.9-inch | 1260×2736, 1290×2796, 1320×2868 | Canonical final listing set                                        |
| iPhone 6.5-inch | 1242×2688, 1284×2778            | Required if no 6.9-inch set is supplied; otherwise Apple can scale |
| iPhone 5.5-inch | 1242×2208                       | Optional explicit set; Apple can scale from 6.1-inch assets        |
| iPad 13-inch    | 2064×2752, 2048×2732            | Only if iPad support is enabled; obtain a separate tablet set then |

`ios.supportsTablet` is currently false, so no native iPad listing set is planned.
A future tablet release must pass tablet QA and revisit Apple's requirements.
Check the current [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)
for scaling rules and alternate orientation sizes. The legacy 6.5/5.5-inch pair is
not a blanket two-set requirement today.

Follow the existing [eight-shot iPhone plan](../app-store-listing/screenshot-plan.md)
and [manual simulator capture instructions](../app-store-listing/README.md#local-manual-simulator-screenshots).
The default SE simulator produces layout-preparation assets, not the canonical
6.9-inch set. Select a suitable simulator/device explicitly. Preserve raw captures,
final creatives, order, dimensions, and hashes for the tested candidate. Use only
fictional data and iOS UI; screenshot automation does not replace signed-device QA.

### Preview videos

No preview is planned for launch. If approved later, record real iOS app use and
localize captions; Apple allows up to three previews per localization/device size,
15–30 seconds each. Validate codec, dimensions, poster frame, and file limits using
[Apple's preview specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/app-preview-specifications).
A Play feature graphic or external video link is not an App Store preview.

## Reuse and deduplication decisions

| Item                             | Decision / canonical source                                                                                    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Brand, icon concept, color       | Reuse Play identity/provenance; use the committed iOS 1024 PNG and generate catalog sizes                      |
| Play feature graphic             | Android only; no Apple equivalent required                                                                     |
| Screenshots                      | Reuse fictional data, story order, and shared capture assembly; newly capture iOS UI at Apple dimensions       |
| Description and subtitle         | Reuse product positioning; retain existing iOS-specific files, rather than creating a second English copy here |
| Keywords and reviewer notes      | Apple-specific existing listing files; maintain with the iOS candidate                                         |
| Privacy policy and support email | Deduplicate across stores; one policy, public support page, and monitored mailbox                              |
| App Privacy vs Play Data safety  | Separate store declarations audited from the appropriate binary; never blindly copy answers                    |
| Launch resources                 | Binary-only; reuse identity if branding is added, verify native rendering                                      |
| Videos and extra locales         | No launch assets; create only when approved and supported                                                      |

Android references: [release runbook](../android-release.md),
[listing bundle](../play-store-listing/README.md), and
[Play listing description](../play-store-listing/full-description.txt).

## Submission and reviewer handoff

The release owner completes the full
[submission checklist](../app-store-listing/submission-checklist.md):

- [ ] Account/app/signing identity is consistent; exact candidate passes signed-iPhone,
      entitlement, archive validation, and TestFlight gates in the iOS runbook.
- [ ] Copy, icon, screenshots, age-rating result, compliance, pricing, territories,
      and release setting are saved against the selected processed build.
- [ ] Privacy/support links are live; final-binary App Privacy answers are published.
- [ ] Paste [review-notes.txt](../app-store-listing/review-notes.txt) and verify its
      navigation against the candidate. Cover first launch, offline diary entry,
      HealthKit grant/denial, manual barcode fallback, optional database install,
      and JSON export/import. Attach useful test evidence for non-obvious behavior.
- [ ] Sign-in required is off; no demo account is needed for current core use.
      If a future release gates features behind login, provide a working,
      non-expiring reviewer account privately with exact test instructions.
- [ ] Save a monitored review contact's name, email, and international-format phone
      privately. Public support email alone does not complete those fields.
- [ ] Complete the [evidence record](../app-store-listing/evidence/app-store-connect.template.md)
      under `evidence/ios-vX.Y.Z/` with commit, tag, build ID, IPA digest, saved console
      fields, raw screenshot hashes, device results, and approval date.
- [ ] Obtain release-owner/board sign-off, resolve console warnings, then use the
      runbook's production submission action. Retain submission ID/status and
      respond to reviewer questions; manual release follows approval and launch sign-off.

### Example of a completed review packet

**Illustrative only:** the following shows a fully populated handoff summary, not
an actual upload or authorization. Build identifiers and outcomes are fictional.
Real submissions must link their evidence record and restricted account/contact
proof; do not mark this example as release evidence.

```text
Candidate: ios-v1.0.0, version 1.0.0, processed build 1000001
Identity: com.github.everlastingcrown.calorietracker; saved SKU calorie-tracker-ios
Listing: English (U.S.); Calorie Tracker; Local-first calorie diary
Category/rating: Health & Fitness; questionnaire saved, resulting 4+ recorded
Copy: description.txt and keywords.txt saved; What's New omitted (first version)
URLs: canonical privacy/ and support/ pages verified signed out
Marketing/promo/preview: empty; copyright owner confirmed privately
Media: 1024-square icon validated; 8 fictional-data 1320×2868 iPhone screenshots
Privacy/compliance: SDK audit complete; no-collection label published;
  exempt-encryption answer confirmed; rights/trader/medical-device fields saved
Testing: signed-iPhone and TestFlight checks passed; IPA digest recorded in evidence
Review: review-notes.txt saved; sign-in off; contact name/email/+country phone saved
Availability: approved territory list saved; Free; Manual release
Handoff: release owner signed evidence packet; saved metadata checked against build;
  ready for App Review submission, awaiting launch sign-off before manual release
```

For an actual release, the age-rating/privacy/compliance values must reflect the
console's current questions and verified binary rather than this fictional example.
