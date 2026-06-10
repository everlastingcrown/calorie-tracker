import { formatLibraryMealActionLabel } from '../mealActionLabels';

describe('meal action labels', () => {
  it('describes the target meal for food library actions', () => {
    expect(formatLibraryMealActionLabel('Lunch')).toBe('Add food from library to Lunch');
  });
});
