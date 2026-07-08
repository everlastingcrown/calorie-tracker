import { Platform } from 'react-native';
import { create } from 'zustand';
import { getDatabase } from '@/db/database';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';

interface FavoriteFoodState {
  favoriteFoodIds: string[];
  loadFavorites: () => void;
  toggleFavoriteFood: (foodId: string) => void;
  isFavoriteFood: (foodId: string) => boolean;
}

interface PreferenceRow {
  value: string | null;
}

const FAVORITE_FOOD_IDS_KEY = 'favoriteFoodIds';

function shouldUseWebStorage(): boolean {
  return Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined';
}

function normalizeFavoriteIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0)),
  ];
}

function readFavoriteFoodIds(): string[] {
  const raw = shouldUseWebStorage()
    ? readWebStorageValue(FAVORITE_FOOD_IDS_KEY)
    : (getDatabase().getFirstSync<PreferenceRow>(
        'SELECT value FROM app_preferences WHERE key = ?',
        [FAVORITE_FOOD_IDS_KEY]
      )?.value ?? null);

  if (!raw) return [];

  try {
    return normalizeFavoriteIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeFavoriteFoodIds(foodIds: string[]): void {
  const value = JSON.stringify(normalizeFavoriteIds(foodIds));
  if (shouldUseWebStorage()) {
    writeWebStorageValue(FAVORITE_FOOD_IDS_KEY, value);
    return;
  }

  getDatabase().runSync(
    `INSERT INTO app_preferences (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at`,
    [FAVORITE_FOOD_IDS_KEY, value, new Date().toISOString()]
  );
}

export const useFavoriteFoodStore = create<FavoriteFoodState>((set, get) => ({
  favoriteFoodIds: [],
  loadFavorites: () => {
    set({ favoriteFoodIds: readFavoriteFoodIds() });
  },
  toggleFavoriteFood: (foodId) => {
    set((state) => {
      const favoriteFoodIds = state.favoriteFoodIds.includes(foodId)
        ? state.favoriteFoodIds.filter((id) => id !== foodId)
        : [foodId, ...state.favoriteFoodIds];
      writeFavoriteFoodIds(favoriteFoodIds);
      return { favoriteFoodIds };
    });
  },
  isFavoriteFood: (foodId) => get().favoriteFoodIds.includes(foodId),
}));
