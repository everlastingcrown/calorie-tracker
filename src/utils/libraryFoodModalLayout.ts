const SEARCH_RESULT_SHEET_STYLE = { height: '100%', maxHeight: '100%' } as const;
const DETAIL_SHEET_STYLE = { maxHeight: '96%' } as const;
const FILTER_STRIP_STYLE = { maxHeight: 34 } as const;
const FILTER_STRIP_CONTENT_STYLE = {
  alignItems: 'center',
  flexDirection: 'row',
  paddingRight: 4,
} as const;
const ACTIVE_FILTER_STRIP_STYLE = { maxHeight: 38 } as const;
const ACTIVE_FILTER_STRIP_CONTENT_STYLE = {
  alignItems: 'center',
  flexDirection: 'row',
  paddingRight: 4,
} as const;

export function libraryFoodModalSheetStyle(hasSelectedFood: boolean) {
  return hasSelectedFood ? DETAIL_SHEET_STYLE : SEARCH_RESULT_SHEET_STYLE;
}

export function libraryFoodFilterStripStyle() {
  return FILTER_STRIP_STYLE;
}

export function libraryFoodFilterStripContentStyle() {
  return FILTER_STRIP_CONTENT_STYLE;
}

export function libraryFoodActiveFilterStripStyle() {
  return ACTIVE_FILTER_STRIP_STYLE;
}

export function libraryFoodActiveFilterStripContentStyle() {
  return ACTIVE_FILTER_STRIP_CONTENT_STYLE;
}

export function libraryFoodFilterToggleLabel(activeFilterCount: number) {
  return `Options${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}`;
}
