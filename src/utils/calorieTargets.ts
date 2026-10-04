/** Compares the entered target with the formatted value the apply action would write. */
export function canApplyCalculatedCalories(
  enteredCalories: string,
  calculatedCalories: string | null
): boolean {
  if (calculatedCalories == null) return false;
  const calculated = Number(calculatedCalories);
  if (!calculatedCalories.trim() || !Number.isFinite(calculated) || calculated <= 0) return false;
  return !enteredCalories.trim() || Number(enteredCalories) !== calculated;
}

export type CalorieTargetStatus = 'on_track' | 'approaching' | 'over';

export interface CalorieTargetProgress {
  status: CalorieTargetStatus;
  consumed: number;
  target: number;
  remaining: number;
  ratio: number;
  percent: number;
}

export interface ExerciseAdjustedCalorieTargetProgress {
  status: CalorieTargetStatus;
  consumed: number;
  target: number;
  exerciseAdjustment: number;
  adjustedBudget: number;
  remaining: number;
  over: number;
  ratio: number;
  percent: number;
}

export interface CalorieTargetBarSegments {
  withinTarget: number;
  underTarget: number;
  overTarget: number;
}

/**
 * Returns proportional bar segments that keep both the target and any excess visible.
 * Under target, the budget is the full scale. Over target, intake is the full scale so
 * the excess is shown instead of being clipped at 100%.
 */
export function getCalorieTargetBarSegments(
  consumedCalories: number,
  effectiveTargetCalories: number
): CalorieTargetBarSegments {
  const consumed = Math.max(0, Math.round(consumedCalories));
  const target = Math.max(1, Math.round(effectiveTargetCalories));

  if (consumed <= target) {
    return {
      withinTarget: consumed / target,
      underTarget: (target - consumed) / target,
      overTarget: 0,
    };
  }

  return {
    withinTarget: target / consumed,
    underTarget: 0,
    overTarget: (consumed - target) / consumed,
  };
}

export function getCalorieTargetProgress(
  consumedCalories: number,
  targetCalories: number
): CalorieTargetProgress {
  const consumed = Math.max(0, Math.round(consumedCalories));
  const target = Math.max(1, Math.round(targetCalories));
  const ratio = consumed / target;
  const remaining = target - consumed;

  let status: CalorieTargetStatus = 'on_track';
  if (ratio > 1) {
    status = 'over';
  } else if (ratio >= 0.8) {
    status = 'approaching';
  }

  return {
    status,
    consumed,
    target,
    remaining,
    ratio,
    percent: Math.round(ratio * 100),
  };
}

export function getExerciseAdjustedCalorieTargetProgress(
  consumedCalories: number,
  targetCalories: number,
  exerciseCalories: number,
  reduceTargetForNegativeExercise = true,
  increaseTargetForPositiveExercise = true,
  hasSyncedTotalCalories = false
): ExerciseAdjustedCalorieTargetProgress {
  const consumed = Math.max(0, Math.round(consumedCalories));
  const target = Math.max(1, Math.round(targetCalories));
  const roundedExercise = Math.round(exerciseCalories);
  const requestedAdjustment =
    (roundedExercise < 0 && !reduceTargetForNegativeExercise) ||
    (roundedExercise > 0 && !increaseTargetForPositiveExercise)
      ? 0
      : roundedExercise;
  const boundedAdjustment = hasSyncedTotalCalories
    ? requestedAdjustment
    : Math.max(-CALORIE_TARGET_GUARDRAILS.maximumDailyDeficit, requestedAdjustment);
  const minimumBudget = hasSyncedTotalCalories
    ? 0
    : Math.min(target, CALORIE_TARGET_GUARDRAILS.minimumTargetCalories);
  const adjustedBudget = Math.max(minimumBudget, target + boundedAdjustment);
  const exerciseAdjustment = adjustedBudget - target;
  const ratio = consumed / Math.max(1, adjustedBudget);
  const remaining = Math.max(0, adjustedBudget - consumed);
  const over = Math.max(0, consumed - adjustedBudget);

  let status: CalorieTargetStatus = 'on_track';
  if (ratio > 1) {
    status = 'over';
  } else if (ratio >= 0.8) {
    status = 'approaching';
  }

  return {
    status,
    consumed,
    target,
    exerciseAdjustment,
    adjustedBudget,
    remaining,
    over,
    ratio,
    percent: Math.round(ratio * 100),
  };
}

export function getWeeklyAverageCalories(dailyTotals: number[]): number {
  if (dailyTotals.length === 0) return 0;
  const total = dailyTotals.reduce((sum, calories) => sum + calories, 0);
  return Math.round(total / dailyTotals.length);
}

export interface DiaryWeekCalorieDay {
  date: string;
  consumedCalories: number;
  hasFoodEntries: boolean;
  baseTargetCalories: number | null;
  exerciseCalories: number;
  hasSyncedTotalCalories?: boolean;
}

export interface DiaryWeekCalorieSummary {
  days: Array<DiaryWeekCalorieDay & { actualTargetCalories: number | null }>;
  averageCalories: number | null;
  averageTargetDelta: number | null;
}

/** Exercise calories have already been filtered per source by getBurnTargetAdjustment. */
export function summarizeDiaryWeek(days: DiaryWeekCalorieDay[]): DiaryWeekCalorieSummary {
  const summarizedDays = days.map((day) => ({
    ...day,
    actualTargetCalories:
      day.baseTargetCalories === null
        ? null
        : getExerciseAdjustedCalorieTargetProgress(
            0,
            day.baseTargetCalories,
            day.exerciseCalories,
            true,
            true,
            day.hasSyncedTotalCalories
          ).adjustedBudget,
  }));
  const loggedDays = summarizedDays.filter((day) => day.hasFoodEntries);

  if (loggedDays.length === 0) {
    return { days: summarizedDays, averageCalories: null, averageTargetDelta: null };
  }

  const averageCalories = Math.round(
    loggedDays.reduce((sum, day) => sum + day.consumedCalories, 0) / loggedDays.length
  );
  const loggedDaysWithTargets = loggedDays.filter(
    (day): day is typeof day & { actualTargetCalories: number } => day.actualTargetCalories !== null
  );
  const averageTargetDelta =
    loggedDaysWithTargets.length === loggedDays.length
      ? Math.round(
          loggedDaysWithTargets.reduce(
            (sum, day) => sum + day.consumedCalories - day.actualTargetCalories,
            0
          ) / loggedDaysWithTargets.length
        )
      : null;

  return { days: summarizedDays, averageCalories, averageTargetDelta };
}

export type TargetCalculatorSex = 'male' | 'female';
export type TargetCalculatorActivity = 'none' | 'light' | 'moderate' | 'active' | 'very_active';
export type TargetCalculatorGoal = 'lose' | 'maintain' | 'gain';

export interface TargetCalculatorInput {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: TargetCalculatorSex;
  activity: TargetCalculatorActivity;
  targetWeightKg: number;
  rateKgPerWeek: number;
}

export interface TargetCalculatorResult {
  bmr: number;
  tdee: number;
  dailyAdjustment: number;
  targetCalories: number;
  direction: TargetCalculatorGoal;
}

export interface GoalTargetCalculatorInput {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: TargetCalculatorSex;
  activity: TargetCalculatorActivity;
  goal: TargetCalculatorGoal;
  rateKgPerWeek?: number;
}

export const CALORIE_TARGET_GUARDRAILS = {
  minimumAge: 18,
  derivationSampleMinimumAge: 19,
  maximumAge: 78,
  minimumWeightKg: 30,
  maximumWeightKg: 300,
  minimumHeightCm: 91.44,
  maximumHeightCm: 274.32,
  minimumBmiForWeightLoss: 18.5,
  maximumDailyDeficit: 1000,
  maximumDailySurplus: 500,
  maximumLossRateKgPerWeek: (1000 * 7) / 7700,
  maximumGainRateKgPerWeek: (500 * 7) / 7700,
  minimumTargetCalories: 1000,
  maximumTargetCalories: 10000,
} as const;

export function isCalorieTargetInRange(calories: number): boolean {
  return (
    Number.isFinite(calories) &&
    calories >= CALORIE_TARGET_GUARDRAILS.minimumTargetCalories &&
    calories <= CALORIE_TARGET_GUARDRAILS.maximumTargetCalories
  );
}

export type TargetCalculatorError =
  | 'invalid_input'
  | 'age_out_of_range'
  | 'anthropometric_out_of_range'
  | 'rate_out_of_range'
  | 'weight_loss_below_healthy_bmi'
  | 'calculation_out_of_range'
  | 'target_below_minimum'
  | 'target_above_maximum';

export type SafeTargetCalculatorResult =
  | { result: TargetCalculatorResult; error: null }
  | { result: null; error: TargetCalculatorError; rejectedCalories?: number };

export const ACTIVITY_MULTIPLIERS: Record<TargetCalculatorActivity, number> = {
  none: 1,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/**
 * Returns static weekly change ceilings derived from the reviewed daily calorie bounds.
 * The limit deliberately does not scale with body weight, so outlier inputs cannot
 * compound into an unsafe adjustment.
 */
export function getMaximumWeightChangeRateKgPerWeek(
  goal: Exclude<TargetCalculatorGoal, 'maintain'>
): number {
  return goal === 'lose'
    ? CALORIE_TARGET_GUARDRAILS.maximumLossRateKgPerWeek
    : CALORIE_TARGET_GUARDRAILS.maximumGainRateKgPerWeek;
}

export function clampTargetCalculatorWeightKg(weightKg: number): number {
  return Math.min(
    CALORIE_TARGET_GUARDRAILS.maximumWeightKg,
    Math.max(CALORIE_TARGET_GUARDRAILS.minimumWeightKg, weightKg)
  );
}

export function poundsToKg(pounds: number): number {
  return pounds / 2.2046226218;
}

export function inchesToCm(inches: number): number {
  return inches * 2.54;
}

export type BodyMeasurementSystem = 'metric' | 'imperial';

function kgToDisplayPounds(kilograms: number): number {
  return Number((kilograms * 2.2046226218).toFixed(2));
}

function cmToFeetAndInches(centimeters: number): string {
  const totalInches = Math.round(centimeters / 2.54);
  return `${Math.floor(totalInches / 12)} ft ${totalInches % 12} in`;
}

function formatRate(value: number): string {
  return Number(value.toFixed(2)).toString();
}

export function calorieTargetMeasurementCopy(
  measurementSystem: BodyMeasurementSystem,
  goal: Exclude<TargetCalculatorGoal, 'maintain'>
): {
  anthropometricRange: string;
  gradualRateLimit: string;
  adjustmentEstimate: string;
} {
  const maximumRateKg = getMaximumWeightChangeRateKgPerWeek(goal);

  if (measurementSystem === 'imperial') {
    return {
      anthropometricRange: `a weight from ${kgToDisplayPounds(CALORIE_TARGET_GUARDRAILS.minimumWeightKg)} to ${kgToDisplayPounds(CALORIE_TARGET_GUARDRAILS.maximumWeightKg)} lb and a height from ${cmToFeetAndInches(CALORIE_TARGET_GUARDRAILS.minimumHeightCm)} to ${cmToFeetAndInches(CALORIE_TARGET_GUARDRAILS.maximumHeightCm)}`,
      gradualRateLimit: `${formatRate(maximumRateKg * 2.2046226218)} lb`,
      adjustmentEstimate: '3,500 kcal/lb',
    };
  }

  return {
    anthropometricRange: `a weight from ${CALORIE_TARGET_GUARDRAILS.minimumWeightKg} to ${CALORIE_TARGET_GUARDRAILS.maximumWeightKg} kg and a height from ${CALORIE_TARGET_GUARDRAILS.minimumHeightCm} to ${CALORIE_TARGET_GUARDRAILS.maximumHeightCm} cm`,
    gradualRateLimit: `${formatRate(maximumRateKg)} kg`,
    adjustmentEstimate: '7,700 kcal/kg',
  };
}

export function calculateBmr({
  weightKg,
  heightCm,
  age,
  sex,
}: Pick<TargetCalculatorInput, 'weightKg' | 'heightCm' | 'age' | 'sex'>): number {
  const sexAdjustment = sex === 'male' ? 5 : -161;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + sexAdjustment;
}

export function calculateTargetCalories(input: TargetCalculatorInput): TargetCalculatorResult {
  const bmr = calculateBmr(input);
  const tdee = bmr * ACTIVITY_MULTIPLIERS[input.activity];
  const direction =
    input.targetWeightKg < input.weightKg
      ? 'lose'
      : input.targetWeightKg > input.weightKg
        ? 'gain'
        : 'maintain';
  const requestedDailyAdjustment = (input.rateKgPerWeek * 7700) / 7;
  const dailyRateAdjustment =
    direction === 'lose'
      ? Math.min(requestedDailyAdjustment, CALORIE_TARGET_GUARDRAILS.maximumDailyDeficit)
      : Math.min(requestedDailyAdjustment, CALORIE_TARGET_GUARDRAILS.maximumDailySurplus);
  const dailyAdjustment =
    direction === 'maintain'
      ? 0
      : direction === 'lose'
        ? -dailyRateAdjustment
        : dailyRateAdjustment;
  const targetCalories = tdee + dailyAdjustment;

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    dailyAdjustment: Math.round(dailyAdjustment),
    targetCalories: Math.round(targetCalories),
    direction,
  };
}

/** Converts an explicit weight goal into the target calculator's direction-based input. */
export function calculateGoalTargetCalories(
  input: GoalTargetCalculatorInput
): TargetCalculatorResult {
  const { goal, rateKgPerWeek, ...calculatorInput } = input;
  const targetWeightKg =
    goal === 'lose' ? input.weightKg - 1 : goal === 'gain' ? input.weightKg + 1 : input.weightKg;

  return calculateTargetCalories({
    ...calculatorInput,
    targetWeightKg,
    rateKgPerWeek: rateKgPerWeek ?? 0.5,
  });
}

/**
 * Applies the product's adult-only, gradual-change, and minimum-intake guardrails.
 * Unsafe calculations return an error instead of a calorie target that the UI could apply.
 */
export function calculateSafeGoalTargetCalories(
  input: GoalTargetCalculatorInput
): SafeTargetCalculatorResult {
  const rateIsValidWhenPresent =
    input.rateKgPerWeek === undefined ||
    (Number.isFinite(input.rateKgPerWeek) && input.rateKgPerWeek >= 0);
  const inputKindsAreValid =
    (input.sex === 'male' || input.sex === 'female') &&
    Object.prototype.hasOwnProperty.call(ACTIVITY_MULTIPLIERS, input.activity) &&
    (input.goal === 'maintain' || input.goal === 'lose' || input.goal === 'gain');
  const values = [input.weightKg, input.heightCm, input.age];
  if (
    values.some((value) => !Number.isFinite(value) || value <= 0) ||
    !rateIsValidWhenPresent ||
    !inputKindsAreValid ||
    !Number.isInteger(input.age)
  ) {
    return { result: null, error: 'invalid_input' };
  }

  if (
    input.age < CALORIE_TARGET_GUARDRAILS.minimumAge ||
    input.age > CALORIE_TARGET_GUARDRAILS.maximumAge
  ) {
    return { result: null, error: 'age_out_of_range' };
  }

  if (
    input.weightKg < CALORIE_TARGET_GUARDRAILS.minimumWeightKg ||
    input.weightKg > CALORIE_TARGET_GUARDRAILS.maximumWeightKg ||
    input.heightCm < CALORIE_TARGET_GUARDRAILS.minimumHeightCm ||
    input.heightCm > CALORIE_TARGET_GUARDRAILS.maximumHeightCm
  ) {
    return { result: null, error: 'anthropometric_out_of_range' };
  }

  if (input.goal !== 'maintain') {
    const maximumRate = getMaximumWeightChangeRateKgPerWeek(input.goal);
    if (
      input.rateKgPerWeek === undefined ||
      input.rateKgPerWeek <= 0 ||
      input.rateKgPerWeek > maximumRate
    ) {
      return { result: null, error: 'rate_out_of_range' };
    }
  }

  const heightM = input.heightCm / 100;
  const bmi = input.weightKg / (heightM * heightM);
  if (!Number.isFinite(bmi)) {
    return { result: null, error: 'calculation_out_of_range' };
  }
  if (input.goal === 'lose' && bmi < CALORIE_TARGET_GUARDRAILS.minimumBmiForWeightLoss) {
    return { result: null, error: 'weight_loss_below_healthy_bmi' };
  }

  const result = calculateGoalTargetCalories(input);
  if (
    !Number.isFinite(result.bmr) ||
    !Number.isFinite(result.tdee) ||
    !Number.isFinite(result.dailyAdjustment) ||
    !Number.isFinite(result.targetCalories)
  ) {
    return { result: null, error: 'calculation_out_of_range' };
  }
  if (
    result.bmr <= 0 ||
    result.tdee <= 0 ||
    result.targetCalories < CALORIE_TARGET_GUARDRAILS.minimumTargetCalories
  ) {
    return { result: null, error: 'target_below_minimum', rejectedCalories: result.targetCalories };
  }
  if (result.targetCalories > CALORIE_TARGET_GUARDRAILS.maximumTargetCalories) {
    return { result: null, error: 'target_above_maximum', rejectedCalories: result.targetCalories };
  }

  return { result, error: null };
}
