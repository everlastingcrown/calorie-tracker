import { adjustableMealItemFromFood, type AdjustableMealItem } from '@/adjustableMealItems';
import type {
  EnrichedEntry as EatAgainEnrichedEntry,
  MealType,
  RecentMealGroup as BaseRecentMealGroup,
} from '@/eatAgain';
import { scaleMealTemplateItems } from '@/mealTemplateServings';
import type { DiaryEntry, Food, MealCombo, ServingUnit } from '@/types';
import { getMacroSummary, type MacroTotals } from '@/utils/nutritionBreakdown';

export type EnrichedEntry = EatAgainEnrichedEntry;
export type EnrichedEntryWithMacros = EnrichedEntry & { macros: MacroTotals | null };

export interface DeletedDiaryEntryUndo {
  entry: DiaryEntry;
  food: Food;
}

export interface RecentMealGroup extends BaseRecentMealGroup {
  entries: EnrichedEntryWithMacros[];
  macroSummary: ReturnType<typeof getMacroSummary>;
}

export type ComboStep = 'list' | 'log' | 'edit' | 'picker';

export interface EnrichedComboItem {
  id: string;
  foodId: string;
  quantityG: number;
  servingQuantity?: number | null;
  servingUnit?: ServingUnit | null;
  sortOrder: number;
  food: Food;
  itemCalories: number;
}

export interface EnrichedCombo extends MealCombo {
  items: EnrichedComboItem[];
  totalCalories: number;
}

export interface AddForm {
  name: string;
  calories: string;
  proteinPer100g: string;
  carbsPer100g: string;
  fatPer100g: string;
  mealType: MealType;
  servingQuantity: string;
  servingUnit: ServingUnit;
}

export interface QuickAddForm {
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  label: string;
  mealType: MealType;
}

export interface ExerciseForm {
  name: string;
  durationMinutes: string;
  calories: string;
  presetId: string | null;
}

export function scaleAdjustableMealItems(
  items: EnrichedComboItem[],
  multiplier: number
): AdjustableMealItem[] {
  return scaleMealTemplateItems(items, multiplier).map((item) =>
    adjustableMealItemFromFood(
      item.food,
      item.quantityG,
      item.servingUnit,
      item.servingQuantity != null ? item.servingQuantity * multiplier : null
    )
  );
}
