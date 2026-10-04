import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { useMacroTargetEditor } from '@/hooks/useMacroTargetEditor';
import { MacroTargetEditor } from '../MacroTargetEditor';

let mockUnits = 'imperial';
jest.mock('@/stores/preferencesStore', () => {
  const actual = jest.requireActual('@/stores/preferencesStore');
  return {
    ...actual,
    usePreferencesStore: (selector: (state: unknown) => unknown) =>
      selector({ preferences: { units: mockUnits } }),
  };
});

function Editor({ bmr = 1584, unavailable = false, onApply = jest.fn() }) {
  const editor = useMacroTargetEditor('2000');
  return (
    <MacroTargetEditor
      editor={editor}
      energyUnit={mockUnits === 'metric' ? 'kJ' : 'kcal'}
      calorieAccessibilityLabel="Daily calorie target"
      inputStyle={{ backgroundColor: '#fff', color: '#111827' }}
      labelColor="#111827"
      onOpenCalculator={jest.fn()}
      onApplyBmr={onApply}
      bmrCalories={bmr}
      calculatorDisabled={unavailable}
    />
  );
}

describe('BMR apply state', () => {
  it.each(['imperial', 'metric'])('updates immediately in %s energy units', (preference) => {
    mockUnits = preference;
    const expected = preference === 'metric' ? '6627' : '1584';
    const view = render(<Editor />);
    const input = view.getByLabelText('Daily calorie target');
    const button = () => view.getByRole('button', { name: /^Apply BMR:/ });
    expect(button()).toBeEnabled();
    fireEvent.changeText(input, expected);
    expect(button()).toBeDisabled();
    expect(button()).toHaveStyle({ opacity: 0.5 });
    expect(button().props.accessibilityHint).toBe('Target calories already match BMR');
    fireEvent.changeText(input, '2001');
    expect(button()).toBeEnabled();
    expect(button()).toHaveStyle({ opacity: 1 });
    fireEvent.changeText(input, '');
    expect(button()).toBeEnabled();
    fireEvent.changeText(input, expected);
    expect(button()).toBeDisabled();
    view.rerender(<Editor bmr={1600} />);
    expect(button()).toBeEnabled();
    view.rerender(<Editor />);
    expect(button()).toBeDisabled();
  });

  it('preserves unavailable-input disabling and prevents disabled presses', () => {
    mockUnits = 'imperial';
    const onApply = jest.fn();
    const view = render(<Editor unavailable onApply={onApply} />);
    const button = () => view.getByRole('button', { name: /^Apply BMR:/ });
    expect(button()).toBeDisabled();
    fireEvent.press(button());
    expect(onApply).not.toHaveBeenCalled();
    view.rerender(<Editor onApply={onApply} />);
    fireEvent.changeText(view.getByLabelText('Daily calorie target'), '1584');
    fireEvent.press(button());
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.changeText(view.getByLabelText('Daily calorie target'), '2000');
    fireEvent.press(button());
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
