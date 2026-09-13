# iOS App Store Connect evidence — ios-vX.Y.Z

Copy this file to `evidence/ios-vX.Y.Z/app-store-connect.md`. Replace every **REQUIRED** value and
retain redacted exports/screenshots beside it or link immutable access-controlled evidence.

## Candidate

| Field                  | Recorded value           |
| ---------------------- | ------------------------ |
| Version / build        | **REQUIRED**             |
| Commit / tag           | **REQUIRED**             |
| Uploaded build ID      | **REQUIRED**             |
| IPA filename / SHA-256 | **REQUIRED**             |
| Physical-device gate   | **REQUIRED link/result** |
| Auditor / UTC date     | **REQUIRED**             |

## App information and localization

| Field                                  | Recorded value / evidence          |
| -------------------------------------- | ---------------------------------- |
| Name / subtitle                        | **REQUIRED**                       |
| Primary / secondary category           | **REQUIRED**                       |
| Content-rights answer                  | **REQUIRED**                       |
| Copyright legal owner                  | **REQUIRED**                       |
| Age questionnaire / resulting ratings  | **REQUIRED**                       |
| DSA status                             | **REQUIRED**                       |
| Regulated-medical-device status        | **REQUIRED**                       |
| Description / keywords revision        | **REQUIRED commit**                |
| Support / privacy URL checks           | **REQUIRED URL, UTC time, result** |
| Screenshot filenames / SHA-256 / order | **REQUIRED**                       |
| Accessibility claims                   | **REQUIRED; `none` is valid**      |

## Privacy, encryption, and review

| Field                                       | Recorded value / evidence                |
| ------------------------------------------- | ---------------------------------------- |
| Binary framework/SDK inventory              | **REQUIRED attachment/link**             |
| Privacy manifests/signatures reconciliation | **REQUIRED**                             |
| Partner policy versions                     | **REQUIRED**                             |
| Published App Privacy answer/data types     | **REQUIRED**                             |
| Product-page privacy preview                | **REQUIRED attachment/link**             |
| Processed `ITSAppUsesNonExemptEncryption`   | **REQUIRED**                             |
| Export-compliance result/document ID        | **REQUIRED**                             |
| App Review contact entered                  | **REQUIRED yes/date; no private values** |
| Review notes revision                       | **REQUIRED commit**                      |

## Commercial and submission settings

| Field                             | Recorded value / evidence |
| --------------------------------- | ------------------------- |
| Price / tax category              | **REQUIRED**              |
| Distribution / territories        | **REQUIRED**              |
| Mac / Vision Pro availability     | **REQUIRED**              |
| Pre-order / release setting       | **REQUIRED**              |
| Board/release-owner sign-off      | **REQUIRED name/date**    |
| Submission ID / UTC date / status | **REQUIRED**              |

## Exceptions and follow-ups

- **None**, or list each variance from `submission-checklist.md`, its approver, and resolution.
