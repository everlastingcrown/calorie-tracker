import { View } from 'react-native';
import { getCalorieTargetBarSegments } from '@/utils/calorieTargets';

const HATCH_LINES = Array.from({ length: 48 }, (_, index) => index);

interface CalorieTargetProgressBarProps {
  consumedCalories: number;
  targetCalories: number;
  currentLabel: string;
  targetLabel: string;
  isDark: boolean;
}

function percentage(value: number): `${number}%` {
  return `${value * 100}%`;
}

export function CalorieTargetProgressBar({
  consumedCalories,
  targetCalories,
  currentLabel,
  targetLabel,
  isDark,
}: CalorieTargetProgressBarProps) {
  const segments = getCalorieTargetBarSegments(consumedCalories, targetCalories);
  const positionLabel =
    consumedCalories > targetCalories
      ? 'over target'
      : consumedCalories < targetCalories
        ? 'under target'
        : 'at target';

  return (
    <View
      className="h-3 rounded-full overflow-hidden flex-row"
      accessibilityRole="progressbar"
      accessibilityLabel={`${currentLabel} current, ${targetLabel} target, ${positionLabel}`}
      accessibilityValue={{
        min: 0,
        max: Math.max(1, Math.round(targetCalories)),
        now: Math.min(Math.round(consumedCalories), Math.max(1, Math.round(targetCalories))),
      }}
      testID="diary-calorie-progress-bar"
    >
      {segments.withinTarget > 0 && (
        <View
          className="h-full bg-emerald-500"
          style={{ width: percentage(segments.withinTarget) }}
          testID="diary-calorie-progress-within-target"
        />
      )}
      {segments.underTarget > 0 && (
        <View
          className="h-full overflow-hidden"
          style={{
            width: percentage(segments.underTarget),
            backgroundColor: isDark ? '#374151' : '#e5e7eb',
          }}
          testID="diary-calorie-progress-under-target"
        >
          {HATCH_LINES.map((index) => (
            <View
              key={index}
              style={{
                position: 'absolute',
                left: index * 8 - 96,
                top: -12,
                width: 2,
                height: 36,
                backgroundColor: isDark ? '#4b5563' : '#f9fafb',
                transform: [{ rotate: '35deg' }],
              }}
            />
          ))}
        </View>
      )}
      {segments.overTarget > 0 && (
        <View
          className="h-full bg-indigo-400 dark:bg-indigo-500"
          style={{ width: percentage(segments.overTarget) }}
          testID="diary-calorie-progress-over-target"
        />
      )}
    </View>
  );
}
