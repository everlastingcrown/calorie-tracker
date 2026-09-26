import React from 'react';
import type { ReactElement } from 'react';
import { DailyCaloriesAndMacroTargets } from '../DailyCaloriesAndMacroTargets';
import { UnifiedTargetCalculator } from '../UnifiedTargetCalculator';

const mockSave = jest.fn();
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
  useState: (initial: unknown) => [typeof initial === 'function' ? initial() : initial, jest.fn()],
}));
jest.mock('@/hooks/useMacroTargetEditor', () => ({ useMacroTargetEditor: () => mockEditor }));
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
    selector({ draft: mockDraft, loadDraft: jest.fn() }),
}));
jest.mock('@/utils/saveUnifiedTarget', () => ({
  saveUnifiedTarget: (...args: unknown[]) => mockSave(...args),
}));

interface TestProps {
  children?: React.ReactNode;
  editor?: unknown;
  onOpenCalculator?: () => void;
  onSave?: () => void;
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
  beforeEach(() => mockSave.mockClear());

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

    surface?.props.onSave?.();
    expect(mockSave).toHaveBeenCalledTimes(1);
    const target = mockSave.mock.calls[0][0];
    expect(target).toMatchObject({ calories: 2000, baseCalories: 2000, proteinG: 120 });
    expect(onSaved).toHaveBeenCalledWith(target);
  });
});
