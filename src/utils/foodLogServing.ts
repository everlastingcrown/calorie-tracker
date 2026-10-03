import { servingQuantityToGrams } from '@/foodServing';
import type { Food, ServingUnit } from '@/types';

/** The same serving calculation drives previews and persisted diary quantities. */
export function resolveFoodLogServing(
  food: Food,
  input: string,
  unit: ServingUnit,
  gramsPerUnit: number | null = null
): { servingQuantity: number; quantityG: number } | null {
  const servingQuantity = Number(input);
  if (!Number.isFinite(servingQuantity) || servingQuantity <= 0) return null;
  const quantityG =
    gramsPerUnit != null
      ? servingQuantity * gramsPerUnit
      : servingQuantityToGrams({
          foodName: food.name,
          quantity: servingQuantity,
          unit,
          servingSizeG: food.servingSizeG,
          servingUnit: food.servingUnit,
          servingWeightsG: food.servingWeightsG,
        });
  return Number.isFinite(quantityG) && quantityG > 0 ? { servingQuantity, quantityG } : null;
}
