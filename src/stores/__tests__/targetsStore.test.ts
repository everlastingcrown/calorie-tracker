import type { Target } from '@/types';

const mockTargetRows: Target[] = [];

jest.mock('@/db/database', () => ({
  getDatabase: jest.fn(() => ({
    runSync: jest.fn((_sql: string, params: unknown[]) => {
      mockTargetRows.push({
        id: params[0] as string,
        calories: params[1] as number,
        baseCalories: params[2] as number | null,
        activityLevel: params[3] as Target['activityLevel'],
        weightGoal: params[4] as Target['weightGoal'],
        weeklyRateKg: params[5] as number | null,
        maintenanceCalories: params[6] as number | null,
        goalAdjustmentCalories: params[7] as number,
        macroTargetMode: params[8] as Target['macroTargetMode'],
        macroProfile: params[9] as Target['macroProfile'],
        macroApproach: params[10] as Target['macroApproach'],
        bodyWeightKg: params[11] as number | null,
        proteinGPerKg: params[12] as number | null,
        carbsGPerKg: params[13] as number | null,
        fatGPerKg: params[14] as number | null,
        proteinG: params[15] as number | null,
        carbsG: params[16] as number | null,
        fatG: params[17] as number | null,
        proteinPercent: params[18] as number | null,
        carbsPercent: params[19] as number | null,
        fatPercent: params[20] as number | null,
        effectiveFrom: params[21] as string,
      });
    }),
    getFirstSync: jest.fn((_sql: string, params: unknown[]) => {
      const date = params[0] as string;
      const target = mockTargetRows
        .map((item, rowid) => ({ item, rowid }))
        .filter(({ item }) => item.effectiveFrom <= date)
        .sort(
          (a, b) => b.item.effectiveFrom.localeCompare(a.item.effectiveFrom) || b.rowid - a.rowid
        )[0]?.item;

      return target
        ? {
            id: target.id,
            calories: target.calories,
            base_calories: target.baseCalories ?? null,
            activity_level: target.activityLevel ?? 'none',
            weight_goal: target.weightGoal ?? 'maintain',
            weekly_rate_kg: target.weeklyRateKg ?? null,
            maintenance_calories: target.maintenanceCalories ?? null,
            goal_adjustment_calories: target.goalAdjustmentCalories ?? 0,
            macro_target_mode: target.macroTargetMode ?? 'grams',
            macro_profile: target.macroProfile ?? 'standard',
            macro_approach: target.macroApproach ?? 'percentage',
            body_weight_kg: target.bodyWeightKg ?? null,
            protein_g_per_kg: target.proteinGPerKg ?? null,
            carbs_g_per_kg: target.carbsGPerKg ?? null,
            fat_g_per_kg: target.fatGPerKg ?? null,
            protein_g: target.proteinG,
            carbs_g: target.carbsG,
            fat_g: target.fatG,
            protein_percent: target.proteinPercent ?? null,
            carbs_percent: target.carbsPercent ?? null,
            fat_percent: target.fatPercent ?? null,
            effective_from: target.effectiveFrom,
          }
        : null;
    }),
    getAllSync: jest.fn(() =>
      mockTargetRows.map((target) => ({
        id: target.id,
        calories: target.calories,
        base_calories: target.baseCalories ?? null,
        activity_level: target.activityLevel ?? 'none',
        weight_goal: target.weightGoal ?? 'maintain',
        weekly_rate_kg: target.weeklyRateKg ?? null,
        maintenance_calories: target.maintenanceCalories ?? null,
        goal_adjustment_calories: target.goalAdjustmentCalories ?? 0,
        macro_target_mode: target.macroTargetMode ?? 'grams',
        macro_profile: target.macroProfile ?? 'standard',
        macro_approach: target.macroApproach ?? 'percentage',
        body_weight_kg: target.bodyWeightKg ?? null,
        protein_g_per_kg: target.proteinGPerKg ?? null,
        carbs_g_per_kg: target.carbsGPerKg ?? null,
        fat_g_per_kg: target.fatGPerKg ?? null,
        protein_g: target.proteinG,
        carbs_g: target.carbsG,
        fat_g: target.fatG,
        protein_percent: target.proteinPercent ?? null,
        carbs_percent: target.carbsPercent ?? null,
        fat_percent: target.fatPercent ?? null,
        effective_from: target.effectiveFrom,
      }))
    ),
  })),
}));

jest.mock('@/services/widget/CalorieWidget', () => ({
  refreshAndroidCalorieWidget: jest.fn(),
}));

const mockRefreshBurnData = jest.fn();
jest.mock('@/stores/burnStore', () => ({
  useBurnStore: {
    getState: jest.fn(() => ({ refreshAfterExternalMutation: mockRefreshBurnData })),
  },
}));

import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import { clearWebTargetsForTests, saveWebTarget } from '../webTargets';
import { useTargetsStore } from '../targetsStore';

function target(id: string, effectiveFrom: string, calories = 2100): Target {
  return {
    id,
    calories,
    baseCalories: null,
    activityLevel: 'none',
    weightGoal: 'maintain',
    weeklyRateKg: null,
    maintenanceCalories: null,
    goalAdjustmentCalories: 0,
    macroTargetMode: 'grams',
    macroProfile: 'standard',
    proteinG: null,
    macroApproach: 'percentage',
    bodyWeightKg: null,
    proteinGPerKg: null,
    carbsGPerKg: null,
    fatGPerKg: null,
    carbsG: null,
    fatG: null,
    proteinPercent: null,
    carbsPercent: null,
    fatPercent: null,
    effectiveFrom,
  };
}

describe('targetsStore web persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTargetRows.length = 0;
    installMockLocalStorage();
    globalThis.localStorage.clear();
    useTargetsStore.setState({
      currentTarget: null,
      currentTargetDate: null,
      hasAnyTarget: false,
      targetCache: {},
      targetRevision: 0,
    });
  });

  it('loads the current persisted web target after the store module is reloaded', () => {
    clearWebTargetsForTests();
    saveWebTarget(target('old', '2026-04-01', 1900));
    saveWebTarget(target('current', '2026-04-14', 2200));
    saveWebTarget(target('future', '2026-05-01', 2400));

    jest.resetModules();
    const reloaded = require('../webTargets') as typeof import('../webTargets');

    expect(reloaded.findCurrentWebTarget('2026-04-20')).toEqual(
      target('current', '2026-04-14', 2200)
    );
  });

  it('keeps the loaded past-date target after saving a newer target', () => {
    mockTargetRows.push(target('past', '2026-04-01', 1900));

    useTargetsStore.getState().loadCurrentTarget('2026-04-10');
    useTargetsStore.getState().saveTarget(target('today', '2026-05-01', 2400));

    expect(useTargetsStore.getState().currentTarget).toEqual(target('past', '2026-04-01', 1900));
  });

  it('signals every consumer and refreshes target-derived burn totals after saving', () => {
    const firstConsumer = jest.fn();
    const secondConsumer = jest.fn();
    const unsubscribeFirst = useTargetsStore.subscribe((state, previousState) => {
      if (state.targetRevision !== previousState.targetRevision) firstConsumer(state.currentTarget);
    });
    const unsubscribeSecond = useTargetsStore.subscribe((state, previousState) => {
      if (state.targetRevision !== previousState.targetRevision)
        secondConsumer(state.currentTarget);
    });

    const updated = target('updated', '2026-05-01', 2400);
    useTargetsStore.getState().saveTarget(updated);

    expect(useTargetsStore.getState().targetRevision).toBe(1);
    expect(mockRefreshBurnData).toHaveBeenCalledTimes(1);
    expect(firstConsumer).toHaveBeenCalledWith(updated);
    expect(secondConsumer).toHaveBeenCalledWith(updated);
    unsubscribeFirst();
    unsubscribeSecond();
  });

  it('tracks whether any target exists for first-run setup gating', () => {
    mockTargetRows.push(target('future', '2026-06-01', 2400));

    useTargetsStore.getState().loadCurrentTarget('2026-05-01');

    expect(useTargetsStore.getState().currentTarget).toBeNull();
    expect(useTargetsStore.getState().hasAnyTarget).toBe(true);
  });

  it('prefetches a target without changing the current target date', () => {
    mockTargetRows.push(target('current', '2026-04-14', 2200));
    useTargetsStore.setState({
      currentTarget: null,
      currentTargetDate: '2026-04-10',
      hasAnyTarget: true,
      targetCache: {},
    });

    useTargetsStore.getState().prefetchCurrentTarget('2026-04-20');

    expect(useTargetsStore.getState().currentTarget).toBeNull();
    expect(useTargetsStore.getState().currentTargetDate).toBe('2026-04-10');

    useTargetsStore.getState().loadCurrentTarget('2026-04-20');

    expect(useTargetsStore.getState().currentTarget).toEqual(target('current', '2026-04-14', 2200));
    expect(useTargetsStore.getState().currentTargetDate).toBe('2026-04-20');
  });

  it('reads a historical target without changing the displayed target', () => {
    const historical = target('historical', '2026-04-01', 1900);
    const displayed = target('displayed', '2026-04-20', 2200);
    mockTargetRows.push(historical, displayed);
    useTargetsStore.setState({
      currentTarget: displayed,
      currentTargetDate: '2026-04-25',
    });

    expect(useTargetsStore.getState().getTargetForDate('2026-04-10')).toEqual(historical);
    expect(useTargetsStore.getState().currentTarget).toEqual(displayed);
    expect(useTargetsStore.getState().currentTargetDate).toBe('2026-04-25');
  });
});
