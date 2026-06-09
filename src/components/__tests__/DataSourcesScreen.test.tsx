import React from 'react';

import { DataSourcesScreen } from '../DataSourcesScreen';
import type { FoodSourceAttribution } from '@/data/foodAttribution';

jest.mock('@/hooks/useResolvedTheme', () => ({
  useResolvedTheme: () => ({ isDark: false }),
}));

const attributions: FoodSourceAttribution[] = [
  {
    id: 'openfoodfacts',
    name: 'Open Food Facts',
    licenseType: 'ODbL 1.0',
    originalSourceUrl: 'https://world.openfoodfacts.org/',
    derivedDatabaseUrl: 'https://github.com/everlastingcrown/calorie-tracker',
    foodCount: 0,
    usage: 'on_demand',
    attribution:
      'Open Food Facts product data is available under ODbL 1.0 and selected foods are stored locally.',
    foodCountLabel: '0 foods bundled; fetched on demand',
    sourceLinkLabel: 'Open Open Food Facts source',
    derivedLinkLabel: 'Open Open Food Facts derived database',
  },
];

function collectText(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) return node.flatMap(collectText);
    return [];
  }

  const props = node.props as { children?: unknown };
  return collectText(props.children);
}

function findByAccessibilityLabel(node: unknown, label: string): React.ReactElement | null {
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const match = findByAccessibilityLabel(child, label);
        if (match) return match;
      }
    }
    return null;
  }

  const props = node.props as { accessibilityLabel?: string; children?: unknown };
  if (props.accessibilityLabel === label) return node;
  return findByAccessibilityLabel(props.children, label);
}

describe('DataSourcesScreen', () => {
  it('renders attribution, license, count, and links', () => {
    const screen = DataSourcesScreen({ attributions, onBack: jest.fn() });
    const text = collectText(screen).join(' ');

    expect(text).toContain('Data Sources');
    expect(text).toContain('Open Food Facts');
    expect(text).toContain('ODbL 1.0');
    expect(text).toContain('0 foods bundled; fetched on demand');
    expect(text).toContain('Open Food Facts product data');
    expect(findByAccessibilityLabel(screen, 'Open Open Food Facts source')).toBeTruthy();
    expect(findByAccessibilityLabel(screen, 'Open Open Food Facts derived database')).toBeTruthy();
    expect(findByAccessibilityLabel(screen, 'Back to settings')).toBeTruthy();
  });
});
