import type { Food } from '@/types';
import { decodeBase64Bytes, decompressFoodSeedText } from '@/services/food-seed/compression';
import { sha256HexBytes } from '@/services/food-database/sha256';
import { normalizeFoodQuality } from '@/utils/foodQuality';

import {
  compressedFoodSeedBase64,
  compressedFoodSeedSha256,
} from '../../generated/food-seed/foods.seed';

const MAX_BUNDLED_SEED_BYTES = 100 * 1024 * 1024;

export function loadBundledFoodSeed(compressedBase64: string, expectedSha256: string): Food[] {
  try {
    const compressed = decodeBase64Bytes(compressedBase64);
    if (sha256HexBytes(compressed) !== expectedSha256.toLowerCase()) {
      throw new Error('Bundled food seed hash mismatch.');
    }
    const foods = JSON.parse(
      decompressFoodSeedText(compressed, 'gzip', MAX_BUNDLED_SEED_BYTES)
    ) as Food[];
    return foods.map((food) => ({ ...food, quality: normalizeFoodQuality(food.quality) }));
  } catch {
    throw new Error('Bundled food seed failed to load.');
  }
}

function countryCodeForSeedFood(food: Food): string | null {
  if (food.countryCode) return food.countryCode;
  if (food.source === 'usda') return 'US';
  if (food.source === 'afcd' || food.source === 'ausnut') return 'AU';
  return null;
}

export const bundledFoodSeed: Food[] = loadBundledFoodSeed(
  compressedFoodSeedBase64,
  compressedFoodSeedSha256
).map((food) => ({
  ...food,
  countryCode: countryCodeForSeedFood(food),
}));
