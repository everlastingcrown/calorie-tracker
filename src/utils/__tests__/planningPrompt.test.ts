import type { DiaryEntry, Food, Target } from '@/types';
import { buildPlanningPrompt } from '../planningPrompt';

const foods: Food[] = [
  {
    id: 'oats',
    name: 'Oats | berries',
    caloriesPer100g: 200,
    proteinPer100g: 10,
    carbsPer100g: 30,
    fatPer100g: 5,
    servingSizeG: null,
    barcode: null,
    source: 'usda',
    createdAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 'yoghurt',
    name: 'Brand yoghurt',
    caloriesPer100g: 100,
    proteinPer100g: 8,
    carbsPer100g: 10,
    fatPer100g: 2,
    servingSizeG: null,
    barcode: null,
    source: 'branded_database',
    createdAt: '2026-07-01T00:00:00.000Z',
  },
];

const entries: DiaryEntry[] = [
  {
    id: 'breakfast',
    foodId: 'oats',
    date: '2026-07-29',
    mealType: 'breakfast',
    quantityG: 100,
    createdAt: '2026-07-29T08:00:00.000Z',
  },
  {
    id: 'snack',
    foodId: 'yoghurt',
    date: '2026-07-29',
    mealType: 'snack',
    quantityG: 150,
    createdAt: '2026-07-29T15:00:00.000Z',
  },
];

const target: Target = {
  id: 'target',
  calories: 1800,
  maintenanceCalories: 2200,
  macroTargetMode: 'grams',
  proteinG: 140,
  carbsG: 180,
  fatG: 60,
  effectiveFrom: '2026-07-01',
};

describe('buildPlanningPrompt', () => {
  it('includes recent calories, targets, individual meals, sources, instructions, and disclaimer', () => {
    const prompt = buildPlanningPrompt({
      detail: 'standard',
      entries,
      foods,
      targetsByDate: new Map([['2026-07-29', target]]),
      enabledDataSources: [
        'USDA FoodData Central (bundled offline foods)',
        'Australia branded database (Open Food Facts, 50,000 foods installed offline)',
      ],
    });

    expect(prompt).toContain(
      '| Date | Total cals | Target / baseline | Macro targets | Meals logged |'
    );
    expect(prompt).toContain(
      '| 2026-07-29 | 350 kcal | 1800 / 2200 kcal | P 140g, C 180g, F 60g |'
    );
    expect(prompt).toContain('Breakfast: Oats \\| berries (100g, 200 kcal)');
    expect(prompt).toContain('Snacks: Brand yoghurt (150g, 150 kcal)');
    expect(prompt).toContain('USDA FoodData Central');
    expect(prompt).toContain('Australia branded database (Open Food Facts');
    expect(prompt).toContain('recommend foods that I can look up in the listed data sources');
    expect(prompt).toContain('third-party Chatbot');
    expect(prompt).toContain('health, nutrition, or medical advice');
    expect(prompt).toContain('not the app’s');
  });

  it('changes the requested response depth while keeping tracked meals in every level', () => {
    const input = {
      entries,
      foods,
      targetsByDate: new Map([['2026-07-29', target]]),
      enabledDataSources: ['USDA FoodData Central'],
    };

    const summary = buildPlanningPrompt({ ...input, detail: 'summary' });
    const detailed = buildPlanningPrompt({ ...input, detail: 'detailed' });

    expect(summary).toContain('Keep the response concise');
    expect(detailed).toContain('Give an in-depth analysis');
    expect(summary).toContain('Brand yoghurt');
    expect(detailed).toContain('Brand yoghurt');
  });

  it('handles a recent period with no logged meals', () => {
    const prompt = buildPlanningPrompt({
      detail: 'summary',
      entries: [],
      foods: [],
      targetsByDate: new Map(),
      enabledDataSources: [],
    });

    expect(prompt).toContain('No meals were logged in the selected recent period.');
    expect(prompt).toContain('User-created foods only');
  });
});
