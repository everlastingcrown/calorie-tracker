import { fireEvent, render } from '@testing-library/react-native';
import { FoodDatabaseUpdateBanner } from '../FoodDatabaseUpdateBanner';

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
