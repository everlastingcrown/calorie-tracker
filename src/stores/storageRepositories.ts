import { Platform } from 'react-native';
import { getDatabase } from '@/db/database';
import { BurnRepository } from '@/db/repositories/BurnRepository';
import { DiaryRepository, type LastFoodServing } from '@/db/repositories/DiaryRepository';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { MealComboRepository } from '@/db/repositories/MealComboRepository';
import { TargetsRepository } from '@/db/repositories/TargetsRepository';
import {
  addWebBurnEntry,
  clearWebDeletedHealthBurnEntry,
  findAllWebBurnEntries,
  findWebBurnEntriesByDate,
  findWebBurnEntriesByDateRange,
  isWebHealthBurnEntryDeleted,
  markWebHealthBurnEntryDeleted,
  removeWebBurnEntry,
  removeWebDailyHealthBurnEntriesByDateExcept,
  updateWebBurnEntry,
} from '@/stores/webBurnEntries';
import {
  addWebDiaryEntry,
  clearWebDiaryEntries,
  findAllWebEntries,
  findLastWebServingForFood,
  findWebEntriesByDate,
  findWebEntriesByDateRange,
  removeWebDiaryEntry,
  updateWebDiaryEntry,
} from '@/stores/webDiaryEntries';
import {
  addWebFood,
  findAllWebFoods,
  findAllWebFoodsIncludingQuickAdd,
  findWebFoodByBarcode,
  findWebFoodsByIds,
  removeWebFood,
  updateWebFood,
} from '@/stores/webFoods';
import {
  addWebMealCombo,
  findAllWebMealComboItems,
  findAllWebMealCombos,
  removeWebMealCombo,
  updateWebMealCombo,
} from '@/stores/webMealCombos';
import { findCurrentWebTarget, hasAnyWebTarget, saveWebTarget } from '@/stores/webTargets';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';
import type {
  BurnEntry,
  DailyBurnTotal,
  DailyNutritionTotal,
  DateBounds,
  DiaryEntry,
  Food,
  MealCombo,
  MealComboItem,
  Target,
} from '@/types';
import { computeKeywordRelevance, rankFoods, type FoodUsageStat } from '@/utils/searchRanking';

export interface DiaryEntryStorage {
  readonly storesHistoryEntriesInState: boolean;
  readonly providesNutritionTotals: boolean;
  create(entry: DiaryEntry): void;
  findAll(): DiaryEntry[];
  findDateBounds(): DateBounds | null;
  findByDate(date: string): DiaryEntry[];
  findByDateRange(startDate: string, endDate: string): DiaryEntry[];
  findDailyNutritionByDateRange(startDate: string, endDate: string): DailyNutritionTotal[];
  findLastServingForFood(foodId: string): LastFoodServing | null;
  update(entry: DiaryEntry): void;
  delete(id: string): void;
  deleteAll(): void;
}

export interface BurnEntryStorage {
  readonly storesHistoryEntriesInState: boolean;
  readonly providesCalorieTotals: boolean;
  create(entry: BurnEntry): void;
  update(entry: BurnEntry): void;
  findAll(): BurnEntry[];
  findDateBounds(): DateBounds | null;
  findByDate(date: string): BurnEntry[];
  findByDateRange(startDate: string, endDate: string): BurnEntry[];
  findDailyCaloriesByDateRange(startDate: string, endDate: string, today: string): DailyBurnTotal[];
  delete(id: string): void;
  deleteDailyHealthEntriesByDateExcept(date: string, replacementId: string | null): boolean;
  markHealthEntryDeleted(id: string, deletedAt: string): void;
  clearDeletedHealthEntry(id: string): void;
  isHealthEntryDeleted(id: string): boolean;
}

export interface FoodStorage {
  create(food: Food): void;
  findAllPortable(): Food[];
  findCustom(limit?: number, offset?: number): Food[];
  findByBarcode(barcode: string): Food | null;
  findByIds(ids: string[]): Food[];
  search(query: string, limit?: number, offset?: number): Food[];
  update(food: Food): void;
  delete(id: string): void;
  findFrequent(limit?: number): Food[];
  findRecent(limit?: number): Food[];
  getHiddenRecentFoodIds(): string[];
  hideRecentFood(foodId: string): string[];
  getUsageStats(): Map<string, FoodUsageStat>;
  getUsageStat(foodId: string): FoodUsageStat | null;
}

export interface TargetStorage {
  save(target: Target): void;
  findCurrent(date: string): Target | null;
  hasAny(): boolean;
}

export interface MealComboStorage {
  findAll(): MealCombo[];
  findAllItems(): MealComboItem[];
  create(combo: MealCombo, items: MealComboItem[]): void;
  update(id: string, name: string, updatedAt: string, items: MealComboItem[]): void;
  delete(id: string): void;
}

function emptyDailyNutritionTotals(): DailyNutritionTotal[] {
  return [];
}

function emptyDailyBurnTotals(): DailyBurnTotal[] {
  return [];
}

function getFoodUsageStats(entries: DiaryEntry[]): Map<string, FoodUsageStat> {
  const stats = new Map<string, FoodUsageStat>();
  for (const entry of entries) {
    const current = stats.get(entry.foodId);
    stats.set(entry.foodId, {
      useCount: (current?.useCount ?? 0) + 1,
      lastUsed:
        !current?.lastUsed || entry.createdAt > current.lastUsed
          ? entry.createdAt
          : current.lastUsed,
    });
  }
  return stats;
}

const HIDDEN_RECENT_FOOD_IDS_KEY = 'hiddenRecentFoodIds';

function normalizeFoodIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0)),
  ];
}

function readHiddenRecentFoodIds(): string[] {
  const raw = readWebStorageValue(HIDDEN_RECENT_FOOD_IDS_KEY);
  if (!raw) return [];

  try {
    return normalizeFoodIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeHiddenRecentFoodIds(foodIds: string[]): string[] {
  const hiddenFoodIds = normalizeFoodIds(foodIds);
  writeWebStorageValue(HIDDEN_RECENT_FOOD_IDS_KEY, JSON.stringify(hiddenFoodIds));
  return hiddenFoodIds;
}

function getFrequentAndRecentFoods(
  foods: Food[],
  usageStats: Map<string, FoodUsageStat>,
  hiddenRecentFoodIds: string[] = []
): { frequentFoods: Food[]; recentFoods: Food[] } {
  const foodsById = new Map(foods.map((food) => [food.id, food]));
  const hiddenRecentFoodIdSet = new Set(hiddenRecentFoodIds);
  const usedFoods = [...usageStats.entries()]
    .flatMap(([foodId, stat]) => {
      const food = foodsById.get(foodId);
      return food ? [{ food, stat }] : [];
    })
    .sort((a, b) => (b.stat.lastUsed ?? '').localeCompare(a.stat.lastUsed ?? ''));

  return {
    recentFoods: usedFoods
      .filter(({ food }) => !hiddenRecentFoodIdSet.has(food.id))
      .slice(0, 5)
      .map(({ food }) => food),
    frequentFoods: [...usedFoods]
      .sort((a, b) => b.stat.useCount - a.stat.useCount)
      .slice(0, 5)
      .map(({ food }) => food),
  };
}

class WebDiaryEntryStorage implements DiaryEntryStorage {
  readonly storesHistoryEntriesInState = true;
  readonly providesNutritionTotals = false;

  create(entry: DiaryEntry): void {
    addWebDiaryEntry(entry);
  }

  findAll(): DiaryEntry[] {
    return findAllWebEntries();
  }

  findDateBounds(): DateBounds | null {
    const entries = this.findAll();
    if (entries.length === 0) return null;
    return { startDate: entries[0].date, endDate: entries[entries.length - 1].date };
  }

  findByDate(date: string): DiaryEntry[] {
    return findWebEntriesByDate(date);
  }

  findByDateRange(startDate: string, endDate: string): DiaryEntry[] {
    return findWebEntriesByDateRange(startDate, endDate);
  }

  findDailyNutritionByDateRange(): DailyNutritionTotal[] {
    return emptyDailyNutritionTotals();
  }

  findLastServingForFood(foodId: string): LastFoodServing | null {
    return findLastWebServingForFood(foodId);
  }

  update(entry: DiaryEntry): void {
    updateWebDiaryEntry(entry);
  }

  delete(id: string): void {
    removeWebDiaryEntry(id);
  }

  deleteAll(): void {
    clearWebDiaryEntries();
  }
}

class WebBurnEntryStorage implements BurnEntryStorage {
  readonly storesHistoryEntriesInState = true;
  readonly providesCalorieTotals = false;

  create(entry: BurnEntry): void {
    addWebBurnEntry(entry);
  }

  update(entry: BurnEntry): void {
    updateWebBurnEntry(entry);
  }

  findAll(): BurnEntry[] {
    return findAllWebBurnEntries();
  }

  findDateBounds(): DateBounds | null {
    const entries = this.findAll();
    if (entries.length === 0) return null;
    return { startDate: entries[0].date, endDate: entries[entries.length - 1].date };
  }

  findByDate(date: string): BurnEntry[] {
    return findWebBurnEntriesByDate(date);
  }

  findByDateRange(startDate: string, endDate: string): BurnEntry[] {
    return findWebBurnEntriesByDateRange(startDate, endDate);
  }

  findDailyCaloriesByDateRange(): DailyBurnTotal[] {
    return emptyDailyBurnTotals();
  }

  delete(id: string): void {
    removeWebBurnEntry(id);
  }

  deleteDailyHealthEntriesByDateExcept(date: string, replacementId: string | null): boolean {
    return removeWebDailyHealthBurnEntriesByDateExcept(date, replacementId);
  }

  markHealthEntryDeleted(id: string): void {
    markWebHealthBurnEntryDeleted(id);
  }

  clearDeletedHealthEntry(id: string): void {
    clearWebDeletedHealthBurnEntry(id);
  }

  isHealthEntryDeleted(id: string): boolean {
    return isWebHealthBurnEntryDeleted(id);
  }
}

class NativeDiaryEntryStorage implements DiaryEntryStorage {
  readonly storesHistoryEntriesInState = false;
  readonly providesNutritionTotals = true;

  private repository(): DiaryRepository {
    return new DiaryRepository(getDatabase());
  }

  create(entry: DiaryEntry): void {
    this.repository().create(entry);
  }

  findAll(): DiaryEntry[] {
    return this.repository().findAll();
  }

  findDateBounds(): DateBounds | null {
    return this.repository().findDateBounds();
  }

  findByDate(date: string): DiaryEntry[] {
    return this.repository().findByDate(date);
  }

  findByDateRange(startDate: string, endDate: string): DiaryEntry[] {
    return this.repository().findByDateRange(startDate, endDate);
  }

  findDailyNutritionByDateRange(startDate: string, endDate: string): DailyNutritionTotal[] {
    return this.repository().findDailyNutritionByDateRange(startDate, endDate);
  }

  findLastServingForFood(foodId: string): LastFoodServing | null {
    return this.repository().findLastServingForFood(foodId);
  }

  update(entry: DiaryEntry): void {
    this.repository().update(entry);
  }

  delete(id: string): void {
    this.repository().delete(id);
  }

  deleteAll(): void {
    this.repository().deleteAll();
  }
}

class NativeBurnEntryStorage implements BurnEntryStorage {
  readonly storesHistoryEntriesInState = false;
  readonly providesCalorieTotals = true;

  private repository(): BurnRepository {
    return new BurnRepository(getDatabase());
  }

  create(entry: BurnEntry): void {
    this.repository().create(entry);
  }

  update(entry: BurnEntry): void {
    this.repository().update(entry);
  }

  findAll(): BurnEntry[] {
    return this.repository().findAll();
  }

  findDateBounds(): DateBounds | null {
    return this.repository().findDateBounds();
  }

  findByDate(date: string): BurnEntry[] {
    return this.repository().findByDate(date);
  }

  findByDateRange(startDate: string, endDate: string): BurnEntry[] {
    return this.repository().findByDateRange(startDate, endDate);
  }

  findDailyCaloriesByDateRange(
    startDate: string,
    endDate: string,
    today: string
  ): DailyBurnTotal[] {
    return this.repository().findDailyCaloriesByDateRange(startDate, endDate, today);
  }

  delete(id: string): void {
    this.repository().delete(id);
  }

  deleteDailyHealthEntriesByDateExcept(date: string, replacementId: string | null): boolean {
    return this.repository().deleteDailyHealthEntriesByDateExcept(date, replacementId);
  }

  markHealthEntryDeleted(id: string, deletedAt: string): void {
    this.repository().markHealthEntryDeleted(id, deletedAt);
  }

  clearDeletedHealthEntry(id: string): void {
    this.repository().clearDeletedHealthEntry(id);
  }

  isHealthEntryDeleted(id: string): boolean {
    return this.repository().isHealthEntryDeleted(id);
  }
}

class WebFoodStorage implements FoodStorage {
  create(food: Food): void {
    addWebFood(food);
  }

  findAllPortable(): Food[] {
    return findAllWebFoodsIncludingQuickAdd();
  }

  findCustom(limit = 40, offset = 0): Food[] {
    return findAllWebFoods()
      .filter((food) => food.source === 'user')
      .slice(offset, offset + limit);
  }

  findByBarcode(barcode: string): Food | null {
    return findWebFoodByBarcode(barcode);
  }

  findByIds(ids: string[]): Food[] {
    return findWebFoodsByIds(ids);
  }

  search(query: string, limit: number = 40, offset: number = 0): Food[] {
    const q = query.trim();
    const usageStats = this.getUsageStats();
    const searchableFoods = findAllWebFoods().filter((food) => food.source !== 'quick_add');
    const rankedFoods = q
      ? rankFoods(
          searchableFoods.filter((food) => computeKeywordRelevance(food, q) > 0),
          usageStats,
          q
        )
      : rankFoods(searchableFoods, usageStats, q);

    return rankedFoods.slice(offset, offset + limit);
  }

  update(food: Food): void {
    updateWebFood(food);
  }

  delete(id: string): void {
    removeWebFood(id);
  }

  findFrequent(limit: number = 5): Food[] {
    return getFrequentAndRecentFoods(findAllWebFoods(), this.getUsageStats()).frequentFoods.slice(
      0,
      limit
    );
  }

  findRecent(limit: number = 5): Food[] {
    return getFrequentAndRecentFoods(
      findAllWebFoods(),
      this.getUsageStats(),
      this.getHiddenRecentFoodIds()
    ).recentFoods.slice(0, limit);
  }

  getHiddenRecentFoodIds(): string[] {
    return readHiddenRecentFoodIds();
  }

  hideRecentFood(foodId: string): string[] {
    return writeHiddenRecentFoodIds([foodId, ...this.getHiddenRecentFoodIds()]);
  }

  getUsageStats(): Map<string, FoodUsageStat> {
    return getFoodUsageStats(findAllWebEntries());
  }

  getUsageStat(foodId: string): FoodUsageStat | null {
    return this.getUsageStats().get(foodId) ?? null;
  }
}

class NativeFoodStorage implements FoodStorage {
  private repository(): FoodRepository {
    return new FoodRepository(getDatabase());
  }

  create(food: Food): void {
    this.repository().create(food);
  }

  findAllPortable(): Food[] {
    return this.repository().findAllPortable();
  }

  findCustom(limit?: number, offset?: number): Food[] {
    return this.repository().findCustom(limit, offset);
  }

  findByBarcode(barcode: string): Food | null {
    return this.repository().findByBarcode(barcode);
  }

  findByIds(ids: string[]): Food[] {
    return this.repository().findByIds(ids);
  }

  search(query: string, limit?: number, offset?: number): Food[] {
    return this.repository().search(query, limit, offset);
  }

  update(food: Food): void {
    this.repository().update(food);
  }

  delete(id: string): void {
    this.repository().delete(id);
  }

  findFrequent(limit?: number): Food[] {
    return this.repository().findFrequent(limit);
  }

  findRecent(limit?: number): Food[] {
    return this.repository().findRecent(limit);
  }

  getHiddenRecentFoodIds(): string[] {
    return this.repository().getHiddenRecentFoodIds();
  }

  hideRecentFood(foodId: string): string[] {
    return this.repository().hideRecentFood(foodId);
  }

  getUsageStats(): Map<string, FoodUsageStat> {
    return this.repository().getUsageStats();
  }

  getUsageStat(foodId: string): FoodUsageStat | null {
    return this.repository().getUsageStat(foodId);
  }
}

class WebTargetStorage implements TargetStorage {
  save(target: Target): void {
    saveWebTarget(target);
  }

  findCurrent(date: string): Target | null {
    return findCurrentWebTarget(date);
  }

  hasAny(): boolean {
    return hasAnyWebTarget();
  }
}

class NativeTargetStorage implements TargetStorage {
  private repository(): TargetsRepository {
    return new TargetsRepository(getDatabase());
  }

  save(target: Target): void {
    this.repository().save(target);
  }

  findCurrent(date: string): Target | null {
    return this.repository().findCurrent(date);
  }

  hasAny(): boolean {
    return this.repository().findAll().length > 0;
  }
}

class WebMealComboStorage implements MealComboStorage {
  findAll(): MealCombo[] {
    return findAllWebMealCombos();
  }

  findAllItems(): MealComboItem[] {
    return findAllWebMealComboItems();
  }

  create(combo: MealCombo, items: MealComboItem[]): void {
    addWebMealCombo(combo, items);
  }

  update(id: string, name: string, updatedAt: string, items: MealComboItem[]): void {
    updateWebMealCombo(id, name, updatedAt, items);
  }

  delete(id: string): void {
    removeWebMealCombo(id);
  }
}

class NativeMealComboStorage implements MealComboStorage {
  private repository(): MealComboRepository {
    return new MealComboRepository(getDatabase());
  }

  findAll(): MealCombo[] {
    return this.repository().findAll();
  }

  findAllItems(): MealComboItem[] {
    return this.repository().findAllItems();
  }

  create(combo: MealCombo, items: MealComboItem[]): void {
    const repo = this.repository();
    repo.create(combo);
    for (const item of items) repo.addItem(item);
  }

  update(id: string, name: string, updatedAt: string, items: MealComboItem[]): void {
    const repo = this.repository();
    repo.update(id, name, updatedAt);
    repo.replaceItems(
      id,
      items.map(({ comboId: _comboId, ...item }) => item)
    );
  }

  delete(id: string): void {
    this.repository().delete(id);
  }
}

function isWebPlatform(): boolean {
  return Platform.OS === 'web';
}

export function createDiaryEntryStorage(): DiaryEntryStorage {
  return isWebPlatform() ? new WebDiaryEntryStorage() : new NativeDiaryEntryStorage();
}

export function createBurnEntryStorage(): BurnEntryStorage {
  return isWebPlatform() ? new WebBurnEntryStorage() : new NativeBurnEntryStorage();
}

export function createFoodStorage(): FoodStorage {
  return isWebPlatform() ? new WebFoodStorage() : new NativeFoodStorage();
}

export function createTargetStorage(): TargetStorage {
  return isWebPlatform() ? new WebTargetStorage() : new NativeTargetStorage();
}

export function createMealComboStorage(): MealComboStorage {
  return isWebPlatform() ? new WebMealComboStorage() : new NativeMealComboStorage();
}

export const storeStorageTestUtils = {
  getFoodUsageStats,
  getFrequentAndRecentFoods,
  createWebFoodStorage: () => new WebFoodStorage(),
};
