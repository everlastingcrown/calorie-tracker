import bundledFoodSeedManifest from '../../generated/food-seed/foods.manifest.json';

export const BUNDLED_FOOD_SEED_DATABASE_ID = 'bundled-food-seed';

export const bundledFoodSeedRelease = {
  databaseId: BUNDLED_FOOD_SEED_DATABASE_ID,
  versionId: bundledFoodSeedManifest.release.versionId,
  semver: bundledFoodSeedManifest.release.semver,
  updatedAt: bundledFoodSeedManifest.release.runAt,
  foodCount: bundledFoodSeedManifest.totals.genericSeedCount,
  releaseTag: bundledFoodSeedManifest.release.releaseTag,
} as const;
