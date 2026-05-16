import type { Food } from '@/types';

export interface FoodUsageStat {
  useCount: number;
  lastUsed: string | null;
}

export function computeFoodScore(stat: FoodUsageStat | undefined): number {
  if (!stat || stat.useCount === 0 || !stat.lastUsed) return 0;
  const daysSince = (Date.now() - new Date(stat.lastUsed).getTime()) / 86_400_000;
  const recencyFactor = 1 / (1 + daysSince / 7);
  return stat.useCount * recencyFactor;
}

export function rankFoods(foods: Food[], usageStats: Map<string, FoodUsageStat>): Food[] {
  return [...foods].sort((a, b) => {
    const diff = computeFoodScore(usageStats.get(b.id)) - computeFoodScore(usageStats.get(a.id));
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  });
}
