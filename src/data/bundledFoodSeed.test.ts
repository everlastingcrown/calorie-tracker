import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { bundledFoodSeed, loadBundledFoodSeed } from './foodSeed';
import manifest from '../../generated/food-seed/foods.manifest.json';

const { BUNDLED_FOOD_SEED_RELEASE_TAG } = require('../../scripts/sync-food-seed-assets') as {
  BUNDLED_FOOD_SEED_RELEASE_TAG: string;
};

describe('bundledFoodSeed', () => {
  it('includes a generated generic food seed for offline search', () => {
    expect(bundledFoodSeed.length).toBeGreaterThanOrEqual(1000);
  });

  it('keeps required nutrition fields populated for generated seed foods', () => {
    for (const food of bundledFoodSeed) {
      expect(food.name).toEqual(expect.any(String));
      expect(food.name.length).toBeGreaterThan(0);
      expect(food.caloriesPer100g).toBeGreaterThanOrEqual(0);
      expect(food.proteinPer100g).toBeGreaterThanOrEqual(0);
      expect(food.carbsPer100g).toBeGreaterThanOrEqual(0);
      expect(food.fatPer100g).toBeGreaterThanOrEqual(0);
    }
  });

  it('preserves only source-authored quality values and marks absence explicitly', () => {
    for (const food of bundledFoodSeed) {
      expect(['high', 'medium', 'low', null]).toContain(food.quality);
    }
  });

  it('spans USDA and Australian reference sources', () => {
    const sources = new Set(bundledFoodSeed.map((food) => food.source));

    expect(sources.has('usda')).toBe(true);
    expect(sources.has('afcd')).toBe(true);
  });

  it('vendors the expanded USDA release', () => {
    const usdaFoods = bundledFoodSeed.filter((food) => food.source === 'usda');

    expect(manifest.release.releaseTag).toBe(BUNDLED_FOOD_SEED_RELEASE_TAG);
    expect(usdaFoods.length).toBeGreaterThan(300);
  });

  it('adds country codes for generated seed foods based on their reference source', () => {
    const usdaFood = bundledFoodSeed.find((food) => food.source === 'usda');
    const australianFood = bundledFoodSeed.find(
      (food) => food.source === 'afcd' || food.source === 'ausnut'
    );

    expect(usdaFood?.countryCode).toBe('US');
    expect(australianFood?.countryCode).toBe('AU');
  });

  it('populates quality and confidence for every source serving', () => {
    const servingSizes = bundledFoodSeed.flatMap((food) => food.servingSizes ?? []);

    for (const serving of servingSizes) {
      expect(['high', 'medium', 'low']).toContain(serving.quality);
      expect(serving.confidence).toBeGreaterThanOrEqual(0);
      expect(serving.confidence).toBeLessThanOrEqual(1);
    }
  });

  it('does not duplicate food ids', () => {
    const ids = bundledFoodSeed.map((food) => food.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('loads the same foods from a compressed seed', () => {
    const foods = [bundledFoodSeed[0]];
    const compressed = gzipSync(JSON.stringify(foods));
    const sha256 = createHash('sha256').update(compressed).digest('hex');

    expect(loadBundledFoodSeed(compressed.toString('base64'), sha256)).toEqual(
      foods.map((food) => ({ ...food, quality: food.quality ?? null }))
    );
  });

  it('fails cleanly when the bundled seed is corrupt', () => {
    const validCompressed = gzipSync(JSON.stringify([bundledFoodSeed[0]]));
    const sha256 = createHash('sha256').update(validCompressed).digest('hex');
    const corrupted = Uint8Array.from(validCompressed);
    corrupted[corrupted.length - 1] ^= 0xff;

    expect(() => loadBundledFoodSeed(Buffer.from(corrupted).toString('base64'), sha256)).toThrow(
      'Bundled food seed failed to load.'
    );
  });
});
