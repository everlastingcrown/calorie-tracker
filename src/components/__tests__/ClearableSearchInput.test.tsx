import { ClearableSearchInput } from '../ClearableSearchInput';

describe('ClearableSearchInput', () => {
  it('shows a clear button only when the input has text', () => {
    const emptyInput = ClearableSearchInput({
      value: '',
      onChangeText: jest.fn(),
      clearAccessibilityLabel: 'Clear food search',
    });
    const filledInput = ClearableSearchInput({
      value: 'apple',
      onChangeText: jest.fn(),
      clearAccessibilityLabel: 'Clear food search',
    });

    expect(emptyInput.props.children[1]).toBe(false);
    expect(filledInput.props.children[1].props.accessibilityLabel).toBe('Clear food search');
  });

  it('clears the current text through the input change handler', () => {
    const onChangeText = jest.fn();
    const input = ClearableSearchInput({
      value: 'banana',
      onChangeText,
      clearAccessibilityLabel: 'Clear food search',
    });

    input.props.children[1].props.onPress();

    expect(onChangeText).toHaveBeenCalledWith('');
  });
});
