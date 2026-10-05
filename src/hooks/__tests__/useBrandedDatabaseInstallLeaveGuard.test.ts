import { act, renderHook } from '@testing-library/react-native';
import { Alert, AppState, type AppStateStatus } from 'react-native';
import { useBrandedDatabaseInstallLeaveGuard } from '../useBrandedDatabaseInstallLeaveGuard';
import {
  trackBrandedDatabaseInstall,
  useBrandedDatabaseInstallStore,
} from '@/stores/brandedDatabaseInstallStore';

const mockDispatch = jest.fn();
const mockListeners: Record<string, () => void> = {};
const mockTabListeners: Record<string, (event: unknown) => void> = {};
const mockTabNavigate = jest.fn();
const mockParent = {
  addListener: jest.fn((event, listener) => {
    mockTabListeners[event] = listener;
    return jest.fn();
  }),
  getParent: () => undefined,
  getState: () => ({
    index: 0,
    routes: [
      { key: 'settings-key', name: 'settings' },
      { key: 'diary-key', name: 'diary' },
    ],
  }),
  navigate: mockTabNavigate,
};
const mockNavigation = {
  dispatch: mockDispatch,
  isFocused: () => true,
  getParent: () => mockParent,
  addListener: jest.fn((event, listener) => {
    mockListeners[event] = listener;
    return jest.fn();
  }),
};
let mockPrevented: boolean;
let mockRemove: (event: { data: { action: { type: string } } }) => void;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  usePreventRemove: (prevented: boolean, callback: typeof mockRemove) => {
    mockPrevented = prevented;
    mockRemove = callback;
  },
}));
const database = {
  id: 'off-us',
  countryCode: 'US',
  countryName: 'United States',
  version: '1',
  url: 'https://example.test/foods.json',
  sha256: 'a'.repeat(64),
  source: 'Open Food Facts',
};

function answer(label: string) {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2];
  const button = buttons?.find((candidate) => candidate.text === label);
  expect(button).toBeDefined();
  button?.onPress?.();
}

beforeEach(() => {
  jest.clearAllMocks();
  useBrandedDatabaseInstallStore.setState({ active: null });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

it('does not guard navigation when no install is active', () => {
  const { unmount } = renderHook(useBrandedDatabaseInstallLeaveGuard);
  expect(mockPrevented).toBe(false);
  expect(Alert.alert).not.toHaveBeenCalled();
  unmount();
});

it('Stay leaves the install and screen active and permits another attempt', async () => {
  const cancel = jest.fn();
  const tracked = trackBrandedDatabaseInstall(database, cancel);
  const { unmount } = renderHook(useBrandedDatabaseInstallLeaveGuard);
  expect(mockPrevented).toBe(true);
  await act(async () => {
    mockRemove({ data: { action: { type: 'GO_BACK' } } });
    answer('Stay');
  });
  expect(cancel).not.toHaveBeenCalled();
  expect(mockDispatch).not.toHaveBeenCalled();
  await act(async () => {
    mockRemove({ data: { action: { type: 'GO_BACK' } } });
    answer('Stay');
  });
  expect(Alert.alert).toHaveBeenCalledTimes(2);
  act(() => tracked.finish());
  unmount();
});

it.each(['GO_BACK', 'REPLACE', 'RESET'])(
  'waits for rollback and cleanup before replaying %s',
  async (type) => {
    const cancel = jest.fn();
    const tracked = trackBrandedDatabaseInstall(database, cancel);
    const { unmount } = renderHook(useBrandedDatabaseInstallLeaveGuard);
    const action = { type };
    await act(async () => {
      mockRemove({ data: { action } });
      mockRemove({ data: { action } });
      expect(Alert.alert).toHaveBeenCalledTimes(1);
      answer('Cancel install and leave');
    });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(useBrandedDatabaseInstallStore.getState().active?.progress?.stage).toBe('cancelling');
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(mockPrevented).toBe(true);
    await act(async () => tracked.finish());
    expect(mockPrevented).toBe(false);
    expect(mockDispatch).toHaveBeenCalledWith(action);
    unmount();
  }
);

it('intercepts a tab switch even when the route remains mounted', async () => {
  const tracked = trackBrandedDatabaseInstall(database, jest.fn());
  const { unmount } = renderHook(useBrandedDatabaseInstallLeaveGuard);
  const preventDefault = jest.fn();
  await act(async () => {
    mockTabListeners.tabPress({ target: 'diary-key', preventDefault });
    answer('Cancel install and leave');
  });
  expect(preventDefault).toHaveBeenCalled();
  expect(mockTabNavigate).not.toHaveBeenCalled();
  await act(async () => tracked.finish());
  expect(mockTabNavigate).toHaveBeenCalledWith('diary');
  unmount();
});

it('aborts foreground work immediately when the OS backgrounds the app', () => {
  let change!: (state: AppStateStatus) => void;
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    change = listener;
    return { remove };
  });
  const cancel = jest.fn();
  const tracked = trackBrandedDatabaseInstall(database, cancel);
  const { unmount } = renderHook(useBrandedDatabaseInstallLeaveGuard);
  act(() => change('background'));
  expect(cancel).toHaveBeenCalled();
  expect(mockDispatch).not.toHaveBeenCalled();
  act(() => tracked.finish());
  unmount();
  expect(remove).toHaveBeenCalled();
});

it('cancels on an unpreventable blur or unmount', () => {
  const cancel = jest.fn();
  const tracked = trackBrandedDatabaseInstall(database, cancel);
  const { unmount } = renderHook(useBrandedDatabaseInstallLeaveGuard);
  act(() => mockListeners.blur());
  expect(cancel).toHaveBeenCalledTimes(1);
  unmount();
  expect(cancel).toHaveBeenCalledTimes(2);
  tracked.finish();
});

it('guards external links and waits for cleanup before opening them', async () => {
  const tracked = trackBrandedDatabaseInstall(database, jest.fn());
  const openLink = jest.fn();
  const { result, unmount } = renderHook(useBrandedDatabaseInstallLeaveGuard);
  await act(async () => {
    void result.current(openLink);
    answer('Cancel install and leave');
  });
  expect(openLink).not.toHaveBeenCalled();
  await act(async () => tracked.finish());
  expect(openLink).toHaveBeenCalledTimes(1);
  unmount();
});
