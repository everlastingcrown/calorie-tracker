import { create } from 'zustand';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { createTargetStorage } from '@/stores/storageRepositories';
import type { Target } from '@/types';

interface TargetsState {
  currentTarget: Target | null;
  currentTargetDate: string | null;
  hasAnyTarget: boolean;
  targetCache: Record<string, Target | null>;
  loadCurrentTarget: (date: string) => void;
  prefetchCurrentTarget: (date: string) => void;
  getTargetForDate: (date: string) => Target | null;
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
  targetCache: {},
  loadCurrentTarget: (date) => {
    const cachedTarget = get().targetCache[date];
    set({
      currentTarget: Object.prototype.hasOwnProperty.call(get().targetCache, date)
        ? cachedTarget
        : findCurrentTarget(date),
      currentTargetDate: date,
      hasAnyTarget: targetExists(),
    });
  },
  prefetchCurrentTarget: (date) => {
    if (Object.prototype.hasOwnProperty.call(get().targetCache, date)) return;
    set((state) => ({
      targetCache: {
        ...state.targetCache,
        [date]: findCurrentTarget(date),
      },
    }));
  },
  getTargetForDate: (date) => findCurrentTarget(date),
  saveTarget: (target) => {
    targetStorage.save(target);
    refreshAndroidCalorieWidget();
    const currentTargetDate = get().currentTargetDate ?? target.effectiveFrom;
    set({
      currentTarget: findCurrentTarget(currentTargetDate),
      currentTargetDate,
      hasAnyTarget: true,
      targetCache: {},
    });
  },
}));
