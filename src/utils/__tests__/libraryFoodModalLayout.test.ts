import {
  libraryFoodActiveFilterStripContentStyle,
  libraryFoodActiveFilterStripStyle,
  libraryFoodFilterStripContentStyle,
  libraryFoodFilterStripStyle,
  libraryFoodFilterToggleLabel,
  libraryFoodModalSheetStyle,
} from '../libraryFoodModalLayout';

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

  it('keeps the filter label row compact and horizontal', () => {
    expect(libraryFoodFilterStripStyle()).toEqual({
      maxHeight: 34,
    });
    expect(libraryFoodFilterStripContentStyle()).toEqual({
      alignItems: 'center',
      flexDirection: 'row',
      paddingRight: 4,
    });
  });

  it('keeps active filter labels compact and horizontal', () => {
    expect(libraryFoodActiveFilterStripStyle()).toEqual({
      maxHeight: 38,
    });
    expect(libraryFoodActiveFilterStripContentStyle()).toEqual({
      alignItems: 'center',
      flexDirection: 'row',
      paddingRight: 4,
    });
  });

  it('adds the active option count to the collapsed filter toggle label', () => {
    expect(libraryFoodFilterToggleLabel(0)).toBe('Options');
    expect(libraryFoodFilterToggleLabel(2)).toBe('Options (2)');
  });
});
