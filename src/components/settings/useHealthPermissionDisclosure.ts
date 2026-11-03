import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { HealthPermissionDisclosureProvider } from '@/services/health/HealthPermissionConsentStore';
import { continueHealthPermissionDisclosure } from './healthPermissionDisclosureFlow';

export function useHealthPermissionDisclosure() {
  const [healthDisclosureProvider, setHealthDisclosureProvider] =
    useState<HealthPermissionDisclosureProvider | null>(null);
  const healthDisclosureResolverRef = useRef<((accepted: boolean) => void) | null>(null);
  const acceptedHealthDisclosureRef = useRef(false);
  const acceptingHealthDisclosureRef = useRef(false);
  useEffect(
    () => () => {
      healthDisclosureResolverRef.current?.(false);
      healthDisclosureResolverRef.current = null;
    },
    []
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
    healthDisclosureResolverRef.current?.(acceptedHealthDisclosureRef.current);
    healthDisclosureResolverRef.current = null;
    acceptedHealthDisclosureRef.current = false;
    acceptingHealthDisclosureRef.current = false;
  }, []);

  const dismissHealthPermissionDisclosure = useCallback(() => {
    healthDisclosureResolverRef.current?.(false);
    healthDisclosureResolverRef.current = null;
    acceptedHealthDisclosureRef.current = false;
    acceptingHealthDisclosureRef.current = false;
    setHealthDisclosureProvider(null);
  }, []);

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
      if (Platform.OS !== 'ios') finishHealthPermissionDisclosure();
    });
  }, [healthDisclosureProvider, finishHealthPermissionDisclosure]);

  return {
    healthDisclosureProvider,
    requestHealthPermissionConsent,
    dismissHealthPermissionDisclosure,
    acceptHealthPermissionDisclosure,
    finishHealthPermissionDisclosure,
  };
}
