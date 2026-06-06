import { getTabIconName, TAB_ICON_NAMES, type TabRouteName } from '../tabIcons';

describe('tab icons', () => {
  const expectedIcons: Record<TabRouteName, { active: string; inactive: string }> = {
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

  it('defines recognizable icons for every tab route', () => {
    expect(TAB_ICON_NAMES).toEqual(expectedIcons);
  });

  it('uses filled icons for focused tabs and outline icons otherwise', () => {
    for (const routeName of Object.keys(expectedIcons) as TabRouteName[]) {
      expect(getTabIconName(routeName, true)).toBe(expectedIcons[routeName].active);
      expect(getTabIconName(routeName, false)).toBe(expectedIcons[routeName].inactive);
    }
  });
});
