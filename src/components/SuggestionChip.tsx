import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatEnergy, type UnitPreference } from '@/stores/preferencesStore';
import { FoodNameText } from '@/components/FoodNameText';

interface SuggestionChipProps {
  foodName: string;
  quantityG: number;
  calories: number;
  units?: UnitPreference;
  onAdd: () => void;
  onDismiss: () => void;
}

export const suggestionChipStyles = StyleSheet.create({
  dismissButton: {
    alignItems: 'center',
    backgroundColor: '#d1fae5',
    borderColor: '#10b981',
    borderRadius: 14,
    borderWidth: 1,
    flexShrink: 0,
    height: 28,
    justifyContent: 'center',
    marginLeft: 8,
    width: 28,
  },
  dismissText: {
    color: '#065f46',
    fontSize: 18,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 20,
    textAlign: 'center',
  },
});

export function SuggestionChip({
  foodName,
  quantityG,
  calories,
  units = 'imperial',
  onAdd,
  onDismiss,
}: SuggestionChipProps) {
  return (
    <View className="flex-row items-center bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 mr-2">
      <TouchableOpacity
        onPress={onAdd}
        accessibilityLabel={`Add ${foodName}`}
        accessibilityRole="button"
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      >
        <FoodNameText
          name={foodName}
          className="text-gray-800 dark:text-gray-100 font-medium text-sm"
          style={{ maxWidth: 120 }}
        />
        <Text className="text-xs text-emerald-600 mt-0.5">
          {quantityG}g · {formatEnergy(calories, units)}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={onDismiss}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityLabel={`Dismiss ${foodName} suggestion`}
        accessibilityRole="button"
        style={suggestionChipStyles.dismissButton}
        testID={`dismiss-suggestion-${foodName}`}
      >
        <Text style={suggestionChipStyles.dismissText}>×</Text>
      </TouchableOpacity>
    </View>
  );
}
