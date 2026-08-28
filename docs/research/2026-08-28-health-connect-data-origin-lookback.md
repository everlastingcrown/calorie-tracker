# Health Connect Data-Origin Lookback

**Date**: 2026-08-28

**Issue**: FIT-1203

**Decision**: Discover calorie origins from one year of paged record provenance.

## Findings

Health Connect does not expose a registry of apps that have ever provided a
particular fitness record type. `DataOrigin` is record metadata: its package name
is populated when Health Connect stores a record. The client API can filter by a
known origin, while aggregate results expose only the origins that contributed to
an aggregate result. The similarly named medical-data-source API is for personal
health records and is not a source registry for fitness calorie records.

Sources:

- https://developer.android.com/reference/androidx/health/connect/client/records/metadata/DataOrigin
- https://developer.android.com/reference/androidx/health/connect/client/aggregate/AggregationResult
- https://developer.android.com/reference/androidx/health/connect/client/HealthConnectClient

## Decision and rationale

`GoogleHealthService.getDataOrigins()` uses a 365-day time range for
`ActiveCaloriesBurned` and `TotalCaloriesBurned` record reads, then unions the
`metadata.dataOrigin` package names. All pages are consumed so the result does not
depend on where an origin falls within Health Connect's page ordering.

- One year accommodates infrequent exercise sources much better than 30 days.
- The one-year time range and 1,000-record page size keep each native read bounded.
- An origin appears only when Health Connect returns a calorie record attributed
  to it on this device. Installed apps with no reported calorie data are not
  surfaced.
- Raw record provenance avoids Health Connect aggregation/prioritization hiding a
  source that wrote records but did not contribute to the combined aggregate.
- The app does not request `READ_HEALTH_DATA_HISTORY`. Health Connect therefore
  continues to enforce its default historical-access boundary, even though the
  requested range is one year. Users are not asked for broader access solely to
  populate a source picker.

Android documents the default history restriction and the separate permission
needed to remove it:

- https://developer.android.com/health-and-fitness/health-connect/read-data#read-older
- https://developer.android.com/reference/androidx/health/connect/client/permission/HealthPermission#PERMISSION_READ_HEALTH_DATA_HISTORY()

If the selected origin does not contribute any accessible calorie record during
the year, Settings explains the actual condition rather than claiming Health
Connect no longer reports the app generally. Sync remains disabled until the user
chooses an available origin or all sources, preserving the existing duplicate-data
safety behavior.
