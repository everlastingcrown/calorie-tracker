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

  it('seeds conservative weekly rates for both measurement systems', () => {
    const { createEmptyCalorieTargetCalculatorDraft } = loadStoreModule();

    const emptyDraft = createEmptyCalorieTargetCalculatorDraft();

    expect(emptyDraft.metric.weeklyRate).toBe('0.25');
    expect(emptyDraft.imperial.weeklyRate).toBe('0.5');
  });

  it('requires and persists acceptance of the current calculator disclaimer', () => {
    const {
      useCalorieTargetCalculatorStore,
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY,
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION,
    } = loadStoreModule();

    useCalorieTargetCalculatorStore.getState().loadDraft();
    expect(useCalorieTargetCalculatorStore.getState().disclaimerAccepted).toBe(false);

    useCalorieTargetCalculatorStore.getState().acceptDisclaimer();

    expect(useCalorieTargetCalculatorStore.getState().disclaimerAccepted).toBe(true);
    expect(
      globalThis.localStorage.getItem(`calorie-tracker:${CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY}`)
    ).toBe(CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION);
  });

  it('requires acceptance again when the calculator disclaimer version changes', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:calorieTargetCalculatorDisclaimerVersion',
      '0'
    );
    const { useCalorieTargetCalculatorStore } = loadStoreModule();

    useCalorieTargetCalculatorStore.getState().loadDraft();

    expect(useCalorieTargetCalculatorStore.getState().disclaimerAccepted).toBe(false);
  });

  it('records and reloads disclaimer acceptance on Android without saving targets', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockDb.getFirstSync.mockReturnValue(null);
    const {
      useCalorieTargetCalculatorStore,
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY,
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION,
    } = loadStoreModule('android');
    useCalorieTargetCalculatorStore.getState().loadDraft();
    expect(useCalorieTargetCalculatorStore.getState().disclaimerAccepted).toBe(false);
    useCalorieTargetCalculatorStore.getState().acceptDisclaimer();
    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY,
      CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION,
      expect.any(String),
    ]);
    mockDb.getFirstSync.mockImplementation((_sql: string, keys: string[]) =>
      keys[0] === CALORIE_TARGET_CALCULATOR_DISCLAIMER_KEY
        ? { value: CALORIE_TARGET_CALCULATOR_DISCLAIMER_VERSION }
        : null
    );
    jest.resetModules();
    const reloaded = loadStoreModule('android');
    reloaded.useCalorieTargetCalculatorStore.getState().loadDraft();
    expect(reloaded.useCalorieTargetCalculatorStore.getState().disclaimerAccepted).toBe(true);
  });

  it('migrates a legacy sedentary draft to the light option', () => {
    globalThis.localStorage.setItem(
      'calorie-tracker:calorieTargetCalculatorDraft',
      JSON.stringify({ ...draft, activity: 'sedentary' })
    );
    const { useCalorieTargetCalculatorStore } = loadStoreModule();

    useCalorieTargetCalculatorStore.getState().loadDraft();

    expect(useCalorieTargetCalculatorStore.getState().draft).toEqual({
      ...draft,
      activity: 'light',
    });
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

  it('coalesces native draft persistence so typing does not write SQLite per keystroke', () => {
    jest.useFakeTimers();
    delete (globalThis as { localStorage?: Storage }).localStorage;
    const { useCalorieTargetCalculatorStore, CALORIE_TARGET_CALCULATOR_DRAFT_KEY } =
      loadStoreModule('ios');
    const latestDraft = { ...draft, age: '36' };

    useCalorieTargetCalculatorStore.getState().saveDraft(draft);
    useCalorieTargetCalculatorStore.getState().saveDraft(latestDraft);

    expect(useCalorieTargetCalculatorStore.getState().draft).toEqual(latestDraft);
    expect(mockDb.runSync).not.toHaveBeenCalled();

    jest.advanceTimersByTime(300);

    expect(mockDb.runSync).toHaveBeenCalledTimes(1);
    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      CALORIE_TARGET_CALCULATOR_DRAFT_KEY,
      JSON.stringify(latestDraft),
      expect.any(String),
    ]);

    mockDb.getFirstSync.mockReturnValue({ value: JSON.stringify(latestDraft) });
    jest.resetModules();
    const reloaded = loadStoreModule('ios');
    reloaded.useCalorieTargetCalculatorStore.getState().loadDraft();

    expect(reloaded.useCalorieTargetCalculatorStore.getState().draft).toEqual(latestDraft);
    jest.useRealTimers();
  });
});
