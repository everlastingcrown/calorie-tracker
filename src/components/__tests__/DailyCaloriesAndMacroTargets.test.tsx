import React from 'react';
import type { ReactElement } from 'react';
import { Modal } from 'react-native';
import { CALORIE_TARGET_CALCULATOR_DISCLAIMER_TEXT } from '@/utils/calorieTargetDisclaimer';
import type { Target } from '@/types';

let mockCurrentTarget: Target | null = null;
import { DailyCaloriesAndMacroTargets } from '../DailyCaloriesAndMacroTargets';
import { UnifiedTargetCalculator } from '../UnifiedTargetCalculator';
import { CalorieTargetCalculator } from '../CalorieTargetCalculator';

let mockDisclaimerAccepted = true;
const mockAcceptDisclaimer = jest.fn();
const mockSave = jest.fn();
const mockSetCalories = jest.fn();
const mockSaveDraft = jest.fn();
const mockMarkSaved = jest.fn();
const mockState: unknown[] = [];
let mockStateIndex = 0;
const mockEditor = {
  calories: '2000',
  approach: 'grams',
  percentages: null,
  bodyWeight: '',
  bodyweightMacros: { protein: '', carbs: '', fat: '' },
  macros: { protein: '120', carbs: '250', fat: '60' },
  profile: 'custom',
  reset: jest.fn(),
  syncBodyWeight: jest.fn(),
  setCalories: mockSetCalories,
  macroCalories: 2020,
  isDirty: false,
  markSaved: mockMarkSaved,
};
const mockDraft = {
  metric: { weight: '', heightCm: '', heightFt: '', heightIn: '', weeklyRate: '' },
  imperial: { weight: '', heightCm: '', heightFt: '', heightIn: '', weeklyRate: '' },
  age: '',
  sex: 'male',
  activity: 'none',
  goal: 'maintain',
};

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useEffect: () => undefined,
  useRef: (initial: unknown) => ({ current: initial }),
  useState: (initial: unknown) => {
    const index = mockStateIndex++;
    if (!(index in mockState))
      mockState[index] = typeof initial === 'function' ? initial() : initial;
    return [
      mockState[index],
      (value: unknown) => {
        mockState[index] = value;
      },
    ];
  },
}));
jest.mock('@/hooks/useMacroTargetEditor', () => ({ useMacroTargetEditor: () => mockEditor }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));
jest.mock('@/stores/preferencesStore', () => ({
  usePreferencesStore: (selector: (state: unknown) => unknown) =>
    selector({ preferences: { units: 'imperial', measurementSystem: 'metric' } }),
  preferredEnergyInputToKcal: (value: number) => value,
  formatEnergyInputValue: (value: number) => String(value),
  formatEnergy: (value: number) => `${value} kcal`,
  energyUnitLabel: () => 'kcal',
}));
jest.mock('@/stores/targetsStore', () => ({
  useTargetsStore: (selector: (state: unknown) => unknown) =>
    selector({
      currentTarget: mockCurrentTarget,
      loadCurrentTarget: jest.fn(),
      targetInputDraft: null,
      setTargetInputDraft: jest.fn(),
      clearTargetInputDraft: jest.fn(),
    }),
}));
jest.mock('@/stores/userProfileStore', () => ({
  useUserProfileStore: (selector: (state: unknown) => unknown) =>
    selector({ profile: null, loadProfile: jest.fn(), setBodyWeightKg: jest.fn() }),
}));
jest.mock('@/stores/calorieTargetCalculatorStore', () => ({
  createEmptyCalorieTargetCalculatorDraft: () => mockDraft,
  useCalorieTargetCalculatorStore: (selector: (state: unknown) => unknown) =>
    selector({
      draft: mockDraft,
      loadDraft: jest.fn(),
      saveDraftNow: mockSaveDraft,
      disclaimerAccepted: mockDisclaimerAccepted,
      acceptDisclaimer: mockAcceptDisclaimer,
    }),
}));
jest.mock('@/utils/saveUnifiedTarget', () => ({
  saveUnifiedTarget: (...args: unknown[]) => mockSave(...args),
}));

interface TestProps {
  children?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  editor?: unknown;
  onOpenCalculator?: () => void;
  onApplyMacros?: () => void;
  onSave?: () => void;
  onApply?: (result: {
    bmr: number;
    tdee: number;
    dailyAdjustment: number;
    targetCalories: number;
    direction: 'maintain';
  }) => void;
  onDraftChange?: (draft: typeof mockDraft) => void;
  baseTargetOnly?: boolean;
  saveInputsOnly?: boolean;
  visible?: boolean;
  calorieValidationMessage?: string | null;
  saveDisabled?: boolean;
  finalCalories?: string | null;
  finalMacros?: { protein: number | null; carbs: number | null; fat: number | null } | null;
}

function findComponent(
  tree: ReactElement<TestProps>,
  component: unknown
): ReactElement<TestProps> | null {
  if (tree.type === component) return tree;
  for (const child of React.Children.toArray(tree.props.children) as ReactElement<TestProps>[]) {
    if (React.isValidElement(child)) {
      const found = findComponent(child, component);
      if (found) return found;
    }
  }
  return null;
}

const styles = {
  cardStyle: { backgroundColor: '#fff', borderColor: '#ddd' },
  cardTitleStyle: { color: '#111' },
  inputStyle: { backgroundColor: '#fff', color: '#111' },
  labelStyle: { color: '#555' },
  sectionTitleStyle: { color: '#111' },
};

describe.each([false, true])('DailyCaloriesAndMacroTargets onboarding=%s', (onboarding) => {
  beforeEach(() => {
    mockDisclaimerAccepted = true;
    mockAcceptDisclaimer.mockReset();
    mockCurrentTarget = null;
    mockEditor.calories = '2000';
    mockEditor.macros.protein = '120';
    mockSave.mockClear();
    mockSetCalories.mockClear();
    mockSaveDraft.mockClear();
    mockMarkSaved.mockClear();
    mockState.length = 0;
    mockStateIndex = 0;
  });

  const renderSurface = () => {
    mockStateIndex = 0;
    return DailyCaloriesAndMacroTargets({ ...styles, onboarding }) as ReactElement<TestProps>;
  };

  it.each([false, true])(
    'opens the disclaimer without saving or accepting (accepted=%s)',
    (accepted) => {
      mockDisclaimerAccepted = accepted;
      const tree = renderSurface();
      const link = findButton(tree, 'Disclaimer');
      expect(link?.props).toMatchObject({ accessibilityRole: 'link' });
      expect(findComponent(tree, Modal)?.props.visible).toBe(false);
      link?.props.onPress?.();
      const opened = renderSurface();
      expect(findComponent(opened, Modal)?.props.visible).toBe(true);
      expect(JSON.stringify(findComponent(opened, Modal))).toContain(
        CALORIE_TARGET_CALCULATOR_DISCLAIMER_TEXT
      );
      expect(findButton(opened, 'Accept calorie targets disclaimer and save')).toBeNull();
      findButton(opened, 'Close calorie targets disclaimer')?.props.onPress?.();
      expect(findComponent(renderSurface(), Modal)?.props.visible).toBe(false);
      expect(mockAcceptDisclaimer).not.toHaveBeenCalled();
      expect(mockSave).not.toHaveBeenCalled();
    }
  );

  it('keeps prefills unsaved on cancellation and saves edited targets only after acceptance', () => {
    mockDisclaimerAccepted = false;
    const tree = renderSurface();
    expect(JSON.stringify(tree)).toContain(CALORIE_TARGET_CALCULATOR_DISCLAIMER_TEXT);
    expect(mockSave).not.toHaveBeenCalled();
    findComponent(tree, UnifiedTargetCalculator)?.props.onSave?.();
    expect(mockSave).not.toHaveBeenCalled();
    expect(findComponent(renderSurface(), Modal)?.props.visible).toBe(true);
    findButton(renderSurface(), 'Cancel target save')?.props.onPress?.();
    expect(findComponent(renderSurface(), Modal)?.props.visible).toBe(false);
    expect(mockAcceptDisclaimer).not.toHaveBeenCalled();
    expect(mockSave).not.toHaveBeenCalled();

    mockEditor.calories = '2300';
    findComponent(renderSurface(), UnifiedTargetCalculator)?.props.onSave?.();
    findButton(renderSurface(), 'Accept calorie targets disclaimer and save')?.props.onPress?.();
    expect(mockAcceptDisclaimer).toHaveBeenCalledTimes(1);
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({ calories: 2300, proteinG: 120 }),
      expect.anything(),
      null,
      'metric'
    );
  });

  it('does not save when recording acceptance fails', () => {
    mockDisclaimerAccepted = false;
    mockAcceptDisclaimer.mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    findComponent(renderSurface(), UnifiedTargetCalculator)?.props.onSave?.();
    findButton(renderSurface(), 'Accept calorie targets disclaimer and save')?.props.onPress?.();
    expect(mockSave).not.toHaveBeenCalled();
    expect(findComponent(renderSurface(), Modal)?.props.visible).toBe(true);
  });

  it('uses the same editor, calculator trigger, and persistence path', () => {
    const onSaved = jest.fn();
    const tree = DailyCaloriesAndMacroTargets({
      ...styles,
      onboarding,
      onSaved,
    }) as ReactElement<TestProps>;
    const surface = findComponent(tree, UnifiedTargetCalculator);
    expect(surface?.props.editor).toBe(mockEditor);
    expect(surface?.props.onOpenCalculator).toEqual(expect.any(Function));
    expect(surface?.props.finalCalories).toBe('2000 kcal');
    expect(surface?.props.finalMacros).toEqual({ protein: 120, carbs: 250, fat: 60 });

    surface?.props.onSave?.();
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockMarkSaved).toHaveBeenCalledTimes(1);
    const target = mockSave.mock.calls[0][0];
    expect(target).toMatchObject({ calories: 2000, baseCalories: 2000, proteinG: 120 });
    expect(onSaved).toHaveBeenCalledWith(target);
  });

  it.each([
    { base: '1200', activity: 'none', goal: 'lose', rate: '0.5', rejected: 650 },
    { base: '6000', activity: 'very_active', goal: 'maintain', rate: '', rejected: 11400 },
  ])(
    'shows rejected adjusted calories and blocks saving ($rejected kcal)',
    ({ base, activity, goal, rate, rejected }) => {
      const originalCalories = mockEditor.calories;
      mockEditor.calories = base;
      try {
        const surface = findComponent(renderSurface(), UnifiedTargetCalculator);
        surface?.props.onDraftChange?.({
          ...mockDraft,
          activity,
          goal,
          metric: { ...mockDraft.metric, weeklyRate: rate },
        });
        const invalid = findComponent(renderSurface(), UnifiedTargetCalculator);
        expect(invalid?.props.calorieValidationMessage).toBe(
          `Adjusted target: ${rejected} kcal/day. Safe range: 1000 kcal to 10000 kcal/day. Adjust your daily calorie target, activity level, or goal.`
        );
        expect(invalid?.props.saveDisabled).toBe(true);
        invalid?.props.onSave?.();
        expect(mockSave).not.toHaveBeenCalled();
        invalid?.props.onDraftChange?.(mockDraft);
        const valid = findComponent(renderSurface(), UnifiedTargetCalculator);
        expect(valid?.props.calorieValidationMessage).toBeNull();
        expect(valid?.props.saveDisabled).toBe(false);
      } finally {
        mockEditor.calories = originalCalories;
      }
    }
  );

  if (!onboarding) {
    it.each(['gain', 'lose'] as const)(
      'ignores inactive %s rates while preserving real calorie and macro changes',
      (goal) => {
        findComponent(renderSurface(), UnifiedTargetCalculator)?.props.onSave?.();
        mockCurrentTarget = mockSave.mock.calls[0][0];
        mockSave.mockClear();
        expect(findComponent(renderSurface(), UnifiedTargetCalculator)?.props.saveDisabled).toBe(
          true
        );

        const changeDraft = (next: typeof mockDraft) => {
          findComponent(renderSurface(), UnifiedTargetCalculator)?.props.onDraftChange?.(next);
          return findComponent(renderSurface(), UnifiedTargetCalculator);
        };
        // A positive rate that rounds to zero changes the mode, but not the targets.
        const unchangedRate = { ...mockDraft.metric, weeklyRate: '0.0001' };
        expect(changeDraft({ ...mockDraft, goal, metric: unchangedRate })?.props.saveDisabled).toBe(
          true
        );
        const editedRate = { ...mockDraft.metric, weeklyRate: '0.2' };
        expect(changeDraft({ ...mockDraft, goal, metric: editedRate })?.props.saveDisabled).toBe(
          false
        );
        const restored = changeDraft({ ...mockDraft, metric: editedRate });
        expect(restored?.props.saveDisabled).toBe(true);
        expect(restored?.props.finalCalories).toBe('2000 kcal');
        expect(restored?.props.finalMacros).toEqual({ protein: 120, carbs: 250, fat: 60 });

        mockEditor.calories = '2100';
        expect(findComponent(renderSurface(), UnifiedTargetCalculator)?.props.saveDisabled).toBe(
          false
        );
        mockEditor.calories = '2000';
        expect(findComponent(renderSurface(), UnifiedTargetCalculator)?.props.saveDisabled).toBe(
          true
        );
        mockEditor.macros.protein = '130';
        const changedMacros = findComponent(renderSurface(), UnifiedTargetCalculator);
        expect(changedMacros?.props.saveDisabled).toBe(false);
        changedMacros?.props.onSave?.();
        expect(mockSave).toHaveBeenCalledWith(
          expect.objectContaining({ calories: 2000, proteinG: 130 }),
          expect.anything(),
          null,
          'metric'
        );
        mockEditor.macros.protein = '120';
      }
    );
  }

  it('saves BMR inputs without changing the daily target, then applies calories explicitly', () => {
    const surface = findComponent(renderSurface(), UnifiedTargetCalculator);
    surface?.props.onOpenCalculator?.();

    const opened = renderSurface();
    const calculator = findComponent(opened, CalorieTargetCalculator);
    expect(calculator?.props.baseTargetOnly).toBe(true);
    expect(calculator?.props.saveInputsOnly).toBe(true);
    calculator?.props.onDraftChange?.({
      ...mockDraft,
      metric: { ...mockDraft.metric, weight: '80', heightCm: '180' },
      age: '36',
    });
    const withInputs = findComponent(renderSurface(), CalorieTargetCalculator);
    withInputs?.props.onApply?.({
      bmr: 1750,
      tdee: 2713,
      dailyAdjustment: 0,
      targetCalories: 2713,
      direction: 'maintain',
    });

    expect(mockSaveDraft).toHaveBeenCalledWith(expect.objectContaining({ age: '36' }));
    expect(mockSetCalories).not.toHaveBeenCalled();
    const closed = renderSurface();
    expect(findComponent(closed, CalorieTargetCalculator)).toBeNull();
    findComponent(closed, UnifiedTargetCalculator)?.props.onApplyMacros?.();
    expect(mockSetCalories).toHaveBeenCalledWith('2020');
  });
});

function findButton(tree: ReactElement<TestProps>, label: string): ReactElement<TestProps> | null {
  if (tree.props.accessibilityLabel === label) return tree;
  for (const child of React.Children.toArray(tree.props.children) as ReactElement<TestProps>[]) {
    if (React.isValidElement(child)) {
      const found = findButton(child, label);
      if (found) return found;
    }
  }
  return null;
}
