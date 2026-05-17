import path from 'node:path';
import { AUSNUT_2023_DOWNLOADS, buildFoodSeedDownloadPlan } from '../download-inputs';

describe('food seed input download plan', () => {
  it('targets the documented USDA and AUSNUT input locations', () => {
    const plan = buildFoodSeedDownloadPlan('/tmp/food-seed');

    expect(plan.rootDir).toBe('/tmp/food-seed');
    expect(plan.usdaDir).toBe('/tmp/food-seed/usda');
    expect(plan.ausnutDir).toBe('/tmp/food-seed/ausnut-2023');
    expect(plan.usdaArchive).toEqual({
      url: 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-04-30.zip',
      filePath: '/tmp/food-seed/usda/FoodData_Central_foundation_food_csv_2026-04-30.zip',
    });
    expect(plan.ausnutFiles).toEqual([
      {
        url: AUSNUT_2023_DOWNLOADS[0].url,
        filePath: path.join('/tmp/food-seed/ausnut-2023', 'food details.xlsx'),
      },
      {
        url: AUSNUT_2023_DOWNLOADS[1].url,
        filePath: path.join('/tmp/food-seed/ausnut-2023', 'food nutrient profiles.xlsx'),
      },
      {
        url: AUSNUT_2023_DOWNLOADS[2].url,
        filePath: path.join('/tmp/food-seed/ausnut-2023', 'food measures.xlsx'),
      },
    ]);
  });
});
