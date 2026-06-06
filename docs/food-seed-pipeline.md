# Food Seed Pipeline

This repository includes a maintainer-run build pipeline for compiling a bundled offline food seed from USDA bulk CSV downloads, AUSNUT 2023 workbooks, and Australian Food Composition Database (AFCD) Release 3 workbooks.

## Inputs

Prepare local directories outside git:

1. A USDA FoodData Central CSV extract containing:
   - `food.csv`
   - `food_nutrient.csv`
   - `food_portion.csv`
2. An AUSNUT 2023 extract containing the official Excel workbooks:
   - a file with `Food details` in its name
   - a file with `Food nutrient profiles` in its name
   - a file with `Food measures` in its name
3. An AFCD Release 3 extract containing the official Excel workbooks:
   - a file with `Food details` in its name
   - a file with `Nutrient profiles` in its name

The USDA input should come from the official FoodData Central bulk CSV download. The AUSNUT and AFCD inputs should come from the official FSANZ data files.

To fetch all inputs into the repo-local ignored `inputs/food-seed/` directory, run:

```sh
npm run download:food-seed-inputs
```

That command downloads the USDA archive into `inputs/food-seed/usda/`, extracts the needed CSVs there, writes the AUSNUT workbooks into `inputs/food-seed/ausnut-2023/`, and writes the AFCD workbooks into `inputs/food-seed/afcd-release-3/` with the filenames the build script expects.

## Command

```sh
npm run build:food-seed -- \
  --usda-dir ./inputs/food-seed/usda \
  --ausnut-dir ./inputs/food-seed/ausnut-2023 \
  --afcd-dir ./inputs/food-seed/afcd-release-3 \
  --output-dir ./generated/food-seed
```

`--output-dir` is optional. It defaults to `generated/food-seed`.

## Outputs

The command writes three files:

- `foods.seed.json`: flattened app-ready food rows using stable IDs like `usda-<fdc_id>`, `ausnut-<food_id>`, and `afcd-<public_food_key>`
- `foods.manifest.json`: source releases, licenses, input hashes, counts, and staging schema version
- `foods.qa.json`: rejected-row reasons and duplicate summaries

## Current normalization rules

- Normalize calories to kcal per 100 g
- Normalize macros to grams per 100 g
- Preserve one grams-based serving size when available
- Normalize display names and dedupe on a collapsed lowercase key
- Prefer higher-quality duplicates, Foundation Foods over SR Legacy, and records with grams-based servings
- Reject rows with missing calories or with all three macros missing

## Notes

- USDA output is treated as public domain.
- AUSNUT data is parsed into the same seed format, but bundled redistribution still needs the separate licensing confirmation tracked from the research issue.
- AFCD Release 3 data is parsed from the official FSANZ Excel workbooks and tagged with the `CC BY 4.0` license in the manifest.
- Open Food Facts is intentionally excluded from this build pipeline.
