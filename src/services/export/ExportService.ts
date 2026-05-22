import type { SQLiteDatabase } from 'expo-sqlite';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { TargetsRepository } from '@/db/repositories/TargetsRepository';
import { UserProfileRepository } from '@/db/repositories/UserProfileRepository';
import { MealComboRepository } from '@/db/repositories/MealComboRepository';
import type { Food, DiaryEntry, Target, UserProfile, MealCombo, MealComboItem } from '@/types';

export interface ExportData {
  exportedAt: string;
  version: 2;
  foods: Food[];
  diaryEntries: DiaryEntry[];
  targets: Target[];
  userProfile: UserProfile | null;
  mealCombos: MealCombo[];
  mealComboItems: MealComboItem[];
}

export class ExportService {
  private foodRepo: FoodRepository;
  private diaryRepo: DiaryRepository;
  private targetsRepo: TargetsRepository;
  private profileRepo: UserProfileRepository;
  private comboRepo: MealComboRepository;

  constructor(db: SQLiteDatabase) {
    this.foodRepo = new FoodRepository(db);
    this.diaryRepo = new DiaryRepository(db);
    this.targetsRepo = new TargetsRepository(db);
    this.profileRepo = new UserProfileRepository(db);
    this.comboRepo = new MealComboRepository(db);
  }

  exportAsJson(): string {
    const data: ExportData = {
      exportedAt: new Date().toISOString(),
      version: 2,
      foods: this.foodRepo.findAllIncludingQuickAdd(),
      diaryEntries: this.diaryRepo.findAll(),
      targets: this.targetsRepo.findAll(),
      userProfile: this.profileRepo.find(),
      mealCombos: this.comboRepo.findAll(),
      mealComboItems: this.comboRepo.findAllItems(),
    };
    return JSON.stringify(data, null, 2);
  }
}
