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

    expect(mockSecureStorage.get('health-disclaimer-accepted-version')).toBe('1');

    const reloaded = loadOnboardingStore('android');
    await reloaded.getState().loadOnboardingStatus();

    expect(reloaded.getState().completed).toBe(true);
  });
});
