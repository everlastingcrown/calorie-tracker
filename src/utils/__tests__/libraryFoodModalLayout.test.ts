import { libraryFoodModalSheetStyle } from '../libraryFoodModalLayout';

describe('libraryFoodModalSheetStyle', () => {
  it('gives search results a fixed sheet height so the result scroller can render', () => {
    expect(libraryFoodModalSheetStyle(false)).toEqual({
      height: '100%',
      maxHeight: '100%',
    });
  });

  it('lets selected food detail sheets size to their content', () => {
    expect(libraryFoodModalSheetStyle(true)).toEqual({
      maxHeight: '96%',
    });
  });
});
