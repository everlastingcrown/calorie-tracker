import { act, renderHook } from '@testing-library/react-native';
import { useSettingsNavigation } from '../useSettingsNavigation';

const mockPush = jest.fn();
const mockIsFocused = jest.fn(() => true);
let mockFocus: () => void;
const mockNavigation = { isFocused: mockIsFocused };
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useNavigation: () => mockNavigation,
  useFocusEffect: (callback: () => void) => {
    mockFocus = callback;
  },
}));

beforeEach(() => {
  mockPush.mockReset();
  mockIsFocused.mockReturnValue(true);
});

it('accepts the first tap immediately and ignores five rapid taps across destinations', () => {
  const { result, rerender } = renderHook(() => useSettingsNavigation());
  act(() => {
    result.current('/settings/display');
    for (let i = 0; i < 5; i++) result.current('/settings/goals');
  });
  rerender({});
  act(() => result.current('/settings/display'));
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith('/settings/display');
});

it('rejects stale presses after blur and accepts another visit when focus returns', () => {
  const { result } = renderHook(() => useSettingsNavigation());
  act(() => result.current('/settings/sync'));
  mockIsFocused.mockReturnValue(false);
  act(() => result.current('/settings/sync'));
  expect(mockPush).toHaveBeenCalledTimes(1);
  mockIsFocused.mockReturnValue(true);
  act(() => mockFocus());
  act(() => result.current('/settings/sync'));
  expect(mockPush).toHaveBeenCalledTimes(2);
});

it('does not navigate from an unfocused screen, even before the first tap', () => {
  mockIsFocused.mockReturnValue(false);
  const { result } = renderHook(() => useSettingsNavigation());
  act(() => result.current('/settings/diary'));
  expect(mockPush).not.toHaveBeenCalled();
});

it('allows retry if navigation throws', () => {
  mockPush.mockImplementationOnce(() => {
    throw new Error('Navigation unavailable');
  });
  const { result } = renderHook(() => useSettingsNavigation());
  expect(() => result.current('/settings/about')).toThrow('Navigation unavailable');
  act(() => result.current('/settings/about'));
  expect(mockPush).toHaveBeenCalledTimes(2);
});
