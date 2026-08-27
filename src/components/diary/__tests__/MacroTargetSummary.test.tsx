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
    const progressFill = progressTrack.props.children as TestElement | false;

    return {
      testID: row.props.testID,
      accessibilityRole: row.props.accessibilityRole,
      accessibilityLabel: row.props.accessibilityLabel,
      accessibilityValue: row.props.accessibilityValue,
      value: (value.props.children as (string | number)[]).join(''),
      progressWidth: progressFill ? progressFill.props.style?.width : null,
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
          "progressWidth": "20%",
          "testID": "diary-macro-fat",
          "value": "10 / 50g",
        },
      ]
    `);
  });

  it('compares the current macro split with percentage targets', () => {
    expect(
      snapshotRows({
        ...gramTarget,
        macroTargetMode: 'percentage',
        proteinG: null,
        carbsG: null,
        fatG: null,
        proteinPercent: 30,
        carbsPercent: 40,
        fatPercent: 30,
      }).map(({ accessibilityLabel, value }) => ({ accessibilityLabel, value }))
    ).toEqual([
      {
        accessibilityLabel: 'Protein, 28 percent current, 30 percent target',
        value: '28 / 30%',
      },
      {
        accessibilityLabel: 'Carbs, 42 percent current, 40 percent target',
        value: '42 / 40%',
      },
      {
        accessibilityLabel: 'Fat, 30 percent current, 30 percent target',
        value: '30 / 30%',
      },
    ]);
  });

  it('shows an em dash without progress semantics when targets are not configured', () => {
    expect(
      snapshotRows(null).map(
        ({ accessibilityLabel, accessibilityRole, accessibilityValue, progressWidth, value }) => ({
          accessibilityLabel,
          accessibilityRole,
          accessibilityValue,
          progressWidth,
          value,
        })
      )
    ).toEqual([
      {
        accessibilityLabel: 'Protein, 20 grams current, target not configured',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        progressWidth: null,
        value: '20 / —g',
      },
      {
        accessibilityLabel: 'Carbs, 30 grams current, target not configured',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        progressWidth: null,
        value: '30 / —g',
      },
      {
        accessibilityLabel: 'Fat, 10 grams current, target not configured',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        progressWidth: null,
        value: '10 / —g',
      },
    ]);
  });
});
