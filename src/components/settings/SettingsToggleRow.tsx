import { Switch, Text, View } from 'react-native';

interface SettingsToggleRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isDark: boolean;
  accessibilityLabel?: string;
  isLast?: boolean;
}

export function SettingsToggleRow({
  label,
  description,
  value,
  onValueChange,
  isDark,
  accessibilityLabel = label,
  isLast = false,
}: SettingsToggleRowProps) {
  return (
    <View
      className={`flex-row items-center py-3 ${isLast ? '' : 'border-b'}`}
      style={isLast ? undefined : { borderColor: isDark ? '#374151' : '#e5e7eb' }}
    >
      <View className="flex-1 mr-4">
        <Text className="text-sm font-medium" style={{ color: isDark ? '#f9fafb' : '#1f2937' }}>
          {label}
        </Text>
        {description ? <Text className="text-xs text-gray-400 mt-0.5">{description}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: isDark ? '#4b5563' : '#d1d5db', true: '#10b981' }}
        thumbColor="#ffffff"
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}
