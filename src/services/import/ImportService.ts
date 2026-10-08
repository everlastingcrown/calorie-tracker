import type { SQLiteDatabase } from 'expo-sqlite';
import { DatabaseOperationError } from '@/db/errors';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { TargetsRepository } from '@/db/repositories/TargetsRepository';
import { UserProfileRepository } from '@/db/repositories/UserProfileRepository';
import { MealComboRepository } from '@/db/repositories/MealComboRepository';
import { BurnRepository } from '@/db/repositories/BurnRepository';
import type {
  Food,
  DiaryEntry,
  BurnEntry,
  Target,
  UserProfile,
  MealCombo,
  MealComboItem,
  ServingUnit,
  DeletedHealthBurnEntry,
  FoodQuality,
  FoodServingSize,
  HealthSyncDetail,
  MacroApproach,
  MacroProfile,
} from '@/types';
import {
  CURRENT_BACKUP_VERSION,
  ExportService,
  nutritionSignature,
  type FoodReference,
  type FoodReferenceSourceType,
} from '@/services/export/ExportService';
import { isValidMealTypeTimeBucket } from '@/utils/mealTypeTimeBuckets';

export type ImportMode = 'overwrite' | 'merge';
export type FoodRestorePolicy = 'abort' | 'skip' | 'use_installed';
export type FoodReferenceReview = (sources: MissingFoodSource[]) => Promise<FoodRestorePolicy>;

export interface ImportResult {
  duplicateIdsSkipped?: number;
  foodsImported: number;
  diaryEntriesImported: number;
  burnEntriesImported: number;
  deletedHealthBurnEntriesImported: number;
  targetsImported: number;
  userProfileImported: number;
  mealCombosImported: number;
  mealComboItemsImported: number;
}

/** Merge errors escape the transaction; successful counts are never returned after rollback. */
export class MergeImportError extends Error {
  constructor(
    readonly entity: string,
    readonly entityId: string,
    readonly cause: unknown
  ) {
    const original = cause instanceof DatabaseOperationError ? cause.cause : cause;
    const reason = original instanceof Error ? original.message : String(original);
    super(
      `Could not merge ${entity} (${entityId}): ${reason}. No changes were saved. Fix the problem and import the same backup again.`
    );
    this.name = 'MergeImportError';
  }
}

export interface RawExport {
  version: number;
  exportedAt?: unknown;
  foods?: unknown;
  foodReferences?: unknown;
  diaryEntries?: unknown;
  burnEntries?: unknown;
  deletedHealthBurnEntries?: unknown;
  targets?: unknown;
  userProfile?: unknown;
  mealCombos?: unknown;
  mealComboItems?: unknown;
  appPreferences?: unknown;
}

export interface MissingFoodSource {
  databaseId: string;
  databaseName: string;
  sourceType: FoodReferenceSourceType;
  countryCode: string | null;
  missingFoodIds: string[];
  foodIssues?: { foodId: string; foodName: string; reason: string; missing: boolean }[];
}

export class MissingFoodSourcesError extends Error {
  constructor(readonly missingSources: MissingFoodSource[]) {
    const hasBundled = missingSources.some((source) => source.sourceType === 'bundled_seed');
    const hasBranded = missingSources.some((source) => source.sourceType === 'branded_database');
    const action =
      hasBundled && hasBranded
        ? 'Restore the offline food database and install the named branded databases'
        : hasBundled
          ? 'Restore the bundled offline food database'
          : 'Install the named branded food database';
    super(`${action} before restoring this backup. No local data was changed.`);
    this.name = 'MissingFoodSourcesError';
    if (missingSources.some((source) => source.foodIssues?.length)) {
      this.message =
        'Food references differ from this backup. Review the affected foods before restoring. No local data was changed.';
    }
  }
}

const SYNCED_PREFERENCE_KEYS = [
  'units',
  'measurementSystem',
  'theme',
  'datasetUpdateStrategy',
  'calorieSummaryMode',
  'countryCode',
  'collapsedDiarySections',
  'hiddenDiarySections',
  'inAppNotificationsEnabled',
  'showEatAgainSuggestions',
  'increaseTargetForPositiveExercise',
  'reduceTargetForNegativeExercise',
  'mealReminderEnabled',
  'mealReminderTime',
  'preferredHealthSource',
  'mealTypeTimeBuckets',
  'favoriteFoodIds',
  'hiddenRecentFoodIds',
] as const;
const REMINDER_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function isValidPortablePreference(
  key: (typeof SYNCED_PREFERENCE_KEYS)[number],
  value: unknown
): value is string | null {
  if (value === null) return true;
  if (typeof value !== 'string') return false;
  if (key === 'datasetUpdateStrategy')
    return value === 'auto' || value === 'notify' || value === 'manual';
  if (key === 'mealReminderEnabled') return value === 'true' || value === 'false';
  if (
    key === 'inAppNotificationsEnabled' ||
    key === 'showEatAgainSuggestions' ||
    key === 'increaseTargetForPositiveExercise' ||
    key === 'reduceTargetForNegativeExercise'
  ) {
    return value === 'true' || value === 'false';
  }
  if (key === 'calorieSummaryMode') return value === 'target' || value === 'remaining';
  if (key === 'hiddenDiarySections') {
    try {
      const sections: unknown = JSON.parse(value);
      const allowedSections = new Set([
        'saved_meals',
        'quick_add_foods',
        'breakfast',
        'lunch',
        'dinner',
        'snack',
        'exercise',
      ]);
      return (
        Array.isArray(sections) &&
        sections.every((section) => typeof section === 'string' && allowedSections.has(section))
      );
    } catch {
      return false;
    }
  }
  if (key === 'mealReminderTime') return REMINDER_TIME_PATTERN.test(value);
  if (key === 'preferredHealthSource') {
    return (
      value === 'google_fit' ||
      value === 'health_connect' ||
      value === 'garmin' ||
      (value.length <= 255 && /^[A-Za-z0-9]+(?:\.[A-Za-z0-9_-]+)+$/.test(value))
    );
  }
  if (key === 'mealTypeTimeBuckets') {
    try {
      const buckets: unknown = JSON.parse(value);
      return (
        Array.isArray(buckets) && buckets.length > 0 && buckets.every(isValidMealTypeTimeBucket)
      );
    } catch {
      return false;
    }
  }
  if (key === 'favoriteFoodIds' || key === 'hiddenRecentFoodIds') {
    try {
      const foodIds: unknown = JSON.parse(value);
      return (
        Array.isArray(foodIds) &&
        foodIds.every((foodId) => typeof foodId === 'string' && foodId.length > 0)
      );
    } catch {
      return false;
    }
  }
  return true;
}

function validateAppPreferences(value: unknown): Record<string, string | null> | null {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid app preferences');
  }
  const raw = value as Record<string, unknown>;
  return Object.fromEntries(
    SYNCED_PREFERENCE_KEYS.flatMap((key) => {
      const preference = raw[key];
      if (preference === undefined) return [];
      if (!isValidPortablePreference(key, preference)) {
        throw new Error(`Invalid app preference: ${key}`);
      }
      return [
        [
          key,
          key === 'preferredHealthSource' &&
          (preference === 'google_fit' ||
            preference === 'health_connect' ||
            preference === 'garmin')
            ? null
            : preference,
        ],
      ];
    })
  );
}

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isNonnegativeNumber(v: unknown): v is number {
  return isNumber(v) && v >= 0;
}

function isPositiveNumber(v: unknown): v is number {
  return isNumber(v) && v > 0;
}

function isNullOrString(v: unknown): v is string | null {
  return v === null || isString(v);
}

function isNullOrPositiveNumber(v: unknown): v is number | null {
  return v === null || isPositiveNumber(v);
}

function isNullOrNonnegativeNumber(v: unknown): v is number | null {
  return v === null || isNonnegativeNumber(v);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(isString);
}

const FOOD_SOURCES = [
  'user',
  'openfoodfacts',
  'usda',
  'ausnut',
  'afcd',
  'branded_database',
  'quick_add',
] as const;
const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const UNIT_TYPES = ['metric', 'imperial'] as const;
const FOOD_QUALITIES: FoodQuality[] = ['high', 'medium', 'low'];
const BURN_ENTRY_SOURCE_TYPES: NonNullable<BurnEntry['sourceType']>[] = [
  'manual',
  'synced_active_calories',
  'synced_total_calories',
];
const SERVING_UNITS: ServingUnit[] = [
  'g',
  'serving',
  'cup',
  'tbsp',
  'tsp',
  'fl_oz',
  'small',
  'medium',
  'large',
];
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;

function isIsoDate(value: unknown): value is string {
  if (!isString(value)) return false;
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day
  );
}

function isIsoTimestamp(value: unknown): value is string {
  if (!isString(value)) return false;
  const match = ISO_TIMESTAMP_PATTERN.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText] = match;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  return (
    isIsoDate(`${yearText}-${monthText}-${dayText}`) &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59 &&
    second >= 0 &&
    second <= 59 &&
    !Number.isNaN(Date.parse(value))
  );
}

function validateServingWeights(value: unknown): Food['servingWeightsG'] {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return null;
  const weights: Partial<Record<ServingUnit, number>> = {};
  for (const unit of SERVING_UNITS) {
    const weight = (value as Partial<Record<ServingUnit, unknown>>)[unit];
    if (isNumber(weight) && weight > 0) weights[unit] = weight;
  }
  return Object.keys(weights).length ? weights : null;
}

function validateServingSizes(value: unknown): Food['servingSizes'] {
  if (value == null) return null;
  if (!Array.isArray(value)) throw new Error('Invalid food serving sizes');
  return value.map((item): FoodServingSize => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new Error('Invalid food serving size');
    }
    const serving = item as Record<string, unknown>;
    if (
      !isPositiveNumber(serving.grams) ||
      !isPositiveNumber(serving.quantity) ||
      !isNullOrString(serving.unit) ||
      !isString(serving.description) ||
      (serving.source !== undefined && !isString(serving.source)) ||
      (serving.quality !== undefined && !FOOD_QUALITIES.includes(serving.quality as FoodQuality)) ||
      (serving.confidence !== undefined &&
        (!isNumber(serving.confidence) || serving.confidence < 0 || serving.confidence > 1))
    ) {
      throw new Error('Invalid food serving size');
    }
    return {
      grams: serving.grams,
      quantity: serving.quantity,
      unit: serving.unit,
      description: serving.description,
      ...(serving.source !== undefined ? { source: serving.source } : {}),
      ...(serving.quality !== undefined ? { quality: serving.quality as FoodQuality } : {}),
      ...(serving.confidence !== undefined ? { confidence: serving.confidence } : {}),
    };
  });
}

function validateFood(item: unknown): Food {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid food record');
  const f = item as Record<string, unknown>;
  if (
    !isString(f.id) ||
    !isString(f.name) ||
    !isNonnegativeNumber(f.caloriesPer100g) ||
    !isNullOrNonnegativeNumber(f.proteinPer100g) ||
    !isNullOrNonnegativeNumber(f.carbsPer100g) ||
    !isNullOrNonnegativeNumber(f.fatPer100g) ||
    !isNullOrPositiveNumber(f.servingSizeG) ||
    !isNullOrString(f.barcode) ||
    !FOOD_SOURCES.includes(f.source as Food['source']) ||
    !isIsoTimestamp(f.createdAt)
  ) {
    throw new Error(`Invalid food record: ${String(f.name ?? f.id ?? '?')}`);
  }
  if (
    f.source !== 'quick_add' &&
    (f.proteinPer100g === null || f.carbsPer100g === null || f.fatPer100g === null)
  ) {
    throw new Error(`Invalid food record: ${String(f.name ?? f.id ?? '?')}`);
  }
  if (f.servingQuantity != null && !isPositiveNumber(f.servingQuantity)) {
    throw new Error(`Invalid food record: ${String(f.name ?? f.id ?? '?')}`);
  }
  if (f.quality != null && !FOOD_QUALITIES.includes(f.quality as FoodQuality)) {
    throw new Error(`Invalid food record: ${String(f.name ?? f.id ?? '?')}`);
  }
  for (const field of ['countryCode', 'brandName', 'imageUrl', 'license'] as const) {
    if (f[field] !== undefined && !isNullOrString(f[field])) {
      throw new Error(`Invalid food record: ${String(f.name ?? f.id ?? '?')}`);
    }
  }
  if (
    f.sourceUpdatedAt !== undefined &&
    f.sourceUpdatedAt !== null &&
    !isIsoTimestamp(f.sourceUpdatedAt)
  ) {
    throw new Error(`Invalid food record: ${String(f.name ?? f.id ?? '?')}`);
  }
  const servingQuantity = f.servingQuantity ?? f.servingSizeG;
  return {
    id: f.id,
    name: f.name,
    caloriesPer100g: f.caloriesPer100g,
    proteinPer100g: f.proteinPer100g,
    carbsPer100g: f.carbsPer100g,
    fatPer100g: f.fatPer100g,
    quality: (f.quality as FoodQuality | null | undefined) ?? null,
    servingSizeG: f.servingSizeG,
    servingQuantity,
    servingUnit: SERVING_UNITS.includes(f.servingUnit as ServingUnit)
      ? (f.servingUnit as ServingUnit)
      : 'g',
    servingDescription: isNullOrString(f.servingDescription) ? f.servingDescription : null,
    servingWeightsG: validateServingWeights(f.servingWeightsG),
    servingSizes: validateServingSizes(f.servingSizes),
    barcode: f.barcode,
    source: f.source as Food['source'],
    countryCode: (f.countryCode as string | null | undefined) ?? null,
    brandName: (f.brandName as string | null | undefined) ?? null,
    imageUrl: (f.imageUrl as string | null | undefined) ?? null,
    license: (f.license as string | null | undefined) ?? null,
    sourceUpdatedAt: (f.sourceUpdatedAt as string | null | undefined) ?? null,
    createdAt: f.createdAt,
  };
}

function validateDiaryEntry(item: unknown): DiaryEntry {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid diary entry');
  const e = item as Record<string, unknown>;
  if (
    !isString(e.id) ||
    !isString(e.foodId) ||
    !isIsoDate(e.date) ||
    !MEAL_TYPES.includes(e.mealType as DiaryEntry['mealType']) ||
    !isPositiveNumber(e.quantityG) ||
    !isIsoTimestamp(e.createdAt)
  ) {
    throw new Error(`Invalid diary entry: ${String(e.id ?? '?')}`);
  }
  if (e.servingQuantity != null && !isPositiveNumber(e.servingQuantity)) {
    throw new Error(`Invalid diary entry: ${String(e.id ?? '?')}`);
  }
  return {
    id: e.id,
    foodId: e.foodId,
    date: e.date,
    mealType: e.mealType as DiaryEntry['mealType'],
    quantityG: e.quantityG,
    servingQuantity: e.servingQuantity ?? null,
    servingUnit: SERVING_UNITS.includes(e.servingUnit as ServingUnit)
      ? (e.servingUnit as ServingUnit)
      : null,
    createdAt: e.createdAt,
  };
}

function validateBurnEntry(item: unknown): BurnEntry {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid burn entry');
  const e = item as Record<string, unknown>;
  const sourceType = (e.sourceType as BurnEntry['sourceType']) ?? 'manual';
  const isHealthSnapshot =
    sourceType === 'synced_active_calories' || sourceType === 'synced_total_calories';
  const validDuration = isHealthSnapshot
    ? isNonnegativeNumber(e.durationMinutes)
    : isPositiveNumber(e.durationMinutes);
  const validCalories =
    sourceType?.startsWith('synced_') && isNumber(e.caloriesBurned)
      ? e.caloriesBurned !== 0
      : isPositiveNumber(e.caloriesBurned);
  if (
    !isString(e.id) ||
    !isString(e.name) ||
    !isIsoDate(e.date) ||
    !isNumber(e.durationMinutes) ||
    !validDuration ||
    !validCalories ||
    !isIsoTimestamp(e.createdAt)
  ) {
    throw new Error(`Invalid burn entry: ${String(e.id ?? e.name ?? '?')}`);
  }
  if (
    (e.sourceType !== undefined &&
      !BURN_ENTRY_SOURCE_TYPES.includes(e.sourceType as NonNullable<BurnEntry['sourceType']>)) ||
    (e.syncedAt !== undefined && e.syncedAt !== null && !isIsoTimestamp(e.syncedAt)) ||
    (e.sourceName !== undefined && !isNullOrString(e.sourceName))
  ) {
    throw new Error(`Invalid burn entry: ${String(e.id ?? e.name ?? '?')}`);
  }
  let syncDetails: HealthSyncDetail[] | undefined;
  if (e.syncDetails !== undefined) {
    if (!Array.isArray(e.syncDetails)) {
      throw new Error(`Invalid burn entry: ${String(e.id ?? e.name ?? '?')}`);
    }
    syncDetails = e.syncDetails.map((item) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        throw new Error(`Invalid burn entry: ${String(e.id ?? e.name ?? '?')}`);
      }
      const detail = item as Record<string, unknown>;
      if (
        !isString(detail.recordType) ||
        !['startTime', 'endTime', 'modifiedAt'].every(
          (key) => detail[key] === undefined || detail[key] === null || isIsoTimestamp(detail[key])
        ) ||
        (detail.source !== undefined && !isNullOrString(detail.source)) ||
        (detail.calories !== undefined && detail.calories !== null && !isNumber(detail.calories)) ||
        (detail.usedInImport !== undefined && typeof detail.usedInImport !== 'boolean')
      ) {
        throw new Error(`Invalid burn entry: ${String(e.id ?? e.name ?? '?')}`);
      }
      return {
        recordType: detail.recordType,
        ...(detail.startTime !== undefined ? { startTime: detail.startTime as string | null } : {}),
        ...(detail.endTime !== undefined ? { endTime: detail.endTime as string | null } : {}),
        ...(detail.calories !== undefined ? { calories: detail.calories as number | null } : {}),
        ...(detail.source !== undefined ? { source: detail.source as string | null } : {}),
        ...(detail.modifiedAt !== undefined
          ? { modifiedAt: detail.modifiedAt as string | null }
          : {}),
        ...(detail.usedInImport !== undefined
          ? { usedInImport: detail.usedInImport as boolean }
          : {}),
      };
    });
  }
  return {
    id: e.id,
    name: e.name,
    date: e.date,
    durationMinutes: e.durationMinutes,
    caloriesBurned: e.caloriesBurned as number,
    createdAt: e.createdAt,
    sourceType,
    syncedAt: (e.syncedAt as string | null | undefined) ?? null,
    sourceName: (e.sourceName as string | null | undefined) ?? null,
    ...(syncDetails !== undefined ? { syncDetails } : {}),
  };
}

function validateDeletedHealthBurnEntry(item: unknown): DeletedHealthBurnEntry {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    throw new Error('Invalid deleted health burn entry');
  }
  const tombstone = item as Record<string, unknown>;
  if (!isString(tombstone.id) || !isIsoTimestamp(tombstone.deletedAt)) {
    throw new Error(`Invalid deleted health burn entry: ${String(tombstone.id ?? '?')}`);
  }
  return { id: tombstone.id, deletedAt: tombstone.deletedAt };
}

const MACRO_PROFILES: MacroProfile[] = [
  'standard',
  'high_carb',
  'high_protein',
  'low_carb',
  'low_fat',
  'keto',
  'custom',
  'none',
];

function validateTarget(item: unknown): Target {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid target record');
  const t = item as Record<string, unknown>;
  const macroTargetMode = t.macroTargetMode === 'percentage' ? 'percentage' : 'grams';
  const macroApproach: MacroApproach =
    t.macroApproach === 'grams' ||
    t.macroApproach === 'percentage' ||
    t.macroApproach === 'bodyweight' ||
    t.macroApproach === 'none'
      ? t.macroApproach
      : 'percentage';
  const bodyWeightKg = t.bodyWeightKg ?? null;
  const editorState = t.macroEditorState ?? null;
  const validEditorState =
    editorState === null ||
    (typeof editorState === 'object' &&
      editorState !== null &&
      ['locks', 'lockedInputs', 'chosenGrams'].every((key) => {
        const group = (editorState as Record<string, unknown>)[key];
        return (
          typeof group === 'object' &&
          group !== null &&
          ['protein', 'carbs', 'fat'].every((field) =>
            key === 'locks'
              ? typeof (group as Record<string, unknown>)[field] === 'boolean'
              : typeof (group as Record<string, unknown>)[field] === 'string'
          )
        );
      }));
  const macroProfile = (t.macroProfile ?? 'standard') as MacroProfile;
  const proteinGPerKg = t.proteinGPerKg ?? null;
  const carbsGPerKg = t.carbsGPerKg ?? null;
  const fatGPerKg = t.fatGPerKg ?? null;
  const proteinPercent = t.proteinPercent ?? null;
  const carbsPercent = t.carbsPercent ?? null;
  const fatPercent = t.fatPercent ?? null;
  if (
    !isString(t.id) ||
    !isPositiveNumber(t.calories) ||
    (t.baseCalories !== undefined && !isNullOrPositiveNumber(t.baseCalories)) ||
    (t.activityLevel !== undefined &&
      !['none', 'light', 'moderate', 'active', 'very_active'].includes(
        t.activityLevel as string
      )) ||
    (t.weightGoal !== undefined &&
      !['maintain', 'lose', 'gain'].includes(t.weightGoal as string)) ||
    (t.weeklyRateKg !== undefined && !isNullOrPositiveNumber(t.weeklyRateKg)) ||
    (t.maintenanceCalories !== undefined && !isNullOrPositiveNumber(t.maintenanceCalories)) ||
    (t.goalAdjustmentCalories !== undefined &&
      (typeof t.goalAdjustmentCalories !== 'number' ||
        !Number.isFinite(t.goalAdjustmentCalories))) ||
    (t.macroTargetMode !== undefined &&
      t.macroTargetMode !== 'grams' &&
      t.macroTargetMode !== 'percentage') ||
    (t.macroApproach !== undefined &&
      t.macroApproach !== 'grams' &&
      t.macroApproach !== 'percentage' &&
      t.macroApproach !== 'bodyweight' &&
      t.macroApproach !== 'none') ||
    !validEditorState ||
    !isNullOrPositiveNumber(bodyWeightKg) ||
    !isNullOrPositiveNumber(proteinGPerKg) ||
    !isNullOrPositiveNumber(carbsGPerKg) ||
    !isNullOrPositiveNumber(fatGPerKg) ||
    !MACRO_PROFILES.includes(macroProfile) ||
    !isNullOrNonnegativeNumber(t.proteinG) ||
    !isNullOrNonnegativeNumber(t.carbsG) ||
    !isNullOrNonnegativeNumber(t.fatG) ||
    !isNullOrPositiveNumber(proteinPercent) ||
    !isNullOrPositiveNumber(carbsPercent) ||
    !isNullOrPositiveNumber(fatPercent) ||
    (macroTargetMode === 'percentage' &&
      ((proteinPercent as number | null) ?? 0) +
        ((carbsPercent as number | null) ?? 0) +
        ((fatPercent as number | null) ?? 0) !==
        100) ||
    (macroApproach === 'bodyweight' && macroProfile !== 'none' && bodyWeightKg === null) ||
    !isIsoDate(t.effectiveFrom)
  ) {
    throw new Error(`Invalid target: ${String(t.id ?? '?')}`);
  }
  return {
    id: t.id,
    calories: t.calories,
    baseCalories: (t.baseCalories as number | null | undefined) ?? null,
    activityLevel: (t.activityLevel as Target['activityLevel']) ?? 'none',
    weightGoal: (t.weightGoal as Target['weightGoal']) ?? 'maintain',
    weeklyRateKg: (t.weeklyRateKg as number | null | undefined) ?? null,
    macroTargetMode,
    macroApproach,
    macroEditorState: editorState as Target['macroEditorState'],
    bodyWeightKg: bodyWeightKg as number | null,
    proteinGPerKg: proteinGPerKg as number | null,
    carbsGPerKg: carbsGPerKg as number | null,
    fatGPerKg: fatGPerKg as number | null,
    macroProfile,
    proteinG: t.proteinG,
    carbsG: t.carbsG,
    fatG: t.fatG,
    proteinPercent: proteinPercent as number | null,
    carbsPercent: carbsPercent as number | null,
    fatPercent: fatPercent as number | null,
    maintenanceCalories: (t.maintenanceCalories as number | null | undefined) ?? null,
    goalAdjustmentCalories: (t.goalAdjustmentCalories as number | undefined) ?? 0,
    effectiveFrom: t.effectiveFrom,
  };
}

function validateUserProfile(item: unknown): UserProfile {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid user profile');
  const p = item as Record<string, unknown>;
  if (
    !isString(p.id) ||
    !UNIT_TYPES.includes(p.preferredUnits as UserProfile['preferredUnits']) ||
    !isStringArray(p.dietaryPreferences) ||
    (p.bodyWeightKg !== undefined && !isNullOrPositiveNumber(p.bodyWeightKg)) ||
    !isIsoTimestamp(p.createdAt) ||
    !isIsoTimestamp(p.updatedAt)
  ) {
    throw new Error('Invalid user profile record');
  }
  return {
    id: p.id,
    preferredUnits: p.preferredUnits as UserProfile['preferredUnits'],
    dietaryPreferences: p.dietaryPreferences,
    bodyWeightKg: (p.bodyWeightKg as number | null | undefined) ?? null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function validateMealCombo(item: unknown): MealCombo {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid meal combo');
  const c = item as Record<string, unknown>;
  if (
    !isString(c.id) ||
    !isString(c.name) ||
    !isIsoTimestamp(c.createdAt) ||
    !isIsoTimestamp(c.updatedAt)
  ) {
    throw new Error(`Invalid meal combo: ${String(c.id ?? '?')}`);
  }
  return { id: c.id, name: c.name, createdAt: c.createdAt, updatedAt: c.updatedAt };
}

function validateMealComboItem(item: unknown): MealComboItem {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid meal combo item');
  const i = item as Record<string, unknown>;
  if (
    !isString(i.id) ||
    !isString(i.comboId) ||
    !isString(i.foodId) ||
    !isPositiveNumber(i.quantityG) ||
    !isNumber(i.sortOrder)
  ) {
    throw new Error(`Invalid meal combo item: ${String(i.id ?? '?')}`);
  }
  if (i.servingQuantity != null && !isPositiveNumber(i.servingQuantity)) {
    throw new Error(`Invalid meal combo item: ${String(i.id ?? '?')}`);
  }
  return {
    id: i.id,
    comboId: i.comboId,
    foodId: i.foodId,
    quantityG: i.quantityG,
    servingQuantity: i.servingQuantity ?? null,
    servingUnit: SERVING_UNITS.includes(i.servingUnit as ServingUnit)
      ? (i.servingUnit as ServingUnit)
      : null,
    sortOrder: i.sortOrder,
  };
}

function validateArray<T>(raw: unknown, validate: (item: unknown) => T): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(validate);
}

function isValidNutritionSignature(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const values: unknown = JSON.parse(value);
    return (
      Array.isArray(values) &&
      values.length === 4 &&
      values.every((number) => typeof number === 'number' && Number.isFinite(number) && number >= 0)
    );
  } catch {
    return false;
  }
}

function validateFoodReference(item: unknown): FoodReference {
  if (typeof item !== 'object' || item === null) throw new Error('Invalid food reference');
  const reference = item as Record<string, unknown>;
  if (
    !isString(reference.foodId) ||
    !isString(reference.databaseId) ||
    !isString(reference.databaseName) ||
    (reference.sourceType !== 'bundled_seed' && reference.sourceType !== 'branded_database') ||
    !FOOD_SOURCES.includes(reference.foodSource as Food['source']) ||
    !isNullOrString(reference.countryCode) ||
    (reference.foodName !== undefined && !isString(reference.foodName)) ||
    (reference.releaseVersion !== undefined && !isNullOrString(reference.releaseVersion)) ||
    (reference.datasetSource !== undefined && !isNullOrString(reference.datasetSource)) ||
    (reference.nutritionSignature !== undefined &&
      !isValidNutritionSignature(reference.nutritionSignature))
  ) {
    throw new Error(`Invalid food reference: ${String(reference.foodId ?? '?')}`);
  }
  return {
    ...reference,
    ...(reference.nutritionSignature !== undefined
      ? { nutritionSignature: JSON.stringify(JSON.parse(reference.nutritionSignature as string)) }
      : {}),
  } as unknown as FoodReference;
}

export class ImportService {
  private db: SQLiteDatabase;
  private foodRepo: FoodRepository;
  private diaryRepo: DiaryRepository;
  private burnRepo: BurnRepository;
  private targetsRepo: TargetsRepository;
  private profileRepo: UserProfileRepository;
  private comboRepo: MealComboRepository;

  constructor(db: SQLiteDatabase) {
    this.db = db;
    this.foodRepo = new FoodRepository(db);
    this.diaryRepo = new DiaryRepository(db);
    this.burnRepo = new BurnRepository(db);
    this.targetsRepo = new TargetsRepository(db);
    this.profileRepo = new UserProfileRepository(db);
    this.comboRepo = new MealComboRepository(db);
  }

  parse(json: string): RawExport {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new Error('The file is not valid JSON.');
    }
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Not a valid calorie-tracker backup file.');
    }
    const data = parsed as Record<string, unknown>;
    if (!('version' in data)) {
      throw new Error('Not a valid calorie-tracker backup file.');
    }
    const version = data.version;
    if (version !== CURRENT_BACKUP_VERSION && version !== 8) {
      throw new Error(
        `Backup version ${String(version)} is deprecated. Start fresh with the current app; older backups cannot be imported.`
      );
    }
    return parsed as RawExport;
  }

  importData(
    raw: RawExport,
    mode: ImportMode,
    foodPolicy: FoodRestorePolicy = 'abort'
  ): ImportResult {
    if (!['abort', 'skip', 'use_installed'].includes(foodPolicy))
      throw new Error('Invalid food restore policy.');
    const foods = validateArray(raw.foods, validateFood);
    const foodReferences = validateArray(raw.foodReferences, validateFoodReference);
    let diaryEntries = validateArray(raw.diaryEntries, validateDiaryEntry);
    const burnEntries = validateArray(raw.burnEntries, validateBurnEntry);
    const deletedHealthBurnEntries = validateArray(
      raw.deletedHealthBurnEntries,
      validateDeletedHealthBurnEntry
    );
    const targets = validateArray(raw.targets, validateTarget);
    const userProfile = raw.userProfile != null ? validateUserProfile(raw.userProfile) : null;
    const mealCombos = validateArray(raw.mealCombos, validateMealCombo);
    let mealComboItems = validateArray(raw.mealComboItems, validateMealComboItem);
    const appPreferences = validateAppPreferences(raw.appPreferences);

    if (foods.some((food) => food.source !== 'user' && food.source !== 'quick_add')) {
      throw new Error('Backups may only contain user-created food records.');
    }
    const sources = this.findFoodReferenceIssues(
      [
        ...diaryEntries.map((entry) => entry.foodId),
        ...mealComboItems.map((item) => item.foodId),
        ...foodReferences.map((reference) => reference.foodId),
      ],
      foods,
      foodReferences
    );
    if (sources.length) {
      if (
        foodPolicy === 'abort' ||
        (foodPolicy === 'use_installed' &&
          sources.some((source) => source.foodIssues?.some((issue) => issue.missing)))
      )
        throw new MissingFoodSourcesError(sources);
      if (foodPolicy === 'skip') {
        const skipped = new Set(sources.flatMap((source) => source.missingFoodIds));
        diaryEntries = diaryEntries.filter((entry) => !skipped.has(entry.foodId));
        mealComboItems = mealComboItems.filter((item) => !skipped.has(item.foodId));
        for (const key of ['favoriteFoodIds', 'hiddenRecentFoodIds'] as const) {
          if (appPreferences?.[key]) {
            appPreferences[key] = JSON.stringify(
              (JSON.parse(appPreferences[key]) as string[]).filter((id) => !skipped.has(id))
            );
          }
        }
      }
    }

    const result: ImportResult = {
      foodsImported: 0,
      diaryEntriesImported: 0,
      burnEntriesImported: 0,
      deletedHealthBurnEntriesImported: 0,
      targetsImported: 0,
      userProfileImported: 0,
      mealCombosImported: 0,
      mealComboItemsImported: 0,
    };

    const insertAll = (skipDuplicates: boolean) => {
      const insert = (
        entity: string,
        entityId: string,
        duplicateTable: string | null,
        operation: () => void,
        onSuccess: () => void
      ) => {
        if (!skipDuplicates) {
          operation();
          onSuccess();
          return;
        }
        try {
          operation();
          onSuccess();
        } catch (error) {
          const original = error instanceof DatabaseOperationError ? error.cause : error;
          const message = original instanceof Error ? original.message : String(original);
          // Match only this insert's primary-key conflict, never other UNIQUE constraints,
          // foreign keys, or a constraint raised by a trigger on another table.
          if (
            duplicateTable &&
            new RegExp(`\\bUNIQUE constraint failed: ${duplicateTable}\\.id\\s*$`).test(message)
          ) {
            result.duplicateIdsSkipped = (result.duplicateIdsSkipped ?? 0) + 1;
            return;
          }
          throw new MergeImportError(entity, entityId, error);
        }
      };
      for (const food of foods) {
        insert(
          'food',
          food.id,
          'foods',
          () => this.foodRepo.create(food),
          () => result.foodsImported++
        );
      }
      for (const entry of diaryEntries) {
        insert(
          'diary entry',
          entry.id,
          'diary_entries',
          () => this.diaryRepo.create(entry),
          () => result.diaryEntriesImported++
        );
      }
      for (const entry of burnEntries) {
        insert(
          'burn entry',
          entry.id,
          'burn_entries',
          () => this.burnRepo.create(entry),
          () => result.burnEntriesImported++
        );
      }
      for (const tombstone of deletedHealthBurnEntries) {
        insert(
          'deleted health burn entry',
          tombstone.id,
          null,
          () => {
            this.burnRepo.delete(tombstone.id);
            this.burnRepo.markHealthEntryDeleted(tombstone.id, tombstone.deletedAt);
          },
          () => result.deletedHealthBurnEntriesImported++
        );
      }
      for (const target of targets) {
        insert(
          'calorie target',
          target.id,
          'targets',
          () => this.targetsRepo.save(target),
          () => result.targetsImported++
        );
      }
      if (userProfile) {
        insert(
          'user profile',
          userProfile.id,
          null,
          () => this.profileRepo.save(userProfile),
          () => {
            result.userProfileImported = 1;
          }
        );
      }
      for (const combo of mealCombos) {
        insert(
          'saved meal',
          combo.id,
          'meal_combos',
          () => this.comboRepo.create(combo),
          () => result.mealCombosImported++
        );
      }
      for (const item of mealComboItems) {
        insert(
          'saved meal item',
          item.id,
          'meal_combo_items',
          () => this.comboRepo.addItem(item),
          () => result.mealComboItemsImported++
        );
      }
      if (appPreferences) {
        const updatedAt = new Date().toISOString();
        for (const [key, value] of Object.entries(appPreferences)) {
          insert(
            'app preference',
            key,
            null,
            () =>
              this.db.runSync(
                `INSERT INTO app_preferences (key, value, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
                [key, value, updatedAt]
              ),
            () => {}
          );
        }
      }
    };

    if (mode === 'overwrite') {
      // clearAll + inserts are atomic: if any insert fails after the delete,
      // the transaction rolls back and the user's data is restored.
      this.db.withTransactionSync(() => {
        this.clearAll();
        // Unlike merge mode, an overwrite must fail closed. Let any database error escape the
        // callback so SQLite rolls the whole restore back instead of committing a partial copy.
        insertAll(false);
      });
    } else {
      this.db.withTransactionSync(() => insertAll(true));
    }

    return result;
  }

  private findFoodReferenceIssues(
    referencedFoodIds: string[],
    foods: Food[],
    references: FoodReference[]
  ): MissingFoodSource[] {
    const importedIds = new Set(foods.map((food) => food.id));
    const requiredIds = [...new Set(referencedFoodIds)].filter((id) => !importedIds.has(id));
    const availableFoods = this.foodRepo.findByIds(requiredIds);
    const available = new Map(availableFoods.map((food) => [food.id, food]));
    const localReferences = new Map(
      new ExportService(this.db)
        .buildFoodReferences(availableFoods)
        .map((reference) => [reference.foodId, reference])
    );
    const referenceById = new Map(references.map((reference) => [reference.foodId, reference]));
    const seedRelease = this.db.getFirstSync<{ value: string | null }>(
      "SELECT value FROM app_preferences WHERE key = 'foods_seed_schema_version'"
    )?.value;
    const installed = this.db.getAllSync<{ id: string; version: string; source: string }>(
      'SELECT id, version, source FROM installed_food_databases'
    );
    const grouped = new Map<string, MissingFoodSource>();
    for (const foodId of requiredIds) {
      const reference = referenceById.get(foodId);
      const food = available.get(foodId);
      if (!reference) throw new Error(`Backup is missing source metadata for food ${foodId}.`);
      const local = localReferences.get(foodId);
      const database = installed.find((item) => item.id === reference.databaseId);
      const installedRelease =
        reference.sourceType === 'bundled_seed' ? seedRelease : database?.version;
      const reasons: string[] = [];
      if (!food) reasons.push('missing on this device');
      else {
        if (!reference.nutritionSignature)
          reasons.push('legacy backup: nutrition cannot be verified');
        else if (reference.nutritionSignature !== nutritionSignature(food))
          reasons.push('calories or macros changed');
        if (
          food.source !== reference.foodSource ||
          local?.datasetSource !== reference.datasetSource ||
          (reference.sourceType === 'branded_database' &&
            local?.databaseId !== reference.databaseId)
        ) {
          reasons.push('food source differs or cannot be verified');
        }
        if (
          local?.releaseVersion &&
          installedRelease &&
          local.releaseVersion !== installedRelease
        ) {
          reasons.push('not present in installed release: retained older row');
        }
        if (
          !reference.releaseVersion ||
          !installedRelease ||
          reference.releaseVersion !== installedRelease ||
          reference.releaseVersion !== local?.releaseVersion
        ) {
          reasons.push(
            `release ${reference.releaseVersion ?? 'unknown'} → ${installedRelease ?? 'unknown'}`
          );
        }
      }
      if (!reasons.length) continue;
      let source = grouped.get(reference.databaseId);
      if (!source) {
        source = {
          databaseId: reference.databaseId,
          databaseName: reference.databaseName,
          sourceType: reference.sourceType,
          countryCode: reference.countryCode,
          missingFoodIds: [],
          foodIssues: [],
        };
        grouped.set(reference.databaseId, source);
      }
      source.missingFoodIds.push(foodId);
      source.foodIssues!.push({
        foodId,
        foodName: reference.foodName ?? food?.name ?? foodId,
        reason: reasons.join('; '),
        missing: !food,
      });
    }
    return [...grouped.values()];
  }

  private clearAll(): void {
    this.db.runSync('DELETE FROM meal_combo_items');
    this.db.runSync('DELETE FROM meal_combos');
    this.db.runSync('DELETE FROM diary_entries');
    this.db.runSync('DELETE FROM burn_entries');
    this.db.runSync('DELETE FROM deleted_health_burn_entries');
    this.db.runSync("DELETE FROM foods WHERE source IN ('user', 'quick_add')");
    this.db.runSync('DELETE FROM targets');
    this.db.runSync('DELETE FROM user_profiles');
  }
}
