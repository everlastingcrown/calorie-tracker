export function scaleMealTemplateItems<T extends { quantityG: number }>(
  items: T[],
  servings: number
): T[] {
  return items.map((item) => ({
    ...item,
    quantityG: item.quantityG * servings,
  }));
}
