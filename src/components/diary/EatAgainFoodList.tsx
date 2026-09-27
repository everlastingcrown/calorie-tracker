import { Text, View } from 'react-native';
import { FoodNameText } from '@/components/FoodNameText';
import { EAT_AGAIN_ITEM_LIMIT, type EnrichedEntry } from '@/eatAgain';

interface EatAgainFoodListProps {
  entries: EnrichedEntry[];
  describeServing?: (entry: EnrichedEntry) => string;
}

export function EatAgainFoodList({ entries, describeServing }: EatAgainFoodListProps) {
  return (
    <View accessibilityRole="list">
      {entries.slice(0, EAT_AGAIN_ITEM_LIMIT).map((entry) => (
        <View
          key={entry.id}
          accessible
          role="listitem"
          accessibilityLabel={
            describeServing ? `${entry.food.name} (${describeServing(entry)})` : entry.food.name
          }
          className="flex-row items-start mt-1"
        >
          <Text accessible={false} className="text-sm text-gray-400 mr-2">
            •
          </Text>
          <FoodNameText
            name={
              describeServing ? `${entry.food.name} (${describeServing(entry)})` : entry.food.name
            }
            className="flex-1 text-sm text-gray-700 dark:text-gray-200"
          />
        </View>
      ))}
      {entries.length > EAT_AGAIN_ITEM_LIMIT && (
        <Text className="text-xs text-gray-400 mt-1">
          +{entries.length - EAT_AGAIN_ITEM_LIMIT} more foods
        </Text>
      )}
    </View>
  );
}
