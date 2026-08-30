import React from 'react';
import { Alert } from 'react-native';
import type { CalorieTargetCalculatorDraft } from '@/utils/calorieTargetCalculatorDraft';
import type { TargetCalculatorResult } from '@/utils/calorieTargets';
import { CalorieTargetCalculator } from '../CalorieTargetCalculator';

const mockLoadDraft = jest.fn();
const mockSaveDraft = jest.fn();
const mockAcceptDisclaimer = jest.fn();
let mockDraft: CalorieTargetCalculatorDraft = mockCreateDraft();
let mockResult: TargetCalculatorResult | null = null;

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useEffect: () => undefined,
  useState: () => [
    mockResult,
    (result: TargetCalculatorResult | null) => {
      mockResult = result;
    },
  ],
}));

jest.mock('@/hooks/useResolvedTheme', () => ({
  useResolvedTheme: () => ({ isDark: false }),
}));

jest.mock('@/stores/preferencesStore', () => ({
  formatEnergy: (value: number) => `${value} kcal`,
  formatSignedEnergy: (value: number) => `${value > 0 ? '+' : ''}${value} kcal`,
  usePreferencesStore: (selector: (state: unknown) => unknown) =>
    selector({ preferences: { measurementSystem: 'metric', units: 'imperial' } }),
}));

jest.mock('@/stores/calorieTargetCalculatorStore', () => ({
  createEmptyCalorieTargetCalculatorDraft: () => mockCreateDraft(),
  useCalorieTargetCalculatorStore: (selector: (state: unknown) => unknown) =>
    selector({
      draft: mockDraft,
      loadDraft: mockLoadDraft,
      saveDraft: mockSaveDraft,
      disclaimerAccepted: false,
      acceptDisclaimer: mockAcceptDisclaimer,
    }),
}));

function mockCreateDraft(): CalorieTargetCalculatorDraft {
  return {
    metric: {
      weight: '80',
      heightCm: '180',
      heightFt: '',
      heightIn: '',
      weeklyRate: '0.5',
    },
    imperial: {
      weight: '',
      heightCm: '',
      heightFt: '',
      heightIn: '',
      weeklyRate: '0.5',
    },
    age: '35',
    sex: 'male' as const,
    activity: 'moderate' as const,
    goal: 'lose' as const,
  };
}

describe('CalorieTargetCalculator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDraft = mockCreateDraft();
    mockResult = null;
  });

  it('forces acceptance of the complete disclaimer before first use', () => {
    const calculator = CalorieTargetCalculator({});
    const text = collectText(calculator).join(' ');

    expect(text).toContain('estimate, not medical advice');
    expect(text).toContain('pregnancy or lactation');
    expect(text).toContain('competitive athletes');
    expect(text).toContain('metabolic disease');
    expect(text).toContain('eating-disorder risk');

    findByAccessibilityLabel(
      calculator,
      'I understand calorie calculator disclaimer'
    )?.props.onPress?.();
    expect(mockAcceptDisclaimer).toHaveBeenCalledTimes(1);
  });

  it('labels a valid result as an estimate and shows healthcare guidance', () => {
    const calculator = CalorieTargetCalculator({});

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();
    const result = CalorieTargetCalculator({});
    const text = collectText(result).join(' ');

    expect(text).toContain('Estimated daily target:');
    expect(text).toContain('2170 kcal');
    expect(text).toContain('This is an estimate, not medical advice');
    expect(text).not.toContain('Recommended target');
  });

  it('does not render an extreme target below the calorie floor', () => {
    mockDraft = {
      ...mockCreateDraft(),
      metric: {
        ...mockCreateDraft().metric,
        weight: '45',
        heightCm: '145',
        weeklyRate: '0.9',
      },
      age: '100',
      sex: 'female',
      activity: 'sedentary',
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const calculator = CalorieTargetCalculator({});

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();

    expect(mockResult).toBeNull();
    expect(alert).toHaveBeenCalledWith(
      'Unable to calculate a safe estimate',
      expect.stringContaining('no target will be shown')
    );
  });
});

function collectText(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) return node.flatMap(collectText);
    return [];
  }

  const props = node.props as { children?: unknown };
  return collectText(props.children);
}

interface AccessibleElementProps {
  accessibilityLabel?: string;
  children?: unknown;
  onPress?: () => void;
}

function findByAccessibilityLabel(
  node: unknown,
  label: string
): React.ReactElement<AccessibleElementProps> | null {
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const match = findByAccessibilityLabel(child, label);
        if (match) return match;
      }
    }
    return null;
  }

  const props = node.props as AccessibleElementProps;
  if (props.accessibilityLabel === label) {
    return node as React.ReactElement<AccessibleElementProps>;
  }
  return findByAccessibilityLabel(props.children, label);
}
