import type { SQLiteDatabase } from 'expo-sqlite';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { TargetsRepository } from '@/db/repositories/TargetsRepository';
import { UserProfileRepository } from '@/db/repositories/UserProfileRepository';
import type { Food, DiaryEntry, Target, UserProfile } from '@/types';

export interface ExportData {
  exportedAt: string;
  version: 1;
  foods: Food[];
  diaryEntries: DiaryEntry[];
  targets: Target[];
  userProfile: UserProfile | null;
}

export class ExportService {
  private foodRepo: FoodRepository;
  private diaryRepo: DiaryRepository;
  private targetsRepo: TargetsRepository;
  private profileRepo: UserProfileRepository;

  constructor(db: SQLiteDatabase) {
    this.foodRepo = new FoodRepository(db);
    this.diaryRepo = new DiaryRepository(db);
    this.targetsRepo = new TargetsRepository(db);
    this.profileRepo = new UserProfileRepository(db);
  }

  exportAsJson(): string {
    const data: ExportData = {
      exportedAt: new Date().toISOString(),
      version: 1,
      foods: this.foodRepo.findAll(),
      diaryEntries: this.diaryRepo.findAll(),
      targets: this.targetsRepo.findAll(),
      userProfile: this.profileRepo.find(),
    };
    return JSON.stringify(data, null, 2);
  }
}
