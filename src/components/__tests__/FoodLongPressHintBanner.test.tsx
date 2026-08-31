import { FoodLongPressHintBanner } from '../FoodLongPressHintBanner';

function collectText(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (!node || typeof node !== 'object') return [];
  const element = node as { props?: { children?: unknown } };
  return Array.isArray(element.props?.children)
    ? element.props.children.flatMap(collectText)
    : collectText(element.props?.children);
}

describe('FoodLongPressHintBanner', () => {
  it('renders the gesture suggestion and dismiss action when visible', () => {
    const onDismiss = jest.fn();
    const banner = FoodLongPressHintBanner({ visible: true, onDismiss });

    expect(collectText(banner).join(' ')).toContain('Try pressing and holding a food');
    expect(collectText(banner).join(' ')).toContain('Got it');

    const dismissButton = banner?.props.children[2];
    dismissButton.props.onPress();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('does not render after dismissal', () => {
    expect(FoodLongPressHintBanner({ visible: false, onDismiss: jest.fn() })).toBeNull();
  });
});
