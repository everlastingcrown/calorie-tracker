import path from 'node:path';

export const USDA_FOOD_DATA_CENTRAL_URL =
  'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-04-30.zip';

export const USDA_FOOD_DATA_CENTRAL_ARCHIVE_NAME =
  'FoodData_Central_foundation_food_csv_2026-04-30.zip';

export const AUSNUT_2023_DOWNLOADS = [
  {
    url: 'https://www.foodstandards.gov.au/sites/default/files/2026-03/AUSNUT-2023-Food-details-4.xlsx',
    fileName: 'food details.xlsx',
  },
  {
    url: 'https://www.foodstandards.gov.au/sites/default/files/2025-09/AUSNUT%202023%20-%20Food%20nutrient%20profiles.xlsx?v=20250903',
    fileName: 'food nutrient profiles.xlsx',
  },
  {
    url: 'https://www.foodstandards.gov.au/sites/default/files/2025-08/AUSNUT%202023%20-%20Food%20measures.xlsx?v=20250829',
    fileName: 'food measures.xlsx',
  },
] as const;

export const AFCD_RELEASE_3_DOWNLOADS = [
  {
    url: 'https://www.foodstandards.gov.au/sites/default/files/2025-12/AFCD%20Release%203%20-%20Food%20Details.xlsx',
    fileName: 'food details.xlsx',
  },
  {
    url: 'https://www.foodstandards.gov.au/sites/default/files/2025-12/AFCD%20Release%203%20-%20Nutrient%20profiles.xlsx',
    fileName: 'nutrient profiles.xlsx',
  },
] as const;

export interface FoodSeedDownloadPlan {
  rootDir: string;
  usdaDir: string;
  ausnutDir: string;
  afcdDir: string;
  usdaArchive: {
    url: string;
    filePath: string;
  };
  ausnutFiles: {
    url: string;
    filePath: string;
  }[];
  afcdFiles: {
    url: string;
    filePath: string;
  }[];
}

export function buildFoodSeedDownloadPlan(
  rootDir = path.join(process.cwd(), 'inputs', 'food-seed')
): FoodSeedDownloadPlan {
  const usdaDir = path.join(rootDir, 'usda');
  const ausnutDir = path.join(rootDir, 'ausnut-2023');
  const afcdDir = path.join(rootDir, 'afcd-release-3');

  return {
    rootDir,
    usdaDir,
    ausnutDir,
    afcdDir,
    usdaArchive: {
      url: USDA_FOOD_DATA_CENTRAL_URL,
      filePath: path.join(usdaDir, USDA_FOOD_DATA_CENTRAL_ARCHIVE_NAME),
    },
    ausnutFiles: AUSNUT_2023_DOWNLOADS.map((download) => ({
      url: download.url,
      filePath: path.join(ausnutDir, download.fileName),
    })),
    afcdFiles: AFCD_RELEASE_3_DOWNLOADS.map((download) => ({
      url: download.url,
      filePath: path.join(afcdDir, download.fileName),
    })),
  };
}

export const testExports = {
  buildFoodSeedDownloadPlan,
};
