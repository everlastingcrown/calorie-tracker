import React from 'react';
import type { ReactElement } from 'react';
import { DailyCaloriesAndMacroTargets } from '../DailyCaloriesAndMacroTargets';
import { UnifiedTargetCalculator } from '../UnifiedTargetCalculator';
import { CalorieTargetCalculator } from '../CalorieTargetCalculator';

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
      currentTarget: null,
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
    selector({ draft: mockDraft, loadDraft: jest.fn(), saveDraftNow: mockSaveDraft }),
}));
jest.mock('@/utils/saveUnifiedTarget', () => ({
  saveUnifiedTarget: (...args: unknown[]) => mockSave(...args),
}));

interface TestProps {
  children?: React.ReactNode;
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
