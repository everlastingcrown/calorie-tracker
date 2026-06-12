import type { Food } from '@/types';

import seedFoods from '../../generated/food-seed/foods.seed.json';

export const bundledFoodSeed: Food[] = seedFoods as Food[];
