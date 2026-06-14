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

function loadOnboardingStore(
  platform: 'android' | 'web'
): typeof import('../onboardingStore').useOnboardingStore {
  jest.resetModules();
  mockPlatformOS = platform;
  let useOnboardingStore: typeof import('../onboardingStore').useOnboardingStore;
  jest.isolateModules(() => {
    useOnboardingStore = require('../onboardingStore').useOnboardingStore;
  });
  return useOnboardingStore!;
}

describe('onboardingStore', () => {
  beforeEach(() => {
    installMockLocalStorage();
    globalThis.localStorage.clear();
    mockSecureStorage.clear();
  });

  it('persists completed onboarding on native secure storage', async () => {
    const useOnboardingStore = loadOnboardingStore('android');

    await useOnboardingStore.getState().completeOnboarding();

    const reloaded = loadOnboardingStore('android');
    await reloaded.getState().loadOnboardingStatus();

    expect(reloaded.getState().completed).toBe(true);
  });

  it('persists skipped branded database suggestions on web storage', async () => {
    const useOnboardingStore = loadOnboardingStore('web');

    await useOnboardingStore.getState().skipBrandedDatabaseSuggestion();

    const reloaded = loadOnboardingStore('web');
    await reloaded.getState().loadOnboardingStatus();

    expect(reloaded.getState().brandedDatabaseSuggestionSkipped).toBe(true);
    expect(reloaded.getState().brandedDatabaseSuggestionDismissedForSession).toBe(false);
  });

  it('dismisses branded database suggestions for the current session only', () => {
    const useOnboardingStore = loadOnboardingStore('web');

    useOnboardingStore.getState().remindBrandedDatabaseSuggestionLater();

    expect(useOnboardingStore.getState().brandedDatabaseSuggestionSkipped).toBe(false);
    expect(useOnboardingStore.getState().brandedDatabaseSuggestionDismissedForSession).toBe(true);
  });
});
