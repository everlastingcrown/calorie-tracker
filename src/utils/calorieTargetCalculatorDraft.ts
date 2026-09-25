import type {
  TargetCalculatorActivity,
  TargetCalculatorGoal,
  TargetCalculatorSex,
} from '@/utils/calorieTargets';

export interface CalculatorMeasurementDraft {
  weight: string;
  heightCm: string;
  heightFt: string;
  heightIn: string;
  weeklyRate: string;
}

export interface CalorieTargetCalculatorDraft {
  metric: CalculatorMeasurementDraft;
  imperial: CalculatorMeasurementDraft;
  age: string;
  sex: TargetCalculatorSex;
  activity: TargetCalculatorActivity;
  goal: TargetCalculatorGoal;
}

const MAX_INPUT_LENGTH = 32;

export function createEmptyCalorieTargetCalculatorDraft(): CalorieTargetCalculatorDraft {
  const measurements = (weeklyRate: string): CalculatorMeasurementDraft => ({
    weight: '',
    heightCm: '',
    heightFt: '',
    heightIn: '',
    weeklyRate,
  });

  return {
    metric: measurements('0.25'),
    imperial: measurements('0.5'),
    age: '',
    sex: 'female',
    activity: 'none',
    goal: 'maintain',
  };
}

function isInput(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_INPUT_LENGTH;
}

function normalizeMeasurements(value: unknown): CalculatorMeasurementDraft | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    !isInput(raw.weight) ||
    !isInput(raw.heightCm) ||
    !isInput(raw.heightFt) ||
    !isInput(raw.heightIn) ||
    !isInput(raw.weeklyRate)
  ) {
    return null;
  }
  return {
    weight: raw.weight,
    heightCm: raw.heightCm,
    heightFt: raw.heightFt,
    heightIn: raw.heightIn,
    weeklyRate: raw.weeklyRate,
  };
}

export function normalizeCalorieTargetCalculatorDraft(
  value: unknown
): CalorieTargetCalculatorDraft | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const metric = normalizeMeasurements(raw.metric);
  const imperial = normalizeMeasurements(raw.imperial);
  if (
    !metric ||
    !imperial ||
    !isInput(raw.age) ||
    (raw.sex !== 'male' && raw.sex !== 'female') ||
    !['none', 'sedentary', 'light', 'moderate', 'active', 'very_active'].includes(
      raw.activity as string
    ) ||
    !['maintain', 'lose', 'gain'].includes(raw.goal as string)
  ) {
    return null;
  }

  return {
    metric,
    imperial,
    age: raw.age,
    sex: raw.sex,
    activity: raw.activity === 'sedentary' ? 'light' : (raw.activity as TargetCalculatorActivity),
    goal: raw.goal as TargetCalculatorGoal,
  };
}

export function serializeCalorieTargetCalculatorDraft(draft: CalorieTargetCalculatorDraft): string {
  return JSON.stringify(draft);
}
