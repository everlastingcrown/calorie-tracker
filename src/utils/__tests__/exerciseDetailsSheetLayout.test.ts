import {
  EXERCISE_DETAILS_SHEET_MAX_HEIGHT,
  getExerciseDetailsBreakdownMaxHeight,
} from '../exerciseDetailsSheetLayout';

describe('exerciseDetailsSheetLayout', () => {
  it('caps the details sheet so the action button stays reachable', () => {
    expect(EXERCISE_DETAILS_SHEET_MAX_HEIGHT).toBe('85%');
  });

  it('bounds the scrollable breakdown area on short screens', () => {
    expect(getExerciseDetailsBreakdownMaxHeight(520)).toBe(239);
    expect(getExerciseDetailsBreakdownMaxHeight(320)).toBe(180);
  });
});
