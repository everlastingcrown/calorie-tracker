import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CountryCodePreference } from '@/stores/preferencesStore';
import { FOOD_COUNTRY_OPTIONS } from '@/utils/foodCountryPreferences';
import type { SettingsSectionStyles } from './settingsStyles';

interface FoodCountryPickerModalProps extends Pick<
  SettingsSectionStyles,
  'cardStyle' | 'cardTitleStyle'
> {
  countryCode: CountryCodePreference;
  isDark: boolean;
  onClose: () => void;
  onSelect: (countryCode: CountryCodePreference) => void;
  visible: boolean;
}

export function FoodCountryPickerModal({
  cardStyle,
  cardTitleStyle,
  countryCode,
  isDark,
  onClose,
  onSelect,
  visible,
}: FoodCountryPickerModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        className="flex-1 justify-end bg-black/40"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss food country picker"
      >
        <Pressable
          className="rounded-t-2xl px-4 pt-4 pb-6 border"
          style={cardStyle}
          onPress={(event) => event.stopPropagation()}
          testID="food-country-picker"
        >
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-semibold" style={cardTitleStyle}>
              Food country
            </Text>
            <Pressable
              onPress={onClose}
              className="p-2"
              accessibilityRole="button"
              accessibilityLabel="Close food country picker"
            >
              <Ionicons name="close" size={22} color={isDark ? '#d1d5db' : '#4b5563'} />
            </Pressable>
          </View>
          <ScrollView
            className="rounded-xl border"
            style={{ borderColor: cardStyle.borderColor, maxHeight: 360 }}
          >
            {FOOD_COUNTRY_OPTIONS.map((option, index) => {
              const selected = countryCode === option.value;
              const isLast = index === FOOD_COUNTRY_OPTIONS.length - 1;
              return (
                <Pressable
                  key={option.value ?? 'none'}
                  onPress={() => onSelect(option.value)}
                  className="px-4 py-3 border-b"
                  style={{
                    backgroundColor: selected ? '#10b981' : isDark ? '#111827' : '#f9fafb',
                    borderBottomWidth: isLast ? 0 : 1,
                    borderColor: cardStyle.borderColor,
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${option.label} food country`}
                >
                  <Text
                    className="font-semibold"
                    style={{ color: selected ? '#ffffff' : isDark ? '#d1d5db' : '#374151' }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
