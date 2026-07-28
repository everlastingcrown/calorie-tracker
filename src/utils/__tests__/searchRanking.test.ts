import {
  computeCountryBoost,
  computeFoodScore,
  computeKeywordRelevance,
  rankFoods,
} from '../searchRanking';
import type { FoodUsageStat } from '../searchRanking';
import type { Food } from '@/types';

function makeFood(id: string, name: string, overrides: Partial<Food> = {}): Food {
  return {
    id,
    name,
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: null,
    barcode: null,
    source: 'user',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('computeFoodScore', () => {
  it('returns 0 for undefined stat', () => {
    expect(computeFoodScore(undefined)).toBe(0);
  });

  it('returns 0 when useCount is 0', () => {
    const stat: FoodUsageStat = { useCount: 0, lastUsed: '2026-05-16T00:00:00.000Z' };
    expect(computeFoodScore(stat)).toBe(0);
  });

  it('returns 0 when lastUsed is null', () => {
    const stat: FoodUsageStat = { useCount: 5, lastUsed: null };
    expect(computeFoodScore(stat)).toBe(0);
  });

  it('returns useCount for an item used today', () => {
    const now = new Date().toISOString();
    const stat: FoodUsageStat = { useCount: 4, lastUsed: now };
    const score = computeFoodScore(stat);
    // recencyFactor ≈ 1 / (1 + 0/7) = 1, so score ≈ 4
    expect(score).toBeCloseTo(4, 0);
  });

  it('returns half the useCount for an item last used 7 days ago', () => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const stat: FoodUsageStat = { useCount: 10, lastUsed: sevenDaysAgo };
    const score = computeFoodScore(stat);
    // recencyFactor = 1 / (1 + 7/7) = 0.5, so score = 5
    expect(score).toBeCloseTo(5, 0);
  });

  it('higher use count scores higher when recency is equal', () => {
    const now = new Date().toISOString();
    const statA: FoodUsageStat = { useCount: 10, lastUsed: now };
    const statB: FoodUsageStat = { useCount: 3, lastUsed: now };
    expect(computeFoodScore(statA)).toBeGreaterThan(computeFoodScore(statB));
  });

  it('more recent item scores higher than stale item with same use count', () => {
    const now = new Date().toISOString();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const statRecent: FoodUsageStat = { useCount: 5, lastUsed: now };
    const statStale: FoodUsageStat = { useCount: 5, lastUsed: thirtyDaysAgo };
    expect(computeFoodScore(statRecent)).toBeGreaterThan(computeFoodScore(statStale));
  });
});

describe('rankFoods', () => {
  const chicken = makeFood('a', 'Chicken Breast');
  const yoghurt = makeFood('b', 'Yoghurt');
  const rice = makeFood('c', 'Rice');

  it('places unlogged foods after logged ones', () => {
    const now = new Date().toISOString();
    const stats = new Map([['a', { useCount: 3, lastUsed: now }]]);
    const ranked = rankFoods([rice, yoghurt, chicken], stats);
    expect(ranked[0].id).toBe('a'); // chicken has score > 0
    // rice and yoghurt both score 0, alphabetical order applies
    expect(ranked[1].id).toBe('c'); // Rice before Yoghurt
    expect(ranked[2].id).toBe('b');
  });

  it('sorts by score descending', () => {
    const now = new Date().toISOString();
    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const stats = new Map([
      ['a', { useCount: 10, lastUsed: now }],
      ['b', { useCount: 10, lastUsed: sevenDaysAgo }],
    ]);
    const ranked = rankFoods([yoghurt, chicken], stats);
    expect(ranked[0].id).toBe('a'); // chicken: higher recency
    expect(ranked[1].id).toBe('b');
  });

  it('falls back to alphabetical order for equal scores', () => {
    const stats = new Map<string, FoodUsageStat>();
    const ranked = rankFoods([rice, yoghurt, chicken], stats);
    expect(ranked.map((f) => f.name)).toEqual(['Chicken Breast', 'Rice', 'Yoghurt']);
  });

  it('does not mutate the input array', () => {
    const foods = [rice, chicken];
    const stats = new Map([['a', { useCount: 5, lastUsed: new Date().toISOString() }]]);
    rankFoods(foods, stats);
    expect(foods[0].id).toBe('c'); // original order preserved
  });

  it('ranks exact matches above prefix and substring matches', () => {
    const exact = makeFood('exact', 'Apple');
    const prefix = makeFood('prefix', 'Apple slices');
    const substring = makeFood('substring', 'Green apple');
    const stats = new Map([
      ['substring', { useCount: 20, lastUsed: new Date().toISOString() }],
      ['prefix', { useCount: 10, lastUsed: new Date().toISOString() }],
    ]);

    const ranked = rankFoods([substring, prefix, exact], stats, 'apple');

    expect(ranked.map((food) => food.id)).toEqual(['exact', 'prefix', 'substring']);
  });

  it('uses usage score as the tie-breaker for the same match quality', () => {
    const now = new Date().toISOString();
    const frequent = makeFood('frequent', 'Apple slices');
    const unused = makeFood('unused', 'Apple sauce');
    const stats = new Map([['frequent', { useCount: 5, lastUsed: now }]]);

    const ranked = rankFoods([unused, frequent], stats, 'apple');

    expect(ranked.map((food) => food.id)).toEqual(['frequent', 'unused']);
  });

  it('promotes a recent moderate match above a slightly stronger non-recent match', () => {
    const recentSubstring = makeFood('recent', 'Green apple');
    const unusedPrefix = makeFood('unused', 'Apple slices');
    const stats = new Map([['recent', { useCount: 1, lastUsed: new Date().toISOString() }]]);

    const ranked = rankFoods([unusedPrefix, recentSubstring], stats, 'apple');

    expect(ranked.map((food) => food.id)).toEqual(['recent', 'unused']);
  });

  it('bounds recent-result promotion to the 20 most recently used foods', () => {
    const olderUsed = makeFood('older', 'Green apple');
    const unused = makeFood('unused', 'Apple slices');
    const stats = new Map<string, FoodUsageStat>([
      ['older', { useCount: 1, lastUsed: '2026-01-01T00:00:00.000Z' }],
      ...Array.from(
        { length: 20 },
        (_, index) =>
          [
            `newer-${index}`,
            {
              useCount: 1,
              lastUsed: `2026-02-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`,
            },
          ] as [string, FoodUsageStat]
      ),
    ]);

    const ranked = rankFoods([unused, olderUsed], stats, 'apple');

    expect(ranked.map((food) => food.id)).toEqual(['unused', 'older']);
  });

  it('preserves relevance ordering among foods outside the recent window', () => {
    const prefix = makeFood('prefix', 'Apple slices');
    const substring = makeFood('substring', 'Green apple');

    const ranked = rankFoods([substring, prefix], new Map(), 'apple');

    expect(ranked.map((food) => food.id)).toEqual(['prefix', 'substring']);
  });

  it('boosts same-country foods ahead of otherwise equivalent countryless and other-country foods', () => {
    const local = makeFood('local', 'Protein bar', {
      source: 'branded_database',
      countryCode: 'AU',
    });
    const generic = makeFood('generic', 'Protein bar', { source: 'usda', countryCode: null });
    const otherCountry = makeFood('other', 'Protein bar', {
      source: 'branded_database',
      countryCode: 'US',
    });

    const ranked = rankFoods([generic, otherCountry, local], new Map(), 'protein bar', 'au');

    expect(ranked.map((food) => food.id)).toEqual(['local', 'generic', 'other']);
  });

  it('keeps stronger keyword matches ahead of boosted same-country prefix matches', () => {
    const exactOtherCountry = makeFood('exact', 'Apple', {
      source: 'usda',
      countryCode: 'US',
    });
    const localPrefix = makeFood('local-prefix', 'Apple slices', {
      source: 'afcd',
      countryCode: 'AU',
    });

    const ranked = rankFoods([localPrefix, exactOtherCountry], new Map(), 'apple', 'AU');

    expect(ranked.map((food) => food.id)).toEqual(['exact', 'local-prefix']);
  });

  it('ranks the higher-quality branded Open Food Facts nut bar first without hiding either row', () => {
    const hillcrest = makeFood(
      'openfoodfacts-4088700238523',
      'NUT BARS ALMONDS, CASHEWS & CRANBERRIES',
      {
        source: 'openfoodfacts',
        brandName: 'Hillcrest',
        barcode: '4088700238523',
        quality: 'high',
      }
    );
    const unbranded = makeFood(
      'openfoodfacts-26329260',
      'NUT BARS ALMONDS, CASHEWS & CRANBERRIES',
      {
        source: 'openfoodfacts',
        brandName: null,
        barcode: '26329260',
        quality: 'low',
      }
    );

    const ranked = rankFoods(
      [unbranded, hillcrest],
      new Map(),
      'NUT BARS ALMONDS, CASHEWS & CRANBERRIES'
    );

    expect(ranked.map((food) => food.id)).toEqual([
      'openfoodfacts-4088700238523',
      'openfoodfacts-26329260',
    ]);
    expect(ranked).toHaveLength(2);
  });

  it('uses source-authored quality generically for another duplicate pair', () => {
    const lowQuality = makeFood('low', 'Fruit and nut bar', {
      source: 'openfoodfacts',
      brandName: 'Value Foods',
      quality: 'low',
    });
    const highQuality = makeFood('high', 'Fruit and nut bar', {
      source: 'openfoodfacts',
      brandName: 'Orchard Foods',
      quality: 'high',
    });

    const ranked = rankFoods([lowQuality, highQuality], new Map(), 'fruit and nut bar');

    expect(ranked.map((food) => food.id)).toEqual(['high', 'low']);
  });

  it('prefers a populated brand when relevance and quality are otherwise equal', () => {
    const unbranded = makeFood('unbranded', 'Crunchy peanut bar', {
      source: 'openfoodfacts',
      quality: 'medium',
    });
    const branded = makeFood('branded', 'Crunchy peanut bar', {
      source: 'openfoodfacts',
      brandName: 'Acme',
      quality: 'medium',
    });

    expect(rankFoods([unbranded, branded], new Map(), 'crunchy peanut bar')).toEqual([
      branded,
      unbranded,
    ]);
  });
});

describe('computeCountryBoost', () => {
  it('returns a strong boost only when the food and user country codes match', () => {
    expect(computeCountryBoost(makeFood('a', 'Apple', { countryCode: 'AU' }), 'au')).toBe(50);
    expect(computeCountryBoost(makeFood('b', 'Apple', { countryCode: 'US' }), 'AU')).toBe(0);
    expect(computeCountryBoost(makeFood('c', 'Apple', { countryCode: null }), 'AU')).toBe(0);
    expect(computeCountryBoost(makeFood('d', 'Apple', { countryCode: 'AU' }), null)).toBe(0);
  });
});

describe('computeKeywordRelevance', () => {
  it('scores exact, prefix, and substring matches in descending order', () => {
    expect(computeKeywordRelevance(makeFood('a', 'Apple'), 'apple')).toBeGreaterThan(
      computeKeywordRelevance(makeFood('b', 'Apple slices'), 'apple')
    );
    expect(computeKeywordRelevance(makeFood('b', 'Apple slices'), 'apple')).toBeGreaterThan(
      computeKeywordRelevance(makeFood('c', 'Green apple'), 'apple')
    );
  });

  it('matches separate query keywords when the full phrase is not contiguous', () => {
    expect(
      computeKeywordRelevance(makeFood('a', 'Greek yoghurt with berries'), 'greek berries')
    ).toBeGreaterThan(0);
  });

  it('treats comma-separated food names as exact phrase matches', () => {
    expect(computeKeywordRelevance(makeFood('a', 'Chicken, breast'), 'chicken breast')).toBe(300);
  });

  it('matches minor typos in name tokens', () => {
    expect(computeKeywordRelevance(makeFood('a', 'Greek yoghurt'), 'grek yogrt')).toBeGreaterThan(
      0
    );
  });

  it('matches brand, barcode, and serving description attributes', () => {
    const food = makeFood('a', 'Breakfast cereal', {
      brandName: 'Acme Pantry',
      barcode: '012345678905',
      servingDescription: '1 cup',
    });

    expect(computeKeywordRelevance(food, 'acme')).toBeGreaterThan(0);
    expect(computeKeywordRelevance(food, '012345678905')).toBeGreaterThan(0);
    expect(computeKeywordRelevance(food, 'cup')).toBeGreaterThan(0);
  });
});
