import { act, fireEvent, render } from '@testing-library/react-native';
import { DiaryTutorialOverlay } from '../DiaryTutorialOverlay';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

jest.mock('@/hooks/useResolvedTheme', () => ({ useResolvedTheme: () => ({ isDark: false }) }));

function touch(x = 2, y = 400, count = 1) {
  return {
    nativeEvent: {
      locationX: x,
      locationY: y,
      pageX: x,
      pageY: y,
      touches: Array.from({ length: count }, () => ({ pageX: x, pageY: y })),
    },
  };
}

function dispatchGesture(
  background: { props: Record<string, (event?: unknown) => void> },
  event: string,
  payload?: unknown
) {
  act(() => background.props[`on${event[0].toUpperCase()}${event.slice(1)}`](payload));
}

function setup() {
  const screen = render(
    <DiaryTutorialOverlay
      visible
      onDismiss={jest.fn()}
      getTargetView={() => null}
      targetLayoutVersion={0}
    />
  );
  fireEvent.press(screen.getByLabelText('Next diary tutorial step'));
  expect(screen.getByText('Your calorie target')).toBeTruthy();
  return { ...screen, background: screen.getByTestId('diary-tutorial-background') };
}

describe('Diary tutorial background gestures', () => {
  it('advances once on a normal background tap, and keeps Next and Previous working', () => {
    const screen = setup();
    dispatchGesture(screen.background, 'responderGrant', touch());
    dispatchGesture(screen.background, 'responderRelease', touch(2, 400, 0));
    expect(screen.getByText('See what remains')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Previous diary tutorial step'));
    expect(screen.getByText('Your calorie target')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Next diary tutorial step'));
    expect(screen.getByText('See what remains')).toBeTruthy();
  });

  it('does not claim highlighted controls or unmeasured targets', () => {
    const screen = setup();
    expect(screen.background.props.onStartShouldSetResponder(touch(20, 20))).toBe(false);
    expect(screen.background.props.onStartShouldSetResponder(touch())).toBe(true);
    fireEvent.press(screen.getByLabelText('Previous diary tutorial step'));
    expect(screen.background.props.onStartShouldSetResponder(touch())).toBe(false);
  });

  it.each(['hold', 'swipe', 'two fingers', 'second finger', 'terminated', 'release in spotlight'])(
    'does not advance for a %s',
    (gesture) => {
      const screen = setup();
      const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
      dispatchGesture(
        screen.background,
        'responderGrant',
        touch(2, 400, gesture === 'two fingers' ? 2 : 1)
      );
      if (gesture === 'hold') now.mockReturnValue(1500);
      if (gesture === 'swipe') {
        dispatchGesture(screen.background, 'responderMove', touch(80, 400));
        // Returning to the original point must not turn a swipe into a tap.
        dispatchGesture(screen.background, 'responderMove', touch());
      }
      if (gesture === 'second finger')
        dispatchGesture(screen.background, 'responderStart', touch(2, 400, 2));
      if (gesture === 'terminated') dispatchGesture(screen.background, 'responderTerminate');
      dispatchGesture(
        screen.background,
        'responderRelease',
        gesture === 'release in spotlight' ? touch(20, 20, 0) : touch(2, 400, 0)
      );
      expect(screen.getByText('Your calorie target')).toBeTruthy();
      now.mockRestore();
    }
  );
});
