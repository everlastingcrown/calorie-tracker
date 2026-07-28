import type { Food } from '@/types';

export interface FoodUsageStat {
  useCount: number;
  lastUsed: string | null;
}

const SAME_COUNTRY_SCORE_BONUS = 50;
export const RECENT_SEARCH_RESULT_LIMIT = 20;

type SearchableFood = Pick<
  Food,
  'name' | 'brandName' | 'barcode' | 'servingDescription' | 'servingUnit'
>;

function foodQualityRank(food: Pick<Food, 'quality'>): number {
  switch (food.quality) {
    case 'high':
      return 0;
    case 'medium':
      return 1;
    case 'low':
      return 2;
    default:
      return 3;
  }
}

function hasBrand(food: Pick<Food, 'brandName'>): boolean {
  return !!food.brandName?.trim();
}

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

function editDistanceWithin(a: string, b: string, maxDistance: number): boolean {
  if (Math.abs(a.length - b.length) > maxDistance) return false;

  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  const current = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    let rowMinimum = current[0];

    for (let j = 1; j <= b.length; j += 1) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + substitutionCost
      );
      rowMinimum = Math.min(rowMinimum, current[j]);
    }

    if (rowMinimum > maxDistance) return false;

    for (let j = 0; j <= b.length; j += 1) {
      previous[j] = current[j];
    }
  }

  return previous[b.length] <= maxDistance;
}

function fuzzyTokenMatchScore(fieldToken: string, queryToken: string): number {
  if (fieldToken === queryToken) return 30;
  if (fieldToken.startsWith(queryToken)) return 20;
  if (fieldToken.includes(queryToken)) return 10;

  if (queryToken.length < 4 || fieldToken.length < 4) return 0;
  const maxDistance = queryToken.length >= 5 && fieldToken.length >= 5 ? 2 : 1;
  return editDistanceWithin(fieldToken, queryToken, maxDistance) ? 8 : 0;
}

function fieldTokenScore(fieldValue: string | null | undefined, queryToken: string): number {
  const fieldTokens = searchTokens(fieldValue ?? '');
  if (fieldTokens.length === 0) return 0;
  return Math.max(...fieldTokens.map((fieldToken) => fuzzyTokenMatchScore(fieldToken, queryToken)));
}

export function computeKeywordRelevance(food: SearchableFood, query: string): number {
  const name = normaliseSearchText(food.name);
  const brandName = normaliseSearchText(food.brandName ?? '');
  const barcode = normaliseSearchText(food.barcode ?? '');
  const servingDescription = normaliseSearchText(
    [food.servingDescription, food.servingUnit].filter(Boolean).join(' ')
  );
  const normalizedQuery = normaliseSearchText(query);
  if (!name || !normalizedQuery) return 0;

  if (name === normalizedQuery) return 300;
  if (name.startsWith(normalizedQuery)) return 200;
  if (name.includes(normalizedQuery)) return 100;
  if (barcode && barcode === normalizedQuery) return 220;
  if (barcode && barcode.startsWith(normalizedQuery)) return 180;
  if (brandName && brandName === normalizedQuery) return 160;
  if (brandName && brandName.startsWith(normalizedQuery)) return 120;
  if (brandName && brandName.includes(normalizedQuery)) return 80;
  if (servingDescription && servingDescription.includes(normalizedQuery)) return 60;

  const queryTokens = searchTokens(normalizedQuery);
  if (queryTokens.length === 0) return 0;

  const tokenScores: number[] = queryTokens.map((queryToken) => {
    return Math.max(
      fieldTokenScore(name, queryToken),
      fieldTokenScore(brandName, queryToken) * 0.75,
      fieldTokenScore(barcode, queryToken) * 0.75,
      fieldTokenScore(servingDescription, queryToken) * 0.5
    );
  });
  const matchedScores = tokenScores.filter((score) => score > 0);

  if (matchedScores.length !== queryTokens.length) return 0;

  return 50 + matchedScores.reduce((sum, score) => sum + score, 0);
}

function recentFoodIds(usageStats: Map<string, FoodUsageStat>): Set<string> {
  return new Set(
    [...usageStats.entries()]
      .filter(([, stat]) => stat.lastUsed)
      .sort((a, b) => (b[1].lastUsed ?? '').localeCompare(a[1].lastUsed ?? ''))
      .slice(0, RECENT_SEARCH_RESULT_LIMIT)
      .map(([foodId]) => foodId)
  );
}

export function rankFoods(
  foods: Food[],
  usageStats: Map<string, FoodUsageStat>,
  query = '',
  userCountryCode?: string | null
): Food[] {
  const recentIds = recentFoodIds(usageStats);
  const normalizedQuery = normaliseSearchText(query);

  return [...foods].sort((a, b) => {
    const aRelevance = computeKeywordRelevance(a, query);
    const bRelevance = computeKeywordRelevance(b, query);
    const aExact = normalizedQuery !== '' && normaliseSearchText(a.name) === normalizedQuery;
    const bExact = normalizedQuery !== '' && normaliseSearchText(b.name) === normalizedQuery;
    if (aExact !== bExact) return aExact ? -1 : 1;

    const aRecent = normalizedQuery !== '' && recentIds.has(a.id);
    const bRecent = normalizedQuery !== '' && recentIds.has(b.id);
    if (aRecent !== bRecent) return aRecent ? -1 : 1;

    const relevanceDiff =
      bRelevance +
      computeCountryBoost(b, userCountryCode) -
      (aRelevance + computeCountryBoost(a, userCountryCode));
    if (relevanceDiff !== 0) return relevanceDiff;

    const qualityDiff = foodQualityRank(a) - foodQualityRank(b);
    if (qualityDiff !== 0) return qualityDiff;

    const aHasBrand = hasBrand(a);
    const bHasBrand = hasBrand(b);
    if (aHasBrand !== bHasBrand) return aHasBrand ? -1 : 1;

    const usageDiff =
      computeFoodScore(usageStats.get(b.id)) - computeFoodScore(usageStats.get(a.id));
    return usageDiff !== 0 ? usageDiff : a.name.localeCompare(b.name);
  });
}
