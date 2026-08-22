export interface GoogleDriveE2EConfig {
  accessToken: string;
  apiUrl: string;
  uploadUrl: string;
}

interface GoogleDriveE2EEnvironment {
  enabled?: string;
  baseUrl?: string;
}

/**
 * Returns the loopback-only Drive configuration compiled into Android E2E builds.
 * Production builds omit the flag, so they always use native Google consent and
 * Google's API hosts.
 */
export function getGoogleDriveE2EConfig(
  environment: GoogleDriveE2EEnvironment = {
    enabled: process.env.EXPO_PUBLIC_GOOGLE_DRIVE_E2E,
    baseUrl: process.env.EXPO_PUBLIC_GOOGLE_DRIVE_E2E_BASE_URL,
  }
): GoogleDriveE2EConfig | null {
  if (environment.enabled !== '1') return null;

  const baseUrl = environment.baseUrl;
  if (!baseUrl) {
    throw new Error('Google Drive E2E mode requires a loopback base URL.');
  }

  const parsed = new URL(baseUrl);
  if (
    parsed.protocol !== 'http:' ||
    (parsed.hostname !== '10.0.2.2' && parsed.hostname !== 'localhost')
  ) {
    throw new Error('Google Drive E2E mode only permits the Android emulator loopback host.');
  }

  const root = baseUrl.replace(/\/$/, '');
  return {
    accessToken: 'maestro-loopback-token',
    apiUrl: `${root}/drive/v3`,
    uploadUrl: `${root}/upload/drive/v3`,
  };
}
