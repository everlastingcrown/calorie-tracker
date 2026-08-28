import { FoodDatabaseUpdateBanner } from '../FoodDatabaseUpdateBanner';

describe('FoodDatabaseUpdateBanner', () => {
  it('shows version bumps and opens Data Sources through its action', () => {
    const onOpen = jest.fn();
    const banner = FoodDatabaseUpdateBanner({
      updates: [
        {
          databaseId: 'off-us',
          countryName: 'United States',
          installedVersion: '2026-06',
          availableVersion: '2026-08',
        },
      ],
      isDark: false,
      onOpen,
      onRemindLater: jest.fn(),
      onDismiss: jest.fn(),
    });

    expect(collectText(banner).join(' ')).toContain('United States: 2026-06 → 2026-08');
    const actions = banner?.props.children[2];
    const openButton = actions.props.children[0];
    expect(openButton.props.accessibilityLabel).toBe('View food database updates');
    openButton.props.onPress();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('renders nothing without updates', () => {
    expect(
      FoodDatabaseUpdateBanner({
        updates: [],
        isDark: true,
        onOpen: jest.fn(),
        onRemindLater: jest.fn(),
        onDismiss: jest.fn(),
      })
    ).toBeNull();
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
