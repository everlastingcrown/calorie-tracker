import type { Target } from '@/types';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';

const STORAGE_KEY = 'targets';

export function saveWebTarget(target: Target): void {
  writeWebStorageArray(STORAGE_KEY, [...readWebStorageArray<Target>(STORAGE_KEY), target]);
}

export function findCurrentWebTarget(date: string): Target | null {
  return (
    readWebStorageArray<Target>(STORAGE_KEY)
      .map((target, rowid) => ({ target, rowid }))
      .filter(({ target }) => target.effectiveFrom <= date)
      .sort(
        (a, b) => b.target.effectiveFrom.localeCompare(a.target.effectiveFrom) || b.rowid - a.rowid
      )[0]?.target ?? null
  );
}

export function hasAnyWebTarget(): boolean {
  return readWebStorageArray<Target>(STORAGE_KEY).length > 0;
}

export function clearWebTargetsForTests(): void {
  clearWebStorageKeyForTests(STORAGE_KEY);
}
