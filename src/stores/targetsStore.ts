import { create } from 'zustand';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { createTargetStorage } from '@/stores/storageRepositories';
import type { Target } from '@/types';

interface TargetsState {
  currentTarget: Target | null;
  currentTargetDate: string | null;
  hasAnyTarget: boolean;
  loadCurrentTarget: (date: string) => void;
  saveTarget: (target: Target) => void;
}

const targetStorage = createTargetStorage();

function findCurrentTarget(date: string): Target | null {
  return targetStorage.findCurrent(date);
}

function targetExists(): boolean {
  return targetStorage.hasAny();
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
    targetStorage.save(target);
    refreshAndroidCalorieWidget();
    const currentTargetDate = get().currentTargetDate ?? target.effectiveFrom;
    set({
      currentTarget: findCurrentTarget(currentTargetDate),
      currentTargetDate,
      hasAnyTarget: true,
    });
  },
}));
