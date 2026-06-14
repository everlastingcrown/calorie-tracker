import type { Food } from '@/types';

export interface FoodUsageStat {
  useCount: number;
  lastUsed: string | null;
}

const SAME_COUNTRY_SCORE_BONUS = 125;

function normaliseCountryCode(countryCode: string | null | undefined): string | null {
  const normalised = countryCode?.trim().toUpperCase();
  return normalised || null;
}

export function computeFoodScore(stat: FoodUsageStat | undefined): number {
  if (!stat || stat.useCount === 0 || !stat.lastUsed) return 0;
  const daysSince = (Date.now() - new Date(stat.lastUsed).getTime()) / 86_400_000;
  const recencyFactor = 1 / (1 + daysSince / 7);
  return stat.useCount * recencyFactor;
}

export function computeCountryBoost(
  food: Pick<Food, 'countryCode'>,
  userCountryCode?: string | null
): number {
  const foodCountryCode = normaliseCountryCode(food.countryCode);
  const preferredCountryCode = normaliseCountryCode(userCountryCode);
  if (!foodCountryCode || !preferredCountryCode) return 0;
  return foodCountryCode === preferredCountryCode ? SAME_COUNTRY_SCORE_BONUS : 0;
}

function normaliseSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function searchTokens(value: string): string[] {
  return normaliseSearchText(value).split(' ').filter(Boolean);
}

export function computeKeywordRelevance(food: Pick<Food, 'name'>, query: string): number {
  const name = normaliseSearchText(food.name);
  const normalizedQuery = normaliseSearchText(query);
  if (!name || !normalizedQuery) return 0;

  if (name === normalizedQuery) return 300;
  if (name.startsWith(normalizedQuery)) return 200;
  if (name.includes(normalizedQuery)) return 100;

  const queryTokens = searchTokens(normalizedQuery);
  const nameTokens = searchTokens(name);
  if (queryTokens.length === 0 || nameTokens.length === 0) return 0;

  const tokenScores: number[] = queryTokens.map((queryToken) => {
    if (nameTokens.some((nameToken) => nameToken === queryToken)) return 30;
    if (nameTokens.some((nameToken) => nameToken.startsWith(queryToken))) return 20;
    if (nameTokens.some((nameToken) => nameToken.includes(queryToken))) return 10;
    return 0;
  });
  const matchedScores = tokenScores.filter((score) => score > 0);

  if (matchedScores.length !== queryTokens.length) return 0;

  return 50 + matchedScores.reduce((sum, score) => sum + score, 0);
}

export function rankFoods(
  foods: Food[],
  usageStats: Map<string, FoodUsageStat>,
  query = '',
  userCountryCode?: string | null
): Food[] {
  return [...foods].sort((a, b) => {
    const relevanceDiff =
      computeKeywordRelevance(b, query) +
      computeCountryBoost(b, userCountryCode) -
      (computeKeywordRelevance(a, query) + computeCountryBoost(a, userCountryCode));
    if (relevanceDiff !== 0) return relevanceDiff;

    const usageDiff =
      computeFoodScore(usageStats.get(b.id)) - computeFoodScore(usageStats.get(a.id));
    return usageDiff !== 0 ? usageDiff : a.name.localeCompare(b.name);
  });
}
