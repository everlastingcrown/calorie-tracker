import {
  availableServingUnitOptions,
  defaultServingInputString,
  defaultServingQuantity,
  defaultServingUnit,
  formatServingQuantity,
  servingQuantityFromGrams,
  servingQuantityToGrams,
  type ServingUnitOption,
} from './foodServing';
import type { Food, ServingUnit } from './types';

export interface AdjustableMealItem {
  food: Food;
  quantityStr: string;
  unit: ServingUnit;
  servingOptionKey: string;
  gramsPerUnit: number | null;
}

export function adjustableMealItemFromFood(
  food: Food,
  quantityG?: number,
  servingUnit?: ServingUnit | null,
  servingQuantity?: number | null
): AdjustableMealItem {
  const unit = servingUnit ?? defaultServingUnit(food);
  const options = availableServingUnitOptions(food);
  const gramsPerUnit =
    quantityG != null && servingQuantity != null && servingQuantity > 0
      ? quantityG / servingQuantity
      : null;
  const servingOption =
    options.find(
      (option) =>
        option.unit === unit &&
        option.gramsPerUnit != null &&
        gramsPerUnit != null &&
        Math.abs(option.gramsPerUnit - gramsPerUnit) < 0.001
    ) ??
    options.find((option) => option.key === unit) ??
    options.find((option) => option.unit === unit);
  const quantity =
    servingQuantity != null && servingQuantity > 0
      ? servingQuantity
      : quantityG != null && servingOption?.gramsPerUnit != null
        ? quantityG / servingOption.gramsPerUnit
        : quantityG != null
          ? servingQuantityFromGrams({
              foodName: food.name,
              quantityG,
              unit,
              servingSizeG: food.servingSizeG,
              servingUnit: food.servingUnit,
              servingWeightsG: food.servingWeightsG,
            })
          : parseFloat(defaultServingInputString(food));
  return {
    food,
    quantityStr: formatServingQuantity(quantity),
    unit,
    servingOptionKey: servingOption?.key ?? unit,
    gramsPerUnit: servingOption?.gramsPerUnit ?? null,
  };
}

export function adjustableMealItemToGrams(item: AdjustableMealItem): number | null {
  const servingQuantity = parseFloat(item.quantityStr);
  if (isNaN(servingQuantity) || servingQuantity < 0) return null;
  if (item.gramsPerUnit != null) return servingQuantity * item.gramsPerUnit;
  return servingQuantityToGrams({
    foodName: item.food.name,
    quantity: servingQuantity,
    unit: item.unit,
    servingSizeG: item.food.servingSizeG,
    servingUnit: item.food.servingUnit,
    servingWeightsG: item.food.servingWeightsG,
  });
}

export function applyAdjustableMealItemQuantityDrafts<T extends AdjustableMealItem>(
  items: T[],
  quantityDrafts: Record<number, string>
): T[] {
  return items.map((item, index) =>
    quantityDrafts[index] == null ? item : { ...item, quantityStr: quantityDrafts[index] }
  );
}

export function convertAdjustableMealItemUnit<T extends AdjustableMealItem>(
  item: T,
  option: ServingUnitOption
): T {
  if (item.servingOptionKey === option.key) return item;
  const currentQuantityG = adjustableMealItemToGrams(item);
  if (currentQuantityG == null || currentQuantityG === 0) {
    return {
      ...item,
      unit: option.unit,
      servingOptionKey: option.key,
      gramsPerUnit: option.gramsPerUnit ?? null,
    };
  }
  return {
    ...item,
    quantityStr: formatServingQuantity(
      option.gramsPerUnit != null
        ? currentQuantityG / option.gramsPerUnit
        : servingQuantityFromGrams({
            foodName: item.food.name,
            quantityG: currentQuantityG,
            unit: option.unit,
            servingSizeG: item.food.servingSizeG,
            servingUnit: item.food.servingUnit,
            servingWeightsG: item.food.servingWeightsG,
          })
    ),
    unit: option.unit,
    servingOptionKey: option.key,
    gramsPerUnit: option.gramsPerUnit ?? null,
  };
}

export function toggleAdjustableMealItemIncluded<T extends AdjustableMealItem>(item: T): T {
  return {
    ...item,
    quantityStr:
      item.quantityStr === '0' ? formatServingQuantity(defaultServingQuantity(item.food)) : '0',
  };
}
