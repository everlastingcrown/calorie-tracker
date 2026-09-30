import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { CalorieTargetCalculatorDraft } from '@/utils/calorieTargetCalculatorDraft';
import {
  ACTIVITY_MULTIPLIERS,
  calorieTargetMeasurementCopy,
  type TargetCalculatorActivity,
  type TargetCalculatorGoal,
} from '@/utils/calorieTargets';

const ACTIVITY_OPTIONS: { value: TargetCalculatorActivity; label: string; description: string }[] =
  [
    {
      value: 'none',
      label: 'None',
      description: 'Use the entered calorie target without an activity adjustment.',
    },
    {
      value: 'light',
      label: 'Light',
      description: 'About 30 min brisk walking or similar exercise 1–3×/week.',
    },
    {
      value: 'moderate',
      label: 'Moderate',
      description: 'About 45 min brisk walking, cycling, or similar exercise 3–5×/week.',
    },
    {
      value: 'active',
      label: 'Active',
      description: 'About 60 min vigorous exercise 5–6×/week or a physical job.',
    },
    {
      value: 'very_active',
      label: 'Very active',
      description: '60+ min hard training daily plus a physical job or twice-daily training.',
    },
  ];
const GOAL_OPTIONS: { value: TargetCalculatorGoal; label: string }[] = [
  { value: 'maintain', label: 'None / maintain' },
  { value: 'lose', label: 'Lose' },
  { value: 'gain', label: 'Gain' },
];

export function TargetAdjustments({
  draft,
  onChange,
  inputStyle,
  labelColor,
}: {
  draft: CalorieTargetCalculatorDraft;
  onChange: (next: CalorieTargetCalculatorDraft) => void;
  inputStyle: { backgroundColor: string; color: string; borderColor?: string };
  labelColor: string;
}) {
  const [open, setOpen] = useState<'activity' | 'goal' | null>(null);
  const measurementSystem = usePreferencesStore((state) => state.preferences.measurementSystem);
  const measurements = draft[measurementSystem];
  const update = (
    field: 'activity' | 'goal',
    value: TargetCalculatorActivity | TargetCalculatorGoal
  ) => {
    onChange({ ...draft, [field]: value });
    setOpen(null);
  };
  const rows = [
    {
      key: 'activity' as const,
      title: 'Activity level',
      options: ACTIVITY_OPTIONS,
      value: draft.activity,
    },
    { key: 'goal' as const, title: 'Goals', options: GOAL_OPTIONS, value: draft.goal },
  ];

  return (
    <View
      className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-700"
      testID="target-adjustments"
    >
      {rows.map((row, index) => (
        <View key={row.key} className={index ? 'mt-3' : ''}>
          <Text className="mb-1 text-xs font-semibold uppercase text-gray-500 dark:text-gray-400">
            {row.title}
          </Text>
          {row.key === 'activity' ? (
            <Text className="mb-2 text-xs text-gray-500 dark:text-gray-400">
              This choice is the largest source of maintenance-calorie uncertainty.
            </Text>
          ) : null}
          <Pressable
            onPress={() => setOpen(open === row.key ? null : row.key)}
            className="rounded-xl border border-gray-300 px-3 py-3 dark:border-gray-600"
            accessibilityRole="button"
            accessibilityLabel={`${row.title} dropdown`}
            accessibilityState={{ expanded: open === row.key }}
          >
            <Text style={{ color: inputStyle.color }}>
              {row.options.find((option) => option.value === row.value)?.label}
              {row.key === 'activity' ? ` · ×${ACTIVITY_MULTIPLIERS[draft.activity]}` : ''} ▾
            </Text>
          </Pressable>
          {open === row.key ? (
            <View accessibilityLabel={`${row.title} picker`}>
              {row.options.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => update(row.key, option.value)}
                  className={`m-0.5 rounded-lg border px-2 py-2 ${option.value === row.value ? 'border-emerald-500 bg-emerald-500' : 'border-gray-300 dark:border-gray-600'}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Calculator ${row.key} ${option.label}${row.key === 'goal' ? ' weight' : ''}`}
                  accessibilityState={{ selected: option.value === row.value }}
                >
                  <Text style={{ color: option.value === row.value ? '#fff' : inputStyle.color }}>
                    {option.label}
                  </Text>
                  {'description' in option ? (
                    <Text
                      className="text-xs"
                      style={{ color: option.value === row.value ? '#fff' : labelColor }}
                    >
                      {option.description}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ))}
      {draft.goal !== 'maintain' ? (
        <View className="mt-3">
          <Text className="mb-1 text-xs" style={{ color: labelColor }}>
            Weekly rate ({measurementSystem === 'metric' ? 'kg' : 'lb'}/wk)
          </Text>
          <TextInput
            className="rounded-xl border px-3 py-3"
            style={inputStyle}
            value={measurements.weeklyRate}
            onChangeText={(weeklyRate) =>
              onChange({
                ...draft,
                [measurementSystem]: { ...measurements, weeklyRate },
              })
            }
            keyboardType="decimal-pad"
            accessibilityLabel="Calculator weekly rate input"
          />
          <Text className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Gradual limit:{' '}
            {
              calorieTargetMeasurementCopy(
                measurementSystem,
                draft.goal === 'gain' ? 'gain' : 'lose'
              ).gradualRateLimit
            }{' '}
            per week. The calorie adjustment is estimated from this weekly rate.
          </Text>
        </View>
      ) : null}
    </View>
  );
}
