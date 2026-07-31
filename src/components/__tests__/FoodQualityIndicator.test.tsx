import { Alert } from 'react-native';
import { FOOD_QUALITY_EXPLANATION, FoodQualityIndicator } from '@/components/FoodQualityIndicator';

describe('FoodQualityIndicator', () => {
  it.each([
    ['high', 'High'],
    ['medium', 'Medium'],
    ['low', 'Low'],
  ] as const)('renders %s as a compact initial badge', (quality, label) => {
    const indicator = FoodQualityIndicator({ quality });

    expect(indicator?.props.accessibilityLabel).toBe(`${label} food data quality`);
    expect(indicator?.props.className).toContain('h-4 w-4');
    expect(indicator?.props.children.props.children).toBe(label.slice(0, 1));
  });

  it('does not render an indicator for missing quality', () => {
    expect(FoodQualityIndicator({ quality: null })).toBeNull();
  });

  it('explains every level when pressed', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const indicator = FoodQualityIndicator({ quality: 'medium' });

    indicator?.props.onPress();

    expect(alert).toHaveBeenCalledWith('Food data quality', FOOD_QUALITY_EXPLANATION);
    alert.mockRestore();
  });
});
