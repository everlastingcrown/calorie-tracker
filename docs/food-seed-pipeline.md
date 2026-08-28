# Food Seed Pipeline

The production food database pipeline lives in the separate
`calorie-tracker-data` repository. The app consumes its generated release
assets instead of building large source datasets inside this repository.

See [food database architecture](./food-database-architecture.md) for the
runtime app model.

## Inputs

The data repository keeps an `inputs/manifest.json` file in git. The manifest
records each source dataset with:

- source id and version
- official download URL
- expected SHA256 hash
- license metadata and attribution text

The raw input files are not committed because USDA, AFCD, and Open Food Facts
exports are too large for the app repository and awkward for normal git
operations.

Current source roles:

- **USDA FoodData Central**: generic foods for the base bundled database.
- **Australian Food Composition Database (AFCD)**: Australian generic foods for
  the base bundled database.
- **Open Food Facts (OFF)**: branded and packaged foods, split into optional
  country-specific database assets.

AUSNUT is intentionally not part of the production pipeline. Earlier research
considered AUSNUT, but the June 2026 plan selected AFCD for Australian generic
foods because it has a clearer CC BY 4.0 licensing path.

## Data Repository Commands

Run these in the data repository, not in this app repository:

```sh
npm run download:food-seed-inputs
npm run build:food-seed
```

`download:food-seed-inputs` reads `inputs/manifest.json`, downloads each source
file into a local ignored cache, and verifies the declared SHA256 hashes.

`build:food-seed` parses the cached inputs and writes generated outputs under
`generated/food-seed`.

The same commands are used by the data repository GitHub Actions workflow. The
workflow is manually dispatched when maintainers want a new food database
release.

## App Repository Sync

This app consumes the pinned `food-seed-v2.4.2-20260823T012227Z` GitHub release
from `everlastingcrown/calorie-tracker-data`. Pinning the release keeps fresh
installs reproducible and makes seed upgrades explicit in app pull requests. The
release must include:

- `foods.seed.json`
- `foods.manifest.json`

To refresh this app's local generated seed assets from the pinned
`calorie-tracker-data` release, run:

```sh
npm run sync:food-seed-assets
```

The install, dev, start, platform run, test, e2e, and type-check scripts run
this sync step automatically. Override the release endpoint with
`FOOD_SEED_RELEASE_URL` or `--release-url` when testing a non-pinned release.

The synced files are written to ignored local files under `generated/food-seed/`.
To re-vendor a later release, update `BUNDLED_FOOD_SEED_RELEASE_TAG` in
`scripts/sync-food-seed-assets.ts`; the sync replaces otherwise-valid local
assets whose manifest belongs to an older pinned release.

## Outputs

The pipeline publishes generated files as GitHub Release assets:

- `foods.seed.json`: base generic database from USDA and AFCD.
- `foods-<country>.branded.json`: optional Open Food Facts branded database for
  one country, for example `foods-us.branded.json`.
- `foods.manifest.json`: source versions, licenses, attribution text, release
  asset metadata, hashes, counts, and schema version.
- `foods.qa.json`: rejected-row counts, warnings, duplicate summaries, and size
  checks.

The app bundles the small base seed and downloads optional branded databases at
runtime through the Settings data-sources flow.

### Version display

Settings → Data Sources presents the active bundled seed in a prominent summary,
shows an inline callout when the promoted verified release is newer, and labels
every indexed release as verified or unverified. Full version identifiers remain
available to assistive technology while visible identifiers are limited to two
lines so long semver/build/hash values cannot break the row layout. Unverified or
incompatible releases are visible for traceability but cannot be selected.

## Normalization Rules

The pipeline emits app-ready `Food` records:

- Normalize energy to kcal per 100 g.
- Normalize macros to grams per 100 g.
- Preserve serving quantity, serving unit, serving description, and serving
  weight conversions when source data provides them.
- Preserve barcode, brand name, country code, source license, image URL, and
  source update timestamp when available.
- Use stable ids scoped by source, for example `usda-<id>`, `afcd-<id>`, and
  `off-<country>-<barcode-or-id>`.
- Reject rows missing calories or all macro values.
- Split OFF branded records by country so users can install only the database
  relevant to them.

## Size Targets

- Base generic database: under 2 MB compressed.
- App download increase from bundled food data: under 3 MB.
- Optional branded database: under 5 MB compressed per country where practical.
- Individual runtime downloads are capped by the app service at 300 MB as a
  defensive storage limit.

## Licensing

- USDA FoodData Central records are treated as CC0/public domain, with USDA
  attribution retained in the manifest.
- AFCD records are treated as CC BY 4.0 data from Food Standards Australia New
  Zealand, with attribution retained in the manifest.
- Open Food Facts database records are ODbL/DbCL. The derived branded database
  files are published as GitHub Release assets to satisfy share-alike
  obligations, and the app exposes source/license links in Settings.
- Open Food Facts images are not bundled by the app. Image URLs may be preserved
  as metadata, but image binaries have separate CC BY-SA and third-party rights
  considerations.
