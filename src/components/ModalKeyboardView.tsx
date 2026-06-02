import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, type KeyboardAvoidingViewProps } from 'react-native';

export function getModalKeyboardBehavior(
  os: typeof Platform.OS
): KeyboardAvoidingViewProps['behavior'] {
  if (os === 'ios') {
    return 'padding';
  }

  if (os === 'android') {
    return 'height';
  }

  return undefined;
}

export const modalKeyboardBehavior = getModalKeyboardBehavior(Platform.OS);

export function ModalKeyboardView({ children }: PropsWithChildren) {
  return (
    <KeyboardAvoidingView behavior={modalKeyboardBehavior} style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}
