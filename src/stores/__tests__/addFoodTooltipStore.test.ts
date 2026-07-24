import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

const mockSecureStorage = new Map<string, string>();
let mockPlatformOS: 'android' | 'web' = 'web';

jest.mock('react-native', () => ({
  __esModule: true,
  Platform: {
    get OS() {
      return mockPlatformOS;
    },
  },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStorage.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStorage.set(key, value);
  }),
}));

function loadStore(
  platform: 'android' | 'web'
): typeof import('../addFoodTooltipStore').useAddFoodTooltipStore {
  jest.resetModules();
  mockPlatformOS = platform;
  let useAddFoodTooltipStore: typeof import('../addFoodTooltipStore').useAddFoodTooltipStore;
  jest.isolateModules(() => {
    useAddFoodTooltipStore = require('../addFoodTooltipStore').useAddFoodTooltipStore;
  });
  return useAddFoodTooltipStore!;
}

describe('addFoodTooltipStore', () => {
  beforeEach(() => {
    installMockLocalStorage();
    globalThis.localStorage.clear();
    mockSecureStorage.clear();
  });

  it('persists dismissal on web', async () => {
    const store = loadStore('web');

    await store.getState().dismiss();

    expect(globalThis.localStorage.getItem('calorie-tracker:add-food-hold-tooltip-dismissed')).toBe(
      '1'
    );

    const reloaded = loadStore('web');
    await reloaded.getState().loadDismissedStatus();
    expect(reloaded.getState()).toMatchObject({ dismissed: true, hydrated: true });
  });

  it('persists dismissal in native secure storage', async () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const store = loadStore('android');

    await store.getState().dismiss();

    const reloaded = loadStore('android');
    await reloaded.getState().loadDismissedStatus();
    expect(reloaded.getState()).toMatchObject({ dismissed: true, hydrated: true });
  });
});
