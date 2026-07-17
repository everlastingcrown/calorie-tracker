import * as SecureStore from 'expo-secure-store';
import type { BurnEntry, HealthReading } from '@/types';

const TOKEN_KEY = 'garmin-health-token';
const STATUS_KEY = 'garmin-health-status';

export const DEFAULT_GARMIN_SCOPES = ['ACTIVITY_EXPORT', 'HEALTH_EXPORT'];

export interface GarminOAuthConfig {
  clientId?: string;
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  activityEndpoint?: string;
  dailyEndpoint?: string;
  scopes?: string[];
}

export interface GarminHealthToken {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
}

export interface GarminHealthStatus {
  connected: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

interface GarminActivitySummary {
  summaryId?: string;
  activityId?: string | number;
  activityName?: string;
  activityType?: string;
  activityTypeKey?: string;
  activityStartTimeInSeconds?: number;
  summaryStartTimeInSeconds?: number;
  startTimeInSeconds?: number;
  durationInSeconds?: number;
  activeKilocalories?: number;
  activeCalories?: number;
  calories?: number;
  totalCalories?: number;
}

interface GarminDailySummary {
  calendarDate?: string;
  summaryDate?: string;
  startTimeInSeconds?: number;
  activeKilocalories?: number;
  activeCalories?: number;
  bmrKilocalories?: number;
  restingCalories?: number;
  totalKilocalories?: number;
  totalCalories?: number;
  calories?: number;
}

const DEFAULT_STATUS: GarminHealthStatus = {
  connected: false,
  lastSyncedAt: null,
  lastError: null,
};

function defaultedConfig(config: GarminOAuthConfig): Required<GarminOAuthConfig> {
  return {
    clientId: config.clientId ?? '',
    authorizationEndpoint:
      config.authorizationEndpoint ?? 'https://apis.garmin.com/oauth-service/oauth/authorize',
    tokenEndpoint: config.tokenEndpoint ?? 'https://apis.garmin.com/oauth-service/oauth/token',
    activityEndpoint:
      config.activityEndpoint ?? 'https://apis.garmin.com/wellness-api/rest/activities',
    dailyEndpoint: config.dailyEndpoint ?? 'https://apis.garmin.com/wellness-api/rest/dailies',
    scopes: config.scopes?.length ? config.scopes : DEFAULT_GARMIN_SCOPES,
  };
}

function dayBoundsSeconds(date: string): { start: number; end: number } {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const nowSeconds = Math.floor(Date.now() / 1000);
  return {
    start: Math.floor(start.getTime() / 1000),
    end: Math.min(
      Math.floor(end.getTime() / 1000),
      Math.max(Math.floor(start.getTime() / 1000), nowSeconds)
    ),
  };
}

function dateFromSeconds(seconds: number | undefined): string | null {
  if (seconds == null) return null;
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

function coerceSummaries<T>(data: unknown, key: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>)[key])) {
    return (data as Record<string, unknown>)[key] as T[];
  }
  return [];
}

function positiveNumber(...values: Array<number | undefined>): number {
  return values.find((value) => typeof value === 'number' && value > 0) ?? 0;
}

function authHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function assertOk(response: Response, action: string): void {
  if (!response.ok) {
    throw new Error(`${action} failed (${response.status})`);
  }
}

function isExpired(token: GarminHealthToken): boolean {
  if (!token.expiresAt) return false;
  return new Date(token.expiresAt).getTime() <= Date.now() + 60_000;
}

function activityLabel(activity: GarminActivitySummary): string {
  return (
    activity.activityName ?? activity.activityType ?? activity.activityTypeKey ?? 'Garmin activity'
  );
}

function buildActivityId(activity: GarminActivitySummary, date: string): string {
  const sourceId =
    activity.summaryId ??
    activity.activityId ??
    activity.activityStartTimeInSeconds ??
    activity.summaryStartTimeInSeconds ??
    activity.startTimeInSeconds ??
    `${date}-${activityLabel(activity)}`;
  return `garmin-activity-${String(sourceId)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}`;
}

export class GarminHealthService {
  private config: Required<GarminOAuthConfig>;

  constructor(config: GarminOAuthConfig = {}) {
    this.config = defaultedConfig(config);
  }

  isConfigured(): boolean {
    return Boolean(this.config.clientId);
  }

  getAuthorizationEndpoint(): string {
    return this.config.authorizationEndpoint;
  }

  getTokenEndpoint(): string {
    return this.config.tokenEndpoint;
  }

  getScopes(): string[] {
    return this.config.scopes;
  }

  async getStoredToken(): Promise<GarminHealthToken | null> {
    const stored = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!stored) return null;
    const token = JSON.parse(stored) as GarminHealthToken;
    return isExpired(token) ? null : token;
  }

  async saveToken(token: GarminHealthToken): Promise<void> {
    await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(token));
    await this.saveStatus({ ...(await this.getStatus()), connected: true, lastError: null });
  }

  async disconnect(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await this.saveStatus(DEFAULT_STATUS);
  }

  async getStatus(): Promise<GarminHealthStatus> {
    const stored = await SecureStore.getItemAsync(STATUS_KEY);
    if (!stored) return DEFAULT_STATUS;
    return { ...DEFAULT_STATUS, ...(JSON.parse(stored) as Partial<GarminHealthStatus>) };
  }

  async getCaloriesBurned(accessToken: string, date: string): Promise<HealthReading[]> {
    const summaries = await this.fetchDailySummaries(accessToken, date);
    const matching = summaries.filter((summary) => {
      const summaryDate =
        summary.calendarDate ?? summary.summaryDate ?? dateFromSeconds(summary.startTimeInSeconds);
      return summaryDate === date;
    });
    const activeCalories = matching.reduce(
      (sum, summary) => sum + positiveNumber(summary.activeKilocalories, summary.activeCalories),
      0
    );
    const hasExplicitTotal = matching.some(
      (summary) =>
        positiveNumber(
          summary.totalKilocalories,
          summary.totalCalories,
          summary.calories,
          summary.bmrKilocalories,
          summary.restingCalories
        ) > 0
    );
    const totalCalories = matching.reduce(
      (sum, summary) =>
        sum +
        positiveNumber(summary.totalKilocalories, summary.totalCalories, summary.calories) +
        (positiveNumber(summary.totalKilocalories, summary.totalCalories, summary.calories) > 0
          ? 0
          : positiveNumber(summary.activeKilocalories, summary.activeCalories) +
            positiveNumber(summary.bmrKilocalories, summary.restingCalories)),
      0
    );

    if (hasExplicitTotal && totalCalories > 0) {
      return [
        {
          type: 'total_calories',
          value: totalCalories,
          date,
          source: 'Garmin',
          endAt: new Date(dayBoundsSeconds(date).end * 1000).toISOString(),
        },
      ];
    }
    if (activeCalories > 0) {
      return [
        {
          type: 'active_calories',
          value: activeCalories,
          date,
          source: 'Garmin',
          endAt: new Date(dayBoundsSeconds(date).end * 1000).toISOString(),
        },
      ];
    }
    return [];
  }

  async getActivityBurnEntries(accessToken: string, date: string): Promise<BurnEntry[]> {
    const activities = await this.fetchActivitySummaries(accessToken, date);
    return activities
      .map((activity) => this.mapActivityToBurnEntry(activity, date))
      .filter((entry): entry is BurnEntry => entry !== null);
  }

  async markSynced(): Promise<GarminHealthStatus> {
    const status = {
      connected: true,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    };
    await this.saveStatus(status);
    return status;
  }

  async markError(error: unknown): Promise<GarminHealthStatus> {
    const previous = await this.getStatus();
    const status = {
      connected: previous.connected,
      lastSyncedAt: previous.lastSyncedAt,
      lastError: error instanceof Error ? error.message : 'Garmin sync failed.',
    };
    await this.saveStatus(status);
    return status;
  }

  private async fetchDailySummaries(
    accessToken: string,
    date: string
  ): Promise<GarminDailySummary[]> {
    const { start, end } = dayBoundsSeconds(date);
    const params = new URLSearchParams({
      uploadStartTimeInSeconds: String(start),
      uploadEndTimeInSeconds: String(end),
    });
    const response = await fetch(`${this.config.dailyEndpoint}?${params.toString()}`, {
      headers: authHeaders(accessToken),
    });
    assertOk(response, 'Garmin daily calorie sync');
    return coerceSummaries<GarminDailySummary>(await response.json(), 'dailies');
  }

  private async fetchActivitySummaries(
    accessToken: string,
    date: string
  ): Promise<GarminActivitySummary[]> {
    const { start, end } = dayBoundsSeconds(date);
    const params = new URLSearchParams({
      summaryStartTimeInSeconds: String(start),
      summaryEndTimeInSeconds: String(end),
    });
    const response = await fetch(`${this.config.activityEndpoint}?${params.toString()}`, {
      headers: authHeaders(accessToken),
    });
    assertOk(response, 'Garmin activity sync');
    return coerceSummaries<GarminActivitySummary>(await response.json(), 'activities');
  }

  private mapActivityToBurnEntry(activity: GarminActivitySummary, date: string): BurnEntry | null {
    const caloriesBurned = Math.round(
      positiveNumber(
        activity.activeKilocalories,
        activity.activeCalories,
        activity.calories,
        activity.totalCalories
      )
    );
    if (caloriesBurned <= 0) return null;
    const entryDate =
      dateFromSeconds(
        activity.activityStartTimeInSeconds ??
          activity.summaryStartTimeInSeconds ??
          activity.startTimeInSeconds
      ) ?? date;
    if (entryDate !== date) return null;
    const durationMinutes = Math.round((activity.durationInSeconds ?? 0) / 60);
    if (durationMinutes <= 0) return null;
    const startedAtSeconds =
      activity.activityStartTimeInSeconds ??
      activity.summaryStartTimeInSeconds ??
      activity.startTimeInSeconds;

    return {
      id: buildActivityId(activity, date),
      name: activityLabel(activity),
      date,
      durationMinutes,
      caloriesBurned,
      createdAt: startedAtSeconds
        ? new Date(startedAtSeconds * 1000).toISOString()
        : `${date}T23:59:59.000Z`,
      sourceType: 'synced_active_calories',
      sourceName: 'Garmin',
      syncedAt: new Date().toISOString(),
    };
  }

  private async saveStatus(status: GarminHealthStatus): Promise<void> {
    await SecureStore.setItemAsync(STATUS_KEY, JSON.stringify(status));
  }
}
