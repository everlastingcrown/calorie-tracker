import { MEAL_TYPES, type MealType } from '@/eatAgain';
import type { FoodLibrarySort } from '@/utils/libraryFoodFilters';
import type { MacroKey } from '@/utils/nutritionBreakdown';

export const EAT_AGAIN_FILTER_TYPES = ['all', ...MEAL_TYPES] as const;
export type EatAgainFilterType = (typeof EAT_AGAIN_FILTER_TYPES)[number];

export const DIARY_SUMMARY_PAGES = ['calories', 'macros', 'weekly'] as const;
export type DiarySummaryPage = (typeof DIARY_SUMMARY_PAGES)[number];

export const DIARY_SUMMARY_HEIGHT = 80;
export const DIARY_SUMMARY_SWIPE_DISTANCE = 44;
export const DIARY_SUMMARY_SWIPE_RATIO = 1.4;
export const FOOD_SEARCH_PAGE_SIZE = 40;
export const FOOD_SEARCH_SECTION_PAGE_SIZE = 5;
export const FOOD_SEARCH_DEBOUNCE_MS = 180;
export const EDIT_FOOD_SEARCH_DEBOUNCE_MS = 350;
export const EDIT_SIMILAR_FOOD_LIMIT = 8;
export const EDIT_SIMILAR_FOOD_CANDIDATE_LIMIT = EDIT_SIMILAR_FOOD_LIMIT * 12;
export const DELETE_UNDO_MS = 6000;

export const FOOD_LIBRARY_SORT_LABELS: Record<FoodLibrarySort, string> = {
  best: 'Best match',
  recent: 'Recently used',
  name: 'Name',
  calories: 'Calories',
};

export const BARCODE_SCANNER_TYPES = [
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code128',
  'code39',
  'code93',
  'itf14',
  'codabar',
] as const;

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

export const TARGET_STATUS_STYLES = {
  on_track: {
    text: 'text-emerald-600',
    mutedText: 'text-emerald-600',
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-50 border-emerald-100',
    label: 'On track',
  },
  approaching: {
    text: 'text-amber-600',
    mutedText: 'text-amber-600',
    bar: 'bg-amber-400',
    badge: 'bg-amber-50 border-amber-100',
    label: 'Approaching',
  },
  over: {
    text: 'text-red-500',
    mutedText: 'text-red-500',
    bar: 'bg-red-400',
    badge: 'bg-red-50 border-red-100',
    label: 'Over target',
  },
} as const;

export const MACRO_CONFIG: {
  key: MacroKey;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  targetKey: 'proteinG' | 'carbsG' | 'fatG';
  targetPercentageKey: 'proteinPercent' | 'carbsPercent' | 'fatPercent';
}[] = [
  {
    key: 'protein',
    label: 'Protein',
    shortLabel: 'P',
    color: '#2563eb',
    bg: 'bg-blue-500',
    targetKey: 'proteinG',
    targetPercentageKey: 'proteinPercent',
  },
  {
    key: 'carbs',
    label: 'Carbs',
    shortLabel: 'C',
    color: '#10b981',
    bg: 'bg-emerald-500',
    targetKey: 'carbsG',
    targetPercentageKey: 'carbsPercent',
  },
  {
    key: 'fat',
    label: 'Fat',
    shortLabel: 'F',
    color: '#f59e0b',
    bg: 'bg-amber-500',
    targetKey: 'fatG',
    targetPercentageKey: 'fatPercent',
  },
];
