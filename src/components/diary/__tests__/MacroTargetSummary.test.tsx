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
  const [, rows] = widget.props.children as TestElement[];
  return (rows.props.children as TestElement[]).map((row) => {
    const [, value, progressTrack] = row.props.children as TestElement[];
    const progressFill = progressTrack
      ? (progressTrack.props.children as TestElement | false | undefined)
      : undefined;
    const valueChildren = value.props.children;

    return {
      testID: row.props.testID,
      accessibilityRole: row.props.accessibilityRole,
      accessibilityLabel: row.props.accessibilityLabel,
      accessibilityValue: row.props.accessibilityValue,
      value: Array.isArray(valueChildren) ? valueChildren.join('') : valueChildren,
      progressWidth: progressFill ? progressFill.props.style?.width : null,
    };
  });
}

function snapshotSplit(totals: MacroSummary['totals']) {
  const widget = MacroTargetSummary({ summary: { ...summary, totals }, target: null });
  const [bar] = widget.props.children as TestElement[];
  const segments = Array.isArray(bar.props.children) ? bar.props.children : [];

  return {
    accessibilityLabel: bar.props.accessibilityLabel,
    emptyStateTestID: (widget.props.children as TestElement[])[1].props.testID,
    segments: (segments as (TestElement | null)[])
      .filter((segment): segment is TestElement => segment !== null)
      .map((segment) => ({ testID: segment.props.testID, width: segment.props.style?.width })),
  };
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
        accessibilityLabel: 'Protein, 20 grams logged, 28 percent current, 30 percent target',
        value: '20g · 28 / 30%',
      },
      {
        accessibilityLabel: 'Carbs, 30 grams logged, 42 percent current, 40 percent target',
        value: '30g · 42 / 40%',
      },
      {
        accessibilityLabel: 'Fat, 10 grams logged, 30 percent current, 30 percent target',
        value: '10g · 30 / 30%',
      },
    ]);
  });

  it('hides target comparison when no macro targets are configured', () => {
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
        accessibilityLabel: 'Protein, 20 grams current',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        progressWidth: null,
        value: '20g',
      },
      {
        accessibilityLabel: 'Carbs, 30 grams current',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        progressWidth: null,
        value: '30g',
      },
      {
        accessibilityLabel: 'Fat, 10 grams current',
        accessibilityRole: undefined,
        accessibilityValue: undefined,
        progressWidth: null,
        value: '10g',
      },
    ]);
  });

  it('uses logged gram proportions for the stacked bar', () => {
    expect(snapshotSplit({ protein: 100, carbs: 100, fat: 50 })).toEqual({
      accessibilityLabel: 'Macro split, Protein 100 grams, Carbs 100 grams, Fat 50 grams',
      emptyStateTestID: undefined,
      segments: [
        { testID: 'diary-macro-protein-split', width: '40%' },
        { testID: 'diary-macro-carbs-split', width: '40%' },
        { testID: 'diary-macro-fat-split', width: '20%' },
      ],
    });
  });

  it('renders an empty bar when no macros are logged', () => {
    expect(snapshotSplit({ protein: 0, carbs: 0, fat: 0 })).toEqual({
      accessibilityLabel: 'Macro split, no logged macros',
      emptyStateTestID: 'diary-macro-empty',
      segments: [],
    });
  });

  it('lets a single logged macro fill the bar without zero-width segments', () => {
    expect(snapshotSplit({ protein: 0, carbs: 100, fat: 0 })).toEqual({
      accessibilityLabel: 'Macro split, Protein 0 grams, Carbs 100 grams, Fat 0 grams',
      emptyStateTestID: undefined,
      segments: [{ testID: 'diary-macro-carbs-split', width: '100%' }],
    });
  });

  it('shows no target for unset macros when some gram targets are configured', () => {
    expect(
      snapshotRows({ ...gramTarget, carbsG: null, fatG: null }).map(
        ({ accessibilityLabel, value, progressWidth }) => ({
          accessibilityLabel,
          value,
          progressWidth,
        })
      )
    ).toEqual([
      {
        accessibilityLabel: 'Protein, 20 grams current, 100 grams target',
        value: '20 / 100g',
        progressWidth: '20%',
      },
      {
        accessibilityLabel: 'Carbs, 30 grams current, target not configured',
        value: '30g · no target',
        progressWidth: null,
      },
      {
        accessibilityLabel: 'Fat, 10 grams current, target not configured',
        value: '10g · no target',
        progressWidth: null,
      },
    ]);
  });
});
