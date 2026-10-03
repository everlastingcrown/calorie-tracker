import React from 'react';
import { Alert } from 'react-native';
import type { CalorieTargetCalculatorDraft } from '@/utils/calorieTargetCalculatorDraft';
import type { TargetCalculatorResult } from '@/utils/calorieTargets';
import { CalorieTargetCalculator } from '../CalorieTargetCalculator';

const mockLoadDraft = jest.fn();
const mockSaveDraft = jest.fn();
const mockAcceptDisclaimer = jest.fn();
const mockLoadProfile = jest.fn();
const mockSetProfileBodyWeightKg = jest.fn();
let mockDraft: CalorieTargetCalculatorDraft = mockCreateDraft();
let mockResult: TargetCalculatorResult | null = null;
let mockMeasurementSystem: 'metric' | 'imperial' = 'metric';
let mockUnits: 'metric' | 'imperial' = 'imperial';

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
  formatEnergy: (value: number, units: 'metric' | 'imperial') =>
    units === 'metric' ? `${Math.round(value * 4.184)} kJ` : `${value} kcal`,
  formatSignedEnergy: (value: number) => `${value > 0 ? '+' : ''}${value} kcal`,
  usePreferencesStore: (selector: (state: unknown) => unknown) =>
    selector({ preferences: { measurementSystem: mockMeasurementSystem, units: mockUnits } }),
}));

jest.mock('@/stores/userProfileStore', () => ({
  useUserProfileStore: (selector: (state: unknown) => unknown) =>
    selector({
      profile: { bodyWeightKg: null },
      loadProfile: mockLoadProfile,
      setBodyWeightKg: mockSetProfileBodyWeightKg,
    }),
}));

jest.mock('@/stores/calorieTargetCalculatorStore', () => ({
  createEmptyCalorieTargetCalculatorDraft: () => mockCreateDraft(),
  useCalorieTargetCalculatorStore: (selector: (state: unknown) => unknown) =>
    selector({
      draft: mockDraft,
      hydrated: true,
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
    mockMeasurementSystem = 'metric';
    mockUnits = 'imperial';
  });

  it('forces acceptance of the complete disclaimer before first use', () => {
    const calculator = CalorieTargetCalculator({});
    const text = collectText(calculator).join(' ').replace(/\s+/g, ' ');

    expect(text).toContain('estimate, not medical advice');
    expect(text).toContain('pregnancy or lactation');
    expect(text).toContain('competitive athletes');
    expect(text).toContain('metabolic disease');
    expect(text).toContain('eating-disorder risk');
    expect(text).toContain('ages 19–78');
    expect(text).toContain('adults over 78 are not calculated');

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
    expect(text).toContain('Maintenance is a starting estimate');
    expect(text).toContain('observed intake and weight trends');
    expect(text).toContain('static short-term estimate');
    expect(text).toContain('not a long-term weight forecast');
    expect(text).toContain('largest source of maintenance-calorie uncertainty');
    expect(text).toContain('About 45 min brisk walking, cycling, or similar exercise 3–5×/week.');
    expect(text).toContain('About 30 min brisk walking or similar exercise 1–3×/week.');
    expect(text).toContain('About 60 min vigorous exercise 5–6×/week or a physical job.');
    expect(text).toContain('60+ min hard training daily');
    expect(text).not.toContain('Sedentary');
    expect(text).not.toContain('Recommended target');
  });

  it('commits a base target on Calculate without activity and goal controls', () => {
    const onApply = jest.fn();
    const calculator = CalorieTargetCalculator({
      onApply,
      embedded: true,
      showCalculateButton: true,
      baseTargetOnly: true,
    });

    expect(
      findByAccessibilityLabel(
        calculator,
        'Calculator activity Moderate: About 45 min brisk walking, cycling, or similar exercise 3–5×/week.'
      )
    ).toBeNull();
    expect(findByAccessibilityLabel(calculator, 'Calculator goal Lose weight')).toBeNull();
    expect(collectText(calculator).join(' ')).not.toContain('Apply to target');

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ targetCalories: 1755, direction: 'maintain', dailyAdjustment: 0 })
    );
  });

  it('shows and enforces the static loss cap', () => {
    mockDraft = {
      ...mockCreateDraft(),
      metric: { ...mockCreateDraft().metric, weight: '120', weeklyRate: '0.92' },
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const calculator = CalorieTargetCalculator({});

    expect(collectText(calculator).join(' ').replace(/\s+/g, ' ')).toContain(
      'Gradual limit: 0.91 kg per week'
    );
    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();
    expect(alert).toHaveBeenCalledWith(
      'Unable to calculate a safe estimate',
      'Enter a gradual weekly rate of up to 0.91 kg.'
    );
  });

  it('flags age 18 as outside the equation derivation sample', () => {
    mockDraft = { ...mockCreateDraft(), age: '18', goal: 'maintain' };
    const calculator = CalorieTargetCalculator({});

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();
    const result = CalorieTargetCalculator({});

    expect(collectText(result).join(' ')).toContain(
      "Age 18 falls outside the equation's 19–78 study sample"
    );
  });

  it('does not render an extreme target below the calorie floor', () => {
    mockUnits = 'metric';
    mockDraft = {
      ...mockCreateDraft(),
      metric: {
        ...mockCreateDraft().metric,
        weight: '40',
        heightCm: '140',
        weeklyRate: '0.9',
      },
      age: '78',
      sex: 'female',
      activity: 'light',
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const calculator = CalorieTargetCalculator({});

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();

    expect(mockResult).toBeNull();
    expect(alert).toHaveBeenCalledWith(
      'Unable to calculate a safe estimate',
      expect.stringContaining('Adjusted target: 25 kJ/day. Safe range: 4184 kJ to 41840 kJ/day.')
    );
  });

  it('directs adults over 78 to qualified guidance without a result', () => {
    mockDraft = { ...mockCreateDraft(), age: '79', goal: 'maintain' };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const calculator = CalorieTargetCalculator({});

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();

    expect(mockResult).toBeNull();
    expect(alert).toHaveBeenCalledWith(
      'Unable to calculate a safe estimate',
      expect.stringContaining('qualified healthcare professional')
    );
  });

  it('rejects a weight-loss target below BMI 18.5', () => {
    mockDraft = {
      ...mockCreateDraft(),
      metric: { ...mockCreateDraft().metric, weight: '45', heightCm: '170' },
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const calculator = CalorieTargetCalculator({});

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();

    expect(mockResult).toBeNull();
    expect(alert).toHaveBeenCalledWith(
      'Unable to calculate a safe estimate',
      expect.stringContaining('BMI is below 18.5')
    );
  });

  it('keeps imperial guidance and validation errors in imperial measurements', () => {
    mockMeasurementSystem = 'imperial';
    mockDraft = {
      ...mockCreateDraft(),
      imperial: { weight: '180', heightCm: '', heightFt: '5', heightIn: '10', weeklyRate: '3' },
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const calculator = CalorieTargetCalculator({});
    const text = collectText(calculator).join(' ').replace(/\s+/g, ' ');
    expect(text).toContain('Gradual limit: 2 lb per week');
    expect(text).toContain('static 3,500 kcal/lb estimate');
    expect(text).not.toContain('Gradual limit: 0.9 kg');
    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();
    expect(alert).toHaveBeenCalledWith(
      'Unable to calculate a safe estimate',
      'Enter a gradual weekly rate of up to 2 lb.'
    );
  });
  it.each([
    { enteredWeight: '20', clampedWeight: '30' },
    { enteredWeight: '400', clampedWeight: '300' },
  ])(
    'offers to clamp an outlier weight of $enteredWeight kg or cancel',
    ({ enteredWeight, clampedWeight }) => {
      mockDraft = {
        ...mockCreateDraft(),
        goal: 'maintain',
        metric: { ...mockCreateDraft().metric, weight: enteredWeight },
      };
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      const calculator = CalorieTargetCalculator({});

      findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();

      expect(mockResult).toBeNull();
      expect(alert).toHaveBeenCalledWith(
        'Weight outside supported range',
        expect.stringContaining('supports weights from 30–300 kg'),
        [
          { text: 'Cancel', style: 'cancel' },
          expect.objectContaining({ text: `Clamp to ${clampedWeight} kg` }),
        ]
      );
    }
  );

  it('clamps an outlier only after confirmation and calculates with the boundary value', () => {
    mockDraft = {
      ...mockCreateDraft(),
      goal: 'gain',
      metric: { ...mockCreateDraft().metric, weight: '400', weeklyRate: '0.45' },
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const calculator = CalorieTargetCalculator({});

    findByAccessibilityLabel(calculator, 'Calculate target calories')?.props.onPress?.();
    const buttons = alert.mock.calls[0][2];
    buttons?.[1]?.onPress?.();

    expect(mockSaveDraft).toHaveBeenCalledWith(
      expect.objectContaining({ metric: expect.objectContaining({ weight: '300' }) })
    );
    expect(mockResult).toMatchObject({ dailyAdjustment: 495 });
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
