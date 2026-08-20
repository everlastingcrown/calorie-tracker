# Diary mutation hot path

Diary add and delete refresh the usage stat for the affected food plus the five most frequent and
five most recent foods. With approximately 600,000 installed foods, SQLite previously planned the
recent and frequent joins from `foods`, scanning the full library before probing
`idx_diary_food_id_created_at`. Two scans made a warm diary mutation take 2–3 seconds on the
mid-range Android test device.

The queries now aggregate the much smaller `diary_entries` table first and use `CROSS JOIN` to keep
that join order stable. SQLite then performs primary-key lookups only for foods present in the diary.
This does not change food search or FTS triggers; those remain tied only to mutations of `foods`.

A local Node 24 / SQLite in-memory profile with 600,000 foods and two diary entries measured five
warm runs of each query:

| Query          | Previous median | Diary-first median |
| -------------- | --------------: | -----------------: |
| Frequent foods |        92.05 ms |            0.05 ms |
| Recent foods   |        91.26 ms |            0.04 ms |

`EXPLAIN QUERY PLAN` changed from `SCAN f` plus one diary-index probe per installed food to
`SCAN diary_entries` plus food primary-key lookups for the aggregated diary rows. The local profile
isolates SQLite query work; it does not represent Android bridge or rendering time.

`FoodRepository.performance.test.ts` creates a real in-memory SQLite database with 600,000 food
rows and asserts the add- and delete-following refresh paths each stay below 200 ms. Real-device
release measurements remain the acceptance source for Android bridge and UI latency.
