# App Privacy final-binary worksheet

App Privacy must be completed from the final signed IPA and every embedded SDK. This worksheet is a
release gate, not a pre-filled privacy label.

## Candidate identity

- Version/build: **REQUIRED**
- Commit/tag: **REQUIRED**
- Uploaded build ID: **REQUIRED**
- IPA SHA-256: **REQUIRED**
- Auditor/date: **REQUIRED**

## Binary and SDK inventory

Record every embedded framework/SDK, version, signature result, and `PrivacyInfo.xcprivacy` findings
in `evidence/ios-vX.Y.Z/app-store-connect.md`. Compare the inventory to `package-lock.json`, the
archive, and Apple's processed-build metadata. Investigate any framework present in only one source.
Do not publish until the inventory is reconciled.

For each app or partner data flow, answer Apple's definition of **collect**: transmission off the
device in a way that lets the developer or a third-party partner access it for longer than needed to
service the request in real time. Include partner practices, not just developer-operated servers.

## Source-level baseline to verify, never copy blindly

The audited source has no ads, analytics, tracking, account server, or developer telemetry. Core
diary/profile data remains local. Apple Health reads Active Energy Burned and Basal Energy Burned
locally. Camera frames are decoded on-device. Optional food database downloads are one-way content
downloads. Manual JSON export uses the OS share sheet at the user's direction. HTTPS, SecureStore,
and SHA-256 integrity checks do not by themselves establish an App Privacy data collection type.

If the reconciled final binary and partner policies confirm this exact behavior, select **No, we do
not collect data from this app**. If any embedded code collects data, answer **Yes** and disclose each
actual data type, purpose, linkage, and tracking status. Do not treat permission access or local
processing as collection, and do not omit partner collection.

## Publish record

- Privacy Policy URL: `https://everlastingcrown.github.io/calorie-tracker/privacy/`
- Privacy Choices URL: leave blank unless a real choices page exists
- Collection answer and disclosed data types: **REQUIRED FROM FINAL BINARY**
- Partner policy/version evidence: **REQUIRED**
- Published by/date: **REQUIRED**
- App Store Connect evidence filename: **REQUIRED**

Apple reference: [manage App Privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy).
