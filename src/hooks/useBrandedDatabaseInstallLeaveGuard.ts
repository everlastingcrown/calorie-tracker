import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useBrandedDatabaseInstallStore } from '@/stores/brandedDatabaseInstallStore';

export function confirmCancelInstallAndLeave(): Promise<boolean> {
  const message =
    'Leaving Data Sources will cancel the branded food database install. Wait for cleanup to finish before continuing.';
  if (Platform.OS === 'web') {
    return Promise.resolve(globalThis.confirm(`Are you sure?\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(
      'Are you sure?',
      message,
      [
        { text: 'Stay', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Cancel install and leave', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

export function useBrandedDatabaseInstallLeaveGuard() {
  const navigation = useNavigation();
  const active = useBrandedDatabaseInstallStore((state) => state.active);
  const confirming = useRef(false);
  const continueNavigation = useRef<(() => void) | null>(null);
  const [readyToLeave, setReadyToLeave] = useState(false);
  const requestLeave = useCallback(async (leave: () => void) => {
    if (confirming.current) return;
    const install = useBrandedDatabaseInstallStore.getState().active;
    if (!install) {
      leave();
      return;
    }
    confirming.current = true;
    setReadyToLeave(false);
    try {
      if (!(await confirmCancelInstallAndLeave())) return;
      // Same cancel function as the button. Do not expose another screen to the open
      // transaction until rollback, file cleanup, and the mutation lock release finish.
      install.cancel();
      await install.finished;
      continueNavigation.current = leave;
      setReadyToLeave(true);
    } finally {
      confirming.current = false;
    }
  }, []);

  usePreventRemove(active !== null, ({ data }) => {
    void requestLeave(() => navigation.dispatch(data.action));
  });

  useEffect(() => {
    if (!readyToLeave || active || !continueNavigation.current) return;
    const leave = continueNavigation.current;
    continueNavigation.current = null;
    leave();
  }, [active, readyToLeave]);

  useEffect(() => {
    const unsubscribers: (() => void)[] = [];
    // A tab switch need not remove the current route, so listen to tab ancestors too.
    let parent = navigation.getParent<BottomTabNavigationProp<Record<string, undefined>>>();
    while (parent) {
      const tabNavigation = parent;
      unsubscribers.push(
        tabNavigation.addListener('tabPress', (event) => {
          if (!navigation.isFocused() || !useBrandedDatabaseInstallStore.getState().active) return;
          const destination = tabNavigation
            .getState()
            .routes.find((route) => route.key === event.target);
          if (
            !destination ||
            destination.key === tabNavigation.getState().routes[tabNavigation.getState().index]?.key
          )
            return;
          event.preventDefault();
          void requestLeave(() => tabNavigation.navigate(destination.name));
        })
      );
      parent = parent.getParent();
    }
    // Blur/unmount can happen outside a removable navigation action. Abort as a safety
    // fallback (e.g. a pushed deep link); these events cannot themselves be prevented.
    unsubscribers.push(
      navigation.addListener('blur', () => {
        useBrandedDatabaseInstallStore.getState().active?.cancel();
      })
    );
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && navigation.isFocused()) {
        // OS backgrounding cannot be vetoed by an Alert. Cancel immediately instead
        // of leaving a foreground-only download/transaction waiting on a hidden prompt.
        useBrandedDatabaseInstallStore.getState().active?.cancel();
      }
    });
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      subscription.remove();
      useBrandedDatabaseInstallStore.getState().active?.cancel();
    };
  }, [navigation, requestLeave]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [active]);

  return requestLeave;
}
