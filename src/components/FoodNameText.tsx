import { Text, type TextProps } from 'react-native';

interface FoodNameTextProps extends Omit<
  TextProps,
  'children' | 'ellipsizeMode' | 'numberOfLines'
> {
  name: string;
}

/**
 * Food names must remain fully readable. This deliberately does not expose
 * React Native's truncation props, so names wrap wherever the surrounding row
 * is constrained while assistive technology receives the complete value.
 */
export function FoodNameText({ name, accessibilityLabel, ...props }: FoodNameTextProps) {
  return (
    <Text accessibilityLabel={accessibilityLabel ?? name} {...props}>
      {name}
    </Text>
  );
}
