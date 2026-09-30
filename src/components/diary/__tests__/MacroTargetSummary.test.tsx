import type { ReactElement } from 'react';

import type { Target } from '@/types';
import type { MacroSummary } from '@/utils/nutritionBreakdown';
import { MacroTargetSummary } from '../MacroTargetSummary';

interface TestElementProps {
  accessibilityLabel?: string;
  accessibilityRole?: string;
  accessibilityValue?: { min: number; max: number; now: number };
  children?: unknown;
  style?: { width: string };
  testID?: string;
}

type TestElement = ReactElement<TestElementProps>;

const summary: MacroSummary = {
  totals: { protein: 20, carbs: 30, fat: 10 },
  percentages: { protein: 28, carbs: 42, fat: 30 },
  knownEntries: 1,
  unknownEntries: 0,
  unknownCalories: 0,
  unknownGrams: 0,
};

const gramTarget: Target = {
  id: 'target-1',
  calories: 2000,
  macroTargetMode: 'grams',
  proteinG: 100,
  carbsG: 150,
  fatG: 50,
  effectiveFrom: '2026-08-25',
};

function snapshotRows(target: Target | null) {
  const widget = MacroTargetSummary({ summary, target });
  return (widget.props.children as TestElement[]).map((row) => {
    const [, value, progressTrack] = row.props.children as TestElement[];
    const progressFill = progressTrack
      ? (progressTrack.props.children as TestElement | false)
      : false;

    return {
      testID: row.props.testID,
      accessibilityRole: row.props.accessibilityRole,
      accessibilityLabel: row.props.accessibilityLabel,
      accessibilityValue: row.props.accessibilityValue,
      value: (value.props.children as (string | number)[]).join(''),
      progressWidth: progressFill ? progressFill.props.style?.width : null,
      hasProgressTrack: Boolean(progressTrack),
    };
  });
}

describe('MacroTargetSummary', () => {
  it('renders compact gram target values and progress semantics', () => {
    expect(snapshotRows(gramTarget)).toMatchInlineSnapshot(`
      [
        {
          "accessibilityLabel": "Protein, 20 grams current, 100 grams target",
          "accessibilityRole": "progressbar",
          "accessibilityValue": {
            "max": 100,
            "min": 0,
            "now": 20,
          },
          "hasProgressTrack": true,
          "progressWidth": "20%",
          "testID": "diary-macro-protein",
          "value": "20 / 100g",
        },
        {
          "accessibilityLabel": "Carbs, 30 grams current, 150 grams target",
          "accessibilityRole": "progressbar",
          "accessibilityValue": {
            "max": 150,
            "min": 0,
            "now": 30,
          },
          "hasProgressTrack": true,
          "progressWidth": "20%",
          "testID": "diary-macro-carbs",
          "value": "30 / 150g",
        },
        {
          "accessibilityLabel": "Fat, 10 grams current, 50 grams target",
          "accessibilityRole": "progressbar",
          "accessibilityValue": {
            "max": 50,
            "min": 0,
            "now": 10,
          },
          "hasProgressTrack": true,
          "progressWidth": "20%",
          "testID": "diary-macro-fat",
          "value": "10 / 50g",
        },
      ]
    `);
  });

  it('shows current and target grams for the percentage approach', () => {
    expect(
      snapshotRows({
        ...gramTarget,
        macroTargetMode: 'percentage',
        macroApproach: 'percentage',
        proteinG: 150,
        carbsG: 200,
        fatG: 67,
        proteinPercent: 30,
        carbsPercent: 40,
        fatPercent: 30,
      }).map(({ accessibilityLabel, value, progressWidth }) => ({
        accessibilityLabel,
        value,
        progressWidth,
      }))
    ).toEqual([
      {
        accessibilityLabel: 'Protein, 20 grams current, 150 grams target',
        value: '20 / 150g',
        progressWidth: `${(20 / 150) * 100}%`,
      },
      {
        accessibilityLabel: 'Carbs, 30 grams current, 200 grams target',
        value: '30 / 200g',
        progressWidth: '15%',
      },
      {
        accessibilityLabel: 'Fat, 10 grams current, 67 grams target',
        value: '10 / 67g',
        progressWidth: `${(10 / 67) * 100}%`,
      },
    ]);
  });

  it('shows only current grams when no targets are configured', () => {
    expect(
      snapshotRows(null).map(
        ({
          accessibilityLabel,
          accessibilityRole,
          accessibilityValue,
          hasProgressTrack,
          value,
        }) => ({
          accessibilityLabel,
          accessibilityRole,
          accessibilityValue,
          hasProgressTrack,
          value,
        })
      )
    ).toEqual([
      {
        accessibilityLabel: 'Protein, 20 grams current',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        hasProgressTrack: false,
        value: '20g',
      },
      {
        accessibilityLabel: 'Carbs, 30 grams current',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        hasProgressTrack: false,
        value: '30g',
      },
      {
        accessibilityLabel: 'Fat, 10 grams current',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        hasProgressTrack: false,
        value: '10g',
      },
    ]);
  });

  it('hides only the rows without goals when some gram targets are set', () => {
    expect(snapshotRows({ ...gramTarget, carbsG: null, fatG: null })).toMatchObject([
      { value: '20 / 100g', hasProgressTrack: true, progressWidth: '20%' },
      { value: '30g', hasProgressTrack: false, progressWidth: null },
      { value: '10g', hasProgressTrack: false, progressWidth: null },
    ]);
  });

  it('shows current grams when percentage mode has no configured goals', () => {
    expect(
      snapshotRows({
        ...gramTarget,
        macroTargetMode: 'percentage',
        proteinG: null,
        carbsG: null,
        fatG: null,
        proteinPercent: null,
        carbsPercent: null,
        fatPercent: null,
      }).map(({ value, hasProgressTrack }) => ({ value, hasProgressTrack }))
    ).toEqual([
      { value: '20g', hasProgressTrack: false },
      { value: '30g', hasProgressTrack: false },
      { value: '10g', hasProgressTrack: false },
    ]);
  });
});
