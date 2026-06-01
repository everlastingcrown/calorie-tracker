import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';

export default function TabLayout() {
  const { isDark } = useResolvedTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#10b981',
        tabBarInactiveTintColor: isDark ? '#6b7280' : '#9ca3af',
        tabBarStyle: {
          backgroundColor: isDark ? '#1f2937' : '#ffffff',
          borderTopColor: isDark ? '#374151' : '#f3f4f6',
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
        ...(Platform.OS === 'android' && {
          tabBarPressColor: 'rgba(16, 185, 129, 0.12)',
        }),
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Diary' }} />
      <Tabs.Screen name="search" options={{ href: null }} />
      <Tabs.Screen name="history" options={{ title: 'History' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
