import { Text, View } from 'react-native';

import type { Target } from '@/types';
import type { MacroSummary } from '@/utils/nutritionBreakdown';
import { MACRO_CONFIG } from './diaryScreenConstants';
import { formatMacroValue } from './diaryScreenHelpers';

interface MacroTargetSummaryProps {
  summary: MacroSummary;
  target: Target | null;
}

export function MacroTargetSummary({ summary, target }: MacroTargetSummaryProps) {
  const targetMode = target?.macroTargetMode ?? 'grams';
  const isPercentageTarget = targetMode === 'percentage';
  const totalGrams = MACRO_CONFIG.reduce(
    (total, macro) => total + Math.max(0, summary.totals[macro.key]),
    0
  );
  const hasAnyMacroTarget = MACRO_CONFIG.some((macro) => {
    const targetValue = isPercentageTarget
      ? target?.[macro.targetPercentageKey]
      : target?.[macro.targetKey];
    return targetValue !== null && targetValue !== undefined && targetValue > 0;
  });

  return (
    <View testID="diary-macro-target-summary">
      <View
        className="h-2 mb-1 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden flex-row"
        accessible
        accessibilityLabel={
          totalGrams > 0
            ? `Macro split, ${MACRO_CONFIG.map(
                (macro) => `${macro.label} ${formatMacroValue(summary.totals[macro.key])} grams`
              ).join(', ')}`
            : 'Macro split, no logged macros'
        }
        testID="diary-macro-split-bar"
      >
        {totalGrams > 0 &&
          MACRO_CONFIG.map((macro) => {
            const grams = Math.max(0, summary.totals[macro.key]);
            if (grams === 0) return null;

            return (
              <View
                key={macro.key}
                className={`h-full ${macro.bg}`}
                style={{ width: `${(grams / totalGrams) * 100}%` }}
                testID={`diary-macro-${macro.key}-split`}
              />
            );
          })}
      </View>

      {totalGrams <= 0 ? (
        <View className="flex-1 justify-center" testID="diary-macro-empty">
          <Text className="text-lg font-semibold text-gray-700 dark:text-gray-200">
            Macros unknown
          </Text>
          <Text className="text-xs text-gray-500 dark:text-gray-400">
            Add foods with protein, carbs, and fat.
          </Text>
        </View>
      ) : (
        <View className="flex-row">
          {MACRO_CONFIG.map((macro) => {
            const grams = summary.totals[macro.key];
            const currentValue = isPercentageTarget ? summary.percentages[macro.key] : grams;
            const targetValue = isPercentageTarget
              ? (target?.[macro.targetPercentageKey] ?? null)
              : (target?.[macro.targetKey] ?? null);
            const hasTarget = targetValue !== null && targetValue > 0;
            const currentLabel = isPercentageTarget
              ? `${formatMacroValue(grams)} grams logged, ${formatMacroValue(currentValue)} percent current`
              : `${formatMacroValue(currentValue)} grams current`;
            const targetLabel = hasTarget
              ? isPercentageTarget
                ? `${formatMacroValue(targetValue)} percent target`
                : `${formatMacroValue(targetValue)} grams target`
              : 'target not configured';
            const progress = hasTarget ? Math.min(currentValue / targetValue, 1) : 0;
            const value = !hasAnyMacroTarget
              ? `${formatMacroValue(grams)}g`
              : isPercentageTarget
                ? `${formatMacroValue(grams)}g · ${hasTarget ? `${formatMacroValue(currentValue)} / ${formatMacroValue(targetValue)}%` : 'no target'}`
                : hasTarget
                  ? `${formatMacroValue(currentValue)} / ${formatMacroValue(targetValue)}g`
                  : `${formatMacroValue(currentValue)}g · no target`;

            return (
              <View
                key={macro.key}
                className="flex-1 px-1"
                accessible
                accessibilityRole={hasTarget ? 'progressbar' : undefined}
                accessibilityLabel={`${macro.label}, ${currentLabel}${hasAnyMacroTarget ? `, ${targetLabel}` : ''}`}
                accessibilityValue={
                  hasTarget
                    ? {
                        min: 0,
                        max: Math.max(1, Math.round(targetValue)),
                        now: Math.min(
                          Math.round(currentValue),
                          Math.max(1, Math.round(targetValue))
                        ),
                      }
                    : undefined
                }
                testID={`diary-macro-${macro.key}`}
              >
                <View className="flex-row items-center">
                  <View
                    className="w-2 h-2 rounded-full mr-1.5"
                    style={{ backgroundColor: macro.color }}
                  />
                  <Text className="text-xs text-gray-500 dark:text-gray-400" numberOfLines={1}>
                    {macro.label}
                  </Text>
                </View>
                <Text
                  className="text-sm font-semibold text-gray-900 dark:text-gray-50"
                  numberOfLines={1}
                >
                  {value}
                </Text>
                {hasAnyMacroTarget && (
                  <View className="h-1 mt-1 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                    {hasTarget && progress > 0 && (
                      <View
                        className={`h-full ${macro.bg}`}
                        style={{ width: `${progress * 100}%` }}
                        testID={`diary-macro-${macro.key}-progress`}
                      />
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
