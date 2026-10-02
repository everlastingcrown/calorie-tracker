export type FoodSource =
  | 'user'
  | 'openfoodfacts'
  | 'usda'
  | 'ausnut'
  | 'afcd'
  | 'branded_database'
  | 'quick_add';
export type FoodQuality = 'high' | 'medium' | 'low';
export type ServingUnit =
  | 'g'
  | 'serving'
  | 'cup'
  | 'tbsp'
  | 'tsp'
  | 'fl_oz'
  | 'small'
  | 'medium'
  | 'large';

export interface FoodServingSize {
  grams: number;
  quantity: number;
  unit: string | null;
  description: string;
  source?: string;
  quality?: 'high' | 'medium' | 'low';
  confidence?: number;
}

export interface Food {
  id: string;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  quality?: FoodQuality | null;
  servingSizeG: number | null;
  servingQuantity?: number | null;
  servingUnit?: ServingUnit;
  servingDescription?: string | null;
  servingWeightsG?: Partial<Record<ServingUnit, number>> | null;
  servingSizes?: FoodServingSize[] | null;
  barcode: string | null;
  barcodes?: string[] | null;
  source: FoodSource;
  countryCode?: string | null;
  brandName?: string | null;
  imageUrl?: string | null;
  license?: string | null;
  sourceUpdatedAt?: string | null; // ISO 8601
  createdAt: string; // ISO 8601
  mergedSourceFoods?: Food[];
}

export interface DiaryEntry {
  id: string;
  foodId: string;
  date: string; // YYYY-MM-DD
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  quantityG: number;
  servingQuantity?: number | null;
  servingUnit?: ServingUnit | null;
  createdAt: string; // ISO 8601
}

export type BurnEntrySourceType = 'manual' | 'synced_active_calories' | 'synced_total_calories';

export interface HealthSyncDetail {
  recordType: string;
  startTime?: string | null;
  endTime?: string | null;
  calories?: number | null;
  source?: string | null;
  modifiedAt?: string | null;
  usedInImport?: boolean;
}

export interface BurnEntry {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  caloriesBurned: number;
  createdAt: string; // ISO 8601
  sourceType?: BurnEntrySourceType;
  syncedAt?: string | null; // ISO 8601
  sourceName?: string | null;
  syncDetails?: HealthSyncDetail[];
}

export interface DeletedHealthBurnEntry {
  id: string;
  deletedAt: string; // ISO 8601
}

export interface DateBounds {
  startDate: string;
  endDate: string;
}

export interface DailyNutritionTotal {
  date: string; // YYYY-MM-DD
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Derived source totals; never persisted in portable backups. */
export interface ExerciseAdjustmentTotals {
  manual: number;
  positiveHealth: number;
  negativeHealth: number;
}

export interface DailyBurnTotal {
  date: string; // YYYY-MM-DD
  caloriesBurned: number;
  exerciseAdjustments?: ExerciseAdjustmentTotals;
  hasSyncedTotalCalories?: boolean;
}

export type MacroTargetMode = 'grams' | 'percentage';
export type MacroApproach = 'grams' | 'percentage' | 'bodyweight' | 'none';

export type MacroProfile =
  | 'standard'
  | 'high_carb'
  | 'high_protein'
  | 'low_carb'
  | 'low_fat'
  | 'keto'
  | 'custom'
  | 'none';

export interface Target {
  id: string;
  calories: number;
  /** Calories supplied by the calculator or macro editor before activity and goal adjustments. */
  baseCalories?: number | null;
  activityLevel?: 'none' | 'light' | 'moderate' | 'active' | 'very_active';
  weightGoal?: 'maintain' | 'lose' | 'gain';
  weeklyRateKg?: number | null;
  /** Estimated maintenance calories before any weight-goal adjustment. */
  maintenanceCalories?: number | null;
  /** Signed weight-goal effect included in calories; zero for maintenance/manual targets. */
  goalAdjustmentCalories?: number;
  macroTargetMode?: MacroTargetMode;
  macroApproach?: MacroApproach;
  macroEditorState?: {
    locks: { protein: boolean; carbs: boolean; fat: boolean };
    lockedInputs: { protein: string; carbs: string; fat: string };
    chosenGrams: { protein: string; carbs: string; fat: string };
  } | null;
  bodyWeightKg?: number | null;
  proteinGPerKg?: number | null;
  carbsGPerKg?: number | null;
  fatGPerKg?: number | null;

  macroProfile?: MacroProfile;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  proteinPercent?: number | null;
  carbsPercent?: number | null;
  fatPercent?: number | null;
  effectiveFrom: string; // YYYY-MM-DD
}

export interface HealthReading {
  type: 'active_calories' | 'resting_calories' | 'total_calories' | 'steps';
  /** Calorie readings are signed diary offsets; step readings remain unsigned counts. */
  value: number;
  date: string; // YYYY-MM-DD
  source: string;
  endAt?: string | null; // ISO 8601
  sourceSyncedAt?: string | null; // ISO 8601
  syncDetails?: HealthSyncDetail[];
}

export interface MealCombo {
  id: string;
  name: string;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

export interface MealComboItem {
  id: string;
  comboId: string;
  foodId: string;
  quantityG: number;
  servingQuantity?: number | null;
  servingUnit?: ServingUnit | null;
  sortOrder: number;
}

export interface UserProfile {
  id: string;
  preferredUnits: 'metric' | 'imperial';
  dietaryPreferences: string[];
  bodyWeightKg?: number | null;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

export interface FoodSuggestion {
  foodId: string;
  coCount: number;
  avgQuantityG: number;
}

export interface InstalledFoodDatabase {
  id: string;
  countryCode: string;
  countryName: string;
  version: string;
  foodCount: number;
  source: string;
  license: string | null;
  sha256: string;
  sizeBytes: number | null;
  installedAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}
