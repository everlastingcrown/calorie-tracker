# Food Seed Pipeline

This repository includes a maintainer-run build pipeline for compiling a bundled offline food seed from USDA bulk CSV downloads and AUSNUT 2023 workbooks.

## Inputs

Prepare two local directories outside git:

1. A USDA FoodData Central CSV extract containing:
   - `food.csv`
   - `food_nutrient.csv`
   - `food_portion.csv`
2. An AUSNUT 2023 extract containing the official Excel workbooks:
   - a file with `Food details` in its name
   - a file with `Food nutrient profiles` in its name
   - a file with `Food measures` in its name

The USDA input should come from the official FoodData Central bulk CSV download. The AUSNUT input should come from the official FSANZ AUSNUT 2023 data files.

To fetch both inputs into the repo-local ignored `inputs/food-seed/` directory, run:

```sh
npm run download:food-seed-inputs
```

That command downloads the USDA archive into `inputs/food-seed/usda/`, extracts the needed CSVs there, and writes the AUSNUT workbooks into `inputs/food-seed/ausnut-2023/` with the filenames the build script expects.

## Command

```sh
npm run build:food-seed -- \
  --usda-dir /absolute/path/to/usda-csv \
  --ausnut-dir /absolute/path/to/ausnut-2023 \
  --output-dir /absolute/path/to/generated/food-seed
```

`--output-dir` is optional. It defaults to `generated/food-seed`.

## Outputs

The command writes three files:

- `foods.seed.json`: flattened app-ready food rows using stable IDs like `usda-<fdc_id>` and `ausnut-<food_id>`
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
- Open Food Facts is intentionally excluded from this build pipeline.
