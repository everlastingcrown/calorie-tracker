import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import type { HealthPermissionDisclosureProvider } from '@/services/health/HealthPermissionConsentStore';
import { continueHealthPermissionDisclosure } from './healthPermissionDisclosureFlow';

export function useHealthPermissionDisclosure() {
  const [healthDisclosureProvider, setHealthDisclosureProvider] =
    useState<HealthPermissionDisclosureProvider | null>(null);
  const healthDisclosureResolverRef = useRef<((accepted: boolean) => void) | null>(null);
  const dismissalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearDismissalTimeout = useCallback(() => {
    if (dismissalTimeoutRef.current !== null) clearTimeout(dismissalTimeoutRef.current);
    dismissalTimeoutRef.current = null;
  }, []);
  const acceptedHealthDisclosureRef = useRef(false);
  const acceptingHealthDisclosureRef = useRef(false);
  useEffect(
    () => () => {
      clearDismissalTimeout();
      healthDisclosureResolverRef.current?.(false);
      healthDisclosureResolverRef.current = null;
    },
    [clearDismissalTimeout]
  );

  const requestHealthPermissionConsent = useCallback(
    (provider: HealthPermissionDisclosureProvider): Promise<boolean> => {
      if (acceptingHealthDisclosureRef.current) return Promise.resolve(false);
      healthDisclosureResolverRef.current?.(false);
      return new Promise((resolve) => {
        healthDisclosureResolverRef.current = resolve;
        setHealthDisclosureProvider(provider);
      });
    },
    []
  );

  const finishHealthPermissionDisclosure = useCallback(() => {
    if (!acceptedHealthDisclosureRef.current) return;
    clearDismissalTimeout();
    healthDisclosureResolverRef.current?.(acceptedHealthDisclosureRef.current);
    healthDisclosureResolverRef.current = null;
    acceptedHealthDisclosureRef.current = false;
    acceptingHealthDisclosureRef.current = false;
  }, [clearDismissalTimeout]);

  const dismissHealthPermissionDisclosure = useCallback(() => {
    clearDismissalTimeout();
    healthDisclosureResolverRef.current?.(false);
    healthDisclosureResolverRef.current = null;
    acceptedHealthDisclosureRef.current = false;
    acceptingHealthDisclosureRef.current = false;
    setHealthDisclosureProvider(null);
  }, [clearDismissalTimeout]);

  const acceptHealthPermissionDisclosure = useCallback(async () => {
    if (!healthDisclosureProvider || acceptingHealthDisclosureRef.current) return;
    acceptingHealthDisclosureRef.current = true;
    const resolver = healthDisclosureResolverRef.current;
    await continueHealthPermissionDisclosure(healthDisclosureProvider, () => {
      // UIKit cannot present HealthKit while our disclosure is still dismissing.
      // Resolve iOS consent only after the native Modal.onDismiss callback.
      if (!resolver || healthDisclosureResolverRef.current !== resolver) return;
      acceptedHealthDisclosureRef.current = true;
      setHealthDisclosureProvider(null);
      if (Platform.OS !== 'ios') {
        finishHealthPermissionDisclosure();
      } else {
        dismissalTimeoutRef.current = setTimeout(() => {
          dismissalTimeoutRef.current = null;
          if (healthDisclosureResolverRef.current !== resolver) return;
          dismissHealthPermissionDisclosure();
          Alert.alert(
            'Unable to open Apple Health',
            'The health data disclosure could not finish closing. Tap Connect Apple Health to try again.'
          );
        }, 3000);
      }
    });
  }, [
    healthDisclosureProvider,
    finishHealthPermissionDisclosure,
    dismissHealthPermissionDisclosure,
  ]);

  return {
    healthDisclosureProvider,
    requestHealthPermissionConsent,
    dismissHealthPermissionDisclosure,
    acceptHealthPermissionDisclosure,
    finishHealthPermissionDisclosure,
  };
}
