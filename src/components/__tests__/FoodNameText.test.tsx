import { FoodNameText } from '../FoodNameText';

describe('FoodNameText', () => {
  it('renders and announces the complete food name without truncation', () => {
    const name = 'Extra long Greek yogurt with strawberries and toasted almonds';
    const foodName = FoodNameText({ name, className: 'font-medium' });

    expect(foodName.props.children).toBe(name);
    expect(foodName.props.accessibilityLabel).toBe(name);
    expect(foodName.props.numberOfLines).toBeUndefined();
    expect(foodName.props.ellipsizeMode).toBeUndefined();
  });
});
