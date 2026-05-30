import { Redirect } from 'expo-router';

export default function E2ERenderCrashRoute() {
  if (process.env.EXPO_PUBLIC_E2E_ERROR_BOUNDARY === '1') {
    throw new Error('E2E render crash');
  }

  return <Redirect href="/" />;
}
