import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

const draft = {
  metric: { weight: '80', heightCm: '180', heightFt: '', heightIn: '', weeklyRate: '0.5' },
  imperial: { weight: '176', heightCm: '', heightFt: '5', heightIn: '11', weeklyRate: '1' },
  age: '35',
  sex: 'male' as const,
  activity: 'active' as const,
  goal: 'lose' as const,
};

const mockDb = {
  getFirstSync: jest.fn(),
  runSync: jest.fn(),
};

function loadStoreModule(platform = 'web') {
  jest.doMock('@/db/database', () => ({ getDatabase: jest.fn(() => mockDb) }));
  jest.doMock('react-native', () => ({ Platform: { OS: platform } }));
  return require('../calorieTargetCalculatorStore') as typeof import('../calorieTargetCalculatorStore');
}

describe('calorieTargetCalculatorStore', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    installMockLocalStorage();
    globalThis.localStorage.clear();
  });

  it('keeps a new calculator clean', () => {
    const { useCalorieTargetCalculatorStore } = loadStoreModule();

    useCalorieTargetCalculatorStore.getState().loadDraft();

    expect(useCalorieTargetCalculatorStore.getState()).toMatchObject({
      draft: null,
      hydrated: true,
    });
  });

  it('persists and reloads the shared metric and imperial draft', () => {
    const { useCalorieTargetCalculatorStore } = loadStoreModule();
    useCalorieTargetCalculatorStore.getState().saveDraft(draft);

    jest.resetModules();
    const reloaded = loadStoreModule();
    reloaded.useCalorieTargetCalculatorStore.getState().loadDraft();

    expect(reloaded.useCalorieTargetCalculatorStore.getState().draft).toEqual(draft);
  });

  it('ignores malformed persisted drafts', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:calorieTargetCalculatorDraft',
      JSON.stringify({ ...draft, activity: 'extreme' })
    );
    const { useCalorieTargetCalculatorStore } = loadStoreModule();

    useCalorieTargetCalculatorStore.getState().loadDraft();

    expect(useCalorieTargetCalculatorStore.getState().draft).toBeNull();
  });

  it('persists and reloads the draft from native app preferences', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const { useCalorieTargetCalculatorStore, CALORIE_TARGET_CALCULATOR_DRAFT_KEY } =
      loadStoreModule('android');
    useCalorieTargetCalculatorStore.getState().saveDraft(draft);

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      CALORIE_TARGET_CALCULATOR_DRAFT_KEY,
      JSON.stringify(draft),
      expect.any(String),
    ]);

    mockDb.getFirstSync.mockReturnValue({ value: JSON.stringify(draft) });
    jest.resetModules();
    const reloaded = loadStoreModule('android');
    reloaded.useCalorieTargetCalculatorStore.getState().loadDraft();

    expect(reloaded.useCalorieTargetCalculatorStore.getState().draft).toEqual(draft);
  });
});
