import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { getDatabase } from '@/db/database';
import { getExistingGoogleNativeAccessToken } from '@/services/auth/GoogleNativeAuthService';
import { getGoogleOAuthConfig } from '@/components/settings/settingsAuth';
import { GOOGLE_DRIVE_SCOPES } from '@/components/settings/settingsOptions';
import { GoogleDriveSyncService, type GoogleDriveSyncStatus } from './GoogleDriveSyncService';

const AUTO_SYNC_STATUS_KEY = 'google-drive-auto-sync-status';

/** Default minimum delay between app-open Drive sync attempts: one hour. */
export const GOOGLE_DRIVE_AUTO_SYNC_INTERVAL_MS = 60 * 60 * 1000;

interface GoogleDriveAutoSyncStatus {
  lastAttemptedAt: string | null;
}

interface DriveSyncService {
  getAccessToken(
    refreshAccessToken?: (cachedAccessToken: string) => Promise<string | null>
  ): Promise<string | null>;
  syncNow(accessToken: string): Promise<GoogleDriveSyncStatus>;
}

interface GoogleDriveAutoSyncDependencies {
  clock?: () => Date;
  createSyncService?: () => DriveSyncService;
  refreshAccessToken?: (cachedAccessToken: string) => Promise<string | null>;
}

export interface GoogleDriveAutoSyncResult {
  skipped: boolean;
  status: GoogleDriveSyncStatus | null;
}

let autoSyncInFlight: Promise<GoogleDriveAutoSyncResult> | null = null;

function shouldSync(
  status: GoogleDriveAutoSyncStatus,
  now: Date,
  minimumIntervalMs: number
): boolean {
  if (!status.lastAttemptedAt) return true;
  const lastAttemptedAt = new Date(status.lastAttemptedAt).getTime();
  return !Number.isFinite(lastAttemptedAt) || now.getTime() - lastAttemptedAt >= minimumIntervalMs;
}

async function readAutoSyncStatus(): Promise<GoogleDriveAutoSyncStatus> {
  try {
    const stored = await SecureStore.getItemAsync(AUTO_SYNC_STATUS_KEY);
    if (!stored) return { lastAttemptedAt: null };
    const parsed = JSON.parse(stored) as Partial<GoogleDriveAutoSyncStatus>;
    return { lastAttemptedAt: parsed.lastAttemptedAt ?? null };
  } catch {
    return { lastAttemptedAt: null };
  }
}

async function writeAutoSyncStatus(status: GoogleDriveAutoSyncStatus): Promise<void> {
  try {
    await SecureStore.setItemAsync(AUTO_SYNC_STATUS_KEY, JSON.stringify(status));
  } catch {
    // Automatic backup must never make app startup depend on throttle persistence.
  }
}

async function refreshNativeAccessToken(cachedAccessToken: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  return (
    (
      await getExistingGoogleNativeAccessToken(
        getGoogleOAuthConfig(),
        GOOGLE_DRIVE_SCOPES,
        Platform.OS,
        cachedAccessToken
      )
    )?.accessToken ?? null
  );
}

export class GoogleDriveAutoSyncService {
  private clock: () => Date;
  private createSyncService: () => DriveSyncService;
  private refreshAccessToken: (cachedAccessToken: string) => Promise<string | null>;

  constructor(dependencies: GoogleDriveAutoSyncDependencies = {}) {
    this.clock = dependencies.clock ?? (() => new Date());
    this.createSyncService =
      dependencies.createSyncService ?? (() => new GoogleDriveSyncService(getDatabase()));
    this.refreshAccessToken = dependencies.refreshAccessToken ?? refreshNativeAccessToken;
  }

  syncOnAppOpen(
    minimumIntervalMs = GOOGLE_DRIVE_AUTO_SYNC_INTERVAL_MS
  ): Promise<GoogleDriveAutoSyncResult> {
    if (autoSyncInFlight) return autoSyncInFlight;

    const sync = this.performSync(minimumIntervalMs);
    autoSyncInFlight = sync;
    return sync.finally(() => {
      if (autoSyncInFlight === sync) autoSyncInFlight = null;
    });
  }

  private async performSync(minimumIntervalMs: number): Promise<GoogleDriveAutoSyncResult> {
    const now = this.clock();
    if (!shouldSync(await readAutoSyncStatus(), now, minimumIntervalMs)) {
      return { skipped: true, status: null };
    }

    const service = this.createSyncService();
    const accessToken = await service.getAccessToken(this.refreshAccessToken);
    if (!accessToken) return { skipped: true, status: null };

    await writeAutoSyncStatus({ lastAttemptedAt: now.toISOString() });
    return { skipped: false, status: await service.syncNow(accessToken) };
  }
}

export function startGoogleDriveAutoSync(): () => void {
  const service = new GoogleDriveAutoSyncService();
  const syncOnOpen = () => {
    void service.syncOnAppOpen().catch(() => {
      // syncNow reports expected failures in the existing Drive status surface. Any unexpected
      // startup failure is contained here so automatic backup cannot prevent the app from opening.
    });
  };

  syncOnOpen();
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') syncOnOpen();
  });

  return () => subscription.remove();
}
