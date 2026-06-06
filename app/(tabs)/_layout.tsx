import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { TabIcon, type TabRouteName } from '@/navigation/tabIcons';

function tabBarIcon(routeName: TabRouteName) {
  return function Icon({
    focused,
    color,
    size,
  }: {
    focused: boolean;
    color: string;
    size: number;
  }) {
    return <TabIcon routeName={routeName} focused={focused} color={color} size={size} />;
  };
}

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
      <Tabs.Screen name="index" options={{ title: 'Diary', tabBarIcon: tabBarIcon('index') }} />
      <Tabs.Screen
        name="search"
        options={{ title: 'Search', href: null, tabBarIcon: tabBarIcon('search') }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'History', tabBarIcon: tabBarIcon('history') }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: tabBarIcon('settings') }}
      />
    </Tabs>
  );
}
