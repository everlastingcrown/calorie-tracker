import React from 'react';
import { GoogleDriveRemovalButton } from '../GoogleDriveRemovalButton';

describe('GoogleDriveRemovalButton', () => {
  it('is disabled and explains when no Drive backup exists', () => {
    const buttonGroup = GoogleDriveRemovalButton({
      driveRemoving: false,
      driveSyncing: false,
      remoteBackupExists: false,
      onRemove: jest.fn(),
    });
    const [button] = React.Children.toArray(buttonGroup.props.children) as ButtonElement[];

    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    expect(collectText(buttonGroup).join(' ')).toContain('No data on Drive to remove.');
  });

  it('keeps removal enabled when a Drive backup exists', () => {
    const onRemove = jest.fn();
    const buttonGroup = GoogleDriveRemovalButton({
      driveRemoving: false,
      driveSyncing: false,
      remoteBackupExists: true,
      onRemove,
    });
    const [button] = React.Children.toArray(buttonGroup.props.children) as ButtonElement[];

    expect(button.props.disabled).toBe(false);
    expect(button.props.accessibilityState).toEqual({ disabled: false });
    expect(collectText(buttonGroup).join(' ')).not.toContain('No data on Drive to remove.');
    button.props.onPress();
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

type ButtonElement = React.ReactElement<{
  disabled: boolean;
  accessibilityState: { disabled: boolean };
  onPress: () => void;
}>;

function collectText(node: unknown): string[] {
  if (node == null || typeof node === 'boolean') return [];
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (!React.isValidElement(node)) return [];
  return collectText((node.props as { children?: unknown }).children);
}
