import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { useMacroTargetEditor } from '@/hooks/useMacroTargetEditor';
import { MacroTargetEditor } from '../MacroTargetEditor';

jest.mock('@/stores/preferencesStore', () => ({
  usePreferencesStore: (selector: (state: unknown) => unknown) =>
    selector({ preferences: { units: 'imperial' } }),
  formatEnergy: (value: number) => `${value} kcal`,
  formatEnergyInputValue: (value: number) => String(value),
}));

function Editor({ color, onOpen }: { color: string; onOpen: () => void }) {
  const editor = useMacroTargetEditor('2000');
  return (
    <MacroTargetEditor
      editor={editor}
      energyUnit="kcal"
      calorieAccessibilityLabel="Daily calorie target"
      inputStyle={{ backgroundColor: '#fff', color }}
      labelColor={color}
      onOpenCalculator={onOpen}
    />
  );
}

describe.each(['ios', 'android'] as const)('calculator icon assets on %s', (platform) => {
  const originalPlatform = Platform.OS;
  beforeEach(() => {
    Platform.OS = platform;
  });
  afterEach(() => {
    Platform.OS = originalPlatform;
  });

  it.each(['#111827', '#f9fafb'])(
    'renders the cog in theme color %s and opens the calculator',
    (color) => {
      const onOpen = jest.fn();
      const view = render(<Editor color={color} onOpen={onOpen} />);
      const icon = view.getByTestId('target-calculator-cog-icon');
      expect(icon.props.source).toEqual(require('@/assets/calculator/cog.png'));
      expect(icon).toHaveStyle({ tintColor: color });
      expect(icon.props.accessible).toBe(false);
      fireEvent.press(view.getByRole('button', { name: 'Open target calorie calculator' }));
      expect(onOpen).toHaveBeenCalledTimes(1);
    }
  );

  it('toggles macro calorie help without changing target values', () => {
    const view = render(<Editor color="#111827" onOpen={jest.fn()} />);
    const button = view.getByRole('button', { name: 'How calories are derived from macros' });
    const caloriesBefore = view.getByLabelText('Daily calorie target').props.value;
    const proteinBefore = view.getByLabelText('Protein target input (g)').props.value;
    expect(button.props.accessibilityState).toEqual({ expanded: false });
    expect(button).toHaveStyle({ minWidth: 44, minHeight: 44 });
    expect(view.queryByTestId('macro-calories-info')).toBeNull();
    expect(view.queryByText(/Base inputs/)).toBeNull();
    fireEvent.press(button);
    expect(button.props.accessibilityState).toEqual({ expanded: true });
    expect(view.getByTestId('macro-calories-info')).toHaveTextContent(
      /daily macro calories = protein × 4 \+ carbs × 4 \+ fat × 9/
    );
    expect(view.getByTestId('macro-calories-info')).toHaveTextContent(/1740 kcal\/day/);
    expect(view.getByLabelText('Daily calorie target').props.value).toBe(caloriesBefore);
    expect(view.getByLabelText('Protein target input (g)').props.value).toBe(proteinBefore);
    fireEvent.press(button);
    expect(view.queryByTestId('macro-calories-info')).toBeNull();
  });

  it('exposes bodyweight help state and clears it when switching approach', () => {
    const view = render(<Editor color="#111827" onOpen={jest.fn()} />);
    fireEvent.press(view.getByRole('button', { name: 'Macro approach dropdown' }));
    const button = view.getByRole('button', { name: 'About bodyweight macro approach' });
    expect(button.props.accessibilityState).toEqual({ expanded: false });
    expect(button).toHaveStyle({ minWidth: 44, minHeight: 44 });
    expect(view.queryByTestId('bodyweight-macro-info')).toBeNull();

    fireEvent.press(button);
    expect(button.props.accessibilityState).toEqual({ expanded: true });
    expect(view.getByTestId('bodyweight-macro-info').props.accessibilityLiveRegion).toBe('polite');
    expect(view.getByTestId('bodyweight-macro-info')).toHaveTextContent(/source of truth/);

    fireEvent.press(button);
    expect(button.props.accessibilityState).toEqual({ expanded: false });
    expect(view.queryByTestId('bodyweight-macro-info')).toBeNull();

    fireEvent.press(button);
    fireEvent.press(view.getByRole('button', { name: 'Use Percentage macro approach' }));
    expect(view.queryByTestId('bodyweight-macro-info')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Macro approach dropdown' }));
    const reopenedButton = view.getByRole('button', { name: 'About bodyweight macro approach' });
    expect(reopenedButton.props.accessibilityState).toEqual({ expanded: false });
  });

  it('renders bundled lock assets and preserves each lock toggle', () => {
    const view = render(<Editor color="#111827" onOpen={jest.fn()} />);
    fireEvent.press(view.getByRole('button', { name: 'Macro approach dropdown' }));
    fireEvent.press(view.getByRole('button', { name: 'Use Bodyweight macro approach' }));
    for (const field of ['protein', 'carbs', 'fat']) {
      const initialButton = view.queryByRole('button', { name: `Unlock ${field}` });
      const initiallyLocked = initialButton !== null;
      const icon = () => view.getByTestId(`macro-${field}-lock-icon`);
      expect(icon().props.source).toEqual(
        initiallyLocked
          ? require('@/assets/calculator/locked.png')
          : require('@/assets/calculator/unlocked.png')
      );
      fireEvent.press(initialButton ?? view.getByRole('button', { name: `Lock ${field}` }));
      expect(icon().props.source).toEqual(
        initiallyLocked
          ? require('@/assets/calculator/unlocked.png')
          : require('@/assets/calculator/locked.png')
      );
      expect(
        view.getByRole('button', { name: `${initiallyLocked ? 'Lock' : 'Unlock'} ${field}` }).props
          .accessibilityState
      ).toEqual({ selected: !initiallyLocked });
    }
  });
});
