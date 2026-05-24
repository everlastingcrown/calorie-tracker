const mockRequireNativeModule = jest.fn();
const mockGetDatabase = jest.fn(() => ({
  databasePath: '/data/user/0/app/files/SQLite/calorie_tracker.db',
}));

function loadWidgetModule(platform: 'android' | 'ios' | 'web'): {
  refreshAndroidCalorieWidget: typeof import('../CalorieWidget').refreshAndroidCalorieWidget;
} {
  jest.resetModules();
  jest.doMock('react-native', () => ({
    __esModule: true,
    Platform: { OS: platform },
  }));
  jest.doMock('react-native/Libraries/Utilities/Platform', () => ({
    __esModule: true,
    default: { OS: platform },
    OS: platform,
  }));
  jest.doMock('expo-modules-core', () => ({
    __esModule: true,
    requireNativeModule: mockRequireNativeModule,
  }));
  jest.doMock('@/db/database', () => ({
    __esModule: true,
    getDatabase: mockGetDatabase,
  }));

  return require('../CalorieWidget') as typeof import('../CalorieWidget');
}

describe('CalorieWidget', () => {
  beforeEach(() => {
    mockRequireNativeModule.mockReset();
    mockGetDatabase.mockClear();
    mockGetDatabase.mockReturnValue({
      databasePath: '/data/user/0/app/files/SQLite/calorie_tracker.db',
    });
  });

  it('does not load the native module outside Android', () => {
    const { refreshAndroidCalorieWidget } = loadWidgetModule('ios');

    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).not.toHaveBeenCalled();
    expect(mockGetDatabase).not.toHaveBeenCalled();
  });

  it('refreshes the Android widget through the native module', () => {
    const refresh = jest.fn().mockResolvedValue(undefined);
    mockRequireNativeModule.mockReturnValue({ refresh });
    const { refreshAndroidCalorieWidget } = loadWidgetModule('android');

    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).toHaveBeenCalledWith('CalorieWidget');
    expect(refresh).toHaveBeenCalledWith('/data/user/0/app/files/SQLite/calorie_tracker.db');
  });

  it('caches the resolved Android native module', () => {
    const refresh = jest.fn().mockResolvedValue(undefined);
    mockRequireNativeModule.mockReturnValue({ refresh });
    const { refreshAndroidCalorieWidget } = loadWidgetModule('android');

    refreshAndroidCalorieWidget();
    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenNthCalledWith(1, '/data/user/0/app/files/SQLite/calorie_tracker.db');
    expect(refresh).toHaveBeenNthCalledWith(2, '/data/user/0/app/files/SQLite/calorie_tracker.db');
  });

  it('ignores missing Android native module errors', () => {
    mockRequireNativeModule.mockImplementation(() => {
      throw new Error('Native module not found');
    });
    const { refreshAndroidCalorieWidget } = loadWidgetModule('android');

    expect(() => refreshAndroidCalorieWidget()).not.toThrow();
    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).toHaveBeenCalledTimes(1);
    expect(mockGetDatabase).not.toHaveBeenCalled();
  });

  it('ignores database path lookup errors', () => {
    const refresh = jest.fn().mockResolvedValue(undefined);
    mockRequireNativeModule.mockReturnValue({ refresh });
    mockGetDatabase.mockImplementation(() => {
      throw new Error('Database unavailable');
    });
    const { refreshAndroidCalorieWidget } = loadWidgetModule('android');

    expect(() => refreshAndroidCalorieWidget()).not.toThrow();

    expect(refresh).not.toHaveBeenCalled();
  });
});
