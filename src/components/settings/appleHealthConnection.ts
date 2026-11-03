import { Alert } from 'react-native';
import {
  AppleHealthEntitlementError,
  AppleHealthUnavailableError,
} from '@/services/health/AppleHealthService';
import type { IHealthService } from '@/services/health/HealthService';

export async function connectAppleHealth(
  service: IHealthService,
  requestConsent: () => Promise<boolean>,
  activate: () => Promise<void>
): Promise<boolean> {
  try {
    if (!(await service.isAvailable())) throw new AppleHealthUnavailableError();
    if (!(await requestConsent())) return false;
    if (!(await service.requestPermissions())) {
      Alert.alert(
        'Apple Health permission not granted',
        'Open Settings → Health → Data Access & Devices → Calorie Tracker and allow Active Energy Burned and Basal Energy Burned, then try connecting again.'
      );
      return false;
    }
    await activate();
    return true;
  } catch (error) {
    if (error instanceof AppleHealthEntitlementError) {
      Alert.alert('Apple Health capability missing', error.message);
    } else if (error instanceof AppleHealthUnavailableError) {
      Alert.alert('Apple Health is unavailable', error.message);
    } else {
      Alert.alert(
        'Unable to connect Apple Health',
        `Apple Health could not complete the connection. Try again; if this continues, restart the app and check Health access in Settings. ${error instanceof Error ? error.message : String(error)}`
      );
    }
    return false;
  }
}
