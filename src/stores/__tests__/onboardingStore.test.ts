import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

const mockSecureStorage = new Map<string, string>();
const mockAppPreferences = new Map<string, string>();

jest.mock('@/db/database', () => ({
  getDatabase: () => ({
    getFirstSync: (_query: string, [key]: string[]) =>
      mockAppPreferences.has(key) ? { value: mockAppPreferences.get(key) } : null,
    runSync: (_query: string, [key, value]: string[]) => {
      mockAppPreferences.set(key, value);
    },
  }),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStorage.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStorage.set(key, value);
  }),
}));

function loadOnboardingStore(
  platform: 'android' | 'ios' | 'web'
): typeof import('../onboardingStore').useOnboardingStore {
  jest.resetModules();
  jest.doMock('react-native', () => ({
    __esModule: true,
    Platform: { OS: platform },
  }));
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
    mockAppPreferences.clear();
  });

  it('persists completed onboarding on native secure storage', async () => {
    const useOnboardingStore = loadOnboardingStore('android');

    await useOnboardingStore.getState().completeOnboarding();

    expect(mockSecureStorage.get('health-disclaimer-accepted-version')).toBe('1');

    const reloaded = loadOnboardingStore('android');
    await reloaded.getState().loadOnboardingStatus();

    expect(reloaded.getState().completed).toBe(true);
    expect(reloaded.getState().disclaimerAccepted).toBe(true);
  });

  it('treats a fresh install as not having accepted the disclaimer', async () => {
    const useOnboardingStore = loadOnboardingStore('android');

    await useOnboardingStore.getState().loadOnboardingStatus();

    expect(useOnboardingStore.getState()).toMatchObject({
      completed: false,
      disclaimerAccepted: false,
      hydrated: true,
    });
  });

  it('does not re-prompt when the current disclaimer version was accepted', async () => {
    mockSecureStorage.set('onboarding-completed', '1');
    mockSecureStorage.set('health-disclaimer-accepted-version', '1');
    const useOnboardingStore = loadOnboardingStore('android');

    await useOnboardingStore.getState().loadOnboardingStatus();

    expect(useOnboardingStore.getState()).toMatchObject({
      completed: true,
      disclaimerAccepted: true,
      hydrated: true,
    });
  });

  it('re-prompts when the accepted disclaimer version is stale', async () => {
    mockSecureStorage.set('onboarding-completed', '1');
    mockSecureStorage.set('health-disclaimer-accepted-version', '0');
    const useOnboardingStore = loadOnboardingStore('android');

    await useOnboardingStore.getState().loadOnboardingStatus();

    expect(useOnboardingStore.getState()).toMatchObject({
      completed: true,
      disclaimerAccepted: false,
      hydrated: true,
    });
  });

  it('records acceptance using the current version', async () => {
    const useOnboardingStore = loadOnboardingStore('android');

    await useOnboardingStore.getState().acceptHealthDisclaimer();

    expect(mockSecureStorage.get('health-disclaimer-accepted-version')).toBe('1');
    expect(useOnboardingStore.getState().disclaimerAccepted).toBe(true);
  });

  it('migrates the tutorial flag only when iOS onboarding existed before launch', async () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockSecureStorage.set('diary-tutorial-completed', '1');
    const freshInstall = loadOnboardingStore('ios');

    await freshInstall.getState().loadOnboardingStatus();
    expect(mockAppPreferences.has('diary-tutorial-completed')).toBe(false);

    await freshInstall.getState().completeOnboarding();
    const afterOnboarding = loadOnboardingStore('ios');
    await afterOnboarding.getState().loadOnboardingStatus();
    expect(mockAppPreferences.has('diary-tutorial-completed')).toBe(false);

    mockAppPreferences.clear();
    const directCompletion = loadOnboardingStore('ios');
    await directCompletion.getState().completeOnboarding();
    expect(mockAppPreferences.has('diary-tutorial-completed')).toBe(false);

    mockAppPreferences.clear();
    mockAppPreferences.set('onboarding-completed', '1');
    const existingInstall = loadOnboardingStore('ios');
    await existingInstall.getState().loadOnboardingStatus();
    expect(mockAppPreferences.get('diary-tutorial-completed')).toBe('1');
  });
});
