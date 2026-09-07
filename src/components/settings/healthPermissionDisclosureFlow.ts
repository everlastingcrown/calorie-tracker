import { Alert } from 'react-native';
import {
  recordHealthPermissionConsent,
  type HealthPermissionDisclosureProvider,
} from '@/services/health/HealthPermissionConsentStore';

const PROVIDER_LABELS: Record<HealthPermissionDisclosureProvider, string> = {
  health_connect: 'Health Connect',
  apple_health: 'Apple Health',
};

export async function continueHealthPermissionDisclosure(
  provider: HealthPermissionDisclosureProvider,
  continueConnection: () => void
): Promise<void> {
  const providerLabel = PROVIDER_LABELS[provider];

  try {
    await recordHealthPermissionConsent(provider);
  } catch (error) {
    console.warn(`Unable to record health permission consent for ${providerLabel}.`, error);
    Alert.alert(
      `Unable to save ${providerLabel} consent`,
      `Calorie Tracker could not save your health data choice. Your ${providerLabel} connection will continue.`
    );
  }

  continueConnection();
}
