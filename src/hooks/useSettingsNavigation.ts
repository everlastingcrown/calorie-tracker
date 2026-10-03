import { useCallback, useRef } from 'react';
import { router, useFocusEffect, useNavigation, type Href } from 'expo-router';

/** Accept one navigation per screen visit, including taps during the transition. */
export function useSettingsNavigation() {
  const navigation = useNavigation();
  const pending = useRef(false);

  useFocusEffect(
    useCallback(() => {
      pending.current = false;
    }, [])
  );

  return useCallback(
    (route: Href) => {
      if (pending.current || !navigation.isFocused()) return;
      pending.current = true;
      try {
        router.push(route);
      } catch (error) {
        pending.current = false;
        throw error;
      }
    },
    [navigation]
  );
}
