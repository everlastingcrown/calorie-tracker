import { submittedFoodSearchQuery } from '../foodSearchSubmit';

describe('submittedFoodSearchQuery', () => {
  it('returns a trimmed query for online food search submissions', () => {
    expect(submittedFoodSearchQuery('  apple slices  ')).toBe('apple slices');
  });

  it('returns null when the user submits an empty query', () => {
    expect(submittedFoodSearchQuery('   ')).toBeNull();
  });
});
