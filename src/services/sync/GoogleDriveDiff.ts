import type { ExportData } from '@/services/export/ExportService';

export type GoogleDriveRecordDiffStatus = 'changed' | 'local_only' | 'remote_only';

export interface GoogleDriveFieldDifference {
  field: string;
  localValue: string;
  remoteValue: string;
}

export interface GoogleDriveRecordDifference {
  id: string;
  label: string;
  status: GoogleDriveRecordDiffStatus;
  fields: GoogleDriveFieldDifference[];
}

export interface GoogleDriveDiffItem {
  label: string;
  localCount: number;
  remoteCount: number;
  changedCount: number;
  records: GoogleDriveRecordDifference[];
}

interface DiffSourceRecord {
  id: string;
  label: string;
  value: Record<string, unknown>;
}

function displayValue(value: unknown): string {
  if (value === undefined || value === null) return 'Not set';
  if (typeof value === 'string') return value === '' ? 'Empty' : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function record(id: string, value: object, label = id): DiffSourceRecord {
  return { id, label, value: value as Record<string, unknown> };
}

function recordDifferences(
  local: DiffSourceRecord[],
  remote: DiffSourceRecord[]
): GoogleDriveRecordDifference[] {
  const localById = new Map(local.map((item) => [item.id, item]));
  const remoteById = new Map(remote.map((item) => [item.id, item]));
  const ids = [...new Set([...localById.keys(), ...remoteById.keys()])].sort();

  return ids.flatMap<GoogleDriveRecordDifference>((id) => {
    const localRecord = localById.get(id);
    const remoteRecord = remoteById.get(id);
    const label = localRecord?.label ?? remoteRecord?.label ?? id;

    if (!remoteRecord) {
      return [{ id, label, status: 'local_only' as const, fields: [] }];
    }
    if (!localRecord) {
      return [{ id, label, status: 'remote_only' as const, fields: [] }];
    }

    const fields = [
      ...new Set([...Object.keys(localRecord.value), ...Object.keys(remoteRecord.value)]),
    ]
      .filter(
        (field) =>
          field !== 'id' &&
          JSON.stringify(localRecord.value[field]) !== JSON.stringify(remoteRecord.value[field])
      )
      .sort()
      .map((field) => ({
        field,
        localValue: displayValue(localRecord.value[field]),
        remoteValue: displayValue(remoteRecord.value[field]),
      }));

    return fields.length > 0 ? [{ id, label, status: 'changed' as const, fields }] : [];
  });
}

function diffGroup(
  label: string,
  local: DiffSourceRecord[],
  remote: DiffSourceRecord[]
): GoogleDriveDiffItem | null {
  const records = recordDifferences(local, remote);
  return records.length > 0
    ? {
        label,
        localCount: local.length,
        remoteCount: remote.length,
        changedCount: records.length,
        records,
      }
    : null;
}

export function buildGoogleDriveDiff(local: ExportData, remote: ExportData): GoogleDriveDiffItem[] {
  const localCustomFoods = (local.foods ?? []).filter((food) => food.source === 'user');
  const remoteCustomFoods = (remote.foods ?? []).filter((food) => food.source === 'user');
  const localSavedMeals = [
    ...(local.mealCombos ?? []).map((item) => record(`meal:${item.id}`, item, item.id)),
    ...(local.mealComboItems ?? []).map((item) =>
      record(`item:${item.id}`, item, `${item.id} (item in ${item.comboId})`)
    ),
  ];
  const remoteSavedMeals = [
    ...(remote.mealCombos ?? []).map((item) => record(`meal:${item.id}`, item, item.id)),
    ...(remote.mealComboItems ?? []).map((item) =>
      record(`item:${item.id}`, item, `${item.id} (item in ${item.comboId})`)
    ),
  ];
  const localSettings = [
    ...(local.userProfile
      ? [record(`profile:${local.userProfile.id}`, local.userProfile, local.userProfile.id)]
      : []),
    record('app-preferences', local.appPreferences ?? {}, 'App preferences'),
  ];
  const remoteSettings = [
    ...(remote.userProfile
      ? [record(`profile:${remote.userProfile.id}`, remote.userProfile, remote.userProfile.id)]
      : []),
    record('app-preferences', remote.appPreferences ?? {}, 'App preferences'),
  ];

  const groups: (GoogleDriveDiffItem | null)[] = [
    diffGroup(
      'Referenced foods',
      (local.foodReferences ?? []).map((item) =>
        record(item.foodId, item, item.foodName ?? item.foodId)
      ),
      (remote.foodReferences ?? []).map((item) =>
        record(item.foodId, item, item.foodName ?? item.foodId)
      )
    ),
    diffGroup(
      'Diary entries',
      (local.diaryEntries ?? []).map((item) => record(item.id, item)),
      (remote.diaryEntries ?? []).map((item) => record(item.id, item))
    ),
    diffGroup(
      'Burn entries',
      (local.burnEntries ?? []).map((item) => record(item.id, item)),
      (remote.burnEntries ?? []).map((item) => record(item.id, item))
    ),
    diffGroup(
      'Deleted health entries',
      (local.deletedHealthBurnEntries ?? []).map((item) => record(item.id, item)),
      (remote.deletedHealthBurnEntries ?? []).map((item) => record(item.id, item))
    ),
    diffGroup(
      'Custom foods',
      localCustomFoods.map((item) => record(item.id, item)),
      remoteCustomFoods.map((item) => record(item.id, item))
    ),
    diffGroup('Saved meals', localSavedMeals, remoteSavedMeals),
    diffGroup(
      'Calorie targets',
      (local.targets ?? []).map((item) => record(item.id, item)),
      (remote.targets ?? []).map((item) => record(item.id, item))
    ),
    diffGroup('Settings', localSettings, remoteSettings),
  ];

  return groups.filter((group): group is GoogleDriveDiffItem => group !== null);
}
