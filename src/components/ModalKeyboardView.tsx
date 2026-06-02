import { useEffect, useState, type PropsWithChildren } from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
  type KeyboardAvoidingViewProps,
  type KeyboardEvent,
} from 'react-native';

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

const modalKeyboardBehavior = getModalKeyboardBehavior(Platform.OS);

const styles = StyleSheet.create({
  container: {
    height: '100%',
    justifyContent: 'flex-end',
    width: '100%',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
});

export const modalKeyboardBackdropStyle = styles.backdrop;

const ANDROID_KEYBOARD_HIDE_SETTLE_MS = 120;

export function getAndroidModalKeyboardHeight(event: KeyboardEvent): number {
  const screenHeight = Dimensions.get('screen').height;
  const keyboardTop = event.endCoordinates.screenY;

  if (Number.isFinite(keyboardTop) && keyboardTop > 0 && keyboardTop < screenHeight) {
    return keyboardTop;
  }

  return Math.max(0, screenHeight - event.endCoordinates.height);
}

function AndroidModalKeyboardView({ children }: PropsWithChildren) {
  const [keyboardHeight, setKeyboardHeight] = useState<number | null>(null);

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    const showSubscription = Keyboard.addListener('keyboardDidShow', (event) => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = undefined;
      }
      setKeyboardHeight(getAndroidModalKeyboardHeight(event));
    });
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      hideTimer = setTimeout(() => {
        setKeyboardHeight(null);
        hideTimer = undefined;
      }, ANDROID_KEYBOARD_HIDE_SETTLE_MS);
    });

    return () => {
      if (hideTimer) {
        clearTimeout(hideTimer);
      }
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  return (
    <View style={[styles.container, keyboardHeight === null ? null : { height: keyboardHeight }]}>
      {children}
    </View>
  );
}

export function ModalKeyboardView({ children }: PropsWithChildren) {
  if (Platform.OS === 'android') {
    return <AndroidModalKeyboardView>{children}</AndroidModalKeyboardView>;
  }

  return (
    <KeyboardAvoidingView behavior={modalKeyboardBehavior} style={styles.container}>
      {children}
    </KeyboardAvoidingView>
  );
}
