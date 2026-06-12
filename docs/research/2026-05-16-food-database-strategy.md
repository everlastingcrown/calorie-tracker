# Food Database Research and Local Data Strategy

**Date:** 2026-05-16  
**Issue:** [FIT-21](https://github.com/everlastingcrown/calorie-tracker/issues/22)

> Superseded: This research captured the May 2026 recommendation before the
> production food database plan was approved. The current architecture is
> documented in [Food Database Architecture](../food-database-architecture.md)
> and [Food Seed Pipeline](../food-seed-pipeline.md). The June 2026 plan selects
> USDA + AFCD for the bundled generic database, Open Food Facts for optional
> country-specific branded databases, and excludes AUSNUT from the production
> pipeline.

## Recommendation

Use a hybrid model:

1. Bundle a small, curated offline seed database built from permissively redistributable reference datasets.
2. Fetch long-tail and branded foods on demand from remote providers.
3. Cache only user-selected foods into local SQLite; do not mirror whole remote datasets on device.
4. Keep Open Food Facts data operationally separate from the bundled seed dataset because its ODbL share-alike terms are materially different from USDA public-domain data and FSANZ's publicly posted copyright terms.

This gives the app a real offline starting point without shipping multi-gigabyte branded datasets or forcing an Open Food Facts license decision too early. The Australian bundled seed question still needs one explicit redistribution confirmation because AUSNUT 2023's public files sit behind FSANZ's site-wide copyright terms, which include a third-party-material carveout.

## Candidate Databases

### USDA FoodData Central

**Best for:** US generic foods, branded products via API, permissive redistribution.

- **Formats:** official API plus bulk CSV and JSON downloads.
- **License:** public domain / CC0 1.0.
- **Coverage:** multiple datasets under one umbrella, including Foundation Foods, SR Legacy, FNDDS, and Branded Foods.
- **Current release shape:** April 2026 Foundation download is small; April 2026 Branded download is very large; the full CSV download is about 460 MB zipped and 3.1 GB unzipped.
- **Update cadence:** Branded data is updated monthly in the online database/API; bulk releases are published on a regular release schedule.
- **Data quality:** strong on calories/macros for reference foods; branded coverage is broad but product duplication and serving-size inconsistencies should be expected.
- **Access constraints:** API key required; default API rate limit is 1,000 requests/hour/IP. The `DEMO_KEY` has lower limits and is not suitable for production.

**Recommendation:** Use USDA as the primary US source. Do not bundle the full Branded dataset. Use Foundation Foods and selected SR Legacy/FNDDS-derived common foods for the bundled seed set, and use the API for branded and long-tail search.

### Open Food Facts

**Best for:** barcode lookup, international packaged foods, user-contributed coverage where official government datasets are weak.

- **Formats:** API plus bulk exports.
- **License:** database under ODbL, database contents under ODbC-By, images under CC BY-SA.
- **Coverage:** global and barcode-heavy, with 1.7M+ products across 150 countries in the official documentation.
- **Update cadence:** continuously updated by contributors; bulk exports are the recommended path for high-volume use.
- **Data quality:** variable. Nutrition fields can be incomplete, inconsistent, or user-entered incorrectly. This is explicitly called out in the API documentation.
- **Access constraints:** strict API limits for app-style search. Official guidance says not to use search endpoints for search-as-you-type and to prefer bulk data or a local mirror for high-volume use. Current published limits are 10 search requests/minute/IP and 15 product-read requests/minute/IP.
- **Regional packaging note:** there are no official country-specific exports; country subsets must be derived from the main exports.

**Recommendation:** Use Open Food Facts for barcode lookup and optional fallback search, but do not make it the primary bundled offline dataset. Keep its data in a separate ingestion/cache path because mixing ODbL-derived records into a single normalized bundled database may impose share-alike obligations on the resulting database. That licensing consequence is an inference from Open Food Facts' published terms and should be confirmed when implementation begins.

### FSANZ AUSNUT 2023

**Best for:** Australian offline coverage with practical food names, measures, and survey-oriented foods.

- **Formats:** downloadable Excel files, including food details, nutrient profiles, recipes, nutrient list, and food measures.
- **License:** FSANZ's current copyright page says website material is available under CC BY 4.0 unless expressly noted otherwise, with a carveout for third-party material. AUSNUT 2023's methodology documentation says the dataset incorporates product labels and international datasets, so redistribution looks plausible but is not fully de-risked for app bundling without an explicit AUSNUT 2023 confirmation from FSANZ or legal review.
- **Coverage:** 3,741 foods, 58 nutrient values per food, and 9,816 food measures in the current AUSNUT 2023 release.
- **Update cadence:** tied to national nutrition study publication cycles rather than frequent live updates.
- **Data quality:** strong for reference foods and Australian consumption patterns; less useful for live branded-market churn.
- **Access constraints:** bulk files only; no public search API surfaced in the cited data-files page.

**Recommendation:** Treat AUSNUT 2023 as the leading Australian reference dataset for MVP and design the importer around it, but do not treat bundled redistribution as fully approved yet. It is small enough to preprocess at build time and has better offline utility than relying on remote APIs for Australian users, but shipping it inside the app should stay behind an explicit licensing confirmation task.

### FSANZ AFCD

**Best for:** Australian nutrient depth when more micronutrients matter.

- **Formats:** searchable site plus downloadable data files.
- **Coverage:** 1,588 foods, up to 268 nutrients per food.
- **Update cadence:** current public page was updated December 23, 2025.
- **Data quality:** high-quality reference composition data, but with fewer foods than AUSNUT 2023.

**Recommendation:** Treat AFCD as a secondary enrichment source, not the first bundled AU dataset. It is more useful for future micronutrient-heavy features than for MVP calorie logging.

### Other Relevant Databases

#### Health Canada Canadian Nutrient File (CNF)

- **Coverage:** 5,690 foods, up to 152 nutrients.
- **Format:** downloadable structured files plus searchable site.
- **License:** commercial and non-commercial reuse allowed with attribution and no modification of nutrient values.
- **Recommendation:** good future expansion candidate for Canada, but not needed for MVP unless Canada becomes a launch region.

#### ANSES-CIQUAL (France)

- **Coverage:** 2025 table has 3,484 foods and 74 components.
- **Format:** full downloadable open data.
- **License:** open data via the Ciqual website.
- **Recommendation:** good EU expansion candidate, but not a current MVP dependency.

## Proposed Product Strategy

### What to bundle

Bundle one offline seed database built from clearly redistributable reference datasets only:

- A curated USDA-derived core set for US/common foods.
- AUSNUT 2023 only after its redistribution position is explicitly confirmed for the 2023 release.
- No bundled Open Food Facts data in MVP.

The seed database should optimize for:

- common single-ingredient foods
- common prepared foods
- stable calorie/macro values
- clean serving-size conversion to grams
- low duplicate count

This is more important than raw row count. A high-quality seed set of a few thousand foods is enough for first-run offline use and quick-add flows.

### What not to bundle

- USDA Branded full dump: too large for app/web distribution.
- Full Open Food Facts dump: too large, noisy, and license-sensitive.
- Country-specific Open Food Facts slices in MVP: technically possible, but still operationally expensive and legally more complex than USDA plus a confirmed Australian reference source.

### On-demand providers

- **USDA API:** branded search and detail fetch.
- **Open Food Facts API:** barcode lookup first, optional fallback search second.

On-demand results should be ephemeral until the user saves/logs a food. At that point the normalized food record should be written to the app's local database and become available offline thereafter.

## Normalized App Data Model

The current codebase uses [`Food`](../../src/types/index.ts) as the persisted model:

```ts
interface Food {
  id: string;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  servingSizeG: number | null;
  barcode: string | null;
  source: 'user' | 'openfoodfacts' | 'usda' | 'quick_add';
  createdAt: string;
}
```

That is sufficient for MVP ingestion, but the pipeline should preserve richer provenance before flattening into app rows.

### Proposed staging schema

Use a build-time intermediate record shape with fields such as:

- `provider`: `usda_foundation | usda_sr_legacy | usda_branded | ausnut | afcd | openfoodfacts`
- `providerId`
- `name`
- `brandName?`
- `region`
- `caloriesPer100g`
- `proteinPer100g`
- `carbsPer100g`
- `fatPer100g`
- `servingSizeG?`
- `servingDescription?`
- `barcode?`
- `sourceUpdatedAt?`
- `qualityScore`
- `warnings[]`

Then compile that to the MVP `Food` shape plus a manifest file for traceability.

## Cleansing and Normalization Rules

### Required transforms

1. Convert all energy values to kcal per 100 g.
2. Convert macros to grams per 100 g.
3. Normalize serving sizes to grams where possible; otherwise store `null`.
4. Collapse whitespace, punctuation noise, and casing in names.
5. Map provider-specific IDs to stable app IDs like `usda-<id>` or `ausnut-<id>`.
6. Strip rows missing calories or all three macros unless there is a strong product reason to keep them.

### Deduplication rules

Deduplicate only inside the bundled seed dataset. Do not try to globally merge remote API results across providers in MVP.

Within the bundled dataset:

- Prefer the newest regional authority dataset for that region.
- Prefer records with explicit per-100g nutrients over serving-only values.
- Prefer records with grams-based measure conversion.
- Keep separate rows when foods are materially different by preparation method, brand, or region.

### Quality scoring

Assign a simple build-time score:

- `+3` calories present
- `+3` all macros present
- `+2` grams-based serving available
- `+1` barcode present
- `-2` suspicious zeroed macros for calorie-dense foods
- `-2` duplicate-normalized name with weaker nutrient completeness

Use this only for import-time selection, not user-facing ranking.

## Pipeline Design

### Build-time flow

1. Download raw source files into a non-committed cache directory.
2. Parse each provider format into the staging schema.
3. Run provider-specific cleanup.
4. Run cross-source curation for the bundled seed set.
5. Emit:
   - `foods.seed.json` or SQLite seed asset for the app
   - `foods.manifest.json` with source versions, file hashes, counts, and licenses
   - QA reports with rejected-row counts and duplicate summaries

### Provider-specific notes

#### USDA

- Prefer bulk downloads for seed compilation.
- Use API only for runtime long-tail fetches.
- Exclude Branded from the bundled seed unless a later size-budget exercise proves a very small branded subset is worthwhile.

#### AUSNUT

- Ingest food details, nutrient profiles, and food measures together.
- Preserve food measure information even if the MVP `Food` row only stores one `servingSizeG`; it will help later when richer serving UX is added.

#### Open Food Facts

- Keep a separate import path.
- Do not merge into the bundled seed output in MVP.
- Normalize barcode, calories, macros, and serving grams, then persist only user-selected results locally.

## Size Budget

Use these working budgets:

- **Web initial download:** target under 2 MB compressed for bundled food data.
- **Mobile app asset:** target under 5 MB compressed.
- **User device cache:** unbounded by asset size, but bounded by user behavior because only selected foods are stored.

These numbers are product targets, not measured outputs. They are a practical starting point based on the current narrow MVP food schema and the app's need for fast first load on web.

## Update Strategy

### Bundled seed refresh

- Refresh manually at first.
- Run the compilation pipeline on demand when a new app release is being prepared.
- Record source release dates and hashes in the manifest.

### Runtime provider refresh

- USDA and Open Food Facts results should be fetched live.
- Once a user logs or saves a fetched food, keep that normalized record locally even if the upstream provider later changes it.

### CI automation

Do not fully automate source downloads in CI for MVP. Some sources are large, and license/source changes should be reviewed intentionally. A better first step is a documented local/maintainer-run build command that can later be wrapped by CI.

## Implications for Existing Issues

- **FIT-22:** scope should assume AUSNUT 2023 is the preferred Australian source format, but keep the bundled-AU seed decision conditional on explicit redistribution confirmation.
- **FIT-8:** should focus on barcode lookup and user-selected local caching, not on shipping Open Food Facts as bundled offline data.
- **FIT-9:** unified search should merge results from local seed data first, then cached user foods, then remote providers when online.
- **FIT-7:** USDA integration should split into two concerns if it has not already:
  - build-time seed importer from bulk files
  - runtime API integration for branded/long-tail search

## Implementation Sequence

1. Define the normalized staging schema and manifest format.
2. Build a USDA seed importer for common reference foods.
3. Build an AUSNUT 2023 importer.
4. Add a local seed-loading path into SQLite on first launch or app upgrade.
5. Re-scope Open Food Facts integration to barcode-first remote lookup plus local persistence on save.
6. Update unified search ranking to prefer local seed and local user foods before remote results.

## Sources

- USDA FoodData Central download datasets: https://fdc.nal.usda.gov/download-datasets/
- USDA FoodData Central API guide: https://fdc.nal.usda.gov/api-guide/
- Open Food Facts API documentation: https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/
- Open Food Facts country export note: https://support.openfoodfacts.org/help/en-gb/7-data-download/68-where-to-get-the-data-for-a-specific-country
- FSANZ AUSNUT 2023 data files: https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/data-files
- FSANZ copyright terms: https://www.foodstandards.gov.au/legal-policies/copyright
- FSANZ AUSNUT 2023 methodology notes: https://www.foodstandards.gov.au/sites/default/files/2025-08/AUSNUT%202023%20-%20About%20the%20foods%20and%20nutrients.pdf
- FSANZ Australian Food Composition Database: https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd
- Health Canada nutrient data / CNF: https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data.html
- Health Canada CNF user guide: https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-compilation-canadian-food-composition-data-users-guide.html
- ANSES-CIQUAL overview: https://www.anses.fr/en/content/ciqual-nutritional-composition-table
- ANSES-CIQUAL 2025 table: https://ciqual.anses.fr/cms/en/2025-anses-ciqual-table
