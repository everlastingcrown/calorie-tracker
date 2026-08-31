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
): typeof import('../foodLongPressHintStore').useFoodLongPressHintStore {
  jest.resetModules();
  mockPlatformOS = platform;
  let useFoodLongPressHintStore: typeof import('../foodLongPressHintStore').useFoodLongPressHintStore;
  jest.isolateModules(() => {
    useFoodLongPressHintStore = require('../foodLongPressHintStore').useFoodLongPressHintStore;
  });
  return useFoodLongPressHintStore!;
}

describe('foodLongPressHintStore', () => {
  beforeEach(() => {
    installMockLocalStorage();
    globalThis.localStorage.clear();
    mockSecureStorage.clear();
  });

  it('allows the first hint after hydration when it has not been dismissed', async () => {
    const store = loadStore('web');

    await store.getState().loadDismissedStatus();

    expect(store.getState()).toMatchObject({ dismissed: false, hydrated: true });
  });

  it('persists dismissal on web and does not show again after reload', async () => {
    const store = loadStore('web');

    await store.getState().dismiss();

    expect(globalThis.localStorage.getItem('calorie-tracker:food-long-press-hint-dismissed')).toBe(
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
