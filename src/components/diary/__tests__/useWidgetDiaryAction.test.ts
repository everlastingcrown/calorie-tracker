import { act, renderHook } from '@testing-library/react-native';
import { useWidgetDiaryAction } from '../useWidgetDiaryAction';

describe('widget diary action delivery', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each(['scan', 'add', 'quick-add'])(
    'opens %s after a startup render cancels the first pending callback',
    (action) => {
      const firstOpen = jest.fn();
      const latestOpen = jest.fn();
      const clearAction = jest.fn();
      const { rerender } = renderHook(
        ({ openAction }: { openAction: (action: string) => void }) =>
          useWidgetDiaryAction(action, openAction, clearAction),
        { initialProps: { openAction: firstOpen } }
      );

      rerender({ openAction: latestOpen });
      act(() => jest.runOnlyPendingTimers());

      expect(firstOpen).not.toHaveBeenCalled();
      expect(latestOpen).toHaveBeenCalledTimes(1);
      expect(latestOpen).toHaveBeenCalledWith(action);
      expect(clearAction).toHaveBeenCalledTimes(1);

      rerender({ openAction: jest.fn() });
      act(() => jest.runOnlyPendingTimers());
      expect(clearAction).toHaveBeenCalledTimes(1);
    }
  );

  it('opens the same action again after the route parameter has been cleared', () => {
    const openAction = jest.fn();
    const clearAction = jest.fn();
    const { rerender } = renderHook(
      ({ action }: { action: string | undefined }) =>
        useWidgetDiaryAction(action, openAction, clearAction),
      { initialProps: { action: 'add' as string | undefined } }
    );
    act(() => jest.runOnlyPendingTimers());
    rerender({ action: undefined });
    rerender({ action: 'add' });
    act(() => jest.runOnlyPendingTimers());
    expect(openAction).toHaveBeenCalledTimes(2);
    expect(clearAction).toHaveBeenCalledTimes(2);
  });

  it('opens the latest action when a new link arrives before presentation', () => {
    const openAction = jest.fn();
    const clearAction = jest.fn();
    const { rerender, unmount } = renderHook(
      ({ action }: { action: string }) => useWidgetDiaryAction(action, openAction, clearAction),
      { initialProps: { action: 'scan' } }
    );
    rerender({ action: 'quick-add' });
    act(() => jest.runOnlyPendingTimers());
    expect(openAction).toHaveBeenCalledTimes(1);
    expect(openAction).toHaveBeenCalledWith('quick-add');
    rerender({ action: 'add' });
    unmount();
    act(() => jest.runOnlyPendingTimers());
    expect(clearAction).toHaveBeenCalledTimes(1);
  });
});
