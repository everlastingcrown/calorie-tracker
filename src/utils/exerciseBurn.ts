export interface ExercisePreset {
  id: string;
  name: string;
  caloriesPerHour: number;
}

export const EXERCISE_PRESETS: ExercisePreset[] = [
  { id: 'walk', name: 'Walking', caloriesPerHour: 210 },
  { id: 'run', name: 'Running', caloriesPerHour: 590 },
  { id: 'cycle', name: 'Cycling', caloriesPerHour: 480 },
  { id: 'strength', name: 'Strength training', caloriesPerHour: 360 },
  { id: 'swim', name: 'Swimming', caloriesPerHour: 510 },
  { id: 'yoga', name: 'Yoga', caloriesPerHour: 180 },
];

export function estimateExerciseCalories(caloriesPerHour: number, durationMinutes: number): number {
  if (!Number.isFinite(caloriesPerHour) || !Number.isFinite(durationMinutes)) return 0;
  if (caloriesPerHour <= 0 || durationMinutes <= 0) return 0;
  return Math.round((caloriesPerHour * durationMinutes) / 60);
}
