import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type TabRouteName = 'index' | 'search' | 'history' | 'settings';

export const TAB_ICON_NAMES: Record<
  TabRouteName,
  {
    active: IoniconName;
    inactive: IoniconName;
  }
> = {
  index: {
    active: 'book',
    inactive: 'book-outline',
  },
  search: {
    active: 'search',
    inactive: 'search-outline',
  },
  history: {
    active: 'time',
    inactive: 'time-outline',
  },
  settings: {
    active: 'settings',
    inactive: 'settings-outline',
  },
};

export function getTabIconName(routeName: TabRouteName, focused: boolean): IoniconName {
  return focused ? TAB_ICON_NAMES[routeName].active : TAB_ICON_NAMES[routeName].inactive;
}

interface TabIconProps {
  routeName: TabRouteName;
  focused: boolean;
  color: string;
  size: number;
}

export function TabIcon({ routeName, focused, color, size }: TabIconProps) {
  return <Ionicons name={getTabIconName(routeName, focused)} size={size} color={color} />;
}
