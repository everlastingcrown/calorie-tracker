import { StyleSheet } from 'react-native';

import { SuggestionChip, suggestionChipStyles } from '../SuggestionChip';

describe('SuggestionChip', () => {
  it('renders a visible fixed-size dismiss control and handles taps', () => {
    const onAdd = jest.fn();
    const onDismiss = jest.fn();

    const chip = SuggestionChip({
      foodName: 'Greek yogurt',
      quantityG: 150,
      calories: 180,
      onAdd,
      onDismiss,
    });
    const [addButton, dismissButton] = chip.props.children;

    expect(addButton.props.accessibilityLabel).toBe('Add Greek yogurt');
    expect(dismissButton.props.accessibilityLabel).toBe('Dismiss Greek yogurt suggestion');

    const dismissStyle = StyleSheet.flatten(dismissButton.props.style);
    expect(dismissStyle).toMatchObject({
      alignItems: 'center',
      backgroundColor: '#d1fae5',
      borderColor: '#10b981',
      borderRadius: 14,
      borderWidth: 1,
      flexShrink: 0,
      height: 28,
      justifyContent: 'center',
      marginLeft: 8,
      width: 28,
    });

    expect(StyleSheet.flatten(suggestionChipStyles.dismissText)).toMatchObject({
      color: '#065f46',
      fontSize: 18,
      fontWeight: '700',
      lineHeight: 20,
    });

    addButton.props.onPress();
    dismissButton.props.onPress();

    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
