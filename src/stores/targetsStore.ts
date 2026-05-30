import { create } from 'zustand';
import { Platform } from 'react-native';
import { TargetsRepository } from '@/db/repositories/TargetsRepository';
import { getDatabase } from '@/db/database';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { findCurrentWebTarget, hasAnyWebTarget, saveWebTarget } from '@/stores/webTargets';
import type { Target } from '@/types';

interface TargetsState {
  currentTarget: Target | null;
  currentTargetDate: string | null;
  hasAnyTarget: boolean;
  loadCurrentTarget: (date: string) => void;
  saveTarget: (target: Target) => void;
}

function findCurrentTarget(date: string): Target | null {
  if (Platform.OS === 'web') {
    return findCurrentWebTarget(date);
  }
  return new TargetsRepository(getDatabase()).findCurrent(date);
}

function targetExists(): boolean {
  if (Platform.OS === 'web') {
    return hasAnyWebTarget();
  }
  return new TargetsRepository(getDatabase()).findAll().length > 0;
}

export const useTargetsStore = create<TargetsState>((set, get) => ({
  currentTarget: null,
  currentTargetDate: null,
  hasAnyTarget: false,
  loadCurrentTarget: (date) => {
    set({
      currentTarget: findCurrentTarget(date),
      currentTargetDate: date,
      hasAnyTarget: targetExists(),
    });
  },
  saveTarget: (target) => {
    if (Platform.OS !== 'web') {
      const repo = new TargetsRepository(getDatabase());
      repo.save(target);
      refreshAndroidCalorieWidget();
    } else {
      saveWebTarget(target);
    }
    const currentTargetDate = get().currentTargetDate ?? target.effectiveFrom;
    set({
      currentTarget: findCurrentTarget(currentTargetDate),
      currentTargetDate,
      hasAnyTarget: true,
    });
  },
}));
