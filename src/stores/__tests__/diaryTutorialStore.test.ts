import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

const mockSecureStorage = new Map<string, string>();
const mockAppPreferences = new Map<string, string>();
let mockPlatformOS: 'android' | 'ios' | 'web' = 'web';

jest.mock('@/db/database', () => ({
  getDatabase: () => ({
    getFirstSync: (_query: string, [key]: string[]) =>
      mockAppPreferences.has(key) ? { value: mockAppPreferences.get(key) } : null,
    runSync: (_query: string, [key, value]: string[]) => {
      mockAppPreferences.set(key, value);
    },
  }),
}));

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

function loadModule(platform: 'android' | 'ios' | 'web'): typeof import('../diaryTutorialStore') {
  jest.resetModules();
  mockPlatformOS = platform;
  let tutorialModule: typeof import('../diaryTutorialStore');
  jest.isolateModules(() => {
    tutorialModule = require('../diaryTutorialStore');
  });
  return tutorialModule!;
}

function loadStore(platform: 'android' | 'ios' | 'web') {
  return loadModule(platform).useDiaryTutorialStore;
}

describe('diaryTutorialStore', () => {
  beforeEach(() => {
    installMockLocalStorage();
    globalThis.localStorage.clear();
    mockSecureStorage.clear();
    mockAppPreferences.clear();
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

  it('ignores a stale iOS keychain flag after reinstall and stores completion in app data', async () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockSecureStorage.set('diary-tutorial-completed', '1');
    const { initializeIosDiaryTutorialCompletion, useDiaryTutorialStore: store } =
      loadModule('ios');

    await initializeIosDiaryTutorialCompletion(false);
    await initializeIosDiaryTutorialCompletion(true);

    await store.getState().loadCompletionStatus();
    expect(store.getState()).toMatchObject({ completed: false, hydrated: true });

    await store.getState().complete();
    expect(mockAppPreferences.get('diary-tutorial-completed')).toBe('1');

    const reloaded = loadStore('ios');
    await reloaded.getState().loadCompletionStatus();
    expect(reloaded.getState()).toMatchObject({ completed: true, hydrated: true });
  });

  it('migrates the completed guide flag for an existing iOS install', async () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockSecureStorage.set('diary-tutorial-completed', '1');
    const { initializeIosDiaryTutorialCompletion, useDiaryTutorialStore } = loadModule('ios');

    await initializeIosDiaryTutorialCompletion(true);
    await useDiaryTutorialStore.getState().loadCompletionStatus();

    expect(useDiaryTutorialStore.getState()).toMatchObject({ completed: true, hydrated: true });
    expect(mockAppPreferences.get('diary-tutorial-ios-storage-migrated')).toBe('1');
  });
});
