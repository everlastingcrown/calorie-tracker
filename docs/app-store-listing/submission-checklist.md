# App Store Connect submission checklist

Use this checklist for every iOS release. Values labeled **paste-ready** were reviewed against the
current repository; **release-owner decisions** must be completed in App Store Connect by the Account
Holder, Admin, or App Manager. Do not check a box until evidence from the exact signed IPA and saved
App Store Connect record exists.

## 1. Candidate and record identity

- [ ] Record version/build, commit/tag, uploaded build ID, IPA filename, and SHA-256.
- [ ] Confirm bundle ID `com.github.everlastingcrown.calorietracker` matches the processed build.
- [ ] Record the immutable SKU and Apple ID from App Store Connect; do not invent or change them.
- [ ] Set primary language to English (U.S.) unless the board approves another localization plan.
- [ ] Confirm the selected build passed the signed-device gate in `docs/ios-release.md`.

## 2. App-level information

- [ ] Name: `Calorie Tracker` (**paste-ready**, 30-character maximum).
- [ ] Subtitle: paste `subtitle.txt` (**paste-ready**, 30-character maximum).
- [ ] Primary category: **Health & Fitness**. Leave secondary category empty unless the final feature
      set justifies another category.
- [ ] Content rights: answer that the app contains or accesses third-party food content and confirm
      the developer has the necessary rights. Preserve evidence for the bundled USDA/AFCD licenses
      and optional Open Food Facts ODbL attribution shown under Settings > Data sources.
- [ ] Use Apple's standard EULA unless counsel supplies an approved custom license.
- [ ] Complete the current age-rating questionnaire from the final build. The app is not Made for
      Kids; do not assume a rating from this worksheet. Record every answer and Apple's resulting
      global/regional ratings.
- [ ] Account Holder/Admin records the DSA trader-status determination and any required public trader
      contact evidence. This is a legal/account decision, not a source-code inference.
- [ ] Declare that this release is **not a regulated medical device** only after confirming the final
      build and marketing remain informational and make no diagnosis/treatment claims. Record the
      submitted status and any region-specific prompts.
- [ ] Record copyright as `<year> <exclusive-rights owner legal name>` after the Account Holder
      confirms the owner. Apple adds the copyright symbol.

## 3. English (U.S.) product page

- [ ] Description: paste `description.txt` (**paste-ready**, below 4,000 characters).
- [ ] Keywords: paste `keywords.txt` (**paste-ready**, below 100 UTF-8 bytes; no app/company names).
- [ ] Support URL: `https://everlastingcrown.github.io/calorie-tracker/support/`. Verify it loads
      signed out and displays the monitored support email before saving.
- [ ] Privacy Policy URL: `https://everlastingcrown.github.io/calorie-tracker/privacy/`. Verify it
      loads signed out and matches the final app before saving.
- [ ] Leave Marketing URL and Privacy Choices URL blank unless real, live pages exist.
- [ ] Upload one to ten opaque final-candidate iPhone screenshots following `screenshot-plan.md` and
      record their filenames/order. Do not upload Android captures.
- [ ] Leave promotional text and app previews blank unless the board supplies accurate release media.
- [ ] Do not enter What's New for version 1.0; Apple does not expose it for the first version.
- [ ] Make no Accessibility Nutrition Label claim unless the whole final app has passed Apple's
      feature-specific evaluation criteria; record each claim and its test evidence if used.

## 4. App Privacy publication

- [ ] Complete `privacy-disclosures.md` from the processed final IPA, embedded frameworks, SDK privacy
      manifests/signatures, partner policies, and all supported platform data flows.
- [ ] Record every SDK/version and reconcile the archive inventory with `package-lock.json` and
      Apple's processed-build metadata.
- [ ] If the verified answer is no collection, select **No, we do not collect data from this app**.
      Otherwise disclose every collected data type, purpose, linkage, and tracking status, including
      third-party partner behavior. Never copy the source-level baseline without verification.
- [ ] Preview the product-page privacy label, publish it, then capture a dated redacted screenshot or
      export. App Privacy is not complete when merely saved as a draft.

## 5. Export compliance

- [ ] Inspect the final IPA for encryption implementations and reconcile all embedded SDK behavior.
- [ ] Confirm the app uses only exempt/system networking and secure-storage cryptography plus SHA-256
      integrity hashing, with no proprietary/non-standard cryptography or encryption feature.
- [ ] Confirm the processed Info.plist contains `ITSAppUsesNonExemptEncryption = NO`, matching
      `app.json`. If final-binary review finds non-exempt encryption, stop: change the answer and
      attach Apple's approved documentation/code instead of relying on this key.
- [ ] Record the App Store Connect export-compliance result and any documentation identifier.

## 6. Pricing, availability, and release

- [ ] Price: **Free**, unless the board approves a monetization change and the app is re-audited.
- [ ] Account Holder/Admin selects and records distribution method and territories, including any
      country-specific compliance exclusions or identifiers.
- [ ] Disable iPhone/iPad-on-Mac and Apple Vision Pro availability unless those destinations have
      passed the release checks; record the final choices.
- [ ] Do not enable pre-order for the initial release unless the board supplies a launch plan.
- [ ] Select **Manual release** for the first version so approval cannot publish before the launch
      owner completes the evidence gate. Record any later board-approved setting instead.
- [ ] Confirm tax category and business/education distribution choices in App Store Connect even for
      a free app.

## 7. App Review information and submission

- [ ] Enter a monitored private contact name, email, and international-format phone number. Do not
      commit those private values to git.
- [ ] Paste `review-notes.txt` and verify every navigation label against the final build. Notes must
      stay below App Store Connect's 4,000-byte limit.
- [ ] Confirm **Sign-in required** is off: core use has no account and needs no demo credentials.
- [ ] Attach any non-obvious HealthKit or database-install evidence useful to review.
- [ ] Confirm the notes cover local-first/no-login operation, HealthKit exact read types and denial
      path, barcode manual fallback, optional download, JSON backup, and reviewer steps.
- [ ] Save all sections, resolve App Store Connect warnings, select the final build, and submit only
      after the board/release owner approves the recorded evidence.

## 8. Durable evidence

- [ ] Copy `evidence/app-store-connect.template.md` to
      `evidence/ios-vX.Y.Z/app-store-connect.md` and complete it.
- [ ] Store redacted metadata/privacy/compliance screenshots or exports beside that record, or link
      immutable access-controlled evidence when files contain account information.
- [ ] Record raw screenshot filenames and SHA-256 values. Never commit credentials, certificates,
      provisioning profiles, private phone numbers, private addresses, or unredacted health data.
- [ ] Obtain board/release-owner sign-off with name/date and retain App Review submission ID/status.

Apple references: [required properties](https://developer.apple.com/help/app-store-connect/reference/app-information/required-localizable-and-editable-properties),
[app information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information),
[platform version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information),
[App Privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy),
[export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance),
and [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications).
