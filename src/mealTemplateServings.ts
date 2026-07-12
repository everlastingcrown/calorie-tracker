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
  const quantities = items.map((item) => parseFloat(item.quantityStr));
  return (
    quantities.length > 0 &&
    quantities.every((quantity) => !isNaN(quantity) && quantity >= 0) &&
    quantities.some((quantity) => quantity > 0)
  );
}
