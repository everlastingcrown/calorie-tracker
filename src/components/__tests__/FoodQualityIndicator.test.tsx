import { Alert } from 'react-native';
import { FOOD_QUALITY_EXPLANATION, FoodQualityIndicator } from '@/components/FoodQualityIndicator';

describe('FoodQualityIndicator', () => {
  it.each([
    ['high', 'High'],
    ['medium', 'Medium'],
    ['low', 'Low'],
  ] as const)('renders %s as a non-numeric level', (quality, label) => {
    const indicator = FoodQualityIndicator({ quality });

    expect(indicator?.props.accessibilityLabel).toBe(`${label} food data quality`);
    expect(indicator?.props.children.props.children.join('')).toBe(`${label} · ⓘ`);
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
