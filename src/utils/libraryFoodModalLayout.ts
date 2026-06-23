const SEARCH_RESULT_SHEET_STYLE = { height: '100%', maxHeight: '100%' } as const;
const DETAIL_SHEET_STYLE = { maxHeight: '96%' } as const;

export function libraryFoodModalSheetStyle(hasSelectedFood: boolean) {
  return hasSelectedFood ? DETAIL_SHEET_STYLE : SEARCH_RESULT_SHEET_STYLE;
}
