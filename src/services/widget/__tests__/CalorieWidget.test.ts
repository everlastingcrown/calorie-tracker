const mockRequireNativeModule = jest.fn();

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

  return require('../CalorieWidget') as typeof import('../CalorieWidget');
}

describe('CalorieWidget', () => {
  beforeEach(() => {
    mockRequireNativeModule.mockReset();
  });

  it('does not load the native module outside Android', () => {
    const { refreshAndroidCalorieWidget } = loadWidgetModule('ios');

    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).not.toHaveBeenCalled();
  });

  it('refreshes the Android widget through the native module', () => {
    const refresh = jest.fn().mockResolvedValue(undefined);
    mockRequireNativeModule.mockReturnValue({ refresh });
    const { refreshAndroidCalorieWidget } = loadWidgetModule('android');

    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).toHaveBeenCalledWith('CalorieWidget');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('caches the resolved Android native module', () => {
    const refresh = jest.fn().mockResolvedValue(undefined);
    mockRequireNativeModule.mockReturnValue({ refresh });
    const { refreshAndroidCalorieWidget } = loadWidgetModule('android');

    refreshAndroidCalorieWidget();
    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('ignores missing Android native module errors', () => {
    mockRequireNativeModule.mockImplementation(() => {
      throw new Error('Native module not found');
    });
    const { refreshAndroidCalorieWidget } = loadWidgetModule('android');

    expect(() => refreshAndroidCalorieWidget()).not.toThrow();
    refreshAndroidCalorieWidget();

    expect(mockRequireNativeModule).toHaveBeenCalledTimes(1);
  });
});
