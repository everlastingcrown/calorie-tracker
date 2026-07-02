import { FOOD_SEARCH_EMPTY_MESSAGE, FOOD_SEARCH_EMPTY_TITLE } from '../foodSearchMessages';

describe('foodSearchMessages', () => {
  it('keeps the no-results food search empty state helpful', () => {
    expect(FOOD_SEARCH_EMPTY_TITLE).toBe('No foods found');
    expect(FOOD_SEARCH_EMPTY_MESSAGE).toBe('Try a different search term.');
  });
});
