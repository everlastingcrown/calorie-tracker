import type { DiaryEntry, Food, Target } from '@/types';

export type PlanningPromptDetail = 'summary' | 'standard' | 'detailed';

export const PLANNING_PROMPT_DETAIL_OPTIONS: Array<{
  value: PlanningPromptDetail;
  label: string;
  description: string;
  days: number;
}> = [
  {
    value: 'summary',
    label: 'Summary',
    description: 'Recent 7 days and concise recommendations',
    days: 7,
  },
  {
    value: 'standard',
    label: 'Standard',
    description: 'Recent 14 days and a practical plan',
    days: 14,
  },
  {
    value: 'detailed',
    label: 'Detailed',
    description: 'Recent 30 days and an in-depth plan',
    days: 30,
  },
];

interface BuildPlanningPromptInput {
  detail: PlanningPromptDetail;
  entries: DiaryEntry[];
  foods: Food[];
  targetsByDate: Map<string, Target | null>;
  enabledDataSources: string[];
}

const MEAL_LABELS: Record<DiaryEntry['mealType'], string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

function formatNumber(value: number): string {
  return Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1);
}

function escapeTableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function formatMacroTargets(target: Target | null): string {
  if (!target) return 'Not set';

  if (target.macroTargetMode === 'percentage') {
    const values = [
      target.proteinPercent == null ? null : `P ${formatNumber(target.proteinPercent)}%`,
      target.carbsPercent == null ? null : `C ${formatNumber(target.carbsPercent)}%`,
      target.fatPercent == null ? null : `F ${formatNumber(target.fatPercent)}%`,
    ].filter(Boolean);
    return values.length > 0 ? values.join(', ') : 'Not set';
  }

  const values = [
    target.proteinG == null ? null : `P ${formatNumber(target.proteinG)}g`,
    target.carbsG == null ? null : `C ${formatNumber(target.carbsG)}g`,
    target.fatG == null ? null : `F ${formatNumber(target.fatG)}g`,
  ].filter(Boolean);
  return values.length > 0 ? values.join(', ') : 'Not set';
}

function formatTargetAndBaseline(target: Target | null): string {
  if (!target) return 'Not set';
  const baseline = target.maintenanceCalories ?? target.calories;
  return `${formatNumber(target.calories)} / ${formatNumber(baseline)} kcal`;
}

function formatMeals(entries: DiaryEntry[], foodsById: Map<string, Food>): string {
  return (Object.keys(MEAL_LABELS) as DiaryEntry['mealType'][])
    .flatMap((mealType) => {
      const mealItems = entries
        .filter((entry) => entry.mealType === mealType)
        .map((entry) => {
          const food = foodsById.get(entry.foodId);
          const name = food?.name ?? 'Unknown food';
          const calories = food ? Math.round((food.caloriesPer100g * entry.quantityG) / 100) : null;
          return `${name} (${formatNumber(entry.quantityG)}g${
            calories === null ? '' : `, ${calories} kcal`
          })`;
        });
      return mealItems.length > 0 ? [`${MEAL_LABELS[mealType]}: ${mealItems.join(', ')}`] : [];
    })
    .join('; ');
}

function responseInstruction(detail: PlanningPromptDetail): string {
  switch (detail) {
    case 'summary':
      return 'Keep the response concise: identify the most important patterns and give 3-5 practical recommendations.';
    case 'detailed':
      return 'Give an in-depth analysis of patterns, trade-offs, and uncertainty, followed by a detailed 7-day plan with practical meal ideas.';
    default:
      return 'Give a practical analysis of the main patterns, then propose a realistic 7-day plan with actionable meal ideas.';
  }
}

export function buildPlanningPrompt({
  detail,
  entries,
  foods,
  targetsByDate,
  enabledDataSources,
}: BuildPlanningPromptInput): string {
  const foodsById = new Map(foods.map((food) => [food.id, food]));
  const entriesByDate = new Map<string, DiaryEntry[]>();
  for (const entry of entries) {
    entriesByDate.set(entry.date, [...(entriesByDate.get(entry.date) ?? []), entry]);
  }

  const rows = [...entriesByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayEntries]) => {
      const totalCalories = dayEntries.reduce((sum, entry) => {
        const food = foodsById.get(entry.foodId);
        return sum + (food ? Math.round((food.caloriesPer100g * entry.quantityG) / 100) : 0);
      }, 0);
      return `| ${date} | ${totalCalories} kcal | ${formatTargetAndBaseline(
        targetsByDate.get(date) ?? null
      )} | ${formatMacroTargets(targetsByDate.get(date) ?? null)} | ${escapeTableCell(
        formatMeals(dayEntries, foodsById)
      )} |`;
    });

  const historyTable =
    rows.length > 0
      ? [
          '| Date | Total cals | Target / baseline | Macro targets | Meals logged |',
          '| --- | ---: | --- | --- | --- |',
          ...rows,
        ].join('\n')
      : 'No meals were logged in the selected recent period.';

  const sources =
    enabledDataSources.length > 0
      ? enabledDataSources.map((source) => `- ${source}`).join('\n')
      : '- User-created foods only';

  return [
    'I want help interpreting my calorie-tracking history and planning what to eat next.',
    '',
    'Recent tracked days:',
    historyTable,
    '',
    'Food data sources available in my calorie-tracking app:',
    sources,
    '',
    'Please analyse the history for useful patterns and recommend foods that I can look up in the listed data sources. Account for the calorie target, maintenance baseline, macro targets, and the meals I actually log. Do not invent certainty where the data is incomplete.',
    responseInstruction(detail),
    '',
    'Important disclaimer: You are a third-party Chatbot, not part of the calorie-tracking app. Any health, nutrition, or medical advice in your response is yours, not the app’s. This prompt is for general information only and is not a substitute for advice from a qualified health professional.',
  ].join('\n');
}
