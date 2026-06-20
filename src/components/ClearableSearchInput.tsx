import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { TextInput, TouchableOpacity, View, type TextInputProps } from 'react-native';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface ClearableSearchInputProps extends TextInputProps {
  containerClassName?: string;
  inputClassName?: string;
  clearAccessibilityLabel: string;
  clearIconColor?: string;
  clearIconName?: IoniconName;
}

export function ClearableSearchInput({
  containerClassName,
  inputClassName,
  clearAccessibilityLabel,
  clearIconColor = '#6b7280',
  clearIconName = 'close-circle',
  value,
  onChangeText,
  ...inputProps
}: ClearableSearchInputProps) {
  const showClearButton = typeof value === 'string' && value.length > 0;

  return (
    <View className={containerClassName}>
      <TextInput
        {...inputProps}
        className={inputClassName}
        value={value}
        onChangeText={onChangeText}
      />
      {showClearButton && (
        <TouchableOpacity
          onPress={() => onChangeText?.('')}
          className="absolute right-2 top-0 bottom-0 w-8 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel={clearAccessibilityLabel}
        >
          <Ionicons name={clearIconName} size={20} color={clearIconColor} />
        </TouchableOpacity>
      )}
    </View>
  );
}
