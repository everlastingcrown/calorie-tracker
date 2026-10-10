import { fireEvent, render } from '@testing-library/react-native';
import { FoodDatabaseUpdateBanner } from '../FoodDatabaseUpdateBanner';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, left: 24, right: 24, bottom: 34 }),
}));

const updates = [
  {
    databaseId: 'off-us',
    countryName: 'United States',
    installedVersion: '2026-06',
    availableVersion: '2026-08',
  },
];

it('opens once per update batch, including rapid taps and rerenders', () => {
  const props = {
    updates,
    isDark: false,
    onOpen: jest.fn(),
    onRemindLater: jest.fn(),
    onDismiss: jest.fn(),
  };
  const screen = render(<FoodDatabaseUpdateBanner {...props} />);
  fireEvent.press(screen.getByLabelText('Show food database update options'));
  expect(screen.getByText('United States: 2026-06 → 2026-08')).toBeTruthy();
  const button = screen.getByLabelText('View food database updates');
  for (let i = 0; i < 5; i++) fireEvent.press(button);
  screen.rerender(<FoodDatabaseUpdateBanner {...props} isDark />);
  fireEvent.press(screen.getByLabelText('View food database updates'));
  expect(props.onOpen).toHaveBeenCalledTimes(1);
  screen.rerender(<FoodDatabaseUpdateBanner {...props} updates={[...updates]} />);
  fireEvent.press(screen.getByLabelText('View food database updates'));
  expect(props.onOpen).toHaveBeenCalledTimes(2);
});

it('renders nothing without updates', () => {
  const screen = render(
    <FoodDatabaseUpdateBanner
      updates={[]}
      isDark
      onOpen={jest.fn()}
      onRemindLater={jest.fn()}
      onDismiss={jest.fn()}
    />
  );
  expect(screen.queryByTestId('food-database-update-banner')).toBeNull();
});

it.each([false, true])(
  'overlays safe-area content and exposes dismiss actions in dark=%s',
  (isDark) => {
    const onRemindLater = jest.fn();
    const onDismiss = jest.fn();
    const screen = render(
      <FoodDatabaseUpdateBanner
        updates={updates}
        isDark={isDark}
        onOpen={jest.fn()}
        onRemindLater={onRemindLater}
        onDismiss={onDismiss}
      />
    );
    expect(screen.getByTestId('food-database-update-overlay')).toHaveStyle({
      position: 'absolute',
      top: 63,
      left: 32,
      right: 32,
      zIndex: 1000,
      elevation: 20,
    });
    expect(screen.getByTestId('food-database-update-overlay').props.pointerEvents).toBe('box-none');
    expect(screen.getByTestId('food-database-update-banner')).toHaveStyle({
      backgroundColor: isDark ? '#451a03' : '#fffbeb',
    });
    expect(screen.queryByText('United States: 2026-06 → 2026-08')).toBeNull();
    expect(screen.getByText('Food database updates available').props.numberOfLines).toBe(1);
    fireEvent.press(screen.getByLabelText('Show food database update options'));
    fireEvent.press(screen.getByLabelText('Remind me later about food database updates'));
    fireEvent.press(screen.getByLabelText("Don't ask again for these food database updates"));
    expect(onRemindLater).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByLabelText('Hide food database update options'));
    expect(screen.queryByText('United States: 2026-06 → 2026-08')).toBeNull();
  }
);
