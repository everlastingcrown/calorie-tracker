import { SyncMessageBanner } from '../SyncMessageBanner';

describe('SyncMessageBanner', () => {
  it('renders non-blocking guidance without an action', () => {
    const banner = SyncMessageBanner({
      title: "You're offline",
      message: 'Showing saved settings and cached data.',
      isDark: false,
    });
    const text = collectText(banner).join(' ');

    expect(text).toContain("You're offline");
    expect(text).toContain('Showing saved settings and cached data.');
    expect(banner.props.children[2]).toBeNull();
  });

  it('renders a retry action when provided', () => {
    const onAction = jest.fn();
    const banner = SyncMessageBanner({
      title: 'Sync needs a retry',
      message: 'Check your connection, then try again.',
      actionLabel: 'Retry sync',
      onAction,
      isDark: true,
    });
    const action = banner.props.children[2];

    expect(action.props.accessibilityLabel).toBe('Retry sync');
    action.props.onPress();
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

function collectText(node: unknown): string[] {
  if (node == null || typeof node === 'boolean') return [];
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (!isElementNode(node)) return [];
  return collectText(node.props.children);
}

function isElementNode(node: unknown): node is { props: { children?: unknown } } {
  return typeof node === 'object' && node !== null && 'props' in node;
}
