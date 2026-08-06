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
} from '@/types';

export interface ExportData {
  exportedAt: string;
  version: 3;
  foods: Food[];
  diaryEntries: DiaryEntry[];
  burnEntries: BurnEntry[];
  targets: Target[];
  userProfile: UserProfile | null;
  mealCombos: MealCombo[];
  mealComboItems: MealComboItem[];
  appPreferences: Record<string, string | null>;
}

const SYNCED_PREFERENCE_KEYS = [
  'units',
  'measurementSystem',
  'theme',
  'countryCode',
  'collapsedDiarySections',
  'mealReminderEnabled',
  'mealReminderTime',
  'preferredHealthSource',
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
    const data: ExportData = {
      exportedAt,
      version: 3,
      foods: this.foodRepo.findAllIncludingQuickAdd(),
      diaryEntries: this.diaryRepo.findAll(),
      burnEntries: this.burnRepo.findAll(),
      targets: this.targetsRepo.findAll(),
      userProfile: this.profileRepo.find(),
      mealCombos: this.comboRepo.findAll(),
      mealComboItems: this.comboRepo.findAllItems(),
      appPreferences: Object.fromEntries(
        SYNCED_PREFERENCE_KEYS.map((key) => [
          key,
          this.db.getFirstSync<{ value: string | null }>(
            'SELECT value FROM app_preferences WHERE key = ?',
            [key]
          )?.value ?? null,
        ])
      ),
    };
    return data;
  }

  exportAsJson(exportedAt?: string): string {
    return JSON.stringify(this.exportData(exportedAt), null, 2);
  }
}
