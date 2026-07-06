export function scaleMealTemplateItems<T extends { quantityG: number }>(
  items: T[],
  servings: number
): T[] {
  return items.map((item) => ({
    ...item,
    quantityG: item.quantityG * servings,
  }));
}

export function isValidMealTemplateServingCount(value: string): boolean {
  const servings = parseFloat(value);
  return !isNaN(servings) && servings > 0;
}

export function hasValidMealTemplateItemQuantities<T extends { quantityStr: string }>(
  items: T[]
): boolean {
  return (
    items.length > 0 && items.every((item) => isValidMealTemplateServingCount(item.quantityStr))
  );
}
