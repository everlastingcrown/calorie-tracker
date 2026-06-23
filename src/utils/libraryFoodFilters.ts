import type { Food } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';

export const FOOD_LIBRARY_CATEGORIES = ['Fruits', 'Vegetables', 'Dairy', 'Meat', 'Grains'] as const;

export type FoodLibraryCategory = (typeof FOOD_LIBRARY_CATEGORIES)[number];
export type FoodLibrarySourceFilter = 'all' | 'bundled' | 'openfoodfacts';
export type FoodLibrarySort = 'best' | 'recent' | 'name' | 'calories';

const CATEGORY_KEYWORDS: Record<FoodLibraryCategory, string[]> = {
  Fruits: [
    'apple',
    'apricot',
    'banana',
    'berry',
    'berries',
    'blueberry',
    'cherry',
    'citrus',
    'date',
    'fig',
    'fruit',
    'grape',
    'kiwi',
    'mango',
    'melon',
    'nectarine',
    'orange',
    'peach',
    'pear',
    'pineapple',
    'plum',
    'raisin',
    'strawberry',
  ],
  Vegetables: [
    'asparagus',
    'bean',
    'broccoli',
    'cabbage',
    'carrot',
    'cauliflower',
    'celery',
    'corn',
    'cucumber',
    'lettuce',
    'mushroom',
    'onion',
    'pea',
    'pepper',
    'potato',
    'spinach',
    'tomato',
    'vegetable',
    'zucchini',
  ],
  Dairy: [
    'butter',
    'cheese',
    'cream',
    'dairy',
    'milk',
    'mozzarella',
    'parmesan',
    'ricotta',
    'whey',
    'yoghurt',
    'yogurt',
  ],
  Meat: [
    'bacon',
    'beef',
    'chicken',
    'fish',
    'ham',
    'lamb',
    'meat',
    'pork',
    'salmon',
    'sausage',
    'seafood',
    'steak',
    'tuna',
    'turkey',
  ],
  Grains: [
    'barley',
    'bread',
    'cereal',
    'grain',
    'granola',
    'noodle',
    'oat',
    'pasta',
    'quinoa',
    'rice',
    'rye',
    'toast',
    'tortilla',
    'wheat',
  ],
};

function normaliseFoodText(food: Food): string {
  return [food.name, food.brandName, food.servingDescription, food.servingUnit]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ');
}

export function foodLibraryCategoryForFood(food: Food): FoodLibraryCategory | null {
  const text = normaliseFoodText(food);
  for (const category of FOOD_LIBRARY_CATEGORIES) {
    if (CATEGORY_KEYWORDS[category].some((keyword) => text.includes(keyword))) {
      return category;
    }
  }
  return null;
}

export function foodMatchesLibrarySourceFilter(
  food: Pick<Food, 'source'>,
  sourceFilter: FoodLibrarySourceFilter
): boolean {
  if (sourceFilter === 'all') return true;
  if (sourceFilter === 'openfoodfacts') return food.source === 'openfoodfacts';
  return food.source !== 'openfoodfacts';
}

export function foodMatchesLibraryFilters(
  food: Food,
  category: FoodLibraryCategory | null,
  sourceFilter: FoodLibrarySourceFilter
): boolean {
  return (
    foodMatchesLibrarySourceFilter(food, sourceFilter) &&
    (!category || foodLibraryCategoryForFood(food) === category)
  );
}

export function sortLibraryFoods(
  foods: Food[],
  sort: FoodLibrarySort,
  usageStats: Map<string, FoodUsageStat>
): Food[] {
  if (sort === 'best') return foods;

  return [...foods].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name);
    if (sort === 'calories') {
      const calorieDiff = a.caloriesPer100g - b.caloriesPer100g;
      return calorieDiff !== 0 ? calorieDiff : a.name.localeCompare(b.name);
    }

    const aLastUsed = usageStats.get(a.id)?.lastUsed ?? '';
    const bLastUsed = usageStats.get(b.id)?.lastUsed ?? '';
    const recentDiff = bLastUsed.localeCompare(aLastUsed);
    return recentDiff !== 0 ? recentDiff : a.name.localeCompare(b.name);
  });
}
