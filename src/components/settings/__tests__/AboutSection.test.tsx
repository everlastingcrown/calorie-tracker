import React from 'react';
import { Linking } from 'react-native';

import { AboutSection } from '../AboutSection';
import {
  OPEN_SOURCE_REPOSITORY_ENABLED,
  PRIVACY_POLICY_URL,
  SUPPORT_URL,
} from '../settingsOptions';

describe('AboutSection', () => {
  it('keeps the repository link visible but disabled until production release', () => {
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const screen = AboutSection({
      cardStyle: {},
      cardTitleStyle: {},
      sectionTitleStyle: {},
    });
    const repositoryLink = findByAccessibilityLabel(screen, 'Open source repository');
    const text = collectText(screen).join(' ');

    expect(OPEN_SOURCE_REPOSITORY_ENABLED).toBe(false);
    expect(repositoryLink).toBeTruthy();
    expect(repositoryLink?.props.disabled).toBe(true);
    expect(repositoryLink?.props.accessibilityState).toEqual({ disabled: true });
    expect(repositoryLink?.props.accessibilityHint).toContain('released to production');
    expect(repositoryLink?.props.onPress).toBeUndefined();
    expect(text).toContain('Open source repository');
    expect(text).toContain(
      'The repository will be available when the app is released to production.'
    );
    expect(openUrl).not.toHaveBeenCalled();

    openUrl.mockRestore();
  });

  it('opens the public privacy policy in the platform browser', () => {
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const screen = AboutSection({
      cardStyle: {},
      cardTitleStyle: {},
      sectionTitleStyle: {},
    });
    const privacyLink = findByAccessibilityLabel(screen, 'Open privacy policy');

    expect(privacyLink?.props.accessibilityRole).toBe('link');
    privacyLink?.props.onPress?.();
    expect(openUrl).toHaveBeenCalledWith(PRIVACY_POLICY_URL);

    openUrl.mockRestore();
  });

  it('opens the public support page in the platform browser', () => {
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const screen = AboutSection({
      cardStyle: {},
      cardTitleStyle: {},
      sectionTitleStyle: {},
    });
    const supportLink = findByAccessibilityLabel(screen, 'Open support page');

    expect(supportLink?.props.accessibilityRole).toBe('link');
    supportLink?.props.onPress?.();
    expect(openUrl).toHaveBeenCalledWith(SUPPORT_URL);

    openUrl.mockRestore();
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

type AccessibleElementProps = {
  accessibilityHint?: string;
  accessibilityLabel?: string;
  accessibilityRole?: string;
  accessibilityState?: { disabled?: boolean };
  children?: unknown;
  disabled?: boolean;
  onPress?: () => void;
};

function findByAccessibilityLabel(
  node: unknown,
  label: string
): React.ReactElement<AccessibleElementProps> | null {
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const match = findByAccessibilityLabel(child, label);
        if (match) return match;
      }
    }
    return null;
  }

  const props = node.props as AccessibleElementProps;
  if (props.accessibilityLabel === label) {
    return node as React.ReactElement<AccessibleElementProps>;
  }
  return findByAccessibilityLabel(props.children, label);
}
