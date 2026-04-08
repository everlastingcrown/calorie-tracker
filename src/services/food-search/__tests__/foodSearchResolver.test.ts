import { foodSearchService } from '../index';

describe('FoodSearchService', () => {
  it('exports a non-null food search service', () => {
    expect(foodSearchService).not.toBeNull();
  });

  it('exposes a search method', () => {
    expect(typeof foodSearchService.search).toBe('function');
  });

  it('exposes a findByBarcode method', () => {
    expect(typeof foodSearchService.findByBarcode).toBe('function');
  });
});
