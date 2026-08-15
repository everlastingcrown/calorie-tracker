import React from 'react';
import {
  GARMIN_HEALTH_CONNECT_DISCLOSURE_TEXT,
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

  it('explains that Android Garmin data uses Health Connect, not direct OAuth', () => {
    const screen = HealthPermissionDisclosureModal({
      isDark: true,
      onAccept: jest.fn(),
      onDismiss: jest.fn(),
      provider: 'garmin',
    });

    expect(collectText(screen).join(' ')).toContain(GARMIN_HEALTH_CONNECT_DISCLOSURE_TEXT);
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
