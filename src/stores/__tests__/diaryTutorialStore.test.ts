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
): typeof import('../diaryTutorialStore').useDiaryTutorialStore {
  jest.resetModules();
  mockPlatformOS = platform;
  let useDiaryTutorialStore: typeof import('../diaryTutorialStore').useDiaryTutorialStore;
  jest.isolateModules(() => {
    useDiaryTutorialStore = require('../diaryTutorialStore').useDiaryTutorialStore;
  });
  return useDiaryTutorialStore!;
}

describe('diaryTutorialStore', () => {
  beforeEach(() => {
    installMockLocalStorage();
    globalThis.localStorage.clear();
    mockSecureStorage.clear();
  });

  it('shows the guide after hydration when it has not been completed', async () => {
    const store = loadStore('web');

    await store.getState().loadCompletionStatus();

    expect(store.getState()).toMatchObject({ completed: false, hydrated: true });
  });

  it('persists completion on web across store reloads', async () => {
    const store = loadStore('web');

    await store.getState().complete();

    expect(globalThis.localStorage.getItem('calorie-tracker:diary-tutorial-completed')).toBe('1');
    const reloaded = loadStore('web');
    await reloaded.getState().loadCompletionStatus();
    expect(reloaded.getState()).toMatchObject({ completed: true, hydrated: true });
  });

  it('persists completion in native secure storage', async () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const store = loadStore('android');

    await store.getState().complete();

    const reloaded = loadStore('android');
    await reloaded.getState().loadCompletionStatus();
    expect(reloaded.getState()).toMatchObject({ completed: true, hydrated: true });
  });
});
