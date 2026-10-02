import type { SQLiteDatabase } from 'expo-sqlite';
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
  DeletedHealthBurnEntry,
} from '@/types';

export const CURRENT_BACKUP_VERSION = 8 as const;

export interface ExportData {
  exportedAt: string;
  version: typeof CURRENT_BACKUP_VERSION;
  foods: Food[];
  foodReferences: FoodReference[];
  diaryEntries: DiaryEntry[];
  burnEntries: BurnEntry[];
  deletedHealthBurnEntries: DeletedHealthBurnEntry[];
  targets: Target[];
  userProfile: UserProfile | null;
  mealCombos: MealCombo[];
  mealComboItems: MealComboItem[];
  appPreferences: Record<string, string | null>;
}

export type FoodReferenceSourceType = 'bundled_seed' | 'branded_database';

export interface FoodReference {
  foodId: string;
  databaseId: string;
  databaseName: string;
  sourceType: FoodReferenceSourceType;
  foodSource: Food['source'];
  countryCode: string | null;
}

interface InstalledDatabaseRow {
  id: string;
  country_code: string;
  country_name: string;
}

const PORTABLE_FOOD_SOURCES = new Set<Food['source']>(['user', 'quick_add']);
const BUNDLED_FOOD_SOURCES = new Set<Food['source']>(['usda', 'ausnut', 'afcd']);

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

export class ExportService {
  private foodRepo: FoodRepository;
  private diaryRepo: DiaryRepository;
  private burnRepo: BurnRepository;
  private targetsRepo: TargetsRepository;
  private profileRepo: UserProfileRepository;
  private comboRepo: MealComboRepository;

  constructor(private db: SQLiteDatabase) {
    this.foodRepo = new FoodRepository(db);
    this.diaryRepo = new DiaryRepository(db);
    this.burnRepo = new BurnRepository(db);
    this.targetsRepo = new TargetsRepository(db);
    this.profileRepo = new UserProfileRepository(db);
    this.comboRepo = new MealComboRepository(db);
  }

  exportData(exportedAt = new Date().toISOString()): ExportData {
    const diaryEntries = this.diaryRepo.findAll();
    const mealComboItems = this.comboRepo.findAllItems();
    const appPreferences = Object.fromEntries(
      SYNCED_PREFERENCE_KEYS.map((key) => [
        key,
        this.db.getFirstSync<{ value: string | null }>(
          'SELECT value FROM app_preferences WHERE key = ?',
          [key]
        )?.value ?? null,
      ])
    );
    const referencedFoodIds = new Set([
      ...diaryEntries.map((entry) => entry.foodId),
      ...mealComboItems.map((item) => item.foodId),
      ...this.preferenceFoodIds(appPreferences.favoriteFoodIds),
      ...this.preferenceFoodIds(appPreferences.hiddenRecentFoodIds),
    ]);
    const referencedFoods = this.foodRepo.findByIds([...referencedFoodIds]);
    const portableFoods = this.foodRepo.findAllPortable();

    const data: ExportData = {
      exportedAt,
      version: CURRENT_BACKUP_VERSION,
      foods: portableFoods,
      foodReferences: this.buildFoodReferences(
        referencedFoods.filter((food) => !PORTABLE_FOOD_SOURCES.has(food.source))
      ),
      diaryEntries,
      burnEntries: this.burnRepo.findAll(),
      deletedHealthBurnEntries: this.burnRepo.findAllDeletedHealthEntries(),
      targets: this.targetsRepo.findAll(),
      userProfile: this.profileRepo.find(),
      mealCombos: this.comboRepo.findAll(),
      mealComboItems,
      appPreferences,
    };
    return data;
  }

  exportAsJson(exportedAt?: string): string {
    return JSON.stringify(this.exportData(exportedAt), null, 2);
  }

  private preferenceFoodIds(value: string | null): string[] {
    if (!value) return [];
    try {
      const ids: unknown = JSON.parse(value);
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  private buildFoodReferences(foods: Food[]): FoodReference[] {
    if (foods.length === 0) return [];
    const installedDatabases = this.db.getAllSync<InstalledDatabaseRow>(
      'SELECT id, country_code, country_name FROM installed_food_databases'
    );
    const installedByCountry = new Map(
      installedDatabases.map((database) => [database.country_code.toUpperCase(), database])
    );
    const seedVersion =
      this.db.getFirstSync<{ value: string | null }>(
        "SELECT value FROM app_preferences WHERE key = 'foods_seed_schema_version'"
      )?.value ?? 'bundled';

    return foods.map((food) => {
      if (BUNDLED_FOOD_SOURCES.has(food.source)) {
        return {
          foodId: food.id,
          databaseId: `food-seed:${seedVersion}`,
          databaseName: `Bundled offline food database (${seedVersion})`,
          sourceType: 'bundled_seed',
          foodSource: food.source,
          countryCode: food.countryCode ?? null,
        };
      }

      const countryCode = food.countryCode?.toUpperCase() ?? null;
      const database = countryCode ? installedByCountry.get(countryCode) : undefined;
      return {
        foodId: food.id,
        databaseId: database?.id ?? `branded:${countryCode ?? 'unknown'}`,
        databaseName:
          database?.country_name ??
          (countryCode ? `${countryCode} branded food database` : 'Branded food database'),
        sourceType: 'branded_database',
        foodSource: food.source,
        countryCode,
      };
    });
  }
}
