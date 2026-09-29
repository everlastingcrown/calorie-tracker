import { Text, View } from 'react-native';

import type { Target } from '@/types';
import type { MacroSummary } from '@/utils/nutritionBreakdown';
import { finalMacroGrams } from '@/utils/finalMacros';
import { MACRO_CONFIG } from './diaryScreenConstants';
import { formatMacroValue } from './diaryScreenHelpers';

interface MacroTargetSummaryProps {
  summary: MacroSummary;
  target: Target | null;
}

export function MacroTargetSummary({ summary, target }: MacroTargetSummaryProps) {
  const targetMode = target?.macroTargetMode ?? 'grams';
  const finalMacros = finalMacroGrams(target);
  const hasAnyTarget = MACRO_CONFIG.some((macro) => {
    const value =
      targetMode === 'percentage' ? target?.[macro.targetPercentageKey] : finalMacros[macro.key];
    return value != null && value > 0;
  });
  const isPercentageTarget = targetMode === 'percentage' && hasAnyTarget;

  return (
    <View className="flex-row" testID="diary-macro-target-summary">
      {MACRO_CONFIG.map((macro) => {
        const currentValue = isPercentageTarget
          ? summary.percentages[macro.key]
          : summary.totals[macro.key];
        const targetValue =
          targetMode === 'percentage'
            ? (target?.[macro.targetPercentageKey] ?? null)
            : finalMacros[macro.key];
        const hasTarget = targetValue !== null && targetValue > 0;
        const unit = isPercentageTarget ? '%' : 'g';
        const currentLabel = isPercentageTarget
          ? `${formatMacroValue(currentValue)} percent current`
          : `${formatMacroValue(currentValue)} grams current`;
        const targetLabel = hasTarget
          ? `, ${formatMacroValue(targetValue)} ${isPercentageTarget ? 'percent' : 'grams'} target`
          : '';
        const progress = hasTarget ? Math.min(currentValue / targetValue, 1) : 0;

        return (
          <View
            key={macro.key}
            className="flex-1 px-1"
            accessible
            accessibilityRole={hasTarget ? 'progressbar' : undefined}
            accessibilityLabel={`${macro.label}, ${currentLabel}${targetLabel}`}
            accessibilityValue={
              hasTarget
                ? {
                    min: 0,
                    max: Math.max(1, Math.round(targetValue)),
                    now: Math.min(Math.round(currentValue), Math.max(1, Math.round(targetValue))),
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
              {formatMacroValue(currentValue)}
              {hasTarget ? ` / ${formatMacroValue(targetValue)}` : ''}
              {unit}
            </Text>
            {hasTarget && (
              <View className="h-1 mt-1 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                {progress > 0 && (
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
  );
}
