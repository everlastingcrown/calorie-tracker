import React from 'react';
import { HealthPermissionDisclosureModal } from '../HealthPermissionDisclosureModal';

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

    expect(text).toContain('Active calories burned (ActiveCaloriesBurned)');
    expect(text).toContain('Total calories burned (TotalCaloriesBurned)');
    expect(text).toContain('about every ten minutes');
    expect(text).toContain('stay on this device');
    expect(text).toContain('JSON export');
    expect(findByAccessibilityLabel(screen, 'Continue to Health Connect')).toBeTruthy();
    expect(findByAccessibilityLabel(screen, 'Cancel health data permission')).toBeTruthy();

    findByAccessibilityLabel(screen, 'Cancel health data permission')?.props.onPress?.();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onAccept).not.toHaveBeenCalled();

    findByAccessibilityLabel(screen, 'Continue to Health Connect')?.props.onPress?.();
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'explains what, where, and why for both calorie types (dark: %s)',
    (isDark) => {
      const screen = HealthPermissionDisclosureModal({
        isDark,
        onAccept: jest.fn(),
        onDismiss: jest.fn(),
        provider: 'health_connect',
      });
      const paragraphs = collectText(screen).join(' ').split('\n\n');
      const active = paragraphs.find((text) => text.includes('ActiveCaloriesBurned'));
      const total = paragraphs.find((text) => text.includes('TotalCaloriesBurned'));

      expect(active).toContain('walking, exercise, and other movement');
      expect(active).toContain('excluding calories burned at rest');
      expect(active).toContain('Your Diary shows these in a synced exercise entry');
      expect(active).toContain('see how much you burned through activity');
      expect(total).toContain('activity plus calories burned at rest');
      expect(total).toContain('Your Diary uses this total to adjust your remaining calorie target');
      expect(total).toContain('so it reflects your daily burn');
      expect(paragraphs).toContain(
        'We use both together. Tap a synced exercise entry in your Diary to see active and total calories side by side and how your calorie target adjustment is calculated. Both permissions are required for this calculation view.'
      );
      expect(collectText(screen).join(' ')).not.toMatch(
        /steps|weight|Basal Energy|iOS|iCloud|Apple Health/i
      );
    }
  );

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
