import { Ionicons } from '@expo/vector-icons';
import { Text, TouchableOpacity, View } from 'react-native';
import { FoodNameText } from '@/components/FoodNameText';
import { FoodQualityIndicator } from '@/components/FoodQualityIndicator';
import { FoodSourceReveal } from '@/components/FoodSourceReveal';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { brandedFoodDisplayBrand } from '@/utils/foodBrand';
import type { Food } from '@/types';

interface FoodSearchResultRowProps {
  food: Food;
  subtitle: string;
  index: number;
  compact?: boolean;
  selectLabel: string;
  onSelect: () => void;
  showSource: boolean;
  onRevealSource: () => void;
  action?: { label: string; text: string; onPress: () => void };
  trailingText?: string;
  onDismissRecent?: () => void;
}

/** The same food selection row is used by diary search and saved meal editing. */
export function FoodSearchResultRow({
  food,
  subtitle,
  index,
  compact = false,
  selectLabel,
  onSelect,
  showSource,
  onRevealSource,
  action,
  trailingText,
  onDismissRecent,
}: FoodSearchResultRowProps) {
  const { isDark } = useResolvedTheme();
  const displayBrand = brandedFoodDisplayBrand(food);

  return (
    <TouchableOpacity
      onPress={onSelect}
      onLongPress={onRevealSource}
      delayLongPress={350}
      className={`flex-row items-center px-4 ${compact ? 'py-1.5' : 'py-3'}${index > 0 ? ' border-t border-gray-100 dark:border-gray-700' : ''}`}
      activeOpacity={0.6}
      accessibilityLabel={selectLabel}
      accessibilityHint={`Long press to ${showSource ? 'hide' : 'show'} product source information`}
      accessibilityRole="button"
      accessibilityState={{ expanded: showSource }}
      accessibilityActions={[
        { name: 'toggleSource', label: `${showSource ? 'Hide' : 'Show'} source information` },
      ]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'toggleSource') onRevealSource();
      }}
    >
      <View className="flex-1 mr-3">
        <FoodNameText name={food.name} className="text-gray-900 dark:text-gray-50 font-medium" />
        {displayBrand && (
          <Text className="text-gray-500 dark:text-gray-400 text-xs mt-0.5" numberOfLines={1}>
            {displayBrand}
          </Text>
        )}
        <View className="flex-row items-center mt-0.5">
          <Text className="text-xs text-gray-400 flex-1" numberOfLines={1}>
            {subtitle}
          </Text>
          <FoodQualityIndicator quality={food.quality} className="ml-1" />
        </View>
        <FoodSourceReveal food={food} visible={showSource} />
      </View>
      {trailingText && <Text className="text-emerald-500 text-lg ml-2">{trailingText}</Text>}
      {action && (
        <TouchableOpacity
          onPress={(event) => {
            event.stopPropagation();
            action.onPress();
          }}
          className="items-center justify-center px-0.5"
          style={{ minWidth: 44, minHeight: 44 }}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          <View className="px-1 py-1" testID={`food-search-row-action-visual-${food.id}`}>
            <Text className="text-emerald-500 text-xs font-medium">{action.text}</Text>
          </View>
        </TouchableOpacity>
      )}
      {onDismissRecent && (
        <TouchableOpacity
          onPress={(event) => {
            event.stopPropagation();
            onDismissRecent();
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="ml-3"
          accessibilityRole="button"
          accessibilityLabel={`Remove ${food.name} from recent foods`}
        >
          <Ionicons name="close-circle" size={18} color={isDark ? '#9ca3af' : '#6b7280'} />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}
