import React from 'react';
import { HelpScreen } from '../HelpScreen';

jest.mock('@/hooks/useResolvedTheme', () => ({
  useResolvedTheme: () => ({ isDark: false }),
}));

describe('HelpScreen', () => {
  it('covers core features and common actions', () => {
    const screen = HelpScreen({ onBack: jest.fn() });
    const text = collectText(screen).join(' ');

    expect(text).toContain('How Calorie Tracker works');
    expect(text).toContain('Log food and drinks');
    expect(text).toContain('Repeat common meals');
    expect(text).toContain('Track exercise');
    expect(text).toContain('Review progress');
    expect(text).toContain('Set goals and preferences');
    expect(text).toContain('Manage and protect your data');
    expect(text).toContain('Exercise calories are added back');
    expect(findByAccessibilityLabel(screen, 'Back to settings')).toBeTruthy();
  });
});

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
