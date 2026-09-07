# Food Database Architecture

The app uses a local-first food database with a small bundled base and optional
downloadable branded databases. The goal is fast offline logging while still
supporting real packaged foods.

## Three-tier Data Model

### Tier 1: Bundled Generic Foods

`assets/foods.seed.json` is bundled with the app and imported into the local
`foods` table. It contains curated generic foods from USDA FoodData Central and
AFCD. These rows support offline first-run search and common food logging.

### Tier 2: Optional Branded Databases

Country-specific branded databases are generated from Open Food Facts and
published as GitHub Release assets by the data repository. Users install these
from Settings when they want broader packaged-food coverage for a country.

Installed branded foods are stored in the same local `foods` table with
`source = 'branded_database'` and metadata such as `country_code`, `brand_name`,
`license`, and `source_updated_at`.

### Tier 3: User and Runtime Foods

Foods created manually, quick-added calorie entries, barcode lookups, and remote
search results selected by the user are stored locally. The app does not require
an account or server-side sync for food logging.

## Pipeline Inputs and Outputs

The production data pipeline lives in a separate `calorie-tracker-data`
repository.

Inputs are declared in `inputs/manifest.json`:

- USDA FoodData Central bulk downloads for generic foods.
- Australian Food Composition Database downloads for Australian generic foods.
- Open Food Facts export data for branded foods.

The pipeline outputs:

- `foods.seed.json` for the app-bundled generic database.
- `foods-<country>.branded.json` for optional country branded databases.
- `foods.manifest.json` for source, release, license, hash, and count metadata.
- `foods.qa.json` for maintainer review.

Generated files are release assets. Large raw inputs and large generated outputs
are not committed to the app repository.

## Branded Database Download Flow

`BrandedFoodDatabaseService` loads the promoted food database version index from:

```text
https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json
```

The URL can be overridden with `EXPO_PUBLIC_BRANDED_FOOD_DB_MANIFEST_URL`.

For every version marked `verified`, the service loads its GitHub release
metadata and exposes country assets with their version, release date, size, and
SHA256 digest. Unverified releases are not offered. The service also accepts the
legacy override formats:

- a first-party manifest with `schemaVersion: 1` and `databases`, or
- a GitHub release payload containing assets named
  `foods-<country>.branded.json` with `sha256:` digests.

Install flow:

1. Fetch the verified version index and release metadata.
2. Show available country and version choices in Settings.
3. Warn before switching to an older release.
4. Download the selected country asset.
5. Enforce the configured max download size.
6. Verify SHA256 before parsing.
7. Validate the food payload schema.
8. Replace unreferenced foods from the previous country version and upsert the
   selected version. Foods used by diary entries or saved meals are retained.
9. Record install metadata in `installed_food_databases`.

The payload validator mirrors the data pipeline's release contract. In
particular, weight-only `servingSizes` observations may have a null quantity;
the installer accepts these records but omits those observations from selectable
serving conversions. Regression fixtures should include real release shapes when
the producer contract changes.

Native platforms use SQLite via `BrandedFoodDatabaseRepository`. Web uses
`WebBrandedFoodDatabaseRepository`.

Android and iOS keep optional database payloads on disk throughout installation.
Their `BrandedFoodDatabase` Expo module computes SHA-256 in 64 KiB reads,
decompresses gzip assets into a capped temporary file, and returns JSON records to
JavaScript in 2,000-row chunks. This bounds memory to the native I/O buffer, one
food record (capped at 8 MiB), and the current normalization/SQLite chunk instead
of the compressed and expanded database sizes. Run the native regression suites
with `npm run test:branded-food-database-native` and, on macOS, `npm run test:branded-food-database-ios`.

### Install interruption and recovery

Native installs are foreground-bound. If the app becomes inactive or enters the
background while an install is still cancellable, the service aborts it and
SQLite rolls the food rows and installed-database metadata back together.
Returning to the app allows a clean retry. A foreground service or WorkManager
task remains measurement-gated follow-up work.

Before download, the installer compares free device space with a conservative
budget containing the compressed asset, estimated decompressed payload,
estimated database growth, SQLite transaction temporary space, and a safety
reserve. A storage-full error during ingestion also rolls the transaction back
and tells the user to free space.

The final metadata write and SQLite commit are a short non-cancellable window
shown as `Finishing installation...`. Android process death before that commit
leaves no new metadata because the transaction is atomic. On next launch, the
app deletes abandoned branded-download cache files and removes installed
metadata whose country has no branded foods in the database. An existing
completed version remains available after a cancelled update.

See [branded database install improvements](./plans/2026-08-01-branded-database-install-improvements.md)
for the measured Android findings and prioritized performance, progress, memory,
and recovery follow-up work. The conditional artifact-format decision is recorded
in [branded database release artifact format](./research/2026-08-04-branded-database-artifact-format.md).

## Country Detection and Search Prioritisation

The app detects an initial country code from the device locale using
`expo-localization`. Users can override it in Settings.

Search combines:

- personal foods
- bundled generic foods
- installed branded foods
- network sources when enabled and online

Results are ranked by keyword relevance, prior usage, and country match. Foods
from the user's selected country are boosted above equivalent out-of-country
branded foods. Foods without a country code are still searchable, but they do
not receive the country boost.

### Quality Indicator Presentation

Food data quality is a choice aid, not diary metadata. Show the shared compact
`FoodQualityIndicator` only while the user is choosing a food: search results,
Quick Add, and alternative suggestions when editing an entry. Keep it out of
logged diary rows, selected-entry headings, and meal confirmation lists. Place
the badge with secondary metadata or in otherwise unused action space so it
never reduces the space available to a food name or brand.

## Runtime Schema

The app stores all food rows in `foods`:

- `id`
- `name`
- `calories_per_100g`
- `protein_per_100g`
- `carbs_per_100g`
- `fat_per_100g`
- `serving_size_g`
- `serving_quantity`
- `serving_unit`
- `serving_description`
- `serving_weights_g`
- `barcode`
- `source`
- `country_code`
- `brand_name`
- `image_url`
- `license`
- `source_updated_at`
- `created_at`

Installed branded database metadata is stored in
`installed_food_databases`:

- `id`
- `country_code`
- `country_name`
- `version`
- `food_count`
- `source`
- `license`
- `sha256`
- `size_bytes`
- `installed_at`
- `updated_at`

## Migration Path

Food database changes are additive to preserve local-first user data:

1. Keep existing user-created and logged foods stable.
2. Add metadata columns to `foods` only when missing.
3. Add `installed_food_databases` for downloaded database tracking.
4. Bulk insert bundled and branded foods with upsert semantics.
5. Keep diary entries referencing food ids with `ON DELETE RESTRICT`.

The current schema version is managed in `src/db/schema.ts`. Future changes
should continue using additive migrations unless there is a strong product need
for a table rebuild.

## Licensing and Attribution

Food source attribution is data, not static copy. `assets/foods.manifest.json`
drives the Settings attribution screen through `src/data/foodAttribution.ts`.

Requirements:

- Every bundled or downloadable database must declare source name, license type,
  license URL, original source URL, derived database URL, food count, usage, and
  attribution text.
- USDA attribution must be retained even though the source is treated as
  public-domain/CC0.
- AFCD attribution must identify Food Standards Australia New Zealand and carry
  CC BY 4.0 metadata.
- Open Food Facts branded databases must preserve ODbL/DbCL metadata and expose
  the derived database release location.
- Image binaries from Open Food Facts must not be bundled unless their separate
  licensing and third-party rights are handled explicitly.
