export const EXERCISE_DETAILS_SHEET_MAX_HEIGHT = '85%';

export function getExerciseDetailsBreakdownMaxHeight(windowHeight: number): number {
  return Math.max(180, Math.round(windowHeight * 0.46));
}
