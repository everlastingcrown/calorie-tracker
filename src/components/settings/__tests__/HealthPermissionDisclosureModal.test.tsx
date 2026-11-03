import React from 'react';
import {
  HEALTH_PERMISSION_DISCLOSURE_TEXT,
  HealthPermissionDisclosureModal,
} from '../HealthPermissionDisclosureModal';

describe('HealthPermissionDisclosureModal', () => {
  it('discloses the calorie data flow and requires an affirmative action', () => {
    const onAccept = jest.fn();
    const onDismiss = jest.fn();
    const screen = HealthPermissionDisclosureModal({
      isDark: false,
      onAccept,
      onDismiss,
      provider: 'health_connect',
    });
    const text = collectText(screen).join(' ');

    expect(text).toContain(HEALTH_PERMISSION_DISCLOSURE_TEXT);
    expect(text).toContain('Active Calories Burned');
    expect(text).toContain('Total Calories Burned');
    expect(text).toContain('every ten minutes while the app is active');
    expect(text).toContain('stored locally on this device');
    expect(text).toContain('JSON export');
    expect(findByAccessibilityLabel(screen, 'Continue to Health Connect')).toBeTruthy();
    expect(findByAccessibilityLabel(screen, 'Cancel health data permission')).toBeTruthy();

    findByAccessibilityLabel(screen, 'Cancel health data permission')?.props.onPress?.();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onAccept).not.toHaveBeenCalled();

    findByAccessibilityLabel(screen, 'Continue to Health Connect')?.props.onPress?.();
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it('forwards the native dismissal event separately from cancel', () => {
    const onModalDismiss = jest.fn();
    const onDismiss = jest.fn();
    const screen = HealthPermissionDisclosureModal({
      isDark: false,
      provider: null,
      onAccept: jest.fn(),
      onDismiss,
      onModalDismiss,
    });
    expect(screen.props.visible).toBe(false);
    screen.props.onDismiss();
    expect(onModalDismiss).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('uses Apple Health calorie types and connection labels on iOS', () => {
    const screen = HealthPermissionDisclosureModal({
      isDark: true,
      onAccept: jest.fn(),
      onDismiss: jest.fn(),
      provider: 'apple_health',
    });
    const text = collectText(screen).join(' ');

    expect(text).toContain('Before Apple Health opens');
    expect(text).toContain('Active Energy Burned');
    expect(text).toContain('Basal Energy Burned');
    expect(text).toContain('does not store this health information in iCloud');
    expect(findByAccessibilityLabel(screen, 'Continue to Apple Health')).toBeTruthy();
  });
});

function collectText(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) return node.flatMap(collectText);
    return [];
  }
  return collectText((node.props as { children?: unknown }).children);
}

function findByAccessibilityLabel(
  node: unknown,
  label: string
): React.ReactElement<{ onPress?: () => void }> | null {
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
  if (props.accessibilityLabel === label) {
    return node as React.ReactElement<{ onPress?: () => void }>;
  }
  return findByAccessibilityLabel(props.children, label);
}
